import test from "node:test";
import assert from "node:assert/strict";
import {
  TRACK_LENGTH,
  buildDriftShareText,
  computeDriftStars,
  generateDailyTrack
} from "../src/client/drift-engine.js";
import { MESHES_3D } from "../src/client/meshes3d.js";

test("Blender 5.2 exported 3D meshes are non-empty valid triangulated geometry", () => {
  for (const name of ["jet", "flame", "shield", "barrier", "gate", "ramp", "crystal", "tower", "finish", "spark"]) {
    const m = MESHES_3D[name];
    assert.ok(m, `Missing 3D mesh: ${name}`);
    assert.ok(m.p.length > 0 && m.p.length % 9 === 0, `${name} positions must be triangles`);
    assert.equal(m.p.length, m.n.length, `${name} normals must match positions`);
    assert.equal(m.p.length, m.c.length, `${name} colors must match positions`);
    assert.equal(m.p.length / 3, m.e.length, `${name} emissive must match vertices`);
  }
});

test("365 consecutive daily 3D tracks are deterministic with finish arch and turbo gates", () => {
  const start = Date.UTC(2026, 11, 1);
  for (let i = 0; i < 365; i++) {
    const dateKey = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const t1 = generateDailyTrack(dateKey);
    const t2 = generateDailyTrack(dateKey);
    assert.equal(t1.trackLength, TRACK_LENGTH);
    assert.equal(t1.items.length, t2.items.length);
    assert.ok(t1.totalGates >= 5);
    assert.ok(t1.items.some((x) => x.type === "finish" && x.zDist === TRACK_LENGTH));
  }
  assert.equal(computeDriftStars(9800, true), 3);
  const share = buildDriftShareText({
    dayNumber: 1,
    dateKey: "2026-12-01",
    score: 9850,
    topSpeed: 492,
    gatesHit: 12,
    totalGates: 15,
    maxCombo: 6,
    finished: true,
    streak: 2
  });
  assert.match(share, /HYPER DRIFT 3D #1/);
  assert.match(share, /492 km\/h/);
});
