// ui.js — every screen the player sees, drawn on the canvas and
// clicked with the mouse: main menu, car select, track select, garage
// (12 upgrades), career standings, the race HUD, results and podium.
// Buttons are registered per frame and matched against clicks.

import { TRACKS, CARS, UPGRADES, FEATS, LAPS_PER_RACE } from './config.js';
import { trackById, carById } from './config.js';
import { careerTrackId, careerRaceLabel, canBuy, buyUpgrade, upgradeById } from './career.js';
import { drawMinimap } from './render.js';

const W = 1280, H = 800;

export function fmtTime(sec) {
  if (!sec || !isFinite(sec)) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
function fmtKmh(pxPerSec) {
  return Math.round(Math.abs(pxPerSec) * 0.42);
}

// Register a button rect for this frame; returns true when clicked.
function button(G, id, x, y, w, h, label, opts = {}) {
  const ctx = G.ctx;
  const hover = G.input.mouse.x >= x && G.input.mouse.x <= x + w &&
    G.input.mouse.y >= y && G.input.mouse.y <= y + h;
  ctx.save();
  ctx.fillStyle = opts.disabled ? '#3a3f4a' : hover ? '#ffb62e' : (opts.accent ? '#e8442e' : '#2b3242');
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.accent ? '#ffd23f' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = opts.accent ? 2 : 1;
  ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#8a8f9a' : hover ? '#1a1a1a' : '#f5f2ea';
  ctx.font = `bold ${opts.small ? 15 : 18}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  for (const c of G._clicks) {
    if (c.x >= x && c.x <= x + w && c.y >= y && c.y <= y + h && !opts.disabled) return true;
  }
  return false;
}

function titleBar(G, title, sub) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824';
  ctx.fillRect(0, 0, W, 96);
  ctx.fillStyle = '#e8442e';
  ctx.fillRect(0, 92, W, 4);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(title, 48, 48);
  if (sub) {
    ctx.fillStyle = '#c8ccd8';
    ctx.font = '18px sans-serif';
    ctx.fillText(sub, 48, 76);
  }
  ctx.fillStyle = '#f5f2ea';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Credits: ${G.career.credits}`, W - 48, 40);
  ctx.fillStyle = '#c8ccd8';
  ctx.font = '15px sans-serif';
  ctx.fillText(`Feats ${G.career.featsUnlocked.length}/${FEATS.length}  ·  Wins ${G.career.racesWon}`, W - 48, 66);
  ctx.textAlign = 'left';
}

function backButton(G) {
  if (button(G, 'back', 48, H - 64, 150, 44, '← Back')) G.screen = 'menu';
}

export function drawScreen(G) {
  const ctx = G.ctx;
  G._clicks = G.input.takeClicks();
  ctx.clearRect(0, 0, W, H);
  if (G.screen === 'menu') drawMenu(G);
  else if (G.screen === 'cars') drawCarSelect(G);
  else if (G.screen === 'tracks') drawTrackSelect(G);
  else if (G.screen === 'garage') drawGarage(G);
  else if (G.screen === 'career') drawCareer(G);
  else if (G.screen === 'howto') drawHowTo(G);
  else if (G.screen === 'race') drawRace(G);
  else if (G.screen === 'results') drawResults(G);
  G._clicks = [];
}

function drawMenu(G) {
  const ctx = G.ctx;
  // Sunset backdrop: gradient sky + road stripes.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1b2340'); grad.addColorStop(0.55, '#c95a3c'); grad.addColorStop(1, '#2a1a2e');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(960, 210, 90, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3d3a44';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(440, 470); ctx.lineTo(840, 470); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f5f2ea'; ctx.lineWidth = 6; ctx.setLineDash([40, 30]);
  ctx.beginPath(); ctx.moveTo(640, 470); ctx.lineTo(640, H); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 84px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('DUSTLINE', 640, 150);
  ctx.fillStyle = '#f5f2ea';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('GRAND PRIX', 640, 215);
  ctx.font = '20px sans-serif'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText('4 tracks · 8 cars · 12 upgrades · career 10 races · time trial ghost · elimination · rain', 640, 258);
  ctx.textAlign = 'left';
  const bx = 490, bw = 300, bh = 54, gap = 14;
  let y = 320;
  if (button(G, 'career', bx, y, bw, bh, `Career — ${careerRaceLabel(G.career)}`, { accent: true })) { G.mode = 'career'; G.screen = 'cars'; }
  y += bh + gap;
  if (button(G, 'quick', bx, y, bw, bh, 'Quick Race')) { G.mode = 'quick'; G.screen = 'tracks'; }
  y += bh + gap;
  if (button(G, 'tt', bx, y, bw, bh, 'Time Trial (Ghost)')) { G.mode = 'timetrial'; G.screen = 'tracks'; }
  y += bh + gap;
  if (button(G, 'elim', bx, y, bw, bh, 'Elimination — last each lap out')) { G.mode = 'elimination'; G.screen = 'tracks'; }
  y += bh + gap;
  if (button(G, 'garage', bx, y, bw, bh, 'Garage & Upgrades')) G.screen = 'garage';
  y += bh + gap;
  if (button(G, 'howto', bx, y, bw, bh, 'How to Play')) G.screen = 'howto';
  ctx.fillStyle = 'rgba(245,242,234,0.75)';
  ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Keyboard: arrows / WASD to drive · Space = nitro · P = pause · M = mute', 640, H - 32);
  ctx.textAlign = 'left';
}

function drawCarSelect(G) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  titleBar(G, 'Choose your car', 'Eight cars, eight personalities — top speed, acceleration and grip trade off');
  const cw = 360, ch = 170, gap = 24;
  CARS.forEach((car, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 48 + col * (cw + gap);
    const y = 130 + row * (ch + gap);
    const sel = G.selectedCar === car.id;
    ctx.save();
    ctx.fillStyle = sel ? '#3a2b12' : '#232838';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 3 : 1; ctx.stroke();
    // Car silhouette swatch.
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.roundRect(x + 24, y + 26, 110, 40, 8); ctx.fill();
    ctx.fillStyle = 'rgba(16,24,40,0.85)';
    ctx.beginPath(); ctx.roundRect(x + 58, y + 34, 34, 24, 4); ctx.fill();
    ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(car.name, x + 150, y + 40);
    ctx.fillStyle = '#c8ccd8'; ctx.font = '15px sans-serif';
    ctx.fillText(car.desc, x + 150, y + 64);
    statBar(ctx, 'Top speed', car.topSpeed / 620, x + 24, y + 92, cw - 48);
    statBar(ctx, 'Acceleration', car.accel / 410, x + 24, y + 116, cw - 48);
    statBar(ctx, 'Grip', car.grip / 0.85, x + 24, y + 140, cw - 48);
    ctx.restore();
    for (const c of G._clicks) {
      if (c.x >= x && c.x <= x + cw && c.y >= y && c.y <= y + ch) G.selectedCar = car.id;
    }
  });
  const label = G.mode === 'career' ? `Start Race ${G.career.raceIndex + 1}/10 →` : 'Continue →';
  if (button(G, 'go', W - 48 - 260, H - 64, 260, 44, label, { accent: true })) {
    if (G.mode === 'career') G.startRace(careerTrackId(G.career), 'career');
    else G.screen = 'tracks';
  }
  backButton(G);
}

function statBar(ctx, label, frac, x, y, w) {
  ctx.fillStyle = '#c8ccd8'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = '#10131c'; ctx.fillRect(x + 110, y - 4, w - 110, 10);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + 110, y - 4, (w - 110) * Math.max(0.05, Math.min(1, frac)), 10);
}

function drawTrackSelect(G) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  const modeLabel = G.mode === 'timetrial' ? 'Time Trial — beat your best lap, race your ghost'
    : G.mode === 'elimination' ? 'Elimination — last place each lap is out, last car standing wins'
    : 'Quick Race — 3 laps, 9 cars';
  titleBar(G, 'Choose your track', modeLabel);
  const cw = 280, ch = 300, gap = 16;
  TRACKS.forEach((t, i) => {
    const x = 48 + i * (cw + gap);
    const y = 130;
    const sel = G.selectedTrack === t.id;
    ctx.save();
    ctx.fillStyle = sel ? '#3a2b12' : '#232838';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 3 : 1; ctx.stroke();
    // Track shape preview: draw the centerline small.
    ctx.save();
    ctx.translate(x + cw / 2, y + 130);
    ctx.scale(0.09, 0.09);
    ctx.strokeStyle = t.road; ctx.lineWidth = t.width * 0.9; ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = G.trackShapes[t.id];
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#f5f2ea'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(t.name, x + 24, y + 250);
    ctx.fillStyle = '#c8ccd8'; ctx.font = '15px sans-serif';
    wrapText(ctx, t.tagline, x + 24, y + 276, cw - 48, 19);
    const best = G.career.bestLaps[t.id];
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText(best ? `Best lap: ${fmtTime(best)}` : 'Best lap: —', x + 24, y + 316);
    ctx.fillText(`Difficulty ${'★'.repeat(t.difficulty)}${'☆'.repeat(3 - t.difficulty)}`, x + 24, y + 338);
    ctx.restore();
    for (const c of G._clicks) {
      if (c.x >= x && c.x <= x + cw && c.y >= y && c.y <= y + ch) G.selectedTrack = t.id;
    }
  });
  // Weather: Harbor Lights can run in the rain (grip -15%, rain
  // visuals + puddles). Other tracks are always dry.
  const rainOffered = G.selectedTrack === 'harbor-lights';
  const weatherLabel = G.weather === 'rain' ? 'Weather: RAIN — grip -15%' : 'Weather: Dry';
  if (button(G, 'weather', 48, 500, 340, 44, weatherLabel, { disabled: !rainOffered })) {
    G.weather = G.weather === 'rain' ? 'dry' : 'rain';
  }
  ctx.fillStyle = '#c8ccd8'; ctx.font = '15px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(rainOffered ? 'Rain available at Harbor Lights — toggle to race in the wet.' : 'Rain is only available at Harbor Lights.', 404, 528);
  if (button(G, 'go', W - 48 - 260, H - 64, 260, 44, 'Start Race →', { accent: true })) {
    G.startRace(G.selectedTrack, G.mode);
  }
  backButton(G);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; }
    else line = test;
  }
  ctx.fillText(line, x, yy);
}

function drawGarage(G) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  titleBar(G, 'Garage — upgrades', 'Race to earn credits, then spend them. Each system has 3 levels, in order.');
  const systems = ['Engine', 'Tires', 'Nitro', 'Aero'];
  systems.forEach((sys, si) => {
    const x = 48 + si * 302;
    ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(sys, x, 140);
    UPGRADES.filter((u) => u.system === sys).forEach((u, li) => {
      const y = 156 + li * 158;
      const owned = G.career.upgradesOwned.includes(u.id);
      const afford = canBuy(G.career, u);
      ctx.save();
      ctx.fillStyle = owned ? '#1f3a24' : '#232838';
      ctx.beginPath(); ctx.roundRect(x, y, 278, 142, 10); ctx.fill();
      ctx.strokeStyle = owned ? '#3fae5a' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = owned ? 2 : 1; ctx.stroke();
      ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText(u.name, x + 14, y + 26);
      ctx.fillStyle = '#c8ccd8'; ctx.font = '14px sans-serif';
      wrapText(ctx, u.desc, x + 14, y + 52, 250, 18);
      ctx.fillStyle = owned ? '#7be495' : '#ffd23f'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText(owned ? 'INSTALLED ✓' : `${u.cost} credits`, x + 14, y + 118);
      ctx.restore();
      if (!owned && button(G, 'buy-' + u.id, x + 168, y + 96, 96, 34, 'Buy', { disabled: !afford, small: true })) {
        buyUpgrade(G.career, u);
      }
    });
  });
  // Feats grid: 3 columns x 4 rows, short lines that fit the screen.
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`Feats — ${G.career.featsUnlocked.length}/${FEATS.length} unlocked`, 48, 638);
  FEATS.forEach((f, i) => {
    const x = 48 + (i % 3) * 410;
    const y = 660 + Math.floor(i / 3) * 22;
    const got = G.career.featsUnlocked.includes(f.id);
    ctx.fillStyle = got ? '#ffd23f' : '#5a6070';
    ctx.font = '14px sans-serif';
    ctx.fillText(`${got ? '★' : '☆'} ${f.name} — ${f.desc}`, x, y);
  });
  backButton(G);
}

function drawCareer(G) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  titleBar(G, 'Career standings', `Championship after ${G.career.totalRaces} of 10 races — next: ${careerRaceLabel(G.career)}`);
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'left';
  let y = 140;
  ctx.fillText('POS', 48, y); ctx.fillText('DRIVER', 120, y); ctx.fillText('WINS', 560, y); ctx.fillText('POINTS', 680, y);
  ctx.fillStyle = '#e8442e'; ctx.fillRect(48, y + 10, 800, 2);
  y += 34;
  G.career.standings.forEach((row, i) => {
    ctx.fillStyle = row.isPlayer ? '#ffd23f' : '#f5f2ea';
    ctx.font = `${row.isPlayer ? 'bold ' : ''}18px sans-serif`;
    ctx.fillText(String(i + 1), 48, y);
    ctx.fillText(row.isPlayer ? 'You' : row.name, 120, y);
    ctx.fillText(String(row.wins), 560, y);
    ctx.fillText(String(row.points), 680, y);
    y += 32;
  });
  ctx.fillStyle = '#c8ccd8'; ctx.font = '15px sans-serif';
  ctx.fillText('Points: 25-18-15-12-10-8-6-4-2  ·  Win pays 300 credits, fastest lap +25', 48, y + 18);
  if (button(G, 'next-race', 48, H - 64, 300, 44, G.career.raceIndex >= 10 ? 'Season complete — restart' : `Next race: ${careerRaceLabel(G.career)}`, { accent: true })) {
    if (G.career.raceIndex >= 10) { G.career.raceIndex = 0; }
    G.mode = 'career'; G.screen = 'cars';
  }
  backButton(G);
}

function drawHowTo(G) {
  const ctx = G.ctx;
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  titleBar(G, 'How to play', 'Everything you need before the lights go out');
  const lines = [
    'Drive — Arrow keys or WASD. Up accelerates, Down brakes, Left/Right steer.',
    'Nitro — Space for a boost. Blue rings on the track refill your tank.',
    'Drift — steer hard at speed to slide; drifting scrubs speed but looks great.',
    'Off track — the dirt and gravel slow you down. Stay on the asphalt.',
    'Laps — 3 laps per race. Cross the checkered line after the halfway mark to count a lap.',
    'Career — 10 races over 4 tracks. Points 25-18-15… win the championship,',
    '  spend credits on 12 upgrades (Engine, Tires, Nitro, Aero) and unlock 12 feats.',
    '  Race 8 runs Harbor Lights in the rain. Win at Dune Rush, in the rain,',
    '  or an Elimination race for the Desert Fox, Rain Master and Survivor feats.',
    'Elimination — last place each lap is eliminated. Last car standing wins.',
    'Rain — Harbor Lights in the rain: grip -15%, puddles, spray. Toggle it',
    '  on the track select screen. Music — a quiet loop plays while you race;',
    '  M mutes music and sound together.',
    'Time Trial — race your own ghost. Beat your best lap to set a new one.',
    'Pause — P. Mute — M. Esc — back to the menu.',
  ];
  ctx.fillStyle = '#f5f2ea'; ctx.font = '19px sans-serif'; ctx.textAlign = 'left';
  lines.forEach((l, i) => ctx.fillText(l, 48, 150 + i * 34));
  backButton(G);
}

// ---------------------------------------------------------------- race
function drawRace(G) {
  const race = G.race;
  if (!race) { G.screen = 'menu'; return; }
  const ctx = G.ctx;
  const { drawWorld } = race._render;
  drawWorld(ctx, { w: W, h: H, cam: race.cam }, race, race.raceTime);
  drawHUD(G, race);
  if (race.countdown > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 120px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(race.countdownText, W / 2, H / 2 + 40);
    ctx.font = '24px sans-serif'; ctx.fillStyle = '#f5f2ea';
    ctx.fillText('Get ready…', W / 2, H / 2 + 100);
    ctx.textAlign = 'left';
  }
  if (race.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 48px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, 330);
    ctx.font = '20px sans-serif';
    ctx.fillText('P to resume · M to mute · Esc to quit to menu', W / 2, 380);
    ctx.textAlign = 'left';
    if (button(G, 'resume', W / 2 - 110, 420, 220, 50, 'Resume')) race.paused = false;
  }
  if (race.finished) {
    // Small "race complete" banner; results screen follows on click.
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 56px sans-serif'; ctx.textAlign = 'center';
    const banner = race.playerEliminated ? `ELIMINATED — P${race.playerPos}`
      : race.playerPos === 1 ? 'YOU WIN!' : `P${race.playerPos} — FINISH`;
    ctx.fillText(banner, W / 2, 330);
    ctx.fillStyle = '#f5f2ea'; ctx.font = '22px sans-serif';
    ctx.fillText(`Best lap ${fmtTime(race.playerBestLap)}  ·  Total ${fmtTime(race.playerTotal)}`, W / 2, 380);
    ctx.textAlign = 'left';
    if (button(G, 'to-results', W / 2 - 130, 420, 260, 54, 'See results →', { accent: true })) {
      G.screen = 'results';
    }
  }
}

function drawHUD(G, race) {
  const ctx = G.ctx;
  const player = race.player;
  const pos = race.playerPos;
  const lapsTotal = race.lapsTotal || LAPS_PER_RACE;
  // Top-left: lap + position + time.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.roundRect(16, 16, 300, 118, 10); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, lapsTotal)}/${lapsTotal}`, 32, 56);
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`P${pos}/${race.cars.length}`, 200, 56);
  ctx.font = '18px sans-serif'; ctx.fillStyle = '#c8ccd8';
  ctx.fillText(`Race ${fmtTime(race.raceTime)}`, 32, 88);
  ctx.fillText(`Best lap ${fmtTime(race.playerBestLap)}`, 32, 114);
  // Mode + weather banners under the lap box.
  let bannerY = 146;
  if (race.mode === 'elimination') {
    const active = race.cars.filter((c) => !c.eliminated).length;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.roundRect(16, bannerY, 300, 30, 8); ctx.fill();
    ctx.fillStyle = '#ff9d5c'; ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`ELIMINATION — ${active} LEFT`, 32, bannerY + 21);
    bannerY += 38;
  }
  if (race.weather === 'rain') {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.roundRect(16, bannerY, 300, 30, 8); ctx.fill();
    ctx.fillStyle = '#7fd4ff'; ctx.font = 'bold 17px sans-serif';
    ctx.fillText('RAIN — GRIP -15%', 32, bannerY + 21);
  }
  // Top-right: speedometer + nitro.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.roundRect(W - 316, 16, 300, 118, 10); ctx.fill();
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(String(fmtKmh(player.speed)), W - 96, 72);
  ctx.font = '18px sans-serif'; ctx.fillStyle = '#c8ccd8';
  ctx.fillText('km/h', W - 48, 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c8ccd8'; ctx.font = '15px sans-serif';
  ctx.fillText('NITRO [Space]', W - 300, 100);
  ctx.fillStyle = '#10131c'; ctx.fillRect(W - 300, 108, 268, 14);
  ctx.fillStyle = '#19d3ff'; ctx.fillRect(W - 300, 108, 268 * (player.nitro / player.nitroMax), 14);
  // Bottom-left: minimap + track name.
  drawMinimap(ctx, race.track, race.cars, 24, H - 168, 190, 130);
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 16px sans-serif';
  ctx.fillText(race.track.def.name, 24, H - 178);
  // Bottom-right: standings strip (top 5).
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.roundRect(W - 236, H - 168, 220, 152, 10); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px sans-serif';
  ctx.fillText('STANDINGS', W - 220, H - 144);
  ctx.font = '15px sans-serif';
  race.order.slice(0, 5).forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#f5f2ea';
    ctx.fillText(`P${i + 1}  ${car.isPlayer ? 'You' : car.name}`, W - 220, H - 118 + i * 24);
  });
  // Drift / off-track callouts.
  if (player.drifting) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('DRIFT!', W / 2, 150);
    ctx.textAlign = 'left';
  } else if (player.offTrack) {
    ctx.fillStyle = '#ff7a5c'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SLOW!', W / 2, 150);
    ctx.textAlign = 'left';
  }
  // Elimination danger: last among the cars still racing.
  if (race.mode === 'elimination' && !race.finished) {
    const active = race.cars.filter((c) => !c.eliminated).length;
    if (race.playerPos === active && active > 1) {
      ctx.fillStyle = '#ff5c5c'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚠ LAST PLACE — ELIMINATED AT THE NEXT LAP!', W / 2, 190);
      ctx.textAlign = 'left';
    }
  }
  // Mute indicator, just above the standings box.
  ctx.fillStyle = '#c8ccd8'; ctx.font = '14px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(G.audio.muted ? 'Muted (M)' : 'Sound on (M)', W - 16, H - 178);
  ctx.textAlign = 'left';
}

function drawResults(G) {
  const ctx = G.ctx;
  const race = G.race;
  if (!race || !race.results) { G.screen = 'menu'; return; }
  ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
  const title = race.mode === 'career'
    ? `Career Race ${Math.max(1, G.career.raceIndex)}/10 — ${race.track.def.name}`
    : race.mode === 'elimination' ? `Elimination — ${race.track.def.name}`
    : `${race.track.def.name} — ${race.mode === 'timetrial' ? 'Time Trial' : 'Quick Race'}`;
  titleBar(G, 'Race results', title);
  // Podium: top 3 big.
  const top3 = race.results.slice(0, 3);
  const podiumX = [640, 380, 900];
  const podiumH = [180, 140, 115];
  top3.forEach((r, i) => {
    const x = podiumX[i] - 110;
    const y = 440 - podiumH[i];
    ctx.fillStyle = i === 0 ? '#ffd23f' : i === 1 ? '#cfd3dc' : '#c07a3a';
    ctx.beginPath(); ctx.roundRect(x, y, 220, podiumH[i], 8); ctx.fill();
    ctx.fillStyle = '#141824'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`P${i + 1}`, podiumX[i], y + 40);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(r.isPlayer ? 'YOU' : r.name, podiumX[i], y + 72);
    ctx.font = '16px sans-serif';
    ctx.fillText(fmtTime(r.finishTime), podiumX[i], y + 100);
    ctx.textAlign = 'left';
  });
  // Full classification.
  ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 18px sans-serif';
  let y = 472;
  ctx.fillText('POS', 48, y); ctx.fillText('DRIVER', 120, y); ctx.fillText('BEST LAP', 560, y); ctx.fillText('TOTAL', 760, y);
  ctx.fillStyle = '#e8442e'; ctx.fillRect(48, y + 10, 800, 2);
  y += 30;
  race.results.forEach((r, i) => {
    ctx.fillStyle = r.isPlayer ? '#ffd23f' : '#f5f2ea';
    ctx.font = `${r.isPlayer ? 'bold ' : ''}17px sans-serif`;
    ctx.fillText(`P${i + 1}`, 48, y);
    ctx.fillText(r.isPlayer ? 'You' : r.name, 120, y);
    ctx.fillText(fmtTime(Math.min(...r.lapTimes.filter((t) => t > 0))), 560, y);
    ctx.fillText(fmtTime(r.finishTime), 760, y);
    y += 24;
  });
  if (race.summary) {
    ctx.fillStyle = '#7be495'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`+${race.summary.pointsEarned} pts  ·  +${race.summary.creditsEarned} credits${race.summary.fastestLap ? '  ·  Fastest lap!' : ''}`, 880, 500);
    ctx.fillStyle = '#c8ccd8'; ctx.font = '16px sans-serif';
    ctx.fillText(`Career: ${G.career.raceIndex}/10 races · ${G.career.credits} credits`, 880, 528);
  }
  if (race.mode === 'timetrial' && race.ghostNote) {
    ctx.fillStyle = '#19d3ff'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText(race.ghostNote, 880, 556);
  }
  const nextLabel = race.mode === 'career' ? (G.career.raceIndex >= 10 ? 'See final standings' : 'Next career race →') : 'Race again';
  if (button(G, 'next', 880, 640, 300, 50, nextLabel, { accent: true })) {
    if (race.mode === 'career') {
      if (G.career.raceIndex >= 10) G.screen = 'career';
      else { G.mode = 'career'; G.screen = 'cars'; }
    } else G.screen = 'tracks';
  }
  if (button(G, 'menu2', 880, 706, 300, 50, 'Main menu')) G.screen = 'menu';
}
