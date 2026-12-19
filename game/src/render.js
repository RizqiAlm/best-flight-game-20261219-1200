// SENJA RUNWAY renderer: a hand-rolled perspective painter.
// Golden-hour sky, terraced paddies in stepped bands, a red mail plane
// in chase view, lit instruments and one huge gold ring on the horizon.

import { heightAt, terrainColor, HOUSES, PALMS, BOATS, RUNWAY, VOLCANO, compassName } from './world.js';
import { MISSIONS, missionHint } from './missions.js';

const HORIZON = [246, 150, 92];
const SUN_HEADING = -0.96; // west-northwest, where the day is ending

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function css(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Camera basis from the plane's heading; pitch only tilts the horizon,
// which keeps the ground painter stable and the sprite does the acting.
export function makeCamera(state, W, H) {
  const p = state.plane;
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  const rx = fz;
  const rz = -fx;
  const back = state.view === 'cockpit' ? 2 : 34;
  const lift = state.view === 'cockpit' ? 2.2 : 11;
  return {
    x: p.x - fx * back,
    y: p.y + lift,
    z: p.z - fz * back,
    fx, fz, rx, rz,
    f: H * 0.92,
    cx: W / 2,
    horizonY: H * 0.455 + p.pitch * H * 0.55,
    W, H,
  };
}

export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dz = z - cam.z;
  const cz = dx * cam.fx + dz * cam.fz;
  const cx = dx * cam.rx + dz * cam.rz;
  if (cz < 4) return null;
  return {
    x: cam.cx + (cx / cz) * cam.f,
    y: cam.horizonY - ((y - cam.y) / cz) * cam.f,
    z: cz,
    scale: cam.f / cz,
  };
}

function drawSky(ctx, cam, state) {
  const { W, H } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, cam.horizonY + H * 0.12);
  grad.addColorStop(0, '#2b2350');
  grad.addColorStop(0.34, '#6d2a5e');
  grad.addColorStop(0.58, '#c94b63');
  grad.addColorStop(0.8, '#f07f4a');
  grad.addColorStop(1, '#ffb45e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Early stars in the violet band.
  ctx.fillStyle = 'rgba(255,240,210,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = hash2(i, 7) * W;
    const sy = hash2(i, 13) * H * 0.2;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(state.t * 1.4 + i));
    ctx.globalAlpha = tw * (1 - sy / (H * 0.22));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun: a huge disc sinking toward the sea.
  let rel = SUN_HEADING - state.plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = cam.cx + Math.tan(rel) * cam.f;
  const sunY = cam.horizonY - H * 0.045;
  const sunR = H * 0.205;
  if (sunX > -sunR * 2 && sunX < W + sunR * 2) {
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.1);
    glow.addColorStop(0, 'rgba(255,190,90,0.75)');
    glow.addColorStop(0.4, 'rgba(255,130,70,0.32)');
    glow.addColorStop(1, 'rgba(255,110,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - sunR * 3.2, sunY - sunR * 3.2, sunR * 6.4, sunR * 6.4);
    const disc = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    disc.addColorStop(0, '#ffe9a8');
    disc.addColorStop(0.55, '#ffb45e');
    disc.addColorStop(1, '#ff7a45');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    // Thin cloud bands slice the disc, the classic dusk postcard.
    ctx.fillStyle = 'rgba(109,42,94,0.55)';
    for (let i = 0; i < 4; i++) {
      const by = sunY + sunR * (0.08 + i * 0.24);
      const bw = sunR * (1.7 - i * 0.18);
      roundRect(ctx, sunX - bw / 2, by, bw, 5 + i * 3, 6);
      ctx.fill();
    }
  }

  // Layered cloud silhouettes with lit bellies.
  for (let i = 0; i < 14; i++) {
    const az = hash2(i, 31) * Math.PI * 2;
    let r = az - state.plane.heading;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    if (Math.abs(r) > 1.25) continue;
    const cxp = cam.cx + Math.tan(r) * cam.f;
    const cyp = cam.horizonY - H * (0.1 + hash2(i, 41) * 0.34);
    const cw = W * (0.13 + hash2(i, 53) * 0.22);
    const ch = 12 + hash2(i, 67) * 20;
    ctx.fillStyle = 'rgba(255,150,90,0.42)';
    cloudPuff(ctx, cxp, cyp + ch * 0.55, cw * 0.96, ch * 0.8);
    ctx.fillStyle = 'rgba(80,36,88,0.82)';
    cloudPuff(ctx, cxp, cyp, cw, ch);
  }

  // Birds heading home across the sun.
  ctx.strokeStyle = 'rgba(40,22,52,0.9)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 7; i++) {
    const bx = ((hash2(i, 71) * W + state.t * (14 + i * 3)) % (W + 120)) - 60;
    const by = H * 0.16 + hash2(i, 83) * H * 0.16 + Math.sin(state.t * 2 + i) * 4;
    const flap = Math.sin(state.t * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap);
    ctx.stroke();
  }
}

function cloudPuff(ctx, x, y, w, h) {
  // Overlapping round puffs with a flat-ish base: a cloud, not a saucer.
  const puffs = [
    [-0.36, 0.18, 0.2], [-0.18, -0.12, 0.26], [0.02, -0.3, 0.3],
    [0.22, -0.14, 0.25], [0.38, 0.14, 0.19], [0, 0.22, 0.34],
  ];
  ctx.beginPath();
  for (const [ox, oy, r] of puffs) {
    ctx.moveTo(x + ox * w + r * w * 0.62, y + oy * h * 2.2);
    ctx.ellipse(x + ox * w, y + oy * h * 2.2, r * w * 0.62, r * h * 2.6, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawVolcanoSilhouette(ctx, cam, state) {
  const base = project(cam, VOLCANO.x, 0, VOLCANO.z);
  if (!base || base.z > 9000) return;
  const peak = project(cam, VOLCANO.x, VOLCANO.height, VOLCANO.z);
  const halfW = VOLCANO.radius * base.scale;
  const grad = ctx.createLinearGradient(0, peak.y, 0, base.y);
  grad.addColorStop(0, '#7d5a86');
  grad.addColorStop(0.45, '#5d4068');
  grad.addColorStop(1, '#46304f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - halfW, base.y);
  ctx.quadraticCurveTo(base.x - halfW * 0.34, peak.y + (base.y - peak.y) * 0.24, peak.x - halfW * 0.09, peak.y);
  ctx.lineTo(peak.x + halfW * 0.09, peak.y);
  ctx.quadraticCurveTo(base.x + halfW * 0.34, peak.y + (base.y - peak.y) * 0.24, base.x + halfW, base.y);
  ctx.closePath();
  ctx.fill();
  // Ash cap catching the last light, and a lazy smoke plume.
  ctx.fillStyle = 'rgba(255,190,140,0.85)';
  ctx.beginPath();
  ctx.moveTo(peak.x - halfW * 0.09, peak.y);
  ctx.lineTo(peak.x + halfW * 0.09, peak.y);
  ctx.lineTo(peak.x + halfW * 0.045, peak.y + (base.y - peak.y) * 0.09);
  ctx.lineTo(peak.x - halfW * 0.045, peak.y + (base.y - peak.y) * 0.09);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    const drift = ((state.t * 0.05 + i / 6) % 1);
    const px = peak.x + drift * halfW * 0.5;
    const py = peak.y - drift * (base.y - peak.y) * 0.34;
    ctx.fillStyle = `rgba(240,200,190,${0.34 * (1 - drift)})`;
    ctx.beginPath();
    ctx.ellipse(px, py, halfW * (0.05 + drift * 0.1), halfW * (0.025 + drift * 0.045), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGround(ctx, cam, state) {
  const rows = 66;
  const cols = 62;
  const dists = [];
  for (let i = 0; i <= rows; i++) dists.push(20 * Math.pow(1.108, i));
  // Cache projected grid points row by row, far rows first.
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const d = dists[r];
    const rowPts = [];
    for (let c = 0; c <= cols; c++) {
      const lat = (c / cols - 0.5) * 2 * d * 1.28;
      const wx = cam.x + cam.fx * d + cam.rx * lat;
      const wz = cam.z + cam.fz * d + cam.rz * lat;
      const wy = heightAt(wx, wz);
      rowPts.push({ wx, wz, wy, p: project(cam, wx, wy, wz) });
    }
    grid.push(rowPts);
  }
  for (let r = rows - 1; r >= 0; r--) {
    const d = dists[r];
    const fog = Math.min(1, Math.pow(d / 3300, 1.15));
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const e = grid[r + 1][c + 1];
      const g = grid[r + 1][c];
      if (!a.p || !b.p || !e.p || !g.p) continue;
      const mx = (a.wx + e.wx) / 2;
      const mz = (a.wz + e.wz) / 2;
      const mh = (a.wy + e.wy) / 2;
      let col = terrainColor(mx, mz, mh);
      // Per-paddy variation so near fields read as crops, not checkerboard.
      const vary = 0.9 + hash2(Math.floor(mx / 90), Math.floor(mz / 90)) * 0.2;
      col = [col[0] * vary, col[1] * vary, col[2] * vary];
      // Terrace risers shade darker than paddy tops.
      const slope = Math.abs(g.wy - a.wy);
      if (slope > 3.2) col = mix(col, [52, 74, 48], Math.min(0.55, slope / 26));
      // Sun glitter on water.
      if (col[2] > 110 && col[0] < 60) {
        const glint = hash2(Math.floor(mx / 60), Math.floor(mz / 60) + Math.floor(state.t * 2));
        if (glint > 0.86) col = mix(col, [255, 190, 110], 0.55);
      }
      col = mix(col, HORIZON, fog * 0.92);
      ctx.fillStyle = css(col);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.lineTo(g.p.x, g.p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawHouse(ctx, cam, house) {
  const groundY = heightAt(house.x, house.z);
  const base = project(cam, house.x, groundY, house.z);
  if (!base || base.z > 2600) return;
  const s = base.scale;
  const w = house.w * s;
  const h = house.h * s;
  if (w < 2) return;
  // Stilts and walls.
  ctx.fillStyle = house.wall;
  ctx.fillRect(base.x - w / 2, base.y - h, w, h * 0.82);
  ctx.strokeStyle = 'rgba(70,45,30,0.8)';
  ctx.lineWidth = Math.max(1, s * 0.7);
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.38, base.y);
  ctx.lineTo(base.x - w * 0.38, base.y - h * 0.2);
  ctx.moveTo(base.x + w * 0.38, base.y);
  ctx.lineTo(base.x + w * 0.38, base.y - h * 0.2);
  ctx.stroke();
  // Pitched roof, warm side toward the sun.
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.68, base.y - h * 0.78);
  ctx.lineTo(base.x, base.y - h * 1.42);
  ctx.lineTo(base.x + w * 0.68, base.y - h * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,100,0.35)';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.68, base.y - h * 0.78);
  ctx.lineTo(base.x, base.y - h * 1.42);
  ctx.lineTo(base.x, base.y - h * 0.78);
  ctx.closePath();
  ctx.fill();
  // Lamplit window: the village is settling in for the night.
  if (house.lit && w > 5) {
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(base.x - w * 0.14, base.y - h * 0.62, w * 0.28, h * 0.3);
  }
}

function drawPalm(ctx, cam, palm, state) {
  const groundY = heightAt(palm.x, palm.z);
  const base = project(cam, palm.x, groundY, palm.z);
  if (!base || base.z > 2200) return;
  const s = base.scale;
  const h = palm.h * s;
  if (h < 4) return;
  const sway = Math.sin(state.t * 1.3 + palm.x * 0.01) * h * 0.03;
  const topX = base.x + palm.lean * h + sway;
  const topY = base.y - h;
  ctx.strokeStyle = '#5d4230';
  ctx.lineWidth = Math.max(1.2, s * 1.1);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(base.x + palm.lean * h * 0.4, base.y - h * 0.55, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = '#2e6b3e';
  ctx.lineWidth = Math.max(1.1, s * 0.85);
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + palm.x;
    const len = h * 0.42;
    const ex = topX + Math.cos(ang) * len;
    const ey = topY + Math.abs(Math.sin(ang)) * len * 0.34 - len * 0.16;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(ang) * len * 0.55, topY - len * 0.24, ex, ey);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.arc(topX, topY + 2, Math.max(1.4, s * 1.2), 0, Math.PI * 2);
  ctx.fill();
}

function drawBoat(ctx, cam, boat, state) {
  const base = project(cam, boat.x, 0, boat.z);
  if (!base || base.z > 3200) return;
  const s = base.scale;
  const w = 34 * s;
  if (w < 3) return;
  const bob = Math.sin(state.t * 1.6 + boat.x) * s * 1.2;
  ctx.fillStyle = boat.hull;
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2, base.y + bob);
  ctx.lineTo(base.x + w / 2, base.y + bob);
  ctx.lineTo(base.x + w * 0.32, base.y + bob + 7 * s);
  ctx.lineTo(base.x - w * 0.32, base.y + bob + 7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4a3423';
  ctx.lineWidth = Math.max(1, s);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y + bob);
  ctx.lineTo(base.x, base.y + bob - 30 * s);
  ctx.stroke();
  ctx.fillStyle = 'rgba(250,238,214,0.92)';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y + bob - 30 * s);
  ctx.lineTo(base.x + 17 * s, base.y + bob - 3 * s);
  ctx.lineTo(base.x, base.y + bob - 3 * s);
  ctx.closePath();
  ctx.fill();
}

function drawRunwayLamps(ctx, cam, state) {
  for (let i = 0; i <= 10; i++) {
    const z = RUNWAY.z - RUNWAY.length / 2 + (i / 10) * RUNWAY.length;
    for (const side of [-1, 1]) {
      const x = RUNWAY.x + side * (RUNWAY.width / 2 + 5);
      const p = project(cam, x, heightAt(x, z) + 2.5, z);
      if (!p || p.z > 3000) continue;
      const pulse = 0.75 + 0.25 * Math.sin(state.t * 4 + i);
      const r = Math.min(5, Math.max(1.6, 2.6 * p.scale)) * pulse;
      const glowR = Math.min(30, r * 4);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
      glow.addColorStop(0, 'rgba(255,205,110,0.95)');
      glow.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe6b0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Windsock by the threshold.
  const wx = RUNWAY.x + 44;
  const wz = RUNWAY.z - RUNWAY.length / 2 + 30;
  const poleBase = project(cam, wx, heightAt(wx, wz), wz);
  const poleTop = project(cam, wx, heightAt(wx, wz) + 17, wz);
  if (poleBase && poleTop && poleBase.z < 2400) {
    ctx.strokeStyle = '#e8dcc4';
    ctx.lineWidth = Math.max(1.2, poleBase.scale);
    ctx.beginPath();
    ctx.moveTo(poleBase.x, poleBase.y);
    ctx.lineTo(poleTop.x, poleTop.y);
    ctx.stroke();
    const flap = Math.sin(state.t * 6) * 3 * poleBase.scale;
    ctx.fillStyle = '#e8603c';
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + 15 * poleBase.scale, poleTop.y + 2 * poleBase.scale + flap);
    ctx.lineTo(poleTop.x, poleTop.y + 5 * poleBase.scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawObjects(ctx, cam, state) {
  const items = [];
  for (const house of HOUSES) items.push({ kind: 'house', o: house });
  for (const palm of PALMS) items.push({ kind: 'palm', o: palm });
  for (const boat of BOATS) items.push({ kind: 'boat', o: boat });
  for (const item of items) {
    const dx = item.o.x - cam.x;
    const dz = item.o.z - cam.z;
    item.d = dx * cam.fx + dz * cam.fz;
  }
  items.sort((a, b) => b.d - a.d);
  for (const item of items) {
    if (item.d < 12 || item.d > 3400) continue;
    if (item.kind === 'house') drawHouse(ctx, cam, item.o);
    else if (item.kind === 'palm') drawPalm(ctx, cam, item.o, state);
    else drawBoat(ctx, cam, item.o, state);
  }
  drawRunwayLamps(ctx, cam, state);
}

function drawMissionTarget(ctx, cam, state) {
  const mission = MISSIONS[state.missionIndex];
  if (!mission || state.mode === 'win') return;
  const pulse = 1 + Math.sin(state.t * 3.2) * 0.035;

  if (mission.kind === 'ring') {
    const c = project(cam, mission.x, mission.y, mission.z);
    if (!c) return;
    const r = Math.max(10, mission.radius * c.scale) * pulse;
    // Light pillar so the ring reads from kilometres away.
    const foot = project(cam, mission.x, heightAt(mission.x, mission.z), mission.z);
    if (foot && c.z > 500) {
      const grad = ctx.createLinearGradient(0, c.y, 0, foot.y);
      grad.addColorStop(0, 'rgba(255,205,90,0.4)');
      grad.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(c.x - Math.max(2, r * 0.05), c.y, Math.max(4, r * 0.1), foot.y - c.y);
    }
    const glow = ctx.createRadialGradient(c.x, c.y, r * 0.55, c.x, c.y, r * 1.5);
    glow.addColorStop(0, 'rgba(255,210,90,0)');
    glow.addColorStop(0.72, 'rgba(255,200,80,0.4)');
    glow.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(4, r * 0.085);
    ctx.strokeStyle = '#8a5a14';
    ctx.beginPath();
    ctx.arc(c.x, c.y + ctx.lineWidth * 0.35, r, 0, Math.PI * 2);
    ctx.stroke();
    const ringGrad = ctx.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r);
    ringGrad.addColorStop(0, '#ffe9a0');
    ringGrad.addColorStop(0.5, '#f5b93e');
    ringGrad.addColorStop(1, '#d98a1e');
    ctx.strokeStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.6, r * 0.028);
    ctx.strokeStyle = 'rgba(255,250,220,0.95)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, r - Math.max(3, r * 0.05), Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();
    // Orbiting sparkles.
    for (let i = 0; i < 8; i++) {
      const a = state.t * 1.7 + (i / 8) * Math.PI * 2;
      ctx.fillStyle = 'rgba(255,236,170,0.95)';
      ctx.beginPath();
      ctx.arc(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, Math.max(1.8, r * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Drop and landing targets: a painted circle on the ground with a flag.
  const gy = mission.kind === 'land' ? 14 : heightAt(mission.x, mission.z);
  const c = project(cam, mission.x, gy + 1, mission.z);
  if (!c) return;
  const r = Math.max(12, mission.radius * c.scale) * pulse;
  ctx.fillStyle = 'rgba(255,205,90,0.2)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.05);
  ctx.strokeStyle = '#ffd25e';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, r * 0.55, r * 0.19, 0, 0, Math.PI * 2);
  ctx.stroke();
  const flagTop = project(cam, mission.x, gy + 34, mission.z);
  if (flagTop) {
    ctx.strokeStyle = '#f4ead2';
    ctx.lineWidth = Math.max(1.6, c.scale * 1.4);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(flagTop.x, flagTop.y);
    ctx.stroke();
    ctx.fillStyle = '#e8603c';
    const fw = Math.max(14, 26 * c.scale);
    ctx.beginPath();
    ctx.moveTo(flagTop.x, flagTop.y);
    ctx.lineTo(flagTop.x + fw, flagTop.y + fw * 0.22 + Math.sin(state.t * 7) * 2);
    ctx.lineTo(flagTop.x, flagTop.y + fw * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  // Beacon pillar.
  if (c.z > 450) {
    const top = project(cam, mission.x, gy + 260, mission.z);
    if (top) {
      const grad = ctx.createLinearGradient(0, top.y, 0, c.y);
      grad.addColorStop(0, 'rgba(255,205,90,0)');
      grad.addColorStop(1, 'rgba(255,205,90,0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(c.x - 3, top.y, 6, c.y - top.y);
    }
  }
}

function drawParcel(ctx, cam, state) {
  const parcel = state.parcel;
  if (!parcel.active) return;
  const p = project(cam, parcel.x, parcel.y, parcel.z);
  if (!p) return;
  const s = Math.max(3, 5.5 * p.scale);
  // Little parachute canopy.
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(p.x, p.y - s * 1.7, s * 1.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,30,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(p.x - s * 1.5, p.y - s * 1.7);
  ctx.lineTo(p.x, p.y);
  ctx.moveTo(p.x + s * 1.5, p.y - s * 1.7);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.fillStyle = '#a86a34';
  ctx.fillRect(p.x - s * 0.55, p.y, s * 1.1, s * 0.9);
  ctx.fillStyle = '#e8603c';
  ctx.fillRect(p.x - s * 0.55, p.y + s * 0.36, s * 1.1, s * 0.18);
}

// The mail plane from behind and above: cream wings with red tips,
// a teal glass canopy, tail feathers and a blurred prop disc up front.
export function drawPlaneChase(ctx, W, H, state) {
  const p = state.plane;
  const cx = W / 2;
  const cy = H * 0.635 + Math.sin(state.t * 2.1) * 3;
  const span = Math.min(W * 0.34, 430);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.82);
  const squash = 1 - Math.abs(p.pitch) * 0.35;
  ctx.scale(1, squash);

  // Soft shadow of the plane on the dusk haze below.
  ctx.fillStyle = 'rgba(40,20,50,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, span * 0.24, span * 0.42, span * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  const wingY = -span * 0.02;
  const chord = span * 0.115;
  // Main wing, swept slightly back, cream with red tips and sun stripes.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, wingY - chord, 0, wingY + chord);
    grad.addColorStop(0, '#fdf3da');
    grad.addColorStop(0.55, '#f3ddae');
    grad.addColorStop(1, '#d9b87e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.035, wingY - chord * 0.72);
    ctx.lineTo(side * span * 0.5, wingY + chord * 0.1);
    ctx.quadraticCurveTo(side * span * 0.515, wingY + chord * 0.42, side * span * 0.485, wingY + chord * 0.62);
    ctx.lineTo(side * span * 0.035, wingY + chord * 0.95);
    ctx.closePath();
    ctx.fill();
    // Red tip cap.
    ctx.fillStyle = '#c93b2a';
    ctx.beginPath();
    ctx.moveTo(side * span * 0.405, wingY - chord * 0.02);
    ctx.lineTo(side * span * 0.5, wingY + chord * 0.1);
    ctx.quadraticCurveTo(side * span * 0.515, wingY + chord * 0.42, side * span * 0.485, wingY + chord * 0.62);
    ctx.lineTo(side * span * 0.4, wingY + chord * 0.72);
    ctx.closePath();
    ctx.fill();
    // Roundel.
    ctx.fillStyle = '#1f6f73';
    ctx.beginPath();
    ctx.ellipse(side * span * 0.3, wingY + chord * 0.34, span * 0.038, span * 0.02, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd25e';
    ctx.beginPath();
    ctx.ellipse(side * span * 0.3, wingY + chord * 0.34, span * 0.018, span * 0.0095, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
    // Wing struts down to the fuselage.
    ctx.strokeStyle = 'rgba(90,55,35,0.85)';
    ctx.lineWidth = Math.max(2, span * 0.008);
    ctx.beginPath();
    ctx.moveTo(side * span * 0.2, wingY + chord * 0.55);
    ctx.lineTo(side * span * 0.045, wingY + chord * 1.5);
    ctx.stroke();
    // Navigation lights: red left, green right, blinking strobe.
    const blink = Math.sin(state.t * 5.2) > 0.72;
    ctx.fillStyle = side < 0 ? '#ff5040' : '#3fe08a';
    ctx.beginPath();
    ctx.arc(side * span * 0.495, wingY + chord * 0.36, Math.max(3, span * 0.011), 0, Math.PI * 2);
    ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(side * span * 0.495, wingY + chord * 0.36, Math.max(5, span * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fuselage: a tapered red teardrop from nose to tail.
  const fusGrad = ctx.createLinearGradient(-span * 0.06, 0, span * 0.06, 0);
  fusGrad.addColorStop(0, '#8f2418');
  fusGrad.addColorStop(0.38, '#d94a30');
  fusGrad.addColorStop(0.62, '#e8603c');
  fusGrad.addColorStop(1, '#8f2418');
  ctx.fillStyle = fusGrad;
  ctx.beginPath();
  ctx.moveTo(0, -span * 0.21);
  ctx.bezierCurveTo(span * 0.052, -span * 0.16, span * 0.058, -span * 0.02, span * 0.04, span * 0.1);
  ctx.bezierCurveTo(span * 0.026, span * 0.19, span * 0.014, span * 0.26, 0, span * 0.3);
  ctx.bezierCurveTo(-span * 0.014, span * 0.26, -span * 0.026, span * 0.19, -span * 0.04, span * 0.1);
  ctx.bezierCurveTo(-span * 0.058, -span * 0.02, -span * 0.052, -span * 0.16, 0, -span * 0.21);
  ctx.closePath();
  ctx.fill();
  // Cream cheatline.
  ctx.strokeStyle = 'rgba(253,243,218,0.9)';
  ctx.lineWidth = Math.max(2, span * 0.009);
  ctx.beginPath();
  ctx.moveTo(-span * 0.045, -span * 0.05);
  ctx.quadraticCurveTo(0, -span * 0.015, span * 0.045, -span * 0.05);
  ctx.stroke();

  // Glass canopy with the pilot's silhouette and a sunset glint.
  const canopy = ctx.createLinearGradient(0, -span * 0.13, 0, span * 0.02);
  canopy.addColorStop(0, '#bfe8e2');
  canopy.addColorStop(0.45, '#2e7f86');
  canopy.addColorStop(1, '#17454e');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -span * 0.055, span * 0.036, span * 0.078, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,30,44,0.85)';
  ctx.beginPath();
  ctx.arc(0, -span * 0.035, span * 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,220,160,0.85)';
  ctx.beginPath();
  ctx.ellipse(-span * 0.014, -span * 0.1, span * 0.009, span * 0.028, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,48,0.9)';
  ctx.lineWidth = Math.max(1.6, span * 0.006);
  ctx.beginPath();
  ctx.ellipse(0, -span * 0.055, span * 0.036, span * 0.078, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-span * 0.036, -span * 0.055);
  ctx.lineTo(span * 0.036, -span * 0.055);
  ctx.stroke();

  // Engine cowling and the blurred prop disc at the nose.
  ctx.fillStyle = '#7e1f14';
  ctx.beginPath();
  ctx.ellipse(0, -span * 0.185, span * 0.04, span * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(240,225,200,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, -span * 0.215, span * 0.115, span * 0.028, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,240,215,0.4)';
  ctx.lineWidth = Math.max(2, span * 0.007);
  const propAng = state.t * 46;
  for (let i = 0; i < 2; i++) {
    const a = propAng + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * span * 0.02, -span * 0.215 + Math.sin(a) * span * 0.006);
    ctx.lineTo(Math.cos(a) * span * 0.115, -span * 0.215 + Math.sin(a) * span * 0.026);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd25e';
  ctx.beginPath();
  ctx.arc(0, -span * 0.215, span * 0.014, 0, Math.PI * 2);
  ctx.fill();

  // Tail feathers: horizontal stabiliser and striped fin closest to camera.
  const tailY = span * 0.255;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#f3ddae';
    ctx.beginPath();
    ctx.moveTo(side * span * 0.012, tailY - span * 0.018);
    ctx.lineTo(side * span * 0.165, tailY + span * 0.012);
    ctx.quadraticCurveTo(side * span * 0.17, tailY + span * 0.04, side * span * 0.15, tailY + span * 0.045);
    ctx.lineTo(side * span * 0.012, tailY + span * 0.038);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c93b2a';
    ctx.beginPath();
    ctx.moveTo(side * span * 0.125, tailY + span * 0.004);
    ctx.lineTo(side * span * 0.165, tailY + span * 0.012);
    ctx.quadraticCurveTo(side * span * 0.17, tailY + span * 0.04, side * span * 0.15, tailY + span * 0.045);
    ctx.lineTo(side * span * 0.122, tailY + span * 0.04);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#c93b2a';
  ctx.beginPath();
  ctx.moveTo(0, span * 0.13);
  ctx.quadraticCurveTo(span * 0.03, span * 0.2, span * 0.016, span * 0.3);
  ctx.lineTo(-span * 0.016, span * 0.3);
  ctx.quadraticCurveTo(-span * 0.03, span * 0.2, 0, span * 0.13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fdf3da';
  ctx.font = `700 ${Math.max(11, span * 0.034)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('S', 0, span * 0.245);

  // Fixed landing gear with spats, down for the whole mail run.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#4a3423';
    ctx.lineWidth = Math.max(2.4, span * 0.01);
    ctx.beginPath();
    ctx.moveTo(side * span * 0.035, span * 0.045);
    ctx.lineTo(side * span * 0.085, span * 0.13);
    ctx.stroke();
    ctx.fillStyle = '#2b2b33';
    ctx.beginPath();
    ctx.ellipse(side * span * 0.088, span * 0.145, span * 0.02, span * 0.032, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c93b2a';
    ctx.beginPath();
    ctx.ellipse(side * span * 0.088, span * 0.128, span * 0.021, span * 0.02, 0, Math.PI, 0);
    ctx.fill();
  }

  // Exhaust wisps trailing into the dusk.
  for (let i = 0; i < 5; i++) {
    const drift = ((state.t * 0.9 + i / 5) % 1);
    ctx.fillStyle = `rgba(250,230,210,${0.16 * (1 - drift)})`;
    ctx.beginPath();
    ctx.ellipse(
      span * 0.05 + Math.sin(drift * 9 + i) * span * 0.012,
      span * 0.02 + drift * span * 0.3,
      span * (0.012 + drift * 0.03),
      span * (0.008 + drift * 0.02),
      0, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

function gauge(ctx, x, y, r, value, min, max, label, unit) {
  ctx.fillStyle = '#12262b';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = '#f4e3bb';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const na = Math.PI * 0.75 + t * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb45e';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#f4e3bb';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 ${Math.max(10, r * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = `${Math.max(9, r * 0.2)}px Georgia, serif`;
  ctx.fillStyle = '#ffb45e';
  ctx.fillText(unit, x, y + r * 0.74);
}

// Cockpit view: a wooden dash, brass-rimmed gauges lit amber,
// windshield pillars and the mail sack riding beside you.
export function drawCockpit(ctx, W, H, state) {
  const p = state.plane;
  const dashY = H * 0.66;
  // Windshield pillars and top frame.
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W * 0.16, 0);
  ctx.lineTo(W * 0.3, dashY);
  ctx.lineTo(0, dashY + H * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W * 0.84, 0);
  ctx.lineTo(W * 0.7, dashY);
  ctx.lineTo(W, dashY + H * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.045);
  ctx.fillRect(W * 0.496, 0, W * 0.008, dashY * 0.92);
  // Glass glints.
  ctx.fillStyle = 'rgba(255,220,170,0.1)';
  ctx.beginPath();
  ctx.moveTo(W * 0.2, H * 0.05);
  ctx.lineTo(W * 0.42, H * 0.05);
  ctx.lineTo(W * 0.3, dashY);
  ctx.lineTo(W * 0.16, dashY);
  ctx.closePath();
  ctx.fill();

  // Prop disc sweeping the nose.
  ctx.fillStyle = 'rgba(240,225,200,0.13)';
  ctx.beginPath();
  ctx.ellipse(W / 2, dashY - H * 0.015, W * 0.17, H * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7e1f14';
  ctx.beginPath();
  ctx.ellipse(W / 2, dashY + H * 0.01, W * 0.075, H * 0.045, 0, Math.PI, 0);
  ctx.fill();

  // Dashboard: dark wood with a brass edge.
  const wood = ctx.createLinearGradient(0, dashY, 0, H);
  wood.addColorStop(0, '#5a3822');
  wood.addColorStop(0.5, '#41260f');
  wood.addColorStop(1, '#2c1808');
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W / 2, dashY - H * 0.045, W, dashY + H * 0.05);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W / 2, dashY - H * 0.045, W, dashY + H * 0.05);
  ctx.stroke();

  const gy = dashY + H * 0.155;
  const gr = H * 0.088;
  const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360;
  gauge(ctx, W * 0.24, gy, gr, p.speed * 3.6, 0, 320, 'SPEED', `${Math.round(p.speed * 3.6)} km/h`);
  gauge(ctx, W * 0.395, gy, gr, p.y, 0, 900, 'ALTITUDE', `${Math.round(p.y)} m`);
  gauge(ctx, W * 0.55, gy, gr, headingDeg, 0, 360, 'HEADING', `${String(Math.round(headingDeg)).padStart(3, '0')}° ${compassName(headingDeg)}`);
  gauge(ctx, W * 0.705, gy, gr, state.fuel, 0, 100, 'FUEL', `${Math.round(state.fuel)}%`);

  // Artificial horizon ball between the gauges.
  const hx = W * 0.475;
  const hy = dashY + H * 0.055;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, H * 0.042, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-p.roll);
  ctx.fillStyle = '#e88a4e';
  ctx.fillRect(-H * 0.06, -H * 0.06 + p.pitch * H * 0.05, H * 0.12, H * 0.06);
  ctx.fillStyle = '#3d6b4a';
  ctx.fillRect(-H * 0.06, p.pitch * H * 0.05, H * 0.12, H * 0.06);
  ctx.restore();
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(hx, hy, H * 0.042, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffe9a0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - H * 0.03, hy);
  ctx.lineTo(hx - H * 0.01, hy);
  ctx.moveTo(hx + H * 0.01, hy);
  ctx.lineTo(hx + H * 0.03, hy);
  ctx.stroke();

  // Throttle quadrant and stick.
  ctx.fillStyle = '#1c2e33';
  roundRect(ctx, W * 0.83, dashY + H * 0.09, W * 0.1, H * 0.16, 10);
  ctx.fill();
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f4e3bb';
  ctx.font = `700 ${H * 0.02}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', W * 0.88, dashY + H * 0.125);
  const leverY = dashY + H * 0.225 - p.throttle * H * 0.07;
  ctx.strokeStyle = '#d9c49a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W * 0.88, dashY + H * 0.23);
  ctx.lineTo(W * 0.88, leverY);
  ctx.stroke();
  ctx.fillStyle = '#c93b2a';
  ctx.beginPath();
  ctx.arc(W * 0.88, leverY, H * 0.016, 0, Math.PI * 2);
  ctx.fill();

  // The mail sack, stamped and tied, riding in the footwell.
  ctx.fillStyle = '#c8a96a';
  ctx.beginPath();
  ctx.ellipse(W * 0.1, H * 0.93, W * 0.055, H * 0.075, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.062, H * 0.885);
  ctx.quadraticCurveTo(W * 0.1, H * 0.905, W * 0.14, H * 0.885);
  ctx.stroke();
  ctx.fillStyle = '#5d4230';
  ctx.font = `700 ${H * 0.021}px Georgia, serif`;
  ctx.fillText('POS', W * 0.1, H * 0.945);
  ctx.font = `${H * 0.016}px Georgia, serif`;
  ctx.fillText('SENJA', W * 0.1, H * 0.968);

  // Control stick leaning with your inputs.
  ctx.strokeStyle = '#2c1808';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H);
  ctx.lineTo(W * 0.5 + p.roll * W * 0.05, H * 0.86 - p.pitch * H * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#41260f';
  ctx.beginPath();
  ctx.arc(W * 0.5 + p.roll * W * 0.05, H * 0.855 - p.pitch * H * 0.05, H * 0.02, 0, Math.PI * 2);
  ctx.fill();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,34,40,0.72)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawHud(ctx, W, H, state) {
  const p = state.plane;
  const mission = MISSIONS[state.missionIndex];
  const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360;

  // Title plate.
  panel(ctx, 18, 16, 252, 62);
  ctx.fillStyle = '#ffe9a0';
  ctx.font = '700 27px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('SENJA RUNWAY', 34, 47);
  ctx.fillStyle = '#bfe8e2';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('the evening mail run', 35, 68);

  // Mission card.
  if (mission && state.mode === 'fly') {
    panel(ctx, 18, 90, 330, 92);
    ctx.fillStyle = '#ffb45e';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(`LEG ${state.missionIndex + 1} OF ${MISSIONS.length}`, 34, 116);
    ctx.fillStyle = '#fdf3da';
    ctx.font = '700 23px Georgia, serif';
    ctx.fillText(mission.title, 34, 144);
    const dx = mission.x - p.x;
    const dz = mission.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    ctx.fillStyle = '#bfe8e2';
    ctx.font = '16px Georgia, serif';
    ctx.fillText(`${missionHint(mission, dist)}  ·  ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`, 34, 168);
  }

  // Compass strip across the top.
  const cw = Math.min(520, W * 0.44);
  const cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 16, cw, 46);
  ctx.save();
  roundRect(ctx, cx0 + 4, 20, cw - 8, 38, 9);
  ctx.clip();
  for (let deg = -90; deg <= 90; deg += 5) {
    const world = ((Math.round(headingDeg / 5) * 5 + deg) % 360 + 360) % 360;
    const x = W / 2 + (deg - (headingDeg - Math.round(headingDeg / 5) * 5)) * (cw / 130);
    if (world % 45 === 0) {
      ctx.fillStyle = world === 0 ? '#ff8a5e' : '#ffe9a0';
      ctx.font = '700 19px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(compassName(world), x, 47);
    } else if (world % 15 === 0) {
      ctx.fillStyle = 'rgba(244,227,187,0.8)';
      ctx.fillRect(x - 1, 26, 2, 10);
    } else {
      ctx.fillStyle = 'rgba(244,227,187,0.45)';
      ctx.fillRect(x - 0.75, 29, 1.5, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb45e';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 16);
  ctx.lineTo(W / 2 + 8, 16);
  ctx.lineTo(W / 2, 28);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, W / 2, 78);

  // Altitude and speed tapes (the cockpit gauges replace them inside).
  if (state.view !== 'cockpit') {
    drawTape(ctx, 24, H * 0.34, 92, H * 0.34, p.y, 50, 'ALT', 'm');
    drawTape(ctx, W - 116, H * 0.34, 92, H * 0.34, p.speed * 3.6, 40, 'SPD', 'km/h');
  }

  // Score, clock and fuel.
  if (state.view === 'cockpit') {
    panel(ctx, 18, H - 96, 252, 78);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb45e';
    ctx.font = '700 15px Georgia, serif';
    ctx.fillText('SCORE', 34, H - 68);
    ctx.fillText('LIGHT LEFT', 140, H - 68);
    ctx.fillStyle = '#fdf3da';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(String(state.score), 34, H - 36);
    const cmins = Math.max(0, Math.floor(state.timeLeft / 60));
    const csecs = Math.max(0, Math.floor(state.timeLeft % 60));
    ctx.fillText(`${cmins}:${String(csecs).padStart(2, '0')}`, 140, H - 36);
  } else {
  panel(ctx, 18, H - 96, 300, 78);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb45e';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('SCORE', 34, H - 68);
  ctx.fillText('LIGHT LEFT', 150, H - 68);
  ctx.fillStyle = '#fdf3da';
  ctx.font = '700 28px Georgia, serif';
  ctx.fillText(String(state.score), 34, H - 36);
  const mins = Math.max(0, Math.floor(state.timeLeft / 60));
  const secs = Math.max(0, Math.floor(state.timeLeft % 60));
  ctx.fillStyle = state.timeLeft < 60 ? '#ff8a5e' : '#fdf3da';
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, 150, H - 36);

  panel(ctx, W - 318, H - 96, 300, 78);
  ctx.fillStyle = '#ffb45e';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('FUEL', W - 302, H - 68);
  ctx.fillText('THROTTLE', W - 170, H - 68);
  bar(ctx, W - 302, H - 56, 118, 16, state.fuel / 100, state.fuel < 20 ? '#ff6a4a' : '#7fd08a');
  bar(ctx, W - 170, H - 56, 118, 16, p.throttle, '#ffb45e');
  ctx.fillStyle = '#bfe8e2';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(state.stalled ? 'STALL — nose down!' : `wind ${state.wind >= 0 ? '→' : '←'} ${Math.abs(state.wind).toFixed(0)} m/s`, W - 302, H - 28);
  }

  // Centre reticle with a target direction arrow.
  const rx = W / 2;
  const ry = H * 0.455;
  ctx.strokeStyle = 'rgba(255,233,160,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(rx, ry, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx - 30, ry);
  ctx.lineTo(rx - 20, ry);
  ctx.moveTo(rx + 20, ry);
  ctx.lineTo(rx + 30, ry);
  ctx.moveTo(rx, ry - 30);
  ctx.lineTo(rx, ry - 20);
  ctx.stroke();
  if (mission && state.mode === 'fly') {
    const bearing = Math.atan2(mission.x - p.x, mission.z - p.z);
    let rel = bearing - p.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = rx + Math.sin(rel) * 52;
    const ay = ry - Math.cos(rel) * 52;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd25e';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 3);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Controls reminder, small at the bottom centre.
  ctx.fillStyle = 'rgba(253,243,218,0.78)';
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('←→ roll · ↑↓ pitch · W/S throttle · SPACE parcel · C cockpit · M map · P pause', W / 2, H - 16);

  // Centre message banner.
  if (state.message && state.messageT > 0) {
    const alpha = Math.min(1, state.messageT);
    ctx.globalAlpha = alpha;
    ctx.font = '700 40px Georgia, serif';
    const tw = ctx.measureText(state.message).width;
    panel(ctx, W / 2 - tw / 2 - 30, H * 0.2, tw + 60, 64);
    ctx.fillStyle = '#ffe9a0';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, H * 0.2 + 44);
    ctx.globalAlpha = 1;
  }
}

function drawTape(ctx, x, y, w, h, value, step, label, unit) {
  panel(ctx, x, y, w, h);
  ctx.save();
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 9);
  ctx.clip();
  const pxPer = h / (step * 4.4);
  const base = Math.floor(value / step) * step;
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  for (let i = -3; i <= 3; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPer;
    ctx.fillStyle = 'rgba(244,227,187,0.85)';
    ctx.fillText(String(v), x + w / 2, ty + 5);
    ctx.fillRect(x + 8, ty - 1, 14, 2);
    ctx.fillRect(x + w - 22, ty - 1, 14, 2);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb45e';
  ctx.beginPath();
  ctx.moveTo(x + w - 2, y + h / 2 - 9);
  ctx.lineTo(x + w + 10, y + h / 2);
  ctx.lineTo(x + w - 2, y + h / 2 + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0a2228';
  roundRect(ctx, x + 12, y + h / 2 - 17, w - 24, 34, 7);
  ctx.fill();
  ctx.strokeStyle = '#ffb45e';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a0';
  ctx.font = '700 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + w / 2, y + h / 2 + 7);
  ctx.fillStyle = '#bfe8e2';
  ctx.font = '700 14px Georgia, serif';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y - 10);
}

function bar(ctx, x, y, w, h, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 4) {
    roundRect(ctx, x, y, fw, h, 6);
    ctx.fill();
  }
}

// The route chart: the whole island, the mail route dashed in red,
// stamps for legs flown and the little plane where you are now.
export function drawMap(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(16,30,44,0.88)';
  ctx.fillRect(0, 0, W, H);
  const mx = W * 0.14;
  const my = H * 0.09;
  const mw = W * 0.72;
  const mh = H * 0.82;
  const paper = ctx.createLinearGradient(mx, my, mx + mw, my + mh);
  paper.addColorStop(0, '#f2e3c2');
  paper.addColorStop(1, '#e2c894');
  ctx.fillStyle = paper;
  roundRect(ctx, mx, my, mw, mh, 18);
  ctx.fill();
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 3;
  ctx.stroke();

  const toMap = (x, z) => [
    mx + ((x + 3400) / 6800) * mw,
    my + mh - ((z + 2200) / 7200) * mh,
  ];

  // Sea wash and island blob.
  ctx.save();
  roundRect(ctx, mx + 8, my + 8, mw - 16, mh - 16, 14);
  ctx.clip();
  ctx.fillStyle = '#9fd0cc';
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#8fbf72';
  ctx.beginPath();
  const coast = [
    [-2300, -2100], [-1500, -1900], [-600, -2050], [700, -1800], [2100, -1500],
    [3000, -500], [3200, 1200], [2600, 3000], [1400, 4300], [-200, 4700],
    [-1700, 4300], [-2500, 3200], [-2450, 1200], [-2350, -600],
  ];
  coast.forEach(([x, z], i) => {
    const [px, py] = toMap(x, z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5d8a4a';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Terraces shading and the river.
  ctx.strokeStyle = 'rgba(70,140,90,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    const [x1, y1] = toMap(-900 + i * 60, -900 + i * 420);
    const [x2, y2] = toMap(1100 - i * 40, -700 + i * 420);
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, y1 - 26, x2, y2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2e8a94';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = -2000; z <= 4600; z += 160) {
    const [px, py] = toMap(520 * Math.sin(z / 950) + 180 * Math.sin(z / 371 + 1.7), z);
    if (z === -2000) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Volcano triangle with smoke.
  const [vx, vy] = toMap(VOLCANO.x, VOLCANO.z);
  ctx.fillStyle = '#6d4a72';
  ctx.beginPath();
  ctx.moveTo(vx - 52, vy + 34);
  ctx.lineTo(vx, vy - 44);
  ctx.lineTo(vx + 52, vy + 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.moveTo(vx - 12, vy - 27);
  ctx.lineTo(vx, vy - 44);
  ctx.lineTo(vx + 12, vy - 27);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(120,90,110,0.55)';
  ctx.beginPath();
  ctx.ellipse(vx + 26, vy - 56, 22, 9, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // The sea the sun is sinking into, labelled like an old chart.
  ctx.fillStyle = 'rgba(23,84,96,0.75)';
  ctx.font = 'italic 700 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.save();
  const [seaX, seaY] = toMap(-2950, 300);
  ctx.translate(seaX, seaY);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('S E N J A   S E A', 0, 0);
  ctx.restore();
  ctx.restore();

  // Route: dashed red line through every leg.
  ctx.strokeStyle = '#c93b2a';
  ctx.lineWidth = 3.4;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  const [sx, sy] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.moveTo(sx, sy);
  for (const m of MISSIONS) {
    const [px, py] = toMap(m.x, m.z);
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  MISSIONS.forEach((m, i) => {
    const [px, py] = toMap(m.x, m.z);
    const done = i < state.missionIndex || state.mode === 'win';
    const current = i === state.missionIndex && state.mode !== 'win';
    ctx.fillStyle = done ? '#2e8a5a' : current ? '#e8603c' : '#fdf3da';
    ctx.strokeStyle = '#5d4230';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, current ? 17 : 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = done || current ? '#fdf3da' : '#5d4230';
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(done ? '✓' : String(i + 1), px, py + 6);
    ctx.fillStyle = '#4a3423';
    ctx.font = '700 15px Georgia, serif';
    const labelShift = [[-64, -20], [-70, -18], [86, 4], [66, -20], [10, -28], [-6, -26], [-78, -16], [76, -14]][i];
    ctx.fillText(m.title, px + labelShift[0], py + labelShift[1]);
  });

  // Runway mark and the plane.
  const [rxp, ryp] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.save();
  ctx.translate(rxp, ryp);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-5, -30, 10, 60);
  ctx.fillStyle = '#fdf3da';
  for (let i = -2; i <= 2; i++) ctx.fillRect(-1.5, i * 12 - 4, 3, 8);
  ctx.restore();
  const [ppx, ppy] = toMap(state.plane.x, state.plane.z);
  ctx.save();
  ctx.translate(ppx, ppy);
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = '#c93b2a';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(5, 8);
  ctx.lineTo(19, 13);
  ctx.lineTo(19, 17);
  ctx.lineTo(4, 14);
  ctx.lineTo(3, 20);
  ctx.lineTo(-3, 20);
  ctx.lineTo(-4, 14);
  ctx.lineTo(-19, 17);
  ctx.lineTo(-19, 13);
  ctx.lineTo(-5, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#4a3423';
  ctx.font = '700 34px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('KALA SENJA — EVENING MAIL ROUTE', mx + 30, my + 48);
  ctx.font = '17px Georgia, serif';
  ctx.fillText('Eight legs before dark · rings, parcels and one short dirt strip', mx + 32, my + 76);
  ctx.textAlign = 'right';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(state.mode === 'win' ? 'ROUTE COMPLETE ★' : `LEG ${Math.min(state.missionIndex + 1, 8)} OF 8`, mx + mw - 30, my + 48);
  ctx.font = '16px Georgia, serif';
  ctx.fillText('press M to fold the chart away', mx + mw - 30, my + mh - 24);
  // Compass rose.
  const crx = mx + mw - 74;
  const cry = my + mh - 84;
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(crx, cry, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c93b2a';
  ctx.beginPath();
  ctx.moveTo(crx, cry - 32);
  ctx.lineTo(crx + 8, cry);
  ctx.lineTo(crx - 8, cry);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a3423';
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', crx, cry - 42);
}

export function drawOverlay(ctx, W, H, state) {
  if (state.mode === 'menu') {
    ctx.fillStyle = 'rgba(24,14,40,0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a0';
    ctx.font = '700 92px Georgia, serif';
    ctx.shadowColor = 'rgba(255,140,60,0.8)';
    ctx.shadowBlur = 34;
    ctx.fillText('SENJA RUNWAY', W / 2, H * 0.3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fdf3da';
    ctx.font = 'italic 27px Georgia, serif';
    ctx.fillText('deliver the evening post over the terraces of Kala Senja', W / 2, H * 0.3 + 48);
    panel(ctx, W / 2 - 330, H * 0.44, 660, 238);
    ctx.fillStyle = '#bfe8e2';
    ctx.font = '21px Georgia, serif';
    const lines = [
      'Thread gold rings · drop parcels on village greens · land before dark',
      '',
      '← →  roll and turn        ↑ ↓  climb and dive',
      'W / S  throttle        SPACE  drop parcel / brake',
      'C  cockpit view        M  route chart        P  pause',
      'Mouse steers too — move it and the plane follows',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, H * 0.44 + 48 + i * 33));
    const blink = Math.sin(state.t * 3.4) > -0.25;
    if (blink) {
      ctx.fillStyle = '#ffb45e';
      ctx.font = '700 30px Georgia, serif';
      ctx.fillText('PRESS ENTER TO TAKE OFF', W / 2, H * 0.44 + 292);
    }
    return;
  }
  if (state.mode === 'pause') {
    ctx.fillStyle = 'rgba(16,20,40,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a0';
    ctx.font = '700 58px Georgia, serif';
    ctx.fillText('HOLDING PATTERN', W / 2, H * 0.44);
    ctx.fillStyle = '#fdf3da';
    ctx.font = '23px Georgia, serif';
    ctx.fillText('P to resume · R to restart the mail run', W / 2, H * 0.44 + 48);
    return;
  }
  if (state.mode === 'win' || state.mode === 'lose') {
    ctx.fillStyle = state.mode === 'win' ? 'rgba(30,20,50,0.5)' : 'rgba(50,16,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a0';
    ctx.font = '700 72px Georgia, serif';
    ctx.fillText(state.mode === 'win' ? 'POST DELIVERED' : 'DOWN IN THE PADDIES', W / 2, H * 0.32);
    ctx.fillStyle = '#fdf3da';
    ctx.font = 'italic 25px Georgia, serif';
    ctx.fillText(
      state.mode === 'win'
        ? 'every village lit, every letter home before dark'
        : state.loseReason || 'the dusk keeps the rest of the mail tonight',
      W / 2, H * 0.32 + 46,
    );
    if (state.mode === 'win') {
      ctx.font = '64px Georgia, serif';
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < state.stars ? '#ffd25e' : 'rgba(253,243,218,0.3)';
        ctx.fillText('★', W / 2 + (i - 1) * 84, H * 0.32 + 132);
      }
    }
    panel(ctx, W / 2 - 240, H * 0.52, 480, 150);
    ctx.fillStyle = '#ffb45e';
    ctx.font = '700 17px Georgia, serif';
    ctx.fillText('SCORE', W / 2 - 130, H * 0.52 + 42);
    ctx.fillText('LEGS FLOWN', W / 2 + 130, H * 0.52 + 42);
    ctx.fillStyle = '#fdf3da';
    ctx.font = '700 42px Georgia, serif';
    ctx.fillText(String(state.score), W / 2 - 130, H * 0.52 + 94);
    ctx.fillText(`${state.legsDone} / ${MISSIONS.length}`, W / 2 + 130, H * 0.52 + 94);
    ctx.fillStyle = '#bfe8e2';
    ctx.font = '20px Georgia, serif';
    ctx.fillText('ENTER to fly the route again · M for the chart', W / 2, H * 0.52 + 196);
  }
}

export function render(ctx, W, H, state) {
  const cam = makeCamera(state, W, H);
  drawSky(ctx, cam, state);
  drawVolcanoSilhouette(ctx, cam, state);
  drawGround(ctx, cam, state);
  drawObjects(ctx, cam, state);
  drawMissionTarget(ctx, cam, state);
  drawParcel(ctx, cam, state);
  if (state.view === 'cockpit' && state.mode !== 'menu') {
    drawCockpit(ctx, W, H, state);
  } else {
    drawPlaneChase(ctx, W, H, state);
  }
  if (state.mode !== 'map') drawHud(ctx, W, H, state);
  if (state.mode === 'map') drawMap(ctx, W, H, state);
  drawOverlay(ctx, W, H, state);
  // Gentle vignette to seat the dusk.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(20,8,30,0)');
  vig.addColorStop(1, 'rgba(20,8,30,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}
