# The Hush

A world to watch from straight above. It lives whether or not anyone is there.

Open `index.html` in a browser. There is nothing to install or build.

## Watching

- Leave it alone and the camera wanders by itself.
- Drag to pan, scroll or pinch to zoom, click a creature to follow it. After 10 seconds idle the camera takes over again.
- Sound starts with the first click or touch, because browsers require one. The small ring in the corner turns it off and on.
- The world is saved in the browser. When you come back it first lives through the time you were away, up to two hours.
- `index.html?new` starts another world and forgets the last one. `?seed=123` opens a particular one.

## Maps

Every new world is a new map. The seed draws one of each:

- **Land:** slab, round, long, crescent, twins, pit, shards, torn
- **Forest:** one side, groves, around the rim, in the heart, bands, sparse
- **Water:** a lake, two lakes, pools, a string of pools, scarce
- **Stone:** a few, ridges, heaps, broken ground, a circle, none
- **The dead thing:** fallen, curled, straight, shattered, small
- **Colour:** seven, plus marks that nobody explains

A map where any water cannot be reached, or with too little room, is thrown away and drawn again. "new map" in the panel (press twice) replaces the current world. The panel shows the map's number, and `?seed=` with that number opens the same map again.

## Who lives there

Nothing acts at random. Every creature has needs, senses and a memory, and does whatever it needs most.

| Creature | Lives on | Afraid of | Thinks about |
|---|---|---|---|
| Grazers | Plants, water, sleep, each other | Stalkers | Where danger was before. They post sentries, ring their young, run toward safety, sometimes turn and charge, and mourn |
| Stalkers | Grazers, skitters, the dead | The last one | Wind, cover, who is weak or alone, and where prey was last seen. They freeze when looked at and give up when tired |
| Skitters | Plants | Everything larger | How far it is to the nearest hole |
| Brimmers | Wellroot, which only grows where they pour | Stalkers | The sky. They have a bowl for a back. When clouds come they spread out under open sky, fill up, walk in file to an empty lake, and fill it, one bowl at a time. When it is full they look for another. They close when hunted, feed their young first, and do not pass their dead without pouring |
| The last one | Plants, water | Nothing | Whether anyone will answer |
| Something else | | | |

## Weather

Clear, mist, rain or wind, and sometimes a storm. Rain washes scent away, so hunters lose the herd; it also feeds plants, slows the drying of the lakes, and sends skitters home. Mist shortens everyone's sight. Wind carries scent farther. When everything falls silent, the rain stops where it is, in the air.

## Lakes

Every lake dries up, in about half an hour to an hour, and faster by day. Rain slows that down but cannot refill an empty one. Only brimmers can. Grazers drink from full lakes, smell water on the wind, and learn to follow a line of brimmers. The numbers are in `water` in `js/config.js`.

## Young

Nothing is born in bad times. Grazers, brimmers and stalkers must be fed, healthy and unafraid (grazers also watered and not grieving), all at once and for a while. Then two of them circle each other, one carries, and later there is a small one. A fright ends it, and a mother who starves or is badly hurt loses it. The numbers are in `young` in `js/config.js`.

## Files

| File | What it does |
|---|---|
| `js/config.js` | Tunable numbers and colours |
| `js/plan.js` | The cards a map is drawn from |
| `js/world.js` | The land: the dead thing, water, forest, plants, pathfinding. Follows from the seed alone |
| `js/sim.js` | Time, movement, plants, omens, saving. Knows nothing about camera, drawing or sound |
| `js/weather.js` | The sky, and what it does to sight and scent |
| `js/life/*.js` | One file per kind of creature: what it needs, senses and decides |
| `js/camera.js` | What to look at, and how to get there |
| `js/rig.js` | Walking: feet, spine, neck. Only for show |
| `js/ink.js`, `js/art.js` | The pen, and every drawing, made once at the start |
| `js/land.js` | The ground, painted in pieces and reused |
| `js/render.js` | Puts the drawings together, every frame |
| `js/sound.js` | Wind, voices, the pulse, made with Web Audio |
| `js/testing.js` | The panel for speeding up time, while `time.controls` is on |
| `js/main.js` | The loop, input, saving |

## Testing with faster time

The panel at the bottom left pauses time or runs it at 1, 5, 20 or 100 times normal speed. Keys `0` to `4` do the same. "hide" folds it down to one button. It hurries the world you are in, which is then saved that way.

Add `?test` to the address to use a separate saved world instead (`?test&new` for a fresh one).

When testing is over, set `time.controls` to `false` in `js/config.js`. The panel then only appears with `?test`.

The panel's "rain" button brings clouds, and then rain.

## Tests

```bash
node --test tests/*.test.js
node tests/sound.js   # needs playwright: is everything audible on small speakers?
```

## After changing a script or the stylesheet

```bash
node tests/tag.js
```

It renews the `?v=` tag on the links in `index.html`, so browsers load the new files at once instead of ones they kept.

## Not here yet

Lanterns, and the forest that moves when nothing is looking. The forest is there, but it stands still.
