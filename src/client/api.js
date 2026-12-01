// Devvit Web API client with graceful localStorage fallback for local preview
import { getUtcDateKey } from "./drift-engine.js";

const LOCAL_STATS_KEY = "packet_router_local_stats_v1";

function isStaticPreviewHost() {
  try {
    const h = window.location.hostname || "";
    return window.location.protocol === "file:" || h.endsWith("github.io");
  } catch {
    return false;
  }
}

function loadLocalStats() {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    username: "u/local_player",
    streak: 0,
    lastSolvedDate: null,
    dailyResults: {},
    leaderboard: {}
  };
}

function saveLocalStats(data) {
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(data));
  } catch {}
}

export async function fetchInit() {
  const dateKey = getUtcDateKey();
  if (!isStaticPreviewHost()) {
    try {
      const resp = await fetch(`/api/init?date=${encodeURIComponent(dateKey)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.dateKey) return { ...data, isDevvit: true };
      }
    } catch {}
  }

  const local = loadLocalStats();
  return {
    isDevvit: false,
    dateKey,
    username: local.username,
    streak: local.streak,
    todayResult: local.dailyResults[dateKey] || null,
    leaderboard: local.leaderboard[dateKey] || []
  };
}

export async function submitDailyScore({ dateKey, moves, par, seconds, stars }) {
  if (!isStaticPreviewHost()) {
    try {
      const resp = await fetch("/api/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateKey, moves, par, seconds, stars })
      });
      if (resp.ok) {
        return await resp.json();
      }
    } catch {}
  }

  // Local fallback
  const local = loadLocalStats();
  const prevDate = local.lastSolvedDate;
  if (prevDate !== dateKey) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    local.streak = prevDate === yesterday ? local.streak + 1 : 1;
    local.lastSolvedDate = dateKey;
  }
  const existing = local.dailyResults[dateKey];
  if (!existing || moves < existing.moves || (moves === existing.moves && seconds < existing.seconds)) {
    local.dailyResults[dateKey] = { moves, par, seconds, stars };
  }
  const board = local.leaderboard[dateKey] || [];
  const idx = board.findIndex((e) => e.username === local.username);
  const entry = { username: local.username, moves, seconds, stars };
  if (idx >= 0) board[idx] = entry;
  else board.push(entry);
  board.sort((a, b) => a.moves - b.moves || a.seconds - b.seconds);
  local.leaderboard[dateKey] = board.slice(0, 10);
  saveLocalStats(local);

  return {
    ok: true,
    streak: local.streak,
    leaderboard: local.leaderboard[dateKey]
  };
}

export async function postResultComment({ dateKey, shareText }) {
  if (!isStaticPreviewHost()) {
    try {
      const resp = await fetch("/api/share-comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateKey, shareText })
      });
      if (resp.ok) {
        return await resp.json();
      }
    } catch {}
  }
  return { ok: false, fallbackCopy: true };
}
