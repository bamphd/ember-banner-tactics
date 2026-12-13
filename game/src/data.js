// data.js — every number that defines Ember Banner: terrain, unit classes, abilities, maps.
// Balance intent: map 1 falls in 4-6 rounds to good positioning; heroes are individually
// stronger, the shadow host wins by numbers, focus fire and terrain denial.

export const COLS = 10;
export const ROWS = 8;
export const TILE = 68;
export const BOARD_X = 20;
export const BOARD_Y = 128;

// Terrain: move cost, defense (damage cut), evasion (hit cut), height, end-of-turn effect.
// '.' ash plain, 'F' ember pine forest, '^' high ground, '~' river, 'L' lava, '#' basalt wall.
export const TERRAIN = {
  '.': { name: 'Ash Plain', cost: 1, def: 0, evade: 0, height: 0, blurb: 'Open ground. No bonus.' },
  'F': { name: 'Ember Pines', cost: 2, def: 2, evade: 20, height: 0, blurb: '+2 DEF, +20 evasion. Slow to enter.' },
  '^': { name: 'High Ground', cost: 2, def: 1, evade: 10, height: 1, blurb: 'Height: +15 hit, +2 dmg, +1 range for bows.' },
  '~': { name: 'Ash River', cost: 3, def: 0, evade: 0, height: 0, blurb: 'Waist-deep. Costs 3 to wade, no cover.' },
  'L': { name: 'Lava Crack', cost: 2, def: 0, evade: 0, height: 0, burn: 4, blurb: 'Burns for 4 at end of turn. Cross fast.' },
  '#': { name: 'Basalt Wall', cost: 99, def: 0, evade: 0, height: 2, wall: true, blurb: 'Impassable. Blocks movement.' },
};

// Class table. range = [min, max] Manhattan. spd sets turn order. ability = signature skill.
export const CLASSES = {
  knight: { label: 'Ember Knight', icon: 'K', hp: 46, atk: 14, def: 6, mov: 4, range: [1, 1], spd: 6, hit: 90,
    ability: { name: 'Shield Bash', cd: 3, blurb: 'Strike + push 1 tile. Pushed into lava/wall takes +5.' } },
  archer: { label: 'Cinder Archer', icon: 'A', hp: 33, atk: 13, def: 3, mov: 5, range: [2, 3], spd: 9, hit: 88,
    ability: { name: 'Piercing Shot', cd: 3, blurb: 'Shoot through cover: ignores forest evasion, +4 dmg.' } },
  mage:   { label: 'Ash Mage', icon: 'M', hp: 29, atk: 16, def: 2, mov: 4, range: [1, 2], spd: 7, hit: 86,
    ability: { name: 'Ember Nova', cd: 4, blurb: 'Blast a tile and all 4 neighbours for 8. Friendly fire!' } },
  cleric: { label: 'Dawn Cleric', icon: 'C', hp: 35, atk: 10, def: 4, mov: 5, range: [1, 2], spd: 8, hit: 90,
    ability: { name: 'Radiant Mend', cd: 2, blurb: 'Heal an ally in range 3 for 14 and cleanse burn.' } },
  shade:  { label: 'Shade', icon: 'S', hp: 17, atk: 8, def: 1, mov: 5, range: [1, 1], spd: 8, hit: 85,
    ability: { name: 'Umbral Step', cd: 3, blurb: 'Fast shadow skirmisher.' } },
  gloom:  { label: 'Gloom Archer', icon: 'G', hp: 15, atk: 8, def: 1, mov: 4, range: [2, 3], spd: 7, hit: 84,
    ability: { name: 'Dusk Arrow', cd: 3, blurb: 'Picks at heroes from the pines.' } },
  brute:  { label: 'Cinder Brute', icon: 'B', hp: 32, atk: 11, def: 3, mov: 3, range: [1, 1], spd: 4, hit: 82,
    ability: { name: 'Sundering Blow', cd: 3, blurb: 'Slow wall of cinder. Hits like a siege ram.' } },
  acolyte:{ label: 'Void Acolyte', icon: 'V', hp: 17, atk: 10, def: 1, mov: 4, range: [1, 2], spd: 6, hit: 85,
    ability: { name: 'Void Bolt', cd: 3, blurb: 'Shadow magic that ignores half your DEF.' } },
  tyrant: { label: 'Ash Tyrant', icon: 'T', hp: 50, atk: 13, def: 4, mov: 4, range: [1, 2], spd: 7, hit: 88,
    ability: { name: 'Crown of Cinders', cd: 4, blurb: 'Boss. Burning aura hurts adjacent heroes.' } },
};

export const HEROES = [
  { cls: 'knight', name: 'Kael', title: 'Banner of the Ember' },
  { cls: 'archer', name: 'Mira', title: 'Cinder Archer' },
  { cls: 'mage',   name: 'Soren', title: 'Ash Mage' },
  { cls: 'cleric', name: 'Lina', title: 'Dawn Cleric' },
];

// Three maps that end: rout the shadow host. Terrain strings are 10 wide, 8 tall.
export const MAPS = [
  {
    name: 'Map 1 · Cinder Ford', objective: 'Rout the shadow host (7 foes)',
    story: 'The banner crosses the ash river. Hold the ford, use the pines, break the shades.',
    terrain: [
      '..F....F..',
      '.F..~~..F.',
      '....~~.^..',
      '.^..~~....',
      '....~~..F.',
      '.F..~~....',
      '....~~.^F.',
      '..F....F..',
    ],
    heroes: [[1, 2], [0, 4], [1, 5], [0, 3]],
    foes: [
      ['shade', 7, 2], ['shade', 8, 5], ['gloom', 9, 1], ['gloom', 9, 6],
      ['acolyte', 8, 3], ['brute', 7, 4], ['shade', 6, 6],
    ],
  },
  {
    name: 'Map 2 · Pinefall Ridge', objective: 'Rout the shadow host (8 foes)',
    story: 'High ground wins battles. Take the ridge before the gloom archers do.',
    terrain: [
      '.F..^^..F.',
      '..F.^^.F..',
      '....##....',
      '.^..##..^.',
      '.^..LL..^.',
      '....LL....',
      '..F....F..',
      '.F..^^..F.',
    ],
    heroes: [[1, 6], [0, 5], [2, 7], [0, 7]],
    foes: [
      ['shade', 6, 1], ['shade', 8, 3], ['gloom', 5, 0], ['gloom', 9, 2],
      ['acolyte', 7, 5], ['acolyte', 8, 6], ['brute', 6, 4], ['shade', 4, 2],
    ],
  },
  {
    name: 'Map 3 · Throne of Cinders', objective: 'Slay the Ash Tyrant and his host (8 foes)',
    story: 'The Tyrant waits on his lava throne. Flank him, mend through the aura, end it.',
    terrain: [
      'F...##...F',
      '..F....F..',
      '.^^.LL.^^.',
      '....LL....',
      '.F..LL..F.',
      '..^....^..',
      '.F..~~..F.',
      '....~~....',
    ],
    heroes: [[1, 5], [0, 6], [2, 7], [0, 4]],
    foes: [
      ['tyrant', 7, 3], ['brute', 6, 2], ['brute', 6, 5], ['gloom', 9, 1],
      ['gloom', 9, 6], ['acolyte', 8, 4], ['shade', 5, 1], ['shade', 5, 6],
    ],
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN['#'];
  return TERRAIN[map.terrain[y][x]] || TERRAIN['.'];
}
export function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
export function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
