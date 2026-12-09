'use strict';
// Simulates full games with bots only; checks chips are conserved and games finish.
const { Table, bestOf, cmp, GAMES } = require('../server/engine');
const { heuristic, STYLES } = require('../server/bot');

// evaluator sanity
const C = (r, s) => ({ r, s });
const royal = bestOf([C(14, 's'), C(13, 's'), C(12, 's'), C(11, 's'), C(10, 's'), C(2, 'd'), C(3, 'c')]);
const wheel = bestOf([C(14, 's'), C(2, 'h'), C(3, 'd'), C(4, 'c'), C(5, 's'), C(9, 'd'), C(9, 'c')]);
const quads = bestOf([C(9, 's'), C(9, 'h'), C(9, 'd'), C(9, 'c'), C(5, 's'), C(2, 'd'), C(3, 'c')]);
const full = bestOf([C(9, 's'), C(9, 'h'), C(9, 'd'), C(5, 'c'), C(5, 's'), C(2, 'd'), C(3, 'c')]);
if (royal[0] !== 8 || wheel[0] !== 4 || wheel[1] !== 5 || quads[0] !== 7 || full[0] !== 6 || cmp(quads, full) <= 0) throw new Error('evaluator broken');

let games = 0, drawHands = 0;
const N = 400; // half Texas Hold'em, half Five Card Draw
let pending = N;
for (let g = 0; g < N; g++) {
  const game = g % 2 ? 'draw' : 'holdem';
  const n = 2 + (Math.floor(g / 2) % (GAMES[game].maxPlayers - 1));
  const players = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const chips = 100 + Math.floor(Math.random() * 900);
    total += chips;
    players.push({ name: 'P' + i, bot: true, style: STYLES[i % 5], chips });
  }
  const t = new Table({ players, bb: 40, fast: true, game, botFn: async v => heuristic(v, null) });
  t.onChange = () => {
    if (t.phase !== 'between' && t.phase !== 'over') for (const p of t.players) {
      if (!p.out && p.hand.length !== GAMES[game].hole) { console.error('BAD HAND SIZE', game, p.hand.length); process.exit(1); }
    }
    if (game === 'draw') {
      // every live hand holds 5 distinct cards, and no card is in two places at once
      const seen = new Set();
      for (const p of t.players) {
        if (p.out || p.folded) continue;
        if (p.hand.length !== 5) { console.error('BAD HAND SIZE', p.hand.length); process.exit(1); }
        for (const c of p.hand) { const k = c.r + c.s; if (seen.has(k)) { console.error('DUPLICATE CARD', k); process.exit(1); } seen.add(k); }
      }
      if (t.phase === 'postdraw') for (const p of t.players) if (/^Drew [4-9]/.test(p.lastAction)) { console.error('DREW MORE THAN 3'); process.exit(1); }
      if (t.phase === 'postdraw' && !t._counted) { t._counted = t.handNo; drawHands++; }
      if (t._counted && t._counted !== t.handNo) t._counted = 0;
    }
    const sum = t.players.reduce((s, p) => s + p.chips + p.total, 0);
    if (sum !== total) { console.error('CHIP LEAK', sum, total); process.exit(1); }
    if ((t.over || t.handNo >= 300) && !t._done) { t._done = true; t.destroy(); games++; if (--pending === 0) { console.log(`OK: ${games} games finished (${drawHands} draw hands reached the second betting round), chips conserved`); process.exit(0); } }
  };
  t.startHand();
}
setTimeout(() => { console.error(`TIMEOUT: only ${games}/${N} finished`); process.exit(1); }, 60000);
