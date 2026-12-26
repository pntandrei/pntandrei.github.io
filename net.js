'use strict';
// Legătura dintre telefoane: mesaje criptate, trimise prin mai multe servere MQTT publice deodată.
// Fiecare mesaj conține starea completă și un număr de versiune, deci nu contează pe ce server ajunge primul.
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const BROKERS = (LOCAL && new URLSearchParams(location.search).get('broker')?.split(',')) || [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
  'wss://mqtt.eclipseprojects.io:443/mqtt',
  'wss://public:public@public.cloud.shiftr.io:443/mqtt', // cont public, cu parola publică a serviciului
];

const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('mafia.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('mafia.' + k) : localStorage.setItem('mafia.' + k, JSON.stringify(v)); } catch {} },
};
const rnd = (n, abc = 'abcdefghijkmnpqrstuvwxyz23456789') => Array.from({ length: n }, () => abc[randInt(abc.length)]).join('');
function randInt(n) { // uniform în [0, n)
  const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}

const Crypt = {
  te: new TextEncoder(), td: new TextDecoder(), cache: new Map(),
  async room(code) {
    const h = await crypto.subtle.digest('SHA-256', this.te.encode('mafia-ro-topic:' + code));
    const topic = 'mafiaro1/' + [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('') + '/';
    const raw = await crypto.subtle.importKey('raw', this.te.encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: this.te.encode('mafia-ro'), iterations: 60000 }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { topic, key };
  },
  async pair() {
    const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
    const j = await crypto.subtle.exportKey('jwk', k.privateKey);
    return { priv: j, pub: { x: j.x, y: j.y } };
  },
  // cheie comună doar între două telefoane: nici ceilalți jucători nu pot citi
  async shared(priv, pub) {
    const id = pub.x + pub.y;
    if (!this.cache.has(id)) {
      const a = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: priv.x, y: priv.y, d: priv.d }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
      const b = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      this.cache.set(id, await crypto.subtle.deriveKey({ name: 'ECDH', public: b }, a, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
    }
    return this.cache.get(id);
  },
  async enc(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, this.te.encode(JSON.stringify(obj))));
    let s = ''; for (const b of iv) s += String.fromCharCode(b); for (const b of ct) s += String.fromCharCode(b);
    return btoa(s);
  },
  async dec(key, str) {
    try {
      const u = Uint8Array.from(atob(str), c => c.charCodeAt(0));
      return JSON.parse(this.td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))));
    } catch { return null; }
  },
};

// A doua cale: api.php de pe același site. Dacă site-ul nu are PHP, se oprește singură.
const Http = {
  run: 0, okAt: 0, gone: false, n: 0, dirty: new Map(), wakeUp: null,
  get ok() { return Date.now() - this.okAt < 20000; },
  async open(base, who, onMsg) {
    const run = ++this.run, b = base.split('/')[1]; let fail = 0; this.n = 0; this.okAt = 0;
    while (run === this.run && !this.gone) {
      const m = Object.fromEntries(this.dirty); this.dirty.clear();
      try {
        const a = new AbortController(), to = setTimeout(() => a.abort(), 9000);
        const r = await fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ b, w: who, n: this.n, m }), signal: a.signal, cache: 'no-store' });
        const j = await r.json().catch(() => null); clearTimeout(to);
        if (run !== this.run) return;
        if (j?.mafia !== 1) { if (!j && [404, 405, 501].includes(r.status)) { this.gone = true; return; } throw Error('http ' + r.status); }
        this.n = j.n; fail = 0; const was = this.ok; this.okAt = Date.now(); if (!was) Net.onStatus();
        for (const [t, p] of Object.entries(j.m)) onMsg(t, p);
      } catch { if (run !== this.run) return; fail++; for (const t in m) if (!this.dirty.has(t)) this.dirty.set(t, m[t]); }
      if (this.dirty.size && !fail) continue;
      await new Promise(r => { const t = setTimeout(r, fail ? Math.min(12000, 1500 * fail) : Net.mq ? 6000 : 2000); this.wakeUp = () => { clearTimeout(t); r(); }; });
    }
  },
  put(t, p) { if (this.gone) return; this.dirty.set(t, p); this.wakeUp?.(); },
  close() { this.run++; this.okAt = 0; this.dirty.clear(); this.wakeUp?.(); },
};

const Net = {
  conns: [], out: new Map(), base: '', onStatus() {},
  open(base, subs, onMsg) {
    this.close(); this.base = base;
    Http.open(base, subs[0] === 's' ? subs[1].slice(2) : 'host', onMsg);
    this.conns = BROKERS.map(url => {
      const c = mqtt.connect(url, { clientId: 'mf_' + rnd(14), clean: true, keepalive: 15, reconnectPeriod: 2500, connectTimeout: 9000, protocolVersion: 4, resubscribe: false, queueQoSZero: false });
      c.on('connect', () => {
        c.subscribe(subs.map(s => base + s), { qos: 1 });
        for (const [t, p] of this.out) c.publish(t, p, { qos: 0, retain: true });
        this.onStatus();
      });
      c.on('message', (t, p) => { if (t.startsWith(base)) onMsg(t.slice(base.length), p.toString()); });
      c.on('close', () => this.onStatus());
      c.on('error', () => {});
      return c;
    });
  },
  get mq() { return this.conns.some(c => c.connected); },
  get up() { return this.mq || Http.ok; },
  send(t, p) { for (const c of this.conns) if (c.connected) c.publish(t, p, { qos: 0, retain: true }); },
  put(topic, payload) { this.out.set(this.base + topic, payload); this.send(this.base + topic, payload); Http.put(topic, payload); },
  drop(topic) { this.out.delete(this.base + topic); this.send(this.base + topic, ''); Http.put(topic, ''); },
  again() { for (const [t, p] of this.out) this.send(t, p); },
  kick() { Http.wakeUp?.(); for (const c of this.conns) try { c.stream?.destroy?.(); } catch {} }, // după ce telefonul a dormit, conexiunile vechi pot fi moarte
  close() { Http.close(); for (const c of this.conns) try { c.end(true); } catch {} this.conns = []; this.out.clear(); },
};
