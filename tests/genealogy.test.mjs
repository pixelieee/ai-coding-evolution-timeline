import test from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_FAMILIES,
  computeTrunkPositions,
  formatMonthNumeric,
  monthToProgress,
  parseDateToMonth,
  progressToMonth,
} from "../src/genealogyData.js";

test("each family has one sourced flagship and keeps newer variants on the trunk", () => {
  assert.equal(MODEL_FAMILIES.length, 9);
  for (const { id, flagship, trunkNodes, milestones } of MODEL_FAMILIES) {
    assert.deepEqual(milestones.filter((node) => node.isFlagship), [flagship], id);
    assert.match(flagship.url, /^https:\/\//, id);
    assert.equal(trunkNodes.length, milestones.length - 1, id);
    assert.deepEqual(milestones.map((node) => node.date), milestones.map((node) => node.date).sort(), id);
  }
  for (const [id, flagshipTitle, variantTitle] of [
    ["qwen", "Qwen4-Max", "Qwen4-35B-A3B"],
    ["gemini", "Gemini 4 Carbon", "Gemini 4 Neon"],
    ["kimi", "Kimi K3.1 Pro", "Kimi K3.2 Flash"],
  ]) {
    const { flagship, trunkNodes } = MODEL_FAMILIES.find((family) => family.id === id);
    assert.equal(flagship.title, flagshipTitle);
    assert.equal(trunkNodes.at(-1).title, variantTitle);
    assert.ok(trunkNodes.at(-1).progress > flagship.progress);
  }
});

test("December releases light up in sequence before playback ends", () => {
  const releases = MODEL_FAMILIES.flatMap((family) => family.milestones)
    .filter((node) => node.date.startsWith("2026-12"))
    .sort((a, b) => a.progress - b.progress);
  assert.deepEqual(releases.map(({ title, date }) => [title, date]), [
    ["Qwen4-35B-A3B", "2026-12-04"],
    ["MiniMax M4", "2026-12-04"],
    ["GPT-6.3 Astra", "2026-12-11"],
    ["DeepSeek-V4.1-Flash-1214", "2026-12-14"],
    ["Claude Opus 5.6 / Sonnet 5.6", "2026-12-21"],
    ["Kimi K3.2 Flash", "2026-12-22"],
    ["GLM-5.4", "2026-12-24"],
  ]);
  assert.ok(monthToProgress(parseDateToMonth("2026-12-01")) < releases[0].progress);
  assert.ok(releases[1].progress < releases[2].progress);
  assert.ok(releases[2].progress < releases[3].progress);
  assert.ok(releases[3].progress < releases[4].progress);
  assert.ok(releases[4].progress < releases[5].progress);
  assert.ok(releases[5].progress < releases[6].progress);
  assert.ok(releases[6].progress < 1);
  assert.equal(formatMonthNumeric(progressToMonth(1)), "2026.12");
});

test("all trunk nodes fit between headers and flagship capsules on compact canvases", () => {
  for (const [top, bottom, gap] of [[90, 392, 30], [204, 550, 34]]) {
    for (const { id, trunkNodes } of MODEL_FAMILIES) {
      const positions = computeTrunkPositions(trunkNodes, top, bottom, gap);
      assert.ok(positions[0].y >= top && positions.at(-1).y <= bottom, id);
      positions.slice(1).forEach(({ y }, i) => assert.ok(y >= positions[i].y + gap - 1e-9, id));
    }
  }
});
