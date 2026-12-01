import { MESHES_3D } from "./meshes3d.js";
import { WebGL3DRenderer } from "./webgl3d.js";
import {
  buildDriftShareText,
  computeDriftStars,
  generateDailyTrack,
  getDayNumber,
  getUtcDateKey
} from "./drift-engine.js";
import { fetchInit, postResultComment, submitDailyScore } from "./api.js";
import { driftSound } from "./drift-sound.js";

function sweptOverlaps(prevDist, currDist, itemZ, halfZ) {
  const minZ = itemZ - halfZ;
  const maxZ = itemZ + halfZ;
  return currDist >= minZ && prevDist <= maxZ;
}

class HyperDriftApp {
  constructor() {
    this.canvas = document.getElementById("gl-canvas");
    this.fxCanvas = document.getElementById("fx-overlay");
    this.fxCtx = this.fxCanvas.getContext("2d");

    this.gl3d = new WebGL3DRenderer(this.canvas, MESHES_3D);

    this.mode = "daily";
    this.todayKey = getUtcDateKey();
    this.dayOffset = 0;
    this.dateKey = this.todayKey;
    this.dayNumber = getDayNumber(this.dateKey);
    this.practiceCount = 0;

    this.username = "u/local_player";
    this.streak = 0;
    this.leaderboard = [];

    this.track = null;
    this.state = "ready"; // ready | racing | crashed | finished
    this.time = 0;
    this.dist = 0;
    this.speed = 50;
    this.topSpeedKmh = 320;
    this.boostTimer = 0;

    // 3D Hover-Jet physics state
    this.jetX = 0;
    this.jetVX = 0;
    this.jetY = 0;
    this.jetVY = 0;
    this.jetRoll = 0;
    this.jetPitch = 0;
    this.camX = 0;
    this.camShake = 0;

    // Score & telemetry
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.gatesHit = 0;
    this.gatesSinceShield = 0;
    this.crystalsHit = 0;
    this.nearMisses = 0;
    this.shield = 1;
    this.invulnTimer = 0;
    this.startTimeMs = 0;
    this.lastShareText = "";

    // Input state
    this.keys = { left: false, right: false };
    this.pointerActive = false;
    this.pointerTargetX = null;

    // Real 3D WebGL Spark Particles + 2D HUD Popups
    this.sparks3d = [];
    this.popups = [];
    this.lastFrameTs = performance.now();
  }

  computeOffsetDateKey(baseDateKey, offsetDays) {
    const [y, m, d] = baseDateKey.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
    return dt.toISOString().slice(0, 10);
  }

  async boot() {
    this.bindControls();
    this.resizeOverlay();
    window.addEventListener("resize", () => this.resizeOverlay());

    const init = await fetchInit();
    this.todayKey = init.dateKey || getUtcDateKey();
    this.username = init.username || "u/local_player";
    this.streak = init.streak || 0;
    this.leaderboard = init.leaderboard || [];

    this.loadDaily(0);
    this.loop(performance.now());
  }

  resizeOverlay() {
    const rect = this.fxCanvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fxCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.fxCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = rect.width;
    this.cssH = rect.height;
  }

  loadDaily(offset = 0) {
    this.mode = "daily";
    this.dayOffset = Math.max(-6, Math.min(0, offset));
    this.dateKey = this.computeOffsetDateKey(this.todayKey, this.dayOffset);
    this.dayNumber = getDayNumber(this.dateKey);
    document.getElementById("tab-daily")?.classList.add("active");
    document.getElementById("tab-practice")?.classList.remove("active");
    document.getElementById("archive-bar")?.classList.remove("hidden");
    this.setupTrack(this.dateKey);
  }

  loadPractice() {
    this.mode = "practice";
    this.practiceCount += 1;
    document.getElementById("tab-daily")?.classList.remove("active");
    document.getElementById("tab-practice")?.classList.add("active");
    document.getElementById("archive-bar")?.classList.add("hidden");
    this.setupTrack(`practice-${this.todayKey}-${this.practiceCount}-${Date.now() % 997}`);
  }

  setupTrack(seedKey) {
    this.hideModals();
    this.track = generateDailyTrack(seedKey);
    this.resetRunState();
    this.state = "ready";
    document.getElementById("start-banner")?.classList.remove("hidden");
    this.updateHUD();
  }

  resetRunState() {
    if (this.track) {
      for (const item of this.track.items) {
        item.hit = false;
        item.nearMissed = false;
      }
    }
    this.dist = 0;
    this.speed = 50;
    this.topSpeedKmh = 320;
    this.boostTimer = 0;
    this.jetX = 0;
    this.jetVX = 0;
    this.jetY = 0;
    this.jetVY = 0;
    this.jetRoll = 0;
    this.jetPitch = 0;
    this.camX = 0;
    this.camShake = 0;
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.gatesHit = 0;
    this.gatesSinceShield = 0;
    this.crystalsHit = 0;
    this.nearMisses = 0;
    this.shield = 1;
    this.invulnTimer = 0;
    this.sparks3d = [];
    this.popups = [];
  }

  startRace() {
    this.hideModals();
    this.resetRunState();
    this.state = "racing";
    this.startTimeMs = Date.now();
    document.getElementById("start-banner")?.classList.add("hidden");
    driftSound.playBoost(1);
    this.spawnSparks3D(0, 0.4, 1.0, [0.15, 0.92, 1.0], 14);
    this.addPopup("GO!!", "#38bdf8");
    this.updateHUD();
  }

  triggerJump(impulse = 12.8) {
    if (this.state === "ready") {
      this.startRace();
      return;
    }
    if (this.state !== "racing") return;
    if (this.jetY <= 0.18) {
      this.jetVY = impulse;
      driftSound.playJump();
      this.spawnSparks3D(this.jetX, 0.2, 0.4, [0.1, 0.95, 0.72], 10);
    }
  }

  spawnSparks3D(x, y, z, color, count = 14) {
    for (let i = 0; i < count; i++) {
      this.sparks3d.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 14,
        vy: 2.5 + Math.random() * 8.5,
        vz: (Math.random() - 0.2) * 14 + 6,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        color
      });
    }
    if (this.sparks3d.length > 90) {
      this.sparks3d.splice(0, this.sparks3d.length - 90);
    }
  }

  addPopup(text, color = "#fde047") {
    this.popups.push({ text, color, life: 1.0, y: this.cssH * 0.34 });
  }

  async endRun(finished) {
    this.state = finished ? "finished" : "crashed";
    if (finished) {
      this.score += 1500 + this.shield * 500;
      driftSound.playFinish();
      this.spawnSparks3D(this.jetX, this.jetY + 0.6, 0, [0.12, 0.98, 0.68], 32);
      this.spawnSparks3D(this.jetX, this.jetY + 0.6, 0, [1.0, 0.82, 0.14], 24);
    } else {
      driftSound.playCrash();
      this.spawnSparks3D(this.jetX, this.jetY + 0.4, 0, [1.0, 0.18, 0.28], 32);
      this.spawnSparks3D(this.jetX, this.jetY + 0.4, 0, [1.0, 0.55, 0.10], 20);
    }

    const seconds = Math.max(1, Math.round((Date.now() - this.startTimeMs) / 1000));
    const stars = computeDriftStars(this.score, finished);

    if (this.mode === "daily" && this.dayOffset === 0) {
      const res = await submitDailyScore({
        dateKey: this.dateKey,
        moves: Math.max(1, 500 - Math.floor(this.score / 50)),
        par: 300,
        seconds,
        stars
      });
      if (res && typeof res.streak === "number") this.streak = res.streak;
      if (res && Array.isArray(res.leaderboard)) this.leaderboard = res.leaderboard;
    }

    this.lastShareText = buildDriftShareText({
      dayNumber: this.mode === "daily" ? this.dayNumber : this.practiceCount,
      dateKey: this.mode === "daily" ? this.dateKey : "Practice",
      score: Math.round(this.score),
      topSpeed: Math.round(this.topSpeedKmh),
      gatesHit: this.gatesHit,
      totalGates: this.track.totalGates,
      maxCombo: this.maxCombo,
      finished,
      streak: this.mode === "daily" ? this.streak : 0
    });

    document.getElementById("res-kicker").textContent = finished ? "CHECKERED FLAG · 3D DAILY COMPLETE" : "HULL IMPACT · RUN ENDED";
    document.getElementById("res-title").textContent = finished ? "FINISH LINE!" : "WIPED OUT!";
    document.getElementById("res-stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    document.getElementById("res-summary").textContent =
      `${Math.round(this.score).toLocaleString()} pts · Top ${Math.round(this.topSpeedKmh)} km/h · ${this.gatesHit}/${this.track.totalGates} Gates · ×${this.maxCombo} Combo`;
    document.getElementById("res-share").textContent = this.lastShareText;
    document.getElementById("res-toast").textContent = "";
    document.getElementById("modal-result")?.classList.remove("hidden");
    this.updateHUD();
  }

  update(dt) {
    this.time += dt;
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 3.6);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Update 3D spark particles even during crash/finish!
    for (let i = this.sparks3d.length - 1; i >= 0; i--) {
      const sp = this.sparks3d[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      sp.vy -= 18 * dt;
      sp.rx += 9 * dt;
      sp.ry += 7 * dt;
      sp.life -= dt;
      if (sp.life <= 0 || sp.y < -0.5) this.sparks3d.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].y -= dt * 52;
      this.popups[i].life -= dt * 1.15;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }

    if (this.state === "ready") {
      this.jetX = Math.sin(this.time * 0.9) * 1.1;
      this.jetRoll = -Math.cos(this.time * 0.9) * 0.16;
      this.jetY = 0.22 + Math.sin(this.time * 3.0) * 0.08;
      this.camX = this.jetX * 0.5;
      return;
    }

    if (this.state !== "racing") return;

    const prevDist = this.dist;
    const progress = Math.min(1, this.dist / this.track.trackLength);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    const targetSpeed = 52 + progress * 24 + (this.boostTimer > 0 ? 28 : 0);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);

    const kmh = Math.round(this.speed * 6.4);
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

    this.dist += this.speed * dt;
    this.score += this.speed * dt * 1.1 * (1 + (this.combo - 1) * 0.15);

    // Responsive Lateral Steering
    let steerInput = 0;
    if (this.keys.left) steerInput -= 1;
    if (this.keys.right) steerInput += 1;

    if (this.pointerActive && this.pointerTargetX !== null) {
      const diff = this.pointerTargetX - this.jetX;
      this.jetVX = Math.max(-18.5, Math.min(18.5, diff * 10.5));
    } else {
      const targetVX = steerInput * 14.5;
      this.jetVX += (targetVX - this.jetVX) * Math.min(1, dt * 15);
    }

    this.jetX = Math.max(-4.35, Math.min(4.35, this.jetX + this.jetVX * dt));
    const targetRoll = -this.jetVX * 0.038;
    this.jetRoll += (targetRoll - this.jetRoll) * Math.min(1, dt * 13);

    // 3D Vertical Jump Gravity
    if (this.jetY > 0 || this.jetVY !== 0) {
      this.jetVY -= 30.0 * dt;
      this.jetY += this.jetVY * dt;
      if (this.jetY <= 0) {
        this.jetY = 0;
        this.jetVY = 0;
      }
    }

    // Continuous Swept Collision Detection across [prevDist, this.dist] (Zero tunneling!)
    let onRampSlope = false;
    for (const item of this.track.items) {
      if (item.type === "finish") {
        if (!item.hit && sweptOverlaps(prevDist, this.dist, item.zDist, 1.0)) {
          item.hit = true;
          this.endRun(true);
          return;
        }
        continue;
      }

      // Skip items far behind or far ahead
      if (item.zDist < prevDist - 5 || item.zDist > this.dist + 5) continue;
      const dx = Math.abs(this.jetX - item.x);

      if (item.type === "ramp") {
        // Ride smoothly up the 3D wedge slope (length 4.8 -> zDist - 2.4 to zDist + 2.4)
        const rampStart = item.zDist - 2.4;
        const rampEnd = item.zDist + 2.4;
        if (dx < 1.48 && this.dist >= rampStart && prevDist <= rampEnd && this.jetY < 1.6) {
          const t = Math.max(0, Math.min(1, (this.dist - rampStart) / 4.8));
          const slopeY = t * 1.32;
          if (this.jetY <= slopeY + 0.15) {
            this.jetY = slopeY;
            this.jetPitch = 0.28;
            onRampSlope = true;
          }
          if (!item.hit && t >= 0.72) {
            item.hit = true;
            this.jetVY = 14.8;
            this.score += 250;
            driftSound.playJump();
            this.spawnSparks3D(this.jetX, this.jetY, 0.3, [0.1, 0.98, 0.68], 16);
            this.addPopup("AIR LAUNCH! +250", "#34d399");
          }
        }
        continue;
      }

      if (item.hit) continue;

      if (item.type === "gate" && sweptOverlaps(prevDist, this.dist, item.zDist, 1.2) && dx < 1.65) {
        item.hit = true;
        this.gatesHit += 1;
        this.gatesSinceShield += 1;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.boostTimer = 1.75;
        this.score += 450 * this.combo;
        this.camShake = 0.22;
        driftSound.playBoost(this.combo);
        this.spawnSparks3D(item.x, 1.0, 0, [1.0, 0.78, 0.12], 18);

        if (this.shield === 0 && this.gatesSinceShield >= 3) {
          this.shield = 1;
          this.gatesSinceShield = 0;
          this.addPopup("SHIELD RESTORED!", "#34d399");
        } else {
          this.addPopup(`TURBO ×${this.combo}! +${450 * this.combo}`, "#fde047");
        }
      } else if (item.type === "crystal" && sweptOverlaps(prevDist, this.dist, item.zDist, 1.1) && dx < 1.35) {
        const cy = item.yOffset || 0.85;
        if (Math.abs(this.jetY + 0.45 - cy) < 1.65) {
          item.hit = true;
          this.crystalsHit += 1;
          this.score += 150 * this.combo;
          driftSound.playCrystal(this.combo);
          this.spawnSparks3D(item.x, cy, 0, [0.12, 0.95, 0.88], 12);
          this.addPopup(`+${150 * this.combo}`, "#38bdf8");
        }
      } else if (item.type === "barrier" && sweptOverlaps(prevDist, this.dist, item.zDist, 0.85)) {
        // Fair, crisp fuselage hitbox (dx < 1.18, jetY < 1.05) — jumping clearly clears it!
        if (dx < 1.18 && this.jetY < 1.05) {
          item.hit = true;
          if (this.invulnTimer > 0) continue;
          if (this.shield > 0) {
            this.shield -= 1;
            this.gatesSinceShield = 0;
            this.combo = 1;
            this.invulnTimer = 1.5;
            this.camShake = 0.85;
            this.speed = Math.max(44, this.speed * 0.80);
            driftSound.playCrash();
            this.spawnSparks3D(this.jetX, 0.6, 0, [1.0, 0.2, 0.3], 24);
            this.addPopup("SHIELD ABSORBED!", "#fb7185");
          } else {
            this.camShake = 1.2;
            this.endRun(false);
            return;
          }
        } else if (!item.nearMissed && dx >= 1.18 && dx < 1.95 && this.jetY < 1.2) {
          // Exciting arcade Near-Miss reward!
          item.nearMissed = true;
          this.nearMisses += 1;
          this.score += 150;
          driftSound.playCrystal(2);
          this.spawnSparks3D(this.jetX, 0.45, 0, [1.0, 0.78, 0.14], 8);
          this.addPopup("NEAR MISS! +150", "#fbbf24");
        }
      }
    }

    if (!onRampSlope) {
      this.jetPitch = Math.max(-0.34, Math.min(0.42, this.jetVY * 0.026));
    }

    this.camX += (this.jetX * 0.56 - this.camX) * Math.min(1, dt * 7.5);
    this.updateHUD();
  }

  render3D() {
    if (!this.track) return;
    const boostAmt = Math.min(1, this.boostTimer * 0.8);
    const sx = this.camShake ? (Math.random() - 0.5) * this.camShake * 0.45 : 0;
    const sy = this.camShake ? (Math.random() - 0.5) * this.camShake * 0.35 : 0;

    const camPos = [this.camX + sx, 3.05 + this.jetY * 0.40 + sy, 6.10 + boostAmt * 0.72];
    const camTarget = [this.jetX * 0.74, 0.90 + this.jetY * 0.35, -15.0];
    const camUp = [Math.sin(-this.jetRoll * 0.35), Math.cos(-this.jetRoll * 0.35), 0];
    const fovDeg = 64 + boostAmt * 16;

    const scrollZ = this.state === "ready" ? this.time * 28 : this.dist;

    this.gl3d.beginFrame({
      time: this.time,
      camPos,
      camTarget,
      camUp,
      fovDeg,
      scrollZ,
      jetX: this.jetX,
      jetY: this.jetY,
      boost: boostAmt,
      fogColor: this.track.theme.fog,
      zenithColor: this.track.theme.zenith
    });

    // Stepped 3D Megacity Towers streaming along canyon flanks
    for (const tw of this.track.towers) {
      const worldZ = -(tw.zDist - scrollZ);
      if (worldZ > 16 || worldZ < -148) continue;
      this.gl3d.drawMesh("tower", tw.x, 0, worldZ, 0, 0, 0, 1, tw.scaleY, 1);
    }

    // 3D Track Obstacles, Turbo Gates, Ramps, Spinning Crystals & Checkered Finish Gantry
    for (const item of this.track.items) {
      if (item.hit && item.type === "crystal") continue;
      const worldZ = -(item.zDist - scrollZ);
      if (worldZ > 12 || worldZ < -145) continue;

      if (item.type === "barrier") {
        const tint = item.hit ? [0.35, 0.35, 0.35] : [1, 1, 1];
        this.gl3d.drawMesh("barrier", item.x, 0, worldZ, 0, 0, 0, 1, 1, 1, tint);
      } else if (item.type === "gate") {
        const tint = item.hit ? [0.45, 1.0, 0.75] : [1, 1, 1];
        this.gl3d.drawMesh("gate", item.x, 0, worldZ, 0, 0, 0, 1, 1, 1, tint);
      } else if (item.type === "ramp") {
        this.gl3d.drawMesh("ramp", item.x, 0, worldZ);
      } else if (item.type === "crystal") {
        const bob = (item.yOffset || 0.25) + Math.sin(this.time * 4.2 + item.id) * 0.18;
        this.gl3d.drawMesh("crystal", item.x, bob, worldZ, 0, this.time * 2.8 + item.id, 0);
      } else if (item.type === "finish") {
        this.gl3d.drawMesh("finish", 0, 0, worldZ);
      }
    }

    // Sculpted 3D Hover-Jet + Dynamic Afterburner Flame + Orbiting 3D Shield Ring
    const flicker = this.invulnTimer > 0 && Math.floor(this.time * 20) % 2 === 0;
    if (!flicker && this.state !== "crashed") {
      const hoverY = 0.22 + this.jetY + Math.sin(this.time * 6.5) * 0.04;
      const jetTint = this.boostTimer > 0 ? [1.14, 1.14, 1.24] : [1, 1, 1];
      this.gl3d.drawMesh("jet", this.jetX, hoverY, 0.0, this.jetPitch, 0, this.jetRoll, 1, 1, 1, jetTint);

      // Pulsing twin 3D afterburner cones seated flush inside the rear nozzles
      const flameStretch = 0.94 + boostAmt * 0.24 + Math.sin(this.time * 42) * 0.06;
      const flameTint = boostAmt > 0.1 ? [1.35, 0.78, 0.22] : [0.95, 1.15, 1.3];
      this.gl3d.drawMesh("flame", this.jetX, hoverY, 0.0, this.jetPitch, 0, this.jetRoll, 1, 1, flameStretch, flameTint);

      // Orbiting 3D Energy Shield Ring when shield is ON!
      if (this.shield > 0) {
        this.gl3d.drawMesh("shield", this.jetX, hoverY, 0.0, 0.15, this.time * 2.2, this.jetRoll * 0.5);
      }
    }

    // Real 3D WebGL Spark Shards
    for (const sp of this.sparks3d) {
      const s = Math.max(0.15, sp.life / sp.maxLife);
      this.gl3d.drawMesh("spark", sp.x, sp.y, sp.z, sp.rx, sp.ry, 0, s, s, s, sp.color);
    }

    this.renderOverlayFX(boostAmt);
  }

  renderOverlayFX(boostAmt) {
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    if (boostAmt > 0.05 && this.state === "racing") {
      ctx.save();
      const cx = this.cssW * 0.5;
      const cy = this.cssH * 0.45;
      ctx.strokeStyle = `rgba(125, 211, 252, ${(boostAmt * 0.45).toFixed(2)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2 + Math.sin(this.time * 8 + i) * 0.04;
        const r1 = Math.min(this.cssW, this.cssH) * (0.35 + ((this.time * 3 + i * 0.17) % 0.18));
        const r2 = r1 + 68 * boostAmt;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = "900 22px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 14;
      ctx.shadowColor = p.color;
      ctx.fillText(p.text, this.cssW * 0.5, p.y);
      ctx.restore();
    }
  }

  updateHUD() {
    const tag = document.getElementById("course-tag");
    if (tag) {
      if (this.mode !== "daily") tag.textContent = `PRACTICE #${this.practiceCount}`;
      else if (this.dayOffset < 0) tag.textContent = `ARCHIVE ${this.dayOffset}d`;
      else tag.textContent = `DAILY #${this.dayNumber}`;
    }

    const sub = document.getElementById("track-subtitle");
    if (sub && this.track) sub.textContent = `${this.track.theme.name} · 3D WEBGL`;

    document.getElementById("hud-score").textContent = Math.round(this.score).toLocaleString();
    document.getElementById("hud-speed").textContent = `${Math.round(this.speed * 6.4)}`;
    document.getElementById("hud-combo").textContent = `×${this.combo}`;
    document.getElementById("hud-shield").textContent = this.shield > 0 ? "ON" : "LOW";
    document.getElementById("hud-shield").className = "stat-v " + (this.shield > 0 ? "ok" : "warn");

    const pct = this.track ? Math.min(100, (this.dist / this.track.trackLength) * 100) : 0;
    const bar = document.getElementById("progress-fill");
    if (bar) bar.style.width = `${pct.toFixed(1)}%`;

    const archLabel = document.getElementById("archive-label");
    if (archLabel) archLabel.textContent = this.dayOffset === 0 ? "TODAY" : `DAY ${this.dayOffset}`;
    const prevBtn = document.getElementById("btn-prev-day");
    const nextBtn = document.getElementById("btn-next-day");
    if (prevBtn) prevBtn.disabled = this.dayOffset <= -6;
    if (nextBtn) nextBtn.disabled = this.dayOffset >= 0;
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.update(dt);
    this.render3D();
    requestAnimationFrame((t) => this.loop(t));
  }

  hideModals() {
    document.getElementById("modal-result")?.classList.add("hidden");
    document.getElementById("modal-lb")?.classList.add("hidden");
  }

  openLeaderboard() {
    const list = document.getElementById("lb-list");
    if (list) {
      if (!this.leaderboard.length) {
        list.innerHTML = `<li class="lb-item"><span>No daily runs finished yet — set the record!</span></li>`;
      } else {
        list.innerHTML = this.leaderboard
          .map(
            (e, i) => `
          <li class="lb-item">
            <span><span class="lb-rank">#${i + 1}</span>${escapeHtml(e.username)}</span>
            <span>${"★".repeat(e.stars || 1)} · ${e.seconds}s</span>
          </li>`
          )
          .join("");
      }
    }
    document.getElementById("modal-lb")?.classList.remove("hidden");
  }

  bindControls() {
    document.getElementById("btn-start-race")?.addEventListener("click", () => this.startRace());
    document.getElementById("tab-daily")?.addEventListener("click", () => this.loadDaily(0));
    document.getElementById("tab-practice")?.addEventListener("click", () => this.loadPractice());
    document.getElementById("btn-prev-day")?.addEventListener("click", () => this.loadDaily(this.dayOffset - 1));
    document.getElementById("btn-next-day")?.addEventListener("click", () => this.loadDaily(this.dayOffset + 1));
    document.getElementById("btn-lb")?.addEventListener("click", () => this.openLeaderboard());
    document.getElementById("btn-close-lb")?.addEventListener("click", () => this.hideModals());

    document.getElementById("btn-sound")?.addEventListener("click", (e) => {
      driftSound.muted = !driftSound.muted;
      e.currentTarget.classList.toggle("active", !driftSound.muted);
      document.getElementById("ico-on")?.classList.toggle("hidden", driftSound.muted);
      document.getElementById("ico-off")?.classList.toggle("hidden", !driftSound.muted);
    });

    document.getElementById("btn-retry")?.addEventListener("click", () => this.startRace());
    document.getElementById("btn-practice-next")?.addEventListener("click", () => this.loadPractice());
    document.getElementById("btn-jump-mobile")?.addEventListener("click", () => this.triggerJump());

    document.getElementById("btn-copy-res")?.addEventListener("click", async () => {
      const toast = document.getElementById("res-toast");
      try {
        await navigator.clipboard.writeText(this.lastShareText);
        toast.textContent = "Copied 3D run scorecard to clipboard!";
      } catch {
        toast.textContent = "Copy the scorecard above.";
      }
    });

    document.getElementById("btn-post-reddit")?.addEventListener("click", async () => {
      const toast = document.getElementById("res-toast");
      const res = await postResultComment({ dateKey: this.dateKey, shareText: this.lastShareText });
      if (res.ok) {
        toast.textContent = "Posted your 3D daily run to Reddit comments!";
      } else {
        try { await navigator.clipboard.writeText(this.lastShareText); } catch {}
        toast.textContent = "Copied! Paste your run into the Reddit comments.";
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.keys.right = true;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        this.triggerJump();
      }
      if (e.key === "r" || e.key === "R") this.startRace();
      if (e.key === "Escape") this.hideModals();
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.keys.right = false;
    });

    const mapPointerToLaneX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      return Math.max(-4.35, Math.min(4.35, norm * 5.6));
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.state === "ready") this.startRace();
      this.pointerActive = true;
      this.pointerTargetX = mapPointerToLaneX(e.clientX);
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.pointerActive) return;
      this.pointerTargetX = mapPointerToLaneX(e.clientX);
    });
    window.addEventListener("pointerup", () => {
      this.pointerActive = false;
      this.pointerTargetX = null;
    });
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const app = new HyperDriftApp();
window.__HYPER_DRIFT__ = app;
app.boot();
