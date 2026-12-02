// career.js — career mode: the 10-race championship, standings,
// credits, the 12-upgrade garage and the feat list. State is kept in
// memory and mirrored to localStorage when the browser allows it.

import {
  CAREER_CALENDAR, POINTS_TABLE, CREDITS_TABLE, FASTEST_LAP_BONUS,
  UPGRADES, FEATS, TRACKS, RIVALS,
} from './config.js';

const SAVE_KEY = 'dustline-grand-prix-save-v1';

export function freshCareer() {
  return {
    raceIndex: 0,
    standings: [{ name: 'You', points: 0, wins: 0, isPlayer: true },
      ...RIVALS.map((r) => ({ name: r.name, points: 0, wins: 0, isPlayer: false }))],
    credits: 150,
    upgradesOwned: [],
    featsUnlocked: [],
    bestLaps: {}, // trackId -> seconds
    winsInRow: 0,
    racesWon: 0,
    totalRaces: 0,
  };
}

export function loadCareer() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return freshCareer();
    const parsed = JSON.parse(raw);
    const c = freshCareer();
    return { ...c, ...parsed, standings: parsed.standings || c.standings };
  } catch (e) {
    return freshCareer();
  }
}

export function saveCareer(career) {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(career)); } catch (e) { /* storage optional */ }
}

export function careerTrackId(career) {
  return CAREER_CALENDAR[career.raceIndex % CAREER_CALENDAR.length];
}

export function careerRaceLabel(career) {
  const t = TRACKS.find((x) => x.id === careerTrackId(career));
  return `Race ${career.raceIndex + 1}/10 — ${t ? t.name : ''}`;
}

// Apply one finished race to the career. results: ordered array of
// {name, isPlayer, lapTimes, finishTime}. Returns a summary.
// race (optional) carries the mode and weather for feat checks.
export function applyRaceResult(career, results, trackId, race) {
  const summary = { creditsEarned: 0, pointsEarned: 0, position: 9, fastestLap: false };
  const playerResult = results.find((r) => r.isPlayer);
  const playerPos = results.indexOf(playerResult) + 1;
  summary.position = playerPos;
  const bestLap = Math.min(...results.map((r) => Math.min(...r.lapTimes.filter((t) => t > 0))));
  const playerBest = Math.min(...playerResult.lapTimes.filter((t) => t > 0));
  summary.fastestLap = playerBest === bestLap;
  let credits = CREDITS_TABLE[playerPos - 1] || 0;
  if (summary.fastestLap) credits += FASTEST_LAP_BONUS;
  summary.creditsEarned = credits;
  career.credits += credits;
  summary.pointsEarned = POINTS_TABLE[playerPos - 1] || 0;
  results.forEach((r, i) => {
    const row = career.standings.find((s) => s.name === r.name);
    if (row) {
      row.points += POINTS_TABLE[i] || 0;
      if (i === 0) row.wins += 1;
    }
  });
  career.standings.sort((a, b) => b.points - a.points || b.wins - a.wins);
  if (playerPos === 1) { career.winsInRow += 1; career.racesWon += 1; } else career.winsInRow = 0;
  career.totalRaces += 1;
  if (playerBest > 0 && (!career.bestLaps[trackId] || playerBest < career.bestLaps[trackId])) {
    career.bestLaps[trackId] = playerBest;
  }
  career.raceIndex = Math.min(10, career.raceIndex + 1);
  checkFeats(career, {
    position: playerPos, playerBest, driftTime: playerResult.driftTime || 0,
    nitroUsed: playerResult.nitroUsed || 0, nitroUses: playerResult.nitroUses || 0,
    contacts: playerResult.contacts || 0, cleanLap: playerResult.cleanLap,
    startedFirst: playerResult.startedFirst, trackId,
    mode: race ? race.mode : undefined, weather: race && race.track ? race.track.weather : undefined,
  });
  saveCareer(career);
  return summary;
}

export function checkFeats(career, info) {
  const unlock = (id) => {
    if (!career.featsUnlocked.includes(id)) career.featsUnlocked.push(id);
  };
  if (info.position === 1) unlock('first-win');
  if (info.position === 1 && info.startedFirst) unlock('pole-to-flag');
  if (info.driftTime >= 5) unlock('drift-king');
  if (info.nitroUsed >= 100) unlock('nitro-surge');
  if (info.cleanLap) unlock('clean-lap');
  if (career.winsInRow >= 3) unlock('hat-trick');
  if (career.raceIndex >= 10 && career.standings[0] && career.standings[0].isPlayer) unlock('champion');
  if (info.beatGhost) unlock('ghost-hunter');
  if (info.position === 1 && info.trackId === 'dune-rush') unlock('desert-fox');
  if (info.position === 1 && info.mode === 'elimination') unlock('survivor');
  if (info.position === 1 && info.weather === 'rain') unlock('rain-master');
  if ((info.nitroUses || 0) >= 10) unlock('nitro-hog');
}

export function upgradeById(id) {
  return UPGRADES.find((u) => u.id === id);
}

export function canBuy(career, upgrade) {
  if (career.upgradesOwned.includes(upgrade.id)) return false;
  if (upgrade.level > 1) {
    const prev = UPGRADES.find((u) => u.system === upgrade.system && u.level === upgrade.level - 1);
    if (prev && !career.upgradesOwned.includes(prev.id)) return false;
  }
  return career.credits >= upgrade.cost;
}

export function buyUpgrade(career, upgrade) {
  if (!canBuy(career, upgrade)) return false;
  career.credits -= upgrade.cost;
  career.upgradesOwned.push(upgrade.id);
  saveCareer(career);
  return true;
}

// Effective stats for the player's car after owned upgrades.
export function effectiveStats(carDef, career) {
  const s = { topSpeed: carDef.topSpeed, accel: carDef.accel, grip: carDef.grip, nitroMax: 100, nitroPower: 1 };
  for (const id of career.upgradesOwned) {
    const u = upgradeById(id);
    if (!u) continue;
    if (u.topSpeed) s.topSpeed *= u.topSpeed;
    if (u.accel) s.accel *= u.accel;
    if (u.grip) s.grip = Math.min(0.95, s.grip + u.grip);
    if (u.nitroMax) s.nitroMax += u.nitroMax;
    if (u.nitroPower) s.nitroPower *= u.nitroPower;
  }
  return s;
}

export function featById(id) {
  return FEATS.find((f) => f.id === id);
}
export { FEATS, UPGRADES };
