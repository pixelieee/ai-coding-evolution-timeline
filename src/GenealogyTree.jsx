import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  BookOpen,
  Pause,
  Play,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import GoogleIcon from "@lobehub/icons/es/Google/components/Color.js";
import OpenAIIcon from "@lobehub/icons/es/OpenAI/components/Mono.js";
import ClaudeIcon from "@lobehub/icons/es/Claude/components/Color.js";
import GeminiIcon from "@lobehub/icons/es/Gemini/components/Color.js";
import GrokIcon from "@lobehub/icons/es/Grok/components/Mono.js";
import DeepSeekIcon from "@lobehub/icons/es/DeepSeek/components/Color.js";
import QwenIcon from "@lobehub/icons/es/Qwen/components/Color.js";
import KimiIcon from "@lobehub/icons/es/Kimi/components/Color.js";
import ZaiIcon from "@lobehub/icons/es/ZAI/components/Mono.js";
import MiniMaxIcon from "@lobehub/icons/es/Minimax/components/Color.js";
import {
  computeTrunkPositions,
  formatDisplayDate,
  formatMonthNumeric,
  formatShortDate,
  GENEALOGY_UPDATED_AT,
  MODEL_FAMILIES,
  monthToProgress,
  parseAtParam,
  progressToMonth,
  ROOT_NODE,
  TOTAL_MILESTONE_COUNT,
  YEAR_TICKS,
} from "./genealogyData.js";
import "./GenealogyTree.css";

const BASE_PLAYBACK_MS = 9200;
const SPEED_OPTIONS = [0.5, 1, 2, 4];

const FAMILY_ICONS = {
  root: GoogleIcon,
  openai: OpenAIIcon,
  claude: ClaudeIcon,
  gemini: GeminiIcon,
  grok: GrokIcon,
  deepseek: DeepSeekIcon,
  qwen: QwenIcon,
  kimi: KimiIcon,
  glm: ZaiIcon,
  minimax: MiniMaxIcon,
};

function FamilyLogo({ iconKey, size = 18, color }) {
  const Icon = FAMILY_ICONS[iconKey] || GoogleIcon;
  const isMono = iconKey === "openai" || iconKey === "grok" || iconKey === "glm";
  return (
    <span
      className="gt-brand-icon"
      style={isMono ? { color: color || "#f8fafc" } : undefined}
      aria-hidden="true"
    >
      <Icon size={size} />
    </span>
  );
}

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

function readInitialPlaybackState() {
  if (typeof window === "undefined") {
    return { progress: 1, playing: false };
  }
  const params = new URLSearchParams(window.location.search);
  const autoplay = params.get("autoplay") === "1" || params.get("play") === "1";
  const atProgress = parseAtParam(params.get("at"));
  if (autoplay) {
    return { progress: atProgress ?? 0, playing: true };
  }
  if (atProgress !== null) {
    return { progress: atProgress, playing: false };
  }
  return { progress: 1, playing: false };
}

/**
 * Piecewise interpolate a column's glowing trunk tip Y from the current playback
 * progress so the light beam meets every node at its exact chronological release.
 */
function computeActiveTipY(progress, family, positionedTrunk, headerBottomY, flagshipTopY) {
  if (progress <= family.debutProgress) {
    return headerBottomY;
  }
  const stops = [
    { p: family.debutProgress, y: headerBottomY },
    // Later variants light up independently after the beam reaches the flagship.
    ...positionedTrunk
      .filter(({ node }) => node.progress < family.flagship.progress)
      .map(({ node, y }) => ({ p: node.progress, y })),
    { p: family.flagship.progress, y: flagshipTopY },
  ];

  // Ensure monotonic progress values even if two nodes share a month.
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].p <= stops[i - 1].p) {
      stops[i].p = stops[i - 1].p + 0.0005;
    }
  }

  const last = stops[stops.length - 1];
  if (progress >= last.p) {
    return flagshipTopY;
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (progress >= a.p && progress <= b.p) {
      const t = (progress - a.p) / Math.max(b.p - a.p, 0.0001);
      return a.y + t * (b.y - a.y);
    }
  }
  return flagshipTopY;
}

export function GenealogyTree({ onSelectRepoNode }) {
  const initialState = useMemo(() => readInitialPlaybackState(), []);
  const [progress, setProgress] = useState(initialState.progress);
  const [playing, setPlaying] = useState(initialState.playing);
  const [speed, setSpeed] = useState(1);
  const [hoveredFamilyId, setHoveredFamilyId] = useState(null);
  const [focusedFamilyId, setFocusedFamilyId] = useState(null);
  const [activeCard, setActiveCard] = useState(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === "undefined" ? 1600 : window.innerWidth,
  );
  const [stageSize, setStageSize] = useState({ width: 1560, height: 766 });

  const stageRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const hideTimerRef = useRef(null);
  const rafRef = useRef(null);
  const lastFrameRef = useRef(null);

  const isMobile = viewportWidth < 960;

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);

  // Smooth 60fps animation engine.
  useEffect(() => {
    if (!playing) {
      lastFrameRef.current = null;
      return undefined;
    }

    const tick = (now) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(now - lastFrameRef.current, 64);
      lastFrameRef.current = now;

      setProgress((prev) => {
        const next = prev + (dt / BASE_PLAYBACK_MS) * speed;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [playing, speed]);

  // Keyboard shortcuts: Space to play/pause, Escape to dismiss pinned card.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.target.closest("input, button, select, textarea, a")) return;
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((isNowPlaying) => {
          if (!isNowPlaying && progress >= 0.998) {
            setProgress(0);
          }
          return !isNowPlaying;
        });
      } else if (event.key === "Escape") {
        setActiveCard(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [progress]);

  useEffect(
    () => () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    },
    [],
  );

  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
    } else {
      if (progress >= 0.998) {
        setProgress(0);
      }
      setPlaying(true);
    }
  }, [playing, progress]);

  const replay = useCallback(() => {
    setProgress(0);
    setPlaying(true);
  }, []);

  const cycleSpeed = useCallback(() => {
    setSpeed((curr) => {
      const idx = SPEED_OPTIONS.indexOf(curr);
      return SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    });
  }, []);

  const jumpToYear = useCallback((year) => {
    setPlaying(false);
    const targetMonth = year === 2026 ? 2026 * 12 + 11 : year * 12 + 5.5;
    setProgress(monthToProgress(targetMonth));
  }, []);

  const cancelHideCard = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideCard = useCallback(() => {
    cancelHideCard();
    hideTimerRef.current = window.setTimeout(() => {
      setActiveCard((curr) => (curr?.pinned ? curr : null));
    }, 150);
  }, [cancelHideCard]);

  const openCardFor = useCallback(
    (item, targetEl, pinned = false) => {
      cancelHideCard();
      if (!targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      const cardWidth = Math.min(328, window.innerWidth - 24);
      const cardHeight = 228;
      const margin = 14;

      let left = rect.left + rect.width / 2 - cardWidth / 2;
      left = clamp(left, margin, window.innerWidth - cardWidth - margin);

      let top = rect.top - cardHeight - 12;
      let placement = "above";
      if (top < 74) {
        top = rect.bottom + 12;
        placement = "below";
      }
      if (top + cardHeight > window.innerHeight - 76) {
        top = clamp(rect.top + rect.height / 2 - cardHeight / 2, 74, window.innerHeight - cardHeight - 76);
      }

      setActiveCard({ item, left, top, width: cardWidth, placement, pinned });
    },
    [cancelHideCard],
  );

  const handleNodeClick = useCallback(
    (item, targetEl) => {
      if (item.repoNode && onSelectRepoNode) {
        setActiveCard(null);
        onSelectRepoNode(item.repoNode);
      } else {
        openCardFor(item, targetEl, true);
      }
    },
    [onSelectRepoNode, openCardFor],
  );

  const scrollToMobileFamily = useCallback((familyId, index) => {
    setFocusedFamilyId((prev) => (prev === familyId ? null : familyId));
    const scroller = mobileScrollRef.current;
    if (!scroller) return;
    const colWidth = 140;
    const targetLeft = Math.max(0, 36 + index * colWidth - scroller.clientWidth / 2 + colWidth / 2);
    scroller.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, []);

  const currentMonth = useMemo(() => progressToMonth(progress), [progress]);
  const currentMonthLabel = useMemo(() => formatMonthNumeric(currentMonth), [currentMonth]);

  const litMilestoneCount = useMemo(() => {
    let count = 0;
    for (const family of MODEL_FAMILIES) {
      for (const m of family.milestones) {
        if (progress >= m.progress) count += 1;
      }
    }
    return count;
  }, [progress]);

  // Compute exact responsive layout coordinates for Desktop or Mobile scroll canvas.
  const geometry = useMemo(() => {
    if (isMobile) {
      const railLeft = 36;
      const rightPad = 14;
      const colWidth = 140;
      const canvasWidth = railLeft + colWidth * MODEL_FAMILIES.length + rightPad;
      const canvasHeight = Math.max(460, stageSize.height || 560);

      const bezierTopY = 4;
      const headerTopY = 30;
      const headerHeight = 42;
      const headerBottomY = headerTopY + headerHeight;
      const flagshipHeight = 42;
      const flagshipBottomPad = 8;
      const flagshipTopY = canvasHeight - flagshipHeight - flagshipBottomPad;
      const trunkTopY = headerBottomY + 18;
      const trunkBottomY = flagshipTopY - 18;
      const minGap = clamp(Math.floor((trunkBottomY - trunkTopY) / 10), 26, 38);

      const columns = MODEL_FAMILIES.map((family, index) => {
        const cx = railLeft + index * colWidth + colWidth / 2;
        const positionedTrunk = computeTrunkPositions(family.trunkNodes, trunkTopY, trunkBottomY, minGap);
        const branchStart = Math.max(0, family.debutProgress - 0.09);
        const branchFill = clamp((progress - branchStart) / Math.max(family.debutProgress - branchStart, 0.02), 0, 1);
        const activeTipY = computeActiveTipY(progress, family, positionedTrunk, headerBottomY, flagshipTopY);
        const flagshipLit = progress >= family.flagship.progress;
        return {
          family,
          index,
          cx,
          colWidth,
          positionedTrunk,
          branchFill,
          activeTipY,
          flagshipLit,
          isHeaderLit: branchFill >= 0.85,
        };
      });

      const yearLines = YEAR_TICKS.map((year) => {
        const u = monthToProgress(year * 12);
        return { year, y: trunkTopY + u * (trunkBottomY - trunkTopY), u };
      });

      const scanY = trunkTopY + progress * (trunkBottomY - trunkTopY);

      return {
        canvasWidth,
        canvasHeight,
        railLeft,
        rootX: canvasWidth / 2,
        rootTopY: 0,
        rootHeight: 0,
        rootBottomY: bezierTopY,
        headerTopY,
        headerHeight,
        headerBottomY,
        trunkTopY,
        trunkBottomY,
        flagshipTopY,
        flagshipHeight,
        pillMaxWidth: colWidth - 10,
        columns,
        yearLines,
        scanY,
      };
    }

    // Desktop panoramic fit: edge-to-edge 9 columns aligned inside 1600x900 cleanly.
    const { width: canvasWidth, height: canvasHeight } = stageSize;
    const railLeft = 56;
    const rightPad = 24;
    const usableWidth = canvasWidth - railLeft - rightPad;
    const colWidth = usableWidth / MODEL_FAMILIES.length;

    const rootTopY = 12;
    const rootHeight = 74;
    const rootBottomY = rootTopY + rootHeight;
    const bezierSpan = clamp(Math.round(canvasHeight * 0.075), 48, 66);
    const headerTopY = rootBottomY + bezierSpan;
    const headerHeight = 48;
    const headerBottomY = headerTopY + headerHeight;

    const flagshipHeight = 50;
    const flagshipBottomPad = 14;
    const flagshipTopY = canvasHeight - flagshipHeight - flagshipBottomPad;

    const trunkTopY = headerBottomY + 22;
    const trunkBottomY = flagshipTopY - 24;
    const minGap = clamp(Math.floor((trunkBottomY - trunkTopY) / 10.6), 34, 46);

    const rootX = railLeft + usableWidth / 2;

    const columns = MODEL_FAMILIES.map((family, index) => {
      const cx = railLeft + index * colWidth + colWidth / 2;
      const positionedTrunk = computeTrunkPositions(family.trunkNodes, trunkTopY, trunkBottomY, minGap);
      const branchStart = Math.max(0, family.debutProgress - 0.09);
      const branchFill = clamp((progress - branchStart) / Math.max(family.debutProgress - branchStart, 0.02), 0, 1);
      const activeTipY = computeActiveTipY(progress, family, positionedTrunk, headerBottomY, flagshipTopY);
      const flagshipLit = progress >= family.flagship.progress;
      return {
        family,
        index,
        cx,
        colWidth,
        positionedTrunk,
        branchFill,
        activeTipY,
        flagshipLit,
        isHeaderLit: branchFill >= 0.85,
      };
    });

    const yearLines = YEAR_TICKS.map((year) => {
      const u = monthToProgress(year * 12);
      return { year, y: trunkTopY + u * (trunkBottomY - trunkTopY), u };
    });

    const scanY = trunkTopY + progress * (trunkBottomY - trunkTopY);

    return {
      canvasWidth,
      canvasHeight,
      railLeft,
      rootX,
      rootTopY,
      rootHeight,
      rootBottomY,
      headerTopY,
      headerHeight,
      headerBottomY,
      trunkTopY,
      trunkBottomY,
      flagshipTopY,
      flagshipHeight,
      pillMaxWidth: Math.min(154, Math.floor(colWidth - 10)),
      columns,
      yearLines,
      scanY,
    };
  }, [isMobile, stageSize.width, stageSize.height, progress]);

  const activeHighlightFamily = hoveredFamilyId || focusedFamilyId;
  const isMidGrowth = progress > 0.005 && progress < 0.996;

  return (
    <main className={`gt-page ${isMobile ? "gt-mobile" : "gt-desktop"}`}>
      {/* Ambient cosmic glow backdrop */}
      <div className="gt-backdrop" aria-hidden="true">
        <div className="gt-aurora-root" />
        <div className="gt-grid-dots" />
      </div>

      {/* Mobile compact header: Root Transformer card + 9-family jump strip */}
      {isMobile && (
        <section className="gt-mobile-header" aria-label="起源与家族导航">
          <div className="gt-mobile-root-row">
            <button
              type="button"
              className="gt-root-card gt-root-card-mobile"
              onClick={(e) => openCardFor(ROOT_NODE, e.currentTarget, true)}
              aria-label="GOOGLE 2017.06.12 Transformer 起源论文"
            >
              <span className="gt-root-logo">
                <GoogleIcon size={20} />
              </span>
              <span className="gt-root-copy">
                <span className="gt-root-eyebrow">GOOGLE · 2017.06.12</span>
                <strong>Transformer</strong>
                <small>Attention Is All You Need</small>
              </span>
            </button>
            <div className="gt-updated-badge gt-updated-mobile" aria-label={`数据更新至 ${GENEALOGY_UPDATED_AT}`}>
              <i className="gt-live-dot" />
              <span>更新至 {GENEALOGY_UPDATED_AT}</span>
            </div>
          </div>

          <div className="gt-mobile-family-strip" role="tablist" aria-label="九大模型家族快捷跳转">
            {MODEL_FAMILIES.map((family, idx) => {
              const isFocused = focusedFamilyId === family.id;
              return (
                <button
                  key={family.id}
                  type="button"
                  className={`gt-mobile-family-chip ${isFocused ? "active" : ""}`}
                  style={{
                    "--fam-color": family.color,
                    "--fam-rgb": family.glowRgb,
                  }}
                  onClick={() => scrollToMobileFamily(family.id, idx)}
                >
                  <FamilyLogo iconKey={family.iconKey} size={13} color={family.colorBright} />
                  <span>{family.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main interactive glowing genealogy canvas */}
      <section
        ref={stageRef}
        className={`gt-stage-wrap ${isMobile ? "gt-stage-scroll" : ""}`}
        aria-label="Transformer 至九大模型家族演进谱系树"
      >
        <div
          ref={isMobile ? mobileScrollRef : undefined}
          className="gt-scroll-inner"
        >
          <div
            className="gt-canvas"
            style={{
              width: isMobile ? `${geometry.canvasWidth}px` : "100%",
              height: isMobile ? `${geometry.canvasHeight}px` : "100%",
            }}
          >
            {/* Desktop top-left eyebrow & top-right updated badge */}
            {!isMobile && (
              <>
                <div className="gt-corner-meta" aria-hidden="true">
                  <span className="gt-corner-kicker">MODEL GENEALOGY · 2017—2026</span>
                  <span className="gt-corner-sub">9 大前沿模型家族并行演进树</span>
                </div>

                <div className="gt-corner-right">
                  <div className="gt-updated-badge" aria-label={`数据更新至 ${GENEALOGY_UPDATED_AT}`}>
                    <i className="gt-live-dot" />
                    <span>更新至 {GENEALOGY_UPDATED_AT}</span>
                  </div>
                  {isMidGrowth && (
                    <div className="gt-live-clock-pill" aria-live="polite">
                      <Sparkle size={12} weight="fill" />
                      <span>演进中 · {currentMonthLabel}</span>
                    </div>
                  )}
                </div>

                {/* Centered Glowing Root Card */}
                <button
                  type="button"
                  className="gt-root-card"
                  style={{
                    left: `${geometry.rootX}px`,
                    top: `${geometry.rootTopY}px`,
                    height: `${geometry.rootHeight}px`,
                  }}
                  onPointerEnter={(e) => openCardFor(ROOT_NODE, e.currentTarget, false)}
                  onPointerLeave={scheduleHideCard}
                  onFocus={(e) => openCardFor(ROOT_NODE, e.currentTarget, false)}
                  onBlur={scheduleHideCard}
                  onClick={(e) => openCardFor(ROOT_NODE, e.currentTarget, true)}
                  aria-label="GOOGLE 2017.06.12 Transformer (Attention Is All You Need)"
                >
                  <span className="gt-root-halo" aria-hidden="true" />
                  <span className="gt-root-logo">
                    <GoogleIcon size={24} />
                  </span>
                  <span className="gt-root-copy">
                    <span className="gt-root-eyebrow">GOOGLE · 2017.06.12</span>
                    <span className="gt-root-title-row">
                      <strong>Transformer</strong>
                      <span className="gt-root-subtitle">(Attention Is All You Need)</span>
                    </span>
                  </span>
                </button>
              </>
            )}

            {/* SVG Layer: Year Gridlines, Smooth Cubic Bezier Fan-Out, Vertical Glowing Trunks & Comets */}
            <svg
              className="gt-svg-layer"
              width={geometry.canvasWidth}
              height={geometry.canvasHeight}
              viewBox={`0 0 ${geometry.canvasWidth} ${geometry.canvasHeight}`}
              aria-hidden="true"
            >
              <defs>
                <filter
                  id="gt-glow-soft"
                  filterUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width={geometry.canvasWidth}
                  height={geometry.canvasHeight}
                >
                  <feGaussianBlur stdDeviation="4.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter
                  id="gt-glow-strong"
                  filterUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width={geometry.canvasWidth}
                  height={geometry.canvasHeight}
                >
                  <feGaussianBlur stdDeviation="6.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                {MODEL_FAMILIES.map((family) => (
                  <linearGradient
                    key={`grad-${family.id}`}
                    id={`gt-grad-${family.id}`}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1={geometry.rootBottomY}
                    x2="0"
                    y2={geometry.flagshipTopY}
                  >
                    <stop offset="0%" stopColor={family.colorBright} stopOpacity="0.92" />
                    <stop offset="55%" stopColor={family.color} stopOpacity="1" />
                    <stop offset="100%" stopColor={family.colorBright} stopOpacity="1" />
                  </linearGradient>
                ))}
                <linearGradient id="gt-scan-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity="0" />
                  <stop offset="12%" stopColor="#60a5fa" stopOpacity="0.55" />
                  <stop offset="50%" stopColor="#e2e8f0" stopOpacity="0.8" />
                  <stop offset="88%" stopColor="#a855f7" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Subtle horizontal chronological year guide lines */}
              <g className="gt-year-grid">
                {geometry.yearLines.map((line) => {
                  const isReached = progress >= line.u - 0.005;
                  return (
                    <line
                      key={line.year}
                      x1={geometry.railLeft - 4}
                      x2={geometry.canvasWidth - 16}
                      y1={line.y}
                      y2={line.y}
                      stroke={isReached ? "rgba(148, 163, 184, 0.14)" : "rgba(148, 163, 184, 0.06)"}
                      strokeWidth="1"
                      strokeDasharray="3 6"
                    />
                  );
                })}
              </g>

              {/* Root anchor emitter orb on desktop */}
              {!isMobile && (
                <g>
                  <circle
                    cx={geometry.rootX}
                    cy={geometry.rootBottomY}
                    r="11"
                    fill="rgba(96, 165, 250, 0.22)"
                    filter="url(#gt-glow-soft)"
                  />
                  <circle cx={geometry.rootX} cy={geometry.rootBottomY} r="4" fill="#e0f2fe" />
                </g>
              )}

              {/* Per-family Bezier fan-out curve + vertical glowing trunk */}
              {geometry.columns.map((col) => {
                const { family, cx, branchFill, activeTipY, flagshipLit } = col;
                const dimmed = activeHighlightFamily && activeHighlightFamily !== family.id;
                const groupOpacity = dimmed ? 0.24 : 1;

                // Smooth S-curve cubic Bezier from Transformer Root to Column Header.
                const startX = isMobile ? Math.min(Math.max(cx, 195), geometry.canvasWidth - 195) * 0.35 + 195 * 0.65 : geometry.rootX;
                const startY = geometry.rootBottomY;
                const endX = cx;
                const endY = geometry.headerTopY;
                const midY = startY + (endY - startY) * 0.56;
                const bezierD = `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${startY + (endY - startY) * 0.42}, ${endX} ${endY}`;

                const trunkStartY = geometry.headerBottomY;
                const trunkEndY = geometry.flagshipTopY;
                const hasTrunkGrowth = activeTipY > trunkStartY + 1;

                return (
                  <g key={family.id} style={{ opacity: groupOpacity, transition: "opacity 220ms ease" }}>
                    {/* Subtle vertical column aura backdrop when lit */}
                    {hasTrunkGrowth && (
                      <rect
                        x={cx - col.colWidth * 0.42}
                        y={geometry.headerTopY}
                        width={col.colWidth * 0.84}
                        height={Math.max(0, activeTipY - geometry.headerTopY + (flagshipLit ? geometry.flagshipHeight : 0))}
                        rx="14"
                        fill={`rgba(${family.glowRgb}, 0.032)`}
                      />
                    )}

                    {/* Dormant Bezier guide */}
                    <path
                      d={bezierD}
                      fill="none"
                      stroke={`rgba(${family.glowRgb}, 0.16)`}
                      strokeWidth="1.4"
                    />

                    {/* Lit glowing Bezier fan-out */}
                    {branchFill > 0.005 && (
                      <>
                        <path
                          d={bezierD}
                          fill="none"
                          stroke={family.color}
                          strokeWidth="4.6"
                          strokeOpacity="0.28"
                          filter="url(#gt-glow-soft)"
                          pathLength="1"
                          strokeDasharray="1"
                          strokeDashoffset={1 - branchFill}
                        />
                        <path
                          d={bezierD}
                          fill="none"
                          stroke={`url(#gt-grad-${family.id})`}
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          pathLength="1"
                          strokeDasharray="1"
                          strokeDashoffset={1 - branchFill}
                        />
                        {branchFill >= 0.99 && (
                          <path
                            d={bezierD}
                            className="gt-energy-pulse"
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                            strokeOpacity="0.55"
                            strokeLinecap="round"
                          />
                        )}
                      </>
                    )}

                    {/* Dormant vertical spine */}
                    <line
                      x1={cx}
                      x2={cx}
                      y1={trunkStartY}
                      y2={trunkEndY}
                      stroke={`rgba(${family.glowRgb}, 0.15)`}
                      strokeWidth="1.5"
                      strokeDasharray="3 5"
                    />

                    {/* Active growing vertical glowing trunk */}
                    {hasTrunkGrowth && (
                      <>
                        <line
                          x1={cx}
                          x2={cx}
                          y1={trunkStartY}
                          y2={activeTipY}
                          stroke={family.color}
                          strokeWidth="7.5"
                          strokeOpacity="0.34"
                          filter="url(#gt-glow-soft)"
                          strokeLinecap="round"
                        />
                        <line
                          x1={cx}
                          x2={cx}
                          y1={trunkStartY}
                          y2={activeTipY}
                          stroke={`url(#gt-grad-${family.id})`}
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                        <line
                          x1={cx}
                          x2={cx}
                          y1={trunkStartY}
                          y2={activeTipY}
                          className="gt-trunk-pulse"
                          stroke="#ffffff"
                          strokeWidth="1.6"
                          strokeOpacity="0.62"
                          strokeLinecap="round"
                        />
                      </>
                    )}

                    {/* Luminous comet head at growing frontier during playback */}
                    {isMidGrowth && hasTrunkGrowth && !flagshipLit && (
                      <g>
                        <circle
                          cx={cx}
                          cy={activeTipY}
                          r="11"
                          fill={`rgba(${family.glowRgb}, 0.48)`}
                          filter="url(#gt-glow-strong)"
                        />
                        <circle cx={cx} cy={activeTipY} r="4" fill={family.colorBright} />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Horizontal sweeping wavefront scanline during playback / scrubbing */}
              {isMidGrowth && (
                <g className="gt-scanline">
                  <line
                    x1={geometry.railLeft - 4}
                    x2={geometry.canvasWidth - 16}
                    y1={geometry.scanY}
                    y2={geometry.scanY}
                    stroke="url(#gt-scan-grad)"
                    strokeWidth="1.5"
                  />
                </g>
              )}
            </svg>

            {/* Left chronological year rail labels */}
            <div className="gt-year-rail" aria-hidden="true">
              {geometry.yearLines.map((line) => {
                const isReached = progress >= line.u - 0.005;
                return (
                  <button
                    key={line.year}
                    type="button"
                    className={`gt-year-tick ${isReached ? "lit" : ""}`}
                    style={{ top: `${line.y}px`, width: `${geometry.railLeft - 10}px` }}
                    onClick={() => jumpToYear(line.year)}
                    title={`跳转至 ${line.year} 年`}
                  >
                    {line.year}
                  </button>
                );
              })}
              {isMidGrowth && (
                <span
                  className="gt-scan-tag"
                  style={{ top: `${geometry.scanY}px` }}
                >
                  {currentMonthLabel}
                </span>
              )}
            </div>

            {/* HTML Interactive Layer: 9 Family Headers, Milestone Pills, and Solid Flagship Capsules */}
            <div className="gt-nodes-layer">
              {geometry.columns.map((col) => {
                const { family, cx, positionedTrunk, isHeaderLit, flagshipLit } = col;
                const dimmed = activeHighlightFamily && activeHighlightFamily !== family.id;

                return (
                  <div
                    key={family.id}
                    className={`gt-column-group ${dimmed ? "dimmed" : ""}`}
                    style={{
                      "--fam-color": family.color,
                      "--fam-bright": family.colorBright,
                      "--fam-rgb": family.glowRgb,
                      "--fam-ink": family.pillInk,
                    }}
                    onPointerEnter={() => !isMobile && setHoveredFamilyId(family.id)}
                    onPointerLeave={() => !isMobile && setHoveredFamilyId(null)}
                  >
                    {/* Family Top Header Badge */}
                    <div
                      className={`gt-family-header ${isHeaderLit ? "lit" : "dormant"}`}
                      style={{
                        left: `${cx}px`,
                        top: `${geometry.headerTopY}px`,
                        width: `${Math.min(geometry.pillMaxWidth, 144)}px`,
                        height: `${geometry.headerHeight}px`,
                      }}
                    >
                      <FamilyLogo iconKey={family.iconKey} size={isMobile ? 16 : 19} color={family.colorBright} />
                      <span className="gt-family-header-text">
                        <strong>{family.name}</strong>
                        <small>{family.vendor}</small>
                      </span>
                    </div>

                    {/* Chronological Trunk Milestone Pills */}
                    {positionedTrunk.map(({ node, y }) => {
                      const isLit = progress >= node.progress;
                      const isFresh =
                        isLit && isMidGrowth && progress - node.progress < 0.065;
                      const isSelectedCard = activeCard?.item?.id === node.id;

                      return (
                        <button
                          key={node.id}
                          type="button"
                          data-genealogy-node={node.id}
                          className={`gt-node-pill ${isLit ? "lit" : "dormant"} ${isFresh ? "fresh" : ""} ${isSelectedCard ? "active" : ""}`}
                          style={{
                            left: `${cx}px`,
                            top: `${y}px`,
                            maxWidth: `${geometry.pillMaxWidth}px`,
                          }}
                          onPointerEnter={(e) => openCardFor(node, e.currentTarget, false)}
                          onPointerLeave={scheduleHideCard}
                          onFocus={(e) => openCardFor(node, e.currentTarget, false)}
                          onBlur={scheduleHideCard}
                          onClick={(e) => handleNodeClick(node, e.currentTarget)}
                          aria-label={`${formatDisplayDate(node.date)} ${node.title}，${node.tag}`}
                        >
                          <i className="gt-node-dot" aria-hidden="true" />
                          <span className="gt-node-name">{node.shortTitle}</span>
                          <time className="gt-node-date" dateTime={node.date}>
                            {formatShortDate(node.date)}
                          </time>
                        </button>
                      );
                    })}

                    {/* Bottom Solid Highlighted Flagship Capsule */}
                    <button
                      type="button"
                      data-genealogy-flagship={family.id}
                      className={`gt-flagship-capsule ${flagshipLit ? "lit" : "dormant"}`}
                      style={{
                        left: `${cx}px`,
                        top: `${geometry.flagshipTopY}px`,
                        width: `${Math.min(geometry.pillMaxWidth, 148)}px`,
                        height: `${geometry.flagshipHeight}px`,
                      }}
                      onPointerEnter={(e) => openCardFor(family.flagship, e.currentTarget, false)}
                      onPointerLeave={scheduleHideCard}
                      onFocus={(e) => openCardFor(family.flagship, e.currentTarget, false)}
                      onBlur={scheduleHideCard}
                      onClick={(e) => handleNodeClick(family.flagship, e.currentTarget)}
                      aria-label={`${family.name} 当前最新旗舰：${family.flagship.title} (${formatDisplayDate(family.flagship.date)})`}
                    >
                      <span className="gt-flagship-kicker">
                        旗舰 · {formatDisplayDate(family.flagship.date).slice(0, 7)}
                      </span>
                      <strong className="gt-flagship-name">{family.flagship.shortTitle}</strong>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Lightweight Playback Control Bar */}
      <footer className="gt-playback-dock" aria-label="时间演进播放控制">
        <div className="gt-dock-inner">
          <div className="gt-dock-transport">
            <button
              type="button"
              className={`gt-play-btn ${playing ? "playing" : ""}`}
              onClick={togglePlay}
              aria-label={playing ? "暂停演进播放" : "开始动态生长播放"}
              title={playing ? "暂停（空格）" : "播放演进动效（空格）"}
            >
              {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
              <span>{playing ? "暂停" : progress >= 0.998 ? "重播" : "播放"}</span>
            </button>

            <button
              type="button"
              className="gt-icon-btn"
              onClick={replay}
              aria-label="从 2017.06 重新播放"
              title="从 2017.06 重新生长"
            >
              <ArrowCounterClockwise size={15} />
            </button>
          </div>

          <div className="gt-dock-clock" aria-live="polite">
            <strong className="gt-clock-date">{currentMonthLabel}</strong>
            <span className="gt-clock-count">
              {litMilestoneCount}/{TOTAL_MILESTONE_COUNT}
            </span>
          </div>

          <div className="gt-slider-wrap">
            <input
              type="range"
              className="gt-time-slider"
              min={0}
              max={1000}
              step={1}
              value={Math.round(progress * 1000)}
              onChange={(e) => {
                setPlaying(false);
                setProgress(Number(e.currentTarget.value) / 1000);
              }}
              aria-label="拖动演进时间轴（2017.06 至 2026.12）"
              aria-valuetext={currentMonthLabel}
              style={{ "--slider-pct": `${(progress * 100).toFixed(2)}%` }}
            />
            {!isMobile && (
              <div className="gt-slider-ticks" aria-hidden="true">
                {YEAR_TICKS.map((year) => {
                  const pct = monthToProgress(year * 12) * 100;
                  return (
                    <button
                      key={year}
                      type="button"
                      className="gt-slider-tick"
                      style={{ left: `${pct.toFixed(2)}%` }}
                      onClick={() => jumpToYear(year)}
                    >
                      {String(year).slice(2)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="gt-speed-group" role="group" aria-label="播放倍速">
            {isMobile ? (
              <button
                type="button"
                className="gt-speed-btn active"
                onClick={cycleSpeed}
                aria-label={`当前倍速 ${speed} 倍，点击切换`}
              >
                {speed}×
              </button>
            ) : (
              SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`gt-speed-btn ${speed === opt ? "active" : ""}`}
                  onClick={() => setSpeed(opt)}
                  aria-pressed={speed === opt}
                >
                  {opt}×
                </button>
              ))
            )}
          </div>
        </div>
      </footer>

      {/* Floating Evidence Hover / Pinned Card */}
      {activeCard && (
        <aside
          className={`gt-evidence-card ${activeCard.placement}`}
          style={{
            left: `${activeCard.left}px`,
            top: `${activeCard.top}px`,
            width: `${activeCard.width}px`,
            "--card-color": activeCard.item.color || "#60a5fa",
          }}
          role="dialog"
          aria-label={`${activeCard.item.title} 实证详情`}
          onPointerEnter={cancelHideCard}
          onPointerLeave={scheduleHideCard}
        >
          <header className="gt-evidence-head">
            <div className="gt-evidence-brand">
              <FamilyLogo
                iconKey={
                  activeCard.item.familyId === "root"
                    ? "root"
                    : MODEL_FAMILIES.find((f) => f.id === activeCard.item.familyId)?.iconKey || "root"
                }
                size={18}
                color={activeCard.item.color}
              />
              <span className="gt-evidence-family">{activeCard.item.familyName}</span>
              <time className="gt-evidence-date" dateTime={activeCard.item.date}>
                {formatDisplayDate(activeCard.item.date)}
              </time>
            </div>
            {activeCard.pinned && (
              <button
                type="button"
                className="gt-evidence-close"
                onClick={() => setActiveCard(null)}
                aria-label="关闭实证卡片"
              >
                <X size={14} />
              </button>
            )}
          </header>

          <div className="gt-evidence-title-row">
            <strong>{activeCard.item.title}</strong>
            <span className="gt-evidence-tag">{activeCard.item.tag}</span>
          </div>

          <p className="gt-evidence-summary">{activeCard.item.summary}</p>

          <footer className="gt-evidence-foot">
            {activeCard.item.url ? (
              <a
                className="gt-evidence-source"
                href={activeCard.item.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{activeCard.item.sourceLabel}</span>
                <ArrowSquareOut size={13} />
              </a>
            ) : (
              <span className="gt-evidence-source muted">{activeCard.item.sourceLabel}</span>
            )}
            {activeCard.item.repoNode && onSelectRepoNode && (
              <button
                type="button"
                className="gt-evidence-drawer-btn"
                onClick={() => {
                  const target = activeCard.item.repoNode;
                  setActiveCard(null);
                  onSelectRepoNode(target);
                }}
              >
                <BookOpen size={13} />
                <span>档案</span>
              </button>
            )}
          </footer>
        </aside>
      )}
    </main>
  );
}
