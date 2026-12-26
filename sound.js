'use strict';
// Sunete înregistrate (vezi sounds/LICENTE.txt), redate prin Web Audio ca să pornească imediat.
// Pe iPhone și iPad, Web Audio tace pe silențios și uneori după ce pagina a stat ascunsă.
// Acolo folosim elemente <audio>, „deblocate” la prima atingere ca să poată porni apoi și singure.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const QUIET = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
const Phone = {
  pool: [], at: 0, spare: [],
  unlock() {
    if (this.pool.length) return;
    const make = () => { const a = new Audio(); a.setAttribute('playsinline', ''); a.src = QUIET; for (const e of ['playing', 'pause', 'ended']) a.addEventListener(e, () => Sound.stopBtn()); a.load(); a.play().catch(() => {}); return a; };
    this.pool = Array.from({ length: 5 }, make); this.spare = Array.from({ length: 4 }, make);
  },
  play(n) { this.unlock(); const a = this.pool[this.at++ % this.pool.length]; a.src = `sounds/${n}.mp3`; a.play().catch(e => Sound.fail(e)); Sound.stopBtn(); },
  on() { return this.pool.some(a => !a.paused && !a.ended && !a.src.startsWith('data:')); },
  loop(n, sec, slot) { // două playere care se schimbă între ele, suprapuse o secundă
    this.unlock(); const els = this.spare.slice(slot, slot + 2), st = { on: true };
    const go = k => {
      if (!st.on) return; const a = els[k]; let passed = false; const pass = () => { if (!passed && st.on) { passed = true; go(1 - k); } };
      a.ontimeupdate = () => { if (a.currentTime >= sec - 1.1) pass(); }; a.onended = pass;
      if (a.dataset.n !== n) { a.dataset.n = n; a.src = `sounds/${n}-ios.mp3`; } else a.currentTime = 0;
      a.play().catch(e => { if (st.on) Sound.fail(e); });
    };
    go(0); st.stop = () => { st.on = false; for (const a of els) { a.ontimeupdate = a.onended = null; a.pause(); } }; return st;
  },
};

const Sound = {
  ctx: null, loop: null, cover: null, yt: null, buf: {}, later: [], live: new Set(), cut: 0,
  stopBtn() { const on = !!(this.loop || this.cover || this.yt || this.live.size || Phone.on()); document.getElementById('hush').hidden = !on; document.body.classList.toggle('loud', on); },
  fail(e) { // spune pe ecran de ce nu se aude
    if (e?.name === 'AbortError') return;
    let t = document.getElementById('snderr');
    if (!t) { t = document.createElement('p'); t.id = 'snderr'; t.setAttribute('role', 'alert'); t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:88px;margin:0;padding:14px;border-radius:12px;background:#2b1710;color:#fff;font-weight:600;z-index:9'; document.body.append(t); }
    t.textContent = e?.name === 'NotAllowedError' ? 'Telefonul a oprit sunetul. Atinge ecranul și încearcă din nou.' : `Sunetul nu a pornit (${e?.name || 'eroare'}). Încearcă din nou.`;
    clearTimeout(this.ft); this.ft = setTimeout(() => t.remove(), 5000);
  },
  ac() {
    if (IOS) { Phone.unlock(); return null; }
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  load(n) {
    return this.buf[n] ||= fetch(`sounds/${n}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => this.ac().decodeAudioData(b, ok, no))).catch(e => { delete this.buf[n]; throw e; });
  },
  preload() { for (const n of ['kill', 'police', 'doctor', 'night', 'dawn', 'gavel', 'city', 'mafia', 'suspans']) this.load(n).catch(() => {}); },
  async play(n, delay = 0) {
    if (delay) { this.later.push(setTimeout(() => this.play(n), delay)); return; }
    if (IOS) return Phone.play(n);
    const c = this.ac(), cut = this.cut;
    try {
      const b = await this.load(n); if (cut !== this.cut) return; // s-a apăsat stop între timp
      const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.onended = () => { this.live.delete(s); this.stopBtn(); }; s.start(); this.live.add(s); this.stopBtn();
      if (this.loop) { const g = this.loop.gain.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.3, t, 0.1); g.setTargetAtTime(1, t + b.duration * 0.8, 0.8); } // suspansul se dă la o parte
    } catch (e) { this.fail(e); }
  },
  async start() {
    if (this.loop) return;
    this.stopYt(); if (IOS) { this.loop = Phone.loop('suspans', 50, 0); this.paint(); return; }
    const c = this.ac(), me = this.loop = { gain: c.createGain() }; this.paint();
    try {
      const b = await this.load('suspans'); if (this.loop !== me) return;
      const s = me.src = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = 49; // capetele se suprapun, deci nu se aude tăietura
      me.gain.gain.setValueAtTime(0.0001, c.currentTime); me.gain.gain.setTargetAtTime(1, c.currentTime, 0.9);
      s.connect(me.gain); me.gain.connect(c.destination); s.start(0, 1);
    } catch { if (this.loop === me) { this.loop = null; this.paint(); } }
  },
  stop() {
    const l = this.loop; this.loop = null; this.later.forEach(clearTimeout); this.later = []; this.paint();
    if (IOS) { l?.stop(); return; }
    if (l?.src) { const t = this.ctx.currentTime; l.gain.gain.cancelScheduledValues(t); l.gain.gain.setTargetAtTime(0, t, 0.35); l.src.stop(t + 2); }
  },
  async mask() { // murmur care acoperă vocile
    if (IOS) { if (this.cover) { this.cover.stop(); this.cover = null; } else this.cover = Phone.loop('masca', 32, 2); this.paint(); return; }
    const c = this.ac(), old = this.cover;
    if (old) { this.cover = null; this.paint(); if (old.src) { old.gain.gain.setTargetAtTime(0, c.currentTime, 0.2); old.src.stop(c.currentTime + 1.2); } return; }
    const me = this.cover = { gain: c.createGain() }; this.paint();
    try {
      const b = await this.load('masca'); if (this.cover !== me) return;
      const s = me.src = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = 31;
      me.gain.gain.setValueAtTime(0.0001, c.currentTime); me.gain.gain.setTargetAtTime(1, c.currentTime, 0.15);
      s.connect(me.gain); me.gain.connect(c.destination); s.start(0, 1);
    } catch { if (this.cover === me) { this.cover = null; this.paint(); } }
  },
  toggleYt(n, id) {
    if (this.yt === n) return this.stopYt();
    this.stop(); this.yt = n;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&loop=1&playlist=${id}`;
    f.allow = 'autoplay; encrypted-media'; f.allowFullscreen = true; f.title = 'Muzică de suspans';
    const box = document.getElementById('ytbox'); box.replaceChildren(f); box.hidden = false; this.paint();
  },
  stopYt() { this.yt = null; const b = document.getElementById('ytbox'); b.replaceChildren(); b.hidden = true; this.paint(); },
  all() { // oprește tot, pe loc
    this.cut++; for (const s of this.live) try { s.stop(); } catch {} this.live.clear(); for (const a of Phone.pool) if (!a.src.startsWith('data:')) a.pause();
    this.stop(); this.stopYt(); if (this.cover) this.mask(); this.stopBtn(); },
  paint() {
    this.stopBtn();
    const k = document.getElementById('maskbtn'); k.classList.toggle('on', !!this.cover); k.textContent = this.cover ? 'Oprește murmurul' : 'Acoperă vocile';
    const s = document.getElementById('synth'); s.classList.toggle('on', !!this.loop); s.textContent = this.loop ? 'Oprește suspansul' : 'Pornește suspansul';
    for (const n of [1, 2]) document.getElementById('yt' + n).classList.toggle('on', this.yt === n);
  },
};
