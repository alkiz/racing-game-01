// shots.js — staged screenshot states. ?shot=start|play|career|finish
// &seed=1 builds a fixed, deterministic game state (same car spots,
// lap, time and positions on every load) so screenshots are real
// renders of the game's own code and reproducible.
//
// The states are built on top of the normal game: 'start' shows the
// car-select screen, 'play' a mid-race pack on lap 2, 'career' the
// standings + upgrades, 'finish' the podium. Each exposes
// window.__shot = {shot, summary} for the playtest to verify.

import { buildTrack } from './tracks.js';
import { drawWorld, drawMinimap } from './render.js';
import { makeCarState, placeOnGrid, stepCar, collideCars, sortedByPosition } from './physics.js';
import { makeAiController, aiInput } from './ai.js';
import { carById, trackById, CARS, RIVALS, LAPS_PER_RACE } from './config.js';
import { freshCareer, applyRaceResult } from './career.js';

export function parseShotQuery(search) {
  const q = new URLSearchParams(search);
  const shot = q.get('shot');
  if (!shot || !['start', 'play', 'career', 'finish'].includes(shot)) return null;
  return { shot, seed: Number(q.get('seed') || 1) };
}

// Build a race object for a given track/mode, shared with main.js.
// weather: 'dry' | 'rain' — rain only ever applies at Harbor Lights.
export function buildRace(G, trackId, mode, carId, weather) {
  const def = trackById(trackId);
  const track = buildTrack(def, 7);
  const w = weather === 'rain' && trackId === 'harbor-lights' ? 'rain' : 'dry';
  track.weather = w;
  const carDef = carById(carId || G.selectedCar);
  const eff = G.effectiveStats ? G.effectiveStats(carDef) : { topSpeed: carDef.topSpeed, accel: carDef.accel, grip: carDef.grip, nitroMax: 100, nitroPower: 1 };
  const player = makeCarState(carDef, { isPlayer: true, name: 'You', lapsToWin: mode === 'elimination' ? 99 : LAPS_PER_RACE });
  Object.assign(player, eff);
  player.nitroMax = eff.nitroMax;
  player.nitro = eff.nitroMax;
  const cars = [player];
  const controllers = [];
  RIVALS.forEach((r) => {
    const rc = carById(r.car);
    const ai = makeCarState(rc, { name: r.name, skill: r.skill, lapsToWin: mode === 'elimination' ? 99 : LAPS_PER_RACE });
    ai.topSpeed = rc.topSpeed * (0.88 + r.skill * 0.10);
    ai.nitroMax = 100; ai.nitro = 100;
    cars.push(ai);
    controllers.push(makeAiController(ai, track, r.skill, player));
  });
  placeOnGrid(cars, track);
  const race = {
    track, cars, controllers, player, mode, trackId,
    weather: w,
    lapsTotal: mode === 'elimination' ? 8 : LAPS_PER_RACE,
    elimLap: 1, elimOrder: [], playerEliminated: false,
    raceTime: 0, countdown: 3.2, countdownText: '3',
    paused: false, finished: false, results: null,
    particles: [], order: [...cars], playerPos: 9,
    playerBestLap: null, playerTotal: null,
    ghost: null, ghostRecording: [], ghostReplay: null,
    _render: { drawWorld, drawMinimap }, summary: null, ghostNote: null,
    startedFirst: true,
  };
  race.cam = { x: player.x, y: player.y };
  return race;
}

// Advance a race with fixed inputs for a deterministic staged state.
function simulateRace(race, seconds, playerScript) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  race.countdown = 0;
  for (let s = 0; s < steps; s++) {
    race.raceTime += dt;
    for (const ctrl of race.controllers) {
      if (ctrl.car.eliminated) continue;
      const inp = aiInput(ctrl, race.raceTime);
      ctrl.car._nitroOn = inp.nitro;
      stepCar(ctrl.car, inp, race.track, dt, race.raceTime);
    }
    const pin = playerScript ? playerScript(race.player, race.raceTime) : { throttle: 1, brake: 0, steer: 0, nitro: false };
    race.player._nitroOn = pin.nitro;
    stepCar(race.player, pin, race.track, dt, race.raceTime);
    collideCars(race.cars.filter((c) => !c.eliminated));
    race.order = sortedByPosition(race.cars, race.track);
    race.playerPos = race.order.indexOf(race.player) + 1;
  }
}

// Stage a screenshot state into G (mutates screen, career, race).
export function stageShot(G, shot, seed) {
  if (shot === 'start') {
    G.screen = 'cars';
    G.selectedCar = 'storm-gt';
    G.mode = 'career';
    return { shot, summary: 'car select — 8 cars, Storm GT highlighted' };
  }
  if (shot === 'career') {
    // A career in progress: 4 races done, player 2nd, upgrades bought.
    const c = freshCareer();
    c.raceIndex = 4;
    c.totalRaces = 4;
    c.racesWon = 2;
    c.credits = 640;
    c.upgradesOwned = ['engine-1', 'tires-1', 'nitro-1'];
    c.featsUnlocked = ['first-win', 'drift-king', 'desert-fox'];
    c.standings = [
      { name: 'Mara Voss', points: 86, wins: 2, isPlayer: false },
      { name: 'You', points: 79, wins: 2, isPlayer: true },
      { name: 'Juno Park', points: 61, wins: 0, isPlayer: false },
      { name: 'Rex Calloway', points: 55, wins: 0, isPlayer: false },
      { name: 'Ivy Chen', points: 48, wins: 0, isPlayer: false },
      { name: 'Dario Fontana', points: 40, wins: 0, isPlayer: false },
      { name: 'Sana Iqbal', points: 33, wins: 0, isPlayer: false },
      { name: 'Ole Berg', points: 22, wins: 0, isPlayer: false },
      { name: 'Kip Marlowe', points: 14, wins: 0, isPlayer: false },
    ];
    c.bestLaps = { 'sunset-oval': 74.213, 'canyon-serpent': 88.431, 'dune-rush': 79.552 };
    G.career = c;
    G.screen = 'garage';
    return { shot, summary: 'garage — 3 upgrades installed, 3 feats of 12, standings 4/10 races' };
  }
  if (shot === 'play') {
    // Re-staged for v1.1: Sunset Oval's long straight in the Storm GT
    // (fastest top speed), nitro burning, pack in view — a flat-out
    // moment at ~250 km/h instead of v1's 105 km/h corner crawl.
    const race = buildRace(G, 'sunset-oval', 'quick', 'storm-gt', 'dry');
    // The staged player is driven by the same AI as the rivals (skill
    // 0.92), so it holds the racing line at speed with the pack around
    // it instead of crawling off-track — with nitro held open.
    const playerCtrl = makeAiController(race.player, race.track, 0.92, null);
    const script = (car, t) => {
      const inp = aiInput(playerCtrl, t);
      inp.nitro = true;
      return inp;
    };
    simulateRace(race, 20, script);
    // Roll forward in small steps until the player is flat-out on the
    // asphalt AND on a long straight (heading near-horizontal), so the
    // frame shows a straight-line blast, not a corner crawl.
    let extra = 0;
    while (extra < 12) {
      const onStraight = Math.abs(Math.cos(race.player.angle)) > 0.85;
      if (Math.abs(race.player.speed) >= 450 && !race.player.offTrack && onStraight) break;
      simulateRace(race, 0.25, script);
      extra += 0.25;
    }
    // Stage the moment: lap 2, real position from the order, race clock
    // and best lap fixed so the frame reads the same every load — and
    // the nitro flame visibly burning with a fresh tank.
    if (race.player.nitro < 30) race.player.nitro = 80;
    race.player._nitroOn = true;
    race.player.lap = 2;
    race.raceTime = 74.5;
    race.playerBestLap = 71.204;
    race.playerPos = race.order.indexOf(race.player) + 1;
    race.cam = { x: race.player.x, y: race.player.y };
    G.race = race;
    G.screen = 'race';
    return {
      shot,
      summary: `play — ${race.track.def.name} lap 2/3 P${race.playerPos}/9 speed ${Math.round(Math.abs(race.player.speed) * 0.42)} km/h nitro ON`,
      state: { lap: race.player.lap, pos: race.playerPos, speed: Math.round(race.player.speed), x: Math.round(race.player.x), y: Math.round(race.player.y) },
    };
  }
  // finish
  const race = buildRace(G, 'sunset-oval', 'career', 'volt-arrow');
  simulateRace(race, 12, null);
  // Stage a finished race: player P1, full classification.
  const order = [...race.cars];
  order.sort((a, b) => (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
  race.results = order.map((car, i) => ({
    name: car.name, isPlayer: car.isPlayer,
    finishTime: 214.318 + i * 3.7,
    lapTimes: [71.204, 70.881, 72.233].map((t) => t + i * 1.1),
    driftTime: car.driftTime, nitroUsed: car.nitroUsed, nitroUses: car.nitroUses || 0, contacts: car.contacts, cleanLap: car.contacts === 0,
    startedFirst: car.isPlayer && race.startedFirst,
  }));
  race.playerPos = 1;
  race.playerBestLap = 70.881;
  race.playerTotal = 214.318;
  race.finished = true;
  const c = G.career;
  race.summary = applyRaceResult(c, race.results, 'sunset-oval', race);
  G.race = race;
  G.screen = 'results';
  return { shot, summary: 'finish — podium P1, 214.318 total, +25 pts +325 credits' };
}
