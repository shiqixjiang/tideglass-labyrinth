// The eight charts of the Tideglass Labyrinth. Each one is bigger, loopier
// and less forgiving than the last, and new hazards arrive one at a time:
// brass keys first, then patrol crabs, then whirlpool pairs.

export const LEVELS = [
  {
    name: 'The Shallows',
    blurb: 'One brass key, warm water, no teeth. Learn the chart.',
    cols: 13, rows: 11, braid: 0.04, keys: 1, pearls: 8,
    crabs: 0, crabSpeed: 0, portals: 0, tideSeconds: 150, echoCharges: 3,
    palette: { wall: '#2e8b8b', wallDark: '#175e63', floor: '#0d3a47', glow: '#7fe7d2' },
  },
  {
    name: 'Kelp Rows',
    blurb: 'The patrol crabs clock in. A pinch costs five seconds.',
    cols: 15, rows: 12, braid: 0.07, keys: 1, pearls: 10,
    crabs: 1, crabSpeed: 1.55, portals: 0, tideSeconds: 165, echoCharges: 3,
    palette: { wall: '#2f9e6e', wallDark: '#176347', floor: '#0c3a34', glow: '#9df0b6' },
  },
  {
    name: 'The Pearl Vault',
    blurb: 'Two keys this time, and the vault pays in pearls.',
    cols: 17, rows: 13, braid: 0.1, keys: 2, pearls: 14,
    crabs: 1, crabSpeed: 1.7, portals: 0, tideSeconds: 190, echoCharges: 3,
    palette: { wall: '#7a6fd0', wallDark: '#463a8f', floor: '#1d2148', glow: '#c9bcff' },
  },
  {
    name: 'Whirlpool Reach',
    blurb: 'Paired whirlpools fold the chart in half. Use them.',
    cols: 19, rows: 14, braid: 0.13, keys: 2, pearls: 14,
    crabs: 2, crabSpeed: 1.8, portals: 1, tideSeconds: 210, echoCharges: 4,
    palette: { wall: '#2b7fc4', wallDark: '#174f80', floor: '#0b2f4d', glow: '#8fd8ff' },
  },
  {
    name: 'The Crab Market',
    blurb: 'Three crabs, two keys, and every stall is a dead end.',
    cols: 21, rows: 15, braid: 0.16, keys: 2, pearls: 16,
    crabs: 3, crabSpeed: 1.95, portals: 1, tideSeconds: 230, echoCharges: 4,
    palette: { wall: '#c46a3a', wallDark: '#7e3f1e', floor: '#3d2417', glow: '#ffc38f' },
  },
  {
    name: 'Sunken Observatory',
    blurb: 'The astronomers drowned mid-chart. Finish their work.',
    cols: 23, rows: 16, braid: 0.19, keys: 3, pearls: 18,
    crabs: 3, crabSpeed: 2.05, portals: 2, tideSeconds: 260, echoCharges: 4,
    palette: { wall: '#4a5fc0', wallDark: '#2a3579', floor: '#141b40', glow: '#a9c2ff' },
  },
  {
    name: 'The Abyssal Stacks',
    blurb: 'A library of corridors, shelved by something with claws.',
    cols: 25, rows: 17, braid: 0.22, keys: 3, pearls: 20,
    crabs: 4, crabSpeed: 2.15, portals: 2, tideSeconds: 290, echoCharges: 5,
    palette: { wall: '#8b4a9e', wallDark: '#542a63', floor: '#2a1536', glow: '#e3a9ff' },
  },
  {
    name: 'The Ninth Tide',
    blurb: 'The last chart. The tide is already at the door.',
    cols: 27, rows: 18, braid: 0.25, keys: 3, pearls: 22,
    crabs: 5, crabSpeed: 2.3, portals: 3, tideSeconds: 320, echoCharges: 5,
    palette: { wall: '#b03a5b', wallDark: '#6d1f38', floor: '#33121f', glow: '#ff9db4' },
  },
];

/** Score for a pearl, a key, and each second of tide left at the gate. */
export const SCORE = { pearl: 25, key: 150, tideSecond: 4, crabPinch: -60, echo: -15 };
