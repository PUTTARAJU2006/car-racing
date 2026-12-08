(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Track Definitions (Closed Catmull-Rom control points)
  // ---------------------------------------------------------------------------
  const TRACKS = [
    {
      id: "apex",
      name: "Apex Circuit",
      desc: "Balanced GP track with chicane & hairpin",
      laps: 3,
      roadHalfWidth: 88,
      barrierHalfWidth: 162,
      theme: {
        grass: "#1b3b24",
        grassAlt: "#17331f",
        runoff: "#2d4c2b",
        asphalt: "#2a2f38",
        curbA: "#e63946",
        curbB: "#f1faee",
      },
      controlPoints: [
        [0, 0],
        [520, 0],
        [980, 40],
        [1240, 260],
        [1140, 560],
        [820, 620],
        [620, 440],
        [380, 480],
        [340, 820],
        [60, 960],
        [-360, 880],
        [-580, 580],
        [-500, 220],
        [-320, 20],
      ],
    },
    {
      id: "hairpins",
      name: "Sunset Hairpins",
      desc: "Technical drift canyon with tight switchbacks",
      laps: 3,
      roadHalfWidth: 82,
      barrierHalfWidth: 152,
      theme: {
        grass: "#3b2c1e",
        grassAlt: "#332519",
        runoff: "#523d28",
        asphalt: "#2b2b32",
        curbA: "#ff9f1c",
        curbB: "#ffffff",
      },
      controlPoints: [
        [0, 0],
        [460, 0],
        [780, 140],
        [720, 380],
        [340, 400],
        [240, 620],
        [680, 720],
        [840, 980],
        [460, 1140],
        [-120, 1020],
        [-420, 760],
        [-180, 500],
        [-520, 360],
        [-480, 90],
      ],
    },
    {
      id: "speedway",
      name: "Neon Tri-Oval",
      desc: "Flat-out high-speed curves & late braking",
      laps: 4,
      roadHalfWidth: 98,
      barrierHalfWidth: 175,
      theme: {
        grass: "#142634",
        grassAlt: "#11202c",
        runoff: "#1c3345",
        asphalt: "#242834",
        curbA: "#00d2ff",
        curbB: "#f8f9fa",
      },
      controlPoints: [
        [0, 0],
        [620, 0],
        [1180, 60],
        [1380, 360],
        [1100, 740],
        [520, 900],
        [-180, 840],
        [-640, 560],
        [-680, 200],
        [-420, 20],
      ],
    },
  ];

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const miniCanvas = document.getElementById("minimap-canvas");
  const miniCtx = miniCanvas.getContext("2d");

  const hudTrackName = document.getElementById("hud-track-name");
  const hudLap = document.getElementById("hud-lap");
  const hudCurrentTime = document.getElementById("hud-current-time");
  const hudLastLap = document.getElementById("hud-last-lap");
  const hudBestLap = document.getElementById("hud-best-lap");
  const hudSpeed = document.getElementById("hud-speed");
  const hudNitroFill = document.getElementById("hud-nitro-fill");
  const hudDriftBadge = document.getElementById("hud-drift-badge");
  const hudSurface = document.getElementById("hud-surface");
  const toastEl = document.getElementById("toast");

  const overlay = document.getElementById("overlay");
  const modalTitle = document.getElementById("modal-title");
  const modalSubtitle = document.getElementById("modal-subtitle");
  const finishSummary = document.getElementById("finish-summary");
  const summaryTotal = document.getElementById("summary-total");
  const summaryBest = document.getElementById("summary-best");
  const summaryTopSpeed = document.getElementById("summary-top-speed");
  const trackCardsEl = document.getElementById("track-cards");

  const btnStart = document.getElementById("btn-start");
  const btnResume = document.getElementById("btn-resume");
  const btnClearBest = document.getElementById("btn-clear-best");
  const btnSound = document.getElementById("btn-sound");
  const btnRestart = document.getElementById("btn-restart");
  const btnMenu = document.getElementById("btn-menu");
  const touchControls = document.getElementById("touch-controls");

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function formatTime(ms) {
    if (ms == null || !isFinite(ms)) return "--:--.---";
    const totalMs = Math.max(0, Math.round(ms));
    const minutes = Math.floor(totalMs / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const millis = totalMs % 1000;
    return (
      String(minutes).padStart(2, "0") +
      ":" +
      String(seconds).padStart(2, "0") +
      "." +
      String(millis).padStart(3, "0")
    );
  }

  function storageKeyBest(trackId) {
    return `apex_solo_best_${trackId}`;
  }

  function storageKeyGhost(trackId) {
    return `apex_solo_ghost_${trackId}`;
  }

  function loadBestLap(trackId) {
    try {
      const raw = localStorage.getItem(storageKeyBest(trackId));
      if (!raw) return null;
      const n = Number(raw);
      return isFinite(n) && n > 0 ? n : null;
    } catch {
      return null;
    }
  }

  function saveBestLap(trackId, ms) {
    try {
      localStorage.setItem(storageKeyBest(trackId), String(Math.round(ms)));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadGhost(trackId) {
    try {
      const raw = localStorage.getItem(storageKeyGhost(trackId));
      if (!raw) return null;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.length > 2 ? arr : null;
    } catch {
      return null;
    }
  }

  function saveGhost(trackId, samples) {
    try {
      // Compress to compact arrays [t, x, y, angle] rounded
      const compact = samples.map((s) => [
        Math.round(s.t),
        Math.round(s.x * 10) / 10,
        Math.round(s.y * 10) / 10,
        Math.round(s.angle * 1000) / 1000,
      ]);
      localStorage.setItem(storageKeyGhost(trackId), JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }

  // ---------------------------------------------------------------------------
  // Web Audio Synthesizer (Engine, Tire Screech, Nitro, Beeps)
  // ---------------------------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.master = null;
      this.engineOsc = null;
      this.engineGain = null;
      this.screechGain = null;
      this.nitroGain = null;
      this.initialized = false;
    }

    init() {
      if (this.initialized) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.25 : 0;
      this.master.connect(this.ctx.destination);

      // Engine sawtooth + lowpass filter
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 55;

      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 260;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();

      // White noise buffer for tire screech & nitro whoosh
      const bufSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;

      const screechFilter = this.ctx.createBiquadFilter();
      screechFilter.type = "bandpass";
      screechFilter.frequency.value = 1450;
      screechFilter.Q.value = 4.5;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;

      screechSrc.connect(screechFilter);
      screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.master);
      screechSrc.start();

      const nitroSrc = this.ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;

      const nitroFilter = this.ctx.createBiquadFilter();
      nitroFilter.type = "lowpass";
      nitroFilter.frequency.value = 600;

      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;

      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(this.master);
      nitroSrc.start();

      this.initialized = true;
    }

    resume() {
      if (!this.initialized) this.init();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    setEnabled(val) {
      this.enabled = val;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(val ? 0.25 : 0, this.ctx.currentTime, 0.04);
      }
    }

    updateCar(speedNorm, isDrifting, isNitro, active) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!active || !this.enabled) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
        this.screechGain.gain.setTargetAtTime(0, now, 0.06);
        this.nitroGain.gain.setTargetAtTime(0, now, 0.06);
        return;
      }

      const freq = 52 + speedNorm * 128 + (isNitro ? 28 : 0);
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.engineGain.gain.setTargetAtTime(0.18 + speedNorm * 0.22, now, 0.05);
      this.screechGain.gain.setTargetAtTime(isDrifting ? 0.16 : 0, now, 0.04);
      this.nitroGain.gain.setTargetAtTime(isNitro ? 0.24 : 0, now, 0.04);
    }

    beep(freq = 660, duration = 0.12, type = "sine") {
      if (!this.enabled) return;
      this.resume();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + duration);
    }
  }

  const sound = new SoundEngine();

  // ---------------------------------------------------------------------------
  // Track Geometry Builder (Catmull-Rom Spline + Spatial Queries)
  // ---------------------------------------------------------------------------
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }

  function buildTrackGeometry(trackDef) {
    const pts = trackDef.controlPoints;
    const n = pts.length;
    const raw = [];
    const subSteps = 26;

    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < subSteps; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / subSteps));
      }
    }

    // Resample to uniform arc-length segments (~280 points)
    const cumLen = [0];
    let totalLen = 0;
    for (let i = 0; i < raw.length; i++) {
      const a = raw[i];
      const b = raw[(i + 1) % raw.length];
      totalLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
      cumLen.push(totalLen);
    }

    const targetCount = 300;
    const points = [];
    let rawIdx = 0;
    for (let i = 0; i < targetCount; i++) {
      const targetDist = (i / targetCount) * totalLen;
      while (rawIdx < raw.length - 1 && cumLen[rawIdx + 1] < targetDist) {
        rawIdx++;
      }
      const segStart = cumLen[rawIdx];
      const segEnd = cumLen[rawIdx + 1];
      const t = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
      const a = raw[rawIdx];
      const b = raw[(rawIdx + 1) % raw.length];
      points.push({
        x: lerp(a[0], b[0], t),
        y: lerp(a[1], b[1], t),
      });
    }

    // Compute tangents, normals, and bounds
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;

    for (let i = 0; i < targetCount; i++) {
      const prev = points[(i - 1 + targetCount) % targetCount];
      const next = points[(i + 1) % targetCount];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len;
      const ty = dy / len;
      points[i].tx = tx;
      points[i].ty = ty;
      points[i].nx = -ty;
      points[i].ny = tx;
      points[i].angle = Math.atan2(ty, tx);

      minX = Math.min(minX, points[i].x);
      minY = Math.min(minY, points[i].y);
      maxX = Math.max(maxX, points[i].x);
      maxY = Math.max(maxY, points[i].y);
    }

    // Checkpoints at 22%, 48%, 74%, 92%
    const checkpointIndices = [
      Math.floor(targetCount * 0.22),
      Math.floor(targetCount * 0.48),
      Math.floor(targetCount * 0.74),
      Math.floor(targetCount * 0.92),
    ];

    // Generate deterministic decorative trees safely outside barriers
    const trees = [];
    const safeMinDist = trackDef.barrierHalfWidth + 55;
    let seed = trackDef.id.charCodeAt(0) * 997 + 13;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let attempt = 0; attempt < 260; attempt++) {
      const tx = lerp(minX - 420, maxX + 420, rand());
      const ty = lerp(minY - 420, maxY + 420, rand());
      let minDist = Infinity;
      for (let i = 0; i < targetCount; i += 2) {
        const d = Math.hypot(tx - points[i].x, ty - points[i].y);
        if (d < minDist) minDist = d;
      }
      if (minDist > safeMinDist && minDist < safeMinDist + 380) {
        trees.push({
          x: tx,
          y: ty,
          r: 18 + rand() * 20,
          shade: rand() > 0.5 ? "#1f4f2c" : "#276136",
        });
      }
    }

    return {
      def: trackDef,
      points,
      count: targetCount,
      checkpointIndices,
      bounds: { minX, minY, maxX, maxY },
      trees,
    };
  }

  function queryTrack(geom, x, y) {
    const pts = geom.points;
    const n = geom.count;
    let bestDistSq = Infinity;
    let bestIdx = 0;
    let bestProjX = pts[0].x;
    let bestProjY = pts[0].y;

    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby || 1;
      const t = clamp(((x - a.x) * abx + (y - a.y) * aby) / abLenSq, 0, 1);
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const dSq = (x - px) * (x - px) + (y - py) * (y - py);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
        bestProjX = px;
        bestProjY = py;
      }
    }

    const dist = Math.sqrt(bestDistSq);
    return {
      dist,
      segIndex: bestIdx,
      closestX: bestProjX,
      closestY: bestProjY,
      onRoad: dist <= geom.def.roadHalfWidth,
    };
  }

  // ---------------------------------------------------------------------------
  // Game State
  // ---------------------------------------------------------------------------
  const keys = new Set();
  const touchKeys = new Set();

  let selectedTrackId = TRACKS[0].id;
  let trackGeom = buildTrackGeometry(TRACKS[0]);

  const car = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    nitro: 100,
    isDrifting: false,
    isNitro: false,
    onRoad: true,
    steerVisual: 0,
    radius: 17,
  };

  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    shake: 0,
  };

  let gameState = "menu"; // 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
  let pausedFromState = "racing";
  let pausedAt = 0;
  let activeRaceTrackId = TRACKS[0].id;
  let countdownTimer = 0;
  let lastCountdownNum = 4;

  let currentLap = 1;
  let lapStartTime = 0;
  let raceStartTime = 0;
  let currentLapElapsed = 0;
  let lastLapTime = null;
  let bestLapTime = loadBestLap(selectedTrackId);
  let totalRaceTime = 0;
  let topSpeedKmh = 0;

  let nextCheckpointIdx = 0;
  let prevSegIndex = 0;

  // Skid marks and particles
  let skidMarks = [];
  let particles = [];

  // Ghost recording & playback
  let ghostRecording = [];
  let ghostLastSampleTime = -100;
  let bestGhost = loadGhost(selectedTrackId);

  let toastTimer = 0;
  let lastFrameTime = performance.now();

  // ---------------------------------------------------------------------------
  // UI & Track Picker
  // ---------------------------------------------------------------------------
  function showToast(msg, duration = 2.0) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    toastTimer = duration;
  }

  function renderTrackCards() {
    trackCardsEl.innerHTML = "";
    TRACKS.forEach((t) => {
      const best = loadBestLap(t.id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "track-card" + (t.id === selectedTrackId ? " selected" : "");
      card.innerHTML = `
        <div class="t-name">${t.name}</div>
        <div class="t-desc">${t.desc}</div>
        <div class="t-best mono">Best: ${best ? formatTime(best) : "--:--.---"}</div>
      `;
      card.addEventListener("click", () => {
        if (selectedTrackId === t.id) return;
        selectedTrackId = t.id;
        activeRaceTrackId = null;
        trackGeom = buildTrackGeometry(t);
        bestLapTime = loadBestLap(selectedTrackId);
        bestGhost = loadGhost(selectedTrackId);
        renderTrackCards();
        resetCarToGrid();
        updateHudStatic();
        if (gameState === "paused") {
          btnResume.classList.add("hidden");
        }
      });
      trackCardsEl.appendChild(card);
    });
  }

  function updateHudStatic() {
    hudTrackName.textContent = trackGeom.def.name;
    hudLap.textContent = `${Math.min(currentLap, trackGeom.def.laps)} / ${trackGeom.def.laps}`;
    hudLastLap.textContent = formatTime(lastLapTime);
    hudBestLap.textContent = formatTime(bestLapTime);
  }

  function resetCarToGrid() {
    const startPt = trackGeom.points[trackGeom.count - 4];
    car.x = startPt.x;
    car.y = startPt.y;
    car.vx = 0;
    car.vy = 0;
    car.angle = startPt.angle;
    car.nitro = 100;
    car.isDrifting = false;
    car.isNitro = false;
    car.onRoad = true;
    car.steerVisual = 0;

    camera.x = car.x;
    camera.y = car.y;
    camera.zoom = 1;
    camera.shake = 0;

    skidMarks = [];
    particles = [];
    prevSegIndex = trackGeom.count - 4;
    nextCheckpointIdx = 0;
  }

  function startNewRace() {
    sound.resume();
    activeRaceTrackId = selectedTrackId;
    trackGeom = buildTrackGeometry(TRACKS.find((t) => t.id === selectedTrackId));
    bestLapTime = loadBestLap(selectedTrackId);
    bestGhost = loadGhost(selectedTrackId);

    currentLap = 1;
    lastLapTime = null;
    currentLapElapsed = 0;
    totalRaceTime = 0;
    topSpeedKmh = 0;
    ghostRecording = [];
    ghostLastSampleTime = -100;

    resetCarToGrid();
    updateHudStatic();

    overlay.classList.add("hidden");
    btnResume.classList.add("hidden");
    finishSummary.classList.add("hidden");
    gameState = "countdown";
    countdownTimer = 3.2;
    lastCountdownNum = 4;
  }

  function resumeRace() {
    if (gameState !== "paused") return;
    if (selectedTrackId !== activeRaceTrackId) {
      startNewRace();
      return;
    }
    const pauseDelta = performance.now() - pausedAt;
    lapStartTime += pauseDelta;
    raceStartTime += pauseDelta;
    overlay.classList.add("hidden");
    btnResume.classList.add("hidden");
    gameState = pausedFromState;
  }

  function openMenu(mode = "menu") {
    if (mode === "paused" && (gameState === "racing" || gameState === "countdown")) {
      pausedFromState = gameState;
      pausedAt = performance.now();
    }
    gameState = mode;
    sound.updateCar(0, false, false, false);
    renderTrackCards();

    if (mode === "finished") {
      modalTitle.textContent = "RACE COMPLETE!";
      modalSubtitle.textContent = `You completed ${trackGeom.def.laps} laps on ${trackGeom.def.name}.`;
      finishSummary.classList.remove("hidden");
      btnResume.classList.add("hidden");
      summaryTotal.textContent = formatTime(totalRaceTime);
      summaryBest.textContent = formatTime(bestLapTime);
      summaryTopSpeed.textContent = `${Math.round(topSpeedKmh)} KM/H`;
      btnStart.textContent = "RACE AGAIN";
    } else if (mode === "paused") {
      modalTitle.textContent = "PAUSED";
      modalSubtitle.textContent = "Resume your run or select a track to start fresh.";
      finishSummary.classList.add("hidden");
      btnResume.classList.toggle("hidden", selectedTrackId !== activeRaceTrackId);
      btnStart.textContent = "RESTART RACE";
    } else {
      modalTitle.textContent = "APEX SOLO";
      modalSubtitle.textContent =
        "Push your car to the limit. Drift corners to charge nitro and race against your own best-lap ghost.";
      finishSummary.classList.add("hidden");
      btnResume.classList.add("hidden");
      btnStart.textContent = "START RACE";
    }

    overlay.classList.remove("hidden");
  }

  // ---------------------------------------------------------------------------
  // Input Handling
  // ---------------------------------------------------------------------------
  function isPressed(action) {
    if (touchKeys.has(action)) return true;
    switch (action) {
      case "gas":
        return keys.has("KeyW") || keys.has("ArrowUp");
      case "brake":
        return keys.has("KeyS") || keys.has("ArrowDown");
      case "left":
        return keys.has("KeyA") || keys.has("ArrowLeft");
      case "right":
        return keys.has("KeyD") || keys.has("ArrowRight");
      case "drift":
        return keys.has("Space");
      case "nitro":
        return keys.has("ShiftLeft") || keys.has("ShiftRight");
      default:
        return false;
    }
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === "KeyR" && gameState !== "menu") {
      startNewRace();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (gameState === "racing" || gameState === "countdown") {
        openMenu("paused");
      } else if (gameState === "paused") {
        resumeRace();
      }
    } else if (e.code === "KeyM") {
      toggleSound();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function toggleSound() {
    sound.setEnabled(!sound.enabled);
    btnSound.textContent = sound.enabled ? "🔊 Sound" : "🔇 Muted";
  }

  btnSound.addEventListener("click", toggleSound);
  btnRestart.addEventListener("click", startNewRace);
  btnMenu.addEventListener("click", () => {
    if (gameState === "racing" || gameState === "countdown") {
      openMenu("paused");
    } else {
      openMenu("menu");
    }
  });
  btnStart.addEventListener("click", startNewRace);
  btnResume.addEventListener("click", resumeRace);

  btnClearBest.addEventListener("click", () => {
    try {
      localStorage.removeItem(storageKeyBest(selectedTrackId));
      localStorage.removeItem(storageKeyGhost(selectedTrackId));
    } catch {
      // Ignore
    }
    bestLapTime = null;
    bestGhost = null;
    renderTrackCards();
    updateHudStatic();
    showToast("TRACK RECORD CLEARED", 1.6);
  });

  // Enable touch controls on coarse-pointer / touch devices
  if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
    touchControls.classList.remove("hidden");
    touchControls.querySelectorAll(".touch-btn").forEach((btn) => {
      const key = btn.dataset.key;
      const onDown = (ev) => {
        ev.preventDefault();
        touchKeys.add(key);
      };
      const onUp = (ev) => {
        ev.preventDefault();
        touchKeys.delete(key);
      };
      btn.addEventListener("touchstart", onDown, { passive: false });
      btn.addEventListener("touchend", onUp, { passive: false });
      btn.addEventListener("touchcancel", onUp, { passive: false });
    });
  }

  // ---------------------------------------------------------------------------
  // Simulation Step
  // ---------------------------------------------------------------------------
  function spawnParticle(x, y, vx, vy, color, size, life) {
    if (particles.length > 260) particles.shift();
    particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  function updatePhysics(dt, nowMs) {
    const gas = isPressed("gas");
    const brake = isPressed("brake");
    const left = isPressed("left");
    const right = isPressed("right");
    const handbrake = isPressed("drift");
    const nitroPressed = isPressed("nitro");

    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);

    // Decompose velocity into forward & lateral components
    let vForward = car.vx * cos + car.vy * sin;
    let vLateral = -car.vx * sin + car.vy * cos;

    // Surface check
    const trackHit = queryTrack(trackGeom, car.x, car.y);
    car.onRoad = trackHit.onRoad;

    // Nitro logic
    car.isNitro = nitroPressed && car.nitro > 1 && gas;
    if (car.isNitro) {
      car.nitro = Math.max(0, car.nitro - 28 * dt);
    } else {
      car.nitro = Math.min(100, car.nitro + 3.2 * dt);
    }

    // Engine & braking
    const offRoadMul = car.onRoad ? 1.0 : 0.62;
    const nitroMul = car.isNitro ? 1.48 : 1.0;
    const accelForce = 760 * offRoadMul * nitroMul;
    const brakeForce = 680;
    const reverseForce = 340;

    if (gas) {
      vForward += accelForce * dt;
    }
    if (brake) {
      if (vForward > 25) {
        vForward -= brakeForce * dt;
      } else {
        vForward -= reverseForce * dt;
      }
    }

    // Steering
    const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
    car.steerVisual = lerp(car.steerVisual, steerInput, clamp(dt * 12, 0, 1));
    const speedAbs = Math.hypot(car.vx, car.vy);
    const speedFactor = clamp(speedAbs / 180, 0, 1);
    const dirSign = vForward >= -10 ? 1 : -1;
    const turnRate = (handbrake ? 3.35 : 2.65) * speedFactor * dirSign;
    car.angle += steerInput * turnRate * dt;

    // Lateral grip vs Drift slip
    const slipSpeed = Math.abs(vLateral);
    car.isDrifting =
      (handbrake && speedAbs > 160) || (slipSpeed > 135 && speedAbs > 220);

    const lateralGrip = handbrake ? 2.1 : car.onRoad ? 7.8 : 4.8;
    vLateral *= Math.exp(-lateralGrip * dt);

    // Rolling resistance & aerodynamic drag
    const drag = car.onRoad ? (gas ? 0.55 : 1.15) : 2.35;
    vForward *= Math.exp(-drag * dt);

    // Clamp max speeds
    const maxForward = (car.isNitro ? 960 : 730) * (car.onRoad ? 1 : 0.68);
    vForward = clamp(vForward, -220, maxForward);

    // Reconstruct world velocity
    const newCos = Math.cos(car.angle);
    const newSin = Math.sin(car.angle);
    car.vx = vForward * newCos - vLateral * newSin;
    car.vy = vForward * newSin + vLateral * newCos;

    // Move
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Barrier collision
    const postHit = queryTrack(trackGeom, car.x, car.y);
    const maxAllowed = trackGeom.def.barrierHalfWidth - car.radius;
    if (postHit.dist > maxAllowed) {
      const nx = (car.x - postHit.closestX) / (postHit.dist || 1);
      const ny = (car.y - postHit.closestY) / (postHit.dist || 1);
      car.x = postHit.closestX + nx * maxAllowed;
      car.y = postHit.closestY + ny * maxAllowed;

      const vn = car.vx * nx + car.vy * ny;
      if (vn > 0) {
        car.vx -= 1.45 * vn * nx;
        car.vy -= 1.45 * vn * ny;
        car.vx *= 0.82;
        car.vy *= 0.82;
        camera.shake = Math.min(10, vn * 0.025);
        if (vn > 140) sound.beep(130, 0.08, "triangle");
      }
    }

    // Drift charges nitro & leaves skid marks / smoke
    if (car.isDrifting) {
      car.nitro = Math.min(100, car.nitro + 18 * dt);
      const rearX = car.x - newCos * 18;
      const rearY = car.y - newSin * 18;
      const perpX = -newSin * 9;
      const perpY = newCos * 9;

      skidMarks.push(
        { x: rearX + perpX, y: rearY + perpY, alpha: 0.42 },
        { x: rearX - perpX, y: rearY - perpY, alpha: 0.42 }
      );
      if (skidMarks.length > 900) skidMarks.splice(0, 2);

      if (Math.random() < 0.65) {
        spawnParticle(
          rearX + (Math.random() - 0.5) * 14,
          rearY + (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 35,
          (Math.random() - 0.5) * 35,
          "rgba(220,225,235,0.45)",
          6 + Math.random() * 6,
          0.45
        );
      }
    }

    // Nitro exhaust flames
    if (car.isNitro) {
      const exhaustX = car.x - newCos * 23;
      const exhaustY = car.y - newSin * 23;
      for (let i = 0; i < 2; i++) {
        spawnParticle(
          exhaustX + (Math.random() - 0.5) * 8,
          exhaustY + (Math.random() - 0.5) * 8,
          -newCos * 180 + (Math.random() - 0.5) * 40,
          -newSin * 180 + (Math.random() - 0.5) * 40,
          Math.random() > 0.4 ? "#00f5d4" : "#ffb703",
          5 + Math.random() * 4,
          0.22
        );
      }
    }

    // Checkpoints & lap crossing
    updateLapProgress(postHit.segIndex, nowMs);

    // Ghost sample recording (~30 Hz)
    if (currentLapElapsed - ghostLastSampleTime >= 33) {
      ghostLastSampleTime = currentLapElapsed;
      ghostRecording.push({
        t: currentLapElapsed,
        x: car.x,
        y: car.y,
        angle: car.angle,
      });
    }

    // Speed stats & audio
    const kmh = Math.hypot(car.vx, car.vy) * 0.34;
    if (kmh > topSpeedKmh) topSpeedKmh = kmh;
    sound.updateCar(clamp(kmh / 320, 0, 1), car.isDrifting, car.isNitro, true);
  }

  function updateLapProgress(segIndex, nowMs) {
    const n = trackGeom.count;
    const cpIndices = trackGeom.checkpointIndices;

    // Advance checkpoint if car crossed it
    if (nextCheckpointIdx < cpIndices.length) {
      const target = cpIndices[nextCheckpointIdx];
      const passed =
        (prevSegIndex <= target && segIndex >= target && segIndex - prevSegIndex < n * 0.4) ||
        (prevSegIndex > target && prevSegIndex > n * 0.8 && segIndex < n * 0.2 && target < n * 0.2);
      if (passed) {
        nextCheckpointIdx++;
      }
    }

    // Check finish line crossing (wrapping from end of track [>0.85*n] into [0..0.15*n])
    const crossedFinish = prevSegIndex > n * 0.85 && segIndex < n * 0.15;
    if (crossedFinish && nextCheckpointIdx >= cpIndices.length) {
      const finishedLapTime = nowMs - lapStartTime;
      lastLapTime = finishedLapTime;
      lapStartTime = nowMs;
      nextCheckpointIdx = 0;

      const isNewBest = bestLapTime === null || finishedLapTime < bestLapTime;
      if (isNewBest) {
        bestLapTime = finishedLapTime;
        saveBestLap(selectedTrackId, bestLapTime);
        if (ghostRecording.length > 5) {
          saveGhost(selectedTrackId, ghostRecording);
          bestGhost = loadGhost(selectedTrackId);
        }
        showToast(`NEW BEST LAP! ${formatTime(bestLapTime)}`, 2.4);
        sound.beep(880, 0.16, "triangle");
      } else {
        showToast(`LAP ${currentLap} — ${formatTime(finishedLapTime)}`, 1.8);
        sound.beep(660, 0.12, "sine");
      }

      ghostRecording = [];
      ghostLastSampleTime = -100;

      if (currentLap >= trackGeom.def.laps) {
        totalRaceTime = nowMs - raceStartTime;
        updateHudStatic();
        openMenu("finished");
      } else {
        currentLap++;
        updateHudStatic();
      }
    }

    prevSegIndex = segIndex;
  }

  function getGhostPose(lapMs) {
    if (!bestGhost || bestGhost.length < 2) return null;
    // Binary search for current time in bestGhost ([t, x, y, angle])
    if (lapMs <= bestGhost[0][0]) {
      return { x: bestGhost[0][1], y: bestGhost[0][2], angle: bestGhost[0][3] };
    }
    const last = bestGhost[bestGhost.length - 1];
    if (lapMs >= last[0]) {
      return null;
    }

    let lo = 0;
    let hi = bestGhost.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (bestGhost[mid][0] <= lapMs) lo = mid;
      else hi = mid;
    }

    const a = bestGhost[lo];
    const b = bestGhost[hi];
    const span = b[0] - a[0] || 1;
    const t = clamp((lapMs - a[0]) / span, 0, 1);
    return {
      x: lerp(a[1], b[1], t),
      y: lerp(a[2], b[2], t),
      angle: lerpAngle(a[3], b[3], t),
    };
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
  }

  function traceTrackPath(c, pts) {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      c.lineTo(pts[i].x, pts[i].y);
    }
    c.closePath();
  }

  function drawCarSprite(c, x, y, angle, options = {}) {
    const { isGhost = false, braking = false, nitro = false, steer = 0 } = options;
    c.save();
    c.translate(x, y);
    c.rotate(angle);

    if (isGhost) {
      c.globalAlpha = 0.42;
    } else {
      // Drop shadow
      c.fillStyle = "rgba(0, 0, 0, 0.42)";
      c.beginPath();
      c.roundRect(-22, -12, 46, 26, 7);
      c.fill();
    }

    // Wheels (front wheels pivot slightly with steering)
    c.fillStyle = isGhost ? "#7de8ff" : "#111419";
    const drawWheel = (wx, wy, ang) => {
      c.save();
      c.translate(wx, wy);
      c.rotate(ang);
      c.fillRect(-5, -2.5, 10, 5);
      c.restore();
    };
    drawWheel(13, -12, steer * 0.35);
    drawWheel(13, 12, steer * 0.35);
    drawWheel(-13, -12, 0);
    drawWheel(-13, 12, 0);

    // Main chassis
    c.fillStyle = isGhost ? "#00d2ff" : "#e63946";
    c.beginPath();
    c.roundRect(-22, -11, 44, 22, 6);
    c.fill();

    // Racing stripe
    c.fillStyle = isGhost ? "#ccf7ff" : "#f8f9fa";
    c.fillRect(-20, -2.5, 40, 5);

    // Cockpit / windshield
    c.fillStyle = isGhost ? "#0a3d52" : "#1b2432";
    c.beginPath();
    c.roundRect(-7, -8, 20, 16, 4);
    c.fill();

    // Rear wing
    c.fillStyle = isGhost ? "#48cae4" : "#161920";
    c.fillRect(-23, -12, 5, 24);

    // Headlights
    if (!isGhost) {
      c.fillStyle = "#fff3b0";
      c.fillRect(19, -9, 3, 4);
      c.fillRect(19, 5, 3, 4);

      // Subtle headlight beams
      const grad = c.createLinearGradient(22, 0, 120, 0);
      grad.addColorStop(0, "rgba(255, 246, 196, 0.20)");
      grad.addColorStop(1, "rgba(255, 246, 196, 0)");
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(22, -10);
      c.lineTo(125, -36);
      c.lineTo(125, 36);
      c.lineTo(22, 10);
      c.closePath();
      c.fill();

      // Brake lights
      c.fillStyle = braking ? "#ff2a2a" : "#6b1111";
      c.fillRect(-22, -9, 2.5, 4);
      c.fillRect(-22, 5, 2.5, 4);

      if (nitro) {
        c.fillStyle = "#00f5d4";
        c.beginPath();
        c.moveTo(-22, -5);
        c.lineTo(-34 - Math.random() * 10, -3);
        c.lineTo(-22, -1);
        c.moveTo(-22, 1);
        c.lineTo(-34 - Math.random() * 10, 3);
        c.lineTo(-22, 5);
        c.fill();
      }
    }

    c.restore();

    if (isGhost) {
      c.save();
      c.fillStyle = "rgba(0, 210, 255, 0.85)";
      c.font = "700 10px Segoe UI, sans-serif";
      c.textAlign = "center";
      c.fillText("GHOST", x, y - 22);
      c.restore();
    }
  }

  function renderWorld() {
    resizeCanvas();
    const dpr = window.devicePixelRatio || 1;
    const viewW = canvas.width / dpr;
    const viewH = canvas.height / dpr;
    const theme = trackGeom.def.theme;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Grass background
    ctx.fillStyle = theme.grass;
    ctx.fillRect(0, 0, viewW, viewH);

    // Camera transform
    const speed = Math.hypot(car.vx, car.vy);
    const targetZoom = clamp(1.06 - speed / 2600, 0.72, 1.05);
    camera.zoom = lerp(camera.zoom, targetZoom, 0.08);
    camera.x = lerp(camera.x, car.x + car.vx * 0.14, 0.12);
    camera.y = lerp(camera.y, car.y + car.vy * 0.14, 0.12);
    camera.shake *= 0.84;

    const shakeX = (Math.random() - 0.5) * camera.shake;
    const shakeY = (Math.random() - 0.5) * camera.shake;

    ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Subtle turf checkerboard grid in world space
    const gridSize = 180;
    const halfW = viewW / (2 * camera.zoom) + gridSize;
    const halfH = viewH / (2 * camera.zoom) + gridSize;
    const startGX = Math.floor((camera.x - halfW) / gridSize) * gridSize;
    const startGY = Math.floor((camera.y - halfH) / gridSize) * gridSize;
    ctx.fillStyle = theme.grassAlt;
    for (let gx = startGX; gx < camera.x + halfW; gx += gridSize) {
      for (let gy = startGY; gy < camera.y + halfH; gy += gridSize) {
        if (((Math.round(gx / gridSize) + Math.round(gy / gridSize)) & 1) === 0) {
          ctx.fillRect(gx, gy, gridSize, gridSize);
        }
      }
    }

    const pts = trackGeom.points;
    const roadW = trackGeom.def.roadHalfWidth * 2;
    const barrierW = trackGeom.def.barrierHalfWidth * 2;

    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Barrier wall outer stroke
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = "#485260";
    ctx.lineWidth = barrierW + 16;
    ctx.stroke();

    // Runoff area
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = theme.runoff;
    ctx.lineWidth = barrierW;
    ctx.stroke();

    // Curbs (base white + dashed red/accent)
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = theme.curbB;
    ctx.lineWidth = roadW + 16;
    ctx.stroke();

    ctx.save();
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = theme.curbA;
    ctx.lineWidth = roadW + 16;
    ctx.setLineDash([28, 28]);
    ctx.stroke();
    ctx.restore();

    // Main Asphalt
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = theme.asphalt;
    ctx.lineWidth = roadW;
    ctx.stroke();

    // Faint center dashed racing line
    ctx.save();
    traceTrackPath(ctx, pts);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.13)";
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 30]);
    ctx.stroke();
    ctx.restore();

    // Checkered Start / Finish Line at point 0
    const sf = pts[0];
    ctx.save();
    ctx.translate(sf.x, sf.y);
    ctx.rotate(sf.angle);
    const cols = 2;
    const rows = 14;
    const cellW = 10;
    const cellH = roadW / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? "#ffffff" : "#14161a";
        ctx.fillRect(-cols * cellW * 0.5 + col * cellW, -roadW * 0.5 + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();

    // Skid marks
    for (let i = 0; i < skidMarks.length; i++) {
      const m = skidMarks[i];
      ctx.fillStyle = `rgba(15, 15, 18, ${m.alpha})`;
      ctx.fillRect(m.x - 2, m.y - 2, 4, 4);
    }

    // Particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ghost car (best lap replay)
    if (gameState === "racing" || gameState === "paused") {
      const ghostPose = getGhostPose(currentLapElapsed);
      if (ghostPose) {
        drawCarSprite(ctx, ghostPose.x, ghostPose.y, ghostPose.angle, { isGhost: true });
      }
    }

    // Player car
    drawCarSprite(ctx, car.x, car.y, car.angle, {
      braking: isPressed("brake"),
      nitro: car.isNitro,
      steer: car.steerVisual,
    });

    // Trees
    for (let i = 0; i < trackGeom.trees.length; i++) {
      const tr = trackGeom.trees[i];
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.arc(tr.x + 6, tr.y + 8, tr.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = tr.shade;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Countdown overlay text on canvas
    if (gameState === "countdown") {
      const num = Math.ceil(countdownTimer);
      const label = num > 0 ? String(num) : "GO!";
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = num > 0 ? "#ffd166" : "#00f5d4";
      ctx.font = "900 84px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 18;
      ctx.fillText(label, viewW / 2, viewH / 2 - 40);
      ctx.restore();
    }

    renderMinimap();
  }

  function renderMinimap() {
    const w = miniCanvas.width;
    const h = miniCanvas.height;
    miniCtx.clearRect(0, 0, w, h);

    const b = trackGeom.bounds;
    const pad = 20;
    const spanX = b.maxX - b.minX || 1;
    const spanY = b.maxY - b.minY || 1;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const offsetX = (w - spanX * scale) / 2 - b.minX * scale;
    const offsetY = (h - spanY * scale) / 2 - b.minY * scale;

    miniCtx.beginPath();
    trackGeom.points.forEach((p, idx) => {
      const mx = p.x * scale + offsetX;
      const my = p.y * scale + offsetY;
      if (idx === 0) miniCtx.moveTo(mx, my);
      else miniCtx.lineTo(mx, my);
    });
    miniCtx.closePath();
    miniCtx.strokeStyle = "rgba(255,255,255,0.28)";
    miniCtx.lineWidth = 6;
    miniCtx.stroke();

    // Start line dot
    const sf = trackGeom.points[0];
    miniCtx.fillStyle = "#ffd166";
    miniCtx.beginPath();
    miniCtx.arc(sf.x * scale + offsetX, sf.y * scale + offsetY, 4, 0, Math.PI * 2);
    miniCtx.fill();

    // Ghost dot
    if (gameState === "racing") {
      const gp = getGhostPose(currentLapElapsed);
      if (gp) {
        miniCtx.fillStyle = "#00d2ff";
        miniCtx.beginPath();
        miniCtx.arc(gp.x * scale + offsetX, gp.y * scale + offsetY, 3.5, 0, Math.PI * 2);
        miniCtx.fill();
      }
    }

    // Player dot
    miniCtx.fillStyle = "#ff4d4f";
    miniCtx.beginPath();
    miniCtx.arc(car.x * scale + offsetX, car.y * scale + offsetY, 4.5, 0, Math.PI * 2);
    miniCtx.fill();
  }

  // ---------------------------------------------------------------------------
  // Main Loop
  // ---------------------------------------------------------------------------
  function tick(nowMs) {
    const dt = Math.min((nowMs - lastFrameTime) / 1000, 0.05);
    lastFrameTime = nowMs;

    // Toast decay
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) {
        toastEl.classList.add("hidden");
      }
    }

    // Particles decay
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState === "countdown") {
      countdownTimer -= dt;
      const num = Math.ceil(countdownTimer);
      if (num !== lastCountdownNum && num >= 1 && num <= 3) {
        lastCountdownNum = num;
        sound.beep(520, 0.1, "sine");
      }
      if (countdownTimer <= 0) {
        gameState = "racing";
        lapStartTime = nowMs;
        raceStartTime = nowMs;
        sound.beep(980, 0.22, "triangle");
        showToast("GO!", 1.0);
      }
    } else if (gameState === "racing") {
      currentLapElapsed = nowMs - lapStartTime;
      updatePhysics(dt, nowMs);
      hudCurrentTime.textContent = formatTime(currentLapElapsed);
    }

    // Update telemetry HUD
    const kmh = Math.round(Math.hypot(car.vx, car.vy) * 0.34);
    hudSpeed.textContent = String(kmh);
    hudNitroFill.style.width = `${car.nitro.toFixed(1)}%`;
    hudDriftBadge.classList.toggle("active", car.isDrifting);
    hudSurface.textContent = car.onRoad ? "ASPHALT" : "OFF-TRACK";
    hudSurface.classList.toggle("offtrack", !car.onRoad);

    renderWorld();
    requestAnimationFrame(tick);
  }

  // Boot
  renderTrackCards();
  resetCarToGrid();
  updateHudStatic();
  requestAnimationFrame(tick);
})();
