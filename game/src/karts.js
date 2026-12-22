// karts.js — the eight racers: names, colours, grid slots and rival AI.

import { SEG_LEN, clamp } from './track.js';

// Distinct silhouettes by colour: body, trim, helmet and a name the
// standings board can show. The player picks a body colour on the menu.
export const RACER_DEFS = [
  { name: 'YOU',     body: '#12b5a5', trim: '#ffe45e', helmet: '#ff5964', skill: 1.00 },
  { name: 'MANGO',   body: '#ff9f1c', trim: '#7b2d8b', helmet: '#2ec4b6', skill: 0.985 },
  { name: 'PEPPER',  body: '#ef476f', trim: '#ffd166', helmet: '#118ab2', skill: 0.975 },
  { name: 'BUBBLES', body: '#4cc9f0', trim: '#ffffff', helmet: '#f72585', skill: 0.965 },
  { name: 'ZIGGY',   body: '#80ed99', trim: '#22577a', helmet: '#ff9f1c', skill: 0.955 },
  { name: 'NOODLE',  body: '#ffd60a', trim: '#c1121f', helmet: '#4361ee', skill: 0.945 },
  { name: 'KELP',    body: '#2a9d8f', trim: '#e9c46a', helmet: '#e76f51', skill: 0.935 },
  { name: 'VIOLET',  body: '#9d4edd', trim: '#ffcfd2', helmet: '#06d6a0', skill: 0.925 },
];

export const PLAYER_COLOURS = ['#12b5a5', '#ef476f', '#ffd60a', '#4cc9f0', '#80ed99', '#9d4edd'];

export function makeRacers(trackLength) {
  // Grid slots: rivals fill the front rows and the player starts seventh,
  // so the whole pack is in view at the lights and the race is a comeback.
  const gridSlot = [6, 0, 1, 2, 3, 4, 5, 7];
  return RACER_DEFS.map((def, i) => {
    const slot = gridSlot[i];
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -0.42 : 0.42;
    const gridZ = trackLength - (row + 1) * SEG_LEN * 3.2 - SEG_LEN * 2.2;
    return {
      ...def,
      index: i,
      isPlayer: i === 0,
      x: col,                 // lateral offset, in road half-widths
      z: gridZ,               // position along the lap
      lap: 1,
      progress: gridZ - trackLength,  // total race distance (negative pre-line)
      speed: 0,
      steerVisual: 0,
      drift: 0,               // -1..1 while drifting
      spin: 0,                // seconds of spin-out remaining
      boost: 0,               // seconds of boost remaining
      shield: 0,              // seconds of bubble shield remaining
      item: null,             // held item id
      itemCount: 0,
      roulette: 0,            // item roulette timer
      finished: false,
      finishTime: 0,
      place: i + 1,
      aiPhase: Math.random() * Math.PI * 2,
      aiTargetX: col,
      aiThink: Math.random() * 0.6,
      wheelSpin: 0,
      bump: 0,
    };
  });
}

// Rival driving: aim for a wandering racing line, brake for sharp curves,
// dodge hazards, and rubber-band gently so the pack stays a race.
export function updateRivalAI(rival, dt, seg, playerProgress, maxSpeed, hazards) {
  if (rival.finished) {
    rival.speed = Math.max(0, rival.speed - maxSpeed * 0.25 * dt);
    return;
  }
  if (rival.spin > 0) {
    rival.spin -= dt;
    rival.speed = Math.max(0, rival.speed - maxSpeed * 1.4 * dt);
    return;
  }

  rival.aiThink -= dt;
  if (rival.aiThink <= 0) {
    rival.aiThink = 0.5 + Math.random() * 0.9;
    // Racing line: outside before a bend, apex through it.
    const apex = clamp(-seg.curve * 0.16, -0.62, 0.62);
    rival.aiTargetX = clamp(apex + Math.sin(rival.aiPhase + rival.progress * 0.00004) * 0.34, -0.78, 0.78);
    for (const hz of hazards) {
      const dz = hz.progress - rival.progress;
      if (dz > 0 && dz < SEG_LEN * 7 && Math.abs(hz.x - rival.aiTargetX) < 0.45) {
        rival.aiTargetX = clamp(hz.x + (hz.x > 0 ? -0.75 : 0.75), -0.8, 0.8);
      }
    }
  }

  const dx = rival.aiTargetX - rival.x;
  rival.x += clamp(dx, -1.7 * dt, 1.7 * dt);
  rival.steerVisual = clamp(dx * 2.2, -1, 1);
  rival.drift = Math.abs(seg.curve) > 3.6 && rival.speed > maxSpeed * 0.55
    ? Math.sign(seg.curve) * 0.8 : 0;

  const curveLimit = maxSpeed * clamp(1.06 - Math.abs(seg.curve) * 0.055, 0.62, 1);
  const gap = playerProgress - rival.progress;
  const rubberBand = clamp(1 + gap / 90000, 0.94, 1.07);
  let target = maxSpeed * rival.skill * rubberBand;
  target = Math.min(target, curveLimit * (0.96 + rival.skill * 0.08));
  if (rival.boost > 0) { rival.boost -= dt; target = maxSpeed * 1.32; }
  if (rival.shield > 0) rival.shield -= dt;

  const accel = rival.speed < target ? maxSpeed * 0.42 : maxSpeed * 0.9;
  rival.speed += clamp(target - rival.speed, -accel * dt, accel * dt);
  rival.wheelSpin += rival.speed * dt * 0.02;
}

// Advance a racer along the lap, counting laps as the line is crossed.
export function advanceRacer(racer, dt, trackLength, totalLaps, raceTime) {
  const before = racer.progress;
  racer.progress += racer.speed * dt;
  racer.z = ((racer.progress % trackLength) + trackLength) % trackLength;
  const lapBefore = Math.floor(before / trackLength);
  const lapAfter = Math.floor(racer.progress / trackLength);
  if (lapAfter > lapBefore && racer.progress > 0) {
    racer.lap = lapAfter + 1;
    if (racer.lap > totalLaps && !racer.finished) {
      racer.finished = true;
      racer.finishTime = raceTime;
      return 'finished';
    }
    return 'lap';
  }
  return null;
}

// Places from total progress; finished racers keep their finish order.
export function computePlaces(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((r, i) => { r.place = i + 1; });
  return sorted;
}
