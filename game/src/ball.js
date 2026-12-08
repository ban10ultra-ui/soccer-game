// The ball: rolling physics with friction, a rising arc on shots (height lifts the
// sprite off its shadow), spin from travel, a speed trail and post bounces.

import { BALL_RADIUS } from './config.js';

export class Ball {
  constructor() {
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.z = 0; // height above the grass, 0..~1.6; shots rise, passes stay low
    this.vz = 0;
    this.spin = 0;
    this.owner = null;
    this.lastTouch = null;
    this.trail = [];
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  placeAt(x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.z = 0; this.vz = 0;
    this.trail.length = 0;
  }

  /** Strike the ball: direction angle, speed, and how high the shot climbs. */
  kick(angle, speed, lift = 0) {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.vz = lift * 3.4;
    this.z = Math.max(this.z, 0.02);
    this.owner = null;
  }

  /** While owned, the ball rides just ahead of the dribbler's boots with a small bob. */
  followOwner(dt, time) {
    const o = this.owner;
    if (!o) return;
    const reach = 17 + Math.sin(time * 9) * 1.6;
    const tx = o.x + Math.cos(o.face) * reach;
    const ty = o.y + Math.sin(o.face) * reach;
    const k = Math.min(1, dt * 18);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.vx = o.vx; this.vy = o.vy;
    this.z = 0; this.vz = 0;
    this.spin += Math.hypot(o.vx, o.vy) * dt * 0.05;
    this.pushTrail();
  }

  updateLoose(dt) {
    // Rolling friction: strong at walking pace, gentle for a driven shot.
    const sp = this.speed();
    if (sp > 0) {
      const friction = sp > 380 ? 0.55 : 1.35;
      const keep = Math.exp(-friction * dt);
      this.vx *= keep;
      this.vy *= keep;
      if (this.speed() < 6) { this.vx = 0; this.vy = 0; }
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Height arc under gravity; a small bounce keeps the ball lively on landing.
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 6.4 * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = this.vz < -1.4 ? -this.vz * 0.32 : 0;
      }
    }
    this.spin += sp * dt * 0.055;
    this.pushTrail();
  }

  pushTrail() {
    this.trail.push({ x: this.x, y: this.y, z: this.z });
    if (this.trail.length > 9) this.trail.shift();
  }

  /** Bounce off a round post at (px, py): reflect velocity, keep most of the pace. */
  bounceOffPost(px, py) {
    const dx = this.x - px;
    const dy = this.y - py;
    const d = Math.max(0.001, Math.hypot(dx, dy));
    const nx = dx / d;
    const ny = dy / d;
    const dot = this.vx * nx + this.vy * ny;
    if (dot < 0) {
      this.vx -= 2 * dot * nx;
      this.vy -= 2 * dot * ny;
      this.vx *= 0.72;
      this.vy *= 0.72;
    }
    const minD = BALL_RADIUS + 5;
    this.x = px + nx * minD;
    this.y = py + ny * minD;
  }

  draw(c) {
    // Speed trail first, under everything.
    if (this.speed() > 330) {
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        const a = (i / this.trail.length) * 0.20;
        c.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        c.beginPath();
        c.arc(t.x, t.y - t.z * 9, BALL_RADIUS * (0.55 + (i / this.trail.length) * 0.4), 0, Math.PI * 2);
        c.fill();
      }
    }
    const liftPx = this.z * 11;
    const scale = 1 + this.z * 0.22;
    // Shadow stays on the grass and shrinks as the ball climbs.
    c.fillStyle = 'rgba(0,40,0,0.32)';
    c.beginPath();
    c.ellipse(this.x + 2 + this.z * 5, this.y + 4 + this.z * 4, BALL_RADIUS * (1 - this.z * 0.18), BALL_RADIUS * 0.55 * (1 - this.z * 0.18), 0, 0, Math.PI * 2);
    c.fill();
    // The ball itself: white with rotating black patches.
    const bx = this.x;
    const by = this.y - liftPx;
    const r = BALL_RADIUS * scale;
    const grad = c.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.2, bx, by, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#cfd6e4');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(bx, by, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(10,14,24,0.65)';
    c.lineWidth = 1.4;
    c.stroke();
    c.save();
    c.beginPath();
    c.arc(bx, by, r, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#1c2434';
    for (let i = 0; i < 5; i++) {
      const a = this.spin + (i * Math.PI * 2) / 5;
      const px = bx + Math.cos(a) * r * 0.62;
      const py = by + Math.sin(a) * r * 0.62;
      c.beginPath();
      c.arc(px, py, r * 0.30, 0, Math.PI * 2);
      c.fill();
    }
    c.beginPath();
    c.arc(bx, by, r * 0.26, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}
