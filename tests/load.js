// Loads the plain browser scripts into Node.
for (const f of ['config', 'util', 'world', 'sim', 'camera']) require(`../js/${f}.js`);
module.exports = globalThis.HUSH;
