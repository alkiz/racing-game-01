// tracks.js — track geometry: centerline generation, resampling,
// nearest-point lookup, lap distance math, decorations and pickups.
// Every track is a closed loop of evenly spaced centerline points with
// a precomputed arc-length table, so lap progress is a single number.

import { TRACKS } from './config.js';

// Deterministic RNG so decorations and pickups are identical every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINT_COUNT = 240;

function resample(points, n) {
  // Walk the raw polyline and emit n points evenly spaced by arc length.
  const segLen = [];
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    segLen.push(d);
    total += d;
  }
  const step = total / n;
  const out = [];
  let seg = 0;
  let segPos = 0;
  for (let i = 0; i < n; i++) {
    const target = i * step;
    while (segPos + segLen[seg] < target) {
      segPos += segLen[seg];
      seg = (seg + 1) % points.length;
    }
    const a = points[seg];
    const b = points[(seg + 1) % points.length];
    const f = segLen[seg] === 0 ? 0 : (target - segPos) / segLen[seg];
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return { points: out, length: total };
}

function rawPoints(kind) {
  const pts = [];
  if (kind === 'oval') {
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      pts.push({ x: Math.cos(t) * 980, y: Math.sin(t) * 560 });
    }
  } else if (kind === 'serpent') {
    // Wavy closed loop: a 3-lobed radius modulation makes a snake of
    // hairpins without ever self-intersecting.
    for (let i = 0; i < 96; i++) {
      const t = (i / 96) * Math.PI * 2;
      const r = 760 * (1 + 0.20 * Math.sin(3 * t) + 0.07 * Math.sin(5 * t + 1.3));
      pts.push({ x: Math.cos(t) * r * 1.25, y: Math.sin(t) * r * 0.85 });
    }
  } else if (kind === 'desert') {
    // Dune Rush: wide sweeping loop — a 2-lobed radius swell makes
    // broad, fast corners, with a 4-lobed ripple for dune bumps.
    for (let i = 0; i < 96; i++) {
      const t = (i / 96) * Math.PI * 2;
      const r = 780 * (1 + 0.16 * Math.sin(2 * t + 0.6) + 0.05 * Math.sin(4 * t));
      pts.push({ x: Math.cos(t) * r * 1.3, y: Math.sin(t) * r * 0.9 });
    }
  } else {
    // city: rounded rectangle with 90-degree corners, one kinked edge.
    const W = 1900, H = 1100, R = 200;
    const corners = [
      { cx: -W / 2 + R, cy: -H / 2 + R, a0: Math.PI, a1: Math.PI * 1.5 },
      { cx: W / 2 - R, cy: -H / 2 + R, a0: Math.PI * 1.5, a1: Math.PI * 2 },
      { cx: W / 2 - R, cy: H / 2 - R, a0: 0, a1: Math.PI / 2 },
      { cx: -W / 2 + R, cy: H / 2 - R, a0: Math.PI / 2, a1: Math.PI },
    ];
    for (const c of corners) {
      for (let i = 0; i < 24; i++) {
        const a = c.a0 + ((c.a1 - c.a0) * i) / 24;
        pts.push({ x: c.cx + Math.cos(a) * R, y: c.cy + Math.sin(a) * R });
      }
    }
    // Kink: pull the middle of the bottom straight inward (a chicane).
    for (const p of pts) {
      if (p.y > 420 && p.x > -260 && p.x < 260) {
        p.y -= 150 * (1 - Math.abs(p.x) / 260);
      }
    }
  }
  return pts;
}

// Build the full runtime track object for a track definition.
export function buildTrack(def, seed = 7) {
  const { points, length } = resample(rawPoints(def.kind), POINT_COUNT);
  const cum = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const rng = mulberry32(seed + def.difficulty * 101);
  // Decorations: deterministic scatter outside the road band.
  const deco = [];
  for (let i = 0; i < 90; i++) {
    const x = (rng() - 0.5) * 2600;
    const y = (rng() - 0.5) * 1700;
    const near = nearestIndex(points, x, y);
    const p = points[near];
    if (Math.hypot(p.x - x, p.y - y) < def.width / 2 + 60) continue;
    deco.push({ x, y, s: 0.6 + rng() * 0.9, r: rng() * Math.PI * 2 });
  }
  // Three nitro pickups at fixed fractions of the lap.
  const pickups = [0.22, 0.55, 0.84].map((f) => {
    const idx = Math.floor(f * points.length) % points.length;
    return { idx, x: points[idx].x, y: points[idx].y, taken: false, timer: 0 };
  });
  return { def, points, length, cum, deco, pickups, halfWidth: def.width / 2, gripMod: def.gripMod || 1, weather: 'dry' };
}

// Nearest centerline index, searched in a window around a hint index.
export function nearestIndex(points, x, y, hint = 0) {
  let best = hint;
  let bestD = Infinity;
  const n = points.length;
  for (let k = -28; k <= 28; k++) {
    const i = (hint + k + n * 2) % n;
    const p = points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Arc-length distance of a centerline index.
export function distAt(track, idx) {
  return track.cum[((idx % track.points.length) + track.points.length) % track.points.length];
}

// Tangent angle of the centerline at an index.
export function tangentAt(track, idx) {
  const n = track.points.length;
  const a = track.points[(idx - 1 + n) % n];
  const b = track.points[(idx + 1) % n];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

// Curvature ahead: mean absolute turn over the next `ahead` points.
// Used by the AI to decide braking points.
export function curvatureAhead(track, idx, ahead = 18) {
  const n = track.points.length;
  let total = 0;
  for (let i = 0; i < ahead; i++) {
    const a = tangentAt(track, (idx + i) % n);
    const b = tangentAt(track, (idx + i + 1) % n);
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    total += Math.abs(d);
  }
  return total / ahead;
}

export function trackDefById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}
