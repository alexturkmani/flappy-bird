/* Game data: modes, worlds, birds, power-ups, trophies. No logic lives here. */
globalThis.F3 = globalThis.F3 || {};

/* Per-mode tuning. `ramp` values are applied per pipe until the limit is reached. */
F3.MODES = {
  classic: {
    name: 'Classic', blurb: 'The pure original. Steady speed, one life, one button.',
    speed: 4.6, speedRamp: 0, speedMax: 4.6,
    gap: 3.75, gapRamp: 0, gapMin: 3.75,
    spacing: 7.8, moveFrom: Infinity, moveAmp: 0, coins: true, powers: false,
  },
  adventure: {
    name: 'Adventure', blurb: 'Power-ups, moving pipes and a pace that keeps building.',
    speed: 4.6, speedRamp: 0.035, speedMax: 7,
    gap: 4, gapRamp: 0.012, gapMin: 3.4,
    spacing: 8.4, moveFrom: 10, moveAmp: 1, coins: true, powers: true,
  },
  expert: {
    name: 'Expert', blurb: 'Fast, narrow and restless from the very first pipe.',
    speed: 6.4, speedRamp: 0.03, speedMax: 8.2,
    gap: 3.5, gapRamp: 0.01, gapMin: 3.15,
    spacing: 9.4, moveFrom: 0, moveAmp: 0.9, coins: true, powers: false,
  },
  zen: {
    name: 'Zen', blurb: 'You cannot crash. A bump only resets your streak.',
    speed: 4.2, speedRamp: 0, speedMax: 4.2,
    gap: 4.1, gapRamp: 0, gapMin: 4.1,
    spacing: 8.4, moveFrom: Infinity, moveAmp: 0, coins: false, powers: false, immortal: true,
  },
};

F3.THEMES = {
  meadow: {
    name: 'Meadow', skyTop: '#2a9fd8', skyLow: '#c8f1ee', sun: '#fff3b8', ground: '#8ccf4d',
    path: '#ded895', edge: '#73bf2e', pipe: '#63bd2a', lip: '#86dc3f', cloud: '#ffffff',
    hemi: '#ffffff', hemiLow: '#b6d58a', hemiPower: 1.7, light: '#fff4d6', lightPower: 2.3,
    stars: 0, mote: '#fffbd0', moteFall: 0.15, moteSize: 0.13, glow: 0,
  },
  canyon: {
    name: 'Canyon', skyTop: '#e8653a', skyLow: '#ffd99a', sun: '#fff0b0', ground: '#e09a50',
    path: '#f3cf8e', edge: '#c9632f', pipe: '#12958c', lip: '#25bdb0', cloud: '#ffe3c2',
    hemi: '#ffe6c4', hemiLow: '#d98a4a', hemiPower: 1.6, light: '#ffd8a0', lightPower: 2.4,
    stars: 0, mote: '#ffe0a0', moteFall: 0.4, moteSize: 0.11, glow: 0,
  },
  snow: {
    name: 'Snow peaks', skyTop: '#4f9fd0', skyLow: '#e6f5fb', sun: '#ffffff', ground: '#eef7fb',
    path: '#c4dde9', edge: '#8fbdd4', pipe: '#d63b3b', lip: '#fff4f0', cloud: '#ffffff',
    hemi: '#ffffff', hemiLow: '#c2dbe8', hemiPower: 1.7, light: '#fff8ea', lightPower: 1.9,
    stars: 0, mote: '#ffffff', moteFall: 1.6, moteSize: 0.2, glow: 0,
  },
  city: {
    name: 'Night city', skyTop: '#07123a', skyLow: '#3f64a8', sun: '#f4f1d8', ground: '#2b4668',
    path: '#5c7896', edge: '#f2b632', pipe: '#1f9fc4', lip: '#ff5b8a', cloud: '#7f9bd0',
    hemi: '#a9c4ff', hemiLow: '#3a4a78', hemiPower: 1.5, light: '#cfe0ff', lightPower: 1.5,
    stars: 1, mote: '#ffe27a', moteFall: -0.25, moteSize: 0.14, glow: 0.55,
  },
};
F3.THEME_ORDER = ['meadow', 'canyon', 'snow', 'city'];
F3.JOURNEY_STEP = 15; // pipes between worlds in Journey

F3.BIRDS = [
  { id: 'sunny', name: 'Sunny', cost: 0, body: '#f9c81e', belly: '#fff0b3', wing: '#ffe27a', beak: '#f2662b' },
  { id: 'ruby', name: 'Ruby', cost: 25, body: '#e0403a', belly: '#ffd9c2', wing: '#b92a2c', beak: '#f7b32b', extra: 'crest' },
  { id: 'azure', name: 'Azure', cost: 50, body: '#2f8fe0', belly: '#e2f4ff', wing: '#1b66b8', beak: '#ffb52e', extra: 'plume' },
  { id: 'captain', name: 'Captain', cost: 90, body: '#ffffff', belly: '#ffffff', wing: '#a9b8c4', beak: '#f59a23', extra: 'cap' },
  { id: 'waddles', name: 'Waddles', cost: 140, body: '#2b3646', belly: '#ffffff', wing: '#1c2430', beak: '#ff9d2e', extra: 'beanie' },
  { id: 'merlin', name: 'Merlin', cost: 200, body: '#9a6b43', belly: '#f0d9b5', wing: '#73492a', beak: '#e8b23a', extra: 'wizard' },
  { id: 'bolt', name: 'Bolt', cost: 280, body: '#b9c7d1', belly: '#6fe3f0', wing: '#7b8d9b', beak: '#ff6a3c', extra: 'robot', metal: 0.35 },
  { id: 'blaze', name: 'Blaze', cost: 400, body: '#f2571f', belly: '#ffd23f', wing: '#ffb01f', beak: '#7a1f12', extra: 'flame', trail: ['#ff7a1f', '#ffd23f', '#f2391f'] },
  { id: 'midas', name: 'Midas', cost: 600, body: '#f0b51d', belly: '#ffe98f', wing: '#d9930d', beak: '#c8371f', extra: 'crown', metal: 0.3, trail: ['#ffe98f', '#ffffff', '#f0b51d'] },
];

F3.POWERS = {
  shield: { name: 'Shield', time: 0, color: '#4cc3ff', hint: 'Survives one hit' },
  magnet: { name: 'Magnet', time: 9, color: '#f0483e', hint: 'Pulls in coins' },
  slow: { name: 'Slow-mo', time: 6, color: '#35c9a5', hint: 'Slows the world' },
  tiny: { name: 'Tiny', time: 8, color: '#ff8fc0', hint: 'Shrinks your bird' },
  double: { name: 'Double', time: 9, color: '#ffc93c', hint: 'Pipes count twice' },
};

F3.MEDALS = [
  { min: 40, id: 'platinum', name: 'Platinum' },
  { min: 30, id: 'gold', name: 'Gold' },
  { min: 20, id: 'silver', name: 'Silver' },
  { min: 10, id: 'bronze', name: 'Bronze' },
];

/* test(save, run): run is null outside of a flight. Every trophy pays coins once. */
F3.TROPHIES = [
  { id: 'first', name: 'Off the ground', text: 'Pass your first pipe', pay: 5, test: s => s.stats.pipes >= 1 },
  { id: 'ten', name: 'Finding a rhythm', text: 'Score 10 in one flight', pay: 10, test: (s, r) => r && !r.zen && r.score >= 10 },
  { id: 'gold', name: 'Gold wing', text: 'Score 30 in one flight', pay: 30, test: (s, r) => r && !r.zen && r.score >= 30 },
  { id: 'century', name: 'Century', text: 'Score 100 in one flight', pay: 100, test: (s, r) => r && !r.zen && r.score >= 100 },
  { id: 'perfect', name: 'Threading needles', text: 'Pass 5 pipes dead centre in a row', pay: 25, test: (s, r) => r && r.bestCombo >= 5 },
  { id: 'saved', name: 'Close call', text: 'Let a shield take the hit', pay: 15, test: (s, r) => r && r.shieldUsed },
  { id: 'purse', name: 'Pocket change', text: 'Collect 25 coins in one flight', pay: 20, test: (s, r) => r && r.coins >= 25 },
  { id: 'expert', name: 'Nerves of steel', text: 'Score 15 in Expert', pay: 40, test: s => s.best.expert >= 15 },
  { id: 'zen', name: 'Inner peace', text: 'Reach a streak of 50 in Zen', pay: 25, test: s => s.best.zen >= 50 },
  { id: 'journey', name: 'World tour', text: 'See all four worlds in one Journey', pay: 40, test: (s, r) => r && r.worlds >= 4 },
  { id: 'flock', name: 'Birds of a feather', text: 'Own 5 birds', pay: 50, test: s => s.owned.length >= 5 },
  { id: 'veteran', name: 'Frequent flyer', text: 'Fly 50 times', pay: 50, test: s => s.stats.flights >= 50 },
];
