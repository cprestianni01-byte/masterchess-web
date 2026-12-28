import { Chess } from './chess.js';
import { Engine } from './engine.js';
import * as X from './explain.js';

const $ = id => document.getElementById(id), START = new Chess().fen(), WASM = 1845971;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const POWER = ['Primi passi', 'Facile', 'Tranquillo', 'Intermedio', 'Impegnativo', 'Forte', 'Molto forte', 'Massimo'];
let S = { mode: 'play', me: 'w', power: 3, lvl: 'base', auto: true, start: START, moves: [], at: 0, flip: false, seen: {} };
let pos = [], sel = null, preview = null, hint = 0, tick = 0, view = {}, thinking = '', dead = '';
const cache = new Map();

/* ---------- stato ---------- */
const KEY = 'perche-mossa';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
function replay() {
  const c = new Chess(S.start); pos = [{ fen: c.fen(), mv: null }];
  for (const u of S.moves) { const mv = c.move(X.parseUci(u)); pos.push({ fen: mv.after, mv }); }
}
function chessAt(i) { const c = new Chess(S.start); for (const u of S.moves.slice(0, i)) c.move(X.parseUci(u)); return c; }
const turn = i => pos[i].fen.split(' ')[1];
const myTurn = () => !dead && !preview && (S.mode === 'study' || turn(S.at) === S.me) && !chessAt(S.at).isGameOver();

/* ---------- motore ---------- */
const eng = new Engine(n => { $('status').textContent = `Carico Stockfish… ${Math.min(100, Math.round(n / WASM * 100))}%`; });
const key = i => S.start + S.moves.slice(0, i).join();
const uciPos = i => `fen ${S.start}${i ? ' moves ' + S.moves.slice(0, i).join(' ') : ''}`;
async function analyse(i) {
  const k = key(i); if (cache.has(k)) return cache.get(k);
  if (chessAt(i).isGameOver()) return null;
  const r = await eng.search(uciPos(i), { multipv: 3, movetime: 1300, depth: 16 });
  if (r?.lines.length) cache.set(k, r);
  return r;
}
async function threat(i, a) {
  const k = 'T' + key(i); if (cache.has(k)) return cache.get(k);
  const nf = X.nullFen(pos[i].fen); let t = null;
  if (nf) { const r = await eng.search('fen ' + nf, { movetime: 500, depth: 13 }); if (!r) return undefined; t = X.threatOf(nf, r.lines[0], a.lines[0].score); }
  cache.set(k, t); return t;
}
async function computer(i) {
  const p = S.power, wild = [0, 260, 140, 70][p], o = wild ? { multipv: 10, depth: 7, movetime: 600 } : { depth: [0, 0, 0, 0, 6, 8, 11, 14, 18][p], skill: [0, 0, 0, 0, 3, 8, 13, 18, 20][p], movetime: 1500 };
  const [r] = await Promise.all([eng.search(uciPos(i), o), new Promise(ok => setTimeout(ok, 500))]);
  if (!r) return null;
  if (!wild) return r.best;
  const top = X.toCp(r.lines[0].score), w = r.lines.map(l => Math.exp((X.toCp(l.score) - top) / wild));
  let x = Math.random() * w.reduce((a, b) => a + b);
  return (r.lines.find((_, j) => (x -= w[j]) <= 0) || r.lines[0]).pv[0];
}

async function go() {
  const t = ++tick, i = S.at, live = () => t === tick; eng.cancel();
  sel = preview = null; hint = 0; view = {}; dead = ''; save();
  const c = chessAt(i), over = c.isGameOver(), mine = S.mode === 'study' || turn(i) === S.me;
  thinking = over ? '' : 'Analizzo la posizione…'; render();
  try {
    await eng.ready; if (!live()) return;
    let a = null;
    if (!over) { a = await analyse(i); if (!live() || !a) return; view.a = a; }
    if (over) view.over = X.endText(c);
    if (!over && mine) { const th = await threat(i, a); if (!live() || th === undefined) return; view.th = th; view.advice = true; }
    // giudizio: in analisi l'ultima mossa, in partita la mia ultima mossa
    const j = S.mode === 'study' ? i : i && pos[i].mv.color === S.me ? i : i - 1;
    if (j > 0) {
      if (!cache.has(key(j - 1))) { thinking = 'Valuto la mossa giocata…'; render(); }
      const b = await analyse(j - 1), d = j === i ? a : await analyse(j);
      if (!live()) return; if (b) view.rev = { j, b, d };
    }
    thinking = ''; render();
    if (!over && !mine && i === S.moves.length) {
      thinking = 'Il computer sta pensando…'; render();
      const u = await computer(i); if (!live() || !u) return;
      S.moves.push(u); S.at++; replay(); go();
    }
  } catch (e) { if (live()) { dead = 'Stockfish non si è avviato: ricarica la pagina o aggiorna il browser.'; console.error(e); render(); } }
}
function play(u) { S.moves = [...S.moves.slice(0, S.at), u]; S.at++; replay(); go(); }

/* ---------- pezzi ---------- */
const BASE = '<path d="M11 39.500h23v-3.500c0-2-1.500-3-3.500-3h-16c-2 0-3.500 1-3.500 3z"/>', dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const SHAPE = {
  p: '<path d="M22.500 9a6 6 0 0 1 4 10.500H29v3h-3c.5 4.500 2 8 5 10.500H14c3-2.500 4.500-6 5-10.500h-3v-3h2.500A6 6 0 0 1 22.500 9z"/>' + BASE,
  r: '<path d="M12 8h5v4h3V8h5v4h3V8h5v9l-3.500 3.500L31 33H14l1.500-12.500L12 17z"/>' + BASE + '<path class="x" d="M15.500 20.500h14"/>',
  n: '<path d="M14 33c0-6 6-8 7-12.500-2 1.500-4 2-5.500 2.500-1 1.500-2.500 2.300-4 1.500-1.700-.8-2.500-2.500-1.700-4.200 1.400-3 3.400-5 4.200-8 .5-1.800 2-3.300 4-4.300l.5-4 4 3.500c7.500 1 11.500 8.500 11.500 17 0 3-.5 6-1 8.500z"/>' + BASE + '<path class="x" d="M17.500 13.500h1.500M27 12c3 3 4 8 3.500 14"/>',
  b: dot(22.5, 7.5, 2.6) + '<path d="M22.500 10c5 3.500 8 8 8 12.500 0 3-1.500 5-4 6.500l2 4h-12l2-4c-2.500-1.500-4-3.500-4-6.500 0-4.500 3-9 8-12.500z"/>' + BASE + '<path class="x" d="M25.500 16.500l-4 6.500M18.500 29h8"/>',
  q: '<path d="M8.500 14l6.500 8.500L16.500 10l6 11 6-11L30 22.500l6.500-8.500L32 33H13z"/>' + [[8.5, 12.5], [16.5, 8.5], [28.5, 8.5], [36.5, 12.5]].map(([x, y]) => dot(x, y, 2.3)).join('') + BASE + '<path class="x" d="M14 28.500h17"/>',
  k: '<path d="M21 4h3v3h3v3h-3v4h-3v-4h-3V7h3z"/><path d="M22.500 13.500c3 0 4.500 2 4.500 4 0 1-.3 2-1 2.800 4-2.600 9.500-1 9.500 4.200 0 3.500-2.500 6-4 8.500h-18c-1.500-2.500-4-5-4-8.500 0-5.200 5.500-6.800 9.500-4.200-.7-.8-1-1.800-1-2.800 0-2 1.500-4 4.500-4z"/>' + BASE + '<path class="x" d="M22.500 21.500V29M14 29h17"/>',
};
const NAMES = { p: 'pedone', n: 'cavallo', b: 'alfiere', r: 'torre', q: 'donna', k: 're' };
const svg = p => `<svg viewBox="0 0 45 45" class="${p.color}" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round">${SHAPE[p.type]}</svg>`;

/* ---------- disegno ---------- */
const flipped = () => (S.me === 'b') !== S.flip;
const rich = s => esc(s.replaceAll("'", '’')).replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, k, t) => `<button class="term" data-term="${k}">${t || k}</button>`);
// Ai principianti ogni termine viene spiegato la prima volta che compare
function prose(xs, slot) {
  const at = key(S.at) + slot; let out = xs.map(rich).join(' '), defs = '';
  for (const [, k] of xs.join(' ').matchAll(/\[\[([^\]|]+)/g)) {
    if (S.lvl === 'base' && !S.seen[k]) S.seen[k] = at;
    if ((S.lvl === 'base' && S.seen[k] === at) || view.term === k + slot) if (!defs.includes(`<b>${k}</b>`)) defs += `<p class="def"><b>${k}</b>: ${esc(X.GLOSSARY[k])}</p>`;
  }
  return `<div data-slot="${slot}" style="display:grid;gap:8px"><p>${out}</p>${defs}</div>`;
}
function drawBoard(advice) {
  const p = preview || pos[S.at], c = new Chess(p.fen), last = preview || pos[S.at].mv, files = 'abcdefgh', fl = flipped();
  const legal = sel && !preview ? c.moves({ square: sel, verbose: true }) : [], can = myTurn(), shown = S.auto || hint > 2, from = advice && !shown && hint === 2 ? advice.mv.from : null;
  let h = '';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const x = fl ? 7 - f : f, y = fl ? r + 1 : 8 - r, sq = files[x] + y, q = c.get(sq), to = legal.find(m => m.to === sq);
    const k = [(x + y) % 2 ? 'd' : '', last && (last.from === sq || last.to === sq) ? 'last' : '', sel === sq ? 'sel' : '', from === sq ? 'hint' : '', to ? 'go' + (to.captured ? ' cap' : '') : '', q?.type === 'k' && q.color === c.turn() && c.inCheck() ? 'chk' : '', can && q?.color === c.turn() ? 'grab' : ''].filter(Boolean).join(' ');
    h += `<button data-sq="${sq}" class="${k}" aria-label="${sq}${q ? `, ${NAMES[q.type]} ${(q.color === 'w' ? 'bianc' : 'ner') + ('rq'.includes(q.type) ? 'a' : 'o')}` : ''}">${q ? svg(q) : ''}${f ? '' : `<i class="r">${y}</i>`}${r < 7 ? '' : `<i class="f">${files[x]}</i>`}</button>`;
  }
  const act = document.activeElement?.dataset?.sq; $('board').innerHTML = h;
  if (act) $('board').querySelector(`[data-sq=${act}]`)?.focus({ preventScroll: true });
  $('arrow').innerHTML = '';
  if (advice && shown && !preview) {
    const at = s => { const x = files.indexOf(s[0]), y = 8 - s[1]; return fl ? [7.5 - x, 7.5 - y] : [x + .5, y + .5]; };
    const [x1, y1] = at(advice.mv.from), [x2, y2] = at(advice.mv.to), d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d, P = (a, b) => `${x1 + ux * a - uy * b},${y1 + uy * a + ux * b}`, e = d - .1, n = e - .42;
    $('arrow').innerHTML = `<polygon fill="#f0532d" fill-opacity=".82" points="${[P(.3, .09), P(n, .09), P(n, .26), P(e, 0), P(n, -.26), P(n, -.09), P(.3, -.09)].join(' ')}"/>`;
  }
}
function render() {
  const i = S.at, fen = pos[i].fen, { a, th, rev } = view, prev = pos[i].mv;
  const adv = view.advice && X.explainBest(fen, a.lines, th, S.lvl, prev), shown = S.auto || hint > 2;
  drawBoard(adv);
  // barra: sempre dal punto di vista del Bianco
  let sc = a && (turn(i) === 'w' ? a.lines[0].score : X.neg(a.lines[0].score));
  const c = view.over ? chessAt(i) : null;
  if (c) sc = c.isCheckmate() ? { mate: c.turn() === 'w' ? -1 : 1 } : { cp: 0 };
  if (sc) {
    const w = sc.mate != null ? (sc.mate > 0 ? 100 : 0) : X.win(sc.cp), fl = flipped();
    $('fill').style.width = w + '%'; $('track').style.direction = fl ? 'rtl' : 'ltr';
    $('num').textContent = c ? (c.isCheckmate() ? (c.turn() === 'w' ? '0–1' : '1–0') : '½–½') : X.fmt(sc);
    $('track').setAttribute('aria-label', `Valutazione ${$('num').textContent}, positiva se è meglio il Bianco`);
  }
  $('prev').hidden = !preview;
  const st = $('status'); st.className = view.over ? 'end' : '';
  st.textContent = dead || view.over || thinking || `${S.mode === 'study' ? `Tocca al ${turn(i) === 'w' ? 'Bianco' : 'Nero'}` : turn(i) === S.me ? 'Tocca a te' : 'Tocca al computer'}${new Chess(fen).inCheck() ? ', sotto scacco' : ''}.`;

  let h = '';
  if (rev) {
    const m = pos[rev.j], r = X.review(pos[rev.j - 1].fen, S.moves[rev.j - 1], rev.b, rev.d, S.lvl, pos[rev.j - 1].mv);
    h = `<div class="card plain"><p><span class="grade ${r.grade}">${X.GRADES[r.grade]}</span><b>${S.mode === 'study' ? `Mossa del ${m.mv.color === 'w' ? 'Bianco' : 'Nero'}` : 'La tua mossa'}: ${X.sanIt(m.mv.san)}</b></p>${prose(r.text, 'rev')}${S.lvl === 'pro' && rev.d ? `<p class="sub">Valutazione per chi ha mosso: da ${X.fmt(r.from)} a ${X.fmt(r.to)}</p>` : ''}</div>`;
  }
  $('review').innerHTML = h; h = '';
  if (adv && (prev || th?.real)) h = `<div class="card plain"><h2>${prev ? `${S.mode === 'study' ? 'Che cosa vuole' : 'L’avversario ha giocato'} ${X.sanIt(prev.san)}` : 'Attenzione'}</h2>${prose(X.sayOpponent(i ? pos[i - 1].fen : fen, i ? S.moves[i - 1] : null, th, S.lvl, i > 1 ? pos[i - 1].mv : null), 'opp')}</div>`;
  $('opp').innerHTML = h; h = '';
  if (adv) {
    const seg = `<div class="seg"><button data-auto="1" aria-pressed="${S.auto}">Soluzione subito</button><button data-auto="" aria-pressed="${!S.auto}">Prima ci penso</button></div>`;
    if (!shown) h = `<h2>Trova la mossa migliore</h2>${hint ? `<p>${esc(adv.hint)}</p>` : '<p>Osserva la posizione, poi muovi. Se ti blocchi, chiedi un indizio.</p>'}${hint > 1 ? `<p><b>Pezzo da muovere: ${NAMES[adv.mv.piece]} in ${adv.mv.from}.</b></p>` : ''}<div class="row"><button class="main" data-hint>${['Dammi un indizio', 'Quale pezzo?', 'Mostra la soluzione'][hint]}</button></div>`;
    else {
      const ln = X.lineMoves(fen, a.lines[0].pv, S.lvl === 'base' ? 6 : 10);
      view.line = ln;
      h = `<div><span class="sub">Mossa migliore</span><p class="big">${esc(X.sayMove(adv.mv, S.lvl).replace(/^./, x => S.lvl === 'base' ? x.toUpperCase() : x))}</p></div>${prose(adv.text, 'best')}
<div class="alt"><p class="sub" style="margin-bottom:6px">Continuazione prevista (tocca per vederla)</p><div class="chips">${ln.map((m, j) => `<button data-ply="${j}" aria-pressed="${preview === m}">${m.color === 'w' ? m.n + '. ' : j ? '' : m.n + '… '}${m.san}</button>`).join('')}</div></div>
${a.lines.slice(1).map(l => { const z = X.explainAlt(fen, l, a.lines[0], th, S.lvl); return `<div class="alt"><b>Alternativa: ${esc(X.sayMove(z.mv, S.lvl))}</b>${S.lvl === 'base' ? '' : ` (${X.fmt(z.score)})`}${prose([z.text], 'alt' + l.pv[0])}</div>`; }).join('')}
${S.lvl === 'pro' ? `<p class="sub">Profondità ${a.lines[0].depth} semimosse, punteggi per chi muove</p>` : ''}`;
    }
    h = `<div class="card">${h}${seg}</div>`;
  }
  $('best').innerHTML = h;
  $('hist').hidden = !S.moves.length;
  $('moves').innerHTML = pos.slice(1).map((p, j) => { const n = p.mv.before.split(' ')[5]; return `${p.mv.color === 'w' ? `<span>${n}.</span>` : j ? '' : `<span>${n}…</span>`}<button data-at="${j + 1}"${j + 1 === i ? ' aria-current="true"' : ''}>${X.sanIt(p.mv.san)}</button>`; }).join('');
  for (const b of $('lvl').children) b.setAttribute('aria-pressed', b.dataset.v === S.lvl);
  $('undo').disabled = !S.moves.length; $('bk').disabled = !i; $('fw').disabled = i >= S.moves.length;
  save();
}

/* ---------- mosse sulla scacchiera ---------- */
function tryMove(from, to) {
  const ms = new Chess(pos[S.at].fen).moves({ square: from, verbose: true }).filter(m => m.to === to);
  if (!ms.length) return false;
  if (!ms[0].promotion) { play(from + to); return true; }
  const box = $('promo').querySelector('div');
  box.innerHTML = ['q', 'r', 'b', 'n'].map(t => `<button data-p="${t}" aria-label="${NAMES[t]}">${svg({ type: t, color: ms[0].color })}</button>`).join('');
  box.onclick = e => { const b = e.target.closest('[data-p]'); if (b) { $('promo').close(); play(from + to + b.dataset.p); } };
  $('promo').showModal(); return true;
}
function tap(sq) {
  if (!myTurn()) return;
  if (sel && sel !== sq && tryMove(sel, sq)) return;
  const q = new Chess(pos[S.at].fen).get(sq);
  sel = q && q.color === turn(S.at) && sel !== sq ? sq : null; render();
}
let drag = null, skip = false;
$('board').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-sq]'); if (!b || e.button) return;
  skip = false; if (b.classList.contains('grab')) { drag = { sq: b.dataset.sq, x: e.clientX, y: e.clientY, size: b.offsetWidth }; try { b.releasePointerCapture(e.pointerId); } catch {} }
});
addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.g && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
    sel = drag.sq; render(); const s = $('board').querySelector(`[data-sq=${sel}] svg`);
    if (!s) return (drag = null);
    drag.g = s.cloneNode(true); drag.g.id = 'ghost'; drag.g.style.width = drag.g.style.height = drag.size * 1.25 + 'px'; document.body.append(drag.g); s.style.opacity = .25;
  }
  if (drag.g) { drag.g.style.left = e.clientX + 'px'; drag.g.style.top = e.clientY + 'px'; }
});
const drop = e => {
  if (!drag) return; const d = drag; drag = null; if (!d.g) return;
  d.g.remove(); skip = true; setTimeout(() => (skip = false), 50);
  const sq = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]')?.dataset.sq;
  if (!sq || !myTurn() || !tryMove(d.sq, sq)) { sel = null; render(); }
};
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
$('board').addEventListener('click', e => { const b = e.target.closest('[data-sq]'); if (b && !skip) tap(b.dataset.sq); });

/* ---------- comandi ---------- */
const jump = n => { S.at = Math.max(0, Math.min(S.moves.length, n)); go(); };
$('undo').onclick = () => {
  S.moves = S.moves.slice(0, S.at || S.moves.length); S.moves.pop();
  if (S.mode === 'play') { replay(); while (S.moves.length && turn(S.moves.length) !== S.me) { S.moves.pop(); } }
  S.at = S.moves.length; replay(); go();
};
$('flip').onclick = () => { S.flip = !S.flip; render(); };
$('bk').onclick = () => jump(S.at - 1); $('fw').onclick = () => jump(S.at + 1);
$('back').onclick = () => { preview = null; render(); };
$('copy').onclick = async () => { let t = 'Copiato'; try { await navigator.clipboard.writeText(chessAt(S.moves.length).pgn()); } catch { t = 'Non riuscito'; } $('copy').textContent = t; setTimeout(() => ($('copy').textContent = 'Copia'), 1500); };
$('copy').setAttribute('aria-label', 'Copia la partita in PGN');
addEventListener('keydown', e => { if (e.target.matches('input,textarea') || document.querySelector('dialog[open]')) return; if (e.key === 'ArrowLeft' && S.at) jump(S.at - 1); if (e.key === 'ArrowRight' && S.at < S.moves.length) jump(S.at + 1); });
$('lvl').onclick = e => { const v = e.target.dataset.v; if (v) { S.lvl = v; preview = null; render(); } };
$('right').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.term) { const k = d.term + b.closest('[data-slot]').dataset.slot; view.term = view.term === k ? null : k; render(); }
  else if ('hint' in d) { hint++; render(); }
  else if ('auto' in d) { S.auto = !!d.auto; hint = 0; preview = null; render(); }
  else if (d.ply) { preview = view.line[d.ply]; sel = null; const y = scrollY; render(); scrollTo(0, innerWidth < 900 ? 0 : y); }
  else if (d.at) jump(+d.at);
});
let N = {};
const drawSetup = () => {
  for (const [id, v] of [['mode', N.mode], ['side', N.me]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v);
  $('lp').hidden = N.mode !== 'play'; $('li').hidden = N.mode === 'play'; $('pname').textContent = `${N.power} di 8, ${POWER[N.power - 1].toLowerCase()}`;
};
$('new').onclick = () => { N = { mode: S.mode, me: S.me, power: S.power }; $('power').value = N.power; $('err').textContent = ''; drawSetup(); $('setup').showModal(); };
$('mode').onclick = e => { if (e.target.dataset.v) { N.mode = e.target.dataset.v; drawSetup(); } };
$('side').onclick = e => { if (e.target.dataset.v) { N.me = e.target.dataset.v; drawSetup(); } };
$('power').oninput = e => { N.power = +e.target.value; drawSetup(); };
$('cancel').onclick = () => $('setup').close();
$('start').onclick = () => {
  let start = START, moves = []; const t = $('imp').value.trim();
  if (N.mode === 'study' && t) {
    try {
      if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}(\s|$)/.test(t)) { const x = t.split(/\s+/), d = ['', 'w', '-', '-', '0', '1']; start = new Chess(d.map((v, i) => x[i] || v).join(' ')).fen(); }
      else { const c = new Chess(); c.loadPgn(t); moves = c.history({ verbose: true }).map(m => m.lan); start = c.getHeaders().FEN || START; if (!moves.length) throw 0; }
    } catch { $('err').textContent = 'Non riesco a leggere questo testo: controlla che sia una posizione FEN o una partita PGN valida.'; return; }
  }
  Object.assign(S, N, { start, moves, at: moves.length, flip: false }); $('imp').value = ''; $('setup').close(); replay(); go();
};

function boot(d) {
  let old = d?.S; try { old ||= JSON.parse(localStorage.getItem(KEY)); } catch {}
  try { if (old?.moves) { S = { ...S, ...old }; replay(); if (!pos[S.at]) S.at = S.moves.length; } } catch { S = { ...S, start: START, moves: [], at: 0 }; }
  replay(); go();
}
window.claude?.hot?.snapshot(() => ({ S }));
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
