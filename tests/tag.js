// node tests/tag.js          stamps the file links in index.html with a tag made from the files' contents,
//                            so browsers never mix old files with new ones. Run it after changing js or css.
// node tests/tag.js --check  only says whether the tag is current
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), page = path.join(root, 'index.html');
const html = fs.readFileSync(page, 'utf8'), link = /((?:src|href)=")((?:js\/|style)[^"?]+)(?:\?v=\w+)?"/g;
const hash = require('crypto').createHash('sha256');
for (const m of html.matchAll(link)) hash.update(m[2]).update(fs.readFileSync(path.join(root, m[2]), 'utf8').replace(/\r\n/g, '\n'));
const tag = hash.digest('hex').slice(0, 8), next = html.replace(link, `$1$2?v=${tag}"`);
if (process.argv.includes('--check')) { if (next !== html) { console.log('index.html has an old tag: run node tests/tag.js'); process.exit(1); } console.log('tag is current'); } else { fs.writeFileSync(page, next); console.log(tag); }
