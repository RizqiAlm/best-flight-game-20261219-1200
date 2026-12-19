// SENJA RUNWAY — game state, arcade flight physics and the mail-run loop.
// Eight legs over Kala Senja: rings, parcel drops and a dirt-strip landing,
// all before the light and the fuel run out.

import { heightAt, RUNWAY } from './world.js';
import { MISSIONS, starRating } from './missions.js';
import { render } from './render.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
if (!ctx) {
  document.getElementById('fallback').style.display = 'block';
  throw new Error('SENJA RUNWAY needs a 2D canvas to fly');
}
// Sanity-check the route before takeoff: every leg needs a place to go.
for (const leg of MISSIONS) {
  if (!Number.isFinite(leg.x) || !Number.isFinite(leg.z) || leg.radius <= 0) {
    throw new Error(`Broken mail leg: ${leg.title}`);
  }
}
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function freshState() {
  return {
    mode: 'menu',
    view: 'chase',
    t: 0,
    plane: {
      x: RUNWAY.x, y: 150, z: RUNWAY.z - 620,
      heading: 0, pitch: 0.02, roll: 0,
      speed: 52, throttle: 0.72, vy: 0,
    },
    missionIndex: 0,
    legsDone: 0,
    score: 0,
    timeLeft: 480,
    fuel: 100,
    wind: 2.5,
    stalled: false,
    parcel: { active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
    parcelsLeft: 3,
    message: '',
    messageT: 0,
    stars: 0,
    loseReason: '',
    stallBeepT: 0,
    ringCooldown: 0,
  };
}

let state = freshState();
const keys = new Set();
let mouseSteer = null;

function say(text) {
  state.message = text;
  state.messageT = 3.2;
}

function startRun() {
  const keepView = state.view;
  state = freshState();
  state.view = keepView;
  state.mode = 'fly';
  audio.start();
  say('Leg 1 — thread the gold ring!');
}

function endRun(won, reason) {
  state.mode = won ? 'win' : 'lose';
  state.loseReason = reason || '';
  state.stars = won ? starRating(state.score, state.timeLeft, state.fuel) : 0;
  if (won) audio.fanfare();
}

function completeLeg(bonusText) {
  const mission = MISSIONS[state.missionIndex];
  const timeBonus = Math.round(Math.max(0, state.timeLeft) * 0.6);
  state.score += mission.points;
  state.legsDone += 1;
  state.missionIndex += 1;
  state.parcelsLeft = 3;
  if (state.missionIndex >= MISSIONS.length) {
    state.score += timeBonus + Math.round(state.fuel * 4);
    endRun(true);
  } else {
    say(bonusText || `${mission.title} done! +${mission.points}`);
  }
}

function dropParcel() {
  const mission = MISSIONS[state.missionIndex];
  if (!mission || mission.kind !== 'drop' || state.parcel.active) return;
  if (state.parcelsLeft <= 0) {
    say('No parcels left in the sack!');
    return;
  }
  const p = state.plane;
  state.parcelsLeft -= 1;
  state.parcel = {
    active: true,
    x: p.x, y: p.y - 3, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.92,
    vy: p.vy - 2,
    vz: Math.cos(p.heading) * p.speed * 0.92,
  };
  say('Parcel away!');
}

function updateParcel(dt) {
  const parcel = state.parcel;
  if (!parcel.active) return;
  parcel.vy -= 26 * dt;
  // The little parachute bites after a second and slows the fall.
  if (parcel.vy < -13) parcel.vy = -13;
  parcel.vx *= 1 - dt * 0.55;
  parcel.vz *= 1 - dt * 0.55;
  parcel.vx += state.wind * dt * 1.4;
  parcel.x += parcel.vx * dt;
  parcel.y += parcel.vy * dt;
  parcel.z += parcel.vz * dt;
  const ground = heightAt(parcel.x, parcel.z);
  if (parcel.y <= ground + 1) {
    parcel.active = false;
    const mission = MISSIONS[state.missionIndex];
    const dx = parcel.x - mission.x;
    const dz = parcel.z - mission.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    audio.parcelThump();
    if (dist <= mission.radius) {
      const accuracy = Math.round((1 - dist / mission.radius) * 400);
      state.score += accuracy;
      completeLeg(`Delivered! Accuracy bonus +${accuracy}`);
      audio.ringChime();
    } else if (state.parcelsLeft > 0) {
      say(`Missed by ${Math.round(dist)} m — ${state.parcelsLeft} parcels left`);
    } else {
      say('Out of parcels — circle back is impossible, leg lost');
      state.missionIndex += 1;
      state.parcelsLeft = 3;
      if (state.missionIndex >= MISSIONS.length) endRun(state.legsDone >= 6, 'the last parcel missed the green');
    }
  }
}

function checkRing() {
  const mission = MISSIONS[state.missionIndex];
  if (!mission || mission.kind !== 'ring' || state.ringCooldown > 0) return;
  const p = state.plane;
  const dx = p.x - mission.x;
  const dy = p.y - mission.y;
  const dz = p.z - mission.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < mission.radius * 0.92) {
    const centreBonus = Math.round((1 - dist / mission.radius) * 300);
    state.score += centreBonus;
    state.ringCooldown = 1.2;
    audio.ringChime();
    completeLeg(`Through the ring! Centre bonus +${centreBonus}`);
  }
}

function checkLanding() {
  const mission = MISSIONS[state.missionIndex];
  const p = state.plane;
  const ground = heightAt(p.x, p.z);
  const onStrip =
    Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
    Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2;
  if (p.y > ground + 4) return false;
  const gentle = p.vy > -9 && p.speed < 46 && Math.abs(p.roll) < 0.35;
  if (mission && mission.kind === 'land' && onStrip && gentle) {
    p.y = ground + 3;
    audio.touchdown();
    completeLeg('Touchdown on the dirt strip!');
    return true;
  }
  if (onStrip && gentle && p.speed < 30) {
    // A practice touchdown anywhere on the strip is safe, just roll on.
    p.y = ground + 3;
    p.vy = 0;
    return false;
  }
  endRun(false, onStrip ? 'too fast and steep for the short strip' : 'the terraces are not a runway');
  return true;
}

function step(dt) {
  state.t += dt;
  if (state.messageT > 0) state.messageT -= dt;
  if (state.ringCooldown > 0) state.ringCooldown -= dt;
  if (state.mode !== 'fly') {
    audio.update(0, 0, false);
    return;
  }

  const p = state.plane;
  state.timeLeft -= dt;
  state.fuel -= dt * (0.55 + p.throttle * 1.15);
  state.wind = 2.5 + Math.sin(state.t * 0.11) * 3.4;
  if (state.timeLeft <= 0) return endRun(false, 'darkness caught the mail plane');
  if (state.fuel <= 0) return endRun(false, 'the tank ran dry over the paddies');

  // Controls: arrows or A/D roll, arrows pitch, W/S throttle, mouse steers.
  let rollInput = 0;
  let pitchInput = 0;
  if (keys.has('arrowleft') || keys.has('a')) rollInput -= 1;
  if (keys.has('arrowright') || keys.has('d')) rollInput += 1;
  if (keys.has('arrowup')) pitchInput += 1;
  if (keys.has('arrowdown')) pitchInput -= 1;
  if (mouseSteer && rollInput === 0 && pitchInput === 0) {
    rollInput = Math.max(-1, Math.min(1, mouseSteer.x * 1.6));
    pitchInput = Math.max(-1, Math.min(1, -mouseSteer.y * 1.4));
  }
  if (keys.has('w') || keys.has('shift')) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (keys.has('s') || keys.has('control')) p.throttle = Math.max(0, p.throttle - dt * 0.55);

  const targetRoll = rollInput * 0.85;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 4.2);
  const targetPitch = pitchInput * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.4);
  p.heading += Math.sin(p.roll) * dt * (34 / Math.max(24, p.speed)) * 1.55;

  // Arcade energy: throttle pushes, climbing and turning bleed speed.
  const thrust = p.throttle * 30;
  const drag = 0.011 * p.speed * p.speed * 0.32 + Math.abs(p.roll) * 2.4;
  p.speed += (thrust - drag - Math.sin(p.pitch) * 21) * dt;
  p.speed = Math.max(12, Math.min(92, p.speed));

  state.stalled = p.speed < 27 && p.pitch > 0.12;
  if (state.stalled) {
    p.pitch -= dt * 0.85;
    state.stallBeepT -= dt;
    if (state.stallBeepT <= 0) {
      audio.stallWarning();
      state.stallBeepT = 0.55;
    }
  }

  const lift = Math.sin(p.pitch) * p.speed * 0.92 - Math.max(0, 30 - p.speed) * 0.34;
  p.vy += (lift - p.vy) * Math.min(1, dt * 2.6);
  p.x += Math.sin(p.heading) * p.speed * dt + state.wind * dt * 0.55;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(980, p.y);

  // Soft world edge: the dusk turns you home.
  const edge = 3900;
  if (Math.abs(p.x) > edge || p.z > 5200 || p.z < -2600) {
    say('The light is behind you — turn for home');
    p.heading += dt * 0.7;
  }

  checkRing();
  updateParcel(dt);
  if (state.mode === 'fly') checkLanding();
  audio.update(p.throttle, p.speed, true);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

// Screenshot presets: real game states posed for the camera — the cover
// moment, the lit cockpit, the palm-lined final approach and the chart.
function poseShot(name) {
  state = freshState();
  state.mode = 'fly';
  state.t = 12.4;
  if (name === 'cover') {
    state.plane = {
      x: 430, y: 168, z: 180, heading: -0.41, pitch: 0.05, roll: -0.14,
      speed: 54, throttle: 0.74, vy: 2,
    };
    state.score = 1250;
    state.timeLeft = 402;
    state.fuel = 86;
  } else if (name === 'cockpit') {
    state.view = 'cockpit';
    state.missionIndex = 2;
    state.legsDone = 2;
    state.plane = {
      x: 430, y: 132, z: 60, heading: 0.42, pitch: -0.03, roll: 0.1,
      speed: 47, throttle: 0.62, vy: -1,
    };
    state.score = 2480;
    state.timeLeft = 331;
    state.fuel = 71;
  } else if (name === 'landing') {
    state.missionIndex = 7;
    state.legsDone = 7;
    state.plane = {
      x: RUNWAY.x - 6, y: 24, z: RUNWAY.z - 170, heading: 0.02, pitch: 0.03, roll: 0.04,
      speed: 19, throttle: 0.12, vy: -1,
    };
    state.score = 6940;
    state.timeLeft = 118;
    state.fuel = 38;
  } else if (name === 'map') {
    state.mode = 'map';
    state.missionIndex = 4;
    state.legsDone = 4;
    state.plane = {
      x: -520, y: 300, z: 2900, heading: -0.7, pitch: 0.04, roll: -0.2,
      speed: 58, throttle: 0.8, vy: 3,
    };
    state.score = 4120;
    state.timeLeft = 264;
    state.fuel = 57;
  }
}

if (shot) poseShot(shot);

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'enter' && state.mode !== 'fly' && state.mode !== 'pause') startRun();
  else if (key === 'r' && state.mode !== 'menu') startRun();
  else if (key === 'p' && (state.mode === 'fly' || state.mode === 'pause')) {
    state.mode = state.mode === 'fly' ? 'pause' : 'fly';
  } else if (key === 'c' && state.mode === 'fly') {
    state.view = state.view === 'chase' ? 'cockpit' : 'chase';
    say(state.view === 'cockpit' ? 'Cockpit — instruments lit' : 'Chase view');
  } else if (key === 'm' && (state.mode === 'fly' || state.mode === 'map' || state.mode === 'win')) {
    state.mode = state.mode === 'map' ? (state.legsDone >= MISSIONS.length ? 'win' : 'fly') : 'map';
  } else if (key === ' ' && state.mode === 'fly') {
    const mission = MISSIONS[state.missionIndex];
    if (mission && mission.kind === 'land') state.plane.throttle = Math.max(0, state.plane.throttle - 0.25);
    else dropParcel();
  } else if (key === 'n') {
    say(audio.toggleMute() ? 'Sound off' : 'Sound on');
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('mousemove', (event) => {
  mouseSteer = {
    x: (event.clientX / window.innerWidth - 0.5) * 2,
    y: (event.clientY / window.innerHeight - 0.5) * 2,
  };
  if (Math.abs(mouseSteer.x) < 0.14) mouseSteer.x = 0;
  if (Math.abs(mouseSteer.y) < 0.14) mouseSteer.y = 0;
});
canvas.addEventListener('pointerdown', () => {
  audio.start();
  if (state.mode === 'menu' || state.mode === 'win' || state.mode === 'lose') startRun();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) step(dt);
  else state.t += dt * 0.25; // posed scenes still breathe: prop, lamps, birds
  render(ctx, canvas.width, canvas.height, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
