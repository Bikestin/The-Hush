// Loads the plain browser scripts into Node.
for (const f of ['config', 'util', 'plan', 'world', 'sim', 'flora', 'season', 'tribes', 'ages', 'life/grazers', 'life/stalkers', 'life/skitters', 'life/mimic', 'life/last', 'life/brimmers', 'life/young', 'life/wild', 'life/selves', 'life/unease', 'life/wisp', 'water', 'weather', 'camera']) require(`../js/${f}.js`);
module.exports = globalThis.HUSH;
