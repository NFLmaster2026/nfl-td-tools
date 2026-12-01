// Builds the Mac and iPhone bookmarklets and their setup pages into /home/claude/dist.
// The Odds-API key is read from /home/claude/odds.key and never written into the repository.
const fs = require('fs'), path = require('path');
const key = fs.readFileSync('/home/claude/odds.key', 'utf8').trim();
const src = fs.readFileSync(path.join(__dirname, 'tool.js'), 'utf8');
const tpl = fs.readFileSync(path.join(__dirname, 'setup.html'), 'utf8');
for (const [mobile, file, label] of [[false, 'NFL-TD-Mac.html', 'Mac'], [true, 'NFL-TD-iPhone.html', 'iPhone']]) {
  const code = src.replace('__MOBILE__', String(mobile)).replace('__ODDS_KEY__', key);
  const min = code.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  const bm = 'javascript:' + encodeURIComponent(min);
  if (/["<>]/.test(bm)) throw new Error('unsafe characters');
  fs.writeFileSync('/home/claude/dist/' + file.replace('.html', '-code.txt'), bm);
  fs.writeFileSync('/home/claude/dist/' + file, tpl.replace(/__VERSION__/g, label).replace(/__MOBILE__/g, mobile ? '1' : '').replace('__BOOKMARKLET__', () => bm));
  console.log(label, bm.length, 'characters');
}
