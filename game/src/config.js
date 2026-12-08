// GOAL RUSH tuning: pitch geometry, team colours, formations and difficulty tables.
// Every other module reads its numbers from here so the game balances in one place.

export const VIEW = { width: 1280, height: 720 };

// The playing rectangle inside the canvas. Goals sit on its left and right edges.
export const PITCH = { x: 74, y: 122, w: 1132, h: 528 };
export const GOAL = { mouth: 168, depth: 30, postRadius: 5 };
export const BOX = { depth: 158, height: 320, sixDepth: 64, sixHeight: 196, spot: 112 };

export const MATCH_SECONDS = 120;
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 9.5;

export const TEAMS = [
  {
    id: 0, name: 'RED RUSH', short: 'RED', attackDir: 1,
    kit: '#e0342c', kitDark: '#a11f1a', trim: '#ffd9d4', shorts: '#ffffff', keeper: '#f5b921',
  },
  {
    id: 1, name: 'BLUE WAVE', short: 'BLU', attackDir: -1,
    kit: '#2456d6', kitDark: '#173a94', trim: '#d7e4ff', shorts: '#101c3a', keeper: '#37c978',
  },
];

// Six-a-side shape as pitch fractions for a team attacking right; mirrored for the other side.
// role: GK keeper, DF defender, MF midfielder, FW forward.
export const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.50, number: 1 },
  { role: 'DF', fx: 0.17, fy: 0.26, number: 4 },
  { role: 'DF', fx: 0.17, fy: 0.74, number: 5 },
  { role: 'MF', fx: 0.36, fy: 0.36, number: 8 },
  { role: 'MF', fx: 0.36, fy: 0.64, number: 10 },
  { role: 'FW', fx: 0.47, fy: 0.50, number: 9 },
];

export const DIFFICULTIES = {
  amateur: {
    label: 'AMATEUR', aiSpeed: 0.82, aiReact: 0.34, aiShootError: 0.16, aiTackle: 0.42,
    keeperReact: 0.34, keeperDive: 330, keeperError: 26, pressCount: 1,
  },
  pro: {
    label: 'PRO', aiSpeed: 0.95, aiReact: 0.20, aiShootError: 0.07, aiTackle: 0.58,
    keeperReact: 0.23, keeperDive: 430, keeperError: 14, pressCount: 2,
  },
  legend: {
    label: 'LEGEND', aiSpeed: 1.05, aiReact: 0.11, aiShootError: 0.05, aiTackle: 0.72,
    keeperReact: 0.15, keeperDive: 520, keeperError: 7, pressCount: 2,
  },
};

export const SPEED = {
  walk: 218, sprint: 305, withBall: 0.9, keeper: 240, accel: 1500,
  passMin: 330, passMax: 560, shotMin: 400, shotMax: 830,
};

export const STAMINA = { drain: 0.34, regen: 0.22, tiredAt: 0.25, tiredSpeed: 0.82 };
