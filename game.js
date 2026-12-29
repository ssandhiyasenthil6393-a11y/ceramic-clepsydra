"use strict";

/**
 * Ceramic Clepsydra — Phase 1
 * Project brief, rules, and pure HTML/CSS/JS kiln canvas shell.
 */

const GAME_CONFIG = {
  title: "Ceramic Clepsydra",
  phase: 1,
  totalLevels: 5,
  baseWidth: 900,
  baseHeight: 520,
};

const state = {
  currentLevel: 1,
  status: "Ready",
};

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const levelIndicator = document.getElementById("level-indicator");
const statusIndicator = document.getElementById("status-indicator");

function updateHud() {
  levelIndicator.textContent = `Level ${state.currentLevel} / ${GAME_CONFIG.totalLevels}`;
  statusIndicator.textContent = state.status;
}

function drawKilnBackdrop() {
  const { width, height } = canvas;

  // Warm kiln interior gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#31221b");
  grad.addColorStop(0.55, "#261b16");
  grad.addColorStop(1, "#1c1410");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle kiln brick arch lines
  ctx.strokeStyle = "rgba(217, 155, 114, 0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.92, width * 0.44, Math.PI, 0, false);
  ctx.stroke();

  // Floor shelf
  ctx.fillStyle = "#3f2b22";
  ctx.fillRect(0, height - 68, width, 68);
  ctx.strokeStyle = "rgba(217, 155, 114, 0.35)";
  ctx.beginPath();
  ctx.moveTo(0, height - 68);
  ctx.lineTo(width, height - 68);
  ctx.stroke();

  // Center brief plaque
  const boxW = 540;
  const boxH = 190;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2 - 20;

  ctx.fillStyle = "rgba(30, 22, 18, 0.82)";
  ctx.strokeStyle = "rgba(217, 155, 114, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = "#d99b72";
  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(GAME_CONFIG.title, width / 2, boxY + 58);

  ctx.fillStyle = "rgba(240, 223, 209, 0.88)";
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    "Pure HTML, CSS & JavaScript  •  No Libraries  •  No Images",
    width / 2,
    boxY + 94
  );

  ctx.fillStyle = "rgba(240, 223, 209, 0.72)";
  ctx.font = '14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    "Fill & drain vessels • Lock bridges with + / − blocks • Fix cracks • Open gate",
    width / 2,
    boxY + 128
  );

  ctx.fillStyle = "#48a6b8";
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("Phase 1 Ready — Waiting for Phase 2", width / 2, boxY + 162);
}

function render() {
  updateHud();
  drawKilnBackdrop();
}

render();
