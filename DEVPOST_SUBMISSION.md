# Devpost Submission Kit — PACKET ROUTER (Reddit's Game of the Day Hackathon)

**Hackathon**: Reddit's Game of the Day Hackathon (`https://redditgameofday2026.devpost.com`)  
**Deadline**: December 8, 2026 @ 9:00 PM GMT-5  
**Demo Video**: Optional (not required by official rules!)

---

## Step-by-Step: Publish to Reddit Before Submitting on Devpost

Run these commands in **PowerShell** inside `C:\Users\HP\.gemini\antigravity\scratch\packet-router-devvit`:

```powershell
cd C:\Users\HP\.gemini\antigravity\scratch\packet-router-devvit
npm install
npm test
npx devvit login
npm run deploy
```

Then create (or use) a **public test subreddit with fewer than 200 members** (for example `r/packetrouter_demo`), and install/test your app there:

```powershell
npx devvit install r/YOUR_TEST_SUBREDDIT packet-router-daily
```

*(Important per hackathon rules: do **NOT** submit the app for public Reddit App Review before judging finishes!)*

Copy these 3 URLs into your Devpost submission form at `https://redditgameofday2026.devpost.com`:
1. **App Listing URL**: `https://developers.reddit.com/apps/packet-router-daily`
2. **Demo Post URL**: `https://www.reddit.com/r/YOUR_TEST_SUBREDDIT/comments/...` (the interactive post created automatically on install or via the mod menu)
3. **GitHub Repository URL**: `https://github.com/simonsierramarin5-lang/packet-router-devvit`

---

## Copy-Paste Devpost Fields (English)

### Project Name
`PACKET ROUTER`

### Tagline (max 60 chars)
`Daily 6x6 network routing puzzle built for Reddit threads.`

### Built With (Tags)
`devvit`, `javascript`, `express`, `redis`, `html5`, `css3`, `svg`, `web-audio-api`, `nodejs`

### About the Project (Paste directly into Devpost Story)

#### Inspiration
I study network infrastructure and data systems administration, and I love daily ritual puzzles like Wordle and Connections that turn a single Reddit thread into a lively competition. I wanted to bring the tactile satisfaction of routing live packets across a dark fiber switchboard into a 60-second daily game that feels truly native to Reddit posts — complete with subreddit leaderboards, streaks, and spoiler-free emoji grids players can drop straight into the comments.

#### What It Does
**PACKET ROUTER** is a daily 6×6 circuit-routing Interactive Post powered by **Devvit Web**:
- **One Shared Daily Circuit**: Every day at `00:00 UTC`, a deterministic Mulberry32 generator builds the exact same 6×6 network board for every player, complete with a **SRC** transmitter, two required **★ Relay Checkpoints**, **FW Firewall** obstacles, and a **DST** gateway.
- **Instant Live Signal Propagation**: Tap any unlocked conduit to rotate it 90° clockwise. A real-time breadth-first signal evaluator lights up connected fibers in glowing cyan and chimes when each relay activates.
- **Exact Par & Star Ratings**: Every generated puzzle calculates its exact clockwise Par moves (`★★★` at Par, `★★☆` within +4, `★☆☆` completed).
- **Reddit-Native Social Competition**:
  - **Subreddit Daily Leaderboard** stored in Devvit Redis sorted sets (fewest moves first, fastest time tie-breaker).
  - **Consecutive Daily Streaks** (`🔥`) tracked per Redditor in Redis.
  - **One-Click Spoiler-Free Comment Sharing** posts a clean 6×6 emoji grid to the post's Reddit comments (`reddit.submitComment` as the user, with a duplicate-post guard).
- **Endless Practice Mode**: After completing today's daily circuit, players can jump into unlimited practice puzzles while waiting for tomorrow's seed.

#### How I Built It
- **Frontend (`src/client/`)**: Zero-framework vanilla ES modules (`engine.js`, `app.js`, `sound.js`, `api.js`), vector SVG conduits with smooth cumulative CSS rotations, procedural Web Audio API sound effects (no heavy audio files), and a compact responsive layout tuned for both mobile and desktop Reddit post iframes.
- **Backend (`src/server/`)**: Devvit Web Express server (`@devvit/web/server`) integrating Redis (`zAdd`, `zRange`, `hSet`, `get`/`set`), Reddit API comment submission (`runAs: "USER"`), moderator menu actions (`Create PACKET ROUTER Daily Post`), and `onAppInstall` auto-posting.
- **Automated Verification (`tests/`)**: Automated Node test suites verifying **365 consecutive daily seeds** (determinism, non-solved start state, and 100% solvability through both relays) plus unit tests for Redis streak transitions, leaderboard tie-breaking, and duplicate-comment protection.

#### Challenges I Ran Into
Ensuring every procedurally generated 6×6 daily circuit is both interesting (winding paths with meaningful branches and firewalls) and guaranteed 100% solvable without deadlocks. I solved this by generating a randomized Hamiltonian-style winding route first, placing the two relays cleanly along the interior route, filling off-path cells with firewall blocks and decoy conduits, scrambling rotations with a deterministic PRNG, and verifying all 365 upcoming daily seeds via automated tests.

#### Accomplishments That I'm Proud Of
- Zero external asset bloat — crisp SVG conduits and Web Audio synthesis load instantaneously inside Reddit's feed.
- 365/365 consecutive daily puzzles verified solvable and deterministic by automated tests.
- Complete Reddit social loop: play in-feed → earn stars & streak → climb the subreddit leaderboard → post a spoiler-free grid in one tap.

#### What's Next for PACKET ROUTER
- Hard Mode 7×7 weekend circuits with dual-color wavelength multiplexing.
- Weekly subreddit tournament recaps automatically posted as pinned comments.
- Custom community-authored circuit challenges submitted via Reddit forms.
