// render.js — draws the sunset island and the pseudo-3D road: sky, sea,
// road polygons, scenery props, item boxes, hazards and the karts.

import { SEG_LEN, RUMBLE, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, clamp } from './track.js';

export const PALETTE = {
  skyTop: '#2b1055', skyMid: '#b83a6e', skyLow: '#ff9e5e',
  sun: '#ffd166', sea: '#1d7a8c', seaFoam: '#b8f1e8',
  mountain: '#4a2a6e', mountainFar: '#6e3a7d',
  grassA: '#2fae72', grassB: '#279763',
  sand: '#f4d58d', rumbleA: '#ff5964', rumbleB: '#fff3e2',
  roadA: '#4b4b6b', roadB: '#454562', lane: '#ffe9b8',
  ink: '#1d1430',
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * width) / 2);
}

// ---------------------------------------------------------------- sky & sea
export function drawBackdrop(ctx, state) {
  const { W, H, time } = state;
  const horizon = H * 0.52;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, horizon + 2);

  // Striped sunset sun, drifting slowly against the steering.
  const sunX = W * 0.72 - state.skyOffset * W * 0.12;
  const sunY = horizon - H * 0.16;
  const sunR = H * 0.17;
  ctx.save();
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.clip();
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, '#ffe45e'); sunGrad.addColorStop(1, '#ff5964');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
  ctx.fillStyle = 'rgba(43,16,85,0.55)';
  for (let i = 0; i < 4; i++) ctx.fillRect(sunX - sunR, sunY + sunR * (0.25 + i * 0.2), sunR * 2, 3 + i * 2.4);
  ctx.restore();

  // Clouds: soft rounded bands at two parallax depths.
  ctx.fillStyle = 'rgba(255,205,190,0.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 331 + time * (4 + i)) % (W + 420)) - 210 - state.skyOffset * W * 0.05;
    const cy = 34 + (i % 4) * 44;
    const cw = 90 + (i % 3) * 55;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 15 + (i % 3) * 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.4, cy + 8, cw * 0.6, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far volcano island and near headland silhouettes.
  drawMountainRange(ctx, W, horizon, state.skyOffset * 0.35, PALETTE.mountainFar, 0.16);
  drawMountainRange(ctx, W, horizon, state.skyOffset * 0.7 + 0.4, PALETTE.mountain, 0.11);

  // Sea band with moving foam sparkles, then grass to the bottom.
  const seaGrad = ctx.createLinearGradient(0, horizon, 0, H);
  seaGrad.addColorStop(0, '#2a9db5'); seaGrad.addColorStop(0.25, PALETTE.sea); seaGrad.addColorStop(1, '#14586b');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, horizon, W, H - horizon);
  ctx.fillStyle = 'rgba(184,241,232,0.5)';
  for (let i = 0; i < 46; i++) {
    const fx = (i * 173 + Math.sin(time * 1.4 + i) * 22) % W;
    const fy = horizon + 6 + ((i * 47) % 60);
    ctx.fillRect(fx, fy, 16 + (i % 4) * 9, 2);
  }
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, horizon + H * 0.1, W, H);
}

function drawMountainRange(ctx, W, horizon, offset, colour, heightFrac) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  const peaks = 9;
  for (let i = 0; i <= peaks; i++) {
    const x = (i / peaks) * W;
    const sway = Math.sin(i * 2.7 + offset * 6.28) * 0.5 + 0.5;
    const y = horizon - horizon * heightFrac * (0.35 + sway * 0.85);
    ctx.lineTo(x, y);
    if (i < peaks) ctx.lineTo(x + W / peaks / 2, horizon - horizon * heightFrac * 0.22);
  }
  ctx.lineTo(W, horizon);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------- road
function renderSegment(ctx, W, seg, alt) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const r1 = p1.w / 7, r2 = p2.w / 7;
  const l1 = p1.w / 36, l2 = p2.w / 36;

  ctx.fillStyle = alt ? PALETTE.grassB : PALETTE.grassA;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);

  if (seg.shortcut) {
    // Firm sand cut-through on the inside (left) of the grandstand curve.
    polygon(ctx,
      p1.x - p1.w - r1 - p1.w * 0.85, p1.y, p1.x - p1.w - r1 * 0.2, p1.y,
      p2.x - p2.w - r2 * 0.2, p2.y, p2.x - p2.w - r2 - p2.w * 0.85, p2.y,
      alt ? '#eec97e' : PALETTE.sand);
  }

  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
    alt ? PALETTE.rumbleA : PALETTE.rumbleB);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
    alt ? PALETTE.rumbleA : PALETTE.rumbleB);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
    alt ? PALETTE.roadB : PALETTE.roadA);

  if (seg.index % RUMBLE < 2) {
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(ctx,
        p1.x + laneX * p1.w - l1, p1.y, p1.x + laneX * p1.w + l1, p1.y,
        p2.x + laneX * p2.w + l2, p2.y, p2.x + laneX * p2.w - l2, p2.y, PALETTE.lane);
    }
  }

  if (seg.boostPad !== 0) drawBoostPad(ctx, seg);
  if (seg.index === 2) drawStartLine(ctx, seg);
}

function drawBoostPad(ctx, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const cx1 = p1.x + seg.boostPad * 0.5 * p1.w;
  const cx2 = p2.x + seg.boostPad * 0.5 * p2.w;
  const w1 = p1.w * 0.34, w2 = p2.w * 0.34;
  polygon(ctx, cx1 - w1, p1.y, cx1 + w1, p1.y, cx2 + w2, p2.y, cx2 - w2, p2.y, '#173f5f');
  // Glowing chevrons pointing up the road.
  ctx.fillStyle = '#37e2ff';
  for (let i = 0; i < 2; i++) {
    const t = 0.25 + i * 0.42;
    const cx = cx1 + (cx2 - cx1) * t;
    const cy = p1.y + (p2.y - p1.y) * t;
    const w = (w1 + (w2 - w1) * t) * 0.72;
    const h = Math.max(2, (p1.y - p2.y) * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx - w, cy); ctx.lineTo(cx, cy - h); ctx.lineTo(cx + w, cy);
    ctx.lineTo(cx + w * 0.55, cy); ctx.lineTo(cx, cy - h * 0.55); ctx.lineTo(cx - w * 0.55, cy);
    ctx.closePath(); ctx.fill();
  }
}

function drawStartLine(ctx, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const cols = 10;
  for (let c = 0; c < cols; c++) {
    const t0 = -1 + (c / cols) * 2;
    const t1 = -1 + ((c + 1) / cols) * 2;
    polygon(ctx,
      p1.x + t0 * p1.w, p1.y, p1.x + t1 * p1.w, p1.y,
      p2.x + t1 * p2.w, p2.y, p2.x + t0 * p2.w, p2.y,
      c % 2 ? '#f8f4ec' : '#241a38');
  }
}

// ------------------------------------------------------------- item boxes
export function drawItemBox(ctx, x, y, size, time, seed) {
  const bob = Math.sin(time * 3.2 + seed) * size * 0.1;
  const spin = Math.abs(Math.sin(time * 2.4 + seed));
  const w = size * (0.55 + spin * 0.45);
  const h = size;
  const top = y - h + bob;
  ctx.save();
  ctx.shadowColor = 'rgba(55,226,255,0.9)';
  ctx.shadowBlur = size * 0.35;
  const grad = ctx.createLinearGradient(x - w / 2, top, x + w / 2, top + h);
  grad.addColorStop(0, '#7df9ff'); grad.addColorStop(0.5, '#37b6ff'); grad.addColorStop(1, '#7b2ff7');
  ctx.fillStyle = grad;
  roundRect(ctx, x - w / 2, top, w, h, size * 0.16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  roundRect(ctx, x - w / 2, top, w, h, size * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${size * 0.72}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', x, top + h * 0.54);
  ctx.restore();
}

// --------------------------------------------------------------- scenery
const PROP_PAINTERS = {
  palm(ctx, x, y, s, time, seed) {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.55, x + s * 0.3, y - s * 0.95);
    ctx.stroke();
    const topX = x + s * 0.3, topY = y - s * 0.95;
    ctx.strokeStyle = '#1e9e6a';
    ctx.lineWidth = Math.max(2, s * 0.055);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.08 + i * 0.14) + Math.sin(time * 1.6 + seed + i) * 0.04;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(a) * s * 0.42, topY + Math.sin(a) * s * 0.42 - s * 0.14,
        topX + Math.cos(a) * s * 0.72, topY + Math.sin(a) * s * 0.55 + s * 0.16);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath(); ctx.arc(topX - s * 0.07, topY + s * 0.05, s * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(topX + s * 0.08, topY + s * 0.07, s * 0.06, 0, Math.PI * 2); ctx.fill();
  },
  torch(ctx, x, y, s, time, seed) {
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(x - s * 0.035, y - s * 0.62, s * 0.07, s * 0.62);
    const flick = Math.sin(time * 11 + seed * 7) * s * 0.05;
    const grad = ctx.createRadialGradient(x, y - s * 0.78, 1, x, y - s * 0.78, s * 0.34);
    grad.addColorStop(0, 'rgba(255,224,130,0.95)');
    grad.addColorStop(0.45, 'rgba(255,140,66,0.75)');
    grad.addColorStop(1, 'rgba(255,89,100,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x + flick, y - s * 0.8, s * 0.2, s * 0.34, flick * 0.02, 0, Math.PI * 2);
    ctx.fill();
  },
  rock(ctx, x, y, s) {
    ctx.fillStyle = '#7d7a8c';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.5, y); ctx.lineTo(x - s * 0.3, y - s * 0.42);
    ctx.lineTo(x + s * 0.08, y - s * 0.58); ctx.lineTo(x + s * 0.46, y - s * 0.3);
    ctx.lineTo(x + s * 0.52, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y - s * 0.42); ctx.lineTo(x + s * 0.08, y - s * 0.58);
    ctx.lineTo(x + s * 0.2, y - s * 0.2); ctx.lineTo(x - s * 0.12, y - s * 0.18);
    ctx.closePath(); ctx.fill();
  },
  flower(ctx, x, y, s, time, seed) {
    ctx.strokeStyle = '#177a4c';
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * s * 0.22, y);
      ctx.lineTo(x + i * s * 0.3, y - s * 0.4); ctx.stroke();
      ctx.fillStyle = ['#ff5964', '#ffd166', '#f72585'][(i + 1 + Math.floor(seed)) % 3];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + time * 0.4;
        ctx.beginPath();
        ctx.arc(x + i * s * 0.3 + Math.cos(a) * s * 0.1, y - s * 0.46 + Math.sin(a) * s * 0.1, s * 0.085, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(x + i * s * 0.3, y - s * 0.46, s * 0.07, 0, Math.PI * 2); ctx.fill();
    }
  },
  signLeft(ctx, x, y, s) { chevronSign(ctx, x, y, s, -1); },
  signRight(ctx, x, y, s) { chevronSign(ctx, x, y, s, 1); },
  lighthouse(ctx, x, y, s, time) {
    const w = s * 0.34;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#ff5964' : '#fff6ea';
      const segH = s * 0.3;
      const taper = 1 - i * 0.07;
      ctx.fillRect(x - (w * taper) / 2, y - segH * (i + 1), w * taper, segH);
    }
    ctx.fillStyle = '#241a38';
    ctx.fillRect(x - w * 0.34, y - s * 1.72, w * 0.68, s * 0.22);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(x, y - s * 1.61, s * 0.09, 0, Math.PI * 2); ctx.fill();
    const sweep = Math.sin(time * 0.7) * 0.7;
    ctx.fillStyle = 'rgba(255,209,102,0.20)';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 1.61);
    ctx.lineTo(x + Math.cos(sweep) * s * 2.4, y - s * 1.61 + Math.sin(sweep) * s * 0.8 - s * 0.3);
    ctx.lineTo(x + Math.cos(sweep) * s * 2.4, y - s * 1.61 + Math.sin(sweep) * s * 0.8 + s * 0.3);
    ctx.closePath(); ctx.fill();
  },
  volcano(ctx, x, y, s, time) {
    ctx.fillStyle = '#5a3a6e';
    ctx.beginPath();
    ctx.moveTo(x - s * 1.1, y); ctx.lineTo(x - s * 0.22, y - s * 1.15);
    ctx.lineTo(x + s * 0.22, y - s * 1.15); ctx.lineTo(x + s * 1.1, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7b54';
    ctx.beginPath(); ctx.ellipse(x, y - s * 1.15, s * 0.23, s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,80,0.85)';
    ctx.lineWidth = Math.max(2, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.08, y - s * 1.1);
    ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.6, x - s * 0.34, y - s * 0.12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,230,0.55)';
    for (let i = 0; i < 3; i++) {
      const puffY = y - s * (1.3 + i * 0.24) - Math.sin(time + i * 2) * s * 0.03;
      ctx.beginPath(); ctx.arc(x + i * s * 0.13, puffY, s * (0.13 + i * 0.05), 0, Math.PI * 2); ctx.fill();
    }
  },
  balloon(ctx, x, y, s, time, seed) {
    const bobY = y - s * 1.5 + Math.sin(time * 0.9 + seed) * s * 0.08;
    const stripes = ['#ff5964', '#ffd166', '#12b5a5', '#4cc9f0'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = stripes[i];
      ctx.beginPath();
      ctx.ellipse(x, bobY, s * 0.42 * (1 - Math.abs(i - 1.5) * 0.18), s * 0.5, 0, Math.PI * (i / 4), Math.PI * ((i + 2) / 4));
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(36,26,56,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.18, bobY + s * 0.42); ctx.lineTo(x - s * 0.12, bobY + s * 0.72);
    ctx.moveTo(x + s * 0.18, bobY + s * 0.42); ctx.lineTo(x + s * 0.12, bobY + s * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(x - s * 0.14, bobY + s * 0.72, s * 0.28, s * 0.2);
  },
  grandstand(ctx, x, y, s, time, seed) {
    ctx.fillStyle = '#3a2a5e';
    ctx.fillRect(x - s * 0.85, y - s * 0.72, s * 1.7, s * 0.72);
    ctx.fillStyle = '#ff5964';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.95, y - s * 0.72); ctx.lineTo(x, y - s * 1.05); ctx.lineTo(x + s * 0.95, y - s * 0.72);
    ctx.closePath(); ctx.fill();
    const crowd = ['#ffd166', '#4cc9f0', '#80ed99', '#f72585', '#fff3e2', '#ff9f1c'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 12; col++) {
        const bounce = Math.abs(Math.sin(time * 5 + seed * 9 + col * 1.3 + row)) * s * 0.03;
        ctx.fillStyle = crowd[(col + row * 3) % crowd.length];
        ctx.beginPath();
        ctx.arc(x - s * 0.74 + col * s * 0.135, y - s * (0.16 + row * 0.15) - bounce, s * 0.052, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  flags(ctx, x, y, s, time, seed) {
    ctx.strokeStyle = '#e8e3d8';
    ctx.lineWidth = Math.max(2, s * 0.04);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.15); ctx.stroke();
    const wave = Math.sin(time * 6 + seed) * s * 0.06;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#241a38' : '#fff6ea';
        ctx.fillRect(x + c * s * 0.13, y - s * 1.15 + r * s * 0.13 + wave * (c / 4), s * 0.13, s * 0.13);
      }
    }
  },
  gantry(ctx, x, y, s, roadHalfW) {
    // x is the road centre; roadHalfW sizes the arch across the asphalt.
    const half = roadHalfW * 1.12;
    const top = y - s * 1.5;
    ctx.fillStyle = '#2b1b4d';
    ctx.fillRect(x - half - s * 0.09, top, s * 0.18, y - top);
    ctx.fillRect(x + half - s * 0.09, top, s * 0.18, y - top);
    const grad = ctx.createLinearGradient(x - half, top, x + half, top);
    grad.addColorStop(0, '#ff5964'); grad.addColorStop(0.5, '#ff9f1c'); grad.addColorStop(1, '#12b5a5');
    ctx.fillStyle = grad;
    roundRect(ctx, x - half, top - s * 0.42, half * 2, s * 0.46, s * 0.1);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(9, s * 0.3)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CORAL COVE', x, top - s * 0.19);
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = c % 2 ? '#241a38' : '#fff6ea';
      ctx.fillRect(x - half + (c / 12) * half * 2, top + s * 0.04, half * 2 / 12, s * 0.11);
    }
  },
};

function chevronSign(ctx, x, y, s, dir) {
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(x - s * 0.04, y - s * 0.55, s * 0.08, s * 0.55);
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, x - s * 0.42, y - s * 1.0, s * 0.84, s * 0.5, s * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#c1121f';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const cx = x + dir * (i - 0.5) * s * 0.3;
    ctx.beginPath();
    ctx.moveTo(cx - dir * s * 0.12, y - s * 0.92);
    ctx.lineTo(cx + dir * s * 0.14, y - s * 0.75);
    ctx.lineTo(cx - dir * s * 0.12, y - s * 0.58);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------- karts
// Rear three-quarter kart: spoiler, fat rear tyres, driver with helmet.
export function drawKart(ctx, racer, x, y, w, time, opts = {}) {
  const h = w * 0.78;
  const lean = (racer.steerVisual || 0) * 0.06 + (racer.drift || 0) * 0.16;
  const spinAngle = racer.spin > 0 ? (1.15 - racer.spin) * Math.PI * 2 : 0;
  const bounce = Math.abs(Math.sin(time * 22 + racer.index * 2)) * h * 0.012 * (opts.speedFrac || 0);

  ctx.save();
  ctx.translate(x, y - bounce);
  // Ground shadow stays flat while the kart leans and spins.
  ctx.fillStyle = 'rgba(20,10,40,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(lean + Math.sin(spinAngle) * 0.5);
  if (spinAngle) ctx.scale(Math.cos(spinAngle) * 0.6 + 0.4, 1);

  // Boost flames from twin exhausts.
  if (racer.boost > 0 || opts.boostFlame) {
    for (const side of [-1, 1]) {
      const flick = 0.75 + Math.random() * 0.5;
      const grad = ctx.createLinearGradient(side * w * 0.2, -h * 0.16, side * w * 0.2, h * 0.3 * flick);
      grad.addColorStop(0, '#aef7ff'); grad.addColorStop(0.4, '#37b6ff'); grad.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.13, -h * 0.14);
      ctx.lineTo(side * w * 0.27, -h * 0.14);
      ctx.lineTo(side * w * 0.2, h * 0.34 * flick);
      ctx.closePath(); ctx.fill();
    }
  }

  // Rear tyres with spinning hubs.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.4, ty = -h * 0.2, tr = w * 0.17;
    ctx.fillStyle = '#221c33';
    roundRect(ctx, tx - tr * 0.72, ty - tr, tr * 1.44, tr * 2, tr * 0.4);
    ctx.fill();
    ctx.fillStyle = '#3d3654';
    ctx.beginPath(); ctx.arc(tx, ty, tr * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = racer.trim;
    ctx.lineWidth = Math.max(1.5, w * 0.018);
    for (let spoke = 0; spoke < 3; spoke++) {
      const a = racer.wheelSpin + spoke * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(a) * tr * 0.48, ty + Math.sin(a) * tr * 0.48);
      ctx.stroke();
    }
  }

  // Body shell with a lighter top deck and side pods.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, -h * 0.08);
  bodyGrad.addColorStop(0, racer.body);
  bodyGrad.addColorStop(1, shade(racer.body, -38));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, -h * 0.1);
  ctx.quadraticCurveTo(-w * 0.46, -h * 0.48, -w * 0.3, -h * 0.56);
  ctx.lineTo(w * 0.3, -h * 0.56);
  ctx.quadraticCurveTo(w * 0.46, -h * 0.48, w * 0.44, -h * 0.1);
  ctx.quadraticCurveTo(0, h * 0.02, -w * 0.44, -h * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.5, w * 0.3, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // Number plate.
  ctx.fillStyle = '#fff6ea';
  roundRect(ctx, -w * 0.13, -h * 0.42, w * 0.26, h * 0.24, w * 0.04);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `900 ${w * 0.19}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(racer.index + 1), 0, -h * 0.29);

  // Spoiler wing on two struts.
  ctx.fillStyle = '#241a38';
  ctx.fillRect(-w * 0.3, -h * 0.78, w * 0.06, h * 0.24);
  ctx.fillRect(w * 0.24, -h * 0.78, w * 0.06, h * 0.24);
  ctx.fillStyle = shade(racer.body, -18);
  roundRect(ctx, -w * 0.5, -h * 0.9, w, h * 0.15, h * 0.06);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-w * 0.5, -h * 0.9, w, h * 0.045);

  // Driver: torso, arms to the wheel, helmet with stripe and fin.
  ctx.fillStyle = shade(racer.helmet, -25);
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.58, w * 0.2, h * 0.2, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(racer.helmet, -25);
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = 'round';
  const steerShift = (racer.steerVisual || 0) * w * 0.05;
  ctx.beginPath();
  ctx.moveTo(-w * 0.16, -h * 0.62); ctx.lineTo(-w * 0.1 + steerShift, -h * 0.5);
  ctx.moveTo(w * 0.16, -h * 0.62); ctx.lineTo(w * 0.1 + steerShift, -h * 0.5);
  ctx.stroke();
  const helmetR = w * 0.17;
  const helmetGrad = ctx.createRadialGradient(-helmetR * 0.3, -h * 0.92, helmetR * 0.2, 0, -h * 0.82, helmetR * 1.25);
  helmetGrad.addColorStop(0, shade(racer.helmet, 45));
  helmetGrad.addColorStop(1, racer.helmet);
  ctx.fillStyle = helmetGrad;
  ctx.beginPath(); ctx.arc(steerShift * 0.6, -h * 0.82, helmetR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.ellipse(steerShift * 0.6, -h * 0.82 - helmetR * 0.55, helmetR * 0.34, helmetR * 0.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(steerShift * 0.6 - helmetR * 0.42, -h * 0.82 - helmetR * 0.42, helmetR * 0.22, helmetR * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Bubble shield.
  if (racer.shield > 0) {
    const pulse = 1 + Math.sin(time * 6) * 0.03;
    ctx.strokeStyle = 'rgba(125,249,255,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.022);
    ctx.fillStyle = 'rgba(125,249,255,0.13)';
    ctx.beginPath(); ctx.arc(0, -h * 0.45, w * 0.58 * pulse, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(-w * 0.3, -h * 0.78, w * 0.06, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Name plate over rivals so the pack reads at a glance.
  if (opts.namePlate && w > 46) {
    ctx.save();
    ctx.font = `800 ${clamp(w * 0.17, 11, 19)}px "Trebuchet MS", sans-serif`;
    const tw = ctx.measureText(racer.name).width + 16;
    ctx.fillStyle = 'rgba(29,20,48,0.72)';
    roundRect(ctx, x - tw / 2, y - h * 1.32, tw, clamp(w * 0.24, 16, 26), 8);
    ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, x, y - h * 1.32 + clamp(w * 0.24, 16, 26) / 2 + 1);
    ctx.restore();
  }
}

export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amount, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((n & 0xff) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ------------------------------------------------------------ hazards
export function drawBanana(ctx, x, y, s, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(20,10,40,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.42, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = Math.max(2.5, s * 0.2);
  ctx.lineCap = 'round';
  for (const dir of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.34);
    ctx.quadraticCurveTo(dir * s * 0.34, -s * 0.3, dir * s * 0.44, -s * 0.02 + Math.sin(time * 4 + dir) * s * 0.02);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-s * 0.05, -s * 0.48, s * 0.1, s * 0.18);
  ctx.restore();
}

export function drawShell(ctx, x, y, s, time) {
  ctx.save();
  ctx.translate(x, y - s * 0.3);
  ctx.fillStyle = 'rgba(20,10,40,0.3)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.34, s * 0.4, s * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(-s * 0.14, -s * 0.18, s * 0.08, 0, 0, s * 0.5);
  grad.addColorStop(0, '#ffb3c1'); grad.addColorStop(0.55, '#ef476f'); grad.addColorStop(1, '#b5174a');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,234,0.95)';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.beginPath(); ctx.arc(0, 0, s * 0.3, time * 9, time * 9 + Math.PI * 1.5); ctx.stroke();
  ctx.fillStyle = '#fff6ea';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + time * 9;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * s * 0.46, Math.sin(a) * s * 0.46, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------- item icons
export function drawItemIcon(ctx, itemId, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (itemId === 'chili' || itemId === 'triple') {
    const count = itemId === 'triple' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const ox = (i - (count - 1) / 2) * s * 0.42;
      ctx.save();
      ctx.translate(ox, 0);
      ctx.rotate(0.5);
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.42);
      ctx.quadraticCurveTo(s * 0.34, -s * 0.1, s * 0.1, s * 0.34);
      ctx.quadraticCurveTo(0, s * 0.52, -s * 0.16, s * 0.3);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.12, 0, -s * 0.42);
      ctx.fill();
      ctx.strokeStyle = '#2a9d4f';
      ctx.lineWidth = Math.max(2.5, s * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -s * 0.42); ctx.quadraticCurveTo(s * 0.16, -s * 0.58, s * 0.34, -s * 0.56); ctx.stroke();
      ctx.restore();
    }
  } else if (itemId === 'shell') {
    drawShell(ctx, 0, s * 0.3, s * 0.95, 0.6);
  } else if (itemId === 'banana') {
    drawBanana(ctx, 0, s * 0.42, s * 1.05, 0);
  } else if (itemId === 'shield') {
    ctx.strokeStyle = '#7df9ff';
    ctx.lineWidth = Math.max(3, s * 0.1);
    ctx.fillStyle = 'rgba(125,249,255,0.25)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(-s * 0.18, -s * 0.2, s * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (itemId === 'storm') {
    ctx.fillStyle = '#5a4a7d';
    ctx.beginPath();
    ctx.ellipse(-s * 0.16, -s * 0.14, s * 0.34, s * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(s * 0.2, -s * 0.2, s * 0.3, s * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(0, -s * 0.02, s * 0.44, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(s * 0.08, s * 0.08); ctx.lineTo(-s * 0.2, s * 0.48); ctx.lineTo(s * 0.02, s * 0.48);
    ctx.lineTo(-s * 0.1, s * 0.72); ctx.lineTo(s * 0.3, s * 0.3); ctx.lineTo(s * 0.08, s * 0.3);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------- the scene
export function drawScene(ctx, state) {
  const { W, H, segments, trackLength, player, position, time } = state;
  drawBackdrop(ctx, state);

  const baseSegment = segments[Math.floor(position / SEG_LEN) % segments.length];
  const basePercent = (position % SEG_LEN) / SEG_LEN;
  const playerSegment = segments[Math.floor((position + PLAYER_OFFSET()) / SEG_LEN) % segments.length];
  const playerPercent = ((position + PLAYER_OFFSET()) % SEG_LEN) / SEG_LEN;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.min(1, Math.pow(n / DRAW_DIST, 2.2) * 1.15);
    seg.clip = maxY;
    const camZ = position - (seg.looped ? trackLength : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAM_H, camZ, W, H);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAM_H, camZ, W, H);
    x += dx;
    dx += seg.curve;
    seg.p1.screen.y += shakeY;
    seg.p2.screen.y += shakeY;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, W, seg, Math.floor(seg.index / RUMBLE) % 2 === 0);
    if (seg.fog > 0.03) {
      ctx.fillStyle = `rgba(255,158,94,${(seg.fog * 0.55).toFixed(3)})`;
      ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
    }
    maxY = seg.p1.screen.y;
  }

  // Painters' order: farthest segment first so karts overlap correctly.
  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    const scale = seg.p1.screen.scale;
    if (seg.p1.camera.z <= CAM_DEPTH) continue;

    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      const bx = seg.p1.screen.x + scale * box.offset * ROAD_W * W / 2;
      const size = clamp(seg.p1.screen.w * 0.24, 4, 130);
      if (seg.p1.screen.y - size > seg.clip + size) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      drawItemBox(ctx, bx, seg.p1.screen.y - size * 0.55, size, time, box.bobSeed);
      ctx.restore();
    }

    for (const hazard of seg.hazards || []) {
      const hx = seg.p1.screen.x + scale * hazard.x * ROAD_W * W / 2;
      const size = clamp(seg.p1.screen.w * 0.3, 4, 150);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      if (hazard.kind === 'banana') drawBanana(ctx, hx, seg.p1.screen.y, size, time);
      else drawShell(ctx, hx, seg.p1.screen.y, size, time);
      ctx.restore();
    }

    for (const prop of seg.props) {
      const painter = PROP_PAINTERS[prop.kind];
      if (!painter) continue;
      const destX = seg.p1.screen.x + scale * prop.side * prop.offset * ROAD_W * W / 2;
      const size = seg.p1.screen.w * 0.52 * prop.scale;
      if (size < 3) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      if (prop.kind === 'gantry') painter(ctx, seg.p1.screen.x, seg.p1.screen.y, size, seg.p1.screen.w);
      else painter(ctx, destX, seg.p1.screen.y, size, time, seg.index * 0.37);
      ctx.restore();
    }

    for (const rival of seg.cars) {
      const percent = ((rival.z % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
      const spriteScale = seg.p1.screen.scale + (seg.p2.screen.scale - seg.p1.screen.scale) * percent;
      const destX = seg.p1.screen.x + (seg.p2.screen.x - seg.p1.screen.x) * percent +
        spriteScale * rival.x * ROAD_W * W / 2;
      const destY = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * percent;
      const kartW = clamp(spriteScale * ROAD_W * W / 2 * 0.31, 6, 360);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip + kartW * 0.2); ctx.clip();
      drawKart(ctx, rival, destX, destY, kartW, time, { namePlate: true, speedFrac: rival.speed / state.maxSpeed });
      ctx.restore();
    }
  }

  drawParticles(ctx, state.particles);
}

function PLAYER_OFFSET() {
  return CAM_H * CAM_DEPTH;
}

// Screen-space particles: drift sparks, boost streaks, confetti, splashes.
export function spawnParticle(particles, p) {
  if (particles.length > 420) particles.splice(0, particles.length - 420);
  particles.push({ life: 0, maxLife: 0.6, grav: 0, size: 4, colour: '#ffd166', ...p });
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.grav || 0) * dt;
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const t = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, t);
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 7 + (p.seed || 0));
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
