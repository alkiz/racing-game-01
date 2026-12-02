// main.js — entry point: the game loop, the screen state machine,
// race setup and per-frame updates (countdown, AI, collisions,
// nitro pickups, particles, ghost recording, audio).

import { TRACKS, CARS, RIVALS, FEATS, LAPS_PER_RACE, RAIN_TRACK_ID } from './config.js';
import { buildTrack } from './tracks.js';
import { stepCar, collideCars, sortedByPosition, checkElimination } from './physics.js';
import { aiInput } from './ai.js';
import { drawWorld, drawMinimap } from './render.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { loadCareer, saveCareer, effectiveStats, applyRaceResult, checkFeats } from './career.js';
import { drawScreen, fmtTime } from './ui.js';
import { parseShotQuery, buildRace, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  canvas.width = 1280;
  canvas.height = 800;
}
resize();

const G = {
  ctx,
  input: makeInput(canvas),
  audio: makeAudio(),
  career: loadCareer(),
  screen: 'menu',
  mode: 'quick',
  selectedCar: 'ember-gt',
  selectedTrack: 'sunset-oval',
  weather: 'dry', // 'dry' | 'rain' — rain is only offered at Harbor Lights
  race: null,
  _clicks: [],
  trackShapes: {},
  // Content catalog, read by the playtest (and the UI) for counts.
  tracks: TRACKS,
  cars: CARS,
  feats: FEATS,
  modes: ['career', 'quick', 'timetrial', 'elimination'],
  effectiveStats(carDef) { return effectiveStats(carDef, G.career); },
  startRace(trackId, mode) { startRace(trackId, mode); },
};
for (const t of TRACKS) {
  G.trackShapes[t.id] = buildTrack(t, 7).points;
}

// ---------------------------------------------------------------- race setup
function startRace(trackId, mode) {
  // Weather: the track-select toggle (G.weather) applies only at Harbor
  // Lights; career race 8 is the scripted rain race at Harbor Lights.
  let weather = G.weather;
  if (mode === 'career' && trackId === RAIN_TRACK_ID && G.career.raceIndex === 7) weather = 'rain';
  if (weather === 'rain' && trackId !== RAIN_TRACK_ID) weather = 'dry';
  const race = buildRace(G, trackId, mode, G.selectedCar, weather);
  race._render = { drawWorld, drawMinimap };
  // Time trial: load the ghost of the stored best lap, if any.
  if (mode === 'timetrial') {
    race.ghostReplay = loadGhost(trackId);
    race.ghostRecording = [];
  }
  G.race = race;
  G.screen = 'race';
  G.audio.resume();
  setStatus(`Race started on ${race.track.def.name}. ${mode === 'timetrial' ? 'Time trial: beat your ghost.' : '3 laps, 9 cars.'}`);
}

function loadGhost(trackId) {
  try {
    const raw = window.localStorage.getItem('dustline-ghost-' + trackId);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function saveGhost(trackId, recording) {
  try { window.localStorage.setItem('dustline-ghost-' + trackId, JSON.stringify(recording)); } catch (e) { /* optional */ }
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---------------------------------------------------------------- per-frame race update
function updateRace(race, dt) {
  const input = G.input;
  const edges = input.consumeEdges();
  if (edges.pause) race.paused = !race.paused;
  if (edges.mute) { const m = G.audio.toggleMute(); setStatus(m ? 'Sound muted.' : 'Sound on.'); }
  if (edges.back) { G.screen = 'menu'; G.race = null; return; }
  if (race.paused) return;

  if (race.countdown > 0) {
    const prev = Math.ceil(race.countdown);
    race.countdown -= dt;
    race.countdownText = race.countdown > 2.2 ? '3' : race.countdown > 1.2 ? '2' : race.countdown > 0.2 ? '1' : 'GO!';
    if (Math.ceil(race.countdown) !== prev && race.countdown > 0) G.audio.beep(false);
    if (race.countdown <= 0) {
      race.countdown = 0;
      G.audio.beep(true);
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }

  race.raceTime += dt;
  input.poll();
  // Player input.
  const pin = {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    nitro: input.nitro,
  };
  const player = race.player;
  const prevLap = player.lap;
  player._nitroOn = pin.nitro && player.nitro > 0;
  stepCar(player, pin, race.track, dt, race.raceTime);
  if (player.lap > prevLap) {
    const lt = player.lapTimes[player.lapTimes.length - 1];
    if (lt) {
      if (!race.playerBestLap || lt < race.playerBestLap) {
        race.playerBestLap = lt;
        if (race.mode === 'timetrial') {
          const oldBest = G.career.bestLaps[race.trackId];
          if (!oldBest || lt < oldBest) {
            saveGhost(race.trackId, race.ghostRecording);
            race.ghostNote = `New best lap ${fmtTime(lt)} — ghost saved!`;
          }
        }
      }
      G.audio.blip(990, 0.1);
    }
  }
  // AI rivals. Eliminated cars (elimination mode) stop racing.
  for (const ctrl of race.controllers) {
    if (ctrl.car.eliminated) continue;
    const inp = aiInput(ctrl, race.raceTime);
    ctrl.car._nitroOn = inp.nitro;
    stepCar(ctrl.car, inp, race.track, dt, race.raceTime);
  }
  collideCars(race.cars.filter((c) => !c.eliminated));
  race.order = sortedByPosition(race.cars, race.track);
  race.playerPos = race.order.indexOf(player) + 1;
  race.playerTotal = player.finishTime;

  // Elimination mode: one car out per completed lap; the race ends
  // when the player is out or only one car is left standing.
  if (race.mode === 'elimination' && !race.finished) {
    const out = checkElimination(race);
    const active = race.cars.filter((c) => !c.eliminated);
    if (out) {
      if (out.isPlayer) {
        race.playerEliminated = true;
        race.playerPos = active.length + 1;
      } else {
        setStatus(`${out.name} eliminated! ${active.length} cars left.`);
      }
    }
    if (race.playerEliminated || active.length === 1) {
      finishEliminationRace(race);
      G.audio.blip(1560, 0.3, 'triangle', 0.15);
      setStatus(race.playerPos === 1 ? 'Elimination won — you are the Survivor!' : `Eliminated — P${race.playerPos}.`);
      return;
    }
  }

  // Nitro pickups: drive over one to refill.
  for (const pk of race.track.pickups) {
    if (pk.taken) {
      pk.timer -= dt;
      if (pk.timer <= 0) pk.taken = false;
      continue;
    }
    for (const car of race.cars) {
      if (Math.hypot(car.x - pk.x, car.y - pk.y) < 34) {
        pk.taken = true; pk.timer = 8;
        car.nitro = Math.min(car.nitroMax, car.nitro + 50);
        if (car.isPlayer) { G.audio.blip(1320, 0.15); setStatus('Nitro refilled!'); }
        break;
      }
    }
  }

  // Particles: drift smoke, off-track dust, nitro sparks.
  spawnParticles(race, dt);
  for (const p of race.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);

  // Ghost recording (time trial): one sample per frame of lap 1.
  if (race.mode === 'timetrial' && player.lap === 1) {
    race.ghostRecording.push({ t: race.raceTime, x: player.x, y: player.y, a: player.angle });
  }

  // Camera follows the player, clamped to the world.
  const tx = player.x, ty = player.y;
  race.cam.x += (tx - race.cam.x) * Math.min(1, 6 * dt);
  race.cam.y += (ty - race.cam.y) * Math.min(1, 6 * dt);

  // Audio: engine pitch follows speed, skid while drifting.
  G.audio.setEngine(Math.min(1, Math.abs(player.speed) / 620), true);
  G.audio.setSkid(player.drifting);

  // Finish: once the player finishes, wait for the field, then results.
  if (player.finished && !race.finished) {
    race.finished = true;
    const results = sortedByPosition(race.cars, race.track).map((car) => ({
      name: car.name, isPlayer: car.isPlayer,
      finishTime: car.finishTime || race.raceTime + 12,
      lapTimes: car.lapTimes.length ? car.lapTimes : [race.raceTime / 3],
      driftTime: car.driftTime, nitroUsed: car.nitroUsed, nitroUses: car.nitroUses || 0, contacts: car.contacts,
      cleanLap: car.contacts === 0,
      startedFirst: car.isPlayer && race.startedFirst,
    }));
    race.results = results;
    race.playerBestLap = player.lapTimes.length ? Math.min(...player.lapTimes) : race.playerBestLap;
    race.playerTotal = player.finishTime;
    if (race.mode === 'career') {
      race.summary = applyRaceResult(G.career, results, race.trackId, race);
    }
    if (race.mode === 'timetrial') {
      const beat = G.career.bestLaps[race.trackId] && race.playerBestLap < G.career.bestLaps[race.trackId];
      race.ghostNote = beat ? 'You beat your ghost!' : (race.playerBestLap ? `Best lap ${fmtTime(race.playerBestLap)}` : '');
      if (race.playerBestLap && (!G.career.bestLaps[race.trackId] || race.playerBestLap < G.career.bestLaps[race.trackId])) {
        G.career.bestLaps[race.trackId] = race.playerBestLap;
        saveCareer(G.career);
      }
    }
    G.audio.blip(1560, 0.3, 'triangle', 0.15);
    setStatus(`Race finished — P${race.playerPos}.`);
  }
}

// Build the final classification for an elimination race: the last
// car standing first, then the eliminated cars in reverse elimination
// order (most recently out = best of the eliminated). A win here
// unlocks the Survivor feat (plus Desert Fox / Rain Master when the
// track or weather matches).
function finishEliminationRace(race) {
  const active = sortedByPosition(race.cars.filter((c) => !c.eliminated), race.track);
  const elimReversed = [...(race.elimOrder || [])].reverse();
  const all = [...active, ...elimReversed];
  race.results = all.map((car) => ({
    name: car.name, isPlayer: car.isPlayer,
    finishTime: car.elimTime ?? race.raceTime,
    lapTimes: car.lapTimes.length ? car.lapTimes : [race.raceTime / 3],
    driftTime: car.driftTime, nitroUsed: car.nitroUsed, nitroUses: car.nitroUses || 0,
    contacts: car.contacts, cleanLap: car.contacts === 0,
    startedFirst: car.isPlayer && race.startedFirst,
  }));
  race.playerPos = race.results.findIndex((r) => r.isPlayer) + 1;
  const player = race.player;
  race.playerBestLap = player.lapTimes.length ? Math.min(...player.lapTimes) : race.playerBestLap;
  race.playerTotal = race.raceTime;
  race.finished = true;
  if (race.playerPos === 1) {
    checkFeats(G.career, {
      position: 1, mode: 'elimination', trackId: race.trackId, weather: race.weather,
      driftTime: player.driftTime, nitroUsed: player.nitroUsed, nitroUses: player.nitroUses || 0,
      contacts: player.contacts, cleanLap: player.contacts === 0,
      startedFirst: race.startedFirst, playerBest: race.playerBestLap,
    });
    saveCareer(G.career);
  }
}

function spawnParticles(race, dt) {
  const player = race.player;
  const add = (x, y, color, n) => {
    for (let i = 0; i < n; i++) {
      race.particles.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
        life: 0.5, maxLife: 0.5, size: 3 + Math.random() * 4, color,
      });
    }
  };
  if (player.drifting) add(player.x, player.y, 'rgba(200,200,200,0.8)', 2);
  if (player.offTrack && Math.abs(player.speed) > 120) add(player.x, player.y, 'rgba(160,120,70,0.8)', 2);
  if (player._nitroOn) add(player.x - Math.cos(player.angle) * 22, player.y - Math.sin(player.angle) * 22, 'rgba(25,211,255,0.9)', 2);
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.screen === 'race' && G.race) {
    updateRace(G.race, dt);
    drawScreen(G);
  } else {
    const edges = G.input.consumeEdges();
    if (edges.mute) G.audio.toggleMute();
    if (edges.back && G.screen !== 'menu') G.screen = 'menu';
    drawScreen(G);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
const shotQuery = parseShotQuery(window.location.search);
if (shotQuery) {
  const info = stageShot(G, shotQuery.shot, shotQuery.seed);
  window.__shot = info;
  window.__game = G;
  // One deterministic render pass for the screenshot.
  drawScreen(G);
  setStatus(`Screenshot stage: ${shotQuery.shot}.`);
} else {
  window.__game = G;
  requestAnimationFrame(frame);
}
