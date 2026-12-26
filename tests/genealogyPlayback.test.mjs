import test from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_FAMILIES,
  TIMELINE_END_MONTH,
  TIMELINE_START_MONTH,
  monthToProgress,
  progressToMonth,
} from "../src/genealogyData.js";
import { PLAYBACK_MS, playbackProgress, playbackReducer, playbackTime } from "../src/genealogyPlayback.js";

const nodes = MODEL_FAMILIES.flatMap((family) => family.milestones);
const monthAt = (ms) => Math.floor(progressToMonth(playbackProgress(ms)));

function advance(state, duration) {
  const start = state.lastFrame;
  for (let dt = 16; dt < duration; dt += 16) {
    state = playbackReducer(state, { type: "tick", now: start + dt });
  }
  return playbackReducer(state, { type: "tick", now: start + duration });
}

test("1× visits each calendar month, leaving time to read even the last release", () => {
  let elapsed = 0;
  for (let month = TIMELINE_START_MONTH; month <= TIMELINE_END_MONTH; month++) {
    const releases = nodes.filter((node) => Math.floor(node.monthValue) === month);
    assert.equal(monthAt(elapsed), month);
    assert.equal(playbackTime(monthToProgress(month)), elapsed);
    elapsed += releases.length ? 1050 : 150;
    assert.equal(monthAt(elapsed - 1), month);
    for (const node of releases) {
      assert.ok(playbackProgress(elapsed - 600) >= node.progress, node.title);
    }
  }
  assert.equal(PLAYBACK_MS, elapsed);
  assert.equal(playbackProgress(elapsed), 1);
});

test("December playback lights releases by day before the final hold", () => {
  const december = nodes.filter((node) => node.date.startsWith("2026-12"));
  const counts = [0, 80, 150, 200, 340, 390, 460].map(
    (ms) => december.filter((node) => node.progress <= playbackProgress(PLAYBACK_MS - 1050 + ms)).length,
  );
  assert.deepEqual(counts, [0, 2, 3, 4, 5, 6, 7]);
});

test("all speeds scale both kinds of month and switching accounts for time at the old speed", () => {
  const start = playbackTime(monthToProgress(2026 * 12 + 2));
  for (const speed of [0.5, 1, 2, 4]) {
    const march = { ms: start, lastFrame: 0, speed };
    const april = advance(march, 1050 / speed);
    assert.equal(monthAt(april.ms), 2026 * 12 + 3);
    const may = advance(april, 150 / speed);
    assert.equal(monthAt(may.ms), 2026 * 12 + 4);
  }
  const switched = playbackReducer({ ms: 0, lastFrame: 10, speed: 2 }, { type: "speed", speed: 0.5, now: 60 });
  assert.equal(playbackReducer(switched, { type: "tick", now: 160 }).ms, 150);
});

test("a delayed animation frame cannot skip an entire calendar month", () => {
  for (const speed of [0.5, 1, 2, 4]) {
    const delayed = playbackReducer({ ms: 0, lastFrame: 0, speed }, { type: "tick", now: 560 });
    assert.equal(monthAt(delayed.ms), TIMELINE_START_MONTH + 1);
    assert.equal(playbackReducer(delayed, { type: "tick", now: 576 }).ms, 150 + speed * 16);
  }
});

test("seeking preserves every slider position and ignores queued frames until resumed", () => {
  const running = { ms: 100, lastFrame: 10, speed: 1 };
  for (let i = 0; i <= 1000; i++) {
    const progress = i / 1000;
    const sought = playbackReducer(running, { type: "seek", progress });
    assert.ok(Math.abs(playbackProgress(sought.ms) - progress) < 1e-10);
    assert.equal(sought.lastFrame, null);
    assert.deepEqual(playbackReducer(sought, { type: "tick", now: 200 }), sought);
  }
});

test("pause near the end resumes in December, completion and explicit replay restart at zero", () => {
  const nearEnd = { ms: playbackTime(0.999), lastFrame: 100, speed: 2 };
  const paused = playbackReducer(nearEnd, { type: "toggle", now: 100 });
  assert.deepEqual(playbackReducer(paused, { type: "tick", now: 5000 }), paused);
  const resumed = playbackReducer(paused, { type: "toggle", now: 6000 });
  assert.equal(resumed.ms, nearEnd.ms);
  const done = advance(resumed, 1000);
  assert.deepEqual(done, { ms: PLAYBACK_MS, lastFrame: null, speed: 2 });
  const restarted = playbackReducer(done, { type: "toggle", now: 7100 });
  assert.deepEqual(restarted, { ms: 0, lastFrame: 7100, speed: 2 });
  const replay = playbackReducer(resumed, { type: "replay", now: 7200 });
  assert.deepEqual(playbackReducer(replay, { type: "tick", now: 7190 }), { ms: 0, lastFrame: 7200, speed: 2 });
});
