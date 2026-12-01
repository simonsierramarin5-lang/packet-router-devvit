# 🏎️ HYPER DRIFT 3D — Daily WebGL 2.0 Hover-Racer for Reddit

**HYPER DRIFT 3D** is a real-time **60 FPS WebGL 2.0 3D hover-racer** built natively for **Reddit Interactive Posts (Devvit Web)**, powered by **10 custom 3D meshes sculpted and exported directly from Blender 5.2.2 LTS** (`meshes3d.js`) with zero external CDNs.

Every day at **00:00 UTC**, every Redditor races the **exact same 60-second 3D daily track** — banking through glowing octagonal Turbo Gates, launching off neon cyber-ramps, dodging triple-beam crimson laser barriers for `NEAR MISS! +150` bonuses, chaining `×5+` combos to recharge their orbiting 3D energy shield, and posting their daily run directly into the Reddit comments!

---

## 🎮 How to Play

1. Click **`RACE TODAY'S 3D TRACK`** (or tap/drag directly on the 3D highway).
2. **Steer:** `A / D`, `← / →`, or drag smoothly with mouse/touch.
3. **Jump:** `Space`, `↑`, `W`, or tap **`JUMP (SPACE)`** to leap cleanly over crimson laser barriers.
4. **Hit Golden Turbo Gates** for FOV speed warp (500+ km/h), combo multipliers, and **Shield Recharge** (3 gates restore your orbiting 3D cyan shield!).
5. **Share in Reddit Comments:** Cross the checkered 3D finish gantry and click **`Post Run to Reddit Comments`** to drop your daily telemetry bar directly into the thread.

---

## ✨ Engineering Highlights

- **Real-Time WebGL 2.0 3D Engine (`src/client/webgl3d.js`)**: Custom GLSL vertex & fragment shaders with Blinn-Phong metallic specular lighting, Fresnel edge rim glow, smooth atmospheric horizon fog, procedural sunset sky + mountain skyline + pinpoint circular stars, and reflective wet-asphalt highway with live underglow shadow.
- **10 Custom Blender 5.2 3D Meshes (`scripts/export_3d_meshes.py` → `src/client/meshes3d.js`)**: Sculpted swept-delta hover-jet (`664` tris), animated twin afterburners (`128` tris), orbiting 3D shield ring (`336` tris), octagonal turbo gates (`384` tris), armored triple-laser barriers (`396` tris), chevron launch ramps (`164` tris), gyro-ring crystals (`236` tris), stepped megacity skyscrapers (`256` tris), checkered finish gantry (`312` tris), and 3D spark shards.
- **Continuous Swept Collision Detection & Physics (`src/client/drift-app.js`)**: Frame-rate independent swept Z-segment intersection prevents high-speed tunneling at 520+ km/h, supports smooth 3D wedge ramp climbing, crisp fuselage hitboxes, and arcade near-miss scoring.
- **Deterministic 365-Day Tracks & Reddit Backend (`src/client/drift-engine.js`, `src/server/`)**: Verified across **365 consecutive UTC daily tracks**, backed by Devvit Web Express + Redis sorted-set Daily Leaderboards, streaks, 7-day archive (`◀ TODAY ▶`), Practice mode, and user-scoped Reddit comment sharing.

---

## 🚀 Run Locally & Deploy to Reddit

```bash
npm test         # Verifies all 10 Blender 3D meshes, 365 daily tracks & Redis store
npm run preview  # Play locally at http://127.0.0.1:8788/
npm run build    # Builds dist/client and dist/server/index.cjs
npx devvit upload
npx devvit install r/<your_test_subreddit> packetrouter-gg
```

---

## 📄 License

BSD-3-Clause / MIT © 2026 Simón Sierra Marín.
