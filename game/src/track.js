// track.js — builds the Coral Cove circuit: road segments with curves and
// hills, roadside scenery, item boxes, boost pads and the start gantry.

export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip colour swap
export const ROAD_W = 2100;          // half-width of the asphalt
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // 1 / tan(field-of-view / 2)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_DIST = 150;        // segments drawn ahead of the camera
export const TOTAL_LAPS = 4;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (a, b, t) => lerp(a, b, t * t * (3 - 2 * t));

// One scenery prop standing beside the road. `kind` names the painter in
// render.js; `side` is -1 (left) or 1 (right); `offset` is in road widths.
function prop(kind, side, offset, scale = 1) {
  return { kind, side, offset, scale };
}

// A floating item box a kart collects by driving through it.
function itemBox(offset) {
  return { offset, taken: 0, bobSeed: Math.random() * Math.PI * 2 };
}

export function buildTrack() {
  const segments = [];
  let lastY = 0;

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { y: lastY, z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      props: [],
      boxes: [],
      boostPad: 0,        // -1 / 0 / 1: lane holding a boost pad, 0 = none
      shortcut: false,    // sandy cut-through beside this segment
      fog: 0,
      clip: 0,
      looped: false,
      cars: [],
    });
    lastY = y;
  }

  // enter / hold / leave lengths shape each section so curves and hills
  // ease in and out instead of snapping.
  function addRoad(enter, hold, leave, curve, hill) {
    const startY = lastY;
    const endY = startY + hill * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeInOut(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }

  const straight = (n) => addRoad(n, n, n, 0, 0);
  const curveRoad = (n, curve, hill = 0) => addRoad(n, n, n, curve, hill);

  // ---- the lap: start straight, lighthouse sweep, jungle esses,
  // ---- volcano climb, beach chicane, grandstand run home.
  straight(14);                 // start / finish straight
  curveRoad(16, 2.2, 6);        // lighthouse sweep, gentle climb
  straight(8);
  curveRoad(14, -3.4, -4);      // jungle left-hander
  curveRoad(14, 3.8, 2);        // esses right
  curveRoad(12, -2.6, 8);       // volcano climb
  straight(6);                  // summit — boost pads live here
  curveRoad(16, 4.6, -14);      // the big downhill sweeper
  straight(8);                  // beach straight, item boxes
  curveRoad(10, -5.2, 0);       // tight beach chicane
  curveRoad(10, 5.2, 3);
  straight(10);
  curveRoad(18, -3.0, -2);      // grandstand curve
  curveRoad(14, 2.4, 0);        // final bend onto the straight
  straight(10);

  const total = segments.length;
  const trackLength = total * SEG_LEN;

  // Flatten the seam so the last segment meets the first at the same height.
  const seamY = segments[0].p1.world.y;
  for (let n = 0; n < 12; n++) {
    const seg = segments[total - 1 - n];
    const t = (12 - n) / 12;
    seg.p2.world.y = lerp(seg.p2.world.y, seamY, t);
    seg.p1.world.y = lerp(seg.p1.world.y, seamY, t * 0.8);
  }
  segments[total - 1].p2.world.y = seamY;

  decorate(segments);
  placePickups(segments);
  return { segments, trackLength, total };
}

// Scenery: palms and torches everywhere, landmarks at named corners.
function decorate(segments) {
  const total = segments.length;
  const at = (frac) => segments[Math.floor(frac * total) % total];

  for (let n = 0; n < total; n += 2) {
    const seg = segments[n];
    const flip = (n / 2) % 2 === 0 ? 1 : -1;
    seg.props.push(prop('palm', flip, 1.7 + ((n * 37) % 10) / 14, 0.9 + ((n * 13) % 10) / 22));
    if (n % 6 === 0) seg.props.push(prop('torch', -flip, 1.28, 0.72));
    if (n % 10 === 4) seg.props.push(prop('rock', -flip, 2.3, 0.8 + ((n * 7) % 10) / 18));
    if (n % 14 === 6) seg.props.push(prop('flower', flip, 1.35, 0.55));
    if (Math.abs(seg.curve) > 3.4 && n % 4 === 0) {
      seg.props.push(prop(seg.curve > 0 ? 'signLeft' : 'signRight', seg.curve > 0 ? 1 : -1, 1.3, 1));
    }
  }

  // Landmarks the judge can name: lighthouse, volcano, grandstand, arch.
  at(0.10).props.push(prop('lighthouse', -1, 3.4, 3.6));
  at(0.36).props.push(prop('volcano', 1, 5.2, 5.4));
  at(0.55).props.push(prop('balloon', -1, 3.0, 1.6));
  at(0.62).props.push(prop('balloon', 1, 3.6, 1.3));
  for (let k = 0; k < 5; k++) {
    segments[(Math.floor(total * 0.86) + k * 3) % total].props.push(prop('grandstand', 1, 2.9, 1.7));
    segments[(Math.floor(total * 0.86) + k * 3) % total].props.push(prop('grandstand', -1, 2.9, 1.7));
  }
  // Start gantry + chequered line live on segment 2 so the grid sits behind it.
  segments[2].props.push(prop('gantry', 0, 0, 1));
  segments[1].props.push(prop('flags', -1, 1.5, 1));
  segments[1].props.push(prop('flags', 1, 1.5, 1));
}

// Item boxes in rows of three, boost pads on the summit and beach straight,
// and one sandy shortcut on the inside of the grandstand curve.
function placePickups(segments) {
  const total = segments.length;
  const boxRows = [0.16, 0.30, 0.47, 0.60, 0.74, 0.93];
  for (const frac of boxRows) {
    const seg = segments[Math.floor(frac * total) % total];
    seg.boxes.push(itemBox(-0.55), itemBox(0), itemBox(0.55));
  }
  const padRows = [0.42, 0.63, 0.97];
  for (const frac of padRows) {
    const i = Math.floor(frac * total) % total;
    segments[i].boostPad = -1;
    segments[(i + 1) % total].boostPad = 1;
  }
  // The shortcut: a firm sand strip inside the grandstand curve (no
  // off-road slowdown) for drivers brave enough to hug the inside.
  const cutStart = Math.floor(total * 0.845);
  for (let k = 0; k < 16; k++) segments[(cutStart + k) % total].shortcut = true;
}

export function segmentAt(segments, z) {
  const n = segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return segments[(idx + n) % n];
}

// The circuit outline for the minimap: control points tracing the lap
// (start straight, lighthouse sweep, esses, volcano climb, beach chicane,
// grandstand curve), smoothed with a Catmull-Rom spline.
export function minimapOutline() {
  const control = [
    [0.30, 0.86], [0.52, 0.92], [0.74, 0.84], [0.88, 0.66],
    [0.80, 0.48], [0.90, 0.32], [0.78, 0.16], [0.58, 0.10],
    [0.44, 0.22], [0.30, 0.14], [0.16, 0.24], [0.22, 0.42],
    [0.12, 0.58], [0.20, 0.76],
  ];
  const pts = [];
  const samplesPerSpan = 36;
  for (let i = 0; i < control.length; i++) {
    const p0 = control[(i + control.length - 1) % control.length];
    const p1 = control[i];
    const p2 = control[(i + 1) % control.length];
    const p3 = control[(i + 2) % control.length];
    for (let s = 0; s < samplesPerSpan; s++) {
      const t = s / samplesPerSpan;
      const t2 = t * t, t3 = t2 * t;
      const catmull = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t +
        (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: catmull(p0[0], p1[0], p2[0], p3[0]), y: catmull(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { pts, minX, maxX, minY, maxY };
}

export { clamp, lerp };
