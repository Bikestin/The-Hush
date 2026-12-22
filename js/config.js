// Every tunable number lives here. Distances are world units, times are seconds.
(globalThis.HUSH ||= {}).config = {
  world: {
    size: 5200,
    margin: 260,          // creatures stay this far inside the edge
    trees: 860,
    plants: 1300,         // few, in clumps, with bare ground between
    wearCell: 20,         // trail map resolution
    navCell: 80,          // pathfinding resolution
    leastOpen: 1000,      // walkable cells a map must have, or it is thrown away
    pondPeriod: [2400, 4600], // only decides how full a pond is at the start
    forestSolid: 0.64,    // forest density that grazers will not enter
  },

  time: {
    step: 0.1,            // fixed simulation step
    maxStepsPerFrame: 8,
    day: 760,
    longest: 90 * 86400,  // beyond catchUpLimit, lives pass without being watched, up to this
    startPhase: 0.36,     // 0 = middle of the night, 0.5 = middle of the day
    nightLight: 0.16,     // below this light level the herd sleeps
    catchUpLimit: 900,     // the end of an absence that is lived through step by step
    catchUpBudgetMs: 45,  // work per frame while catching up
    saveEvery: 40,
    controls: true,       // the speed panel. Set to false when testing is over; ?test still shows it
    blink: 120,           // absences up to this long pass without the dark
  },

  grazer: {
    startCount: 13,
    maxCount: 17,
    speed: 23,
    hurry: 36,
    turn: 0.85,           // radians per second
    accel: 1.4,
    spacing: 60,
    herdRadius: 185,
    lifespan: [5000, 8600],
    firstDeath: [190, 250], // the oldest one of a fresh world has this long left
    grownAt: 900,
    calfSize: 0.42,
    hungerTime: 620,      // empty to starving
    thirstTime: 540,
    wastingTime: 260,     // survival once starving or parched
    biteTime: 4.5,
    biteFood: 0.15,
    peckish: 0.34,        // hungrier than this, one eats on the way, whatever the others are doing
    famished: 0.62,       // and hungrier than this, even beside the dead
    biteDamage: 0.21,
    drinkTime: 16,        // parched to full
    sight: 300,
    mournTime: [52, 78],
    mournRange: 1000,
    mournRadius: 94,
    lingerExtra: 38,      // one of them stays this much longer
    dryWait: 24,          // standing in water that is gone
    strangersBelow: 4,    // others wander in when the herd is this small
    strangersAfter: 300,
    murmurEvery: [14, 40],
    flee: 52,
    start: 24,            // fear is fast off the mark
    notice: 330,          // how far off an upright grazer sees a walking stalker
    bolt: 250,            // closer than this they run, farther off they stand and stare
    calmAfter: 14,
    dreadTime: 1500,      // how long a bad place stays bad
    dreadRange: 520,
    watchEvery: [12, 34], // each lifts its head this often while eating
    defendRange: 190,
    fightBack: 0.26,      // harm done to a stalker by one charging adult
  },

  // Hunts the herd. Patient, few, and quick for only a few seconds.
  stalker: {
    startCount: 3,
    maxCount: 4,
    creep: 15,
    speed: 31,
    sprint: 65,
    turn: 1.9,
    accel: 2.6,
    wind: 9,              // seconds of sprint
    recover: 48,
    sight: 640,
    smell: 980,           // downwind
    hungerTime: 860,
    wastingTime: 700,
    lifespan: [5200, 8200],
    grownAt: 700,
    hungry: 0.4,          // leaves the den above this
    desperate: 0.82,      // takes risks above this
    ring: 330,            // where they spread out before closing in
    pounce: 138,
    grip: 34,
    bite: 0.24,           // harm per second, each
    chaseTime: 17,
    stalkTime: 170,
    eatRate: 0.0085,      // of a body, per second, each
    fill: 1.5,            // hunger removed by a whole body
    snack: 0.2,
    snackRange: 260,
    fearsLast: 390,
    arriveAfter: 520,
    clickEvery: [5, 13],
  },

  // Small, quick, many. Everything here depends on them a little.
  skitter: {
    startCount: 26,
    maxCount: 36,
    burrows: 7,
    speed: 40,
    dash: 82,
    turn: 7,
    accel: 7,
    hungerTime: 260,
    biteDamage: 0.08,
    range: 420,           // from its burrow
    fears: { stalker: 175, grazer: 46, last: 150, mimic: 40 },
    birthPerSecond: 1 / 95,
    lifespan: [1500, 3200],
  },

  // Carries rain to a lake that dried up, and eats what comes up there.
  brimmer: {
    startCount: 5,
    maxCount: 9,
    speed: 15,
    turn: 0.6,
    accel: 0.8,
    roam: [620, 1150],    // how far from the lake it waits for rain
    fillTime: 48,         // seconds of the hardest rain to fill the bowl
    spillTime: 1500,
    pourTime: 11,
    hungerTime: 1250,
    wastingTime: 900,
    meal: 0.75,
    eatTime: 8,
    grownAt: 800,
    lifespan: [4200, 7600],
    spacing: 86,
    shutRange: 165,       // a stalker this near, and it closes
    shutTime: 7,
    griefRange: 800,
    arriveAfter: 620,
    temptsAt: 0.55,       // stalkers this hungry will try one
    temptRange: 430,
    temptAgain: 125,
    harm: 0.03,
  },
  garden: { growTime: 125, dryTime: 330, rainTime: 420, witherTime: 420, keeps: 800, theftTime: 9, spacing: 74, most: 14 },

  // Lakes empty by themselves in dryBase + dryPerSize * radius seconds of hard sun.
  water: {
    dryBase: 450,
    dryPerSize: 10,
    rainFill: 3000,       // seconds of the hardest rain to fill one that still holds some
    perBowl: 0.075,       // of a lake with a radius of 180
    sip: 0.005,           // taken by one grazer that drinks its fill
    full: 0.93,
    empty: 0.08,
    worthIt: 0.5,         // with no empty lake, they will top up one below this
  },

  // Nothing is born in bad times.
  young: {
    fed: { grazer: 0.42, brimmer: 0.45, stalker: 0.4 }, // average hunger must be below this
    watered: 0.45,
    trust: 25,            // seconds of good times before anyone believes in them
    courtTime: 20,
    circle: { grazer: 40, brimmer: 47, stalker: 40 },
    turnRate: 0.42,
    carry: { grazer: [130, 190], brimmer: [160, 230], stalker: [200, 280] },
    rest: 50,             // before another pair in the same herd
    between: 620,         // before the same one again
  },

  weather: {
    firstCloud: 58,
    gather: 24,           // clouds, before the rain
    clear: [80, 170],
    rain: [75, 130],
    mist: [80, 150],
    wind: [60, 120],
    chance: { rain: 0.5, mist: 0.25, storm: 0.35 }, // the rest is wind
    longestDry: 330,
    soak: 260,            // seconds of hard rain until the ground can hold no more
    dry: 900,
    flashEvery: [14, 34],
  },

  mimic: {
    turn: 0.85,
    accel: 1.4,
    firstApproach: 42,
    hidden: [100, 240],
    joined: [260, 520],
    lag: 0.9,             // how far behind the one it copies
    pulseLag: 1.5,
    speed: 25,
    mournRadius: 64,      // a little too close
    answerChance: 0.75,   // when hunters are near its hiding place
    answerIdle: 0.22,     // otherwise
    answerDelay: [6, 10],
    answerScale: 2.7,     // how big it makes itself
    fleeRange: 760,
    growRate: 0.16,
    hungerTime: 1100,
    drain: 0.0042,        // taken each second from the one asleep beside it
    fill: 2.2,            // hunger removed per whole life taken
    leaves: 0.34,         // it never takes the last third: it needs the herd
    snatchRange: 34,
  },

  last: {
    speed: 15,
    turn: 0.22,
    accel: 0.4,
    firstCall: 24,
    raise: 3.5,
    listen: [17, 24],
    comfort: 520,         // the herd this near makes it less alone
    waitAtAnswer: 30,
    restAt: 0.1,          // light level
    personalSpace: 175,
    hungerTime: 900,
    thirstTime: 1300,
    lonelyTime: 135,
    reach: 210,           // it browses everything within its long neck
  },

  pulse: { first: 128, every: [170, 330], look: 7.5 },
  hush: { first: 285, every: [240, 480], length: [7, 10], thenPulse: 0.4 },

  // regrow: seconds from a stump to full on ordinary soil in an ordinary season. Eaten land stays eaten for a while.
  // worth: how many ordinary mouthfuls-of-land one plant stands for, when anyone judges a place.
  plants: { worth: 2.1, regrow: 1500, food: 0.45, dies: 0.4, seedsPerSecond: 5, bloomPerBody: 7, poison: 0.16, sickTime: 55 },
  soil: { cell: 130, perBite: 0.1, heals: 0.03, dung: 0.05 },
  fire: { most: 90, burns: [13, 24], spread: 0.045, harm: 0.09, scar: 1500, strikeChance: 0.6 },
  // A year, in seconds, and which parts of it are dry and which are cold
  season: { year: 4560, start: 0.04, fade: 0.04, dry: [0.36, 0.66], cold: [0.67, 0.98] },
  streams: { width: 26, longest: 2100, stuckPerSecond: 0.012, stuckTime: [9, 24] },
  bodies: { sinkTime: 420 },

  // The second herd and the second pack, and what happens where they meet
  tribes: { secondHerd: 9, secondPack: 2, meet: 400, truce: 420, packMeet: 330, packTruce: 260, markLasts: 1500 },
  // They come when something has died.
  picker: { startCount: 5, maxCount: 8, speed: 27, run: 58, turn: 2.4, accel: 3, hungerTime: 1500, wastingTime: 800, grubTime: 420, smells: 2600, eatRate: 0.0042, fill: 2.2, grownAt: 500, lifespan: [3600, 6400], arriveAfter: 500 },
  // It stays below. Drinking is a risk.
  under: { hungerTime: 1500, wants: 0.62, waits: [6, 14], reach: 112 },
  sail: { every: [240, 520], speed: 205, stoops: 0.45 },
  vesper: { speed: 17, turn: 0.7, accel: 0.8, hungerTime: 420 },
  hatch: { count: 30, lives: [110, 260] },
  delver: { count: 3, speed: 9 },
  midge: { count: 9 },
  rider: { count: 7, most: 13, cleans: 1 / 170, hungerTime: 1200 },
  // What makes each of them that one and not another
  selves: { mutation: 0.12, lostFor: 260, leavesHome: 0.35, sadFor: 420, grudgeRange: 260, playSpeed: 42 },
  // What outlasts them
  ages: { rutRate: 0.035, rutFade: 90000, mostBones: 70, boneYears: 9, visitEvery: [900, 1900], lastWalk: 210, treeShy: 330, treeFar: 420 },
  // Rare, quiet and unexplained
  unease: { lanterns: 7, knows: 150, lanternSpeed: 15, rareFirst: [700, 1500], rareEvery: [1500, 3200], lookUp: [1500, 5200], lastAges: 90000, suspicion: 0.05, missed: 700, hopeLost: 0.07 },
  ills: { tickTime: 2100, spreads: 0.05, lasts: [120, 220], immune: 2400, harm: 0.0014 },
  wear: { perSecond: 0.022, fade: 1 / 5400 },

  // The one who is played
  wisp: {
    size: 4.6,            // radius of its head; a grazer is 44 long
    tail: 5.4,            // in heads
    rise: 42,             // how strongly it burns upward
    height: 9,
    radius: 7,            // how near it can come to stone
    speed: 74, hurry: 138, eager: 5.5, drag: 2.6,
    brink: 60,            // how near the edge of the land
    dim: 0.55,            // how low it burns when still
    glow: 74,             // how far its light reaches
    dark: 1.45, haze: 0.12, // night beyond that light, and how dim the distance is even by day
    view: 285,            // how much of the land is in sight; larger is wider
    beginNear: 330,
    seen: 170, startles: 95, charm: 26, forget: 400, // the grazers: from where, how fast is too fast, how long it is interesting
    followed: 34, boredFor: 90,                      // the hunters
    lastSees: 330, lastLooks: 26,
  },

  camera: {
    idleReturn: 10,
    lens: 1500,           // larger = flatter perspective
    minZoom: 0.9,         // times "whole land fits"
    maxZoom: 3.4,
    glide: 3.0,           // smoothing time while travelling
    settle: 1.5,          // smoothing time once there
    zoomGlide: 2.8,
    maxSpeed: 620,
    travelView: 620,      // pulls back while the target is farther than this
    hold: { follow: [22, 44], herd: [16, 28], land: [13, 18], empty: [9, 15], dead: [14, 22] },
    zoom: { follow: [1.5, 2.5], last: [0.62, 1.0], skitter: [2.0, 2.9], under: [1.2, 1.6], vesper: [0.8, 1.2], sail: [0.5, 0.7], herd: [0.75, 1.1], empty: [1.0, 1.7], dead: [0.42, 0.8] },
    weight: { grazer: 38, stalker: 17, skitter: 8, last: 17, brimmer: 15, picker: 9, vesper: 12, herd: 12, land: 6, empty: 8, dead: 6 },
    minHoldBeforeDistraction: 7,
    story: 0.4,             // how often it goes back to the one it has been following all along
    notice: { upward: 1, procession: 1, eclipse: 1, below: 1, visit: 1, crack: 0.8, kin: 1, silence: 1, play: 0.35, leaves: 0.8, returned: 0.8, eyes: 0.7, sail: 0.35, standoff: 0.9, brawl: 0.9, found: 0.25, rise: 0.6, hatch: 0.6, taken: 1, strike: 1, stuck: 0.6, death: 0.95, birth: 0.8, call: 0.4, answer: 0.5, pulse: 0.55, left: 0.6, stalk: 0.6, hunt: 0.95, escape: 0.35, flee: 0.7, rain: 0.6, pour: 0.4, ate: 0.3, filled: 0.9, court: 0.8, feast: 0.7 },
    driftSize: 9,
    driftSpeed: 0.13,
    panFriction: 2.6,
    clickRadius: 34,      // pixels
  },

  look: {
    // How far the background steps back, so that the eye goes to what is alive. 0 is as drawn, 1 is gone.
    settle: { plants: 0.5, sorts: 0.42, flowers: 0.15, blooms: 0.3, marks: 0.5 },
    marks: 2900,          // pebbles, cracks and tufts on the whole land
    prints: 0.42,         // how plain footprints are
    ratios: [1.75, 1.35, 1, 0.75], // canvas sharpness; steps down by itself if frames are slow
    slowFrame: 21,        // milliseconds
    boil: 3.5,            // redrawn lines per second
    tile: 512,            // pixels; the land is painted once in pieces
    tileLife: 45,         // seconds until a piece is quietly repainted
    spareTiles: 12,       // pieces kept beyond what is on screen
    maxPixels: 3.4e6,     // never draw more than this at once; graphics memory is not endless
    farZoom: 0.34,        // below this, trees and plants are part of the land
    sun: 2.6,             // direction of every shadow
    shadow: 1.05,         // shadow length per height
    mimicShadow: 1.6,
    shadowAlpha: 0.46,
    footprintLife: 40,
    mimicPrintDelay: 2.6,
    mist: 9,
    drops: 480,           // on a 1000 by 700 view, in the hardest rain
    fadeIn: 4,
  },

  ink: {
    line: '#0c0a12',
    ground: ['#262735', '#303242', '#3c3f51', '#4a4e61', '#5b6073'],
    void: '#0b0a10',
    forest: '#191824',
    dust: [140, 138, 152],
    shadow: '#0a0812',
    water: '#08070d', waterLine: '#93a5b3',
    bone: '#cfc5ab', boneShade: '#8f8674', hull: ['#2b2935', '#353340', '#403e4c', '#4c4a58'],
    grazer: ['#aebfbc', '#71878a', '#dce9e2'],
    mimic: ['#afbeb5', '#728782', '#deeadd'],
    stalker: ['#1b1722', '#100d16', '#4b3f58'], mask: '#e4d9bf', torn: '#8d6a70', stare: '#f4e7a6',
    last: ['#8c7d66', '#5a4f43', '#c9b78e'], moss: '#4b5a48',
    skitter: ['#91869a', '#5d5468', '#cfc4d3'],
    brimmer: ['#a68f8c', '#6b5a62', '#d2bfae'], bowl: '#2a2430', carried: '#5f8a99', root: ['#e2d6bd', '#a3907f', '#c4616a'], sprout: '#6f9a78',
    picker: ['#4d4453', '#2f2937', '#685c68'], vesper: ['#d5d9ec', '#8c94b8', '#f0f2ff'],
    plant: ['#7ea69a', '#5c8580', '#c4e2d3'], bloom: '#ece2c4',
    tree: ['#15121d', '#262031', '#3a3149'],
    glow: [176, 226, 214], lastGlow: [244, 206, 140], deadGlow: [150, 176, 232], stareGlow: [244, 231, 166],
    night: '#0a0c22', nightAlpha: 0.5,
  },

  // Seen from above but modelled with height, so shadows and perspective are real.
  bodies3d: {
    grazer:  { len: 44, width: 21, height: 74, legPairs: 3, extraLeg: 0, spread: 26, stride: 26, stepTime: 0.6, lift: 13, neck: 31, head: 7.4, leg: 1.9, neckWidth: 7.5, tails: 2, tail: 27 },
    mimic:   { len: 45, width: 20, height: 76, legPairs: 3, extraLeg: 1, spread: 27, stride: 28, stepTime: 0.84, lift: 15, neck: 36, head: 7.2, leg: 1.8, neckWidth: 7, tails: 2, tail: 22 },
    stalker: { len: 58, width: 23, height: 27, legPairs: 4, extraLeg: 0, spread: 37, stride: 34, stepTime: 0.4, lift: 10, neck: 15, head: 12.5, leg: 1.9, neckWidth: 13, tails: 1, tail: 52 },
    brimmer: { len: 58, width: 52, height: 25, legPairs: 3, extraLeg: 0, spread: 35, stride: 20, stepTime: 0.85, lift: 7, neck: 17, head: 9, leg: 3.4, neckWidth: 11, tails: 1, tail: 15 },
    picker:  { len: 27, width: 17, height: 31, legPairs: 1, extraLeg: 0, spread: 11, stride: 19, stepTime: 0.36, lift: 9, neck: 21, head: 5.5, leg: 1.5, neckWidth: 4.6, tails: 2, tail: 15 },
    vesper:  { len: 27, width: 11, height: 138, legPairs: 2, extraLeg: 0, spread: 34, stride: 40, stepTime: 1.3, lift: 20, neck: 24, head: 9, leg: 1.2, neckWidth: 3.6, tails: 3, tail: 44 },
    last:    { len: 215, width: 86, height: 200, legPairs: 4, extraLeg: 0, spread: 104, stride: 84, stepTime: 2.0, lift: 34, neck: 140, head: 27, leg: 8, neckWidth: 28, tails: 3, tail: 130 },
  },

  // Most of this is kept above 200 Hz, because small speakers have nothing below it.
  sound: {
    master: 0.9,
    wind: 0.34,
    drone: 0.05,
    call: 0.5,
    murmur: 0.2,
    alarm: 0.24,
    click: 0.5,
    small: 0.07,
    step: 0.13,
    pulse: 0.75,
    rain: 0.3,
    thunder: 0.35,
    pour: 0.3,
    tear: 0.6,
    forest: 0.16, shore: 0.17, hum: 0.075, // what a place sounds like when nobody is in it
    earshot: 1000,
    wisp: 0.02,           // it hums, just
    windSilence: [45, 100], // now and then the wind simply stops
    windSilenceLength: [7, 14],
  },
};
