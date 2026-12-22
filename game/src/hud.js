// hud.js — everything drawn over the road: lap and position plates,
// standings, minimap, item slot, speedometer, menus and results.

import { drawItemIcon, drawKart, PALETTE } from './render.js';
import { ITEMS } from './items.js';
import { PLAYER_COLOURS } from './karts.js';
import { TOTAL_LAPS, clamp } from './track.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function plate(ctx, x, y, w, h, fill = 'rgba(29,20,48,0.78)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#fff6ea', align = 'left', weight = 900) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Big readable race plates: position and lap must read at thumbnail size.
export function drawRaceHud(ctx, state) {
  const { W, player, raceTime } = state;

  plate(ctx, 18, 16, 196, 92);
  text(ctx, ORDINALS[player.place - 1], 40, 58, 58, player.place === 1 ? '#ffd166' : '#fff6ea');
  text(ctx, `of ${state.racers.length}`, 132, 74, 24, '#ffc8dd', 'left', 800);
  text(ctx, 'POSITION', 40, 96, 15, '#9be7ff', 'left', 800);

  plate(ctx, W - 232, 16, 214, 92);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, W - 206, 52, 40);
  text(ctx, formatTime(raceTime), W - 206, 88, 24, '#9be7ff', 'left', 800);

  drawStandings(ctx, state);
  drawMinimap(ctx, state);
  drawItemSlot(ctx, state);
  drawSpeedometer(ctx, state);
  drawDriftMeter(ctx, state);
}

function drawStandings(ctx, state) {
  const x = 18, y = 122, w = 196, rowH = 27;
  plate(ctx, x, y, w, rowH * state.sorted.length + 14, 'rgba(29,20,48,0.62)');
  state.sorted.forEach((racer, i) => {
    const ry = y + 8 + i * rowH + rowH / 2;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.28)';
      ctx.beginPath(); ctx.roundRect(x + 5, ry - rowH / 2 + 1, w - 10, rowH - 2, 8); ctx.fill();
    }
    ctx.fillStyle = racer.body;
    ctx.beginPath(); ctx.arc(x + 22, ry, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff6ea'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, `${i + 1}`, x + 40, ry, 17, '#ffd166', 'left');
    text(ctx, racer.name, x + 62, ry, 17, racer.isPlayer ? '#ffffff' : '#e8e3f5', 'left', 800);
    if (racer.finished) text(ctx, 'FIN', x + w - 14, ry, 14, '#80ed99', 'right');
  });
}

function drawMinimap(ctx, state) {
  const { W, H, outline, racers, trackLength } = state;
  const boxW = 210, boxH = 168;
  const x = W - boxW - 18, y = H - boxH - 86;
  plate(ctx, x, y, boxW, boxH, 'rgba(29,20,48,0.62)');
  text(ctx, 'CORAL COVE', x + boxW / 2, y + 18, 15, '#9be7ff', 'center', 800);
  const pad = 20;
  const scale = Math.min((boxW - pad * 2) / (outline.maxX - outline.minX),
    (boxH - 52) / (outline.maxY - outline.minY));
  const px = (p) => x + pad + (p.x - outline.minX) * scale;
  const py = (p) => y + 36 + (p.y - outline.minY) * scale;
  ctx.strokeStyle = 'rgba(255,246,234,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outline.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(75,75,107,0.95)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Start tick.
  const start = outline.pts[2];
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(px(start) - 4, py(start) - 4, 8, 8);
  for (const racer of racers) {
    const frac = ((racer.z / trackLength) % 1 + 1) % 1;
    const p = outline.pts[Math.floor(frac * outline.pts.length) % outline.pts.length];
    ctx.fillStyle = racer.body;
    ctx.beginPath(); ctx.arc(px(p), py(p), racer.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(29,20,48,0.8)';
    ctx.lineWidth = racer.isPlayer ? 2.4 : 1.4;
    ctx.stroke();
  }
}

function drawItemSlot(ctx, state) {
  const { W, player, time } = state;
  const size = 104;
  const x = W / 2 - size / 2, y = 16;
  plate(ctx, x, y, size, size, 'rgba(29,20,48,0.72)');
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const id = ids[Math.floor(time * 14) % ids.length];
    drawItemIcon(ctx, id, W / 2, y + size / 2, 62);
    text(ctx, '...', W / 2, y + size - 14, 18, '#9be7ff', 'center');
  } else if (player.item) {
    const pulse = 1 + Math.sin(time * 5) * 0.05;
    drawItemIcon(ctx, player.item, W / 2, y + size / 2 - 6, 64 * pulse);
    if (player.itemCount > 1) text(ctx, `x${player.itemCount}`, x + size - 16, y + 20, 24, '#ffd166', 'center');
    text(ctx, ITEMS[player.item].label, W / 2, y + size - 13, 14.5, '#ffd166', 'center', 800);
  } else {
    text(ctx, '?', W / 2, y + size / 2 - 4, 52, 'rgba(155,231,255,0.5)', 'center');
    text(ctx, 'ITEM BOX', W / 2, y + size - 13, 14.5, 'rgba(232,227,245,0.75)', 'center', 800);
  }
}

function drawSpeedometer(ctx, state) {
  const { W, H, player, maxSpeed } = state;
  const kmh = Math.round(Math.abs(player.speed) / maxSpeed * 148);
  plate(ctx, W - 196, H - 76, 178, 58);
  text(ctx, String(kmh), W - 104, H - 46, 42, player.boost > 0 ? '#37e2ff' : '#fff6ea', 'right');
  text(ctx, 'km/h', W - 34, H - 38, 19, '#ffc8dd', 'right', 800);
}

function drawDriftMeter(ctx, state) {
  const { W, H, player } = state;
  if (player.driftCharge <= 0 && !player.drifting) return;
  const w = 250, x = W / 2 - w / 2, y = H - 44;
  plate(ctx, x, y, w, 30, 'rgba(29,20,48,0.66)');
  const frac = clamp(player.driftCharge / 1.5, 0, 1);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#37b6ff'); grad.addColorStop(0.62, '#37e2ff'); grad.addColorStop(1, '#ff9f1c');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(x + 5, y + 5, (w - 10) * frac, 20, 9); ctx.fill();
  text(ctx, frac >= 1 ? 'MINI-TURBO READY!' : frac >= 0.55 ? 'DRIFT BOOST CHARGING' : 'DRIFTING',
    W / 2, y + 15, 15, '#ffffff', 'center', 800);
}

// Centre-screen announcements: countdown, lap calls, item pickups.
export function drawBanner(ctx, state) {
  const { W, H, banner, time } = state;
  if (!banner || time > banner.until) return;
  const age = banner.until - time;
  const elapsed = time - (banner.shownAt ?? time);
  const scale = banner.big ? 1 + Math.max(0, 0.28 - elapsed) * 1.6 : 1;
  ctx.save();
  ctx.translate(W / 2, H * (banner.big ? 0.4 : 0.3));
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(age / 0.35, 0, 1);
  ctx.font = `900 ${banner.big ? 120 : 54}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = banner.big ? 14 : 8;
  ctx.strokeStyle = 'rgba(29,20,48,0.9)';
  ctx.strokeText(banner.text, 0, 0);
  const grad = ctx.createLinearGradient(0, -40, 0, 40);
  grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#ff8c42');
  ctx.fillStyle = grad;
  ctx.fillText(banner.text, 0, 0);
  if (banner.sub) {
    ctx.font = `800 26px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, 0, banner.big ? 86 : 46);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(banner.sub, 0, banner.big ? 86 : 46);
  }
  ctx.restore();
}

// ------------------------------------------------------------------- menu
export const MENU_BUTTONS = [
  { id: 'start', x: 440, y: 516, w: 400, h: 72, label: 'START RACE' },
];
export const COLOUR_ROW_Y = 482;

export function drawMenu(ctx, state) {
  const { W, H, time, player, hoverButton } = state;
  ctx.fillStyle = 'rgba(24,12,46,0.42)';
  ctx.fillRect(0, 0, W, H);

  // Title with a coral-to-teal gradient and a chequered underline.
  ctx.save();
  ctx.translate(W / 2, 128);
  ctx.rotate(-0.02);
  ctx.font = `900 92px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(29,20,48,0.92)';
  ctx.strokeText('CORAL COVE', 0, 0);
  const grad = ctx.createLinearGradient(-330, 0, 330, 0);
  grad.addColorStop(0, '#ff5964'); grad.addColorStop(0.5, '#ffb35e'); grad.addColorStop(1, '#12b5a5');
  ctx.fillStyle = grad;
  ctx.fillText('CORAL COVE', 0, 0);
  ctx.font = `900 54px ${FONT}`;
  ctx.lineWidth = 11;
  ctx.strokeText('KART CLUB', 0, 74);
  ctx.fillStyle = '#fff6ea';
  ctx.fillText('KART CLUB', 0, 74);
  for (let c = 0; c < 22; c++) {
    ctx.fillStyle = c % 2 ? '#241a38' : '#fff6ea';
    ctx.fillRect(-286 + c * 26, 112, 26, 15);
  }
  ctx.restore();

  text(ctx, '4 laps · 8 karts · drift for mini-turbos · items turn races around',
    W / 2, 274, 25, '#ffe9b8', 'center', 800);

  // The player's kart, big, with colour swatches in a row beneath it.
  drawKart(ctx, player, W / 2, 452, 238, time, { speedFrac: 0.35 });
  PLAYER_COLOURS.forEach((colour, i) => {
    const cx = W / 2 + (i - (PLAYER_COLOURS.length - 1) / 2) * 58;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(cx, COLOUR_ROW_Y, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(29,20,48,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (player.body === colour) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, COLOUR_ROW_Y, 23, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, COLOUR_ROW_Y, 27, 0, Math.PI * 2); ctx.stroke();
    }
  });

  for (const button of MENU_BUTTONS) {
    const hover = hoverButton === button.id;
    const pulse = 1 + Math.sin(time * 4) * 0.015;
    ctx.save();
    ctx.translate(button.x + button.w / 2, button.y + button.h / 2);
    ctx.scale(pulse, pulse);
    const grad = ctx.createLinearGradient(-button.w / 2, 0, button.w / 2, 0);
    grad.addColorStop(0, hover ? '#ff7b6e' : '#ff5964');
    grad.addColorStop(1, hover ? '#ffb35e' : '#ff9f1c');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(-button.w / 2, -button.h / 2, button.w, button.h, 20); ctx.fill();
    ctx.strokeStyle = '#fff6ea'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, button.label, 0, 2, 40, '#ffffff', 'center');
    ctx.restore();
  }

  plate(ctx, W / 2 - 430, H - 74, 860, 52, 'rgba(29,20,48,0.72)');
  text(ctx, 'WASD / Arrows drive · SHIFT drift · SPACE use item · P pause · M mute',
    W / 2, H - 48, 23, '#e8e3f5', 'center', 800);
}

// ---------------------------------------------------------------- results
export function drawResults(ctx, state) {
  const { W, H, sorted, player, time } = state;
  ctx.fillStyle = 'rgba(24,12,46,0.55)';
  ctx.fillRect(0, 0, W, H);
  const won = player.place === 1;
  text(ctx, won ? 'YOU WIN!' : `FINISHED ${ORDINALS[player.place - 1].toUpperCase()}`,
    W / 2, 92, 76, won ? '#ffd166' : '#fff6ea', 'center');

  // Podium: top three karts on steps.
  const steps = [1, 0, 2];
  const stepHeights = [86, 128, 62];
  steps.forEach((placeIdx, slot) => {
    const racer = sorted[placeIdx];
    if (!racer) return;
    const cx = W / 2 + (slot - 1) * 240;
    const baseY = 392;
    const stepH = stepHeights[slot];
    ctx.fillStyle = ['#c0c8d8', '#ffd166', '#e09f6a'][slot];
    ctx.beginPath(); ctx.roundRect(cx - 96, baseY - stepH, 192, stepH, 10); ctx.fill();
    text(ctx, String(placeIdx + 1), cx, baseY - stepH / 2, 54, PALETTE.ink, 'center');
    drawKart(ctx, racer, cx, baseY - stepH - 6, slot === 1 ? 215 : 180, time, { speedFrac: 0.2 });
    text(ctx, racer.name, cx, baseY - stepH - (slot === 1 ? 196 : 168), 24, '#ffffff', 'center');
  });

  // Full classification.
  const x = W / 2 - 260, y = 428, w = 520, rowH = 30;
  plate(ctx, x, y, w, rowH * sorted.length + 16, 'rgba(29,20,48,0.8)');
  sorted.forEach((racer, i) => {
    const ry = y + 8 + i * rowH + rowH / 2;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.3)';
      ctx.beginPath(); ctx.roundRect(x + 6, ry - rowH / 2 + 1, w - 12, rowH - 2, 8); ctx.fill();
    }
    ctx.fillStyle = racer.body;
    ctx.beginPath(); ctx.arc(x + 30, ry, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}.  ${racer.name}`, x + 52, ry, 20, '#fff6ea', 'left', 800);
    text(ctx, racer.finished ? formatTime(racer.finishTime) : 'racing…', x + w - 24, ry, 19, '#9be7ff', 'right', 800);
  });

  text(ctx, 'Press ENTER or click to race again', W / 2, H - 34, 25, '#ffe9b8', 'center', 800);
}

export function drawPaused(ctx, state) {
  const { W, H } = state;
  ctx.fillStyle = 'rgba(24,12,46,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H / 2 - 30, 72, '#ffd166', 'center');
  text(ctx, 'P or ESC to resume · R to restart the race', W / 2, H / 2 + 34, 26, '#fff6ea', 'center', 800);
}
