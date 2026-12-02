// render.js — everything drawn: ground, track, decorations, cars with
// distinct silhouettes, speed effects, nitro pickups and the minimap.
// The camera follows the player car; the world is north-up.

export function drawWorld(ctx, view, race, time) {
  const { track, cars, particles } = race;
  const pickups = track.pickups;
  const def = track.def;
  const cam = view.cam;
  ctx.save();
  ctx.translate(view.w / 2 - cam.x, view.h / 2 - cam.y);

  drawGround(ctx, track, cam, view);
  drawDecorations(ctx, track, cam, view);
  drawTrack(ctx, track, time);
  drawPickups(ctx, pickups, time);
  if (track.weather === 'rain') drawPuddles(ctx, track, cam, view, time);
  drawParticles(ctx, particles);
  // Draw cars back-to-front by y so overlap reads naturally.
  // Eliminated cars are ghosted: they pulled off and no longer race.
  const ordered = [...cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) {
    if (car.eliminated) {
      ctx.save(); ctx.globalAlpha = 0.3; drawCar(ctx, car, time); ctx.restore();
    } else drawCar(ctx, car, time);
  }
  ctx.restore();
  if (track.weather === 'rain') drawRain(ctx, view, time);
}

// Rain streaks in screen space: diagonal drops, deterministic in time.
function drawRain(ctx, view, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(200,220,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173 + time * 520) % (view.w + 120)) - 60;
    const sy = ((i * 271 + time * 940) % (view.h + 120)) - 60;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 7, sy + 20);
  }
  ctx.stroke();
  ctx.restore();
}

// Puddles on the road: reflective ellipses at fixed points along the
// centerline, only where the camera can see them.
function drawPuddles(ctx, track, cam, view, time) {
  const pts = track.points;
  ctx.save();
  for (let i = 0; i < pts.length; i += 14) {
    const p = pts[i];
    if (!inView(cam, view, p.x, p.y, 60)) continue;
    const a = Math.atan2(pts[(i + 1) % pts.length].y - p.y, pts[(i + 1) % pts.length].x - p.x);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.fillStyle = `rgba(170,210,255,${0.20 + 0.08 * Math.sin(time * 1.5 + i)})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,238,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-6, -2, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function inView(cam, view, x, y, margin = 120) {
  return x > cam.x - view.w / 2 - margin && x < cam.x + view.w / 2 + margin &&
    y > cam.y - view.h / 2 - margin && y < cam.y + view.h / 2 + margin;
}

function drawGround(ctx, track, cam, view) {
  const def = track.def;
  const x0 = cam.x - view.w / 2 - 60;
  const y0 = cam.y - view.h / 2 - 60;
  ctx.fillStyle = def.ground;
  ctx.fillRect(x0, y0, view.w + 120, view.h + 120);
  // Subtle checker of ground tones so empty ground is not flat.
  const cell = 160;
  ctx.fillStyle = def.groundAlt;
  const sx = Math.floor(x0 / cell) * cell;
  const sy = Math.floor(y0 / cell) * cell;
  for (let x = sx; x < x0 + view.w + 120; x += cell) {
    for (let y = sy; y < y0 + view.h + 120; y += cell) {
      if (((x / cell + y / cell) % 2 + 2) % 2 === 0) ctx.fillRect(x, y, cell, cell);
    }
  }
  if (def.kind === 'city') {
    // Street grid blocks behind the circuit.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 26;
    for (let gx = -1300; gx <= 1300; gx += 220) {
      ctx.beginPath(); ctx.moveTo(gx, -900); ctx.lineTo(gx, 900); ctx.stroke();
    }
    for (let gy = -900; gy <= 900; gy += 220) {
      ctx.beginPath(); ctx.moveTo(-1300, gy); ctx.lineTo(1300, gy); ctx.stroke();
    }
  }
}

function drawDecorations(ctx, track, cam, view) {
  const def = track.def;
  for (const d of track.deco) {
    if (!inView(cam, view, d.x, d.y, 80)) continue;
    if (def.deco === 'cactus') {
      ctx.fillStyle = '#3f7d3a';
      ctx.fillRect(d.x - 4 * d.s, d.y - 26 * d.s, 8 * d.s, 26 * d.s);
      ctx.fillRect(d.x - 14 * d.s, d.y - 16 * d.s, 6 * d.s, 12 * d.s);
      ctx.fillRect(d.x + 8 * d.s, d.y - 20 * d.s, 6 * d.s, 14 * d.s);
    } else if (def.deco === 'rock') {
      ctx.fillStyle = '#6e4630';
      ctx.beginPath();
      ctx.moveTo(d.x - 18 * d.s, d.y + 10 * d.s);
      ctx.lineTo(d.x - 4 * d.s, d.y - 16 * d.s);
      ctx.lineTo(d.x + 16 * d.s, d.y + 8 * d.s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(d.x - 4 * d.s, d.y - 16 * d.s);
      ctx.lineTo(d.x + 16 * d.s, d.y + 8 * d.s);
      ctx.lineTo(d.x + 2 * d.s, d.y + 10 * d.s);
      ctx.closePath(); ctx.fill();
    } else if (def.deco === 'dune') {
      // Sand dune: a smooth mound with a wind-blown crest line.
      ctx.fillStyle = '#e8c07e';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, 26 * d.s, 12 * d.s, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,214,0.8)';
      ctx.lineWidth = 2 * d.s;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y - 2 * d.s, 18 * d.s, 7 * d.s, d.r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      // City building: lit block with windows.
      ctx.fillStyle = '#161b2b';
      ctx.fillRect(d.x - 22 * d.s, d.y - 22 * d.s, 44 * d.s, 44 * d.s);
      ctx.fillStyle = 'rgba(255,214,110,0.75)';
      for (let wy = -14; wy <= 14; wy += 10) {
        for (let wx = -14; wx <= 14; wx += 10) {
          if (((wx * 7 + wy * 13 + d.x) % 5 + 5) % 5 < 2) ctx.fillRect(d.x + wx * d.s, d.y + wy * d.s, 5 * d.s, 5 * d.s);
        }
      }
    }
  }
}

function strokeLoop(ctx, points, width, style) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx, track, time) {
  const def = track.def;
  const pts = track.points;
  // Curb band, then asphalt.
  strokeLoop(ctx, pts, def.width + 22, def.curbB);
  strokeLoop(ctx, pts, def.width + 10, def.curbA);
  strokeLoop(ctx, pts, def.width, def.road);
  // Center dashes.
  ctx.strokeStyle = 'rgba(232,228,218,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  // Start / finish: checkered band across the road at point 0.
  const p0 = pts[0];
  const p1 = pts[1];
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  const half = def.width / 2;
  const sq = 12;
  for (let i = -Math.floor(half / sq); i < Math.floor(half / sq); i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#111' : '#f5f2ea';
      const cx = p0.x + nx * i * sq + Math.cos(ang) * (j * sq - sq);
      const cy = p0.y + ny * i * sq + Math.sin(ang) * (j * sq - sq);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillRect(-sq / 2, -sq / 2, sq, sq);
      ctx.restore();
    }
  }
  // Night glow for the city track.
  if (def.kind === 'city') {
    ctx.save();
    ctx.globalAlpha = 0.10 + 0.04 * Math.sin(time * 2);
    ctx.fillStyle = '#7fd4ff';
    strokeLoop(ctx, pts, def.width + 34, '#7fd4ff');
    ctx.restore();
  }
}

function drawPickups(ctx, pickups, time) {
  for (const pk of pickups) {
    if (pk.taken) continue;
    const pulse = 1 + 0.18 * Math.sin(time * 5 + pk.x);
    ctx.save();
    ctx.translate(pk.x, pk.y);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#19d3ff';
    ctx.beginPath(); ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#062a38';
    ctx.beginPath(); ctx.arc(0, 0, 11 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#19d3ff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, 1);
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.7;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// One car, drawn top-down. Body shape + wing + windshield differ by body
// type so the eight cars are told apart by silhouette, not just color.
export function drawCar(ctx, car, time) {
  const L = car.car.body === 'f1' ? 40 : car.car.body === 'truck' ? 46 : car.car.body === 'buggy' ? 38 : car.car.body === 'hyper' ? 42 : 36;
  const W = car.car.body === 'f1' ? 20 : car.car.body === 'truck' ? 24 : car.car.body === 'buggy' ? 24 : car.car.body === 'hyper' ? 19 : 20;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 3, L / 2 + 2, W / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  if (car.car.body === 'f1') {
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 4, -W / 2); ctx.lineTo(-L / 2 + 4, -W / 2 + 2);
    ctx.lineTo(-L / 2, 0); ctx.lineTo(-L / 2 + 4, W / 2 - 2); ctx.lineTo(L / 4, W / 2); ctx.closePath();
  } else if (car.car.body === 'hyper') {
    // Long low wedge: sharp nose, wide rear haunches.
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 3, -W / 2 + 1); ctx.lineTo(-L / 4, -W / 2);
    ctx.lineTo(-L / 2, -W / 2 + 4); ctx.lineTo(-L / 2, W / 2 - 4); ctx.lineTo(-L / 4, W / 2);
    ctx.lineTo(L / 3, W / 2 - 1); ctx.closePath();
  } else if (car.car.body === 'buggy') {
    // Open-wheel buggy: narrow tub, exposed wheels, roll bar.
    ctx.moveTo(L / 2 - 4, -W / 2 + 6); ctx.lineTo(L / 2, 0); ctx.lineTo(L / 2 - 4, W / 2 - 6);
    ctx.lineTo(-L / 2 + 8, W / 2 - 4); ctx.lineTo(-L / 2 + 2, 0); ctx.lineTo(-L / 2 + 8, -W / 2 + 4);
    ctx.closePath();
  } else if (car.car.body === 'muscle') {
    ctx.moveTo(L / 2 - 2, -W / 2 + 2); ctx.lineTo(L / 2, 0); ctx.lineTo(L / 2 - 2, W / 2 - 2);
    ctx.lineTo(-L / 2 + 6, W / 2); ctx.lineTo(-L / 2, W / 2 - 6);
    ctx.lineTo(-L / 2, -W / 2 + 6); ctx.lineTo(-L / 2 + 6, -W / 2); ctx.closePath();
  } else {
    ctx.roundRect(-L / 2, -W / 2, L, W, 6);
  }
  ctx.fill();
  // Windshield + roof.
  ctx.fillStyle = 'rgba(16,24,40,0.85)';
  ctx.beginPath();
  ctx.roundRect(L / 6 - 2, -W / 2 + 4, L / 4, W - 8, 3);
  ctx.fill();
  // Rear wing / spoiler per body.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  if (car.car.body === 'f1' || car.car.body === 'gt' || car.car.body === 'hyper') {
    ctx.fillRect(-L / 2 - 3, -W / 2 - 1, 5, W + 2);
  } else if (car.car.body === 'buggy') {
    // Roll bar across the tub + exposed rear wheels.
    ctx.fillRect(-L / 6 - 2, -W / 2 + 2, 4, W - 4);
    ctx.fillStyle = '#111';
    ctx.fillRect(-L / 2 - 4, -W / 2 - 3, 8, 5); ctx.fillRect(-L / 2 - 4, W / 2 - 2, 8, 5);
  } else if (car.car.body === 'rally') {
    ctx.fillRect(-L / 2 - 2, -W / 2 + 2, 4, 5);
    ctx.fillRect(-L / 2 - 2, W / 2 - 7, 4, 5);
  } else if (car.car.body === 'truck') {
    ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L / 3, W - 4);
  }
  // Wheels.
  ctx.fillStyle = '#111';
  const wy = W / 2;
  ctx.fillRect(L / 4, -wy - 2, 9, 4); ctx.fillRect(L / 4, wy - 2, 9, 4);
  ctx.fillRect(-L / 4 - 4, -wy - 2, 9, 4); ctx.fillRect(-L / 4 - 4, wy - 2, 9, 4);
  // Headlight glow at speed.
  if (Math.abs(car.speed) > 240) {
    ctx.fillStyle = 'rgba(255,244,180,0.25)';
    ctx.beginPath();
    ctx.moveTo(L / 2, -6); ctx.lineTo(L / 2 + 34, -14); ctx.lineTo(L / 2 + 34, 14); ctx.lineTo(L / 2, 6);
    ctx.closePath(); ctx.fill();
  }
  // Nitro flame.
  if (car._nitroOn) {
    ctx.fillStyle = '#19d3ff';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -5); ctx.lineTo(-L / 2 - 16 - Math.random() * 8, 0); ctx.lineTo(-L / 2, 5);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Player marker: small chevron above the player's car.
  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 30);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(-7, -4); ctx.lineTo(7, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// Minimap: scaled centerline + dots for every car, drawn in screen space.
export function drawMinimap(ctx, track, cars, x, y, w, h) {
  const pts = track.points;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const sx = w / (maxX - minX);
  const sy = h / (maxY - minY);
  const s = Math.min(sx, sy) * 0.92;
  const ox = x + (w - (maxX - minX) * s) / 2;
  const oy = y + (h - (maxY - minY) * s) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(ox + (pts[0].x - minX) * s, oy + (pts[0].y - minY) * s);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(ox + (pts[i].x - minX) * s, oy + (pts[i].y - minY) * s);
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.color;
    ctx.beginPath();
    ctx.arc(ox + (car.x - minX) * s, oy + (car.y - minY) * s, car.isPlayer ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
