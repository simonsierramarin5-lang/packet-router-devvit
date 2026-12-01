import test from "node:test";
import assert from "node:assert/strict";
import {
  generatePuzzle,
  evaluateGrid,
  computeStars,
  buildShareText,
  getDayNumber
} from "../src/client/engine.js";

test("365 consecutive daily seeds generate deterministic, un-solved, guaranteed-solvable puzzles", () => {
  const start = Date.UTC(2026, 11, 1);
  for (let i = 0; i < 365; i++) {
    const dt = new Date(start + i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    const p1 = generatePuzzle(key);
    const p2 = generatePuzzle(key);

    // Determinism check: identical seed produces identical board
    assert.equal(p1.par, p2.par);
    assert.equal(p1.source.r, p2.source.r);
    assert.equal(p1.dest.c, p2.dest.c);

    // Must NOT start already solved
    const initialEval = evaluateGrid(p1.grid);
    assert.equal(initialEval.solved, false, `Seed ${key} started already solved`);

    // Must have 2 relays and par >= 4
    assert.equal(p1.relaysTotal, 2);
    assert.ok(p1.par >= 4);

    // Restoring solvedRot on all cells MUST solve the puzzle and power all relays
    const solvedGrid = p1.grid.map((row) =>
      row.map((cell) => ({ ...cell, rot: cell.solvedRot }))
    );
    const solvedEval = evaluateGrid(solvedGrid);
    assert.equal(solvedEval.solved, true, `Seed ${key} failed solvability check`);
    assert.equal(solvedEval.relaysPowered, p1.relaysTotal);
    assert.equal(solvedEval.destPowered, true);
  }
});

test("computeStars and buildShareText produce clean Reddit comment summary", () => {
  assert.equal(computeStars(8, 10), 3);
  assert.equal(computeStars(12, 10), 2);
  assert.equal(computeStars(20, 10), 1);
  assert.equal(getDayNumber("2026-12-01"), 1);
  assert.equal(getDayNumber("2026-12-08"), 8);

  const p = generatePuzzle("2026-12-01");
  const solvedGrid = p.grid.map((row) =>
    row.map((cell) => ({ ...cell, rot: cell.solvedRot }))
  );
  const ev = evaluateGrid(solvedGrid);
  const text = buildShareText({
    dayNumber: 1,
    dateKey: "2026-12-01",
    moves: p.par,
    par: p.par,
    seconds: 28,
    streak: 3,
    grid: solvedGrid,
    evalResult: ev
  });
  assert.match(text, /Packet Router #1/);
  assert.match(text, /★★★/);
  assert.match(text, /🔥 3d streak/);
  assert.match(text, /🟦/);
  assert.match(text, /🟩/);
});
