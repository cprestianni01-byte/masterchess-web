// Stockfish 19 lite (WebAssembly) in un Web Worker: la pagina resta sempre reattiva.
// Il worker riceve il file .wasm dalla pagina, così il caricamento può mostrare l'avanzamento.
const PRE = `let give;const got=new Promise(r=>give=r);
self.fetch=async()=>new Response(await got,{headers:{'Content-Type':'application/wasm'}});
addEventListener('message',e=>{if(e.data&&e.data.wasm){e.stopImmediatePropagation();give(e.data.wasm)}});
addEventListener('unhandledrejection',e=>postMessage('ERR '+e.reason));\n`;

export class Engine {
  constructor(onProgress) { this.chain = Promise.resolve(); this.gen = 0; this.ready = this.boot(onProgress); }
  async boot(onProgress) {
    const name = './stockfish-19-lite-single', [js, res] = await Promise.all([fetch(name + '.js').then(r => { if (!r.ok) throw Error('js ' + r.status); return r.text(); }), fetch(name + '.wasm')]);
    if (!res.ok) throw Error('wasm ' + res.status);
    const parts = [], rd = res.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onProgress?.(n += value.length); }
    const wasm = await new Blob(parts).arrayBuffer();
    this.w = new Worker(URL.createObjectURL(new Blob([PRE, js], { type: 'text/javascript' })) + '#stockfish.wasm');
    await new Promise((ok, ko) => {
      const t = setTimeout(() => ko(Error('Stockfish non risponde')), 30000);
      this.w.onerror = e => ko(Error(e.message || 'worker'));
      this.w.onmessage = e => { if (e.data === 'uciok') { clearTimeout(t); ok(); } else if (/^ERR /.test(e.data)) ko(Error(e.data)); };
      this.w.postMessage({ wasm }, [wasm]); this.w.postMessage('uci');
    });
    this.w.onmessage = e => this.onLine?.(e.data);
    this.w.postMessage('setoption name Hash value 32');
  }
  cancel() { this.gen++; if (this.busy) this.w.postMessage('stop'); }
  // → { lines:[{score,pv,depth}], best } oppure null se annullata
  search(pos, { multipv = 1, movetime = 1000, depth = 20, skill = 20 } = {}) {
    const gen = this.gen;
    const run = async () => {
      await this.ready;
      if (gen !== this.gen) return null;
      const lines = [];
      return new Promise(ok => {
        this.busy = true;
        this.onLine = s => {
          if (s.startsWith('info') && s.includes(' pv ') && !s.includes('bound')) {
            const g = r => s.match(r)?.[1], mate = g(/score mate (-?\d+)/);
            lines[g(/multipv (\d+)/) - 1] = { depth: +g(/ depth (\d+)/), score: mate != null ? { mate: +mate } : { cp: +g(/score cp (-?\d+)/) }, pv: g(/ pv (.+)$/).trim().split(' ') };
          } else if (s.startsWith('bestmove')) {
            this.busy = false; this.onLine = null;
            const best = s.split(' ')[1], L = lines.filter(Boolean), i = L.findIndex(l => l.pv[0] === best);
            if (skill === 20 && i > 0) L.unshift(...L.splice(i, 1));
            ok(gen === this.gen ? { lines: L, best } : null);
          }
        };
        for (const c of [`setoption name MultiPV value ${multipv}`, `setoption name Skill Level value ${skill}`, `position ${pos}`, `go depth ${depth} movetime ${movetime}`]) this.w.postMessage(c);
      });
    };
    return (this.chain = this.chain.then(run, run));
  }
}
