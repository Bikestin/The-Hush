// Loads the plain browser scripts into Node.
for (const f of ['config', 'util', 'plan', 'world', 'sim', 'life/grazers', 'life/stalkers', 'life/skitters', 'life/mimic', 'life/last', 'camera']) require(`../js/${f}.js`);
module.exports = globalThis.HUSH;
