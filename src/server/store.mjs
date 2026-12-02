// Pure Redis-backed store for PACKET ROUTER daily streaks, leaderboards, and comment-share guards.
// Accepts any Devvit-compatible redis client ({ get, set, hGet, hSet, zAdd, zRange }).

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeDateKey(input) {
  if (typeof input === "string" && DATE_RE.test(input)) return input;
  return new Date().toISOString().slice(0, 10);
}

export function getPreviousUtcDateKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) - 86400000);
  return dt.toISOString().slice(0, 10);
}

export function encodeLeaderboardScore(moves, seconds) {
  const safeMoves = Math.max(1, Math.min(999, Math.round(Number(moves) || 999)));
  const safeSeconds = Math.max(0, Math.min(99999, Math.round(Number(seconds) || 0)));
  return safeMoves * 100000 + safeSeconds;
}

export function normalizeUsername(raw) {
  if (!raw || typeof raw !== "string") return "u/redditor";
  const trimmed = raw.trim().replace(/^u\//i, "");
  return trimmed ? `u/${trimmed}` : "u/redditor";
}

export async function getLeaderboard(redis, dateKey, limit = 10) {
  const key = `pr:lb:${dateKey}`;
  const metaKey = `pr:lbmeta:${dateKey}`;
  const entries = await redis.zRange(key, 0, limit - 1, { by: "rank" });
  if (!entries || !entries.length) return [];

  const rows = [];
  for (const item of entries) {
    const member = typeof item === "string" ? item : item.member;
    const rawMeta = await redis.hGet(metaKey, member);
    if (rawMeta) {
      try {
        const parsed = JSON.parse(rawMeta);
        rows.push({
          username: member,
          moves: parsed.moves,
          seconds: parsed.seconds,
          stars: parsed.stars
        });
        continue;
      } catch {}
    }
    const score = typeof item === "object" && typeof item.score === "number" ? item.score : 0;
    rows.push({
      username: member,
      moves: Math.floor(score / 100000),
      seconds: score % 100000,
      stars: 1
    });
  }
  return rows;
}

export async function getPlayerInit(redis, rawUsername, rawDateKey) {
  const dateKey = sanitizeDateKey(rawDateKey);
  const username = normalizeUsername(rawUsername);

  const [streakRaw, resultRaw, leaderboard] = await Promise.all([
    redis.get(`pr:user:${username}:streak`),
    redis.hGet(`pr:lbmeta:${dateKey}`, username),
    getLeaderboard(redis, dateKey, 10)
  ]);

  let todayResult = null;
  if (resultRaw) {
    try {
      todayResult = JSON.parse(resultRaw);
    } catch {}
  }

  return {
    dateKey,
    username,
    streak: Math.max(0, parseInt(streakRaw || "0", 10) || 0),
    todayResult,
    leaderboard
  };
}

export async function recordDailyCompletion(redis, rawUsername, payload) {
  const dateKey = sanitizeDateKey(payload?.dateKey);
  const username = normalizeUsername(rawUsername);
  const moves = Math.max(1, Math.min(999, Math.round(Number(payload?.moves) || 1)));
  const par = Math.max(1, Math.min(999, Math.round(Number(payload?.par) || moves)));
  const seconds = Math.max(0, Math.min(99999, Math.round(Number(payload?.seconds) || 0)));
  const stars = Math.max(1, Math.min(3, Math.round(Number(payload?.stars) || 1)));

  const streakKey = `pr:user:${username}:streak`;
  const lastDateKey = `pr:user:${username}:lastDate`;
  const [prevStreakRaw, lastSolvedDate] = await Promise.all([
    redis.get(streakKey),
    redis.get(lastDateKey)
  ]);

  let streak = Math.max(0, parseInt(prevStreakRaw || "0", 10) || 0);
  if (lastSolvedDate !== dateKey) {
    const yesterday = getPreviousUtcDateKey(dateKey);
    streak = lastSolvedDate === yesterday ? streak + 1 : 1;
    await Promise.all([
      redis.set(streakKey, String(streak)),
      redis.set(lastDateKey, dateKey)
    ]);
  }

  const lbKey = `pr:lb:${dateKey}`;
  const metaKey = `pr:lbmeta:${dateKey}`;
  const newScore = encodeLeaderboardScore(moves, seconds);

  let shouldUpdate = true;
  const existingRaw = await redis.hGet(metaKey, username);
  if (existingRaw) {
    try {
      const existing = JSON.parse(existingRaw);
      const existingScore = encodeLeaderboardScore(existing.moves, existing.seconds);
      if (existingScore <= newScore) {
        shouldUpdate = false;
      }
    } catch {}
  }

  if (shouldUpdate) {
    await Promise.all([
      redis.zAdd(lbKey, { member: username, score: newScore }),
      redis.hSet(metaKey, {
        [username]: JSON.stringify({ moves, par, seconds, stars })
      })
    ]);
  }

  const leaderboard = await getLeaderboard(redis, dateKey, 10);
  return {
    ok: true,
    dateKey,
    username,
    streak,
    improved: shouldUpdate,
    leaderboard
  };
}

export async function claimShareCommentSlot(redis, rawUsername, rawDateKey, postId) {
  const dateKey = sanitizeDateKey(rawDateKey);
  const username = normalizeUsername(rawUsername);
  const guardKey = `pr:shared:${postId || "post"}:${dateKey}:${username}`;
  const already = await redis.get(guardKey);
  if (already) {
    return { allowed: false, guardKey };
  }
  await redis.set(guardKey, "1");
  return { allowed: true, guardKey };
}

export function sanitizeShareText(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().slice(0, 600);
  if (!/^(🏎️\s*|🚀\s*)?(HYPER DRIFT|ORBIT SHOT|PACKET ROUTER)/.test(cleaned)) return "";
  return cleaned;
}
