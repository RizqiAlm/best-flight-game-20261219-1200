// SENJA RUNWAY — the island of Kala Senja: terraced rice fields, a winding
// river, palm villages, a dirt runway, a sleeping volcano and the sea,
// all procedural and deterministic so every flight crosses the same dusk.

export const RUNWAY = { x: 320, z: -260, heading: 0, length: 460, width: 44 };
export const VOLCANO = { x: -2500, z: 3600, radius: 1500, height: 980 };
export const SEA_X = -2300; // open water west of this line

// Small seeded generator: the island must be identical on every load.
export function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The river snakes north through the valley; its centre line is a sine bend.
export function riverX(z) {
  return 520 * Math.sin(z / 950) + 180 * Math.sin(z / 371 + 1.7);
}

function rollingHills(x, z) {
  return (
    46 * Math.sin(x / 780 + 0.8) * Math.cos(z / 920) +
    30 * Math.sin((x + z) / 430 + 2.1) +
    16 * Math.sin(x / 210 - z / 260) +
    58
  );
}

function volcanoHeight(x, z) {
  const dx = x - VOLCANO.x;
  const dz = z - VOLCANO.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d > VOLCANO.radius) return 0;
  const cone = Math.pow(1 - d / VOLCANO.radius, 1.35) * VOLCANO.height;
  const crater = d < 190 ? -70 * (1 - d / 190) : 0;
  return cone + crater;
}

// Height of the ground in metres. Terraces are real steps in the heightfield,
// so the rice paddies catch the sunset in flat golden bands.
export function heightAt(x, z) {
  let h = rollingHills(x, z);

  // Carve the river valley.
  const riverDist = Math.abs(x - riverX(z));
  const valley = smoothstep(620, 60, riverDist);
  h = h * (1 - valley * 0.82) + 6 * valley;

  // Eastern highlands rise toward the frame edge.
  h += smoothstep(1500, 3200, x) * 260;

  // The volcano dominates the north-west horizon.
  h += volcanoHeight(x, z);

  // Coast: land falls away into the sea in the west.
  const coast = smoothstep(SEA_X + 520, SEA_X - 260, x);
  h = h * (1 - coast) + -6 * coast;

  // Flatten a shelf for the dirt runway and its village.
  const rdx = x - RUNWAY.x;
  const rdz = z - RUNWAY.z;
  const runwayBlend = smoothstep(430, 150, Math.max(Math.abs(rdx) * 1.6, Math.abs(rdz)));
  h = h * (1 - runwayBlend) + 14 * runwayBlend;

  // Rice terraces: quantise the valley slopes into paddies.
  const terraceZone = smoothstep(1500, 700, Math.abs(x)) * smoothstep(24, 60, h);
  if (terraceZone > 0.02 && h > 10) {
    const step = 7;
    const stepped = Math.round(h / step) * step;
    h = h * (1 - terraceZone) + stepped * terraceZone;
  }
  return h;
}

export function isWater(x, z) {
  if (x < SEA_X - 40) return true;
  return Math.abs(x - riverX(z)) < 46 && heightAt(x, z) < 13;
}

// Colour of one patch of ground, chosen by what grows or stands there.
// Returns [r, g, b]; the renderer blends it toward the dusk horizon.
export function terrainColor(x, z, h) {
  if (x < SEA_X - 40 || h < 1.5) return [23, 110, 124]; // sea teal
  const riverDist = Math.abs(x - riverX(z));
  if (riverDist < 52 && h < 15) return [31, 138, 140]; // river glass
  if (riverDist < 86 && h < 20) return [196, 164, 106]; // sandy bank

  // Runway strip: packed red earth with pale edges.
  const rdx = Math.abs(x - RUNWAY.x);
  const rdz = Math.abs(z - RUNWAY.z);
  if (rdx < RUNWAY.width / 2 && rdz < RUNWAY.length / 2) {
    return rdx > RUNWAY.width / 2 - 4 ? [232, 220, 196] : [156, 96, 66];
  }

  // Volcano flanks: ash violet up high, dark jungle below.
  const vdx = x - VOLCANO.x;
  const vdz = z - VOLCANO.z;
  const vDist = Math.sqrt(vdx * vdx + vdz * vdz);
  if (vDist < VOLCANO.radius && h > 330) {
    const t = Math.min(1, (h - 330) / 520);
    return [86 + t * 60, 62 + t * 40, 92 + t * 46];
  }

  // Terraced paddies alternate emerald, young green and harvest gold.
  const terraceZone = Math.abs(x) < 1500 && h >= 14 && h < 210;
  if (terraceZone) {
    const band = Math.floor(h / 7);
    const checker = Math.abs(Math.floor(x / 130) + Math.floor(z / 130)) % 2;
    if (band % 5 === 3) return [214, 166, 64]; // ripe gold
    if (band % 5 === 0) return [96, 168, 92]; // flooded mirror green
    return checker ? [62, 146, 74] : [78, 160, 78];
  }

  if (h > 300) return [74, 96, 84]; // highland scrub
  if (h < 9) return [198, 168, 112]; // shore sand
  const patch = Math.sin(x / 170) * Math.cos(z / 190);
  return patch > 0.25 ? [88, 150, 76] : [64, 128, 70]; // meadow and grove
}

// Villages: clusters of stilt houses with rust-red and thatch roofs.
export const VILLAGES = [
  { name: 'Kampung Sawah', x: 760, z: 640 },
  { name: 'Muara Kecil', x: -1050, z: 1750 },
  { name: 'Desa Runway', x: 620, z: -420 },
  { name: 'Pantai Senja', x: -1780, z: -900 },
  { name: 'Lereng Abu', x: -1250, z: 2950 },
];

export const HOUSES = [];
{
  const rng = makeRng(20261219);
  for (const village of VILLAGES) {
    const count = 16 + Math.floor(rng() * 10);
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 30 + rng() * 230;
      const x = village.x + Math.cos(angle) * dist;
      const z = village.z + Math.sin(angle) * dist;
      HOUSES.push({
        x, z,
        w: 14 + rng() * 12,
        d: 12 + rng() * 10,
        h: 9 + rng() * 7,
        rot: rng() * Math.PI,
        roof: rng() < 0.55 ? '#a83e2c' : '#7a5a34',
        wall: rng() < 0.5 ? '#e8d9b8' : '#d9c49a',
        lit: rng() < 0.7,
      });
    }
  }
}

// Palm trees line the runway, the river banks and the shore.
export const PALMS = [];
{
  const rng = makeRng(19770314);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    PALMS.push({
      x: RUNWAY.x + side * (52 + rng() * 26),
      z: RUNWAY.z - RUNWAY.length / 2 + (i / 26) * RUNWAY.length + rng() * 18,
      h: 26 + rng() * 14,
      lean: (rng() - 0.5) * 0.35,
    });
  }
  for (let i = 0; i < 190; i++) {
    const z = -1600 + rng() * 6200;
    const nearRiver = rng() < 0.55;
    const x = nearRiver
      ? riverX(z) + (rng() < 0.5 ? -1 : 1) * (90 + rng() * 260)
      : -1900 + rng() * 3800;
    if (Math.abs(x - RUNWAY.x) < 90 && Math.abs(z - RUNWAY.z) < 320) continue;
    PALMS.push({ x, z, h: 22 + rng() * 16, lean: (rng() - 0.5) * 0.4 });
  }
}

// Fishing boats ride at anchor off the sunset beach.
export const BOATS = [];
{
  const rng = makeRng(424242);
  for (let i = 0; i < 9; i++) {
    BOATS.push({
      x: SEA_X - 160 - rng() * 700,
      z: -1500 + rng() * 3400,
      rot: rng() * Math.PI * 2,
      hull: ['#b8432f', '#2e6f73', '#d9a441'][i % 3],
    });
  }
}

export function compassName(headingDeg) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(((headingDeg % 360) + 360) % 360 / 45) % 8];
}
