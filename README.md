# ember-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bamphd/ember-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bamphd/ember-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**EMBER BANNER** — a complete, original turn-based tactics game on a volcanic island. Four ember heroes (knight, archer, ash mage, dawn cleric) rout a shadow host across three maps that end: Cinder Ford, Pinefall Ridge, and the Throne of Cinders, where the Ash Tyrant waits. Speed-ordered turn bar with every unit's portrait and HP, blue move ranges and red attack ranges over a readable 10×8 grid, and a damage forecast that shows hit %, damage, crit, the enemy counter — and *why*: flanking, high ground, pine cover. Terrain changes the plan (forest cover, high-ground bows, lava that burns, rivers that slow, walls that block), abilities combine (Shield Bash foes into lava, Piercing Shot through cover, Ember Nova with friendly fire, Radiant Mend), and the shadow AI focus-fires the wounded, takes cover and holds the ridge. Misses explain themselves. It runs offline in a desktop browser from static files: no network, no libraries, all art and sound synthesized in code.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static file server and open `index.html`.

## How to play

- **Click the active hero** — blue tiles are move range, red tiles are attack range; hover shows the path
- **Hover a foe** — damage forecast: hit %, damage, crit, counter, flank/cover reasons
- **A** — signature ability · **Space** — wait/end turn · **Arrows + Enter** — keyboard play · **Tab** — cycle heroes · **Esc** — cancel · **M** — mute
- Flank a foe (ally beside it) for +15 hit and +2 damage; high ground adds hit, damage and bow range; pines give cover
- Rout all three maps; heroes mend 40% between maps; score and rank (S/A/B/C) at the end

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
