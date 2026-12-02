// ai.js — the 8 rival drivers. Each follows the racing line (a point
// ahead on the centerline), brakes for corners by reading curvature
// ahead, and rubber-bands gently so the field stays close all race:
// a rival ahead of the player loses a little pace, one behind gains
// a little. Skill scales top speed, braking discipline and line noise.

import { tangentAt, curvatureAhead } from './tracks.js';
import { wrapAngle } from './physics.js';

export function makeAiController(car, track, skill, playerCar) {
  return { car, track, skill, playerCar, noise: (Math.sin(skill * 91.7) * 0.5 + 0.5) * 14 };
}

// One AI decision per frame. Returns the same input shape stepCar takes.
export function aiInput(ctrl, raceTime) {
  const { car, track, skill, playerCar } = ctrl;
  const n = track.points.length;
  const speed = Math.abs(car.speed);
  // Look ahead further the faster we go.
  const look = Math.round(6 + speed / 55);
  const targetIdx = (car.idx + look) % n;
  const target = track.points[targetIdx];
  // Small per-driver line offset so rivals spread across the road
  // instead of stacking on one line (offset -28..+28 px).
  const ang = tangentAt(track, targetIdx);
  const off = (ctrl.noise - 7) * 4;
  const tx = target.x + Math.cos(ang + Math.PI / 2) * off;
  const ty = target.y + Math.sin(ang + Math.PI / 2) * off;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(wantAngle - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: read curvature ahead; brake before tight sections.
  const curve = curvatureAhead(track, car.idx, 22);
  const cornerSpeed = 620 - Math.min(1, curve * 9) * 330;
  // Rubber-band: within +-6% of the player's progress.
  let pace = 0.86 + skill * 0.14;
  if (playerCar) {
    const gap = playerCarProgress(playerCar, track) - playerProgress(car, track);
    if (gap > 300) pace += 0.05; // rival behind: catch up a touch
    if (gap < -300) pace -= 0.05; // rival ahead: ease off a touch
  }
  const targetSpeed = Math.min(cornerSpeed, car.topSpeed * pace);
  // Less skilled drivers brake later and wobble on the throttle.
  const brakeLate = (1 - skill) * 60;
  const throttle = speed < targetSpeed - brakeLate * 0.1 ? 1 : 0.25;
  const brake = speed > targetSpeed + 30 ? 1 : 0;
  const nitro = speed > 200 && curve < 0.05 && car.nitro > 30 && skill > 0.8;
  return { throttle, brake, steer, nitro };
}

function playerProgress(car, track) {
  return (car.lap - 1) * track.length + car.dist;
}
function playerCarProgress(car, track) {
  return playerProgress(car, track);
}
