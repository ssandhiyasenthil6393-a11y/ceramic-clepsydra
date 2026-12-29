"use strict";

/**
 * Ceramic Clepsydra — Phase 3
 * Warm kiln theme (dark brown bricks, celadon green buttons, cream text)
 * and responsive canvas scaling on desktop and mobile.
 */

const GAME_CONFIG = {
  title: "Ceramic Clepsydra",
  phase: 3,
  totalLevels: 5,
  width: 900,
  height: 570,
};

const state = {
  currentLevel: 1,
  status: "Ready",
};

const canvas = document.getElementById("game-canvas");
const ctx = canvas ? canvas.getContext("2d") : null;
const levelIndicator = document.getElementById("level-indicator");
const statusIndicator = document.getElementById("status-indicator");
const menuOverlay = document.getElementById("menu-overlay");
const sampleBtn = document.getElementById("sample-btn");

function updateHud() {
  if (levelIndicator) {
    levelIndicator.textContent = `Level ${state.currentLevel} / ${GAME_CONFIG.totalLevels}`;
  }
  if (statusIndicator) {
    statusIndicator.textContent = state.status;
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

  // Warm kiln glow overlay
  const glow = ctx.createRadialGradient(width / 2, height * 0.45, 80, width / 2, height / 2, width * 0.65);
  glow.addColorStop(0, "rgba(217, 136, 74, 0.14)");
  glow.addColorStop(1, "rgba(18, 10, 6, 0.62)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawKilnBackdrop() {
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

  // Center brief plaque
  const boxW = 540;
  const boxH = 190;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2 - 20;

  ctx.fillStyle = "rgba(24, 15, 11, 0.86)";
  ctx.strokeStyle = "#6fa088";
  ctx.lineWidth = 2;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = "#f5ebd8";
  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(GAME_CONFIG.title, width / 2, boxY + 58);

  ctx.fillStyle = "rgba(245, 235, 216, 0.88)";
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    "Pure HTML, CSS & JavaScript  •  No Libraries  •  No Images",
    width / 2,
    boxY + 94
  );

  ctx.fillStyle = "#dfaa82";
  ctx.font = '14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    "Fill & drain vessels • Lock bridges with + / − blocks • Fix cracks • Open gate",
    width / 2,
    boxY + 128
  );

  ctx.fillStyle = "#93bfa8";
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("Phase 3 Ready — Warm Kiln Theme & Responsive Canvas", width / 2, boxY + 162);
}

function init() {
  if (!canvas || !ctx || !menuOverlay) return;
  if (sampleBtn) {
    sampleBtn.addEventListener("click", () => {
      state.status = "Ready";
      updateHud();
      drawKilnBackdrop();
    });
  }
  updateHud();
  drawKilnBackdrop();
}

init();
