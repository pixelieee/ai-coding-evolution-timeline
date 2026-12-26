import {
  MODEL_FAMILIES,
  TIMELINE_END_MONTH,
  TIMELINE_START_MONTH,
  monthToProgress,
  progressToMonth,
} from "./genealogyData.js";

// Chart spacing is editorial. Playback gives every calendar month its own time.
const EMPTY_MONTH_MS = 150;
const releaseMonths = new Set(
  MODEL_FAMILIES.flatMap((family) => family.milestones.map((node) => Math.floor(node.monthValue))),
);
const months = [];
for (let month = TIMELINE_START_MONTH; month <= TIMELINE_END_MONTH; month++) {
  const release = releaseMonths.has(month);
  const start = months.at(-1)?.end ?? 0;
  const duration = release ? 1050 : EMPTY_MONTH_MS;
  const span = Math.min(month + 1, TIMELINE_END_MONTH) - month;
  months.push({ month, release, start, duration, span, end: start + duration });
}

export const PLAYBACK_MS = months.at(-1).end;

export function playbackProgress(ms) {
  if (ms >= PLAYBACK_MS) return 1;
  const slot = months.find((item) => ms < item.end);
  const t = (ms - slot.start) / slot.duration;
  // Ease out so even late releases light up early enough to read.
  const fraction = slot.release ? 1 - (1 - t) ** 3 : t;
  return monthToProgress(slot.month + slot.span * fraction);
}

export function playbackTime(progress) {
  if (progress >= 1) return PLAYBACK_MS;
  const date = progressToMonth(progress);
  const slot = months[Math.floor(date) - TIMELINE_START_MONTH];
  const fraction = (date - slot.month) / slot.span;
  const t = slot.release ? 1 - Math.cbrt(1 - fraction) : fraction;
  return slot.start + slot.duration * t;
}

export function playbackReducer(state, action) {
  const { ms, lastFrame, speed } = state;
  switch (action.type) {
    case "seek":
      return { ...state, ms: playbackTime(action.progress), lastFrame: null };
    case "replay":
      return { ...state, ms: 0, lastFrame: action.now };
    case "toggle":
      if (lastFrame !== null) return { ...state, lastFrame: null };
      return { ...state, ms: ms === PLAYBACK_MS ? 0 : ms, lastFrame: action.now };
    case "speed":
    case "tick": {
      const nextSpeed = action.type === "speed" ? action.speed : speed;
      if (lastFrame === null) return { ...state, speed: nextSpeed };
      const now = Math.max(lastFrame, action.now);
      // After a stalled frame, slow down rather than skipping calendar labels.
      const step = Math.min((now - lastFrame) * speed, EMPTY_MONTH_MS);
      const next = Math.min(PLAYBACK_MS, ms + step);
      return { ms: next, speed: nextSpeed, lastFrame: next === PLAYBACK_MS ? null : now };
    }
    default:
      throw new Error(`Unknown playback action: ${action.type}`);
  }
}
