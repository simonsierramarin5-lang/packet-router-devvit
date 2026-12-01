// HYPER DRIFT — Deterministic Daily 3D Track Generator (60-Second Sprint Course)

export const TRACK_LENGTH = 2650; // Total 3D distance to checkered finish arch
export const LANES = [-3.4, 0.0, 3.4];

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getUtcDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDayNumber(dateKey) {
  const epoch = Date.UTC(2026, 11, 1);
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.max(1, Math.floor((Date.UTC(y, m - 1, d) - epoch) / 86400000) + 1);
}

const DAILY_THEMES = [
  { name: "SOLAR OVERDRIVE", fog: [0.16, 0.07, 0.22], zenith: [0.02, 0.04, 0.12] },
  { name: "NEON CANYON", fog: [0.06, 0.13, 0.24], zenith: [0.02, 0.03, 0.09] },
  { name: "CRIMSON TURBINE", fog: [0.22, 0.06, 0.14], zenith: [0.03, 0.02, 0.10] },
  { name: "AURORA APEX", fog: [0.05, 0.18, 0.20], zenith: [0.02, 0.04, 0.11] }
];

export function generateDailyTrack(seedKey) {
  const rng = mulberry32(hashSeed(`hyper-drift-3d-v1:${seedKey}`));
  const theme = DAILY_THEMES[Math.floor(rng() * DAILY_THEMES.length)];

  const items = [];
  const towers = [];
  let idCounter = 1;

  // Roadside 3D megastructure towers on both flanks
  for (let dist = 24; dist < TRACK_LENGTH + 90; dist += 26) {
    const hL = 0.75 + rng() * 1.15;
    const hR = 0.75 + rng() * 1.15;
    towers.push({ x: -(9.8 + rng() * 6.5), zDist: dist, scaleY: hL });
    towers.push({ x: +(9.8 + rng() * 6.5), zDist: dist + 11, scaleY: hR });
  }

  // Generate balanced, exciting, 100% survivable 3D track segments from dist 55 -> TRACK_LENGTH - 55
  let prevSafeLane = 1;
  for (let dist = 58; dist < TRACK_LENGTH - 55; dist += 38) {
    const progress = dist / TRACK_LENGTH;
    const safeLane = Math.max(0, Math.min(2, prevSafeLane + (rng() < 0.35 ? -1 : rng() < 0.7 ? 1 : 0)));
    prevSafeLane = safeLane;

    const pattern = rng();

    if (pattern < 0.28) {
      // Turbo Gate on the racing line + 2 Laser Barriers blocking the other lanes (or 1 barrier early)
      items.push({ id: idCounter++, type: "gate", lane: safeLane, x: LANES[safeLane], zDist: dist, hit: false });
      for (let l = 0; l < 3; l++) {
        if (l === safeLane) continue;
        if (progress > 0.15 || l === (safeLane + 1) % 3) {
          items.push({ id: idCounter++, type: "barrier", lane: l, x: LANES[l], zDist: dist, hit: false });
        }
      }
      // Line of 3 crystals trailing out of the turbo gate
      for (let k = 1; k <= 2; k++) {
        items.push({ id: idCounter++, type: "crystal", lane: safeLane, x: LANES[safeLane], zDist: dist + k * 9, hit: false });
      }
    } else if (pattern < 0.50) {
      // 3D Launch Ramp right in front of a barrier + airborne crystals!
      items.push({ id: idCounter++, type: "ramp", lane: safeLane, x: LANES[safeLane], zDist: dist, hit: false });
      items.push({ id: idCounter++, type: "barrier", lane: safeLane, x: LANES[safeLane], zDist: dist + 10, hit: false });
      items.push({ id: idCounter++, type: "crystal", lane: safeLane, x: LANES[safeLane], yOffset: 1.85, zDist: dist + 10, hit: false });
      const side = (safeLane + 1) % 3;
      items.push({ id: idCounter++, type: "barrier", lane: side, x: LANES[side], zDist: dist + 4, hit: false });
    } else if (pattern < 0.78) {
      // Chicane slalom: 2 barriers leaving safeLane open + crystals guiding the drift line
      for (let l = 0; l < 3; l++) {
        if (l !== safeLane) {
          items.push({ id: idCounter++, type: "barrier", lane: l, x: LANES[l], zDist: dist, hit: false });
        }
      }
      for (let k = -1; k <= 1; k++) {
        items.push({ id: idCounter++, type: "crystal", lane: safeLane, x: LANES[safeLane], zDist: dist + k * 7, hit: false });
      }
    } else {
      // High-speed crystal & dual turbo gate rush!
      const alt = (safeLane + 1) % 3;
      items.push({ id: idCounter++, type: "gate", lane: safeLane, x: LANES[safeLane], zDist: dist, hit: false });
      items.push({ id: idCounter++, type: "crystal", lane: alt, x: LANES[alt], zDist: dist, hit: false });
      items.push({ id: idCounter++, type: "barrier", lane: 3 - safeLane - alt, x: LANES[3 - safeLane - alt], zDist: dist + 5, hit: false });
    }
  }

  // Checkered 3D Finish Arch
  items.push({ id: idCounter++, type: "finish", lane: 1, x: 0, zDist: TRACK_LENGTH, hit: false });

  return {
    seedKey,
    theme,
    trackLength: TRACK_LENGTH,
    totalGates: items.filter((i) => i.type === "gate").length,
    totalCrystals: items.filter((i) => i.type === "crystal").length,
    items,
    towers
  };
}

export function computeDriftStars(score, finished) {
  if (!finished) return 1;
  if (score >= 9000) return 3;
  if (score >= 5500) return 2;
  return 1;
}

export function buildDriftShareText({ dayNumber, dateKey, score, topSpeed, gatesHit, totalGates, maxCombo, finished, streak }) {
  const stars = computeDriftStars(score, finished);
  const starStr = "★".repeat(stars) + "☆".repeat(3 - stars);
  const barLen = 10;
  const filled = finished ? barLen : Math.max(1, Math.min(barLen - 1, Math.round((gatesHit / Math.max(1, totalGates)) * barLen)));
  const progressBar = "🟦".repeat(filled) + "⬛".repeat(barLen - filled) + (finished ? "🏁" : "💥");

  return [
    `🏎️ HYPER DRIFT 3D #${dayNumber} (${dateKey})`,
    `${starStr} · ${score.toLocaleString()} pts · ${topSpeed} km/h · ×${maxCombo} Combo${streak > 0 ? ` · 🔥${streak}d` : ""}`,
    `${progressBar} (${gatesHit}/${totalGates} Turbo Gates)`,
    `Can you beat my 3D daily run?`
  ].join("\n");
}
