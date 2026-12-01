// Packet Router — Deterministic Daily Network Routing Puzzle Engine
// Directions: 0 = North, 1 = East, 2 = South, 3 = West

export const DIR = { N: 0, E: 1, S: 2, W: 3 };
export const DR = [-1, 0, 1, 0];
export const DC = [0, 1, 0, -1];
export const OPP = [2, 3, 0, 1];

// Base port masks for rotation = 0 (bit 0=N, 1=E, 2=S, 3=W)
export const BASE_PORTS = {
  empty: 0b0000,
  firewall: 0b0000,
  straight: 0b0101,   // N + S
  corner: 0b0011,     // N + E
  tee: 0b0111,        // N + E + S
  cross: 0b1111,      // N + E + S + W
  source: 0b0001,     // single port pointing N at rot 0
  dest: 0b0001        // single port pointing N at rot 0
};

// Period of rotational symmetry (number of distinct orientations)
export const SYMMETRY_PERIOD = {
  empty: 1,
  firewall: 1,
  straight: 2,
  corner: 4,
  tee: 4,
  cross: 1,
  source: 4,
  dest: 4
};

export function rotateMask(mask, rot) {
  const r = ((rot % 4) + 4) % 4;
  let out = 0;
  for (let d = 0; d < 4; d++) {
    if (mask & (1 << d)) {
      out |= (1 << ((d + r) % 4));
    }
  }
  return out;
}

export function tilePorts(tile) {
  return rotateMask(BASE_PORTS[tile.type] || 0, tile.rot || 0);
}

// Fast deterministic PRNG (Mulberry32)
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
  // Puzzle #1 starts 2026-12-01 UTC
  const epoch = Date.UTC(2026, 11, 1);
  const [y, m, d] = dateKey.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  return Math.max(1, Math.floor((target - epoch) / 86400000) + 1);
}

// Determine tile type & exact solved rotation from a 4-bit connection mask
function maskToTile(mask, isEndpoint = false, endpointType = "source") {
  if (isEndpoint) {
    for (let rot = 0; rot < 4; rot++) {
      if (rotateMask(BASE_PORTS[endpointType], rot) === mask) {
        return { type: endpointType, rot };
      }
    }
  }
  for (const type of ["straight", "corner", "tee", "cross"]) {
    for (let rot = 0; rot < 4; rot++) {
      if (rotateMask(BASE_PORTS[type], rot) === mask) {
        return { type, rot };
      }
    }
  }
  return { type: "empty", rot: 0 };
}

// Generate a winding self-avoiding path of length 11..16 on a 6x6 grid
function generateWindingPath(size, rng) {
  for (let attempt = 0; attempt < 250; attempt++) {
    const startR = Math.floor(rng() * size);
    const startC = rng() < 0.5 ? 0 : Math.floor(rng() * 2);
    const visited = Array.from({ length: size }, () => Array(size).fill(false));
    const path = [{ r: startR, c: startC }];
    visited[startR][startC] = true;

    const targetLen = 11 + Math.floor(rng() * 6); // 11..16 cells

    while (path.length < targetLen) {
      const cur = path[path.length - 1];
      const neighbors = [];
      for (let d = 0; d < 4; d++) {
        const nr = cur.r + DR[d];
        const nc = cur.c + DC[d];
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
          // Slight preference for moving across the grid to create satisfying bends
          let weight = 1;
          if (nc > cur.c) weight += 0.35;
          // Count free onward neighbors to avoid dead ends
          let onward = 0;
          for (let d2 = 0; d2 < 4; d2++) {
            const rr = nr + DR[d2];
            const cc = nc + DC[d2];
            if (rr >= 0 && rr < size && cc >= 0 && cc < size && !visited[rr][cc]) onward++;
          }
          if (onward > 0 || path.length === targetLen - 1) {
            neighbors.push({ r: nr, c: nc, weight: weight + onward * 0.25 });
          }
        }
      }
      if (!neighbors.length) break;
      const totalW = neighbors.reduce((s, n) => s + n.weight, 0);
      let pick = rng() * totalW;
      let chosen = neighbors[0];
      for (const n of neighbors) {
        pick -= n.weight;
        if (pick <= 0) {
          chosen = n;
          break;
        }
      }
      visited[chosen.r][chosen.c] = true;
      path.push({ r: chosen.r, c: chosen.c });
    }

    const first = path[0];
    const last = path[path.length - 1];
    const dist = Math.abs(first.r - last.r) + Math.abs(first.c - last.c);
    if (path.length >= 10 && dist >= 4) {
      return path;
    }
  }

  // Deterministic guaranteed fallback snake path
  return [
    { r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }, { r: 1, c: 2 },
    { r: 2, c: 2 }, { r: 2, c: 3 }, { r: 3, c: 3 }, { r: 3, c: 4 },
    { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 5, c: 5 }
  ];
}

export function generatePuzzle(seedKey, options = {}) {
  const size = options.size || 6;
  const rng = mulberry32(hashSeed(`packet-router-v1:${seedKey}`));
  const path = generateWindingPath(size, rng);

  // Build solved connection masks along the primary path
  const masks = Array.from({ length: size }, () => Array(size).fill(0));
  const onPath = Array.from({ length: size }, () => Array(size).fill(false));

  for (let i = 0; i < path.length; i++) {
    const cur = path[i];
    onPath[cur.r][cur.c] = true;
    if (i > 0) {
      const prev = path[i - 1];
      for (let d = 0; d < 4; d++) {
        if (cur.r + DR[d] === prev.r && cur.c + DC[d] === prev.c) {
          masks[cur.r][cur.c] |= (1 << d);
          masks[prev.r][prev.c] |= (1 << OPP[d]);
        }
      }
    }
  }

  // Pick 2 relay checkpoints spaced cleanly along the main path
  const relayIdx1 = Math.max(2, Math.floor(path.length / 3));
  const relayIdx2 = Math.min(path.length - 3, Math.floor((2 * path.length) / 3));
  const relaySet = new Set([
    `${path[relayIdx1].r},${path[relayIdx1].c}`,
    `${path[relayIdx2].r},${path[relayIdx2].c}`
  ]);

  // Add 1 or 2 decorative T-branches off non-endpoint path nodes to create interesting choices
  let branchesAdded = 0;
  for (let i = 2; i < path.length - 2 && branchesAdded < 2; i++) {
    if (rng() > 0.35) continue;
    const node = path[i];
    for (let d = 0; d < 4; d++) {
      const nr = node.r + DR[d];
      const nc = node.c + DC[d];
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !onPath[nr][nc]) {
        masks[node.r][node.c] |= (1 << d);
        branchesAdded++;
        break;
      }
    }
  }

  // Construct grid with solved orientations first
  const grid = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      const key = `${r},${c}`;
      const isSource = r === path[0].r && c === path[0].c;
      const isDest = r === path[path.length - 1].r && c === path[path.length - 1].c;
      if (isSource) {
        const t = maskToTile(masks[r][c], true, "source");
        return { r, c, type: "source", rot: t.rot, solvedRot: t.rot, locked: true, relay: false };
      }
      if (isDest) {
        const t = maskToTile(masks[r][c], true, "dest");
        return { r, c, type: "dest", rot: t.rot, solvedRot: t.rot, locked: true, relay: false };
      }
      if (onPath[r][c]) {
        const t = maskToTile(masks[r][c]);
        return {
          r,
          c,
          type: t.type,
          rot: t.rot,
          solvedRot: t.rot,
          locked: false,
          relay: relaySet.has(key)
        };
      }
      // Off-path decoy tiles + firewalls
      const roll = rng();
      if (roll < 0.24) {
        return { r, c, type: "firewall", rot: 0, solvedRot: 0, locked: true, relay: false };
      }
      const decoyTypes = ["straight", "corner", "corner", "tee"];
      const dtype = decoyTypes[Math.floor(rng() * decoyTypes.length)];
      const drot = Math.floor(rng() * 4);
      return { r, c, type: dtype, rot: drot, solvedRot: drot, locked: false, relay: false };
    })
  );

  // Scramble rotatable path tiles deterministically and compute exact minimum clockwise clicks (par)
  let parClicks = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const cell = grid[path[i].r][path[i].c];
    const period = SYMMETRY_PERIOD[cell.type] || 1;
    if (period <= 1) continue;
    // Pick a non-zero offset so almost every path tile requires deliberate rotation
    const offset = rng() < 0.85 ? (1 + Math.floor(rng() * (period - 1))) : 0;
    cell.rot = (cell.solvedRot + offset) % 4;
    // Clockwise clicks needed to get from cell.rot back to cell.solvedRot (mod period)
    const clicksNeeded = (period - ((cell.rot - cell.solvedRot) % period + period) % period) % period;
    parClicks += clicksNeeded;
  }

  // Guarantee puzzle is NOT already solved at start
  const initialEval = evaluateGrid(grid);
  if (initialEval.solved) {
    const mid = grid[path[Math.floor(path.length / 2)].r][path[Math.floor(path.length / 2)].c];
    mid.rot = (mid.rot + 1) % 4;
    const period = SYMMETRY_PERIOD[mid.type] || 4;
    parClicks = Math.max(1, parClicks + (period - 1));
  }

  return {
    seedKey,
    size,
    grid,
    source: { r: path[0].r, c: path[0].c },
    dest: { r: path[path.length - 1].r, c: path[path.length - 1].c },
    relaysTotal: relaySet.size,
    par: Math.max(4, parClicks),
    pathLength: path.length
  };
}

// Flood-fill live electrical signal from Source through mutually matching ports
export function evaluateGrid(grid) {
  const size = grid.length;
  let source = null;
  let dest = null;
  let totalRelays = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c].type === "source") source = grid[r][c];
      if (grid[r][c].type === "dest") dest = grid[r][c];
      if (grid[r][c].relay) totalRelays++;
    }
  }

  const powered = Array.from({ length: size }, () => Array(size).fill(false));
  if (!source || !dest) {
    return { powered, relaysPowered: 0, totalRelays, destPowered: false, solved: false };
  }

  const queue = [{ r: source.r, c: source.c }];
  powered[source.r][source.c] = true;
  let relaysPowered = 0;

  while (queue.length) {
    const cur = queue.shift();
    const curTile = grid[cur.r][cur.c];
    if (curTile.relay) relaysPowered++;
    const curMask = tilePorts(curTile);

    for (let d = 0; d < 4; d++) {
      if (!(curMask & (1 << d))) continue;
      const nr = cur.r + DR[d];
      const nc = cur.c + DC[d];
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (powered[nr][nc]) continue;
      const nextTile = grid[nr][nc];
      const nextMask = tilePorts(nextTile);
      if (nextMask & (1 << OPP[d])) {
        powered[nr][nc] = true;
        queue.push({ r: nr, c: nc });
      }
    }
  }

  const destPowered = powered[dest.r][dest.c];
  const solved = destPowered && relaysPowered === totalRelays;
  return { powered, relaysPowered, totalRelays, destPowered, solved };
}

export function computeStars(moves, par) {
  if (moves <= par) return 3;
  if (moves <= par + 4) return 2;
  return 1;
}

// Generate spoiler-free emoji circuit grid for Reddit comments
export function buildShareText({ dayNumber, dateKey, moves, par, seconds, streak, grid, evalResult }) {
  const stars = computeStars(moves, par);
  const starStr = "★".repeat(stars) + "☆".repeat(3 - stars);
  const rows = grid.map((row, r) =>
    row.map((cell, c) => {
      if (cell.type === "source") return "🟦";
      if (cell.type === "dest") return "🟩";
      if (cell.type === "firewall") return "🟥";
      if (cell.relay && evalResult.powered[r][c]) return "🟨";
      if (evalResult.powered[r][c]) return "💠";
      return "⬛";
    }).join("")
  );

  return [
    `⚡ Packet Router #${dayNumber} (${dateKey})`,
    `${starStr} | ${moves} moves (Par ${par}) | ${seconds}s${streak > 0 ? ` | 🔥 ${streak}d streak` : ""}`,
    "",
    ...rows
  ].join("\n");
}
