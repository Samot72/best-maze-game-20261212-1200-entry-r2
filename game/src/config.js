// NEON HEIST tuning: level ladder, palette, and scoring in one place.
export const VIEW = { w: 1280, h: 720, boardX: 28, boardY: 92, boardW: 876, boardH: 596, panelX: 928 };

export const PALETTE = {
  bg: '#070818', floor: '#0b0d26', floorAlt: '#0e1030',
  wall: '#00e5ff', wallDim: '#1d3a6e', wallGlow: 'rgba(0,229,255,.55)',
  pink: '#ff2e88', gold: '#ffd23f', green: '#2eff8f', red: '#ff3355',
  violet: '#8b5cff', ink: '#eaf6ff', muted: '#8fa3c8', panel: 'rgba(10,12,34,.92)',
};

// Each vault floor: bigger maze, more patrol drones, more laser gates, tighter alarm.
export const LEVELS = [
  { name: 'LOBBY VAULT',    cols: 15, rows: 11, drones: 1, lasers: 2, cores: 5,  alarm: 75 },
  { name: 'DATA FLOOR',     cols: 17, rows: 12, drones: 2, lasers: 3, cores: 7,  alarm: 85 },
  { name: 'SERVER CRYPT',   cols: 19, rows: 13, drones: 3, lasers: 5, cores: 9,  alarm: 95 },
  { name: 'LASER GALLERY',  cols: 21, rows: 14, drones: 4, lasers: 7, cores: 11, alarm: 105 },
  { name: 'THE CORE VAULT', cols: 23, rows: 15, drones: 5, lasers: 9, cores: 13, alarm: 115 },
];

export function levelSpec(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return {
    name: 'DEEP VAULT ' + level, cols: 23 + extra * 2, rows: 15 + extra,
    drones: 5 + extra, lasers: 9 + extra * 2, cores: 13 + extra * 2, alarm: 115 + extra * 8,
  };
}

export const SCORE = { core: 250, keycard: 500, floor: 1000, secondLeft: 20, hit: -300 };
export const PLAYER_SPEED = 6.2;   // cells per second
export const DRONE_SPEED = 2.7;    // cells per second, rises a little per floor
export const SIGHT_RADIUS = 3.4;   // cells that count as explored around the thief
