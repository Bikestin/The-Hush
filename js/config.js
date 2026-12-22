// Every tunable number lives here. Distances are world units, times are seconds.
(globalThis.HUSH ||= {}).config = {
  world: {
    size: 5200,
    margin: 260,          // creatures stay this far inside the edge
    trees: 760,
    plants: 2700,
    wearCell: 20,         // trail map resolution
    navCell: 80,          // pathfinding resolution
    ponds: 5,             // besides the lake and the dead pond
    pondPeriod: [2400, 4600], // a pond fills and empties once in this time
    forestSolid: 0.64,    // forest density that grazers will not enter
  },

  time: {
    step: 0.1,            // fixed simulation step
    maxStepsPerFrame: 8,
    day: 760,
    startPhase: 0.36,     // 0 = middle of the night, 0.5 = middle of the day
    nightLight: 0.16,     // below this light level the herd sleeps
    catchUpLimit: 2 * 3600, // longest absence that is lived through
    catchUpBudgetMs: 24,  // work per frame while catching up
    saveEvery: 15,
  },

  grazer: {
    startCount: 11,
    maxCount: 15,
    speed: 23,
    hurry: 36,
    turn: 0.85,           // radians per second
    accel: 1.4,
    spacing: 60,
    herdRadius: 185,
    lifespan: [4200, 7200],
    firstDeath: [190, 250], // the oldest one of a fresh world has this long left
    grownAt: 900,
    calfSize: 0.42,
    birthPerSecond: 1 / 5200, // per healthy adult
    hungerTime: 620,      // empty to starving
    thirstTime: 540,
    wastingTime: 260,     // survival once starving or parched
    biteTime: 4.5,
    biteFood: 0.13,
    biteDamage: 0.55,
    drinkTime: 16,        // parched to full
    sight: 300,
    mournTime: [52, 78],
    mournRange: 1000,
    mournRadius: 94,
    lingerExtra: 38,      // one of them stays this much longer
    dryWait: 24,          // standing in water that is gone
    strangersBelow: 4,    // others wander in when the herd is this small
    strangersAfter: 420,
    murmurEvery: [14, 40],
  },

  mimic: {
    firstApproach: 42,
    hidden: [100, 240],
    joined: [260, 520],
    lag: 0.9,             // how far behind the one it copies
    pulseLag: 1.5,
    speed: 25,
    mournRadius: 64,      // a little too close
    answerChance: 0.6,    // when hidden
    answerDelay: [6, 10],
    answerScale: 2.7,     // how big it makes itself
    fleeRange: 760,
    growRate: 0.16,
  },

  last: {
    speed: 15,
    turn: 0.22,
    accel: 0.4,
    firstCall: 24,
    callEvery: [85, 150],
    raise: 3.5,
    listen: [17, 24],
    waitAtAnswer: 30,
    restAt: 0.1,          // light level
    personalSpace: 175,
  },

  pulse: { first: 128, every: [170, 330], look: 7.5 },
  hush: { first: 285, every: [240, 480], length: [7, 10], thenPulse: 0.4 },

  plants: { regrow: 560, food: 0.45, bloomPerBody: 7 },
  bodies: { sinkTime: 420 },
  wear: { perSecond: 0.022, fade: 1 / 5400 },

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
    zoom: { follow: [1.5, 2.5], last: [0.62, 1.0], herd: [0.75, 1.1], empty: [1.0, 1.7], dead: [0.42, 0.8] },
    weight: { grazer: 46, last: 18, herd: 14, land: 7, empty: 10, dead: 7 },
    minHoldBeforeDistraction: 7,
    notice: { death: 0.95, birth: 0.8, call: 0.4, answer: 0.5, pulse: 0.55, left: 0.6 },
    driftSize: 9,
    driftSpeed: 0.13,
    panFriction: 2.6,
    clickRadius: 34,      // pixels
  },

  look: {
    maxPixelRatio: 1.75,
    shadowScale: 0.4,
    shadowAlpha: 0.56,
    shadowLength: [1.15, 2.5], // per unit of height, high sun to low sun
    mimicShadow: 1.55,
    footprintLife: 48,
    mimicPrintDelay: 2.6,
    hazeAlpha: 0.2,
    fadeIn: 5,
    void: '#05070b',
    glow: [176, 226, 222],
    mimicGlow: [178, 228, 208],
    lastGlow: [236, 208, 164],
    deadGlow: [150, 176, 224],
  },

  // Seen from above but modelled with height, so shadows and perspective are real.
  bodies3d: {
    grazer: { len: 44, width: 13, height: 74, legPairs: 3, extraLeg: 0, spread: 25, stride: 25, stepTime: 0.62, lift: 13, neck: 32, head: 6.2, leg: 2.3, tails: 2, tail: 30 },
    mimic:  { len: 45, width: 12.4, height: 76, legPairs: 3, extraLeg: 1, spread: 26, stride: 27, stepTime: 0.86, lift: 15, neck: 37, head: 5.8, leg: 2.2, tails: 2, tail: 24 },
    last:   { len: 215, width: 48, height: 215, legPairs: 4, extraLeg: 0, spread: 98, stride: 82, stepTime: 2.0, lift: 34, neck: 150, head: 21, leg: 8, tails: 4, tail: 150 },
  },

  sound: {
    master: 0.8,
    wind: 0.15,
    call: 0.5,
    murmur: 0.075,
    step: 0.05,
    pulse: 0.85,
    earshot: 900,
    windSilence: [35, 80],  // now and then the wind simply stops
    windSilenceLength: [8, 18],
  },
};
