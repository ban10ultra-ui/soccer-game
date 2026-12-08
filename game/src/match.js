// The match itself: state machine (title, kickoff, play, goal, restart, full time),
// possession, passing, charged shooting, tackles, keeper saves, bounds and goals.
// AI targets come from ai.js; drawing is delegated to pitch.js, players.js, ball.js and ui.js.

import { PITCH, GOAL, TEAMS, DIFFICULTIES, MATCH_SECONDS, SPEED, PLAYER_RADIUS, BALL_RADIUS } from './config.js';
import { clamp, dist, angleTo, lerp, makeRng } from './util.js';
import { makeTeams, resetToFormation, steerPlayer, clampToPitch, separatePlayers, drawPlayer } from './players.js';
import { Ball } from './ball.js';
import { decideAi, goalCenter, attackGoal, shapeTarget } from './ai.js';
import { buildStadiumCanvas, makeCrowd, drawCrowd } from './pitch.js';
import { Confetti, drawScoreboard, drawBanner, drawTitle, drawFullTime, drawPause, drawKickoffCount, drawPowerMeter } from './ui.js';

const MID_Y = PITCH.y + PITCH.h / 2;
const POSTS = [
  { x: PITCH.x, y: MID_Y - GOAL.mouth / 2 }, { x: PITCH.x, y: MID_Y + GOAL.mouth / 2 },
  { x: PITCH.x + PITCH.w, y: MID_Y - GOAL.mouth / 2 }, { x: PITCH.x + PITCH.w, y: MID_Y + GOAL.mouth / 2 },
];

export class Match {
  constructor(sound) {
    this.sound = sound;
    this.rng = makeRng(20261208);
    this.players = makeTeams(this.rng);
    this.ball = new Ball();
    this.stadium = buildStadiumCanvas();
    this.crowd = makeCrowd();
    this.confetti = new Confetti();
    this.state = 'title';
    this.paused = false;
    this.frozen = false;
    this.difficultyKey = 'pro';
    this.difficulty = DIFFICULTIES.pro;
    this.score = [0, 0];
    this.clock = MATCH_SECONDS;
    this.time = 0;
    this.stateT = 0;
    this.controlled = null;
    this.possessionTeam = 0;
    this.intendedReceiver = null;
    this.charge = null;
    this.justKicked = 0;
    this.keeperHoldT = 0;
    this.kickoffTeam = 0;
    this.restartInfo = null;
    this.banner = null;
    this.shake = 0;
    this.stats = { shots: [0, 0], saves: [0, 0], possession: [0, 0] };
    this.endGrace = 0;
    this.ball.placeAt(PITCH.x + PITCH.w / 2, MID_Y);
    this.controlled = this.players.find((p) => p.team === 0 && p.role === 'FW');
  }

  // ---------- match flow ----------

  startMatch(difficultyKey) {
    this.difficultyKey = difficultyKey;
    this.difficulty = DIFFICULTIES[difficultyKey];
    this.score = [0, 0];
    this.clock = MATCH_SECONDS;
    this.stats = { shots: [0, 0], saves: [0, 0], possession: [0, 0] };
    for (const p of this.players) p.stamina = 1;
    this.paused = false;
    this.kickoff(0);
  }

  kickoff(team) {
    resetToFormation(this.players);
    this.ball.placeAt(PITCH.x + PITCH.w / 2, MID_Y);
    this.ball.owner = null;
    this.ball.lastTouch = null;
    this.intendedReceiver = null;
    this.charge = null;
    this.kickoffTeam = team;
    const fw = this.players.find((p) => p.team === team && p.role === 'FW');
    fw.x = PITCH.x + PITCH.w / 2 - TEAMS[team].attackDir * 24;
    fw.y = MID_Y;
    fw.face = TEAMS[team].attackDir > 0 ? 0 : Math.PI;
    this.controlled = team === 0 ? fw : this.nearestOutfield(0, this.ball.x, this.ball.y);
    this.state = 'kickoff';
    this.stateT = 1.15;
    this.sound.whistle(false);
  }

  finishMatch() {
    this.state = 'fulltime';
    this.sound.whistle(true);
    if (this.score[0] > this.score[1]) {
      this.sound.goalRoar();
      this.confetti.spawn(PITCH.x + PITCH.w / 2, MID_Y - 120, ['#e0342c', '#ffd9d4', '#f5b921', '#ffffff'], 160, this.rng);
    }
    for (const p of this.players) {
      if (this.score[p.team] > this.score[1 - p.team]) p.celebrate = 3;
    }
  }

  toTitle() {
    this.state = 'title';
    this.paused = false;
    resetToFormation(this.players);
    this.ball.placeAt(PITCH.x + PITCH.w / 2, MID_Y);
    this.ball.owner = null;
    this.banner = null;
  }

  showBanner(title, sub, dur = 1.6) {
    this.banner = { title, sub, t: dur, dur };
  }

  // ---------- helpers ----------

  nearestOutfield(team, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  keeperOf(team) {
    return this.players.find((p) => p.team === team && p.role === 'GK');
  }

  /** The teammate a pass should find: open, advanced, and not too far away. */
  bestPassTarget(p) {
    const dir = TEAMS[p.team].attackDir;
    let best = null;
    for (const mate of this.players) {
      if (mate.team !== p.team || mate === p || mate.role === 'GK') continue;
      let openness = 170;
      for (const foe of this.players) {
        if (foe.team === p.team) continue;
        openness = Math.min(openness, dist(mate.x, mate.y, foe.x, foe.y));
      }
      const forward = (mate.x - p.x) * dir;
      const d = dist(p.x, p.y, mate.x, mate.y);
      const score = openness * 1.05 + forward * 0.5 - d * 0.24;
      if (!best || score > best.score) best = { player: mate, openness, score };
    }
    return best;
  }

  gainPossession(p) {
    this.ball.owner = p;
    this.ball.lastTouch = p;
    this.possessionTeam = p.team;
    this.intendedReceiver = null;
    this.charge = null;
    p.reactTimer = 0;
    if (p.role === 'GK') {
      this.keeperHoldT = 0.8;
      if (p.team === 0) this.controlled = this.nearestOutfield(0, this.ball.x, this.ball.y);
    } else if (p.team === 0) {
      this.controlled = p;
    } else if (this.controlled && this.ball.owner !== this.controlled) {
      this.controlled = this.nearestOutfield(0, this.ball.x, this.ball.y);
    }
  }

  // ---------- actions ----------

  tryPass(p) {
    const mate = this.bestPassTarget(p);
    if (!mate) return;
    const target = mate.player;
    const d = dist(p.x, p.y, target.x, target.y);
    const speed = clamp(d * 1.6, SPEED.passMin, SPEED.passMax);
    const lead = (d / speed) * 0.78;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const angle = angleTo(p.x, p.y, tx, ty);
    p.face = angle;
    this.ball.kick(angle, speed, 0.03);
    this.ball.lastTouch = p;
    this.intendedReceiver = target;
    this.justKicked = 0.14;
    this.sound.passBall();
    if (target.team === 0) this.controlled = target;
  }

  aiPass(p) {
    this.tryPass(p);
  }

  /** Fire a shot. aimAngle is exact when given (AI), else worked out from the human's aim. */
  tryShoot(p, power, aimAngle = null, input = null) {
    this.stats.shots[p.team]++;
    let angle = aimAngle;
    if (angle === null) {
      const goal = attackGoal(p.team);
      const keeper = this.keeperOf(1 - p.team);
      const aim = input ? input.aimPoint() : null;
      if (aim && dist(aim.x, aim.y, p.x, p.y) > 36) {
        angle = angleTo(p.x, p.y, aim.x, aim.y);
      } else {
        const cornerY = keeper.y < MID_Y ? MID_Y + GOAL.mouth * 0.34 : MID_Y - GOAL.mouth * 0.34;
        angle = angleTo(p.x, p.y, goal.x, cornerY);
        if (input) {
          const mv = input.moveVector();
          angle += mv.y * 0.30;
        }
      }
      angle += (this.rng() - 0.5) * 2 * (0.015 + power * 0.045);
    }
    const speed = lerp(SPEED.shotMin, SPEED.shotMax, power);
    const lift = clamp(power * 1.5 - 0.18, 0, 1.5);
    p.face = angle;
    this.ball.kick(angle, speed, lift);
    this.ball.lastTouch = p;
    this.intendedReceiver = null;
    this.justKicked = 0.2;
    this.charge = null;
    this.sound.kick(power);
    this.sound.cheer(0.25);
  }

  aiShoot(p) {
    const goal = attackGoal(p.team);
    const keeper = this.keeperOf(1 - p.team);
    const cornerY = keeper.y < MID_Y ? MID_Y + GOAL.mouth * 0.38 : MID_Y - GOAL.mouth * 0.38;
    const angle = angleTo(p.x, p.y, goal.x, cornerY) + (this.rng() - 0.5) * 2 * this.difficulty.aiShootError;
    const power = clamp(dist(p.x, p.y, goal.x, goal.y) / 480, 0.5, 0.95);
    this.tryShoot(p, power, angle);
  }

  tryTackle(p) {
    if (p.tackleCd > 0 || p.lunge > 0) return;
    p.lunge = 0.24;
    p.tackleCd = 0.95;
    const angle = angleTo(p.x, p.y, this.ball.x, this.ball.y);
    p.face = angle;
    p.vx = Math.cos(angle) * 395;
    p.vy = Math.sin(angle) * 395;
  }

  aiTackle(p) {
    this.tryTackle(p);
  }

  resolveTackle(p) {
    const carrier = this.ball.owner;
    if (!carrier || carrier.team === p.team) return;
    if (dist(p.x, p.y, this.ball.x, this.ball.y) > 23) return;
    p.lunge = 0;
    let chance = p.team === 0 && p === this.controlled ? 0.66 : this.difficulty.aiTackle;
    // A carrier at full pace is harder to dispossess than one standing still.
    if (Math.hypot(carrier.vx, carrier.vy) > 205) chance *= 0.72;
    this.sound.tackle();
    if (this.rng() < chance) {
      if (this.rng() < 0.55) {
        this.gainPossession(p);
      } else {
        const angle = p.face + (this.rng() - 0.5) * 1.4;
        this.ball.kick(angle, 250, 0.05);
        this.ball.lastTouch = p;
        this.justKicked = 0.1;
      }
      carrier.slowT = 0.45;
      if (p.team === 0) this.sound.cheer(0.3);
    } else {
      p.slowT = 0.5;
    }
  }

  switchControlled() {
    const reds = this.players
      .filter((p) => p.team === 0 && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const idx = reds.indexOf(this.controlled);
    this.controlled = reds[(idx + 1) % reds.length];
  }

  // ---------- update ----------

  update(dt, input) {
    if (this.frozen || this.paused) return;
    this.time += dt;
    this.sound.update(dt);
    this.confetti.update(dt);
    this.shake = Math.max(0, this.shake - dt * 14);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.justKicked = Math.max(0, this.justKicked - dt);
    for (const p of this.players) p.slowT = Math.max(0, (p.slowT || 0) - dt);

    if (this.state === 'title' || this.state === 'fulltime') {
      this.idlePlayers(dt);
      return;
    }
    if (this.state === 'kickoff') {
      this.stateT -= dt;
      this.idlePlayers(dt);
      if (this.stateT <= 0) {
        const fw = this.players.find((p) => p.team === this.kickoffTeam && p.role === 'FW');
        this.gainPossession(fw);
        this.state = 'play';
      }
      return;
    }
    if (this.state === 'goal') {
      this.stateT -= dt;
      this.ball.vx *= Math.exp(-3 * dt);
      this.ball.vy *= Math.exp(-3 * dt);
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
      // Keep the ball inside the net while everyone celebrates.
      if (this.lastConceded === 0) this.ball.x = clamp(this.ball.x, PITCH.x - GOAL.depth + 11, PITCH.x + 4);
      else this.ball.x = clamp(this.ball.x, PITCH.x + PITCH.w - 4, PITCH.x + PITCH.w + GOAL.depth - 11);
      this.ball.y = clamp(this.ball.y, MID_Y - GOAL.mouth / 2 + 8, MID_Y + GOAL.mouth / 2 - 8);
      this.celebrationDrift(dt);
      if (this.stateT <= 0) {
        if (this.clock <= 0) this.finishMatch();
        else this.kickoff(this.lastConceded);
      }
      return;
    }
    if (this.state === 'restart') {
      this.stateT -= dt;
      this.restartDrift(dt);
      if (this.stateT <= 0) {
        this.gainPossession(this.restartInfo.taker);
        this.state = 'play';
      }
      return;
    }
    this.playUpdate(dt, input);
  }

  idlePlayers(dt) {
    for (const p of this.players) {
      steerPlayer(p, p.x, p.y, 0, dt, false);
      clampToPitch(p);
    }
  }

  celebrationDrift(dt) {
    for (const p of this.players) {
      const shape = shapeTarget(this, p);
      steerPlayer(p, shape.x, shape.y, p.celebrate > 0 ? 0.25 : 0.5, dt, false, 20);
      clampToPitch(p);
    }
    separatePlayers(this.players);
  }

  restartDrift(dt) {
    const info = this.restartInfo;
    for (const p of this.players) {
      if (p === info.taker) {
        steerPlayer(p, info.x, info.y, 1, dt, false, 4);
      } else {
        const shape = shapeTarget(this, p);
        let tx = shape.x;
        let ty = shape.y;
        if (p.team !== info.team) {
          const d = dist(p.x, p.y, info.x, info.y);
          if (d < 95) {
            const away = angleTo(info.x, info.y, p.x, p.y);
            tx = info.x + Math.cos(away) * 100;
            ty = info.y + Math.sin(away) * 100;
          }
        }
        steerPlayer(p, tx, ty, 0.85, dt, false, 14);
      }
      clampToPitch(p);
    }
    separatePlayers(this.players);
  }

  playUpdate(dt, input) {
    // Clock, with a short grace while a shot is flying at goal.
    this.clock -= dt;
    if (this.clock <= 0) {
      const b = this.ball;
      const flying = !b.owner && b.speed() > 200 && Math.abs(b.vx) > 120;
      if (flying && this.endGrace < 1.3) {
        this.endGrace += dt;
        this.clock = 0;
      } else {
        this.finishMatch();
        return;
      }
    }
    if (this.ball.owner) this.stats.possession[this.ball.owner.team] += dt;

    this.humanControl(dt, input);
    const orders = decideAi(this, dt);

    // The intended receiver runs onto the pass even when someone else is nearer.
    if (!this.ball.owner && this.intendedReceiver) {
      const r = this.intendedReceiver;
      if (r !== this.controlled) {
        const lead = 0.22;
        orders.set(r, { drive: 1, arrive: 2 });
        r.targetX = this.ball.x + this.ball.vx * lead;
        r.targetY = this.ball.y + this.ball.vy * lead;
        r.sprintWanted = true;
      }
    }

    for (const p of this.players) {
      if (p === this.controlled) continue; // steered in humanControl
      if (p.lunge > 0) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-4.5 * dt);
        p.vy *= Math.exp(-4.5 * dt);
        p.lunge = Math.max(0, p.lunge - dt);
        p.tackleCd = Math.max(0, p.tackleCd - dt);
        this.resolveTackle(p);
      } else {
        const order = orders.get(p) || { drive: 0.7, arrive: 16 };
        const drive = order.drive * (p.slowT > 0 ? 0.45 : 1) * (p.team === 1 ? this.difficulty.aiSpeed : 1);
        steerPlayer(p, p.targetX, p.targetY, drive, dt, this.ball.owner === p, order.arrive);
      }
      clampToPitch(p);
    }
    separatePlayers(this.players);

    // Keeper distribution after a catch.
    if (this.ball.owner && this.ball.owner.role === 'GK') {
      this.keeperHoldT -= dt;
      if (this.keeperHoldT <= 0) this.tryPass(this.ball.owner);
    }

    if (this.ball.owner) this.ball.followOwner(dt, this.time);
    else this.ball.updateLoose(dt);

    this.ballCollisions(dt);
    this.checkBounds();
  }

  humanControl(dt, input) {
    const p = this.controlled;
    if (!p) return;
    const mv = input.moveVector();
    p.sprintWanted = input.sprintHeld();
    const carrier = this.ball.owner === p;

    if (input.wasPressed('c') && !carrier) this.switchControlled();
    const me = this.controlled;

    if (me.lunge > 0) {
      me.x += me.vx * dt;
      me.y += me.vy * dt;
      me.vx *= Math.exp(-4.5 * dt);
      me.vy *= Math.exp(-4.5 * dt);
      me.lunge = Math.max(0, me.lunge - dt);
      me.tackleCd = Math.max(0, me.tackleCd - dt);
      this.resolveTackle(me);
      clampToPitch(me);
      return;
    }

    let drive = Math.hypot(mv.x, mv.y) > 0 ? 1 : 0;
    if (me.slowT > 0) drive *= 0.45;

    if (carrier) {
      if (input.wasPressed('x')) {
        this.tryPass(me);
      } else {
        const shootDown = input.spaceHeld() || input.mouseDown;
        if (shootDown && this.charge === null) this.charge = 0.1;
        if (shootDown && this.charge !== null) this.charge = clamp(this.charge + dt / 0.85, 0, 1);
        if (!shootDown && this.charge !== null) {
          this.tryShoot(me, this.charge, null, input);
        }
        if (this.charge !== null) drive *= 0.45;
      }
    } else {
      this.charge = null;
      if (input.wasPressed(' ') || input.mousePressed) this.tryTackle(me);
    }

    const tx = me.x + mv.x * 220;
    const ty = me.y + mv.y * 220;
    steerPlayer(me, tx, ty, drive, dt, this.ball.owner === me, 0);
    if (drive === 0) {
      me.vx *= Math.exp(-8 * dt);
      me.vy *= Math.exp(-8 * dt);
    }
    clampToPitch(me);
  }

  ballCollisions(dt) {
    const ball = this.ball;
    if (ball.owner) {
      // A lunging tackler reaching the ball steals or pokes it.
      for (const p of this.players) {
        if (p.lunge > 0 && p.team !== ball.owner.team) this.resolveTackle(p);
      }
      return;
    }
    // Posts first: the ping everyone remembers.
    for (const post of POSTS) {
      if (dist(ball.x, ball.y, post.x, post.y) < BALL_RADIUS + GOAL.postRadius && ball.speed() > 60) {
        ball.bounceOffPost(post.x, post.y);
        this.sound.postPing();
        this.showBanner('OFF THE POST!', '', 0.95);
        this.shake = Math.max(this.shake, 2.5);
      }
    }
    for (const p of this.players) {
      if (p === ball.lastTouch && this.justKicked > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (p.role === 'GK') {
        const goal = goalCenter(p.team);
        const towardGoal = Math.sign(ball.vx) === Math.sign(goal.x - ball.x) && ball.speed() > 160;
        const reach = (p.dive > 0 ? 27 : 22) + BALL_RADIUS;
        if (towardGoal && d < reach && ball.z < 1.3) {
          this.stats.saves[p.team]++;
          if (ball.speed() < 545 && ball.z < 0.95) {
            this.gainPossession(p);
            this.sound.save();
            if (ball.speed() > 330) this.showBanner('SAVED!', TEAMS[p.team].name + ' keeper', 0.9);
          } else {
            const away = angleTo(goal.x, goal.y, ball.x, ball.y) + (ball.y < MID_Y ? -0.85 : 0.85);
            ball.kick(away, ball.speed() * 0.42, 0.25);
            ball.lastTouch = p;
            this.justKicked = 0.12;
            this.sound.save();
            this.showBanner('PARRIED!', '', 0.85);
          }
          return;
        }
        if (d < PLAYER_RADIUS + BALL_RADIUS + 2 && ball.speed() < 300 && ball.z < 0.55) {
          this.gainPossession(p);
          return;
        }
        continue;
      }
      if (d < PLAYER_RADIUS + BALL_RADIUS + 3) {
        if (ball.speed() < 305 && ball.z < 0.55) {
          this.gainPossession(p);
          return;
        }
        // Block: the ball ricochets off the body.
        const nx = (ball.x - p.x) / Math.max(0.001, d);
        const ny = (ball.y - p.y) / Math.max(0.001, d);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.38;
          ball.vy *= 0.38;
          ball.lastTouch = p;
          if (ball.speed() > 200) this.sound.ooh();
        }
      }
    }
  }

  checkBounds() {
    const ball = this.ball;
    if (ball.owner) return;
    const midY = MID_Y;
    // Sidelines: throw-in against the last touch.
    if (ball.y < PITCH.y - 3 || ball.y > PITCH.y + PITCH.h + 3) {
      const team = ball.lastTouch ? 1 - ball.lastTouch.team : 0;
      const y = ball.y < PITCH.y ? PITCH.y + 6 : PITCH.y + PITCH.h - 6;
      this.startRestart('THROW-IN', team, clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30), y);
      return;
    }
    // Goal lines.
    const crossedLeft = ball.x < PITCH.x - 2;
    const crossedRight = ball.x > PITCH.x + PITCH.w + 2;
    if (!crossedLeft && !crossedRight) return;
    const defendingTeam = crossedLeft ? 0 : 1;
    const scoringTeam = 1 - defendingTeam;
    const inMouth = Math.abs(ball.y - midY) < GOAL.mouth / 2 - 1;
    if (inMouth && ball.z < 1.35) {
      this.goalScored(scoringTeam, defendingTeam);
      return;
    }
    if (inMouth && ball.z >= 1.35) {
      this.showBanner('OVER THE BAR!', '', 1.1);
      this.sound.ooh();
      this.goalKick(defendingTeam);
      return;
    }
    const lastTeam = ball.lastTouch ? ball.lastTouch.team : scoringTeam;
    if (lastTeam === defendingTeam) {
      const cx = crossedLeft ? PITCH.x + 12 : PITCH.x + PITCH.w - 12;
      const cy = ball.y < midY ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
      this.startRestart('CORNER', scoringTeam, cx, cy);
    } else {
      this.goalKick(defendingTeam);
    }
  }

  goalKick(team) {
    const goal = goalCenter(team);
    const dir = TEAMS[team].attackDir;
    this.startRestart('GOAL KICK', team, goal.x + dir * 46, MID_Y, this.keeperOf(team));
  }

  startRestart(kind, team, x, y, taker = null) {
    this.state = 'restart';
    this.stateT = 0.95;
    this.ball.placeAt(x, y);
    this.ball.owner = null;
    this.intendedReceiver = null;
    this.charge = null;
    const chosen = taker || this.nearestOutfield(team, x, y);
    this.restartInfo = { kind, team, x, y, taker: chosen };
    if (team === 0) this.controlled = chosen.role === 'GK' ? this.nearestOutfield(0, x, y) : chosen;
    this.showBanner(kind, TEAMS[team].name + ' ball', 0.95);
    this.sound.whistle(false);
  }

  goalScored(team, conceded) {
    this.score[team]++;
    this.lastConceded = conceded;
    this.state = 'goal';
    this.stateT = 2.6;
    this.charge = null;
    this.shake = 6;
    const goal = goalCenter(conceded);
    this.ball.x = clamp(this.ball.x, Math.min(goal.x, goal.x + (conceded === 0 ? -GOAL.depth + 8 : GOAL.depth - 8)), Math.max(goal.x, goal.x + (conceded === 0 ? -GOAL.depth + 8 : GOAL.depth - 8)));
    this.ball.vx *= 0.15;
    this.ball.vy *= 0.15;
    const scorer = this.ball.lastTouch && this.ball.lastTouch.team === team ? this.ball.lastTouch : this.nearestOutfield(team, goal.x, goal.y);
    for (const p of this.players) {
      if (p.team === team) p.celebrate = 2.4;
    }
    scorer.celebrate = 2.6;
    this.showBanner('GOAL!', TEAMS[team].name + '  ' + this.score[0] + ' — ' + this.score[1], 2.5);
    this.confetti.spawn(goal.x, MID_Y, [TEAMS[team].kit, TEAMS[team].trim, '#f5b921', '#ffffff'], 130, this.rng);
    this.confetti.spawn(PITCH.x + PITCH.w / 2, PITCH.y + 60, [TEAMS[team].kit, '#f5b921', '#ffffff'], 70, this.rng);
    this.sound.goalRoar();
  }

  // ---------- drawing ----------

  draw(c) {
    c.save();
    if (this.shake > 0.2) {
      c.translate((this.rng() - 0.5) * this.shake, (this.rng() - 0.5) * this.shake);
    }
    c.drawImage(this.stadium, 0, 0);
    const excitement = Math.max(this.sound.excitement, this.state === 'goal' ? 0.85 : 0);
    drawCrowd(c, this.crowd, this.time, excitement);

    // Pass hint: a dotted line to the best teammate while the human carries.
    if (this.state === 'play' && this.ball.owner && this.ball.owner === this.controlled) {
      const mate = this.bestPassTarget(this.controlled);
      if (mate) {
        c.save();
        c.strokeStyle = 'rgba(255,255,255,0.30)';
        c.lineWidth = 2;
        c.setLineDash([5, 7]);
        c.beginPath();
        c.moveTo(this.ball.x, this.ball.y);
        c.lineTo(mate.player.x, mate.player.y);
        c.stroke();
        c.setLineDash([]);
        c.strokeStyle = 'rgba(255,255,255,0.45)';
        c.beginPath();
        c.arc(mate.player.x, mate.player.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }

    // Controlled marker under the player.
    if (this.controlled && (this.state === 'play' || this.state === 'kickoff' || this.state === 'restart')) {
      const p = this.controlled;
      const pulse = 1 + Math.sin(this.time * 6) * 0.08;
      c.strokeStyle = '#ffd83c';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(p.x, p.y + 2, (PLAYER_RADIUS + 6) * pulse, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ffd83c';
      c.beginPath();
      c.moveTo(p.x - 6, p.y - PLAYER_RADIUS - 14);
      c.lineTo(p.x + 6, p.y - PLAYER_RADIUS - 14);
      c.lineTo(p.x, p.y - PLAYER_RADIUS - 6);
      c.closePath();
      c.fill();
    }

    // Painter's order: everyone sorted by y, ball among them.
    const drawables = this.players.map((p) => ({ y: p.y, kind: 'player', p }));
    drawables.push({ y: this.ball.y, kind: 'ball' });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) {
      if (d.kind === 'player') drawPlayer(c, d.p, this.time);
      else this.ball.draw(c);
    }

    if (this.charge !== null && this.ball.owner) {
      drawPowerMeter(c, this.ball.owner.x, this.ball.owner.y - PLAYER_RADIUS - 22, this.charge);
    }

    this.confetti.draw(c);
    c.restore();

    drawScoreboard(c, this);
    if (this.banner) drawBanner(c, this.banner);
    if (this.state === 'kickoff') drawKickoffCount(c, this.stateT);
    if (this.state === 'title') drawTitle(c, this);
    if (this.state === 'fulltime') drawFullTime(c, this);
    if (this.paused) drawPause(c);
  }
}
