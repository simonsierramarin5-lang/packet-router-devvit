# ⚡ PACKET ROUTER — Daily Network Circuit Puzzle for Reddit

**PACKET ROUTER** is a tactile, snackable daily 6×6 network routing puzzle built specifically for **Reddit Interactive Posts (Devvit Web)**.

Every day at **00:00 UTC**, every Redditor in the subreddit receives the exact same deterministic circuit puzzle. Rotate live fiber conduits to route power from **SRC** through both required **★ Relay Checkpoints** to the **DST Gateway** — avoiding **FW Firewall** blocks — in as few moves as possible, then drop your **spoiler-free emoji circuit grid** directly into the post's Reddit comments!

---

## 🎮 How to Play

1. **Tap / Click any unlocked tile** to rotate its conduit 90° clockwise.
2. **Watch live signal flow**: connected paths light up in glowing cyan in real time via instant breadth-first signal propagation.
3. **Hit both `★` Relays**: the destination **DST** gateway only unlocks when live signal flows through **both** required relay checkpoints simultaneously.
4. **Beat Par for ★★★**:
   - `★★★` — Solved at or under exact Par moves
   - `★★☆` — Within `+4` moves of Par
   - `★☆☆` — Circuit completed!
5. **Share in Reddit Comments**: Click **Post Grid to Reddit Comments** to post a clean, spoiler-free 6×6 emoji grid summarizing your move count, star rating, time, and daily streak.
6. **Keep Playing**: Switch to **Practice** mode anytime for endless freshly generated circuits while waiting for tomorrow's daily puzzle.

---

## ✨ Why It Fits Reddit's Game of the Day

- **Deterministic Daily Content**: Seeded by UTC calendar date (`YYYY-MM-DD`) via a Mulberry32 PRNG. Verified across **365 consecutive daily seeds** to guarantee every daily puzzle is unique, non-trivial at start, and 100% solvable.
- **Reddit-Native Social Loop**:
  - Subreddit-scoped **Daily Leaderboard** powered by Devvit Redis sorted sets (ranks fewest moves first, tie-broken by fastest time).
  - Persistent per-user **Daily Streaks** (`🔥`) across consecutive UTC days.
  - **One-click Spoiler-Free Comment Sharing** (`reddit.submitComment` with `runAs: "USER"` and duplicate-post guard).
  - Moderator menu action (`Create PACKET ROUTER Daily Post`) + automatic initial post creation on `onAppInstall`.
- **Crisp Polish & Audio**: Pure SVG vector conduits, smooth cumulative CSS rotation transitions, synthesized Web Audio API tactile clicks/relay chimes/win chords (with mute toggle), Hint highlighter, and responsive layout tuned to fit comfortably inside desktop and mobile Reddit post viewports.

---

## 🏗️ Project Structure

```text
packet-router-devvit/
├── devvit.json              # Devvit Web v1 app manifest (post, server, Redis, menu, triggers)
├── package.json             # Dependencies & scripts (test, build, preview, dev, deploy)
├── src/
│   ├── client/
│   │   ├── index.html       # Compact Reddit Interactive Post UI shell
│   │   ├── styles.css       # Cyber-circuit dark theme & responsive 6x6 grid
│   │   ├── engine.js        # Deterministic Mulberry32 daily circuit generator & BFS evaluator
│   │   ├── sound.js         # Zero-asset Web Audio API synthesizer
│   │   ├── api.js           # Devvit Web /api/* client with localStorage preview fallback
│   │   └── app.js           # Interactive game loop, overlays, leaderboard & share UX
│   └── server/
│       ├── index.mjs        # Devvit Web Express server (@devvit/web/server + Redis + Reddit API)
│       └── store.mjs        # Pure, unit-tested Redis leaderboard, streak & comment guard logic
├── scripts/
│   ├── build.mjs            # Copies client assets to dist/client & bundles server via esbuild
│   └── preview.mjs          # Zero-dependency standalone local HTTP server
└── tests/
    ├── engine.test.mjs      # Verifies 365 consecutive daily puzzles & signal propagation
    └── server.test.mjs      # Verifies Redis streaks, leaderboard ranking & spam guards
```

---

## 🚀 Running Locally & Deploying to Reddit (Devvit Web)

### 1. Run Unit Tests (Zero external installs needed)
```bash
npm test
```

### 2. Play Standalone Preview in Any Browser
```bash
npm run preview
# Open http://127.0.0.1:8788/
```

### 3. Deploy to Reddit as a Devvit Web Interactive Post
```bash
npm install
npx devvit login
npm run deploy
npx devvit playtest r/<your_test_subreddit>
```

Once installed on your test subreddit, either open the automatically created welcome post or use the subreddit moderator menu → **Create PACKET ROUTER Daily Post**.

---

## 📄 License

MIT License © 2026 Simón Sierra Marín.
