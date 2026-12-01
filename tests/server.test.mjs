import test from "node:test";
import assert from "node:assert/strict";
import {
  claimShareCommentSlot,
  encodeLeaderboardScore,
  getLeaderboard,
  getPlayerInit,
  recordDailyCompletion,
  sanitizeShareText
} from "../src/server/store.mjs";

function createMockRedis() {
  const kv = new Map();
  const hashes = new Map();
  const zsets = new Map();

  return {
    async get(k) {
      return kv.has(k) ? kv.get(k) : undefined;
    },
    async set(k, v) {
      kv.set(k, String(v));
    },
    async hGet(k, field) {
      return hashes.get(k)?.get(field);
    },
    async hSet(k, obj) {
      if (!hashes.has(k)) hashes.set(k, new Map());
      const m = hashes.get(k);
      for (const [f, v] of Object.entries(obj)) m.set(f, String(v));
    },
    async zAdd(k, { member, score }) {
      if (!zsets.has(k)) zsets.set(k, new Map());
      zsets.get(k).set(member, score);
    },
    async zRange(k, start, stop) {
      const m = zsets.get(k);
      if (!m) return [];
      const sorted = [...m.entries()]
        .sort((a, b) => a[1] - b[1])
        .slice(start, stop + 1);
      return sorted.map(([member, score]) => ({ member, score }));
    }
  };
}

test("streaks increment across consecutive UTC days and reset on gaps", async () => {
  const redis = createMockRedis();

  const day1 = await recordDailyCompletion(redis, "alice", {
    dateKey: "2026-12-01",
    moves: 14,
    par: 14,
    seconds: 40,
    stars: 3
  });
  assert.equal(day1.streak, 1);

  // Re-playing the same day does not double-increment streak
  const day1Replay = await recordDailyCompletion(redis, "alice", {
    dateKey: "2026-12-01",
    moves: 13,
    par: 14,
    seconds: 32,
    stars: 3
  });
  assert.equal(day1Replay.streak, 1);
  assert.equal(day1Replay.improved, true);

  // Next consecutive UTC day increments streak to 2
  const day2 = await recordDailyCompletion(redis, "alice", {
    dateKey: "2026-12-02",
    moves: 15,
    par: 15,
    seconds: 45,
    stars: 3
  });
  assert.equal(day2.streak, 2);

  // Skipping a day resets streak back to 1
  const day4 = await recordDailyCompletion(redis, "alice", {
    dateKey: "2026-12-04",
    moves: 16,
    par: 15,
    seconds: 50,
    stars: 2
  });
  assert.equal(day4.streak, 1);
});

test("leaderboard ranks fewer moves first, then faster seconds, keeping personal best", async () => {
  const redis = createMockRedis();
  const dateKey = "2026-12-05";

  await recordDailyCompletion(redis, "slow_clean", { dateKey, moves: 12, par: 12, seconds: 90, stars: 3 });
  await recordDailyCompletion(redis, "fast_messy", { dateKey, moves: 15, par: 12, seconds: 20, stars: 2 });
  await recordDailyCompletion(redis, "pro_router", { dateKey, moves: 12, par: 12, seconds: 35, stars: 3 });

  // Worse replay by pro_router must NOT overwrite their personal best
  const worse = await recordDailyCompletion(redis, "pro_router", { dateKey, moves: 18, par: 12, seconds: 60, stars: 1 });
  assert.equal(worse.improved, false);

  const lb = await getLeaderboard(redis, dateKey, 10);
  assert.deepEqual(
    lb.map((r) => r.username),
    ["u/pro_router", "u/slow_clean", "u/fast_messy"]
  );
  assert.equal(lb[0].moves, 12);
  assert.equal(lb[0].seconds, 35);

  const init = await getPlayerInit(redis, "pro_router", dateKey);
  assert.equal(init.todayResult.moves, 12);
  assert.equal(init.streak, 1);
  assert.equal(encodeLeaderboardScore(12, 35), 1200035);
});

test("comment share guard prevents duplicate posts per user per day", async () => {
  const redis = createMockRedis();
  const first = await claimShareCommentSlot(redis, "simonsierramarin", "2026-12-01", "t3_abc123");
  assert.equal(first.allowed, true);

  const second = await claimShareCommentSlot(redis, "simonsierramarin", "2026-12-01", "t3_abc123");
  assert.equal(second.allowed, false);

  assert.equal(sanitizeShareText("PACKET ROUTER #1\n🟦⚡🟩"), "PACKET ROUTER #1\n🟦⚡🟩");
  assert.equal(sanitizeShareText("malicious spam payload"), "");
});
