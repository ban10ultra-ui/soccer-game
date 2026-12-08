// GOAL RUSH boot: canvas fitting, the frame loop, screen-level keys and clicks,
// and the staged scenes used for the entry's screenshots (?shot=title|attack|goal|fulltime).

import { Match } from './match.js';
import { SoundKit } from './audio.js';
import { Input } from './input.js';
import { titleButtons, fullTimeButtons, pauseButtons, hitButton } from './ui.js';
import { PITCH, DIFFICULTIES } from './config.js';
import { makeRng } from './util.js';

const MID_Y = PITCH.y + PITCH.h / 2;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const sound = new SoundKit();
const match = new Match(sound);
const input = new Input(canvas);
// Exposed for automated play-testing; harmless in normal play.
window.GOALRUSH = { match, sound };

function fitCanvas() {
  const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
  canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
  canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

window.addEventListener('keydown', () => sound.unlock());
canvas.addEventListener('pointerdown', () => sound.unlock());

function setDifficulty(key) {
  match.difficultyKey = key;
  match.difficulty = DIFFICULTIES[key];
  sound.click();
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    if (match.paused) {
      const b = hitButton(pauseButtons(), click.x, click.y);
      if (!b) continue;
      sound.click();
      if (b.id === 'resume') match.paused = false;
      else if (b.id === 'restart') { match.paused = false; match.startMatch(match.difficultyKey); }
      else if (b.id === 'title') match.toTitle();
      continue;
    }
    if (match.state === 'title') {
      const b = hitButton(titleButtons(), click.x, click.y);
      if (!b) continue;
      if (b.id.startsWith('diff-')) setDifficulty(b.id.slice(5));
      else if (b.id === 'kickoff') match.startMatch(match.difficultyKey);
    } else if (match.state === 'fulltime') {
      const b = hitButton(fullTimeButtons(), click.x, click.y);
      if (!b) continue;
      sound.click();
      if (b.id === 'rematch') match.startMatch(match.difficultyKey);
      else if (b.id === 'title') match.toTitle();
    }
  }
}

function handleKeys() {
  if (input.wasPressed('m')) sound.setMuted(!sound.muted);
  const inMatch = ['play', 'kickoff', 'restart', 'goal'].includes(match.state);
  if (inMatch && (input.wasPressed('p') || input.wasPressed('escape'))) {
    match.paused = !match.paused;
    sound.click();
  }
  if (match.state === 'title') {
    if (input.wasPressed('1')) setDifficulty('amateur');
    if (input.wasPressed('2')) setDifficulty('pro');
    if (input.wasPressed('3')) setDifficulty('legend');
    if (input.wasPressed('enter')) match.startMatch(match.difficultyKey);
  }
  if (match.state === 'fulltime' && input.wasPressed('enter')) match.startMatch(match.difficultyKey);
}

// ---------- staged screenshot scenes ----------

function playerAt(team, slot, fx, fy, face = 0) {
  const p = match.players.find((q) => q.team === team && q.slot === slot);
  p.x = PITCH.x + fx * PITCH.w;
  p.y = PITCH.y + fy * PITCH.h;
  p.face = face;
  p.vx = 0; p.vy = 0;
  return p;
}

function stageAttack(seed) {
  match.startMatch('pro');
  match.state = 'play';
  match.score = [1, 1];
  match.clock = 72;
  match.stats = { shots: [4, 3], saves: [1, 2], possession: [40, 32] };
  match.time = 5.3;
  const fw = playerAt(0, 5, 0.79, 0.56, -0.16);
  fw.stamina = 0.78;
  fw.vx = 150; fw.vy = -24;
  const mf = playerAt(0, 4, 0.70, 0.29, 0.25);
  mf.vx = 195; mf.vy = 42;
  playerAt(0, 3, 0.62, 0.78, 0.1);
  playerAt(0, 1, 0.30, 0.24, 0);
  playerAt(0, 2, 0.30, 0.76, 0);
  playerAt(0, 0, 0.04, 0.5, 0);
  playerAt(1, 1, 0.845, 0.43, Math.PI - 0.3);
  playerAt(1, 2, 0.83, 0.71, Math.PI + 0.4);
  playerAt(1, 3, 0.73, 0.19, Math.PI);
  playerAt(1, 4, 0.65, 0.58, Math.PI - 0.2);
  playerAt(1, 5, 0.56, 0.40, Math.PI);
  playerAt(1, 0, 0.978, 0.54, Math.PI);
  match.ball.owner = fw;
  match.ball.lastTouch = fw;
  match.possessionTeam = 0;
  match.controlled = fw;
  match.ball.placeAt(fw.x + Math.cos(fw.face) * 17, fw.y + Math.sin(fw.face) * 17);
  match.ball.owner = fw;
  match.charge = 0.72;
  match.rng = makeRng(seed);
}

function stageGoal(seed) {
  match.startMatch('pro');
  match.state = 'goal';
  match.stateT = 2.2;
  match.score = [2, 1];
  match.clock = 47;
  match.stats = { shots: [6, 4], saves: [1, 3], possession: [52, 40] };
  match.time = 8.1;
  const fw = playerAt(0, 5, 0.90, 0.55, 0.35);
  fw.celebrate = 2.4;
  const mf = playerAt(0, 4, 0.80, 0.34, 0.2);
  mf.celebrate = 2.2;
  playerAt(0, 3, 0.62, 0.72, 0.1);
  playerAt(0, 1, 0.32, 0.26, 0);
  playerAt(0, 2, 0.32, 0.74, 0);
  playerAt(0, 0, 0.04, 0.5, 0);
  playerAt(1, 1, 0.82, 0.44, Math.PI);
  playerAt(1, 2, 0.80, 0.68, Math.PI);
  playerAt(1, 3, 0.68, 0.30, Math.PI);
  playerAt(1, 4, 0.60, 0.62, Math.PI);
  playerAt(1, 5, 0.52, 0.44, Math.PI);
  const gk = playerAt(1, 0, 0.972, 0.58, Math.PI);
  gk.dive = 0.3;
  gk.diveDir = 1.1;
  match.ball.placeAt(PITCH.x + PITCH.w + 15, MID_Y + 24);
  match.ball.lastTouch = fw;
  match.controlled = fw;
  match.showBanner('GOAL!', 'RED RUSH  2 — 1', 2.5);
  match.banner.t = 2.2;
  const rng = makeRng(seed);
  match.confetti.spawn(PITCH.x + PITCH.w - 10, MID_Y, ['#e0342c', '#ffd9d4', '#f5b921', '#ffffff'], 130, rng);
  match.confetti.spawn(PITCH.x + PITCH.w / 2, PITCH.y + 60, ['#e0342c', '#f5b921', '#ffffff'], 70, rng);
  for (let i = 0; i < 34; i++) match.confetti.update(1 / 60);
}

function stageFullTime(seed) {
  match.startMatch('pro');
  match.state = 'fulltime';
  match.score = [2, 1];
  match.clock = 0;
  match.stats = { shots: [7, 4], saves: [2, 3], possession: [70, 50] };
  match.time = 11.4;
  const fw = playerAt(0, 5, 0.52, 0.46, 0.2);
  fw.celebrate = 3;
  const mf = playerAt(0, 4, 0.46, 0.60, -0.2);
  mf.celebrate = 3;
  playerAt(0, 3, 0.40, 0.36, 0);
  playerAt(0, 1, 0.24, 0.28, 0);
  playerAt(0, 2, 0.24, 0.72, 0);
  playerAt(0, 0, 0.05, 0.5, 0);
  playerAt(1, 5, 0.58, 0.54, Math.PI);
  playerAt(1, 4, 0.64, 0.38, Math.PI);
  playerAt(1, 3, 0.66, 0.66, Math.PI);
  playerAt(1, 1, 0.80, 0.30, Math.PI);
  playerAt(1, 2, 0.80, 0.70, Math.PI);
  playerAt(1, 0, 0.95, 0.5, Math.PI);
  match.ball.placeAt(PITCH.x + PITCH.w / 2, MID_Y);
  const rng = makeRng(seed);
  match.confetti.spawn(PITCH.x + PITCH.w / 2, MID_Y - 140, ['#e0342c', '#ffd9d4', '#f5b921', '#ffffff'], 120, rng);
  for (let i = 0; i < 26; i++) match.confetti.update(1 / 60);
}

function stageTitle() {
  match.toTitle();
  match.difficultyKey = 'pro';
  match.difficulty = DIFFICULTIES.pro;
  match.time = 2.0;
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
if (shot === 'attack') stageAttack(seed);
else if (shot === 'goal') stageGoal(seed);
else if (shot === 'fulltime') stageFullTime(seed);
else if (shot === 'title') stageTitle();
if (shot) match.frozen = true;

// ---------- frame loop ----------

let last = performance.now();
let statusTimer = 0;
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  input.update(dt);
  if (!match.frozen) {
    handleKeys();
    handleClicks();
    match.update(dt, input);
    statusTimer -= dt;
    if (statusTimer <= 0) {
      statusTimer = 1;
      statusEl.textContent = `GOAL RUSH: RED ${match.score[0]}, BLUE ${match.score[1]}, clock ${Math.max(0, Math.ceil(match.clock))} seconds, state ${match.state}`;
    }
  }
  match.draw(ctx);
  input.endFrame();
  if (shot) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
