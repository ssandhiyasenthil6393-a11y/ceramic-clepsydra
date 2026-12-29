"use strict";

/**
 * Ceramic Clepsydra — Phase 6
 * Preserves Phases 1–5 and adds:
 * - LEVELS array with 5 levels (name, targets, bridges, crackInterval, leakPerSec)
 * - startLevel(index) function that resets everything
 * - Every vessel starts at 10, player has 5 lives
 */

const GAME_CONFIG = {
  title: "Ceramic Clepsydra",
  phase: 6,
  totalLevels: 5,
  width: 900,
  height: 570,
  maxDt: 0.5,
  maxLives: 5,
  startWater: 10,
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
  bridges: [],
  cracks: [],
  crackTimer: null,
  leakPerSec: 0,
  gateOpen: false,
};

const canvas = document.getElementById("game-canvas");
const ctx = canvas ? canvas.getContext("2d") : null;
const levelIndicator = document.getElementById("level-indicator");
const statusIndicator = document.getElementById("status-indicator");
const menuOverlay = document.getElementById("menu-overlay");
const sampleBtn = document.getElementById("sample-btn");

let lastTimestamp = 0;
let rafId = null;

function setGameState(nextState) {
  const validStates = Object.values(GAME_STATES);
  if (!validStates.includes(nextState)) return;
  gameState = nextState;
  updateHud();
}

function setMessage(text) {
  state.message = text;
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
  state.cracks = [];

  state.vessels = level.targets.map((target, i) => ({
    id: i,
    level: GAME_CONFIG.startWater,
    target,
    max: 100,
    matched: false,
  }));

  state.bridges = Array.from({ length: level.bridges }, (_, i) => ({
    id: i,
    locked: false,
    value: 0,
  }));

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

function update(dt) {
  state.pulse += dt * 1.8;

  if (gameState === GAME_STATES.PLAY || gameState === GAME_STATES.OPEN) {
    state.elapsedTime += dt;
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
  const floorHeight = 72;
  ctx.fillStyle = "#3f281d";
  ctx.fillRect(0, height - floorHeight, width, floorHeight);
  ctx.strokeStyle = "rgba(223, 170, 130, 0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, height - floorHeight);
  ctx.lineTo(width, height - floorHeight);
  ctx.stroke();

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

  startLevel(0);
  lastTimestamp = 0;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
  }
  rafId = requestAnimationFrame(gameLoop);
}

init();
