// Team brains: shape shifting with the ball, pressing, covering, support runs,
// the AI ball carrier's dribble-pass-shoot choices and keeper positioning + dives.
// The match owns possession and physics; this module only sets targets and asks for actions.

import { PITCH, GOAL, TEAMS } from './config.js';
import { clamp, dist } from './util.js';

const MID_Y = PITCH.y + PITCH.h / 2;

export function goalCenter(teamId) {
  // The goal a team defends.
  return { x: teamId === 0 ? PITCH.x : PITCH.x + PITCH.w, y: MID_Y };
}

export function attackGoal(teamId) {
  return goalCenter(1 - teamId);
}

/** Home spot shifted toward the ball so the whole team slides as one block. */
export function shapeTarget(match, p) {
  const ball = match.ball;
  const dir = TEAMS[p.team].attackDir;
  const ballPull = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.22;
  let x = p.homeX + ballPull + dir * (match.possessionTeam === p.team ? 26 : -14);
  let y = p.homeY + (ball.y - MID_Y) * 0.16;
  // Stay goal-side of the ball when defending.
  if (match.possessionTeam !== p.team && p.role !== 'GK') {
    const goal = goalCenter(p.team);
    const depth = clamp(dist(ball.x, ball.y, goal.x, goal.y) / 620, 0.12, 0.5);
    x = x * (1 - depth * 0.35) + (ball.x + (goal.x - ball.x) * depth) * depth * 0.35;
  }
  return { x: clamp(x, PITCH.x + 16, PITCH.x + PITCH.w - 16), y: clamp(y, PITCH.y + 16, PITCH.y + PITCH.h - 16) };
}

function nearestOpponent(match, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of match.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return { player: best, distance: bestD };
}

function sortedByBall(match, teamId) {
  return match.players
    .filter((p) => p.team === teamId && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, match.ball.x, match.ball.y) - dist(b.x, b.y, match.ball.x, match.ball.y));
}

/** Keeper: hug the line, shade toward the ball, dive when a shot is truly coming. */
function keeperBrain(match, p, dt) {
  const diff = match.difficulty;
  const ball = match.ball;
  const goal = goalCenter(p.team);
  const dir = TEAMS[p.team].attackDir;
  const ballDist = dist(ball.x, ball.y, goal.x, goal.y);
  // Come a few steps off the line when the ball is far, stay home when it is close.
  const out = clamp(ballDist * 0.06, 10, 42);
  let tx = goal.x + dir * out;
  let ty = MID_Y + clamp((ball.y - MID_Y) * 0.55, -GOAL.mouth / 2 + 14, GOAL.mouth / 2 - 14);
  p.sprintWanted = false;

  const incoming = !ball.owner && Math.sign(ball.vx) === -dir && ball.speed() > 240;
  if (incoming) {
    // Where will the ball cross the keeper's line? (reactTimer ticks once per frame in decideAi.)
    const tCross = (tx - ball.x) / ball.vx;
    if (tCross > 0 && tCross < 0.85) {
      const crossY = ball.y + ball.vy * tCross;
      if (p.reactTimer > diff.keeperReact && p.dive <= 0) {
        const err = (match.rng() - 0.5) * 2 * diff.keeperError;
        p.dive = 0.42;
        p.diveSpeed = diff.keeperDive;
        p.diveDir = Math.atan2(crossY + err - p.y, tx - p.x);
        ty = clamp(crossY + err, MID_Y - GOAL.mouth / 2 - 6, MID_Y + GOAL.mouth / 2 + 6);
        p.sprintWanted = true;
        tx = goal.x + dir * 16;
      }
    }
  } else {
    p.reactTimer = 0;
  }
  if (ball.owner && ball.owner.team === p.team) {
    // Keeper holding the ball: match distributes after a beat.
    tx = goal.x + dir * 30;
    ty = MID_Y;
  }
  p.targetX = tx;
  p.targetY = ty;
  return { drive: p.dive > 0 ? 1 : 0.85, arrive: p.dive > 0 ? 2 : 12 };
}

/** The AI carrier: dribble into space, pass under pressure, shoot in range. */
function carrierBrain(match, p, dt) {
  const diff = match.difficulty;
  const goal = attackGoal(p.team);
  const dir = TEAMS[p.team].attackDir;
  const foe = nearestOpponent(match, p);
  const goalDist = dist(p.x, p.y, goal.x, goal.y);
  // reactTimer ticks once per frame in decideAi; decisions wait for it to pass aiReact.

  // Shoot when close enough, the angle is kind, the lane is not crowded,
  // and the carrier has held the ball a beat (no rebound spam).
  const angleOk = Math.abs(p.y - MID_Y) < 200;
  let laneBlocked = 0;
  for (const q of match.players) {
    if (q.team === p.team || q.role === 'GK') continue;
    const d = dist(p.x, p.y, q.x, q.y);
    const ahead = (q.x - p.x) * dir > 10;
    if (ahead && d < 130 && Math.abs(q.y - p.y) < 52) laneBlocked++;
  }
  if (goalDist < 330 && angleOk && laneBlocked < 3 && p.reactTimer > Math.max(diff.aiReact, 0.3)) {
    p.reactTimer = 0;
    match.aiShoot(p);
    return { drive: 0.4, arrive: 20 };
  }
  // Pass when a defender is on top of us or a teammate is wide open ahead —
  // unless we are close enough to finish first-time through the pressure.
  if (p.reactTimer > diff.aiReact) {
    const pressured = foe.distance < 62;
    const mate = match.bestPassTarget(p);
    const mateOpen = mate && mate.openness > 95 && (mate.player.x - p.x) * dir > 40;
    if (pressured && goalDist < 240 && laneBlocked < 2 && angleOk && !mateOpen) {
      p.reactTimer = 0;
      match.aiShoot(p);
      return { drive: 0.4, arrive: 20 };
    }
    if (pressured || mateOpen) {
      p.reactTimer = 0;
      match.aiPass(p);
      return { drive: 0.6, arrive: 20 };
    }
  }
  // Dribble: head for goal, veer away from the nearest defender.
  let tx = goal.x - dir * 30;
  let ty = MID_Y + clamp((p.y - MID_Y) * 0.5, -90, 90);
  if (foe.player && foe.distance < 130) {
    const away = Math.atan2(p.y - foe.player.y, p.x - foe.player.x);
    tx = p.x + Math.cos(away) * 90 + dir * 130;
    ty = p.y + Math.sin(away) * 90;
  }
  p.targetX = clamp(tx, PITCH.x + 18, PITCH.x + PITCH.w - 18);
  p.targetY = clamp(ty, PITCH.y + 18, PITCH.y + PITCH.h - 18);
  p.sprintWanted = foe.distance > 70 && p.stamina > 0.25;
  return { drive: 1, arrive: 6 };
}

/** Off-ball attacker: make a run that gives the carrier a real option. */
function supportBrain(match, p) {
  const dir = TEAMS[p.team].attackDir;
  const ball = match.ball;
  const shape = shapeTarget(match, p);
  let tx = shape.x;
  let ty = shape.y;
  if (p.role === 'FW' || p.role === 'MF') {
    // Push beyond the ball line into the channel on their side.
    const ahead = ball.x + dir * (p.role === 'FW' ? 150 : 80);
    tx = clamp(Math.max(tx * dir, ahead * dir) * dir, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    ty = clamp(ball.y + (p.homeY - MID_Y) * 0.9, PITCH.y + 26, PITCH.y + PITCH.h - 26);
    // Drift away from the nearest marker to stay findable.
    const foe = nearestOpponent(match, p);
    if (foe.player && foe.distance < 70) {
      ty += (p.y < foe.player.y ? -46 : 46);
      ty = clamp(ty, PITCH.y + 24, PITCH.y + PITCH.h - 24);
    }
  }
  p.targetX = tx;
  p.targetY = ty;
  p.sprintWanted = dist(p.x, p.y, tx, ty) > 130 && p.stamina > 0.35;
  return { drive: 0.92, arrive: 14 };
}

/** Defender: press the carrier, cover the lane, or hold the shifted shape. */
function defendBrain(match, p, rank) {
  const diff = match.difficulty;
  const ball = match.ball;
  const carrier = ball.owner;
  const goal = goalCenter(p.team);
  if (rank < diff.pressCount && carrier) {
    // Press right onto the carrier, a step goal-side so the tackle can actually land.
    const toGoal = Math.atan2(goal.y - carrier.y, goal.x - carrier.x);
    p.targetX = carrier.x + Math.cos(toGoal) * 15;
    p.targetY = carrier.y + Math.sin(toGoal) * 15;
    p.sprintWanted = dist(p.x, p.y, carrier.x, carrier.y) > 60;
    if (dist(p.x, p.y, carrier.x, carrier.y) < 30 && p.tackleCd <= 0 && p.reactTimer > diff.aiReact) {
      p.reactTimer = 0;
      match.aiTackle(p);
    }
    return { drive: 1, arrive: 4 };
  }
  if (rank === diff.pressCount && carrier) {
    // Cover: sit between the carrier and the most dangerous receiver.
    const mate = match.bestPassTarget(carrier);
    if (mate) {
      p.targetX = (carrier.x + mate.player.x) / 2;
      p.targetY = (carrier.y + mate.player.y) / 2;
    } else {
      const shape = shapeTarget(match, p);
      p.targetX = shape.x; p.targetY = shape.y;
    }
    p.sprintWanted = false;
    return { drive: 0.9, arrive: 12 };
  }
  const shape = shapeTarget(match, p);
  p.targetX = shape.x;
  p.targetY = shape.y;
  p.sprintWanted = false;
  return { drive: 0.82, arrive: 16 };
}

/** Loose ball: the closest man from each side hunts it, everyone else keeps shape. */
function looseBrain(match, p, rank) {
  if (rank === 0) {
    const ball = match.ball;
    const lead = 0.18;
    p.targetX = ball.x + ball.vx * lead;
    p.targetY = ball.y + ball.vy * lead;
    p.sprintWanted = p.stamina > 0.25;
    return { drive: 1, arrive: 2 };
  }
  const shape = shapeTarget(match, p);
  p.targetX = shape.x;
  p.targetY = shape.y;
  p.sprintWanted = false;
  return { drive: 0.8, arrive: 18 };
}

/**
 * Decide every AI player's target for this frame. Returns a Map player -> {drive, arrive}
 * so the match can steer them. The human's controlled player is skipped.
 */
export function decideAi(match, dt) {
  const orders = new Map();
  const ball = match.ball;
  for (const teamId of [0, 1]) {
    const ranked = sortedByBall(match, teamId);
    const rankOf = new Map(ranked.map((p, i) => [p, i]));
    for (const p of match.players) {
      if (p.team !== teamId) continue;
      if (p === match.controlled) continue;
      p.reactTimer += dt;
      if (p.role === 'GK') {
        orders.set(p, keeperBrain(match, p, dt));
        continue;
      }
      if (ball.owner === p) {
        orders.set(p, carrierBrain(match, p, dt));
      } else if (!ball.owner) {
        orders.set(p, looseBrain(match, p, rankOf.get(p) ?? 9));
      } else if (ball.owner.team === teamId) {
        orders.set(p, supportBrain(match, p));
      } else {
        orders.set(p, defendBrain(match, p, rankOf.get(p) ?? 9));
      }
    }
  }
  return orders;
}
