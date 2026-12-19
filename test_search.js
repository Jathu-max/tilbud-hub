// Self-check for search.js against today's offers.js: node test_search.js
const fs = require('fs'), S = require('./search.js');
const rows = JSON.parse(fs.readFileSync(__dirname + '/offers.js', 'utf8').slice('window.OFFERS='.length, -1)).offers;
S.index(rows);

// [query, word the top result's title must contain (folded), expect a spelling fix?]
const cases = [
  ['butter', 'smor'], ['buter', 'smor', true], ['smor', 'smor'], ['smør', 'smor'], ['lurpak', 'lurpak'],
  ['milk', 'maelk'], ['mælk', 'maelk'], ['sødmælk', 'sodmaelk'], ['coffee', 'kaffe'], ['kaffe', 'kaffe'], ['cofee', 'kaffe', true],
  ['chocolate', 'chokolade'], ['chokolade', 'chokolade'], ['chokolde', 'chokolade', true], ['cola', 'cola'], ['coca cola', 'coca'],
  ['pepsi max', 'pepsi'], ['bread', 'brod'], ['rugbrød', 'rugbrod'], ['eggs', 'aeg'], ['æg', 'aeg'],
  ['beer', ''], ['øl', ''], ['tuborg', 'tuborg'], ['carlsberg', 'carlsberg'], ['wine', ''], ['rødvin', 'rodvin'],
  ['cheese', ''], ['ost', ''], ['kylling', 'kylling'], ['chicken', 'kylling'], ['kyling', 'kylling', true],
  ['tomater', 'tomat'], ['kartoffel', 'kartof'], ['potatoes', 'kartof'], ['bananer', 'banan'], ['æbler', 'aeble'],
  ['ketchup', 'ketchup'], ['mustard', 'sennep'], ['remoulade', 'remoulade'], ['laks', 'laks'], ['salmon', 'laks'],
  ['hakket oksekød', 'hakket'], ['minced beef', ''], ['pizza', 'pizza'], ['frozen pizza', ''], ['toilet paper', 'toiletpapir'],
  ['rice', 'ris'], ['ris', 'ris'], ['tea', 'te'], ['coffee beans', 'kaffe'], ['smorbar', 'smorbar'], ['aebler', 'aeble'], ['fotex', ''], ['lurpak smor', 'lurpak'], ['vodka', 'vodka'], ['whisky', 'whisky'], ['gin', 'gin'],
  ['clementiner', 'clementin'], ['juice', 'juice'], ['nutella', 'nutella'], ['marcipan', 'marcipan'],
];
let bad = 0;
for (const [q, want, fix] of cases) {
  const r = S.run(q, rows), top = r.list[0];
  const ok = r.list.length > 0 && (!want || S.fold(top.h).includes(want)) && (!fix || r.fixed);
  if (!ok) bad++;
  console.log(`${ok ? '  ' : 'XX'} ${q.padEnd(16)} ${String(r.list.length).padStart(4)}${r.fixed ? '  fixed→' + r.fixed : ''}${r.partial ? '  (partial)' : ''}  top: ${top ? top.h.slice(0, 50) + ' (' + top.s + ')' : '-'}`);
}
// [typed, saved searches, suggestion that must be there, suggestion that must not]
for (const [q, mem, want, not] of [['butter', [], null, 'butterfly'], ['ris', [], 'risalamande'], ['ost', [], 'ostekiks'], ['cola', ['cola zero'], 'cola zero'], ['chok', [], 'chokolade']]) {
  const got = S.suggest(q, mem), ok = (!want || got.includes(want)) && (!not || !got.includes(not));
  if (!ok) bad++;
  console.log(`${ok ? '  ' : 'XX'} suggest ${q.padEnd(8)} → ${got.join(', ')}`);
}
console.log('highlight:', S.highlight('Lurpak smør eller smørbar', S.run('butter', rows).marks));
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
