// Match, physics, kit, and tactical configuration for SOLARIS CUP 3D.

export const PITCH = {
  length: 56,
  width: 36,
  halfLength: 28,
  halfWidth: 18,
  goalWidth: 8.6,
  goalHeight: 3.1,
  goalDepth: 2.6,
  postRadius: 0.14,
  penaltyBoxDepth: 9.5,
  penaltyBoxWidth: 19.0,
  sixYardDepth: 3.8,
  sixYardWidth: 11.4,
  centerCircleRadius: 5.2,
  penaltySpotDist: 6.8,
  cornerRadius: 1.2,
};

export const BALL_CONFIG = {
  radius: 0.44,
  gravity: 22.0,
  groundBounce: 0.62,
  turfDrag: 0.986,
  airDrag: 0.996,
  spinDecay: 0.975,
  magnusFactor: 0.042,
  postRestitution: 0.76,
  netDamping: 0.28,
  maxSpeed: 36.0,
  dribbleOffset: 0.88,
  pickupRadius: 1.15,
};

export const PLAYER_CONFIG = {
  baseSpeed: 8.4,
  sprintSpeed: 12.2,
  tiredSpeed: 6.3,
  accel: 34.0,
  turnSpeed: 14.0,
  staminaMax: 100,
  sprintDrainPerSec: 26.0,
  pressDrainPerSec: 18.0,
  recoverPerSec: 19.5,
  slowRecoverPerSec: 10.0,
  passSpeedMin: 13.5,
  passSpeedMax: 21.5,
  throughBallSpeed: 18.5,
  throughBallLoft: 5.2,
  shotSpeedMin: 17.0,
  shotSpeedMax: 32.5,
  shotLoftBase: 3.6,
  shotLoftMax: 9.8,
  shotChargeSec: 0.72,
  tackleSpeed: 15.5,
  tackleDuration: 0.34,
  tackleCooldown: 1.05,
  tackleRadius: 1.35,
  keeperSpeed: 8.6,
  keeperDiveSpeed: 14.2,
  keeperSaveReach: 1.75,
};

export const MATCH_RULES = {
  halfDurationRealSec: 60, // 2 x 60s = 2 minutes total displayed as 00:00 -> 90:00
  displayHalfMinutes: 45,
  goalBannerSec: 2.8,
  halftimeBannerSec: 2.2,
  setPiecePauseSec: 0.85,
  squadSize: 6, // 1 GK + 5 outfielders
};

export const DIFFICULTIES = {
  club: {
    id: 'club',
    label: 'Club',
    aiSpeedMul: 0.88,
    aiReactionSec: 0.32,
    aiShotError: 0.16,
    keeperReachMul: 0.88,
    pressIntensity: 0.68,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    aiSpeedMul: 0.98,
    aiReactionSec: 0.18,
    aiShotError: 0.09,
    keeperReachMul: 1.0,
    pressIntensity: 0.88,
  },
  legend: {
    id: 'legend',
    label: 'Legend',
    aiSpeedMul: 1.08,
    aiReactionSec: 0.08,
    aiShotError: 0.04,
    keeperReachMul: 1.14,
    pressIntensity: 1.05,
  },
};

export const CLUBS = [
  {
    id: 'solstice',
    name: 'Solstice Athletic',
    code: 'SOL',
    primary: '#e63946',
    secondary: '#fff3e0',
    accent: '#fbbf24',
    shorts: '#1e1b2e',
    keeperPrimary: '#0ea5e9',
    pattern: 'sash',
    styleLabel: 'High-Press 2-2-1',
    roster: ['Vega', 'Kael', 'Olsen', 'Ramos', 'Diaz', 'Sato'],
  },
  {
    id: 'cobalt',
    name: 'Cobalt Mariners',
    code: 'COB',
    primary: '#1d4ed8',
    secondary: '#e0f2fe',
    accent: '#38bdf8',
    shorts: '#0f172a',
    keeperPrimary: '#f97316',
    pattern: 'chevron',
    styleLabel: 'Counter 2-1-2',
    roster: ['Hart', 'Nolan', 'Toure', 'Kovacs', 'Park', 'Silva'],
  },
  {
    id: 'saffron',
    name: 'Saffron Rovers',
    code: 'SAF',
    primary: '#f59e0b',
    secondary: '#18181b',
    accent: '#fde68a',
    shorts: '#18181b',
    keeperPrimary: '#a855f7',
    pattern: 'stripes',
    styleLabel: 'Possession 1-3-1',
    roster: ['Bela', 'Mendes', 'Soren', 'Ibarra', 'Chen', 'Luka'],
  },
  {
    id: 'jade',
    name: 'Jade Terraces',
    code: 'JAD',
    primary: '#0d9488',
    secondary: '#f8fafc',
    accent: '#fb7185',
    shorts: '#134e4a',
    keeperPrimary: '#eab308',
    pattern: 'hoops',
    styleLabel: 'Wing-Play 1-2-2',
    roster: ['Arai', 'Kalu', 'Costa', 'Mora', 'Bauer', 'Zane'],
  },
];

// 6v6 base formation slots in normalized home-attacking-right space (x in [-1, 1], z in [-1, 1]).
export const FORMATION_SLOTS = [
  { role: 'GK', number: 1, x: -0.92, z: 0.0 },
  { role: 'CB', number: 4, x: -0.56, z: -0.34 },
  { role: 'CB', number: 5, x: -0.56, z: 0.34 },
  { role: 'CM', number: 8, x: -0.2, z: 0.0 },
  { role: 'LW', number: 11, x: 0.22, z: -0.52 },
  { role: 'ST', number: 9, x: 0.34, z: 0.42 },
];

export const MENTALITIES = {
  defend: { id: 'defend', label: 'Compact', lineShift: -0.14, pressRadius: 8.0 },
  balanced: { id: 'balanced', label: 'Balanced', lineShift: 0.0, pressRadius: 11.5 },
  attack: { id: 'attack', label: 'High Press', lineShift: 0.16, pressRadius: 15.5 },
};
