// items.js — item boxes, the roulette, and what each item does.
// Comeback design: racers at the back draw stronger items.

export const ITEMS = {
  chili:  { label: 'TURBO CHILI',  icon: 'chili',  blurb: 'A fiery speed boost' },
  triple: { label: 'TRIPLE CHILI', icon: 'triple', blurb: 'Three boosts in a row' },
  shell:  { label: 'SEEKER SHELL', icon: 'shell',  blurb: 'Homes in on the kart ahead' },
  banana: { label: 'BANANA PEEL',  icon: 'banana', blurb: 'Drop it behind you' },
  shield: { label: 'BUBBLE SHIELD', icon: 'shield', blurb: 'Blocks one hit' },
  storm:  { label: 'STORM CLOUD',  icon: 'storm',  blurb: 'Lightning slows everyone ahead' },
};

const FRONT_TABLE = ['banana', 'banana', 'shield', 'chili', 'shell'];
const MID_TABLE = ['chili', 'shell', 'shield', 'banana', 'triple', 'shell'];
const BACK_TABLE = ['triple', 'storm', 'shell', 'chili', 'triple', 'storm'];

// Draw an item weighted by race position: leaders defend, trailers attack.
export function drawItem(place, fieldSize) {
  const frac = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1);
  const table = frac < 0.3 ? FRONT_TABLE : frac < 0.65 ? MID_TABLE : BACK_TABLE;
  return table[Math.floor(Math.random() * table.length)];
}

export function itemUses(itemId) {
  return itemId === 'triple' ? 3 : 1;
}

// Live hazards and projectiles on the track, in race-progress space so
// they work across the start/finish seam.
export function makeHazards() {
  return [];
}

export function dropBanana(hazards, racer) {
  hazards.push({
    kind: 'banana',
    x: racer.x,
    progress: racer.progress - 420,
    owner: racer.index,
    age: 0,
    armed: 0.8,       // grace period so the dropper is not its first victim
  });
}

export function launchShell(hazards, racer, racers) {
  // Target the nearest racer ahead; with nobody ahead it just flies straight.
  let target = null;
  let bestGap = Infinity;
  for (const other of racers) {
    if (other === racer || other.finished) continue;
    const gap = other.progress - racer.progress;
    if (gap > 0 && gap < bestGap) { bestGap = gap; target = other; }
  }
  hazards.push({
    kind: 'shell',
    x: racer.x,
    progress: racer.progress + 500,
    speed: 0,               // set by caller to a pace above max kart speed
    owner: racer.index,
    target: target ? target.index : -1,
    age: 0,
    armed: 0.25,
  });
  return target;
}

// Move shells, age bananas, and report hits as { hazard, victim } pairs.
// Shielded victims pop the hazard instead of spinning.
export function updateHazards(hazards, racers, dt, shellSpeed) {
  const hits = [];
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hz = hazards[i];
    hz.age += dt;
    if (hz.armed > 0) hz.armed -= dt;
    if (hz.kind === 'shell') {
      hz.speed = shellSpeed;
      hz.progress += hz.speed * dt;
      const target = racers[hz.target];
      if (target && !target.finished) {
        const dx = target.x - hz.x;
        hz.x += Math.max(-2.6 * dt, Math.min(2.6 * dt, dx * 3.2 * dt));
      }
      if (hz.age > 9) { hazards.splice(i, 1); continue; }
    }
    if (hz.age > 45) { hazards.splice(i, 1); continue; }
    if (hz.armed > 0) continue;
    for (const racer of racers) {
      if (racer.finished || racer.spin > 0) continue;
      if (hz.kind === 'banana' && racer.index === hz.owner && hz.age < 2.5) continue;
      const dz = Math.abs(racer.progress - hz.progress);
      if (dz < 340 && Math.abs(racer.x - hz.x) < 0.34) {
        hits.push({ hazard: hz, victim: racer });
        hazards.splice(i, 1);
        break;
      }
    }
  }
  return hits;
}

// Apply a hit: shield absorbs it, otherwise exactly one full spin-out.
export function applyHit(victim) {
  if (victim.shield > 0) {
    victim.shield = 0;
    return 'blocked';
  }
  victim.spin = 1.15;
  victim.speed *= 0.32;
  victim.boost = 0;
  return 'spun';
}
