import test from "node:test";
import assert from "node:assert/strict";
import {
  CORE_CAPABILITIES,
  ENGINEERING_PROOF,
  FAQ_ITEMS,
  FORMAT_MATRIX,
  HOW_IT_WORKS_STEPS,
  PROBLEM_SOLUTIONS,
  SAMPLE_SCENARIOS,
  TAGLINE_REVEAL_LINES,
  computeCumulativeConfidence,
  filterFormatRows,
  getSafetyWritePlan,
  shouldAutostartStudio,
} from "./landingData";

test("computeCumulativeConfidence accumulates waterfall deltas up to active stage", () => {
  const stages = SAMPLE_SCENARIOS[0].stages;
  assert.equal(computeCumulativeConfidence(stages, 0), 22);
  assert.equal(computeCumulativeConfidence(stages, 2), 80);
  assert.equal(computeCumulativeConfidence(stages, 5), 98);
  assert.equal(computeCumulativeConfidence(stages, 99), 98);
  assert.equal(computeCumulativeConfidence(stages, -1), 0);
});

test("filterFormatRows filters container specs by category", () => {
  assert.equal(filterFormatRows(FORMAT_MATRIX, "all").length, 4);
  assert.deepEqual(
    filterFormatRows(FORMAT_MATRIX, "lossless").map((r) => r.format),
    ["FLAC"]
  );
  assert.deepEqual(
    filterFormatRows(FORMAT_MATRIX, "lossy").map((r) => r.format),
    ["MP3"]
  );
  assert.deepEqual(
    filterFormatRows(FORMAT_MATRIX, "uncompressed").map((r) => r.format),
    ["WAV", "AIFF"]
  );
});

test("getSafetyWritePlan returns zero-write dry-run and stream-copy live plans", () => {
  const dryRun = getSafetyWritePlan("dry-run");
  assert.match(dryRun.diskImpact, /0 bytes modified/i);
  assert.match(dryRun.commandPreview, /--dry-run/);

  const liveWrite = getSafetyWritePlan("live-write");
  assert.match(liveWrite.audioStreamPolicy, /-c:a copy/);
  assert.match(liveWrite.commandPreview, /-c:a copy/);
});

test("shouldAutostartStudio honors autostart query parameter and studio hash", () => {
  assert.equal(shouldAutostartStudio("?autostart=1", ""), true);
  assert.equal(shouldAutostartStudio("?view=studio", ""), true);
  assert.equal(shouldAutostartStudio("", "#studio"), true);
  assert.equal(shouldAutostartStudio("", ""), false);
  assert.equal(shouldAutostartStudio("?autostart=0", "#formats"), false);
});

test("all five core platform capabilities are represented with valid studio tabs", () => {
  assert.equal(CORE_CAPABILITIES.length, 5);
  const validTabs = new Set(["scan", "inject", "inspect", "convert", "settings"]);
  for (const cap of CORE_CAPABILITIES) {
    assert.ok(validTabs.has(cap.targetTab), `Invalid tab: ${cap.targetTab}`);
  }
});

test("landing page conversion sections have complete structured data", () => {
  assert.ok(TAGLINE_REVEAL_LINES.length >= 2);
  assert.equal(PROBLEM_SOLUTIONS.length, 4);
  assert.equal(HOW_IT_WORKS_STEPS.length, 3);
  assert.equal(ENGINEERING_PROOF.length, 4);
  assert.ok(FAQ_ITEMS.length >= 6 && FAQ_ITEMS.length <= 12);
});
