// main.js — Coral Cove Kart Club game state, input, physics and race flow.
// Menu -> countdown on the grid -> four laps against seven rivals ->
// podium results. Drift to charge a mini-turbo; item boxes turn races.

import { buildTrack, segmentAt, minimapOutline, SEG_LEN, TOTAL_LAPS, clamp } from './track.js';
import { makeRacers, updateRivalAI, advanceRacer, computePlaces } from './karts.js';
import { drawItem, itemUses, dropBanana, launchShell, updateHazards, applyHit, ITEMS } from './items.js';
import { drawScene, drawKart, spawnParticle, updateParticles } from './render.js';
import { drawRaceHud, drawBanner, drawMenu, drawResults, drawPaused, MENU_BUTTONS } from './hud.js';
import { KartAudio } from './audio.js';

const W = 1280;
const H = 720;
const MAX_SPEED = 9200;               // world units per second
const ACCEL = MAX_SPEED / 4.2;
const BRAKE = -MAX_SPEED * 0.85;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_LIMIT = MAX_SPEED * 0.36;
const SHELL_SPEED = MAX_SPEED * 1.45;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new KartAudio();

const track = buildTrack();
const state = {
  W, H,
  segments: track.segments,
  trackLength: track.trackLength,
  outline: minimapOutline(track.segments),
  mode: 'menu',                 // menu | countdown | racing | finished | paused | shot
  previousMode: 'racing',
  time: 0,
  raceTime: 0,
  countdown: 0,
  lastCount: 4,
  position: 0,
  skyOffset: 0,
  shake: 0,
  banner: null,
  particles: [],
  hazards: [],
  racers: [],
  player: null,
  sorted: [],
  maxSpeed: MAX_SPEED,
  hoverButton: null,
  shotName: null,
};

const keys = new Set();
let touchSteer = 0;
let bumpCooldown = 0;
let lastPadKey = '';
let rivalItemTimer = 5;

function resetRace(keepColour = true) {
  const colour = keepColour && state.player ? state.player.body : null;
  state.racers = makeRacers(state.trackLength);
  state.player = state.racers[0];
  if (colour) state.player.body = colour;
  state.player.drifting = false;
  state.player.driftCharge = 0;
  state.hazards = [];
  state.particles = [];
  state.raceTime = 0;
  state.banner = null;
  state.shake = 0;
  rivalItemTimer = 6;
  for (const seg of state.segments) {
    seg.cars = [];
    seg.hazards = [];
    for (const box of seg.boxes) box.taken = 0;
  }
  state.sorted = computePlaces(state.racers);
  syncCamera();
}

function syncCamera() {
  const playerZ = state.player.z;
  state.position = ((playerZ - 966) % state.trackLength + state.trackLength) % state.trackLength;
}

function showBanner(text, sub = '', seconds = 1.6, big = false) {
  state.banner = { text, sub, shownAt: state.time, until: state.time + seconds, big };
}

function announce(message) {
  statusEl.textContent = message;
}

// ------------------------------------------------------------------ input
const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
window.addEventListener('keydown', (event) => {
  if (GAME_KEYS.includes(event.code)) event.preventDefault();
  audio.unlock();
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === 'KeyM') audio.toggleMute();
  if (state.mode === 'menu' && (event.code === 'Enter' || event.code === 'Space')) startCountdown();
  else if (state.mode === 'finished' && event.code === 'Enter') { resetRace(); startCountdown(); }
  else if ((event.code === 'KeyP' || event.code === 'Escape') &&
    (state.mode === 'racing' || state.mode === 'countdown')) {
    state.previousMode = state.mode;
    state.mode = 'paused';
  } else if ((event.code === 'KeyP' || event.code === 'Escape') && state.mode === 'paused') {
    state.mode = state.previousMode;
  } else if (event.code === 'KeyR' && state.mode === 'paused') {
    resetRace(); startCountdown();
  }
  if (event.code === 'Space' && state.mode === 'racing') usePlayerItem();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * W,
    y: (event.clientY - rect.top) / rect.height * H,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const p = pointerPos(event);
  state.hoverButton = null;
  if (state.mode === 'menu') {
    for (const button of MENU_BUTTONS) {
      if (p.x >= button.x && p.x <= button.x + button.w && p.y >= button.y && p.y <= button.y + button.h) {
        state.hoverButton = button.id;
      }
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const p = pointerPos(event);
  if (state.mode === 'menu') {
    // Colour swatches sit in a row under the kart.
    const colours = ['#12b5a5', '#ef476f', '#ffd60a', '#4cc9f0', '#80ed99', '#9d4edd'];
    colours.forEach((colour, i) => {
      const cx = W / 2 + (i - (colours.length - 1) / 2) * 58;
      if (Math.hypot(p.x - cx, p.y - 482) < 26) state.player.body = colour;
    });
    for (const button of MENU_BUTTONS) {
      if (p.x >= button.x && p.x <= button.x + button.w && p.y >= button.y && p.y <= button.y + button.h) {
        startCountdown();
      }
    }
  } else if (state.mode === 'finished') {
    resetRace(); startCountdown();
  } else if (state.mode === 'racing') {
    // Clicking the left or right third steers; the middle uses the item.
    if (p.x < W * 0.33) touchSteer = -1;
    else if (p.x > W * 0.67) touchSteer = 1;
    else usePlayerItem();
  }
});
window.addEventListener('pointerup', () => { touchSteer = 0; });

function startCountdown() {
  state.mode = 'countdown';
  state.countdown = 3.4;
  state.lastCount = 4;
  announce('Race starting. Four laps, eight karts.');
}

// ------------------------------------------------------------------- items
function giveItem(racer) {
  racer.item = drawItem(racer.place, state.racers.length);
  racer.itemCount = itemUses(racer.item);
  racer.roulette = 0;
  if (racer.isPlayer) {
    showBanner(ITEMS[racer.item].label, `${ITEMS[racer.item].blurb} — SPACE to use`, 1.5);
    audio.pickup();
  }
}

function usePlayerItem() {
  const player = state.player;
  if (!player.item || player.roulette > 0 || player.spin > 0) return;
  const item = player.item;
  player.itemCount -= 1;
  if (player.itemCount <= 0) player.item = null;
  if (item === 'chili' || item === 'triple') {
    player.boost = Math.max(player.boost, 1.7);
    audio.boost();
    burst(W / 2, H - 90, 26, ['#37e2ff', '#ffd166', '#ff8c42'], 260);
  } else if (item === 'shell') {
    launchShell(state.hazards, player, state.racers);
    audio.shellLaunch();
    showBanner('SEEKER SHELL AWAY!', '', 1.0);
  } else if (item === 'banana') {
    dropBanana(state.hazards, player);
    audio.bananaDrop();
  } else if (item === 'shield') {
    player.shield = 9;
    audio.shieldUp();
  } else if (item === 'storm') {
    audio.storm();
    let struck = 0;
    for (const rival of state.racers) {
      if (!rival.isPlayer && !rival.finished && rival.progress > player.progress) {
        if (applyHit(rival) === 'spun') struck++;
      }
    }
    showBanner('STORM CLOUD!', struck ? `Lightning struck ${struck} kart${struck > 1 ? 's' : ''} ahead` : 'Nobody ahead to strike', 1.6);
    burst(W / 2, 180, 40, ['#ffd60a', '#ffffff', '#7df9ff'], 420);
  }
}

// Rivals use items too, so shells and peels threaten the player.
function updateRivalItems(dt) {
  rivalItemTimer -= dt;
  if (rivalItemTimer > 0) return;
  rivalItemTimer = 3.5 + Math.random() * 4;
  const candidates = state.racers.filter((r) => !r.isPlayer && !r.finished && r.spin <= 0);
  if (!candidates.length) return;
  const rival = candidates[Math.floor(Math.random() * candidates.length)];
  const roll = Math.random();
  if (roll < 0.34) {
    rival.boost = Math.max(rival.boost, 1.5);
  } else if (roll < 0.55) {
    dropBanana(state.hazards, rival);
  } else if (roll < 0.76 && rival.progress < state.player.progress) {
    launchShell(state.hazards, rival, state.racers);
    showBanner('SHELL INCOMING!', `${rival.name} fired a seeker shell`, 1.2);
    audio.shellLaunch();
  } else {
    rival.shield = 8;
  }
}

function burst(x, y, count, colours, power) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = power * (0.3 + Math.random() * 0.7);
    spawnParticle(state.particles, {
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90,
      maxLife: 0.55 + Math.random() * 0.6,
      size: 3 + Math.random() * 5,
      colour: colours[i % colours.length],
      grav: 340,
    });
  }
}

function confetti(count = 130) {
  const colours = ['#ff5964', '#ffd166', '#12b5a5', '#4cc9f0', '#f72585', '#80ed99'];
  for (let i = 0; i < count; i++) {
    spawnParticle(state.particles, {
      x: Math.random() * W, y: -30 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 90, vy: 130 + Math.random() * 190,
      maxLife: 2.6 + Math.random() * 1.6,
      size: 9 + Math.random() * 9,
      colour: colours[i % colours.length],
      shape: 'rect', seed: Math.random() * 9,
    });
  }
}

// ------------------------------------------------------------------ update
function updatePlayer(dt) {
  const player = state.player;
  const seg = segmentAt(state.segments, player.z);
  const speedFrac = player.speed / MAX_SPEED;
  const steer = (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) +
    (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) + touchSteer;
  const accelerating = keys.has('ArrowUp') || keys.has('KeyW');
  const braking = keys.has('ArrowDown') || keys.has('KeyS');
  const driftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK');

  if (player.spin > 0) {
    player.spin -= dt;
    player.speed = Math.max(0, player.speed - MAX_SPEED * 1.5 * dt);
    player.drifting = false;
    player.driftCharge = 0;
  } else {
    // Steering bites harder with speed; curves throw the kart outward.
    const steerRate = 2.35 * (0.3 + 0.7 * Math.min(1, speedFrac));
    player.x += clamp(steer, -1, 1) * steerRate * dt;
    player.x -= seg.curve * speedFrac * speedFrac * dt * 0.155;
    player.steerVisual += (clamp(steer, -1, 1) - player.steerVisual) * Math.min(1, dt * 9);

    // Drift: hold Shift while steering to charge a mini-turbo.
    const wantDrift = driftHeld && steer !== 0 && player.speed > MAX_SPEED * 0.42;
    if (wantDrift && !player.drifting) {
      player.drifting = true;
      player.drift = Math.sign(steer);
      player.driftCharge = 0;
    }
    if (player.drifting) {
      if (!driftHeld || player.speed < MAX_SPEED * 0.3) {
        if (player.driftCharge >= 1.5) { player.boost = Math.max(player.boost, 1.5); audio.boost(); }
        else if (player.driftCharge >= 0.55) { player.boost = Math.max(player.boost, 0.85); audio.boost(); }
        player.drifting = false;
        player.drift = 0;
        player.driftCharge = 0;
      } else {
        player.driftCharge = Math.min(1.8, player.driftCharge + dt);
        player.x += player.drift * dt * 0.55;
        const sparkColour = player.driftCharge >= 1.5 ? '#ff9f1c'
          : player.driftCharge >= 0.55 ? '#37e2ff' : '#b8f1e8';
        for (const side of [-1, 1]) {
          spawnParticle(state.particles, {
            x: W / 2 + side * 120, y: H - 78,
            vx: -player.drift * (90 + Math.random() * 160) + side * 40,
            vy: -30 - Math.random() * 90,
            maxLife: 0.4, size: 3.5 + Math.random() * 3, colour: sparkColour, grav: 260,
          });
        }
        if (Math.random() < 0.35) audio.driftSpark();
      }
    }

    const onShortcut = seg.shortcut && player.x < -1 && player.x > -2.0;
    const offroad = Math.abs(player.x) > 1 && !onShortcut;
    let topSpeed = MAX_SPEED;
    if (player.boost > 0) { player.boost -= dt; topSpeed = MAX_SPEED * 1.34; }
    if (offroad) topSpeed = Math.min(topSpeed, OFFROAD_LIMIT);

    if (accelerating) player.speed += ACCEL * dt * (player.boost > 0 ? 1.7 : 1);
    else if (braking) player.speed += (player.speed > 60 ? BRAKE : -ACCEL * 0.45) * dt;
    else player.speed += DECEL * dt;
    if (offroad && player.speed > OFFROAD_LIMIT) {
      player.speed += DECEL * 2.6 * dt;
      state.shake = Math.max(state.shake, 7);
      if (Math.random() < 0.6) {
        spawnParticle(state.particles, {
          x: W / 2 + (Math.random() - 0.5) * 260, y: H - 70,
          vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 110,
          maxLife: 0.55, size: 5 + Math.random() * 6, colour: '#c9b18c', grav: 300,
        });
      }
    }
    player.speed = clamp(player.speed, -MAX_SPEED * 0.22, topSpeed);
    player.x = clamp(player.x, -2.35, 2.35);
  }

  if (player.shield > 0) player.shield -= dt;
  player.wheelSpin += player.speed * dt * 0.02;

  // Boost pads.
  if (seg.boostPad !== 0 && Math.abs(player.x - seg.boostPad * 0.5) < 0.38 && player.speed > 0) {
    const padKey = `${seg.index}:${player.lap}`;
    if (padKey !== lastPadKey) {
      lastPadKey = padKey;
      player.boost = Math.max(player.boost, 1.0);
      audio.boost();
      showBanner('BOOST!', '', 0.7);
    }
  }
  state.shake = Math.max(0, state.shake - dt * 26);
}

function updatePickups(dt) {
  for (const seg of state.segments) {
    for (const box of seg.boxes) if (box.taken > 0) box.taken -= dt;
  }
  for (const racer of state.racers) {
    if (racer.finished || racer.item || racer.roulette > 0) continue;
    const seg = segmentAt(state.segments, racer.z);
    for (const box of seg.boxes) {
      if (box.taken <= 0 && Math.abs(racer.x - box.offset) < 0.4 && racer.speed > MAX_SPEED * 0.15) {
        box.taken = 7;
        racer.roulette = racer.isPlayer ? 0.95 : 0.4;
        if (racer.isPlayer) audio.rouletteTick();
        break;
      }
    }
  }
  for (const racer of state.racers) {
    if (racer.roulette > 0) {
      racer.roulette -= dt;
      if (racer.isPlayer && Math.random() < 0.5) audio.rouletteTick();
      if (racer.roulette <= 0) giveItem(racer);
    }
  }
}

function updateCollisions(dt) {
  bumpCooldown -= dt;
  const player = state.player;
  for (const rival of state.racers) {
    if (rival.isPlayer) continue;
    const dz = rival.progress - player.progress;
    if (Math.abs(dz) < 400 && Math.abs(rival.x - player.x) < 0.38) {
      const push = player.x < rival.x ? -1 : 1;
      player.x += push * dt * 2.4;
      rival.x -= push * dt * 1.4;
      if (dz > 0 && player.speed > rival.speed) player.speed = rival.speed * 0.94;
      if (bumpCooldown <= 0) {
        bumpCooldown = 0.35;
        state.shake = Math.max(state.shake, 5);
        audio.bump();
        burst(W / 2 + push * 110, H - 120, 10, ['#ffd166', '#ffffff'], 170);
      }
    }
  }
}

function handleLapEvent(racer, event) {
  if (!event) return;
  if (racer.isPlayer && event === 'lap') {
    if (racer.lap === TOTAL_LAPS) {
      showBanner('FINAL LAP!', 'Bring it home', 1.9, true);
      audio.lapJingle(true);
    } else {
      showBanner(`LAP ${racer.lap}`, '', 1.5, true);
      audio.lapJingle(false);
    }
    announce(`Lap ${Math.min(racer.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${racer.place}.`);
  }
  if (racer.isPlayer && event === 'finished') {
    state.mode = 'finished';
    showBanner('FINISH!', '', 2.4, true);
    audio.fanfare();
    confetti(racer.place === 1 ? 190 : 90);
    announce(`Finished in position ${racer.place}.`);
  }
}

function updateRace(dt) {
  state.raceTime += dt;
  updatePlayer(dt);
  updateRivalItems(dt);
  for (const racer of state.racers) {
    if (!racer.isPlayer) {
      const seg = segmentAt(state.segments, racer.z);
      updateRivalAI(racer, dt, seg, state.player.progress, MAX_SPEED, state.hazards);
    }
    const event = advanceRacer(racer, dt, state.trackLength, TOTAL_LAPS, state.raceTime);
    handleLapEvent(racer, event);
  }
  updatePickups(dt);
  updateCollisions(dt);

  const hits = updateHazards(state.hazards, state.racers, dt, SHELL_SPEED);
  for (const { hazard, victim } of hits) {
    const result = applyHit(victim);
    if (victim.isPlayer) {
      if (result === 'blocked') {
        showBanner('SHIELD BLOCKED IT!', '', 1.3);
        audio.blocked();
      } else {
        showBanner(hazard.kind === 'shell' ? 'SHELL HIT!' : 'BANANA PEEL!', 'You spun out', 1.4);
        audio.hit();
        state.shake = 11;
      }
    } else if (result === 'spun') {
      showBanner(`${victim.name} SPUN OUT!`, '', 1.1);
      audio.hit();
    }
  }

  state.sorted = computePlaces(state.racers);
  const seg = segmentAt(state.segments, state.player.z);
  state.skyOffset += seg.curve * (state.player.speed / MAX_SPEED) * dt * 0.028;
  audio.engine(Math.abs(state.player.speed) / MAX_SPEED, state.player.boost > 0);
  audio.updateMusic(dt, true);
  syncCamera();
}

function updateCountdown(dt) {
  state.countdown -= dt;
  const count = Math.ceil(state.countdown);
  if (count !== state.lastCount && count >= 1 && count <= 3) {
    state.lastCount = count;
    showBanner(String(count), count === 3 ? 'On your marks…' : '', 0.95, true);
    audio.countBeep(false);
  }
  // Revving on the grid: karts shudder, wheels creep.
  for (const racer of state.racers) racer.wheelSpin += dt * 2;
  if (keys.has('ArrowUp') || keys.has('KeyW')) {
    state.player.speed = Math.min(MAX_SPEED * 0.3, state.player.speed + ACCEL * dt);
  }
  if (state.countdown <= 0) {
    state.mode = 'racing';
    // A held throttle at GO is a rocket start; revving too hard stalls.
    if (state.player.speed > MAX_SPEED * 0.24) {
      state.player.speed = 0;
      showBanner('GO!', 'Stalled! Too much rev', 1.4, true);
    } else {
      state.player.speed = MAX_SPEED * 0.32;
      showBanner('GO!', '', 1.1, true);
    }
    for (const rival of state.racers) if (!rival.isPlayer) rival.speed = MAX_SPEED * 0.3;
    audio.countBeep(true);
    announce('Go! Race started.');
  }
  syncCamera();
}

// ------------------------------------------------------- screenshot staging
// ?shot=cover|grid|drift|finish stages a real race moment for the entry
// screenshots (the kit's shots.json pattern). The game renders itself;
// nothing is composited.
function stageShot(name) {
  resetRace(false);
  const player = state.player;
  const at = (frac, extra = 0) => frac * state.trackLength + extra;
  const place = (racer, progress, x, speedFrac = 0.82) => {
    racer.progress = progress;
    racer.z = ((progress % state.trackLength) + state.trackLength) % state.trackLength;
    racer.x = x;
    racer.speed = MAX_SPEED * speedFrac;
    racer.lap = Math.floor(progress / state.trackLength) + 1;
  };

  if (name === 'grid') {
    state.mode = 'shot';
    showBanner('3', 'On your marks…', 99, true);
  } else if (name === 'drift') {
    state.mode = 'shot';
    const base = at(1.52);
    place(player, base, -0.18, 0.9);
    player.drifting = true;
    player.drift = 1;
    player.driftCharge = 1.25;
    player.steerVisual = 0.9;
    player.item = 'chili';
    player.itemCount = 1;
    place(state.racers[1], base + 1700, 0.45, 0.86);
    place(state.racers[2], base + 3600, -0.5, 0.88);
    place(state.racers[3], base - 1600, 0.62, 0.84);
    place(state.racers[4], base + 6200, 0.1, 0.85);
    place(state.racers[5], base - 4200, -0.4, 0.8);
    place(state.racers[6], base - 6800, 0.3, 0.78);
    place(state.racers[7], base + 9800, -0.2, 0.83);
    for (let i = 0; i < 46; i++) {
      spawnParticle(state.particles, {
        x: W / 2 + (Math.random() - 0.5) * 300, y: H - 70 - Math.random() * 46,
        vx: -160 - Math.random() * 220, vy: -40 - Math.random() * 110,
        maxLife: 0.9, size: 3 + Math.random() * 4,
        colour: i % 3 ? '#37e2ff' : '#ff9f1c', grav: 200,
      });
    }
    state.raceTime = 38.60;
    showBanner('DRIFT!', 'Mini-turbo charging', 99);
  } else if (name === 'finish') {
    state.mode = 'shot';
    const base = at(4) - 1500;
    place(player, base, 0.05, 0.96);
    player.boost = 1.2;
    player.item = 'shield';
    player.itemCount = 1;
    place(state.racers[1], base - 2400, -0.5, 0.9);
    place(state.racers[2], base - 4300, 0.52, 0.88);
    place(state.racers[3], base - 6600, -0.15, 0.85);
    place(state.racers[4], base - 9200, 0.4, 0.83);
    place(state.racers[5], base - 11800, -0.45, 0.8);
    place(state.racers[6], base - 14500, 0.2, 0.78);
    place(state.racers[7], base - 17200, -0.3, 0.76);
    state.raceTime = 52.18;
    showBanner('FINISH!', 'First across the line', 99, true);
    confetti(150);
    for (const p of state.particles) { p.y += 120 + Math.random() * 320; p.life = p.maxLife * 0.25; }
  } else {
    // Cover: lap 2 on the beach straight — item boxes ahead, pack around,
    // boost flames lit, seeker shell in hand, third place and hunting.
    state.mode = 'shot';
    const base = at(1.578);
    place(player, base, 0.12, 0.97);
    player.boost = 1.4;
    player.steerVisual = 0.35;
    player.item = 'shell';
    player.itemCount = 1;
    place(state.racers[1], base + 1500, -0.48, 0.88);
    place(state.racers[2], base + 3300, 0.5, 0.9);
    place(state.racers[3], base - 1500, -0.62, 0.87);
    place(state.racers[4], base - 3400, 0.55, 0.86);
    place(state.racers[5], base - 5600, -0.35, 0.84);
    place(state.racers[6], base - 8200, 0.3, 0.81);
    place(state.racers[7], base - 11200, -0.2, 0.79);
    state.raceTime = 31.42;
    showBanner('LAP 2', 'Item boxes ahead — grab one!', 99);
    for (let i = 0; i < 30; i++) {
      spawnParticle(state.particles, {
        x: W / 2 + (Math.random() - 0.5) * 240, y: H - 66 - Math.random() * 30,
        vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 130,
        maxLife: 0.8, size: 3 + Math.random() * 4,
        colour: i % 3 ? '#37e2ff' : '#ffd166', grav: -60,
      });
    }
  }
  state.sorted = computePlaces(state.racers);
  syncCamera();
}

// -------------------------------------------------------------------- draw
function assignSprites() {
  for (const seg of state.segments) {
    if (seg.cars.length) seg.cars = [];
    if (seg.hazards && seg.hazards.length) seg.hazards = [];
  }
  for (const racer of state.racers) {
    if (racer.isPlayer) continue;
    segmentAt(state.segments, racer.z).cars.push(racer);
  }
  for (const hazard of state.hazards) {
    const z = ((hazard.progress % state.trackLength) + state.trackLength) % state.trackLength;
    const seg = segmentAt(state.segments, z);
    if (!seg.hazards) seg.hazards = [];
    seg.hazards.push(hazard);
  }
}

function drawPlayerKart() {
  const player = state.player;
  const speedFrac = Math.abs(player.speed) / MAX_SPEED;
  const bobX = (player.steerVisual || 0) * 26;
  drawKart(ctx, player, W / 2 + bobX, H - 26, 330, state.time, { speedFrac });
  // Speed streaks at the screen edges while boosting.
  if (player.boost > 0) {
    ctx.strokeStyle = 'rgba(174,247,255,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const y = 90 + ((i * 83 + state.time * 900) % (H - 160));
      const x = side < 0 ? 24 + (i * 37) % 130 : W - 24 - (i * 41) % 130;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * 14, y + 64);
      ctx.stroke();
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - frame.last) / 1000 || 0.016);
  frame.last = now;
  state.time += dt;

  if (state.mode === 'countdown') updateCountdown(dt);
  else if (state.mode === 'racing' || state.mode === 'finished') updateRace(dt);
  else if (state.mode === 'menu') {
    // Slow attract pan across the grid behind the title.
    state.skyOffset += dt * 0.004;
    syncCamera();
  }
  updateParticles(state.particles, dt);
  assignSprites();

  drawScene(ctx, state);
  if (state.mode !== 'menu') drawPlayerKart();
  if (state.mode === 'menu') {
    drawMenu(ctx, state);
  } else {
    drawRaceHud(ctx, state);
    drawBanner(ctx, state);
    if (state.mode === 'finished' && state.time > (state.banner ? state.banner.until - 1.2 : 0)) {
      drawResults(ctx, state);
    }
    if (state.mode === 'paused') drawPaused(ctx, state);
  }
}
frame.last = performance.now();

// --------------------------------------------------------------------- boot
resetRace(false);
const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) {
  const aliases = { start: 'grid', play: 'cover', end: 'finish' };
  state.shotName = aliases[shotParam] || shotParam;
  stageShot(state.shotName);
}
announce('Coral Cove Kart Club. Press Enter or click Start Race.');
requestAnimationFrame(frame);
