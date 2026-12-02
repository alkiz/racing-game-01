// config.js — all static data for DUSTLINE GRAND PRIX:
// the four tracks, eight cars, twelve upgrades and the feat list.
// Nothing here is code that runs the game; it is the content the
// other modules read. Numbers are tuned so cars and tracks play
// differently: top speed, acceleration and grip trade off.

export const GAME_TITLE = 'DUSTLINE GRAND PRIX';
export const GAME_VERSION = '1.1.0';
export const LAPS_PER_RACE = 3;
export const FIELD_SIZE = 9; // player + 8 AI rivals

// ---------------------------------------------------------------- tracks
// kind: 'oval' | 'serpent' | 'city'. theme colors paint the ground.
// lengthHint is only a label for the UI; real length comes from geometry.
export const TRACKS = [
  {
    id: 'sunset-oval',
    name: 'Sunset Oval',
    tagline: 'Flat-out oval — slipstream, hold the line, never lift',
    kind: 'oval',
    width: 110,
    laps: 3,
    ground: '#c98a4b',
    groundAlt: '#bd7f42',
    road: '#3d3a44',
    curbA: '#e8e4da',
    curbB: '#c33b2f',
    deco: 'cactus',
    difficulty: 1,
  },
  {
    id: 'canyon-serpent',
    name: 'Canyon Serpent',
    tagline: 'Braking early wins here — a snake of hairpins in the rock',
    kind: 'serpent',
    width: 96,
    laps: 3,
    ground: '#8a5a3c',
    groundAlt: '#7d5136',
    road: '#43404a',
    curbA: '#f2ead8',
    curbB: '#e07b2a',
    deco: 'rock',
    difficulty: 2,
  },
  {
    id: 'harbor-lights',
    name: 'Harbor Lights',
    tagline: 'Night street circuit — 90-degree corners, walls, neon',
    kind: 'city',
    width: 100,
    laps: 3,
    ground: '#232838',
    groundAlt: '#1f2433',
    road: '#4a4a55',
    curbA: '#e8e4da',
    curbB: '#2f9fd8',
    deco: 'building',
    difficulty: 3,
  },
  {
    id: 'dune-rush',
    name: 'Dune Rush',
    tagline: 'Desert circuit — wide sweepers, sand dunes that steal your grip',
    kind: 'desert',
    width: 120,
    laps: 3,
    ground: '#d9a75f',
    groundAlt: '#c99a52',
    road: '#8a6a45',
    curbA: '#f2e6c8',
    curbB: '#b3541e',
    deco: 'dune',
    difficulty: 2,
    // Sand steals grip overall; the bumps in physics.js vary it further.
    gripMod: 0.88,
  },
];

// ---------------------------------------------------------------- cars
// topSpeed in px/s, accel in px/s^2, grip 0..1 (higher = less slide).
// body: 'gt' | 'open' | 'muscle' | 'rally' | 'f1' | 'truck' | 'buggy' |
// 'hyper' changes the silhouette the renderer draws; color is the livery.
export const CARS = [
  { id: 'ember-gt', name: 'Ember GT', body: 'gt', color: '#e8442e', topSpeed: 560, accel: 340, grip: 0.72, desc: 'Balanced grand tourer' },
  { id: 'volt-arrow', name: 'Volt Arrow', body: 'f1', color: '#2fb7e8', topSpeed: 610, accel: 300, grip: 0.80, desc: 'Top-speed monster' },
  { id: 'dune-runner', name: 'Dune Runner', body: 'rally', color: '#e8a13a', topSpeed: 520, accel: 380, grip: 0.66, desc: 'Rocket off the line' },
  { id: 'iron-mustang', name: 'Iron Mustang', body: 'muscle', color: '#7a4fd0', topSpeed: 580, accel: 330, grip: 0.70, desc: 'Big V8 muscle' },
  { id: 'ghost-fox', name: 'Ghost Fox', body: 'open', color: '#e8e8ec', topSpeed: 545, accel: 355, grip: 0.78, desc: 'Light and grippy' },
  { id: 'titan-hauler', name: 'Titan Hauler', body: 'truck', color: '#3fae5a', topSpeed: 500, accel: 400, grip: 0.60, desc: 'Heavy, brutal launch' },
  { id: 'sandfox-buggy', name: 'Sandfox Buggy', body: 'buggy', color: '#c98a2e', topSpeed: 540, accel: 360, grip: 0.84, desc: 'High grip, steady top speed' },
  { id: 'storm-gt', name: 'Storm GT', body: 'hyper', color: '#1f2a44', topSpeed: 640, accel: 290, grip: 0.76, desc: 'Fastest top speed, slow launch' },
];

// The 8 AI rivals: name, car, skill 0..1 (pace + line discipline).
export const RIVALS = [
  { name: 'Mara Voss', car: 'volt-arrow', skill: 0.96 },
  { name: 'Juno Park', car: 'ember-gt', skill: 0.92 },
  { name: 'Rex Calloway', car: 'iron-mustang', skill: 0.88 },
  { name: 'Ivy Chen', car: 'ghost-fox', skill: 0.84 },
  { name: 'Dario Fontana', car: 'dune-runner', skill: 0.80 },
  { name: 'Sana Iqbal', car: 'ember-gt', skill: 0.75 },
  { name: 'Ole Berg', car: 'storm-gt', skill: 0.70 },
  { name: 'Kip Marlowe', car: 'sandfox-buggy', skill: 0.64 },
];

// ---------------------------------------------------------------- upgrades
// Four systems x three levels. cost in credits, effect applied on top of
// the car's base stats (multiplicative where it says so).
export const UPGRADES = [
  { id: 'engine-1', system: 'Engine', level: 1, name: 'Engine Mk I — Tuned Intake', cost: 100, topSpeed: 1.04, accel: 1.06, desc: '+4% top speed, +6% acceleration' },
  { id: 'engine-2', system: 'Engine', level: 2, name: 'Engine Mk II — Turbo Kit', cost: 200, topSpeed: 1.08, accel: 1.10, desc: '+8% top speed, +10% acceleration' },
  { id: 'engine-3', system: 'Engine', level: 3, name: 'Engine Mk III — Race Block', cost: 400, topSpeed: 1.13, accel: 1.15, desc: '+13% top speed, +15% acceleration' },
  { id: 'tires-1', system: 'Tires', level: 1, name: 'Tires Mk I — Soft Compound', cost: 100, grip: 0.04, desc: '+4% grip, less slide' },
  { id: 'tires-2', system: 'Tires', level: 2, name: 'Tires Mk II — Slick Set', cost: 200, grip: 0.08, desc: '+8% grip' },
  { id: 'tires-3', system: 'Tires', level: 3, name: 'Tires Mk III — Aero Slicks', cost: 400, grip: 0.13, desc: '+13% grip, corners flat out' },
  { id: 'nitro-1', system: 'Nitro', level: 1, name: 'Nitro Mk I — 20L Tank', cost: 100, nitroMax: 20, desc: '+20 nitro capacity' },
  { id: 'nitro-2', system: 'Nitro', level: 2, name: 'Nitro Mk II — Twin Bottles', cost: 200, nitroMax: 45, desc: '+45 nitro capacity' },
  { id: 'nitro-3', system: 'Nitro', level: 3, name: 'Nitro Mk III — Rocket Feed', cost: 400, nitroMax: 80, nitroPower: 1.25, desc: '+80 capacity, +25% boost power' },
  { id: 'aero-1', system: 'Aero', level: 1, name: 'Aero Mk I — Front Splitter', cost: 100, grip: 0.03, topSpeed: 1.02, desc: '+3% grip, +2% top speed' },
  { id: 'aero-2', system: 'Aero', level: 2, name: 'Aero Mk II — Rear Wing', cost: 200, grip: 0.06, topSpeed: 1.04, desc: '+6% grip, +4% top speed' },
  { id: 'aero-3', system: 'Aero', level: 3, name: 'Aero Mk III — Ground Effect', cost: 400, grip: 0.10, topSpeed: 1.07, desc: '+10% grip, +7% top speed' },
];

// Points per finishing position in a career race (F1-style, top 9 score).
export const POINTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2];
// Credits per finishing position, plus 25 per fastest lap.
export const CREDITS_TABLE = [300, 220, 170, 130, 100, 80, 60, 40, 25];
export const FASTEST_LAP_BONUS = 25;

// Career: 10 races across the 4 tracks.
export const CAREER_CALENDAR = [
  'sunset-oval', 'canyon-serpent', 'dune-rush', 'harbor-lights',
  'sunset-oval', 'dune-rush', 'canyon-serpent', 'harbor-lights',
  'dune-rush', 'sunset-oval',
];
// Race 8 (index 7) runs Harbor Lights in the rain — see main.js.

// Weather variants: only Harbor Lights offers rain (grip -15%).
export const RAIN_TRACK_ID = 'harbor-lights';
export const RAIN_GRIP_MOD = 0.85;

// ---------------------------------------------------------------- feats
export const FEATS = [
  { id: 'first-win', name: 'First Blood', desc: 'Win your first race' },
  { id: 'pole-to-flag', name: 'Pole to Flag', desc: 'Win from pole position (P1 start)' },
  { id: 'drift-king', name: 'Drift King', desc: 'Drift for 5 seconds in one race' },
  { id: 'nitro-surge', name: 'Nitro Surge', desc: 'Use a full nitro tank in one race' },
  { id: 'clean-lap', name: 'Clean Lap', desc: 'A lap with no wall or car contact' },
  { id: 'hat-trick', name: 'Hat Trick', desc: 'Win 3 races in a row' },
  { id: 'champion', name: 'Dustline Champion', desc: 'Win the 10-race career championship' },
  { id: 'ghost-hunter', name: 'Ghost Hunter', desc: 'Beat your own ghost in Time Trial' },
  { id: 'desert-fox', name: 'Desert Fox', desc: 'Win a race at Dune Rush' },
  { id: 'survivor', name: 'Survivor', desc: 'Win an Elimination race' },
  { id: 'rain-master', name: 'Rain Master', desc: 'Win a race in the rain' },
  { id: 'nitro-hog', name: 'Nitro Hog', desc: 'Use nitro 10 times in one race' },
];

export function carById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}
export function trackById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}
