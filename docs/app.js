import {
  generatePuzzle,
  evaluateGrid,
  computeStars,
  buildShareText,
  getUtcDateKey,
  getDayNumber,
  SYMMETRY_PERIOD
} from "./engine.js";
import { sound } from "./sound.js";
import { fetchInit, submitDailyScore, postResultComment } from "./api.js";

class PacketRouterApp {
  constructor() {
    this.mode = "daily"; // "daily" | "practice"
    this.practiceCounter = 1;
    this.dateKey = getUtcDateKey();
    this.dayNumber = getDayNumber(this.dateKey);
    this.streak = 0;
    this.username = "u/player";
    this.isDevvit = false;
    this.leaderboard = [];

    this.puzzle = null;
    this.visualAngles = [];
    this.moves = 0;
    this.seconds = 0;
    this.timerId = null;
    this.solved = false;
    this.prevRelaysLit = 0;
    this.lastShareText = "";
  }

  async boot() {
    const init = await fetchInit();
    this.dateKey = init.dateKey || getUtcDateKey();
    this.dayNumber = getDayNumber(this.dateKey);
    this.streak = init.streak || 0;
    this.username = init.username || "u/player";
    this.isDevvit = Boolean(init.isDevvit);
    this.leaderboard = init.leaderboard || [];

    this.bindControls();
    this.loadDaily();
    this.updateHeaderMeta();
  }

  updateHeaderMeta() {
    const sub = document.getElementById("day-subtitle");
    if (sub) {
      sub.textContent = this.mode === "daily"
        ? `DAILY #${this.dayNumber} · ${this.dateKey}`
        : `PRACTICE #${this.practiceCounter}`;
    }
    const streakEl = document.getElementById("hud-streak");
    if (streakEl) streakEl.textContent = `🔥 ${this.streak}`;
  }

  startPuzzle(seedKey) {
    this.stopTimer();
    this.puzzle = generatePuzzle(seedKey);
    this.visualAngles = this.puzzle.grid.map((row) =>
      row.map((cell) => cell.rot * 90)
    );
    this.moves = 0;
    this.seconds = 0;
    this.solved = false;
    this.prevRelaysLit = 0;

    this.buildBoardDom();
    this.refreshEvaluation(false);
    this.updateHeaderMeta();
  }

  loadDaily() {
    this.mode = "daily";
    document.getElementById("tab-daily")?.classList.add("active");
    document.getElementById("tab-practice")?.classList.remove("active");
    this.startPuzzle(this.dateKey);
  }

  loadPractice() {
    this.mode = "practice";
    this.practiceCounter += 1;
    document.getElementById("tab-practice")?.classList.add("active");
    document.getElementById("tab-daily")?.classList.remove("active");
    this.startPuzzle(`practice-${Date.now()}-${this.practiceCounter}`);
    this.hideOverlays();
    this.startTimer();
  }

  startTimer() {
    if (this.timerId || this.solved) return;
    this.timerId = setInterval(() => {
      this.seconds += 1;
      const el = document.getElementById("hud-time");
      if (el) el.textContent = `${this.seconds}s`;
    }, 1000);
  }

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  tileSvgMarkup(type) {
    switch (type) {
      case "straight":
        return `<svg class="tile-svg" viewBox="0 0 100 100"><path class="pipe-line" d="M50 0 V100"/><path class="pipe-pulse" d="M50 0 V100"/></svg>`;
      case "corner":
        return `<svg class="tile-svg" viewBox="0 0 100 100"><path class="pipe-line" d="M50 0 V50 H100"/><path class="pipe-pulse" d="M50 0 V50 H100"/></svg>`;
      case "tee":
        return `<svg class="tile-svg" viewBox="0 0 100 100"><path class="pipe-line" d="M50 0 V100 M50 50 H100"/><path class="pipe-pulse" d="M50 0 V100 M50 50 H100"/></svg>`;
      case "cross":
        return `<svg class="tile-svg" viewBox="0 0 100 100"><path class="pipe-line" d="M50 0 V100 M0 50 H100"/><path class="pipe-pulse" d="M50 0 V100 M0 50 H100"/></svg>`;
      case "source":
      case "dest":
        return `<svg class="tile-svg" viewBox="0 0 100 100"><path class="pipe-line" d="M50 0 V50"/><path class="pipe-pulse" d="M50 0 V50"/></svg>`;
      default:
        return "";
    }
  }

  buildBoardDom() {
    const board = document.getElementById("board-grid");
    if (!board) return;
    board.innerHTML = "";

    for (let r = 0; r < this.puzzle.size; r++) {
      for (let c = 0; c < this.puzzle.size; c++) {
        const cell = this.puzzle.grid[r][c];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tile-btn";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.setAttribute("aria-label", `Row ${r + 1} Column ${c + 1} ${cell.type}`);

        if (cell.locked) btn.classList.add("is-locked");
        if (cell.type === "firewall") btn.classList.add("is-firewall");
        if (cell.type === "dest") btn.classList.add("is-dest");

        const rotor = document.createElement("div");
        rotor.className = "tile-rotor";
        rotor.style.transform = `rotate(${this.visualAngles[r][c]}deg)`;
        rotor.innerHTML = this.tileSvgMarkup(cell.type);
        btn.appendChild(rotor);

        // Static non-rotating overlay badge
        if (cell.type === "source" || cell.type === "dest" || cell.type === "firewall" || cell.relay) {
          const badge = document.createElement("div");
          badge.className = "node-badge";
          if (cell.type === "source") {
            badge.innerHTML = `<span class="node-pill src">SRC</span>`;
          } else if (cell.type === "dest") {
            badge.innerHTML = `<span class="node-pill dst">DST</span>`;
          } else if (cell.type === "firewall") {
            badge.innerHTML = `<span class="node-pill fw">FW</span>`;
          } else if (cell.relay) {
            badge.innerHTML = `<span class="relay-star">★</span>`;
          }
          btn.appendChild(badge);
        }

        if (!cell.locked) {
          btn.addEventListener("click", () => this.rotateCell(r, c));
        }
        board.appendChild(btn);
      }
    }
  }

  rotateCell(r, c) {
    if (this.solved) return;
    const cell = this.puzzle.grid[r][c];
    if (cell.locked) return;

    this.startTimer();
    cell.rot = (cell.rot + 1) % 4;
    this.visualAngles[r][c] += 90;
    this.moves += 1;

    const btn = document.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
    if (btn) {
      btn.classList.remove("is-hint");
      const rotor = btn.querySelector(".tile-rotor");
      if (rotor) rotor.style.transform = `rotate(${this.visualAngles[r][c]}deg)`;
    }

    sound.playClick();
    this.refreshEvaluation(true);
  }

  refreshEvaluation(playFeedback) {
    const ev = evaluateGrid(this.puzzle.grid);
    for (let r = 0; r < this.puzzle.size; r++) {
      for (let c = 0; c < this.puzzle.size; c++) {
        const btn = document.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
        if (btn) {
          btn.classList.toggle("is-powered", ev.powered[r][c]);
        }
      }
    }

    if (playFeedback && ev.relaysPowered > this.prevRelaysLit && !ev.solved) {
      sound.playRelayLit(ev.relaysPowered);
    }
    this.prevRelaysLit = ev.relaysPowered;

    document.getElementById("hud-moves").textContent = `${this.moves} / ${this.puzzle.par}`;
    document.getElementById("hud-time").textContent = `${this.seconds}s`;
    const relaysEl = document.getElementById("hud-relays");
    relaysEl.textContent = `${ev.relaysPowered} / ${ev.totalRelays} ★`;
    relaysEl.className = "hud-value " + (ev.relaysPowered === ev.totalRelays ? "ok" : "lit");

    if (ev.solved && !this.solved) {
      this.onSolved(ev);
    }
  }

  async onSolved(ev) {
    this.solved = true;
    this.stopTimer();
    sound.playWin();

    const stars = computeStars(this.moves, this.puzzle.par);
    if (this.mode === "daily") {
      const res = await submitDailyScore({
        dateKey: this.dateKey,
        moves: this.moves,
        par: this.puzzle.par,
        seconds: this.seconds,
        stars
      });
      if (res && typeof res.streak === "number") this.streak = res.streak;
      if (res && Array.isArray(res.leaderboard)) this.leaderboard = res.leaderboard;
      this.updateHeaderMeta();
    }

    this.lastShareText = buildShareText({
      dayNumber: this.mode === "daily" ? this.dayNumber : this.practiceCounter,
      dateKey: this.mode === "daily" ? this.dateKey : "Practice",
      moves: this.moves,
      par: this.puzzle.par,
      seconds: this.seconds,
      streak: this.mode === "daily" ? this.streak : 0,
      grid: this.puzzle.grid,
      evalResult: ev
    });

    document.getElementById("win-stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    document.getElementById("win-summary").textContent =
      `Packet delivered in ${this.moves} moves (Par ${this.puzzle.par}) · ${this.seconds}s`;
    document.getElementById("win-share-box").textContent = this.lastShareText;
    document.getElementById("win-toast").textContent = "";
    document.getElementById("overlay-win").classList.remove("hidden");
  }

  giveHint() {
    if (this.solved) return;
    // Highlight the first misaligned tile on the true solved path
    for (let r = 0; r < this.puzzle.size; r++) {
      for (let c = 0; c < this.puzzle.size; c++) {
        const cell = this.puzzle.grid[r][c];
        if (cell.locked) continue;
        const period = SYMMETRY_PERIOD[cell.type] || 1;
        if ((cell.rot % period) !== (cell.solvedRot % period)) {
          const btn = document.querySelector(`.tile-btn[data-r="${r}"][data-c="${c}"]`);
          if (btn) {
            btn.classList.remove("is-hint");
            void btn.offsetWidth;
            btn.classList.add("is-hint");
            return;
          }
        }
      }
    }
  }

  hideOverlays() {
    document.getElementById("overlay-splash")?.classList.add("hidden");
    document.getElementById("overlay-win")?.classList.add("hidden");
    document.getElementById("overlay-lb")?.classList.add("hidden");
  }

  openLeaderboard() {
    const list = document.getElementById("lb-list");
    if (list) {
      if (!this.leaderboard.length) {
        list.innerHTML = `<li class="lb-item"><span>No daily finishes yet today — be the first!</span></li>`;
      } else {
        list.innerHTML = this.leaderboard.map((e, i) => `
          <li class="lb-item">
            <span><span class="lb-rank">#${i + 1}</span>${escapeHtml(e.username)}</span>
            <span>${"★".repeat(e.stars || 1)} · <strong>${e.moves}</strong>m · ${e.seconds}s</span>
          </li>
        `).join("");
      }
    }
    document.getElementById("overlay-lb")?.classList.remove("hidden");
  }

  bindControls() {
    document.getElementById("btn-start-play")?.addEventListener("click", () => {
      this.hideOverlays();
      this.startTimer();
    });

    document.getElementById("tab-daily")?.addEventListener("click", () => {
      this.hideOverlays();
      this.loadDaily();
    });

    document.getElementById("tab-practice")?.addEventListener("click", () => {
      this.loadPractice();
    });

    document.getElementById("btn-reset")?.addEventListener("click", () => {
      if (this.mode === "daily") this.startPuzzle(this.dateKey);
      else this.startPuzzle(this.puzzle.seedKey);
    });

    document.getElementById("btn-hint")?.addEventListener("click", () => {
      this.giveHint();
    });

    document.getElementById("btn-sound")?.addEventListener("click", (e) => {
      sound.muted = !sound.muted;
      e.currentTarget.textContent = sound.muted ? "🔇" : "🔊";
      e.currentTarget.classList.toggle("active", !sound.muted);
    });

    document.getElementById("btn-lb")?.addEventListener("click", () => {
      this.openLeaderboard();
    });

    document.getElementById("btn-close-lb")?.addEventListener("click", () => {
      document.getElementById("overlay-lb")?.classList.add("hidden");
    });

    document.getElementById("btn-copy-grid")?.addEventListener("click", async () => {
      const toast = document.getElementById("win-toast");
      try {
        await navigator.clipboard.writeText(this.lastShareText);
        toast.textContent = "Copied result grid to clipboard!";
      } catch {
        toast.textContent = "Select and copy the grid above.";
      }
    });

    document.getElementById("btn-post-reddit")?.addEventListener("click", async () => {
      const toast = document.getElementById("win-toast");
      const res = await postResultComment({ dateKey: this.dateKey, shareText: this.lastShareText });
      if (res.ok) {
        toast.textContent = "Posted your spoiler-free grid to the Reddit comments!";
      } else {
        try { await navigator.clipboard.writeText(this.lastShareText); } catch {}
        toast.textContent = "Copied grid! Paste it in the Reddit thread comments.";
      }
    });

    document.getElementById("btn-win-practice")?.addEventListener("click", () => {
      this.loadPractice();
    });

    document.getElementById("btn-close-win")?.addEventListener("click", () => {
      document.getElementById("overlay-win")?.classList.add("hidden");
    });

    for (const id of ["overlay-win", "overlay-lb"]) {
      document.getElementById(id)?.addEventListener("click", (e) => {
        if (e.target.id === id) e.currentTarget.classList.add("hidden");
      });
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.getElementById("overlay-win")?.classList.add("hidden");
        document.getElementById("overlay-lb")?.classList.add("hidden");
      }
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

const app = new PacketRouterApp();
app.boot();
