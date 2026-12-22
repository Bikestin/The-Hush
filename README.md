# The Hush

A world to watch from straight above. It lives whether or not anyone is there.

Open `index.html` in a browser. There is nothing to install or build.

## Watching

- Leave it alone and the camera wanders by itself.
- Drag to pan, scroll or pinch to zoom, click a creature to follow it. After 10 seconds idle the camera takes over again.
- Sound starts with the first click or touch, because browsers require one. The small ring in the corner turns it off and on.
- The world is saved in the browser. When you come back it first lives through the time you were away, up to two hours.
- `index.html?new` starts another world and forgets the last one. `?seed=123` opens a particular one.

## Files

| File | What it does |
|---|---|
| `js/config.js` | Tunable numbers |
| `js/world.js` | The land: the dead thing, water, forest, plants, pathfinding. Follows from the seed alone |
| `js/sim.js` | Everything that happens, in fixed steps. Knows nothing about camera, drawing or sound |
| `js/camera.js` | What to look at, and how to get there |
| `js/rig.js` | Walking: feet, spine, neck. Only for show |
| `js/render.js` | Drawing |
| `js/sound.js` | Wind, calls, the pulse, made with Web Audio |
| `js/main.js` | The loop, input, saving |

## Tests

```bash
node --test tests/sim.test.js
```

## Not here yet

Lanterns, and the forest that moves when nothing is looking. The forest is there, but it stands still.
