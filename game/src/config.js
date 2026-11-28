// Every tuning number and colour for Gobble or Gobbled in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 612 };

/** Fixed simulation step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Pixels of world travel per metre of distance shown on the HUD. */
export const PX_PER_METRE = 40;

/** Distance to the forest fence: reach it and the turkey escapes. */
export const GOAL_METRES = 1500;

/** Stage boundaries in metres: 0 farmyard, 1 hayfield, 2 kitchen yard. */
export const STAGE_METRES = [0, 500, 1000];

export const STAGE_NAMES = ['THE FARMYARD', 'THE HAYFIELD', 'THE KITCHEN YARD'];

export const TURKEY = {
  x: 410, // fixed screen anchor; the world scrolls past
  width: 92,
  height: 76,
  duckHeight: 46,
  gravity: 2300,
  holdGravityScale: 0.62, // holding jump while rising floats a little longer
  jumpVelocity: -880,
  flapVelocity: -620,
  fastFallVelocity: 1500,
  runFrameSeconds: 0.09,
};

export const RUN = {
  startSpeed: 360, // px/s of world scroll
  stageSpeedBonus: 70, // added per stage
  maxSpeed: 640,
  stumbleScale: 0.5, // speed multiplier while stumbling
  stumbleSeconds: 0.75,
  invulnerableSeconds: 1.4,
};

export const FARMER = {
  startGap: 330, // px between farmer's hands and the turkey
  maxGap: 460,
  catchGap: 52,
  resetGap: 320,
  creepPerSecond: 11, // he gains a little ground every second, more each stage
  creepStageBonus: 6,
  stumbleGain: 130, // px he gains when the turkey trips
  cornLoss: 70, // px he falls back when the turkey snatches corn
  catchInvulnerableSeconds: 2.2,
};

export const FEATHERS = 3;

export const SCORE = {
  perMetre: 1,
  corn: 50,
  nearMiss: 25,
};

/** Obstacle catalogue: size, and which stages it appears in. */
export const OBSTACLES = {
  fence: { width: 56, height: 74, stages: [0, 1, 2], weight: 3 },
  pumpkin: { width: 50, height: 40, stages: [0, 1, 2], weight: 3 },
  crates: { width: 76, height: 96, stages: [0, 1, 2], weight: 2 },
  oven: { width: 118, height: 100, stages: [1, 2], weight: 2 },
  knife: { width: 58, height: 20, stages: [0, 1, 2], weight: 3, flies: true },
  haybale: { width: 62, height: 70, stages: [1, 2], weight: 2, rolls: true },
  scarecrow: { width: 60, height: 104, stages: [0, 1, 2], weight: 2 },
  barrels: { width: 84, height: 78, stages: [0, 1, 2], weight: 2 },
};

export const SPAWN = {
  minGapSeconds: 0.92, // travel time between obstacles, shrinks per stage
  gapStageScale: 0.82,
  gapJitterSeconds: 0.45,
  cornChance: 0.5, // a corn cob often floats near an obstacle
  cornGapSeconds: 1.6,
  patternChance: 0.32, // chance a spawn becomes a two obstacle phrase
  cornTrailChance: 0.4, // chance a free corn spawn becomes a 3 cob arc trail
};

/** How many world objects can exist at once; pools are allocated at boot. */
export const POOL_SIZE = 48;

export const PALETTE = {
  ink: '#3b2314',
  cream: '#f7ead1',
  creamDim: '#d9c39a',
  straw: '#e8c15a',
  harvest: '#e8743b',
  barnRed: '#a63d2f',
  plum: '#2a1830',
  wattle: '#d94f3d',
  denim: '#4a6b8a',
  panel: 'rgba(32, 16, 24, 0.82)',
  panelEdge: '#e8c15a',
  danger: '#ff5a3c',
  good: '#9fd356',
};

/** Per-stage sky and ground colours, dawn plum to kitchen dusk. */
export const STAGE_SKY = [
  { top: '#4a2a52', mid: '#b4523f', low: '#f2a541', sun: '#ffd98a', hills: '#6b3550', ground: '#7a4a2b', groundDark: '#5d3820', grass: '#c98a3c' },
  { top: '#3d2450', mid: '#a84a44', low: '#ef8f3c', sun: '#ffcf7d', hills: '#5c2e4a', ground: '#8a5a30', groundDark: '#6b4423', grass: '#d9a84c' },
  { top: '#241a38', mid: '#6b3a52', low: '#c95f3a', sun: '#ffb37d', hills: '#3d2640', ground: '#5d4a3a', groundDark: '#463729', grass: '#8a7a52' },
];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-or-gobbled.best';
