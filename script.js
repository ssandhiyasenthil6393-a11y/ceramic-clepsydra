"use strict";

/**
 * Ceramic Clepsydra — Phase 7
 * Preserves Phases 1–6 and adds:
 * - Ceramic jar vessels drawn with water from 0 to 100
 * - Vessels centered evenly across the kiln shelf
 * - current/target label above each vessel + target marker line
 */

const GAME_CONFIG = {
  title: "Ceramic Clepsydra",
  phase: 9,
  totalLevels: 5,
  width: 900,
  height: 570,
  floorHeight: 78,
  maxDt: 0.5,
  maxLives: 5,
  startWater: 10,
  targetBand: 9,
  flowSpeed: 18,
  crackDuration: 10,
};

const GAME_STATES = {
  MENU: "menu",
  PLAY: "play",
  PAUSE: "pause",
  OPEN: "open",
  WON: "won",
  LOSE: "lose",
};

const LEVELS = [
  {
    name: "First Drip",
    targets: [60, 40],
    bridges: 0,
    crackInterval: null,
    leakPerSec: 0,
  },
  {
    name: "First Bridge",
    targets: [50, 70, 35],
    bridges: 1,
    crackInterval: 14,
    leakPerSec: 0,
  },
  {
    name: "Twin Spans",
    targets: [65, 30, 55],
    bridges: 2,
    crackInterval: 12,
    leakPerSec: 0,
  },
  {
    name: "Slow Seep",
    targets: [45, 75, 30, 60],
    bridges: 2,
    crackInterval: 11,
    leakPerSec: 0.7,
  },
  {
    name: "Master Seep",
    targets: [70, 35, 80, 50],
    bridges: 3,
    crackInterval: 10,
    leakPerSec: 0.9,
  },
];

let gameState = GAME_STATES.MENU;

const state = {
  levelIndex: 0,
  currentLevel: 1,
  levelName: LEVELS[0].name,
  lives: GAME_CONFIG.maxLives,
  message: "Fill & drain vessels to balance the kiln.",
  elapsedTime: 0,
  pulse: 0,
  vessels: [],
  drops: [],
  bridges: [],
  blocks: [],
  selectedBlockId: null,
  cracks: [],
  crackTimer: null,
  leakPerSec: 0,
  gateOpen: false,
  potterX: 40,
  potterWalkProgress: 0,
  unlockedLevel: 0,
  clearedLevels: [],
  soundEnabled: true,
  musicEnabled: true,
};

const STORAGE_KEY = "ceramic_clepsydra_progress_v1";
let audioCtx = null;

function playTone(freq, duration, type = "sine", gainPeak = 0.08) {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainPeak, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (err) {
    // Ignore audio errors safely
  }
}

function playSound(kind) {
  switch (kind) {
    case "click":
      playTone(460, 0.06, "sine", 0.05);
      break;
    case "lock":
      playTone(580, 0.09, "triangle", 0.08);
      setTimeout(() => playTone(760, 0.12, "triangle", 0.08), 70);
      break;
    case "crack":
      playTone(220, 0.14, "sawtooth", 0.05);
      break;
    case "mistake":
      playTone(170, 0.18, "square", 0.06);
      break;
    case "win":
      playTone(523, 0.1, "triangle", 0.08);
      setTimeout(() => playTone(659, 0.1, "triangle", 0.08), 90);
      setTimeout(() => playTone(784, 0.18, "triangle", 0.09), 180);
      break;
    default:
      break;
  }
}

// Phase 25: Calm, looping 12-note background melody (Web Audio API)
const MUSIC_MELODY = [
  293.66, 329.63, 369.99, 440.0,
  369.99, 329.63, 293.66, 246.94,
  293.66, 369.99, 440.0, 329.63,
];
let musicUnlocked = false;
let musicNoteIndex = 0;
let musicTimer = null;

function shouldPlayMusic() {
  return (
    musicUnlocked &&
    state.musicEnabled &&
    gameState !== GAME_STATES.PAUSE &&
    !document.hidden
  );
}

function playMusicNote() {
  if (!shouldPlayMusic()) return;
  try {
    if (!audioCtx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const freq = MUSIC_MELODY[musicNoteIndex % MUSIC_MELODY.length];
    musicNoteIndex = (musicNoteIndex + 1) % MUSIC_MELODY.length;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.1);
  } catch (err) {
    // Ignore audio errors safely
  }
}

function ensureMusicLoop() {
  if (musicTimer !== null) return;
  musicTimer = setInterval(playMusicNote, 1150);
  playMusicNote();
}

function unlockMusic() {
  if (!musicUnlocked) {
    musicUnlocked = true;
    ensureMusicLoop();
  } else if (audioCtx && audioCtx.state === "suspended" && shouldPlayMusic()) {
    audioCtx.resume().catch(() => {});
  }
}

function syncMusicState() {
  if (!audioCtx) return;
  if (shouldPlayMusic()) {
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  } else if (audioCtx.state === "running" && (gameState === GAME_STATES.PAUSE || document.hidden)) {
    audioCtx.suspend().catch(() => {});
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.unlockedLevel === "number") {
      state.unlockedLevel = Math.max(0, Math.min(LEVELS.length - 1, data.unlockedLevel));
    }
    if (Array.isArray(data.clearedLevels)) {
      state.clearedLevels = data.clearedLevels.filter((n) => typeof n === "number");
    }
    if (typeof data.musicEnabled === "boolean") {
      state.musicEnabled = data.musicEnabled;
    }
  } catch (err) {
    // Ignore storage errors safely
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        unlockedLevel: state.unlockedLevel,
        clearedLevels: state.clearedLevels,
        musicEnabled: state.musicEnabled,
      })
    );
  } catch (err) {
    // Ignore storage errors safely
  }
}

const canvas = document.getElementById("game-canvas");
const ctx = canvas ? canvas.getContext("2d") : null;
const levelIndicator = document.getElementById("level-indicator");
const statusIndicator = document.getElementById("status-indicator");
const menuOverlay = document.getElementById("menu-overlay");
const sampleBtn = document.getElementById("sample-btn");
const openGateBtn = document.getElementById("open-gate-btn");
const menuBtn = document.getElementById("menu-btn");

let lastTimestamp = 0;
let rafId = null;

function setGameState(nextState) {
  const validStates = Object.values(GAME_STATES);
  if (!validStates.includes(nextState)) return;
  gameState = nextState;
  updateHud();
  const inLevel = gameState === GAME_STATES.PLAY || gameState === GAME_STATES.OPEN || gameState === GAME_STATES.PAUSE;
  if (sampleBtn) sampleBtn.hidden = !inLevel;
  if (openGateBtn) openGateBtn.hidden = !inLevel;
  if (menuBtn) menuBtn.hidden = !inLevel;
  syncMusicState();
}

function setMessage(text) {
  state.message = text;
}

function layoutVessels() {
  const count = state.vessels.length;
  if (count === 0) return;

  const jarW = 110;
  const jarH = 190;
  const gap = count >= 4 ? 54 : 84;
  const totalW = count * jarW + (count - 1) * gap;
  const startX = (GAME_CONFIG.width - totalW) / 2;
  const y = GAME_CONFIG.height - GAME_CONFIG.floorHeight - jarH - 12;
  const btnY = GAME_CONFIG.height - GAME_CONFIG.floorHeight + 20;
  const btnW = 54;
  const btnH = 30;
  const btnGap = 8;

  state.vessels.forEach((vessel, i) => {
    vessel.x = startX + i * (jarW + gap);
    vessel.y = y;
    vessel.w = jarW;
    vessel.h = jarH;

    const btnTotalW = btnW * 2 + btnGap;
    const btnStartX = vessel.x + (jarW - btnTotalW) / 2;
    vessel.fillBtn = { x: btnStartX, y: btnY, w: btnW, h: btnH };
    vessel.drainBtn = { x: btnStartX + btnW + btnGap, y: btnY, w: btnW, h: btnH };
  });
}

function startLevel(index) {
  const safeIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
  const level = LEVELS[safeIndex];

  state.levelIndex = safeIndex;
  state.currentLevel = safeIndex + 1;
  state.levelName = `${state.currentLevel}. ${level.name}`;
  state.lives = GAME_CONFIG.maxLives;
  state.elapsedTime = 0;
  state.crackTimer = level.crackInterval;
  state.leakPerSec = level.leakPerSec;
  state.gateOpen = false;
  state.potterX = 56;
  state.potterWalkProgress = 0;
  state.cracks = [];
  state.drops = [];
  hideOverlay();

  state.vessels = level.targets.map((target, i) => ({
    id: i,
    level: GAME_CONFIG.startWater,
    target,
    max: 100,
    matched: false,
    filling: false,
    draining: false,
    x: 0,
    y: 0,
    w: 110,
    h: 190,
    fillBtn: { x: 0, y: 0, w: 54, h: 30 },
    drainBtn: { x: 0, y: 0, w: 54, h: 30 },
  }));

  layoutVessels();

  state.bridges = Array.from({ length: level.bridges }, (_, i) => ({
    id: i,
    locked: false,
    sockets: [null, null], // stores block ids placed in left/right sockets
    socketRects: [
      { x: 0, y: 0, w: 30, h: 30 },
      { x: 0, y: 0, w: 30, h: 30 },
    ],
    x: 0,
    y: 0,
    w: 0,
    h: 44,
  }));
  layoutBridges();

  state.blocks = [];
  state.selectedBlockId = null;
  for (let i = 0; i < level.bridges; i++) {
    state.blocks.push({ id: `plus-${i}`, type: "+", used: false, x: 0, y: 0, w: 38, h: 38 });
    state.blocks.push({ id: `minus-${i}`, type: "-", used: false, x: 0, y: 0, w: 38, h: 38 });
  }
  layoutBlocks();

  setMessage(`Reach targets: ${level.targets.join(", ")}`);
  setGameState(GAME_STATES.PLAY);
}

function updateHud() {
  if (levelIndicator) {
    levelIndicator.textContent = `Level ${state.currentLevel} / ${LEVELS.length}`;
  }
  if (statusIndicator) {
    statusIndicator.textContent = gameState.toUpperCase();
  }
}

function isVesselMatched(vessel) {
  return Math.abs(vessel.level - vessel.target) <= GAME_CONFIG.targetBand;
}

function releaseBridgeBlocks(bridge) {
  for (let sIdx = 0; sIdx < bridge.sockets.length; sIdx++) {
    const blockId = bridge.sockets[sIdx];
    if (blockId) {
      const block = state.blocks.find((b) => b.id === blockId);
      if (block) block.used = false;
      bridge.sockets[sIdx] = null;
    }
  }
  bridge.locked = false;
}

function update(dt) {
  state.pulse += dt * 1.8;

  if (gameState === GAME_STATES.OPEN) {
    state.potterWalkProgress += dt * 0.45;
    state.potterX = 56 + (GAME_CONFIG.width - 140) * Math.min(1, state.potterWalkProgress);
    if (state.potterWalkProgress >= 1) {
      if (!state.clearedLevels.includes(state.levelIndex)) {
        state.clearedLevels.push(state.levelIndex);
      }
      if (state.levelIndex + 1 > state.unlockedLevel && state.levelIndex + 1 < LEVELS.length) {
        state.unlockedLevel = state.levelIndex + 1;
      }
      saveProgress();
      setGameState(GAME_STATES.WON);
      showWinOverlay();
    }
    return;
  }

  if (gameState === GAME_STATES.PLAY) {
    state.elapsedTime += dt;
    state.vessels.forEach((v) => {
      // Flow at 18 units/sec; cannot fill and drain at the same time
      if (v.filling) {
        v.level = Math.min(v.max, v.level + GAME_CONFIG.flowSpeed * dt);
        if (Math.random() < dt * 10) {
          state.drops.push({
            vesselId: v.id,
            x: v.x + v.w / 2 + (Math.random() - 0.5) * 18,
            y: v.y + 8,
            vy: 90 + Math.random() * 40,
            r: 3 + Math.random() * 2,
          });
        }
        if (v.level >= v.max) {
          v.level = 40;
          v.filling = false;
          v.draining = false;
          state.lives = Math.max(0, state.lives - 1);
          playSound("mistake");
          setMessage(`Vessel ${v.id + 1} overflowed! Reset to 40 (-1 life).`);
          if (state.lives <= 0) {
            setMessage("The kiln cracked!");
            setGameState(GAME_STATES.LOSE);
            showLoseOverlay();
          }
        }
      } else if (v.draining) {
        v.level = Math.max(0, v.level - GAME_CONFIG.flowSpeed * dt);
        if (v.level <= 0) v.draining = false;
      }
      // Slow leak in levels 4 and 5 (never drops below 0)
      if (state.leakPerSec > 0) {
        v.level = Math.max(0, v.level - state.leakPerSec * dt);
      }

      v.matched = isVesselMatched(v);
    });

    // Update falling water drops
    for (let i = state.drops.length - 1; i >= 0; i--) {
      const drop = state.drops[i];
      const vessel = state.vessels[drop.vesselId];
      if (!vessel) {
        state.drops.splice(i, 1);
        continue;
      }
      drop.vy += 420 * dt;
      drop.y += drop.vy * dt;

      const interiorTop = vessel.y + 30;
      const interiorBottom = vessel.y + vessel.h - 6;
      const waterY = interiorBottom - (Math.max(0, Math.min(vessel.max, vessel.level)) / vessel.max) * (interiorBottom - interiorTop);

      if (drop.y >= waterY) {
        state.drops.splice(i, 1);
      }
    }

    // Update thermal crack spawning (Levels 2–5)
    const level = LEVELS[state.levelIndex];
    if (level && level.crackInterval !== null && state.crackTimer !== null) {
      state.crackTimer -= dt;
      if (state.crackTimer <= 0) {
        const candidates = state.bridges.filter(
          (b) => b.locked && !state.cracks.some((c) => c.bridgeId === b.id)
        );
        if (candidates.length > 0) {
          const target = candidates[Math.floor(Math.random() * candidates.length)];
          state.cracks.push({
            bridgeId: target.id,
            timeLeft: GAME_CONFIG.crackDuration,
          });
          playSound("crack");
          setMessage("Thermal crack! Fix it before time runs out!");
        }
        state.crackTimer = level.crackInterval;
      }
    }

    // Update active cracks countdown
    for (let i = state.cracks.length - 1; i >= 0; i--) {
      const crack = state.cracks[i];
      crack.timeLeft -= dt;
      if (crack.timeLeft <= 0) {
        const bridge = state.bridges.find((b) => b.id === crack.bridgeId);
        if (bridge) {
          releaseBridgeBlocks(bridge);
        }
        state.cracks.splice(i, 1);
        state.lives = Math.max(0, state.lives - 1);
        playSound("mistake");
        setMessage("Crack broke the bridge! Blocks returned (-1 life).");
        if (state.lives <= 0) {
          setMessage("Out of lives! Kiln failed.");
          setGameState(GAME_STATES.LOSE);
        }
      }
    }
  }
}

function drawBrickWall(width, height) {
  if (!ctx) return;

  const brickW = 60;
  const brickH = 30;
  const mortar = 3;

  ctx.fillStyle = "#180f0b";
  ctx.fillRect(0, 0, width, height);

  for (let row = 0; row < Math.ceil(height / brickH); row++) {
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col <= Math.ceil(width / brickW); col++) {
      const x = col * brickW + offset + mortar / 2;
      const y = row * brickH + mortar / 2;
      const shade = (row * 7 + col * 13) % 3;
      ctx.fillStyle = shade === 0 ? "#2c1c15" : shade === 1 ? "#332018" : "#271812";
      ctx.fillRect(x, y, brickW - mortar, brickH - mortar);
    }
  }

  const glowAlpha = 0.12 + Math.sin(state.pulse) * 0.03;
  const glow = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    80,
    width / 2,
    height / 2,
    width * 0.65
  );
  glow.addColorStop(0, `rgba(217, 136, 74, ${glowAlpha.toFixed(3)})`);
  glow.addColorStop(1, "rgba(18, 10, 6, 0.64)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawHeart(cx, cy, size, filled) {
  if (!ctx) return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(size * 0.5, -size * 0.2, size, size * 0.35, 0, size);
  ctx.bezierCurveTo(-size, size * 0.35, -size * 0.5, -size * 0.2, 0, size * 0.35);
  ctx.closePath();

  if (filled) {
    ctx.fillStyle = "#d95b4c";
    ctx.fill();
    ctx.strokeStyle = "#f5ebd8";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(24, 15, 11, 0.6)";
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 235, 216, 0.4)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

function drawCanvasHud(width) {
  if (!ctx) return;

  const barH = 48;
  ctx.fillStyle = "rgba(20, 12, 8, 0.78)";
  ctx.fillRect(0, 0, width, barH);
  ctx.strokeStyle = "rgba(223, 170, 130, 0.32)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(width, barH);
  ctx.stroke();

  // Top-left: Level name
  ctx.fillStyle = "#f5ebd8";
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(state.levelName, 20, barH / 2);

  // Middle: Message line
  ctx.fillStyle = "#dfaa82";
  ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(state.message, width / 2, barH / 2);

  // Top-right: Lives as hearts (5 lives)
  const heartSpacing = 26;
  const startX = width - 24 - (GAME_CONFIG.maxLives - 1) * heartSpacing;
  const heartY = barH / 2 - 7;
  for (let i = 0; i < GAME_CONFIG.maxLives; i++) {
    drawHeart(startX + i * heartSpacing, heartY, 12, i < state.lives);
  }
}

function traceJarBodyPath(x, y, w, h) {
  if (!ctx) return;

  const neckW = w * 0.6;
  const neckX = x + (w - neckW) / 2;
  const neckH = 22;
  const shoulderY = y + neckH + 22;
  const baseW = w * 0.74;
  const baseX = x + (w - baseW) / 2;

  ctx.beginPath();
  ctx.moveTo(neckX, y + neckH);
  ctx.lineTo(neckX + neckW, y + neckH);
  ctx.quadraticCurveTo(x + w + 8, shoulderY, x + w - 4, y + h - 26);
  ctx.quadraticCurveTo(x + w - 8, y + h, baseX + baseW, y + h);
  ctx.lineTo(baseX, y + h);
  ctx.quadraticCurveTo(x + 8, y + h, x + 4, y + h - 26);
  ctx.quadraticCurveTo(x - 8, shoulderY, neckX, y + neckH);
  ctx.closePath();
}

function drawVessel(vessel) {
  if (!ctx) return;

  const { x, y, w, h, level, target, max } = vessel;
  const clamped = Math.max(0, Math.min(max, level));
  const neckH = 22;
  const interiorTop = y + neckH + 8;
  const interiorBottom = y + h - 6;
  const interiorH = interiorBottom - interiorTop;

  // current/target label above vessel
  ctx.fillStyle = vessel.matched ? "#93bfa8" : "#f5ebd8";
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${Math.round(clamped)} / ${target}`, x + w / 2, y - 10);

  // Soft shadow on shelf
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h + 4, w * 0.42, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer ceramic body fill
  const clayGrad = ctx.createLinearGradient(x, y, x + w, y);
  clayGrad.addColorStop(0, "#754430");
  clayGrad.addColorStop(0.32, "#b57252");
  clayGrad.addColorStop(0.68, "#94563c");
  clayGrad.addColorStop(1, "#5c3324");

  ctx.save();
  traceJarBodyPath(x, y, w, h);
  ctx.fillStyle = clayGrad;
  ctx.fill();

  // Clip water inside jar body
  ctx.clip();

  // Dark inner glaze tint
  ctx.fillStyle = "rgba(22, 13, 10, 0.38)";
  ctx.fillRect(x - 10, interiorTop, w + 20, interiorH + 10);

  // Water fill (0 to 100)
  const waterH = (clamped / max) * interiorH;
  const waterY = interiorBottom - waterH;
  if (waterH > 0) {
    const wave = Math.sin(state.pulse * 1.4 + vessel.id) * 2.5;
    const waterGrad = ctx.createLinearGradient(0, waterY, 0, interiorBottom);
    waterGrad.addColorStop(0, "rgba(104, 198, 214, 0.92)");
    waterGrad.addColorStop(1, "rgba(42, 118, 136, 0.96)");
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(x - 10, interiorBottom + 10);
    ctx.lineTo(x - 10, waterY);
    ctx.quadraticCurveTo(x + w / 2, waterY + wave, x + w + 10, waterY);
    ctx.lineTo(x + w + 10, interiorBottom + 10);
    ctx.closePath();
    ctx.fill();

    // Water surface highlight
    ctx.strokeStyle = "rgba(232, 250, 255, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 6, waterY);
    ctx.quadraticCurveTo(x + w / 2, waterY + wave, x + w + 6, waterY);
    ctx.stroke();
  }

  // Target band (±9 units around target)
  const bandMin = Math.max(0, target - GAME_CONFIG.targetBand);
  const bandMax = Math.min(max, target + GAME_CONFIG.targetBand);
  const bandTopY = interiorBottom - (bandMax / max) * interiorH;
  const bandBottomY = interiorBottom - (bandMin / max) * interiorH;
  ctx.fillStyle = vessel.matched
    ? "rgba(111, 196, 134, 0.28)"
    : "rgba(244, 211, 94, 0.22)";
  ctx.fillRect(x, bandTopY, w, bandBottomY - bandTopY);

  // Yellow target level marker line inside jar
  const targetY = interiorBottom - (target / max) * interiorH;
  ctx.save();
  ctx.strokeStyle = "#f4d35e";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + 6, targetY);
  ctx.lineTo(x + w - 6, targetY);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Jar outline
  traceJarBodyPath(x, y, w, h);
  ctx.strokeStyle = vessel.matched ? "#70c986" : "#dfaa82";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Green tick badge when water is inside the target band
  if (vessel.matched) {
    const tickX = x + w - 12;
    const tickY = y + 18;
    ctx.save();
    ctx.fillStyle = "#3f9e5a";
    ctx.strokeStyle = "#f5ebd8";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(tickX, tickY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#f8fbf7";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(tickX - 5, tickY);
    ctx.lineTo(tickX - 1, tickY + 4);
    ctx.lineTo(tickX + 5, tickY - 4);
    ctx.stroke();
    ctx.restore();
  }

  // Ceramic neck & rim
  const neckW = w * 0.6;
  const neckX = x + (w - neckW) / 2;
  ctx.fillStyle = "#8a4f37";
  ctx.strokeStyle = "#dfaa82";
  ctx.lineWidth = 2;
  ctx.fillRect(neckX, y + 6, neckW, 18);
  ctx.strokeRect(neckX, y + 6, neckW, 18);

  // Flared lip
  const lipW = neckW + 14;
  const lipX = x + (w - lipW) / 2;
  ctx.fillStyle = "#a86748";
  ctx.fillRect(lipX, y, lipW, 9);
  ctx.strokeRect(lipX, y, lipW, 9);
}

function drawButton(rect, label, active, activeColor) {
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = active ? activeColor : "#4f7965";
  ctx.strokeStyle = active ? "#f5ebd8" : "#93bfa8";
  ctx.lineWidth = active ? 2 : 1.5;

  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8fbf7";
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.restore();
}

function drawDrops() {
  if (!ctx) return;
  for (const drop of state.drops) {
    ctx.save();
    ctx.fillStyle = "rgba(128, 218, 232, 0.9)";
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y - drop.r * 1.4);
    ctx.quadraticCurveTo(drop.x + drop.r, drop.y, drop.x, drop.y + drop.r);
    ctx.quadraticCurveTo(drop.x - drop.r, drop.y, drop.x, drop.y - drop.r * 1.4);
    ctx.closePath();
    ctx.fill();
    // Draw thermal crack (red zigzag + countdown) if active on this bridge
    const crack = state.cracks.find((c) => c.bridgeId === bridge.id);
    if (crack) {
      ctx.save();
      ctx.strokeStyle = "#ff4d3d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bridge.x + bridge.w * 0.28, bridge.y + 4);
      ctx.lineTo(bridge.x + bridge.w * 0.44, bridge.y + bridge.h * 0.35);
      ctx.lineTo(bridge.x + bridge.w * 0.34, bridge.y + bridge.h * 0.6);
      ctx.lineTo(bridge.x + bridge.w * 0.56, bridge.y + bridge.h - 4);
      ctx.stroke();

      ctx.fillStyle = "#ffedea";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${Math.ceil(crack.timeLeft)}s`, bridge.x + bridge.w / 2, bridge.y - 4);
      ctx.restore();
    }

    ctx.restore();
  }
}

function layoutBlocks() {
  const count = state.blocks.length;
  if (count === 0) return;

  const size = 36;
  const gap = 8;
  const trayW = count * size + (count - 1) * gap;
  const startX = (GAME_CONFIG.width - trayW) / 2;
  const y = 62;

  state.blocks.forEach((block, i) => {
    block.x = startX + i * (size + gap);
    block.y = y;
    block.w = size;
    block.h = size;
  });
}

function drawBlockTray() {
  if (!ctx || state.blocks.length === 0) return;

  const first = state.blocks[0];
  const last = state.blocks[state.blocks.length - 1];
  const pad = 10;
  const trayX = first.x - pad;
  const trayY = first.y - pad;
  const trayW = last.x + last.w - first.x + pad * 2;
  const trayH = first.h + pad * 2;

  ctx.save();
  ctx.fillStyle = "rgba(24, 15, 11, 0.78)";
  ctx.strokeStyle = "rgba(223, 170, 130, 0.38)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(trayX, trayY, trayW, trayH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f5ebd8";
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("BLOCKS:", trayX - 10, trayY + trayH / 2);

  for (const block of state.blocks) {
    if (block.used) continue;
    const isSelected = block.id === state.selectedBlockId;
    ctx.fillStyle = block.type === "+" ? "#4f7965" : "#8d4f36";
    ctx.strokeStyle = isSelected ? "#ffffff" : "rgba(245, 235, 216, 0.45)";
    ctx.lineWidth = isSelected ? 3 : 1.5;

    ctx.beginPath();
    ctx.roundRect(block.x, block.y, block.w, block.h, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fbf7";
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(block.type, block.x + block.w / 2, block.y + block.h / 2 + 1);
  }
  ctx.restore();
}

function layoutBridges() {
  const count = state.bridges.length;
  if (count === 0) return;

  const bridgeW = 86;
  const bridgeH = 44;
  const socketSize = 30;
  const gap = 36;
  const totalW = count * bridgeW + (count - 1) * gap;
  const startX = (GAME_CONFIG.width - totalW) / 2;
  const y = 132;

  state.bridges.forEach((bridge, i) => {
    bridge.x = startX + i * (bridgeW + gap);
    bridge.y = y;
    bridge.w = bridgeW;
    bridge.h = bridgeH;
    bridge.socketRects = [
      { x: bridge.x + 8, y: bridge.y + 7, w: socketSize, h: socketSize },
      { x: bridge.x + bridgeW - socketSize - 8, y: bridge.y + 7, w: socketSize, h: socketSize },
    ];
  });
}

function drawBridges() {
  if (!ctx || state.bridges.length === 0) return;

  for (const bridge of state.bridges) {
    // Gap platform / bridge frame
    ctx.save();
    if (bridge.locked) {
      ctx.shadowColor = "rgba(112, 201, 134, 0.85)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "rgba(56, 110, 78, 0.88)";
      ctx.strokeStyle = "#a6e6b8";
      ctx.lineWidth = 2.5;
    } else {
      ctx.fillStyle = "rgba(20, 12, 8, 0.72)";
      ctx.strokeStyle = "#dfaa82";
      ctx.lineWidth = 2;
    }
    ctx.beginPath();
    ctx.roundRect(bridge.x, bridge.y, bridge.w, bridge.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Small gap notch in the middle
    if (!bridge.locked) {
      ctx.strokeStyle = "rgba(223, 170, 130, 0.45)";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(bridge.x + bridge.w / 2, bridge.y + 6);
      ctx.lineTo(bridge.x + bridge.w / 2, bridge.y + bridge.h - 6);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Two sockets
    bridge.socketRects.forEach((rect, sIdx) => {
      const blockId = bridge.sockets[sIdx];
      const block = blockId ? state.blocks.find((b) => b.id === blockId) : null;

      if (block) {
        ctx.fillStyle = block.type === "+" ? "#4f7965" : "#8d4f36";
        ctx.strokeStyle = "#f5ebd8";
        ctx.lineWidth = 2;
      } else {
        ctx.fillStyle = "rgba(15, 9, 6, 0.85)";
        ctx.strokeStyle = "rgba(245, 235, 216, 0.35)";
        ctx.lineWidth = 1.5;
      }

      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.stroke();

      if (block) {
        ctx.fillStyle = "#f8fbf7";
        ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(block.type, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
      }
    });

    // Draw thermal crack (red zigzag + countdown) if active on this bridge
    const crack = state.cracks.find((c) => c.bridgeId === bridge.id);
    if (crack) {
      ctx.save();
      ctx.strokeStyle = "#ff4d3d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bridge.x + bridge.w * 0.28, bridge.y + 4);
      ctx.lineTo(bridge.x + bridge.w * 0.44, bridge.y + bridge.h * 0.35);
      ctx.lineTo(bridge.x + bridge.w * 0.34, bridge.y + bridge.h * 0.6);
      ctx.lineTo(bridge.x + bridge.w * 0.56, bridge.y + bridge.h - 4);
      ctx.stroke();

      ctx.fillStyle = "#ffedea";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${Math.ceil(crack.timeLeft)}s`, bridge.x + bridge.w / 2, bridge.y - 4);
      ctx.restore();
    }

    ctx.restore();
  }
}

function drawGate() {
  if (!ctx) return;
  const gateW = 64;
  const gateH = 112;
  const gateX = GAME_CONFIG.width - gateW - 22;
  const gateY = GAME_CONFIG.height - GAME_CONFIG.floorHeight - gateH;

  ctx.save();
  ctx.fillStyle = state.gateOpen ? "#3f6e56" : "#4a2e22";
  ctx.strokeStyle = state.gateOpen ? "#a6e6b8" : "#dfaa82";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(gateX, gateY, gateW, gateH, [32, 32, 0, 0]);
  ctx.fill();
  ctx.stroke();

  if (state.gateOpen) {
    ctx.fillStyle = "rgba(182, 238, 198, 0.35)";
    ctx.beginPath();
    ctx.roundRect(gateX + 10, gateY + 14, gateW - 20, gateH - 14, [24, 24, 0, 0]);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(245, 235, 216, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gateX + gateW / 2, gateY + 6);
    ctx.lineTo(gateX + gateW / 2, gateY + gateH);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPotter() {
  if (!ctx || gameState !== GAME_STATES.OPEN) return;
  const x = state.potterX;
  const baseY = GAME_CONFIG.height - GAME_CONFIG.floorHeight;
  const bob = Math.abs(Math.sin(state.pulse * 5)) * 4;

  ctx.save();
  // Legs
  ctx.strokeStyle = "#f5ebd8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 6, baseY - 22);
  ctx.lineTo(x - 8 + Math.sin(state.pulse * 6) * 5, baseY);
  ctx.moveTo(x + 6, baseY - 22);
  ctx.lineTo(x + 8 - Math.sin(state.pulse * 6) * 5, baseY);
  ctx.stroke();
  // Tunic
  ctx.fillStyle = "#6fa088";
  ctx.beginPath();
  ctx.roundRect(x - 13, baseY - 52 - bob, 26, 32, 6);
  ctx.fill();
  // Head
  ctx.fillStyle = "#e8c4a2";
  ctx.beginPath();
  ctx.arc(x, baseY - 64 - bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function hideOverlay() {
  if (!menuOverlay) return;
  menuOverlay.classList.remove("active");
  menuOverlay.setAttribute("aria-hidden", "true");
  menuOverlay.innerHTML = "";
}

function showWinOverlay() {
  if (!menuOverlay) return;
  const isLast = state.levelIndex >= LEVELS.length - 1;
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #93bfa8; border-radius: 14px; padding: 28px 34px; text-align: center; max-width: 420px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 10px;">${isLast ? "Kiln Master!" : "Gate Opened!"}</h2>
      <p style="color: #dfaa82; margin-bottom: 20px;">${isLast ? "You completed all 5 levels." : `Level ${state.currentLevel} complete.`}</p>
      <button type="button" class="btn-celadon" id="next-level-btn" style="font-size: 0.95rem; padding: 10px 20px;">
        ${isLast ? "Play Again" : "Next Level"}
      </button>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  const nextBtn = document.getElementById("next-level-btn");
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      startLevel(isLast ? 0 : state.levelIndex + 1);
    });
  }
}

function tryOpenGate() {
  if (gameState !== GAME_STATES.PLAY) return;

  const missingVessels = state.vessels.filter((v) => !isVesselMatched(v)).length;
  const unlockedBridges = state.bridges.filter((b) => !b.locked).length;

  if (missingVessels > 0 || unlockedBridges > 0) {
    const parts = [];
    if (missingVessels > 0) parts.push(`${missingVessels} vessel${missingVessels > 1 ? "s" : ""} outside target band`);
    if (unlockedBridges > 0) parts.push(`${unlockedBridges} bridge${unlockedBridges > 1 ? "s" : ""} unlocked`);
    setMessage(`Cannot open gate: ${parts.join(" & ")}.`);
    return;
  }

  state.gateOpen = true;
  state.potterX = 56;
  state.potterWalkProgress = 0;
  state.vessels.forEach((v) => {
    v.filling = false;
    v.draining = false;
  });
  setMessage("Gate opened! Walking out...");
  playSound("win");
  setGameState(GAME_STATES.OPEN);
}

function drawVessels() {
  drawGate();
  drawBridges();
  state.vessels.forEach((vessel) => {
    drawVessel(vessel);
    drawButton(vessel.fillBtn, "Fill", vessel.filling, "#2f8fa3");
    drawButton(vessel.drainBtn, "Drain", vessel.draining, "#b85c38");
  });
  drawDrops();
  drawBlockTray();
  drawPotter();
}

function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function getCanvasPoint(event) {
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function toggleFill(index) {
  const vessel = state.vessels[index];
  if (!vessel) return;
  vessel.filling = !vessel.filling;
  if (vessel.filling) vessel.draining = false;
  playSound("click");
}

function toggleDrain(index) {
  const vessel = state.vessels[index];
  if (!vessel) return;
  vessel.draining = !vessel.draining;
  if (vessel.draining) vessel.filling = false;
  playSound("click");
}

function handleCanvasClick(event) {
  if (gameState !== GAME_STATES.PLAY && gameState !== GAME_STATES.OPEN) return;

  const { x, y } = getCanvasPoint(event);

  // Check block tray clicks first
  for (const block of state.blocks) {
    if (!block.used && pointInRect(x, y, block)) {
      state.selectedBlockId = state.selectedBlockId === block.id ? null : block.id;
      return;
    }
  }

  // Check bridge socket clicks (and cracked bridge repair)
  for (const bridge of state.bridges) {
    const crackIdx = state.cracks.findIndex((c) => c.bridgeId === bridge.id);
    if (crackIdx !== -1 && pointInRect(x, y, bridge)) {
      releaseBridgeBlocks(bridge);
      state.cracks.splice(crackIdx, 1);
      setMessage("Crack repaired! Blocks returned to tray.");
      return;
    }

    for (let sIdx = 0; sIdx < bridge.socketRects.length; sIdx++) {
      if (pointInRect(x, y, bridge.socketRects[sIdx])) {
        const currentId = bridge.sockets[sIdx];
        if (currentId) {
          // Return filled socket block to tray
          const existing = state.blocks.find((b) => b.id === currentId);
          if (existing) existing.used = false;
          bridge.sockets[sIdx] = null;
          bridge.locked = false;
        } else if (state.selectedBlockId) {
          // Place selected block into empty socket (check polarity against other socket)
          const selected = state.blocks.find((b) => b.id === state.selectedBlockId && !b.used);
          if (selected) {
            const otherIdx = sIdx === 0 ? 1 : 0;
            const otherId = bridge.sockets[otherIdx];
            const otherBlock = otherId ? state.blocks.find((b) => b.id === otherId) : null;

            if (otherBlock && otherBlock.type === selected.type) {
              playSound("mistake");
              setMessage("Same signs push apart");
              return;
            }

            selected.used = true;
            bridge.sockets[sIdx] = selected.id;
            state.selectedBlockId = null;

            if (otherBlock && otherBlock.type !== selected.type) {
              bridge.locked = true;
              playSound("lock");
              setMessage("Bridge locked!");
            } else {
              playSound("click");
            }
          }
        }
        return;
      }
    }
  }

  for (let i = 0; i < state.vessels.length; i++) {
    const vessel = state.vessels[i];
    if (pointInRect(x, y, vessel.fillBtn)) {
      toggleFill(i);
      return;
    }
    if (pointInRect(x, y, vessel.drainBtn)) {
      toggleDrain(i);
      return;
    }
  }
}

function showLoseOverlay() {
  if (!menuOverlay) return;
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #d95b4c; border-radius: 14px; padding: 28px 34px; text-align: center; max-width: 420px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #ff9c8f; margin-bottom: 10px;">The Kiln Cracked</h2>
      <p style="color: #f5ebd8; margin-bottom: 20px;">All lives lost on Level ${state.currentLevel}.</p>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button type="button" class="btn-celadon" id="try-again-btn">Try Again</button>
        <button type="button" class="btn-celadon" id="main-menu-btn" style="background: #593829; border-color: #dfaa82;">Main Menu</button>
      </div>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  const tryAgainBtn = document.getElementById("try-again-btn");
  if (tryAgainBtn) {
    tryAgainBtn.addEventListener("click", () => startLevel(state.levelIndex));
  }
  const mainMenuBtn = document.getElementById("main-menu-btn");
  if (mainMenuBtn) {
    mainMenuBtn.addEventListener("click", () => {
      showMainMenu();
    });
  }
}

function showMainMenu() {
  if (!menuOverlay) return;
  setGameState(GAME_STATES.MENU);
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #6fa088; border-radius: 14px; padding: 28px 34px; text-align: center; width: 320px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 6px;">Ceramic Clepsydra</h2>
      <p style="color: #dfaa82; font-size: 0.86rem; margin-bottom: 20px;">Kiln Water Logic Puzzle</p>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <button type="button" class="btn-celadon" id="mm-play">Play</button>
        <button type="button" class="btn-celadon" id="mm-levels" style="background: #593829; border-color: #dfaa82;">Levels</button>
        <button type="button" class="btn-celadon" id="mm-howto" style="background: #593829; border-color: #dfaa82;">How to Play</button>
        <button type="button" class="btn-celadon" id="mm-settings" style="background: #593829; border-color: #dfaa82;">Settings</button>
      </div>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  document.getElementById("mm-play")?.addEventListener("click", () => startLevel(0));
  document.getElementById("mm-levels")?.addEventListener("click", showLevelsMenu);
  document.getElementById("mm-howto")?.addEventListener("click", showHowToPlay);
  document.getElementById("mm-settings")?.addEventListener("click", showSettingsMenu);
}

function showLevelsMenu() {
  if (!menuOverlay) return;
  setGameState(GAME_STATES.MENU);
  const buttons = LEVELS.map((lvl, idx) => {
    const unlocked = idx <= state.unlockedLevel;
    const cleared = state.clearedLevels.includes(idx);
    const label = `${cleared ? "✓ " : unlocked ? "" : "🔒 "}${idx + 1}. ${lvl.name}`;
    return `<button type="button" class="btn-celadon" data-level-idx="${idx}" ${unlocked ? "" : 'disabled style="opacity:0.45; cursor:not-allowed;"'}>${label}</button>`;
  }).join("");
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #dfaa82; border-radius: 14px; padding: 24px 30px; text-align: center; width: 340px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 14px;">Select Level</h2>
      <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px;">${buttons}</div>
      <button type="button" class="btn-celadon" id="back-to-menu" style="background: #593829; border-color: #dfaa82;">Back</button>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  menuOverlay.querySelectorAll("[data-level-idx]").forEach((btn) => {
    if (!btn.disabled) {
      btn.addEventListener("click", () => startLevel(Number(btn.dataset.levelIdx)));
    }
  });
  document.getElementById("back-to-menu")?.addEventListener("click", showMainMenu);
}

function showHowToPlay() {
  if (!menuOverlay) return;
  setGameState(GAME_STATES.MENU);
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #dfaa82; border-radius: 14px; padding: 24px 30px; text-align: left; max-width: 440px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 12px; text-align: center;">How to Play</h2>
      <ol style="color: #f5ebd8; font-size: 0.9rem; line-height: 1.7; padding-left: 20px; margin-bottom: 18px;">
        <li>Click <strong>Fill</strong>/<strong>Drain</strong> (or keys <strong>1–4</strong> / <strong>Q–E</strong>) to adjust vessel water.</li>
        <li>Stop each vessel inside the <strong>yellow ±9 target band</strong> for a green tick.</li>
        <li>Select a <strong>+</strong> or <strong>−</strong> block and click a bridge socket to lock opposite signs.</li>
        <li>Click any <strong>red thermal crack</strong> before its timer ends to save a life.</li>
        <li>When all vessels match and bridges lock, click <strong>Open Gate</strong> to win.</li>
      </ol>
      <div style="text-align: center;">
        <button type="button" class="btn-celadon" id="back-to-menu" style="background: #593829; border-color: #dfaa82;">Back</button>
      </div>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");
  document.getElementById("back-to-menu")?.addEventListener("click", showMainMenu);
}

function showSettingsMenu() {
  if (!menuOverlay) return;
  setGameState(GAME_STATES.MENU);
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #dfaa82; border-radius: 14px; padding: 24px 30px; text-align: center; width: 320px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 16px;">Settings</h2>
      <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 18px;">
        <button type="button" class="btn-celadon" id="set-sound">Sound: ${state.soundEnabled ? "ON" : "OFF"}</button>
        <button type="button" class="btn-celadon" id="set-music">Music: ${state.musicEnabled ? "ON" : "OFF"}</button>
        <button type="button" class="btn-celadon" id="set-unlock" style="background: #593829; border-color: #dfaa82;">Unlock All Levels</button>
        <button type="button" class="btn-celadon" id="set-reset" style="background: #7a342c; border-color: #ff9c8f;">Reset Progress</button>
      </div>
      <button type="button" class="btn-celadon" id="back-to-menu" style="background: #593829; border-color: #dfaa82;">Back</button>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  document.getElementById("set-sound")?.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    showSettingsMenu();
  });
  document.getElementById("set-music")?.addEventListener("click", () => {
    state.musicEnabled = !state.musicEnabled;
    saveProgress();
    syncMusicState();
    showSettingsMenu();
  });
  document.getElementById("set-unlock")?.addEventListener("click", () => {
    state.unlockedLevel = LEVELS.length - 1;
    saveProgress();
    setMessage("All levels unlocked.");
    showSettingsMenu();
  });
  document.getElementById("set-reset")?.addEventListener("click", () => {
    state.unlockedLevel = 0;
    state.clearedLevels = [];
    saveProgress();
    setMessage("Progress reset.");
    showSettingsMenu();
  });
  document.getElementById("back-to-menu")?.addEventListener("click", showMainMenu);
}

function showPauseOverlay() {
  if (!menuOverlay) return;
  setGameState(GAME_STATES.PAUSE);
  menuOverlay.innerHTML = `
    <div style="background: rgba(24,15,11,0.95); border: 2px solid #dfaa82; border-radius: 14px; padding: 26px 32px; text-align: center; width: 320px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      <h2 style="color: #f5ebd8; margin-bottom: 16px;">Paused</h2>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <button type="button" class="btn-celadon" id="pause-resume">Resume</button>
        <button type="button" class="btn-celadon" id="pause-restart" style="background: #593829; border-color: #dfaa82;">Restart Level</button>
        <button type="button" class="btn-celadon" id="pause-menu" style="background: #593829; border-color: #dfaa82;">Main Menu</button>
      </div>
    </div>
  `;
  menuOverlay.classList.add("active");
  menuOverlay.setAttribute("aria-hidden", "false");

  document.getElementById("pause-resume")?.addEventListener("click", () => {
    hideOverlay();
    setGameState(GAME_STATES.PLAY);
  });
  document.getElementById("pause-restart")?.addEventListener("click", () => startLevel(state.levelIndex));
  document.getElementById("pause-menu")?.addEventListener("click", showMainMenu);
}

function togglePause() {
  if (gameState === GAME_STATES.PLAY) {
    showPauseOverlay();
  } else if (gameState === GAME_STATES.PAUSE) {
    hideOverlay();
    setGameState(GAME_STATES.PLAY);
  }
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();

  // Instant restart on R key, Pause toggle on Escape
  if (key === "escape" && (gameState === GAME_STATES.PLAY || gameState === GAME_STATES.PAUSE)) {
    togglePause();
    return;
  }
  if (key === "r" && (gameState === GAME_STATES.PLAY || gameState === GAME_STATES.LOSE || gameState === GAME_STATES.WON)) {
    startLevel(state.levelIndex);
    return;
  }

  if (gameState !== GAME_STATES.PLAY && gameState !== GAME_STATES.OPEN) return;

  const fillKeys = ["1", "2", "3", "4"];
  const drainKeys = ["q", "w", "e", "r"];

  const fillIndex = fillKeys.indexOf(key);
  if (fillIndex !== -1 && fillIndex < state.vessels.length) {
    toggleFill(fillIndex);
    return;
  }

  const drainIndex = drainKeys.indexOf(key);
  if (drainIndex !== -1 && drainIndex < state.vessels.length) {
    toggleDrain(drainIndex);
  }
}

function draw() {
  if (!ctx || !canvas) return;

  const { width, height } = canvas;
  drawBrickWall(width, height);

  // Subtle kiln arch silhouette
  ctx.strokeStyle = "rgba(245, 235, 216, 0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.92, width * 0.44, Math.PI, 0, false);
  ctx.stroke();

  // Floor shelf
  ctx.fillStyle = "#3f281d";
  ctx.fillRect(0, height - GAME_CONFIG.floorHeight, width, GAME_CONFIG.floorHeight);
  ctx.strokeStyle = "rgba(223, 170, 130, 0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, height - GAME_CONFIG.floorHeight);
  ctx.lineTo(width, height - GAME_CONFIG.floorHeight);
  ctx.stroke();

  // Ceramic vessels
  drawVessels();

  // In-canvas HUD
  drawCanvasHud(width);
}

function gameLoop(timestamp) {
  if (!lastTimestamp) {
    lastTimestamp = timestamp;
  }

  const rawDt = (timestamp - lastTimestamp) / 1000;
  lastTimestamp = timestamp;
  const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.maxDt);

  update(dt);
  draw();

  rafId = requestAnimationFrame(gameLoop);
}

function init() {
  if (!canvas || !ctx || !menuOverlay) return;

  if (sampleBtn) {
    sampleBtn.addEventListener("click", () => startLevel(state.levelIndex));
  }
  if (openGateBtn) {
    openGateBtn.addEventListener("click", tryOpenGate);
  }
  if (menuBtn) {
    menuBtn.addEventListener("click", togglePause);
  }

  canvas.addEventListener("click", handleCanvasClick);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("pointerdown", unlockMusic, { once: false });
  window.addEventListener("keydown", unlockMusic, { once: false });
  document.addEventListener("visibilitychange", syncMusicState);

  loadProgress();
  showMainMenu();
  lastTimestamp = 0;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
  }
  rafId = requestAnimationFrame(gameLoop);
}

init();
