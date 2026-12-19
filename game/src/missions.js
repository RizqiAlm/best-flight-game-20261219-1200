// The evening mail run: eight legs over Kala Senja before the light goes.
// Rings to thread, parcels to drop on village greens, one low valley dash
// and a short dirt strip waiting at the end.

export const MISSIONS = [
  {
    kind: 'ring',
    title: 'First Light Ring',
    brief: 'Thread the gold ring over the terraces',
    x: 120, y: 150, z: 900, radius: 62,
    points: 600,
  },
  {
    kind: 'ring',
    title: 'River Bend',
    brief: 'Follow the river and take the ring low',
    x: -420, y: 105, z: 1850, radius: 58,
    points: 700,
  },
  {
    kind: 'drop',
    title: 'Post for Kampung Sawah',
    brief: 'Press SPACE to drop the parcel on the green',
    x: 760, y: 0, z: 640, radius: 120,
    points: 900,
  },
  {
    kind: 'ring',
    title: 'Valley Dash',
    brief: 'Stay low through the valley gate',
    x: 240, y: 78, z: 2750, radius: 54,
    points: 900,
  },
  {
    kind: 'ring',
    title: 'Volcano Shoulder',
    brief: 'Skim the ash slopes of the old giant',
    x: -1180, y: 430, z: 3300, radius: 70,
    points: 1100,
  },
  {
    kind: 'drop',
    title: 'Post for Pantai Senja',
    brief: 'Drop the parcel by the fishing boats',
    x: -1780, y: 0, z: -900, radius: 130,
    points: 1100,
  },
  {
    kind: 'ring',
    title: 'Last Sun Ring',
    brief: 'Climb into the sun for the final ring',
    x: -300, y: 320, z: 300, radius: 66,
    points: 1200,
  },
  {
    kind: 'land',
    title: 'Home Before Dark',
    brief: 'Land on the dirt strip, slow and straight',
    x: 320, y: 14, z: -260, radius: 55,
    points: 1600,
  },
];

export const TOTAL_POINTS = MISSIONS.reduce((sum, m) => sum + m.points, 0);

// Stars reward a clean, quick run with fuel to spare.
export function starRating(score, secondsLeft, fuelLeft) {
  const ratio = score / TOTAL_POINTS;
  if (ratio >= 0.92 && secondsLeft > 60 && fuelLeft > 18) return 3;
  if (ratio >= 0.72) return 2;
  if (ratio >= 0.4) return 1;
  return 0;
}

export function missionHint(mission, distance) {
  if (mission.kind === 'drop') {
    return distance < 420
      ? 'Parcel away with SPACE — lead the target!'
      : 'Line up on the village green ahead';
  }
  if (mission.kind === 'land') {
    return distance < 900
      ? 'Gear down, throttle back, flare over the palms'
      : 'Turn for home — the strip is lit for you';
  }
  return distance < 500 ? 'Centre the ring and commit' : 'Chase the gold ring on the horizon';
}
