// Players: creation from the formation, steering movement with stamina, and the
// top-down sprite drawing (kit, head, run bob, shadow, celebration pose).

import { PITCH, TEAMS, FORMATION, SPEED, STAMINA, PLAYER_RADIUS } from './config.js';
import { clamp, dist, turnToward } from './util.js';

const SKIN_TONES = ['#f2c79b', '#d99e6a', '#a96b3f', '#7a4a2b', '#e8b088'];
const HAIR_COLOURS = ['#201812', '#3a2a1a', '#0e0e0e', '#6b4a26', '#8a8a8a', '#c9a227'];

/** Pitch-fraction home spot for a formation slot, mirrored for the right-hand team. */
export function homeSpot(teamId, slot) {
  const f = FORMATION[slot];
  const fx = teamId === 0 ? f.fx : 1 - f.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.fy * PITCH.h };
}

export function makePlayer(teamId, slot, rng) {
  const home = homeSpot(teamId, slot);
  return {
    team: teamId,
    slot,
    role: FORMATION[slot].role,
    number: FORMATION[slot].number,
    x: home.x, y: home.y,
    vx: 0, vy: 0,
    face: teamId === 0 ? 0 : Math.PI,
    homeX: home.x, homeY: home.y,
    targetX: home.x, targetY: home.y,
    sprintWanted: false,
    stamina: 1,
    speedScale: 0.94 + rng() * 0.12,
    skin: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
    hair: HAIR_COLOURS[Math.floor(rng() * HAIR_COLOURS.length)],
    runPhase: rng() * Math.PI * 2,
    tackleCd: 0,
    lunge: 0,
    celebrate: 0,
    dive: 0, diveDir: 0,
    reactTimer: 0,
  };
}

export function makeTeams(rng) {
  const players = [];
  for (const team of TEAMS) {
    for (let slot = 0; slot < FORMATION.length; slot++) players.push(makePlayer(team.id, slot, rng));
  }
  return players;
}

export function resetToFormation(players) {
  for (const p of players) {
    const home = homeSpot(p.team, p.slot);
    p.x = home.x; p.y = home.y;
    p.vx = 0; p.vy = 0;
    p.targetX = home.x; p.targetY = home.y;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.lunge = 0; p.dive = 0; p.celebrate = 0;
  }
}

/** Top speed right now: sprinting, tired legs and carrying the ball all change it. */
export function playerTopSpeed(p, hasBall) {
  let speed = p.sprintWanted && p.stamina > 0.03 ? SPEED.sprint : SPEED.walk;
  if (p.stamina < STAMINA.tiredAt) speed *= STAMINA.tiredSpeed;
  if (hasBall) speed *= SPEED.withBall;
  if (p.role === 'GK') speed = p.dive > 0 ? (p.diveSpeed || 430) : Math.min(speed, SPEED.keeper);
  return speed * p.speedScale;
}

/**
 * Steer a player toward (tx, ty) with acceleration. `drive` is 0..1 (how hard to run);
 * arrival slows the player inside `arriveRadius` so marking and holding shape look natural.
 */
export function steerPlayer(p, tx, ty, drive, dt, hasBall, arriveRadius = 10) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const top = playerTopSpeed(p, hasBall) * drive;
  let wantX = 0;
  let wantY = 0;
  if (d > 0.001) {
    const arrive = arriveRadius > 0 ? clamp(d / arriveRadius, 0.12, 1) : 1;
    wantX = (dx / d) * top * arrive;
    wantY = (dy / d) * top * arrive;
  }
  const accel = SPEED.accel * dt;
  p.vx += clamp(wantX - p.vx, -accel, accel);
  p.vy += clamp(wantY - p.vy, -accel, accel);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const speedNow = Math.hypot(p.vx, p.vy);
  if (speedNow > 14) {
    p.face = turnToward(p.face, Math.atan2(p.vy, p.vx), 11 * dt);
    p.runPhase += dt * (7 + speedNow * 0.045);
  }
  // Stamina: sprinting drains, jogging or standing refills.
  if (p.sprintWanted && speedNow > SPEED.walk * 0.9) p.stamina = clamp(p.stamina - STAMINA.drain * dt, 0, 1);
  else p.stamina = clamp(p.stamina + STAMINA.regen * dt, 0, 1);
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.lunge = Math.max(0, p.lunge - dt);
  p.celebrate = Math.max(0, p.celebrate - dt);
  p.dive = Math.max(0, p.dive - dt);
}

/** Keep players on the pitch (keepers may step into their goal mouth a touch). */
export function clampToPitch(p) {
  const m = PLAYER_RADIUS - 2;
  p.x = clamp(p.x, PITCH.x + m - (p.role === 'GK' ? 8 : 0), PITCH.x + PITCH.w - m + (p.role === 'GK' ? 8 : 0));
  p.y = clamp(p.y, PITCH.y + m, PITCH.y + PITCH.h - m);
}

/** Players shove gently apart so bodies never overlap into one blob. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER_RADIUS * 1.7;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / d) * 0.5;
        const px = (b.x - a.x) * push;
        const py = (b.y - a.y) * push;
        a.x -= px; a.y -= py;
        b.x += px; b.y += py;
      }
    }
  }
}

/** Draw one player from above: shadow, kit body with stripe and number, head, arms. */
export function drawPlayer(c, p, time) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.keeper : team.kit;
  const kitDark = p.role === 'GK' ? shade(team.keeper) : team.kitDark;
  const speedNow = Math.hypot(p.vx, p.vy);
  const bob = speedNow > 20 ? Math.sin(p.runPhase) * 1.1 : Math.sin(time * 2 + p.slot) * 0.3;
  const stretch = p.dive > 0 ? 1.45 : 1;
  const r = PLAYER_RADIUS;

  // Shadow.
  c.fillStyle = 'rgba(0,40,0,0.30)';
  c.beginPath();
  c.ellipse(p.x + 3, p.y + 5, r * 0.95 * stretch, r * 0.62, p.dive > 0 ? p.diveDir : 0, 0, Math.PI * 2);
  c.fill();

  c.save();
  c.translate(p.x, p.y + bob * 0.4);
  c.rotate(p.face);
  if (p.dive > 0) c.scale(stretch, 0.82);
  // Arms: swing with the run, or thrown up in celebration.
  c.strokeStyle = p.skin;
  c.lineWidth = 4.2;
  c.lineCap = 'round';
  const swing = speedNow > 20 ? Math.sin(p.runPhase) * 4 : 0;
  c.beginPath();
  if (p.celebrate > 0) {
    c.moveTo(2, -r * 0.7); c.lineTo(10, -r * 1.5);
    c.moveTo(2, r * 0.7); c.lineTo(10, r * 1.5);
  } else {
    c.moveTo(0, -r * 0.75); c.lineTo(3 + swing * 0.4, -r * 1.18);
    c.moveTo(0, r * 0.75); c.lineTo(3 - swing * 0.4, r * 1.18);
  }
  c.stroke();
  // Body: kit disc with a darker rim, chest stripe and the shirt number.
  c.fillStyle = kit;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = kitDark;
  c.lineWidth = 2.4;
  c.stroke();
  c.save();
  c.beginPath();
  c.arc(0, 0, r - 1.2, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = team.trim;
  c.fillRect(-r, -3.4, r * 2, 6.8);
  c.fillStyle = 'rgba(0,0,0,0.14)';
  c.fillRect(-r, r * 0.45, r * 2, r);
  c.restore();
  c.fillStyle = p.team === 0 ? '#7d1220' : '#ffffff';
  c.font = 'bold 11px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(p.number), -1, 0.5);
  // Rim light so the kit pops off the grass.
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(0, 0, r - 0.8, Math.PI * 1.05, Math.PI * 1.75);
  c.stroke();
  // Head toward the facing edge, hair cap on top.
  c.fillStyle = p.skin;
  c.beginPath();
  c.arc(r * 0.42, 0, 5.4, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = p.hair;
  c.beginPath();
  c.arc(r * 0.42, 0, 5.4, Math.PI * 0.55, Math.PI * 1.45);
  c.fill();
  c.restore();
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 46);
  const g = Math.max(0, ((n >> 8) & 255) - 46);
  const b = Math.max(0, (n & 255) - 46);
  return `rgb(${r},${g},${b})`;
}
