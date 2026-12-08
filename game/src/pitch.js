// The stadium: a pre-rendered pitch (mowing stripes, painted lines, goals with nets,
// advertising boards) plus a living crowd of dots that bounce when the game heats up.

import { PITCH, GOAL, BOX, VIEW } from './config.js';
import { makeRng, pick } from './util.js';

const BOARD_WORDS = ['GOAL RUSH', 'RUSH COLA', 'TURBO TIRES', 'MAKE.FUN', 'SKY SPORTS BAR', 'GOAL RUSH'];
const CROWD_COLOURS = ['#e8e3d8', '#c33', '#36c', '#e8b93c', '#7ab648', '#ddd', '#888', '#f0f0f0', '#26418f', '#a11f1a'];

/** Build the static stadium picture once: surround, boards, striped grass, lines and goals. */
export function buildStadiumCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const c = canvas.getContext('2d');

  drawSurround(c);
  drawBoards(c);
  drawGrass(c);
  drawLines(c);
  drawGoal(c, PITCH.x, -1);
  drawGoal(c, PITCH.x + PITCH.w, 1);
  return canvas;
}

function drawSurround(c) {
  const grad = c.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#16203c');
  grad.addColorStop(0.5, '#101830');
  grad.addColorStop(1, '#0a1024');
  c.fillStyle = grad;
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  // Floodlight glow in the corners.
  for (const [x, y] of [[60, 40], [VIEW.width - 60, 40], [60, VIEW.height - 30], [VIEW.width - 60, VIEW.height - 30]]) {
    const glow = c.createRadialGradient(x, y, 4, x, y, 260);
    glow.addColorStop(0, 'rgba(255,244,200,0.20)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    c.fillStyle = glow;
    c.fillRect(x - 260, y - 260, 520, 520);
  }
}

function drawBoards(c) {
  const boardH = 26;
  const top = PITCH.y - boardH - 8;
  const bottom = PITCH.y + PITCH.h + 8;
  const palette = ['#123a7d', '#7d1220', '#0d5c34', '#5c3a0d', '#26262e', '#123a7d'];
  let row = 0;
  for (const y of [top, bottom]) {
    let x = PITCH.x - 34;
    let i = 0;
    while (x < PITCH.x + PITCH.w + 30) {
      const w = 190;
      c.fillStyle = palette[(i + row * 2) % palette.length];
      c.fillRect(x, y, w - 4, boardH);
      c.strokeStyle = 'rgba(255,255,255,0.25)';
      c.strokeRect(x + 0.5, y + 0.5, w - 5, boardH - 1);
      c.fillStyle = '#f4f6ff';
      c.font = 'bold 15px Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(BOARD_WORDS[(i + row * 3) % BOARD_WORDS.length], x + (w - 4) / 2, y + boardH / 2 + 1);
      x += w;
      i++;
    }
    row++;
  }
}

function drawGrass(c) {
  const stripes = 14;
  const stripeW = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    c.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3e';
    c.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.h);
  }
  // Mowing sheen and worn patches, seeded so the picture never changes between frames.
  const rng = makeRng(4242);
  for (let i = 0; i < 2600; i++) {
    const x = PITCH.x + rng() * PITCH.w;
    const y = PITCH.y + rng() * PITCH.h;
    c.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,60,0,0.05)';
    c.fillRect(x, y, 2.2, 1.4);
  }
  const sheen = c.createLinearGradient(PITCH.x, PITCH.y, PITCH.x, PITCH.y + PITCH.h);
  sheen.addColorStop(0, 'rgba(255,255,230,0.10)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,40,0,0.10)');
  c.fillStyle = sheen;
  c.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Apron shadow where grass meets the boards.
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 3;
  c.strokeRect(PITCH.x - 1, PITCH.y - 1, PITCH.w + 2, PITCH.h + 2);
}

function line(c, x1, y1, x2, y2) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function drawLines(c) {
  const { x, y, w, h } = PITCH;
  const midX = x + w / 2;
  const midY = y + h / 2;
  c.strokeStyle = 'rgba(255,255,255,0.92)';
  c.lineWidth = 3;
  c.strokeRect(x, y, w, h);
  line(c, midX, y, midX, y + h);
  c.beginPath();
  c.arc(midX, midY, 82, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath();
  c.arc(midX, midY, 4, 0, Math.PI * 2);
  c.fill();

  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    // Penalty box and six-yard box.
    c.strokeRect(Math.min(gx, gx + dir * BOX.depth), midY - BOX.height / 2, BOX.depth, BOX.height);
    c.strokeRect(Math.min(gx, gx + dir * BOX.sixDepth), midY - BOX.sixHeight / 2, BOX.sixDepth, BOX.sixHeight);
    // Penalty spot and arc.
    c.beginPath();
    c.arc(gx + dir * BOX.spot, midY, 3.5, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    const arcX = gx + dir * BOX.spot;
    if (dir > 0) c.arc(arcX, midY, 70, -0.93, 0.93);
    else c.arc(arcX, midY, 70, Math.PI - 0.93, Math.PI + 0.93);
    c.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, Math.PI * 1.5]]) {
    c.beginPath();
    c.arc(cx, cy, 15, a0, a0 + Math.PI / 2);
    c.stroke();
  }
}

/** One goal: white posts, crossbar depth and a net grid behind the line. dir points outward. */
function drawGoal(c, lineX, dir) {
  const midY = PITCH.y + PITCH.h / 2;
  const top = midY - GOAL.mouth / 2;
  const backX = lineX + dir * GOAL.depth;
  // Net box.
  c.fillStyle = 'rgba(230,238,255,0.13)';
  c.fillRect(Math.min(lineX, backX), top, GOAL.depth, GOAL.mouth);
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const nx = lineX + (dir * GOAL.depth * i) / 5;
    line(c, nx, top, nx, top + GOAL.mouth);
  }
  for (let i = 0; i <= 9; i++) {
    const ny = top + (GOAL.mouth * i) / 9;
    line(c, Math.min(lineX, backX), ny, Math.max(lineX, backX), ny);
  }
  // Frame.
  c.strokeStyle = '#f8faff';
  c.lineWidth = 4;
  line(c, backX, top, backX, top + GOAL.mouth);
  line(c, lineX, top, backX, top);
  line(c, lineX, top + GOAL.mouth, backX, top + GOAL.mouth);
  c.fillStyle = '#ffffff';
  for (const py of [top, top + GOAL.mouth]) {
    c.beginPath();
    c.arc(lineX, py, GOAL.postRadius, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)';
    c.lineWidth = 1;
    c.stroke();
  }
}

/** Crowd dots above and below the boards; they bounce with match excitement. */
export function makeCrowd() {
  const rng = makeRng(777);
  const fans = [];
  const rows = [
    { y0: 79, y1: PITCH.y - 37 },
    { y0: PITCH.y + PITCH.h + 39, y1: VIEW.height - 6 },
  ];
  for (const row of rows) {
    for (let x = 10; x < VIEW.width - 8; x += 8) {
      for (let y = row.y0; y < row.y1; y += 7) {
        if (rng() < 0.10) continue;
        fans.push({ x: x + rng() * 3.5, y: y + rng() * 2.5, colour: pick(rng, CROWD_COLOURS), phase: rng() * Math.PI * 2 });
      }
    }
  }
  return fans;
}

export function drawCrowd(c, fans, time, excitement) {
  for (const fan of fans) {
    const bounce = excitement > 0.15 ? Math.abs(Math.sin(time * 9 + fan.phase)) * 3.4 * excitement : Math.sin(time * 1.6 + fan.phase) * 0.5;
    c.fillStyle = fan.colour;
    c.beginPath();
    c.arc(fan.x, fan.y - bounce, 2.4, 0, Math.PI * 2);
    c.fill();
  }
}
