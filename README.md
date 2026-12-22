# The Hush

A world to wander as a very small flame. It lives whether or not anyone is there.

Open `index.html` in a browser. There is nothing to install or build.

## Playing

- You are the wisp: a very small blue flame. The view stays low beside it; there is no way to look from above.
- Arrow keys or WASD to move, Shift to hurry. Or hold anywhere and it comes, faster the farther away you hold; or tap, and it goes there.
- It drifts over water and under trees and legs, not through stone. At night you see about as far as its light reaches.
- The others notice it. Go slowly and they come to look; rush and they back away. Nothing can hurt it yet, and it cannot do anything to them yet.
- Sound starts with the first click or touch, because browsers require one. The small ring in the corner turns it off and on.
- The world is saved in the browser. When you come back it first lives through the last fifteen minutes you were away, which takes a few seconds. Anything before that passes in lives instead of steps: the old die, their descendants stand where they stood, bones gather, lakes shift, the forest has moved.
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
| Pickers | The dead, and scraps | Stalkers, a little | Who has just eaten, and how close they can get |
| Hatchlings, delvers, midges, riders | Rain pools, soil, warmth, ticks | Most things | Very little, very fast |
| What lives in the water | Whoever drinks last | Dry years | Ripples |
| What passes over | Unknown | | Its shadow is all there is to see |
| What only comes at night | Night plants | Light | |
| Something else | | | |

There are two herds and two packs, with borders between them.

## No two alike

Size, speed, bravery and markings are passed on, with small changes, so a herd slowly becomes what its land asks for. Each has a friend, sometimes a grudge, scars that stay, a limp or a missing leg. The herd follows one leader and knows what that one knows; the young learn the way by walking it, and what nobody was shown is lost. They play, groom, yawn, stretch, and shake off the rain. The numbers are in `selves` in `js/config.js`.

## The land

High and low ground, streams, soil that wears out and recovers, bitter plants and night plants, fire, and four seasons with a lean one at the end. Paths wear in over generations and are easier to walk. Bones stay for years. There is a place the herds go back to. Dens are inherited. Every year the lakes shift a little inside their old beds, and the dead thing may lose a rib. The numbers are in `ages`.

## Rarely

Lights gather over whatever is about to die. The forest moves, but never while a creature or the camera is near enough to see. A few times in a long evening something happens to everyone at once. None of it is explained. The numbers are in `unease`.

## Weather

Clear, mist, rain or wind, and sometimes a storm. Rain washes scent away, so hunters lose the herd; it also feeds plants, slows the drying of the lakes, and sends skitters home. Mist shortens everyone's sight. Wind carries scent farther. When everything falls silent, the rain stops where it is, in the air.

## Lakes

Every lake dries up, in about half an hour to an hour, and faster by day. Rain slows that down but cannot refill an empty one. Only brimmers can. Grazers drink from full lakes, smell water on the wind, and learn to follow a line of brimmers. The numbers are in `water` in `js/config.js`.

## Young

Nothing is born in bad times. Grazers, brimmers and stalkers must be fed, healthy and unafraid (grazers also watered and not grieving), all at once and for a while. Then two of them circle each other, one carries, and later there is a small one. A fright ends it, and a mother who starves or is badly hurt loses it. The numbers are in `young` in `js/config.js`.

## Two hands

The world can be drawn in two ways: `ink` (the first, and what you get unless you choose) and `charcoal` (scratched, nearly colourless, thinner and darker). Press **switch art style** in the panel, or open `?art=charcoal` or `?art=ink`. The choice is remembered, and the same world goes on in the other hand.

## Files

| File | What it does |
|---|---|
| `js/config.js` | Tunable numbers and colours |
| `js/plan.js` | The cards a map is drawn from |
| `js/world.js` | The land: the dead thing, water, forest, plants, pathfinding. Follows from the seed alone |
| `js/sim.js` | Time, movement, plants, omens, saving. Knows nothing about camera, drawing or sound |
| `js/weather.js` | The sky, and what it does to sight and scent |
| `js/season.js`, `js/flora.js`, `js/water.js` | The year, soil, fire, footing; plants; lakes |
| `js/tribes.js` | Two herds and two packs, and what happens where they meet |
| `js/ages.js` | Paths, bones, dens, the slow changes, the creeping forest, long absences |
| `js/life/*.js` | One file per kind of creature: what it needs, senses and decides. `selves.js` is what makes each one different, `unease.js` the rare and unexplained |
| `js/life/wisp.js` | The one who is played: how it moves, and what the others make of it |
| `js/wisp-look.js` | How it is drawn, its light, and the dark beyond it |
| `js/camera.js` | Stays beside the wisp. Without one (`?test&watch`) it wanders from thing to thing by itself, which is useful for looking at drawings |
| `js/rig.js` | Walking: feet, spine, neck. Only for show |
| `js/ink.js`, `js/art.js` | The pen, and every drawing, made once at the start |
| `js/land.js` | The ground, painted in pieces and reused |
| `js/render.js` | Puts the drawings together, every frame. `scene.js`, `bestiary.js` and `looks.js` add land, small life, and markings, light and relics |
| `js/charcoal.js`, `js/charcoal-art.js` | The second hand: its pen and paper, then its drawings. They do nothing unless chosen |
| `js/sound.js` | Wind, voices, the pulse, made with Web Audio |
| `js/testing.js` | The panel for speeding up time, while `time.controls` is on |
| `js/main.js` | The loop, input, saving |

## Testing with faster time

The panel at the bottom left pauses time or runs it at 1, 5, 20 or 100 times normal speed. Keys `0` to `4` do the same. "hide" folds it down to one button. It hurries the world you are in, which is then saved that way.

Add `?test` to the address to use a separate saved world instead (`?test&new` for a fresh one).

When testing is over, set `time.controls` to `false` in `js/config.js`. The panel then only appears with `?test`.

The panel's "rain" button brings clouds, and then rain. "rare event" brings one of the rare things, a different one each time.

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
