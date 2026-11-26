// Arunika Skies — tunables, palette, mission definitions.
// One job: every number the game balances on lives here, so tuning never
// means hunting through the physics or the renderer.

export const WORLD = {
  size: 4000, // world is size x size metres, centred on (0, 0)
  seaLevel: 0,
  seed: 20261126,
};

export const PLANE = {
  maxSpeedKts: 185,
  stallSpeedKts: 55,
  cruiseBaseKts: 58,
  accelKtsPerSec: 26,
  climbKtsPerSec: 14,
  sinkKtsPerSec: 22,
  maxPitchDeg: 26,
  maxBankDeg: 62,
  pitchRateDegPerSec: 34,
  bankRateDegPerSec: 70,
  levelRateDegPerSec: 26,
  turnRateDegPerSec: 30, // at full bank and cruise speed
  rudderRateDegPerSec: 9,
  throttleRatePerSec: 0.55,
  fuelCapacity: 100,
  fuelDrainPerSec: 0.16, // plus throttle * fuelDrainThrottle
  fuelDrainThrottle: 0.34,
  lowFuelWarn: 22,
  maxDamage: 100,
};

export const LANDING = {
  maxTouchVsMs: 3.2, // vertical speed allowed at touchdown
  maxTouchSpeedKts: 92,
  maxTouchBankDeg: 12,
  maxHeadingErrorDeg: 22,
  maxCentreOffsetM: 26,
  bounceVsMs: 5.5, // harder than this and it is a crash, not a bounce
  hardDamage: 18, // damage from a hard (but survivable) landing
  scrapeDamagePerSec: 30,
};

export const SCORE = {
  ring: 100,
  ringTimeBonusPerSec: 4,
  landingBase: 60,
  landingQualityMax: 240,
  missionBonus: 500,
  stormRingBonus: 40,
};

// Palette: one tropical look shared by terrain, sky, plane and HUD.
export const PALETTE = {
  skyTop: 0x2f6fd0,
  skyHorizon: 0xbfe3f2,
  fog: 0xcfe8f2,
  ocean: 0x1a6fb5,
  oceanDeep: 0x0e4d82,
  sand: 0xe8d29a,
  grass: 0x4f9e4d,
  jungle: 0x2f7d3a,
  rock: 0x8a8f96,
  runway: 0x3a3f46,
  runwayMark: 0xf2f2e8,
  ring: 0xff8c1a,
  ringDone: 0x37d67a,
  planeBody: 0xff5a3c,
  planeWing: 0xfff3e0,
  planeTrim: 0x1f6fb2,
  sun: 0xfff2b0,
};

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Cincin Arunika',
    short: 'Ring Run',
    blurb: 'Terbang melewati 8 cincin di atas kepulauan sebelum bahan bakar habis.',
    rings: 8,
    legs: 0,
    windGust: 0.25,
    timeLimitSec: 0, // no clock, fuel is the clock
    startRunway: 0,
    ringAltMin: 120,
    ringAltMax: 300,
  },
  {
    id: 'hop',
    name: 'Lompat Pulau',
    short: 'Island Hop',
    blurb: 'Lepas landas dari Arunika, mendarat di 3 landasan pulau lain. Mendarat mulus = poin besar.',
    rings: 0,
    legs: 3,
    windGust: 0.35,
    timeLimitSec: 0,
    startRunway: 0,
    ringAltMin: 120,
    ringAltMax: 300,
  },
  {
    id: 'storm',
    name: 'Kurir Badai',
    short: 'Storm Courier',
    blurb: 'Antar perbekalan: lewati 6 cincin lalu mendarat di Pulau Karang. Angin kencang, waktu terbatas.',
    rings: 6,
    legs: 1,
    windGust: 1.0,
    timeLimitSec: 300,
    startRunway: 0,
    ringAltMin: 140,
    ringAltMax: 320,
  },
];

export const RUNWAYS = [
  // id, island centre, heading (deg, 0 = north / -z), length, width, elevation
  { id: 0, name: 'Arunika Intl', cx: -950, cz: -650, headingDeg: 90, length: 520, width: 34, elev: 9 },
  { id: 1, name: 'Pulau Bara', cx: 850, cz: -550, headingDeg: 0, length: 460, width: 30, elev: 8 },
  { id: 2, name: 'Pulau Karang', cx: 1050, cz: 850, headingDeg: 135, length: 480, width: 30, elev: 10 },
  { id: 3, name: 'Pulau Ombak', cx: -750, cz: 900, headingDeg: 45, length: 440, width: 30, elev: 8 },
];

export const ISLANDS = [
  { cx: -950, cz: -650, radius: 720, peak: 95 },
  { cx: 850, cz: -550, radius: 560, peak: 70 },
  { cx: 1050, cz: 850, radius: 640, peak: 110 },
  { cx: -750, cz: 900, radius: 520, peak: 60 },
  { cx: 0, cz: 40, radius: 330, peak: 42 },
];
