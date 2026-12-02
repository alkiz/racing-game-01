// physics.js — car movement: throttle/brake/steer, drift, off-track
// slowdown, nitro boost, car-to-car collisions and lap counting.
// One car is a plain state object; stepCar advances it one frame.

import { LAPS_PER_RACE } from './config.js';
import { nearestIndex, distAt, tangentAt } from './tracks.js';

export function makeCarState(carDef, opts = {}) {
  return {
    name: opts.name || carDef.name,
    car: carDef,
    x: opts.x || 0,
    y: opts.y || 0,
    angle: opts.angle || 0,
    speed: 0,
    // lateral slide velocity (drift): velocity not aligned with heading.
    slide: 0,
    isPlayer: !!opts.isPlayer,
    skill: opts.skill ?? 1,
    // Race progress.
    lap: 1,
    dist: opts.dist || 0,
    idx: opts.idx || 0,
    passedHalf: false,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    driftTime: 0,
    nitro: opts.nitro ?? 100,
    nitroUsed: 0,
    nitroUses: 0, // times the nitro button was freshly pressed
    _wasNitroOn: false,
    contacts: 0,
    lapTimes: [],
    lapStart: 0,
    lapsToWin: opts.lapsToWin || LAPS_PER_RACE,
    color: carDef.color,
    // Effective stats after upgrades (player) or skill (AI).
    topSpeed: carDef.topSpeed,
    accel: carDef.accel,
    grip: carDef.grip,
    nitroPower: 1,
    nitroMax: 100,
  };
}

// Place cars on the grid behind the start line, staggered two abreast.
export function placeOnGrid(cars, track) {
  const n = track.points.length;
  cars.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const back = 26 + row * 34;
    const idx = (n - Math.round(back / (track.length / n))) % n;
    const p = track.points[idx];
    const ang = tangentAt(track, idx);
    const nx = Math.cos(ang + Math.PI / 2) * side * 26;
    const ny = Math.sin(ang + Math.PI / 2) * side * 26;
    car.x = p.x + nx;
    car.y = p.y + ny;
    car.angle = ang;
    car.idx = idx;
    car.dist = distAt(track, idx) - track.length;
    car.lap = 1;
  });
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step. input: {throttle 0..1, brake 0..1, steer -1..1, nitro bool}
export function stepCar(car, input, track, dt, raceTime) {
  const top = car.topSpeed * (car.offTrack ? 0.55 : 1);
  const nitroOn = input.nitro && car.nitro > 0 && car.speed > 40;
  if (nitroOn && !car._wasNitroOn) car.nitroUses += 1;
  car._wasNitroOn = nitroOn;
  if (nitroOn) {
    car.nitro = Math.max(0, car.nitro - 34 * dt);
    car.nitroUsed += 34 * dt;
  }
  const boost = nitroOn ? 1.45 * car.nitroPower : 1;
  const accelRate = car.accel * (car.offTrack ? 0.45 : 1) * boost;
  if (input.throttle > 0) car.speed += accelRate * input.throttle * dt;
  if (input.brake > 0) car.speed -= (car.accel * 1.6 + 240) * input.brake * dt;
  // Drag + rolling resistance; top speed is an asymptote.
  car.speed -= car.speed * 0.28 * dt;
  car.speed -= 14 * dt * Math.sign(car.speed);
  if (car.speed < 0) car.speed = Math.max(car.speed, -90);
  if (car.speed > top * boost) car.speed = top * boost;

  // Steering: sharper at low speed, and grip decides how much of the
  // turn becomes slide (drift) instead of heading change.
  // Grip modifiers, multiplied in: sand (track gripMod), rain (-15%)
  // and the dune bumps on a desert track (grip waves with distance).
  let gripMod = (track.gripMod || 1) * (track.weather === 'rain' ? 0.85 : 1);
  if (track.def.kind === 'desert') gripMod *= 0.92 + 0.08 * Math.sin(car.dist * 0.02);
  const steerAuthority = 2.35 * (1 - Math.min(1, Math.abs(car.speed) / 700) * 0.45);
  const steerInput = input.steer * steerAuthority * Math.sign(car.speed || 1);
  const gripFactor = car.grip * (car.offTrack ? 0.55 : 1) * gripMod;
  car.angle += steerInput * gripFactor * dt * Math.min(1, Math.abs(car.speed) / 120 + 0.25);
  const slideTarget = steerInput * (1 - gripFactor) * Math.abs(car.speed) * 0.35;
  car.slide += (slideTarget - car.slide) * Math.min(1, 6 * dt);
  car.drifting = Math.abs(car.slide) > 26 && Math.abs(car.speed) > 180;
  if (car.drifting) car.driftTime += dt;

  // Velocity = forward + lateral slide, then decay the slide.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const sx = Math.cos(car.angle + Math.PI / 2);
  const sy = Math.sin(car.angle + Math.PI / 2);
  car.x += (fx * car.speed + sx * car.slide) * dt;
  car.y += (fy * car.speed + sy * car.slide) * dt;
  car.slide *= Math.max(0, 1 - 3.2 * dt);

  // Track position: nearest centerline point near the last known one.
  const idx = nearestIndex(track.points, car.x, car.y, car.idx);
  const p = track.points[idx];
  const dOff = Math.hypot(car.x - p.x, car.y - p.y);
  car.offTrack = dOff > track.halfWidth;
  const newDist = distAt(track, idx);
  // Monotonic progress: accept only small steps (no teleporting laps).
  let delta = newDist - (car._lastDist ?? newDist);
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > -60 && delta < 400) car.dist += delta;
  car._lastDist = newDist;
  car.idx = idx;

  // Lap counting: must pass the halfway mark, then cross the line.
  const lapDist = car.dist + track.length * (car.lap - 1);
  if (!car.passedHalf && lapDist > track.length * 0.55) car.passedHalf = true;
  if (car.passedHalf && lapDist >= track.length * car.lap) {
    const lapTime = raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lapStart = raceTime;
    car.lap += 1;
    car.passedHalf = false;
    if (car.lap > (car.lapsToWin || LAPS_PER_RACE)) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }
  return car;
}

// Circle-vs-circle collisions between all cars: always push apart
// positionally, but scrub speed only when the cars are actually
// closing on each other — a pack rubbing panels keeps its pace.
export function collideCars(cars) {
  let contacts = 0;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Closing speed along the contact normal.
        const avx = Math.cos(a.angle) * a.speed;
        const avy = Math.sin(a.angle) * a.speed;
        const bvx = Math.cos(b.angle) * b.speed;
        const bvy = Math.sin(b.angle) * b.speed;
        const closing = (bvx - avx) * nx + (bvy - avy) * ny;
        if (closing < -20) {
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.97; b.speed = avg * 0.97;
        }
        a.contacts++; b.contacts++;
        contacts++;
      }
    }
  }
  return contacts;
}

// Race progress of a car: laps completed, then distance along the lap.
export function raceProgress(car, track) {
  return (car.lap - 1) * track.length + car.dist;
}

export function sortedByPosition(cars, track) {
  return [...cars].sort((a, b) => {
    // Eliminated cars always rank below the cars still racing.
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    const pa = (a.lap - 1) * track.length + a.dist;
    const pb = (b.lap - 1) * track.length + b.dist;
    return pb - pa;
  });
}

// Elimination mode: every time the leading car completes another lap,
// the last-placed car still racing is eliminated. Returns the car that
// was eliminated this call, or null. The race object carries elimLap
// (last lap that triggered an elimination) and elimOrder.
export function checkElimination(race) {
  if (race.mode !== 'elimination' || race.finished) return null;
  if (race.elimLap === undefined) race.elimLap = 1;
  if (!race.elimOrder) race.elimOrder = [];
  const active = race.cars.filter((c) => !c.eliminated);
  if (active.length <= 1) return null;
  const maxLap = Math.max(...active.map((c) => c.lap));
  if (maxLap <= race.elimLap) return null;
  race.elimLap = maxLap;
  const order = sortedByPosition(active, race.track);
  const last = order[order.length - 1];
  last.eliminated = true;
  last.elimTime = race.raceTime;
  race.elimOrder.push(last);
  return last;
}

export { wrapAngle };
