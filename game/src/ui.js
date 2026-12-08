// Everything the player reads: scoreboard, clock, stamina and power meters, banners,
// the title screen with difficulty buttons, pause and full-time panels, and goal confetti.

import { VIEW, TEAMS, DIFFICULTIES } from './config.js';
import { clamp, clockText } from './util.js';

const FONT = '"Arial Black", Arial, sans-serif';
const FONT_BODY = 'Arial, sans-serif';

export function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r);
  c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h);
  c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r);
  c.arcTo(x, y, x + r, y, r);
  c.closePath();
}

function panel(c, x, y, w, h, fill = 'rgba(10,16,34,0.88)') {
  c.fillStyle = fill;
  roundRectPath(c, x, y, w, h, 14);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 1.5;
  c.stroke();
}

export function drawButton(c, b, { active = false, big = false } = {}) {
  const grad = c.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (active) {
    grad.addColorStop(0, '#ffb02e');
    grad.addColorStop(1, '#e0342c');
  } else {
    grad.addColorStop(0, '#2a3a63');
    grad.addColorStop(1, '#18244a');
  }
  c.fillStyle = grad;
  roundRectPath(c, b.x, b.y, b.w, b.h, 10);
  c.fill();
  c.strokeStyle = active ? '#ffe9b0' : 'rgba(255,255,255,0.35)';
  c.lineWidth = active ? 2.5 : 1.5;
  c.stroke();
  c.fillStyle = '#ffffff';
  c.font = `900 ${big ? 26 : 17}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

export function titleButtons() {
  const cx = VIEW.width / 2;
  return [
    { id: 'diff-amateur', label: 'AMATEUR', x: cx - 330, y: 408, w: 200, h: 52 },
    { id: 'diff-pro', label: 'PRO', x: cx - 100, y: 408, w: 200, h: 52 },
    { id: 'diff-legend', label: 'LEGEND', x: cx + 130, y: 408, w: 200, h: 52 },
    { id: 'kickoff', label: 'KICK OFF', x: cx - 150, y: 486, w: 300, h: 62 },
  ];
}

export function fullTimeButtons() {
  const cx = VIEW.width / 2;
  return [
    { id: 'rematch', label: 'REMATCH', x: cx - 260, y: 500, w: 240, h: 56 },
    { id: 'title', label: 'TITLE SCREEN', x: cx + 20, y: 500, w: 240, h: 56 },
  ];
}

export function pauseButtons() {
  const cx = VIEW.width / 2;
  return [
    { id: 'resume', label: 'RESUME', x: cx - 130, y: 300, w: 260, h: 52 },
    { id: 'restart', label: 'RESTART MATCH', x: cx - 130, y: 368, w: 260, h: 52 },
    { id: 'title', label: 'TITLE SCREEN', x: cx - 130, y: 436, w: 260, h: 52 },
  ];
}

export function hitButton(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
}

// ---------- HUD ----------

export function drawScoreboard(c, match) {
  const cx = VIEW.width / 2;
  const w = 470;
  const x = cx - w / 2;
  const y = 12;
  panel(c, x, y, w, 52, 'rgba(8,12,28,0.92)');
  // Team chips and scores.
  chip(c, x + 12, y + 10, TEAMS[0]);
  chip(c, x + w - 102, y + 10, TEAMS[1]);
  c.fillStyle = '#ffffff';
  c.font = `900 32px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(match.score[0]), cx - 86, y + 28);
  c.fillText(String(match.score[1]), cx + 86, y + 28);
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.font = `900 20px ${FONT}`;
  c.fillText('—', cx - 58, y + 28);
  c.fillText('—', cx + 58, y + 28);
  // Clock, flashing in the last ten seconds.
  const urgent = match.clock <= 10 && match.state === 'play';
  c.fillStyle = urgent && Math.floor(match.time * 3) % 2 === 0 ? '#ff5a4e' : '#ffd83c';
  c.font = `900 30px ${FONT}`;
  c.fillText(clockText(match.clock), cx, y + 28);
  // Possession strip under the bar.
  const total = match.stats.possession[0] + match.stats.possession[1];
  const share = total > 0 ? match.stats.possession[0] / total : 0.5;
  const pw = 300;
  const px = cx - pw / 2;
  c.fillStyle = TEAMS[1].kit;
  roundRectPath(c, px, y + 58, pw, 6, 3);
  c.fill();
  c.fillStyle = TEAMS[0].kit;
  roundRectPath(c, px, y + 58, pw * share, 6, 3);
  c.fill();
  // Corners: game name left, difficulty and sound right.
  c.textAlign = 'left';
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.font = `900 17px ${FONT}`;
  c.fillText('GOAL RUSH', 16, 30);
  c.textAlign = 'right';
  c.font = `700 14px ${FONT_BODY}`;
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.fillText(`${match.difficulty.label} · ${match.sound.muted ? 'MUTED (M)' : 'SOUND ON (M)'}`, VIEW.width - 16, 30);
  if (match.state === 'play' || match.state === 'restart') {
    c.font = `400 11.5px ${FONT_BODY}`;
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.fillText('WASD move · Shift sprint · Space shoot/tackle · X pass · C switch · P pause', VIEW.width - 16, 50);
  }
  // Controlled player's stamina, bottom left on its own dark strip.
  if (match.controlled && (match.state === 'play' || match.state === 'restart')) {
    const st = match.controlled.stamina;
    c.fillStyle = 'rgba(8,12,28,0.72)';
    roundRectPath(c, 10, VIEW.height - 42, 196, 34, 8);
    c.fill();
    c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = `700 11px ${FONT_BODY}`;
    c.fillText('STAMINA', 18, VIEW.height - 31);
    c.fillStyle = 'rgba(255,255,255,0.16)';
    roundRectPath(c, 18, VIEW.height - 25, 180, 9, 4.5);
    c.fill();
    c.fillStyle = st > 0.3 ? '#7dd956' : '#ff5a4e';
    roundRectPath(c, 18, VIEW.height - 25, 180 * clamp(st, 0, 1), 9, 4.5);
    c.fill();
  }
}

function chip(c, x, y, team) {
  c.fillStyle = team.kit;
  roundRectPath(c, x, y, 90, 32, 7);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = `900 16px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(team.short, x + 45, y + 17);
}

/** Shot power: an arc over the carrier plus a big bar at the bottom of the screen. */
export function drawPowerMeter(c, x, y, power) {
  const r = 21;
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(0,0,0,0.45)';
  c.beginPath();
  c.arc(x, y, r, Math.PI * 0.85, Math.PI * 2.15);
  c.stroke();
  const hue = 120 - power * 120;
  c.strokeStyle = `hsl(${hue}, 92%, 55%)`;
  c.beginPath();
  c.arc(x, y, r, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * power));
  c.stroke();
  // Bottom bar.
  const bw = 340;
  const bx = VIEW.width / 2 - bw / 2;
  const by = VIEW.height - 44;
  c.fillStyle = 'rgba(8,12,28,0.85)';
  roundRectPath(c, bx - 8, by - 22, bw + 16, 44, 9);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = `700 12px ${FONT_BODY}`;
  c.textAlign = 'center';
  c.fillText('SHOT POWER', VIEW.width / 2, by - 10);
  c.fillStyle = 'rgba(255,255,255,0.18)';
  roundRectPath(c, bx, by, bw, 12, 6);
  c.fill();
  c.fillStyle = `hsl(${hue}, 92%, 55%)`;
  roundRectPath(c, bx, by, bw * power, 12, 6);
  c.fill();
}

export function drawBanner(c, banner) {
  const progress = 1 - banner.t / banner.dur;
  const scale = progress < 0.16 ? 0.6 + (progress / 0.16) * 0.45 : 1.05 - Math.min(0.05, (progress - 0.16) * 0.1);
  const alpha = banner.t < 0.3 ? banner.t / 0.3 : 1;
  c.save();
  c.globalAlpha = clamp(alpha, 0, 1);
  c.translate(VIEW.width / 2, 250);
  c.scale(scale, scale);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 76px ${FONT}`;
  c.lineWidth = 10;
  c.strokeStyle = 'rgba(6,10,24,0.85)';
  c.strokeText(banner.title, 0, 0);
  const grad = c.createLinearGradient(0, -40, 0, 40);
  grad.addColorStop(0, '#fff6c9');
  grad.addColorStop(0.55, '#ffd83c');
  grad.addColorStop(1, '#ff8a2e');
  c.fillStyle = grad;
  c.fillText(banner.title, 0, 0);
  if (banner.sub) {
    c.font = `900 26px ${FONT}`;
    c.lineWidth = 6;
    c.strokeText(banner.sub, 0, 58);
    c.fillStyle = '#ffffff';
    c.fillText(banner.sub, 0, 58);
  }
  c.restore();
}

export function drawKickoffCount(c, stateT) {
  const n = clamp(Math.ceil((stateT / 1.15) * 3), 1, 3);
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 92px ${FONT}`;
  c.lineWidth = 12;
  c.strokeStyle = 'rgba(6,10,24,0.85)';
  c.strokeText(String(n), VIEW.width / 2, 300);
  c.fillStyle = '#ffffff';
  c.fillText(String(n), VIEW.width / 2, 300);
  c.font = `900 24px ${FONT}`;
  c.fillText('GET READY', VIEW.width / 2, 362);
  c.restore();
}

// ---------- screens ----------

export function drawTitle(c, match) {
  c.fillStyle = 'rgba(6,10,24,0.62)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // Ball badge above the title.
  drawBallBadge(c, cx, 118, 34);
  c.font = `900 108px ${FONT}`;
  c.lineWidth = 14;
  c.strokeStyle = 'rgba(4,8,20,0.9)';
  c.strokeText('GOAL', cx, 212);
  c.fillStyle = '#ffffff';
  c.fillText('GOAL', cx, 212);
  const grad = c.createLinearGradient(cx - 260, 260, cx + 260, 330);
  grad.addColorStop(0, '#ffd83c');
  grad.addColorStop(0.5, '#ff8a2e');
  grad.addColorStop(1, '#e0342c');
  c.strokeText('RUSH', cx, 312);
  c.fillStyle = grad;
  c.fillText('RUSH', cx, 312);
  c.font = `700 21px ${FONT_BODY}`;
  c.fillStyle = '#dbe6ff';
  c.fillText('Six-a-side. Two minutes. Shape a move, bury the shot.', cx, 372);
  c.font = `700 16px ${FONT_BODY}`;
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.fillText('RED RUSH (you)  vs  BLUE WAVE', cx, 398);
  for (const b of titleButtons()) {
    const active = b.id === 'kickoff' || b.id === 'diff-' + match.difficultyKey;
    drawButton(c, b, { active, big: b.id === 'kickoff' });
  }
  // Controls strip.
  panel(c, cx - 470, 578, 940, 104, 'rgba(8,12,28,0.78)');
  c.textAlign = 'left';
  c.font = `700 15.5px ${FONT_BODY}`;
  c.fillStyle = '#ffffff';
  const rows = [
    ['WASD / Arrows', 'Move'], ['Shift', 'Sprint (stamina)'], ['Space hold + release', 'Charged shot'],
    ['X', 'Pass'], ['C', 'Switch player'], ['Space defending', 'Lunge tackle'],
    ['Mouse', 'Aim shots'], ['P', 'Pause'], ['M', 'Mute'],
  ];
  rows.forEach(([key, action], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = cx - 440 + col * 305;
    const y = 606 + row * 28;
    c.fillStyle = '#ffd83c';
    c.fillText(key, x, y);
    c.fillStyle = '#e8eeff';
    c.fillText('— ' + action, x + c.measureText(key).width + 8, y);
  });
  c.textAlign = 'center';
  c.font = `400 14px ${FONT_BODY}`;
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillText('Keys 1 / 2 / 3 pick difficulty · Enter kicks off', cx, 700);
}

function drawBallBadge(c, x, y, r) {
  const grad = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#c9d2e4');
  c.fillStyle = grad;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(20,26,40,0.55)';
  c.lineWidth = 1.5;
  c.stroke();
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = '#1c2434';
  for (let i = 0; i < 5; i++) {
    const a = 0.6 + (i * Math.PI * 2) / 5;
    c.beginPath();
    c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.30, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.arc(x, y, r * 0.27, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function drawFullTime(c, match) {
  c.fillStyle = 'rgba(6,10,24,0.55)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  panel(c, cx - 330, 150, 660, 320);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 54px ${FONT}`;
  c.fillStyle = '#ffffff';
  c.fillText('FULL TIME', cx, 205);
  const won = match.score[0] > match.score[1];
  const drew = match.score[0] === match.score[1];
  c.font = `900 34px ${FONT}`;
  c.fillStyle = won ? '#7dd956' : drew ? '#ffd83c' : '#ff5a4e';
  c.fillText(won ? 'VICTORY!' : drew ? 'HONOURS EVEN' : 'DEFEAT', cx, 252);
  c.font = `900 66px ${FONT}`;
  c.fillStyle = '#ffffff';
  c.fillText(`${match.score[0]} — ${match.score[1]}`, cx, 318);
  c.font = `700 17px ${FONT_BODY}`;
  c.fillStyle = '#dbe6ff';
  c.fillText(`${TEAMS[0].name}        ${TEAMS[1].name}`, cx, 362);
  const total = match.stats.possession[0] + match.stats.possession[1];
  const poss = total > 0 ? Math.round((match.stats.possession[0] / total) * 100) : 50;
  const stats = [
    ['Shots', match.stats.shots[0], match.stats.shots[1]],
    ['Saves', match.stats.saves[0], match.stats.saves[1]],
    ['Possession', poss + '%', 100 - poss + '%'],
  ];
  c.font = `700 17px ${FONT_BODY}`;
  stats.forEach(([label, a, b], i) => {
    const y = 398 + i * 26;
    c.textAlign = 'right';
    c.fillStyle = '#ffffff';
    c.fillText(String(a), cx - 80, y);
    c.textAlign = 'center';
    c.fillStyle = 'rgba(255,255,255,0.65)';
    c.fillText(label, cx, y);
    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.fillText(String(b), cx + 80, y);
  });
  for (const b of fullTimeButtons()) drawButton(c, b, { active: b.id === 'rematch' });
}

export function drawPause(c) {
  c.fillStyle = 'rgba(6,10,24,0.6)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  panel(c, cx - 220, 220, 440, 300);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 44px ${FONT}`;
  c.fillStyle = '#ffffff';
  c.fillText('PAUSED', cx, 262);
  for (const b of pauseButtons()) drawButton(c, b, { active: b.id === 'resume' });
}

// ---------- confetti ----------

export class Confetti {
  constructor() {
    this.pieces = [];
  }

  spawn(x, y, colours, count, rng) {
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const speed = 60 + rng() * 260;
      this.pieces.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 190,
        w: 5 + rng() * 6,
        h: 3 + rng() * 5,
        rot: rng() * Math.PI,
        vr: (rng() - 0.5) * 9,
        colour: colours[Math.floor(rng() * colours.length)],
        life: 2.2 + rng() * 1.6,
        sway: rng() * Math.PI * 2,
      });
    }
  }

  update(dt) {
    for (const p of this.pieces) {
      p.life -= dt;
      p.vy += 330 * dt;
      p.vx *= Math.exp(-0.9 * dt);
      p.vy *= Math.exp(-0.55 * dt);
      p.sway += dt * 5;
      p.x += (p.vx + Math.sin(p.sway) * 26) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.pieces = this.pieces.filter((p) => p.life > 0 && p.y < VIEW.height + 20);
  }

  draw(c) {
    for (const p of this.pieces) {
      c.save();
      c.globalAlpha = clamp(p.life, 0, 1);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.colour;
      c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      c.restore();
    }
  }
}
