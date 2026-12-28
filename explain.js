// Spiegazioni basate solo su fatti verificabili: varianti di Stockfish e geometria della scacchiera.
import { Chess } from './chess.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const F = 'abcdefgh', CENTER = ['d4', 'e4', 'd5', 'e5'];
const other = c => (c === 'w' ? 'b' : 'w');
const N = {
  p: ['pedone', 'il pedone', 'un pedone', 'del pedone', 'il tuo pedone', 'm'],
  n: ['cavallo', 'il cavallo', 'un cavallo', 'del cavallo', 'il tuo cavallo', 'm'],
  b: ['alfiere', "l'alfiere", 'un alfiere', "dell'alfiere", 'il tuo alfiere', 'm'],
  r: ['torre', 'la torre', 'una torre', 'della torre', 'la tua torre', 'f'],
  q: ['donna', 'la donna', 'una donna', 'della donna', 'la tua donna', 'f'],
  k: ['re', 'il re', 'un re', 'del re', 'il tuo re', 'm'],
};
export const pieceName = t => N[t][0];
const the = t => N[t][1], a = t => N[t][2], of = t => N[t][3];
const mine = (t, p) => (p === 'tu' ? N[t][4] : N[t][4].replace('tuo', 'suo').replace('tua', 'sua'));
const fem = t => N[t][5] === 'f';
const cap = s => s[0].toUpperCase() + s.slice(1);
const list = xs => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + (xs.at(-1)[0] === 'e' ? ' ed ' : ' e ') + xs.at(-1));

export const GLOSSARY = {
  forchetta: 'un solo pezzo attacca due o più bersagli nello stesso momento: l’avversario di solito può salvarne uno solo.',
  inchiodatura: 'un pezzo non può muoversi (o non gli conviene) perché dietro di sé, sulla stessa linea, ce n’è uno più importante.',
  infilata: 'attacchi un pezzo importante che, spostandosi, lascia scoperto quello che gli sta dietro sulla stessa linea.',
  scoperta: 'muovendo un pezzo si apre la linea di un altro pezzo, che comincia così ad attaccare.',
  sviluppo: 'portare cavalli e alfieri fuori dalle case di partenza, così che partecipino al gioco.',
  centro: 'le case d4, e4, d5, e5: chi le controlla muove i pezzi più facilmente in ogni direzione.',
  arrocco: 'mossa speciale in cui re e torre si muovono insieme: il re si allontana dal centro e la torre entra in gioco.',
  'pedone passato': 'un pedone che non ha più pedoni avversari davanti a sé né sulle colonne vicine: può correre a promozione.',
  'colonna aperta': 'una colonna senza pedoni: le torri vi si muovono liberamente.',
  opposizione: 'i due re si fronteggiano con una sola casa in mezzo: chi deve muovere è costretto a cedere spazio.',
  sacrificio: 'cedere volontariamente materiale per ottenere in cambio qualcosa di più importante.',
  promozione: 'un pedone che arriva in fondo diventa un altro pezzo, quasi sempre una donna.',
  'en passant': 'cattura speciale: un pedone prende quello avversario che gli è appena passato accanto con un passo doppio.',
  indifeso: 'un pezzo che nessun compagno protegge: chi lo cattura non perde nulla in cambio.',
};

/* ---------- geometria ---------- */
export function mapOf(c) {
  const b = {};
  for (const row of c.board()) for (const s of row) if (s) b[s.square] = { type: s.type, color: s.color };
  return b;
}
const DIR = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
DIR.q = DIR.k = [...DIR.b, ...DIR.r];
DIR.n = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const step = (sq, [x, y], k = 1) => {
  const f = F.indexOf(sq[0]) + x * k, r = +sq[1] + y * k;
  return f >= 0 && f < 8 && r > 0 && r < 9 ? F[f] + r : null;
};
export function attacks(b, sq) {
  const p = b[sq], out = [];
  if (!p) return out;
  const dirs = p.type === 'p' ? [[1, p.color === 'w' ? 1 : -1], [-1, p.color === 'w' ? 1 : -1]] : DIR[p.type];
  const slide = 'brq'.includes(p.type);
  for (const d of dirs) for (let k = 1, t; (t = step(sq, d, k)); k++) { out.push(t); if (!slide || b[t]) break; }
  return out;
}
const squares = (b, color) => Object.keys(b).filter(s => b[s].color === color);
const attackers = (b, sq, color) => squares(b, color).filter(s => attacks(b, s).includes(sq));
const shift = (b, from, to) => { const n = { ...b, [to]: b[from] }; delete n[from]; return n; };
const kingSafe = (b, color) => { const k = squares(b, color).find(s => b[s].type === 'k'); return !k || !attackers(b, k, other(color)).length; };
// Valutazione statica degli scambi, rispettando inchiodature e scacchi
function exchange(b, to, side) {
  for (const s of attackers(b, to, side).sort((x, y) => VAL[b[x].type] - VAL[b[y].type])) {
    const n = shift(b, s, to);
    if (kingSafe(n, side)) return Math.max(0, VAL[b[to].type] - exchange(n, to, other(side)));
  }
  return 0;
}
export function see(b, from, to) {
  const n = shift(b, from, to), side = b[from].color;
  if (!kingSafe(n, side)) return -Infinity;
  return (b[to] ? VAL[b[to].type] : 0) - exchange(n, to, other(side));
}
const bestTake = (b, sq, by) => attackers(b, sq, by).reduce((m, s) => { const v = see(b, s, sq); return v > m.v ? { v, from: s } : m; }, { v: -Infinity });
function hanging(b, color) {
  const out = {};
  for (const s of squares(b, color)) if (b[s].type !== 'k') { const t = bestTake(b, s, other(color)); if (t.v > 0) out[s] = t; }
  return out;
}
function lines(b, sq) { // inchiodature e infilate create dal pezzo in sq
  const p = b[sq], out = [];
  if (!p || !'brq'.includes(p.type)) return out;
  for (const d of DIR[p.type]) {
    const seen = [];
    for (let k = 1, t; (t = step(sq, d, k)) && seen.length < 2; k++) if (b[t]) seen.push(t);
    const [x, y] = seen;
    if (!y || b[x].color === p.color || b[y].color === p.color || b[x].type === 'p') continue;
    const vx = VAL[b[x].type], vy = VAL[b[y].type], worth = vy > VAL[p.type] || !attackers(b, y, b[y].color).length;
    if (vy > vx && (b[y].type === 'k' || worth)) out.push({ kind: 'pin', x, y });
    else if (vx > vy && worth && b[y].type !== 'p' && (b[x].type === 'k' || vx > VAL[p.type])) out.push({ kind: 'skewer', x, y });
  }
  return out;
}
function isPassed(b, sq) {
  const { color } = b[sq], f = F.indexOf(sq[0]), r = +sq[1];
  return !squares(b, other(color)).some(s => b[s].type === 'p' && Math.abs(F.indexOf(s[0]) - f) < 2 && (color === 'w' ? +s[1] > r : +s[1] < r));
}
const isEndgame = b => Object.values(b).reduce((n, p) => n + ('nbrq'.includes(p.type) ? VAL[p.type] : 0), 0) <= 20;
const centerDist = s => Math.max(Math.abs(F.indexOf(s[0]) - 3.5), Math.abs(+s[1] - 4.5));

/* ---------- notazione ---------- */
export const sanIt = san => san.replace(/[KQRBN]/g, x => ({ K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' })[x]);
export const parseUci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export function sayMove(mv, lvl) {
  const s = sanIt(mv.san);
  if (lvl !== 'base') return s;
  if (mv.isKingsideCastle()) return `arrocco corto (${s})`;
  if (mv.isQueensideCastle()) return `arrocco lungo (${s})`;
  return `${pieceName(mv.piece)} da ${mv.from} ${mv.captured ? 'cattura in' : 'a'} ${mv.to} (${s})`;
}
export function lineMoves(fen, pv, max = 10) {
  const c = new Chess(fen), out = [];
  for (const u of pv.slice(0, max)) {
    let m; try { m = c.move(parseUci(u)); } catch { break; }
    out.push({ san: sanIt(m.san), color: m.color, n: +m.before.split(' ')[5], fen: m.after, from: m.from, to: m.to });
  }
  return out;
}

/* ---------- valutazioni ---------- */
export const toCp = s => (s.mate != null ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : s.cp);
export const win = cp => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
export const fmt = s => (s.mate == null && Math.abs(s.cp) < 5 ? '0,0' : s.mate != null ? `${s.mate < 0 ? '−' : ''}M${Math.abs(s.mate)}` : `${s.cp > 0 ? '+' : s.cp < 0 ? '−' : ''}${(Math.abs(s.cp) / 100).toFixed(1).replace('.', ',')}`);
export const neg = s => (s.mate != null ? { mate: -s.mate } : { cp: -s.cp });
export function sayEval(s, who = ['sei', 'l’avversario è']) {
  const cp = toCp(s), m = Math.abs(cp), w = cp > 0 ? who[0] : who[1];
  if (s.mate != null) return `${cp > 0 ? 'puoi' : 'l’avversario può'} dare matto in ${Math.abs(s.mate)}`;
  if (m < 50) return 'la posizione è in equilibrio';
  return `${w} in ${m < 150 ? 'leggero vantaggio' : m < 350 ? 'chiaro vantaggio' : 'vantaggio decisivo'}`;
}

/* ---------- materiale lungo la variante ---------- */
export function material(fen, pv, max = 8) {
  const m = balance(fen, pv, max), n = balance(fen, pv, max + 4);
  return Math.sign(m.net) === Math.sign(n.net) || Math.abs(m.net) > 8 ? m : { net: 0, got: [], lost: [], promo: 0 };
}
function balance(fen, pv, max) {
  const c = new Chess(fen), me = c.turn(), got = [], lost = [], ms = [];
  for (const u of pv.slice(0, max + 1)) { try { ms.push(c.move(parseUci(u))); } catch { break; } }
  let end = -1; // ultimo punto tranquillo: la mossa successiva non è una cattura
  for (let i = 0; i < Math.min(ms.length, max); i++) if (ms[i + 1] ? !ms[i + 1].captured && !ms[i + 1].promotion : !ms[i].captured || c.isGameOver()) end = i;
  let promo = 0;
  for (const m of ms.slice(0, end + 1)) {
    if (m.captured) (m.color === me ? got : lost).push(m.captured);
    if (m.promotion) promo += (m.color === me ? 1 : -1) * (VAL[m.promotion] - 1);
  }
  for (const t of [...got]) if (lost.includes(t)) { got.splice(got.indexOf(t), 1); lost.splice(lost.indexOf(t), 1); }
  for (const [x, y] of [['n', 'b'], ['b', 'n']]) while (got.includes(x) && lost.includes(y)) { got.splice(got.indexOf(x), 1); lost.splice(lost.indexOf(y), 1); }
  const sum = xs => xs.reduce((n, t) => n + VAL[t], 0);
  return { net: sum(got) - sum(lost) + promo, got, lost, promo };
}
const count = xs => {
  const plural = { p: 'pedoni', n: 'cavalli', b: 'alfieri', r: 'torri', q: 'donne' }, num = ['', '', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto'];
  return list(['q', 'r', 'b', 'n', 'p'].filter(t => xs.includes(t)).map(t => { const k = xs.filter(x => x === t).length; return k === 1 ? a(t) : `${num[k]} ${plural[t]}`; }));
};
// p = chi compie la variante: 'tu' o 'lui'
function sayMaterial(m, p) {
  const tu = p === 'tu';
  if (m.promo > 0) return `${tu ? 'arrivi' : 'arriva'} a [[promozione]]`;
  if (m.promo < 0) return `${tu ? 'l’avversario arriva' : 'arrivi'} a [[promozione]]`;
  if (m.got.length && !m.lost.length) return `${tu ? 'guadagni' : 'guadagna'} ${count(m.got)}`;
  if (m.got.length) return `${tu ? 'ottieni' : 'ottiene'} ${count(m.got)} in cambio di ${count(m.lost)}`;
  if (m.lost.length) return `${tu ? 'perdi' : 'perde'} ${count(m.lost)}`;
  return '';
}

/* ---------- fatti di una mossa ---------- */
export function facts(fen, uci, prev) {
  const c = new Chess(fen), b0 = mapOf(c), mv = c.move(parseUci(uci)), b1 = mapOf(c), me = mv.color, en = other(me), to = mv.to;
  const type = b1[to].type, r = { mv, type, check: c.inCheck(), mate: c.isCheckmate(), stalemate: c.isStalemate(), draw: c.isDraw(), end: isEndgame(b1) };
  r.safe = bestTake(b1, to, en).v < 0 || !c.moves({ verbose: true }).some(m => m.to === to && m.captured);
  if (mv.captured) {
    const sq = mv.isEnPassant() ? to[0] + mv.from[1] : to;
    r.capture = { type: mv.captured, sq, see: mv.isEnPassant() ? 0 : see(b0, mv.from, to), free: !c.moves({ verbose: true }).some(m => m.to === to && m.captured), again: !!prev?.captured && prev.to === to, ep: mv.isEnPassant() };
  } else r.sac = see(b0, mv.from, to) <= -2;
  const h0 = hanging(b0, en), h1 = hanging(b1, en);
  const hits = attacks(b1, to).filter(s => b1[s]?.color === en && (b1[s].type === 'k' || see(b1, to, s) > 0));
  if (r.safe && hits.length > 1 && hits.some(s => b1[s].type !== 'p') && hits.some(s => b1[s].type === 'k' || !h0[s])) r.fork = hits.sort((x, y) => VAL[b1[y].type] - VAL[b1[x].type]).map(s => [b1[s].type, s]);
  const key = l => l.kind + l.x + l.y, old = lines(b0, mv.from).map(key);
  if (r.safe) { const l = lines(b1, to).find(l => !old.includes(key(l))); if (l) r.line = { kind: l.kind, x: [b1[l.x].type, l.x], y: [b1[l.y].type, l.y] }; }
  if (r.check && !attacks(b1, to).includes(squares(b1, en).find(s => b1[s].type === 'k'))) r.discCheck = true;
  const fresh = Object.keys(h1).filter(s => !h0[s]).sort((x, y) => VAL[b1[y].type] - VAL[b1[x].type]);
  const direct = fresh.find(s => hits.includes(s) && r.safe), disc = fresh.find(s => h1[s].from !== to && !attacks(b0, h1[s].from).includes(s));
  if (direct) r.threat = [b1[direct].type, direct, !attackers(b1, direct, en).length];
  if (disc) r.disc = [b1[h1[disc].from].type, b1[disc].type, disc];
  const m0 = hanging(b0, me), m1 = hanging(b1, me);
  if (m0[mv.from] && !m1[to]) r.rescued = [mv.piece, mv.from, true];
  else { const s = Object.keys(m0).filter(s => s !== mv.from && b1[s] && !m1[s]).sort((x, y) => VAL[b0[y].type] - VAL[b0[x].type])[0]; if (s) r.rescued = [b0[s].type, s, false]; }
  const left = Object.keys(m1).sort((x, y) => m1[y].v - m1[x].v)[0];
  if (left) r.left = [b1[left].type, left, left === to, !attackers(b1, left, me).length];
  r.castle = mv.isKingsideCastle() || mv.isQueensideCastle();
  const home = me === 'w' ? '1' : '8';
  r.develop = 'nb'.includes(mv.piece) && mv.from[1] === home && mv.to[1] !== home && !r.end;
  const before = attacks(b0, mv.from).filter(s => CENTER.includes(s)), after = attacks(b1, to).filter(s => CENTER.includes(s));
  if (!r.end) { if (mv.piece === 'p' && CENTER.includes(to)) r.center = [to]; else if (after.length > before.length) r.centerHits = after; }
  if (mv.promotion) r.promo = mv.promotion;
  if (type === 'p' && isPassed(b1, to)) r.passed = me === 'w' ? 8 - to[1] : to[1] - 1;
  if (type === 'r' && to[0] !== mv.from[0] && !Object.keys(b1).some(s => s[0] === to[0] && b1[s].type === 'p')) r.open = to[0];
  if (type === 'k' && r.end && !r.castle) {
    const ahead = squares(b1, me).filter(s => b1[s].type === 'p' && isPassed(b1, s)).map(s => {
      const xs = []; for (let k = 1, t; (t = step(s, [0, me === 'w' ? 1 : -1], k)); k++) if (attacks(b1, to).includes(t)) xs.push(t);
      return [s, xs];
    }).find(x => x[1].length);
    if (ahead) r.escort = ahead;
    if (centerDist(to) < centerDist(mv.from)) r.kingIn = true;
    const k = squares(b1, en).find(s => b1[s].type === 'k');
    if (!Object.values(b1).some(p => 'nbrq'.includes(p.type)) && ((k[0] === to[0] && Math.abs(k[1] - to[1]) === 2) || (k[1] === to[1] && Math.abs(F.indexOf(k[0]) - F.indexOf(to[0])) === 2))) r.oppo = true;
  }
  return r;
}

// Ragioni in ordine di importanza. p: 'tu' (chi muove è il lettore) o 'lui'.
function reasons(f, p, lvl) {
  const tu = p === 'tu', v = (x, y) => (tu ? x : y), o = [], add = (w, hint, t) => o.push({ w, hint, t }), foe = v('avversari', 'tuoi');
  const at = ([t, s]) => `${tu ? the(t) : mine(t, 'tu')} ${t === 'k' ? '' : 'in ' + s}`.trim();
  if (f.mate) return [{ w: 100, hint: 'mate', t: 'È scacco matto: il re è sotto attacco e non ha case libere, parate o catture che lo salvino.' }];
  if (f.promo) add(90, 'promo', `${cap(v('il tuo', 'il suo'))} pedone arriva in fondo: è una [[promozione]] a ${pieceName(f.promo)}.`);
  if (f.fork) add(85, 'fork', `È una [[forchetta]]: ${the(f.type)} in ${f.mv.to} attacca insieme ${list(f.fork.slice(0, 3).map(at))}.`);
  if (f.capture) {
    const c = f.capture, n = `${tu ? the(c.type) : mine(c.type, 'tu')} in ${c.sq}`;
    if (c.ep) add(60, 'capture', `Cattura il pedone ${v('avversario ', '')}con la presa [[en passant]].`);
    else if (c.again) add(70, 'recapture', `${v('Riprendi', 'Riprende')} su ${c.sq}, dove era appena avvenuta una cattura, e ${v('recuperi', 'recupera')} materiale.`);
    else if (c.free) add(80, 'capture', `Cattura ${n} senza che ${v('l’avversario possa', 'tu possa')} riprendere.`);
    else if (c.see > 0) add(78, 'capture', `Cattura ${n}: anche contando le riprese possibili su ${c.sq}, lo scambio ${v('ti', 'gli')} conviene.`);
    else if (c.see === 0) add(45, 'trade', `Cattura ${n}; se ${v('l’avversario riprende', 'riprendi')}, è uno scambio alla pari.`);
  }
  if (f.discCheck) add(76, 'disc', `È uno scacco di [[scoperta]]: spostandosi, ${the(f.type)} apre la linea a un altro pezzo che attacca il re.`);
  else if (f.disc && !f.fork) add(66, 'disc', `È un attacco di [[scoperta]]: si apre la linea ${of(f.disc[0])}, che ora attacca ${at(f.disc.slice(1))}.`);
  if (f.line) {
    const { kind, x, y } = f.line;
    if (kind === 'pin') add(y[0] === 'k' ? 58 : 50, 'pin', `Crea un’[[inchiodatura]]: ${at(x)} non può spostarsi ${y[0] === 'k' ? 'liberamente perché dietro c’è il re' : `senza scoprire ${at(y)}`}.`);
    else add(74, 'skewer', `È un’[[infilata]]: se ${at(x)} si sposta, resta sotto attacco ${at(y)}.`);
  }
  if (f.rescued) { const [t, s, moved] = f.rescued; add(64, moved ? 'move' : 'defend', moved ? `Mette al sicuro ${mine(t, p)}, che in ${s} era sotto attacco e si poteva perdere.` : `Protegge ${mine(t, p)} in ${s}, che prima si poteva perdere.`); }
  if (f.threat && !f.fork) { const [t, s, un] = f.threat; add(56, 'attack', `Attacca ${at([t, s])}${un ? ', che è [[indifeso|' + (fem(t) ? 'indifesa' : 'indifeso') + ']]' : ': catturarl' + (fem(t) ? 'a' : 'o') + ' farebbe guadagnare materiale'}.`); }
  if (f.check && !f.fork && !f.discCheck) add(40, 'check', `Dà scacco, quindi ${v('l’avversario deve', 'devi')} rispondere subito.`);
  if (f.castle) add(55, 'castle', `Con l’[[arrocco]] il re lascia le colonne centrali e la torre si avvicina al gioco.`);
  if (f.oppo) add(57, 'king', `Conquista l’[[opposizione]]: ora è ${v('il re avversario', 'il tuo re')} a dover cedere il passo${lvl === 'pro' ? ' (o muovere un pedone)' : ''}.`);
  if (f.passed != null && !f.promo) add(f.passed < 4 ? 62 : 42, 'passed', `Fa avanzare un [[pedone passato]]: ${f.passed === 1 ? 'manca un solo passo' : `mancano ${f.passed} passi`} alla promozione.`);
  if (f.develop) add(38, 'develop', `Aiuta lo [[sviluppo]]: ${the(f.type)} lascia la casa di partenza ed entra in gioco.`);
  if (f.center) add(41, 'center', `Occupa il [[centro]] con un pedone.`);
  else if (f.centerHits) add(lvl === 'pro' ? 36 : 34, 'center', `Da ${f.mv.to} ${the(f.type)} controlla ${f.centerHits.length > 1 ? 'le case centrali' : 'la casa centrale'} ${list(f.centerHits)}${f.develop || lvl !== 'base' ? '' : ', nel [[centro]]'}.`);
  if (f.open) add(37, 'file', `Porta la torre sulla [[colonna aperta]] ${f.open}, dove nessun pedone la ostacola.`);
  if (f.escort) add(54, 'king', `Il re accompagna il [[pedone passato]] in ${f.escort[0]}: controlla ${f.escort[1].length > 1 ? 'le case' : 'la casa'} ${list(f.escort[1])} sul suo cammino.`);
  if (f.kingIn) add(39, 'king', `Avvicina il re al centro: con pochi pezzi rimasti, il re diventa un pezzo attivo.`);
  return o.sort((x, y) => y.w - x.w);
}

const HINT = {
  mate: 'C’è un matto. Cerca tutti gli scacchi possibili e controlla se il re ha una via di fuga.',
  promo: 'Guarda i tuoi pedoni più avanzati.', fork: 'Cerca una mossa che attacchi due cose insieme.',
  capture: 'Controlla le catture: c’è qualcosa che puoi prendere con vantaggio.', recapture: 'L’avversario ha appena catturato: puoi riprendere?',
  trade: 'Valuta uno scambio di pezzi.', disc: 'Un tuo pezzo ne sta coprendo un altro: che succede se si sposta?',
  pin: 'Cerca due pezzi avversari allineati sulla stessa linea.', skewer: 'Cerca due pezzi avversari allineati sulla stessa linea.',
  move: 'Un tuo pezzo è in pericolo: mettilo al sicuro.', defend: 'Un tuo pezzo è in pericolo e va protetto.',
  attack: 'Cerca un pezzo avversario poco difeso da attaccare.', check: 'Considera gli scacchi: costringono l’avversario a rispondere.',
  castle: 'Pensa alla sicurezza del tuo re.', king: 'In questa fase il re può essere un pezzo attivo.',
  passed: 'Hai un pedone che può correre.', develop: 'Quali tuoi pezzi non sono ancora entrati in gioco?',
  center: 'Chi controlla le case centrali? Migliora la tua presenza lì.', file: 'Cerca una linea libera per una torre.',
  parry: 'Prima di tutto: che cosa minaccia l’avversario?', none: 'Non c’è un colpo tattico evidente: confronta con calma le mosse dei tuoi pezzi meno attivi.',
};

/* ---------- minaccia dell'avversario ---------- */
export function nullFen(fen) { // stessa posizione, ma tocca all'avversario
  if (new Chess(fen).inCheck()) return null;
  const x = fen.split(' '); x[1] = other(x[1]); x[3] = '-';
  try { const c = new Chess(x.join(' ')); return c.moves().length ? c.fen() : null; } catch { return null; }
}
export function threatOf(nfen, line, myBest) {
  if (!nfen || !line?.pv.length) return null;
  const f = facts(nfen, line.pv[0]), m = material(nfen, line.pv, 6), gain = toCp(line.score) + toCp(myBest);
  const real = line.score.mate > 0 || (gain >= 130 && (m.net >= 1 || f.capture?.see > 0));
  return { uci: line.pv[0], mv: f.mv, f, m, mate: line.score.mate > 0 ? line.score.mate : 0, real };
}
export function sayOpponent(fenBefore, uci, threat, lvl, prev) {
  const out = [];
  if (uci) {
    const f = facts(fenBefore, uci, prev), r = reasons(f, 'lui', lvl).slice(0, lvl === 'base' ? 1 : 2);
    out.push(...r.map(x => x.t));
    if (f.check && !out.some(t => /scacco/i.test(t))) out.push('Ti dà scacco: devi rispondere subito.');
  }
  if (threat?.real) {
    const s = sayMove(threat.mv, lvl);
    out.push(threat.mate ? `Attenzione: minaccia ${s} con matto${threat.mate > 1 ? ` in ${threat.mate}` : ''}.` : `Minaccia ${s}${threat.m.net >= 1 ? `, con cui ${sayMaterial(threat.m, 'lui')}` : ''}.`);
  } else if (threat) out.push(`Non vedo una minaccia immediata.${lvl === 'base' ? '' : ` Se potesse muovere ancora, giocherebbe ${sanIt(threat.mv.san)}.`}`);
  if (!out.length) out.push('Lo scopo di questa mossa non si ricava con certezza dai dati.');
  return out;
}
function parries(fen, uci, th) {
  if (!th?.real) return false;
  const c = new Chess(fen); c.move(parseUci(uci));
  const b = mapOf(c);
  let m; try { m = c.move(parseUci(th.uci)); } catch { return true; }
  if (th.mate === 1) return !c.isCheckmate();
  if (th.mate || !th.f.capture) return false;
  return !m.captured || see(b, m.from, m.to) <= 0;
}

/* ---------- mossa migliore ---------- */
export function explainBest(fen, lines, threat, lvl, prev) {
  const best = lines[0], f = facts(fen, best.pv[0], prev), m = material(fen, best.pv), out = [], tail = [];
  const rs = reasons(f, 'tu', lvl);
  let hint = rs[0]?.hint || 'none';
  if (!f.mate && best.score.mate > 0) { hint = 'mate'; out.push(`Porta a un matto forzato in ${best.score.mate}: l’avversario non può evitarlo.`); }
  if (parries(fen, best.pv[0], threat)) {
    out.push(`Ferma la minaccia: ${sayMove(threat.mv, lvl)}.`);
    if (!rs.length || rs[0].w < 70) hint = 'parry';
  }
  if (new Chess(fen).moves().length === 1) out.push('È l’unica mossa legale.');
  const max = lvl === 'pro' ? 3 : 2;
  out.push(...rs.slice(0, Math.max(1, max - out.length)).map(x => x.t));
  if (!f.mate && !(best.score.mate > 0)) {
    const say = sayMaterial(m, 'tu');
    if (m.net >= 1 && say && !(f.capture?.free && m.net === VAL[f.capture.type])) tail.push(`Nella continuazione prevista ${say}.`);
    else if (m.net <= -1 && f.sac) tail.push(`È un [[sacrificio]]: nella continuazione prevista ${say}, ma per Stockfish resta la scelta migliore.`);
    else if (m.net <= -1) tail.push(`Nella continuazione prevista ${say}, ma le altre mosse valutate non sono migliori.`);
  }
  if (!out.length && !tail.length) out.push('Stockfish la preferisce, ma dai dati non ricavo un motivo semplice e certo: probabilmente conta un insieme di piccoli vantaggi.');
  if (!f.mate) {
    const gap = lines[1] ? toCp(best.score) - toCp(lines[1].score) : 0;
    const ev = cap(sayEval(best.score));
    if (!(best.score.mate > 0)) tail.push(`Dopo questa mossa ${ev[0].toLowerCase() + ev.slice(1)}${lvl === 'base' ? '' : ` (${fmt(best.score)})`}${gap >= 150 && best.score.mate == null ? ', e nessun’altra mossa ottiene altrettanto' : ''}.`);
  }
  return { mv: f.mv, text: [...out, ...tail].slice(0, 4), hint: HINT[hint], main: out[0] || tail[0] };
}
export function explainAlt(fen, line, best, threat, lvl) {
  const f = facts(fen, line.pv[0]), d = toCp(best.score) - toCp(line.score), m = material(fen, line.pv), mb = material(fen, best.pv);
  const reply = line.pv[1] && lineMoves(fen, line.pv, 2)[1]?.san;
  let t;
  if (f.mate) t = 'Anche questa dà scacco matto.';
  else if (line.score.mate < 0) t = `Permette all’avversario un matto in ${-line.score.mate}${reply ? `, a partire da ${reply}` : ''}.`;
  else if (best.score.mate > 0) t = line.score.mate > 0 ? (line.score.mate <= best.score.mate ? 'Porta al matto altrettanto in fretta.' : `Vince anche questa, ma il matto arriva più tardi (in ${line.score.mate}).`) : 'Lascia sfuggire il matto forzato.';
  else if (d < 20) t = 'Vale quasi quanto la migliore: puoi giocarla tranquillamente.';
  else if (f.stalemate) t = 'Porta allo stallo, cioè alla patta.';
  else if (threat?.real && parries(fen, best.pv[0], threat) && !parries(fen, line.pv[0], threat) && line.pv[1] === threat.uci) t = `Non ferma la minaccia: ${sayMove(threat.mv, lvl)}.`;
  else if (m.net < mb.net && m.net <= -1) t = `Dopo ${reply} ${sayMaterial(m, 'tu')} nella continuazione prevista.`;
  else if (m.net < mb.net) t = mb.net >= 1 ? `Non ottiene lo stesso materiale: con la mossa migliore ${sayMaterial(mb, 'tu')}.` : 'Ottiene meno materiale nella continuazione prevista.';
  else t = `È ${d < 60 ? 'un po’' : d < 150 ? '' : 'nettamente'} meno efficace${reply ? ` dopo ${reply}` : ''}, ma non c’è un singolo motivo concreto da indicare.`.replace('  ', ' ');
  return { mv: f.mv, text: t, score: line.score };
}

/* ---------- giudizio sulla mossa giocata ---------- */
export const GRADES = { top: 'Ottima', good: 'Buona', soso: 'Imprecisa', bad: 'Errore', awful: 'Errore grave' };
// before: analisi prima della mossa; after: analisi dopo (punteggio di chi deve rispondere)
export function review(fen, uci, before, after, lvl, prev) {
  const best = before.lines[0], f = facts(fen, uci, prev), isBest = best.pv[0] === uci, bestF = facts(fen, best.pv[0], prev);
  const sc = f.mate ? { mate: 1 } : f.draw ? { cp: 0 } : after ? neg(after.lines[0].score) : { cp: 0 };
  const loss = isBest || f.mate ? 0 : Math.max(0, win(toCp(best.score)) - win(toCp(sc)));
  const grade = loss < 2 ? 'top' : loss < 6 ? 'good' : loss < 12 ? 'soso' : loss < 22 ? 'bad' : 'awful';
  const t = [], rs = reasons(f, 'tu', lvl), better = sayMove(bestF.mv, lvl), bestWhy = reasons(bestF, 'tu', lvl)[0]?.t;
  if (f.mate) t.push('Scacco matto!');
  else if (loss < 6) {
    t.push(isBest ? 'È proprio la prima scelta di Stockfish.' : grade === 'top' ? 'Vale quanto la prima scelta di Stockfish.' : `Solida, anche se ${better} era un po’ più precisa.`);
    if (rs[0]) t.push(rs[0].t);
  } else {
    if (f.stalemate) t.push('Porta allo stallo: la partita finisce patta.');
    else if (f.draw || !after) t.push('Porta alla patta.');
    else {
      const pv = after.lines[0].pv, m = material(f.mv.after, pv), rep = pv[0] && facts(f.mv.after, pv[0], f.mv), r = rep && sayMove(rep.mv, lvl);
      if (after.lines[0].score.mate > 0) t.push(`Permette ${r} con matto${after.lines[0].score.mate > 1 ? ` in ${after.lines[0].score.mate}` : ''}.`);
      else if (m.net >= 1) t.push(`Dopo ${r} l’avversario ${sayMaterial(m, 'lui')} nella continuazione prevista.`);
      else if (f.left && rep?.capture) t.push(`Lascia in pericolo ${mine(f.left[0], 'tu')} in ${f.left[1]}: la risposta migliore è ${r}.`);
      else if (r) t.push(`Non perdi materiale subito, ma la posizione peggiora: la risposta migliore è ${r}.`);
    }
    if (best.score.mate > 0) t.push(`Avevi un matto in ${best.score.mate} con ${better}.`);
    else t.push(`Era meglio ${better}.${bestWhy ? ' ' + bestWhy : ''}`);
  }
  return { mv: f.mv, grade, text: t, from: best.score, to: sc };
}
export function endText(c) {
  if (c.isCheckmate()) return `Scacco matto: vince il ${c.turn() === 'w' ? 'Nero' : 'Bianco'}.`;
  if (c.isStalemate()) return 'Stallo: chi deve muovere non ha mosse legali e non è sotto scacco. Patta.';
  if (c.isInsufficientMaterial()) return 'Patta: nessuno ha abbastanza pezzi per dare matto.';
  if (c.isThreefoldRepetition()) return 'Patta: la stessa posizione si è ripetuta tre volte.';
  if (c.isDrawByFiftyMoves()) return 'Patta: cinquanta mosse senza catture né mosse di pedone.';
  return '';
}
