// shots.js — deterministic staged scenes for screenshots (?shot=cover|ranges|boss|victory).
// Each is a real game state rendered by the real renderer: cover shows grid + move/attack
// ranges + turn order + forecast + enemy host; victory shows a map that ends.

export function stageShot(state, mode, api) {
  const { loadMap, computeOrder, refreshOverlays, updateButtons, forecast } = api;
  state.now = 1400;
  const place = (name, x, y, hp = null) => {
    const u = state.units.find((v) => v.name.startsWith(name));
    if (u) { u.x = x; u.y = y; if (hp !== null) u.hp = hp; }
    return u;
  };
  const activate = (unit, actedNames = []) => {
    computeOrder();
    state.phase = 'battle';
    state.activeId = unit.id; state.selected = unit; state.mode = 'move';
    state.acted = new Set(state.units.filter((u) => actedNames.some((n) => u.name.startsWith(n))).map((u) => u.id));
    refreshOverlays(); updateButtons();
  };

  if (mode === 'cover') {
    loadMap(0); state.round = 3; state.score = 300;
    place('Kael', 5, 4, 38); place('Mira', 6, 2, 30); place('Soren', 3, 5, 24); place('Lina', 2, 4, 33);
    place('Shade 1', 8, 2, 12); place('Shade 2', 7, 5, 20); place('Gloom Archer 1', 8, 1, 18);
    place('Gloom Archer 2', 8, 6, 9); place('Void Acolyte', 7, 3, 14);
    const brute = place('Cinder Brute', 6, 4, 24); place('Shade 3', 6, 6, 20);
    const mira = state.units.find((u) => u.name === 'Mira');
    activate(mira, ['Kael']);
    state.forecastInfo = { attacker: mira, defender: brute, ...forecast(state, mira, brute) };
    state.log = [
      'Kael flanks the Cinder Brute (+15 hit, +2 dmg)!',
      'Gloom Archer 2 misses Lina — Ember Pines cover!',
      'Soren crits Void Acolyte for 15!',
      'Mira to act: blue move, red attack range.',
    ];
    state.hint = 'Mira to act — blue: move, red: attack range 2-3. Forecast shows the Brute counter.';
    state.cursor = { x: 6, y: 4 };
  } else if (mode === 'ranges') {
    loadMap(1); state.round = 2; state.score = 700;
    place('Kael', 4, 6, 42); place('Mira', 2, 4, 29); place('Soren', 3, 6, 29); place('Lina', 1, 6, 32);
    place('Shade 1', 6, 2, 20); place('Shade 2', 7, 3, 11); place('Gloom Archer 1', 5, 1, 18);
    place('Gloom Archer 2', 8, 2, 18); place('Void Acolyte 1', 7, 5, 20);
    const brute = place('Cinder Brute', 6, 5, 29);
    place('Void Acolyte 2', 8, 6, 20); place('Shade 3', 5, 3, 20);
    const kael = state.units.find((u) => u.name === 'Kael');
    activate(kael, ['Mira']);
    state.forecastInfo = null;
    state.log = [
      'Mira takes the ridge: bow range 2-4 on high ground!',
      'Kael to act — Shield Bash READY (push into lava +5).',
      'Brute holds the lava pass. Flank him!',
    ];
    state.hint = 'Kael (MOV 4) — blue move range threads pines, ridge and lava. Red = sword reach.';
    state.cursor = { x: 5, y: 4 };
    void brute;
  } else if (mode === 'boss') {
    loadMap(2); state.round = 4; state.score = 1500;
    place('Kael', 5, 3, 33); place('Mira', 3, 2, 24); place('Soren', 6, 4, 21); place('Lina', 3, 4, 28);
    const tyrant = place('Ash Tyrant', 7, 3, 34);
    place('Cinder Brute 1', 6, 2, 22); place('Cinder Brute 2', 7, 5, 30);
    place('Gloom Archer 1', 9, 1, 18); place('Gloom Archer 2', 9, 6, 12);
    place('Void Acolyte', 8, 4, 20); place('Shade 1', 5, 1, 8); place('Shade 2', 5, 6, 20);
    const soren = state.units.find((u) => u.name === 'Soren');
    activate(soren, ['Mira', 'Kael']);
    state.mode = 'ability'; state.abilityArmed = true; refreshOverlays(); updateButtons();
    state.forecastInfo = { attacker: soren, defender: tyrant, ...forecast(state, soren, tyrant) };
    state.log = [
      'Kael flanks the Ash Tyrant — aura scorches him (-3).',
      'Lina mends Mira (+14).',
      'Soren readies Ember Nova on the throne!',
    ];
    state.hint = 'Ember Nova armed — blast the Tyrant and his brutes. Friendly fire: Kael, step back!';
    state.cursor = { x: 7, y: 3 };
  } else if (mode === 'victory') {
    loadMap(2); state.round = 6; state.score = 2840; state.kills = 23;
    place('Kael', 6, 3, 25); place('Mira', 4, 2, 20); place('Soren', 5, 5, 16); place('Lina', 4, 4, 27);
    for (const u of state.units) if (u.side === 'foe') u.hp = 0;
    computeOrder();
    state.phase = 'victory'; state.activeId = state.units[0].id; state.selected = state.units[0];
    state.moveTiles = state.attackTiles = state.healTiles = null;
    state.banner = {
      title: '⚑ VICTORY — BANNER RAISED', color: '#ffc95e',
      sub: 'Ash Tyrant slain · 4/4 heroes standing · Score 2840 · Rank S',
      sub2: 'Three maps routed in 6 rounds. The cinder road is yours, banner-bearer.',
    };
    state.log = [
      'Mira Piercing Shot slays the Ash Tyrant!',
      'Shadow host routed — Throne of Cinders is ours.',
      'Campaign complete: 23 foes felled, no hero lost.',
    ];
    updateButtons();
  } else {
    state.phase = 'title'; updateButtons();
  }
}
