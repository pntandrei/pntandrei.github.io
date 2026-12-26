'use strict';
// Regulile jocului și starea. Telefonul gazdei ține adevărul (H); ceilalți primesc
// starea publică (S) și, separat, cardul lor secret (R), criptat doar pentru ei.
const ROLES = {
  narrator: { t: 'Povestitor', i: '📖', d: 'Ești moderatorul jocului. Conduci etapele de zi și noapte.' },
  killer: { t: 'Killer', i: '🔪', d: 'Elimini câte un jucător pe timp de noapte fără să fii prins ziua.' },
  police: { t: 'Polițist', i: '🚓', d: 'Noaptea arăți spre cineva, iar povestitorul îți face semn dacă este Killer.' },
  doctor: { t: 'Medic', i: '⚕️', d: 'Noaptea salvezi o persoană de la moarte. Te poți salva și pe tine.' },
  citizen: { t: 'Cetățean', i: '🧑', d: 'Fii atent la detalii și ajută orașul să afle cine e Killer.' },
};
let me, ses, H = null, S = null, R = null, room = null, out = null, note = '';
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tick = v => Math.max((v || 0) + 1, Date.now());
const keyOf = s => `${s.gid}:${s.phase}`;
const nameOf = id => S?.pl.find(p => p.id === id)?.n ?? '?';
const isHost = () => !!H;
const isCtrl = () => !!S && (S.host === me.id || S.nar === me.id);

// ---------- gazda ----------
const hp = id => H.players.find(p => p.id === id);
const suggested = n => n <= 6 ? 1 : n <= 10 ? 2 : n <= 15 ? 3 : 4;
function newHost(code) {
  return { v: 0, code, gid: 1, phase: 'lobby', cfg: { killers: 1, police: 1, doctors: 1, nar: 'random', nv: 6 }, // nar: „random” sau id-ul povestitorului ales de gazdă
    players: [{ id: me.id, name: me.name, dev: me.dev, pub: me.pub, jc: 0 }], pend: [], kick: {}, q: {}, cq: {} };
}
function upgrade() { // camere începute cu versiuni mai vechi: de acum 1 killer, 1 polițist, 1 medic
  const c = H.cfg, old = c.nv, nar = c.nar === 'host' ? me.id : 'random'; if (old === 6) return;
  if (old === 5) { H.cfg = { ...c, nar, nv: 6 }; return; }
  H.cfg = { killers: 1, police: 1, doctors: 1, nar, nv: 6 };
  if (!(old >= 3)) return toLobby(); // pe atunci se alegea și se vota pe telefon
  // Tura începută rămâne cum e. Dacă rolurile abia s-au împărțit după setările vechi, le împarte din nou.
  const n = r => H.players.filter(p => p.role === r).length, just = Date.now() - H.v < 15000 && H.players.filter(p => p.done).length < H.players.length / 2;
  if (H.phase === 'roles' && just && (n('killer') !== 1 || n('police') !== 1 || n('doctor') !== 1)) { toLobby(); startGame(); }
}
const nextNar = () => candidates().find(p => p.id === H.cfg.nar); // cel ales, dacă mai e aici; altfel se trage la sorți
const candidates = () => H.players.filter(p => !p.gone).concat(H.pend);
function cfgState() {
  const c = H.cfg, active = H.players.length - 1, citizens = active - c.killers - c.police - c.doctors;
  let err = '';
  if (active < 3) err = `Mai e nevoie de ${3 - active === 1 ? 'un jucător' : (3 - active) + ' jucători'}.`;
  else if (citizens < 0) err = 'Prea multe roluri speciale pentru numărul de jucători.';
  else if (c.killers * 2 >= active) err = 'Prea mulți killeri: ar câștiga din prima.';
  return { active, citizens, err };
}
function startGame() { // telefoanele doar împart rolurile; restul se joacă cu voce tare
  if (H.phase !== 'lobby' || cfgState().err) return;
  const c = H.cfg, ps = H.players, nar = hp(c.nar) || ps[randInt(ps.length)], pool = ps.filter(p => p !== nar);
  const deck = [...Array(c.killers).fill('killer'), ...Array(c.police).fill('police'), ...Array(c.doctors).fill('doctor')];
  while (deck.length < pool.length) deck.push('citizen');
  nar.role = 'narrator'; shuffle(deck); pool.forEach((p, i) => p.role = deck[i]);
  ps.forEach(p => { p.done = false; });
  H.phase = 'roles'; commit();
}
function toLobby() {
  H.players = H.players.filter(p => !p.gone).concat(H.pend.map(p => ({ ...p })));
  H.players.forEach(p => { p.done = false; delete p.role; }); H.pend = []; H.phase = 'lobby'; H.gid++;
}
function uniq(name, id) {
  const used = new Set(H.players.filter(p => p.id !== id).map(p => p.name.toLowerCase())); let n = name, i = 2;
  while (used.has(n.toLowerCase())) n = `${name} ${i++}`; return n;
}
function decide(p, k) { if (H.phase === 'roles' && k === keyOf(H)) p.done = true; } // și-a văzut rolul
function command(p, c) { // povestitorul poate cere și el un joc nou
  if (!c || c.k !== keyOf(H) || H.cq[p.id] === c.i || !(p.id === me.id || p.role === 'narrator')) return;
  H.cq[p.id] = c.i; if (c.c === 'again') { toLobby(); startGame(); }
}
function kickOut(id) { const p = hp(id) || H.pend.find(x => x.id === id); if (!p) return; H.kick[id] = p.jc; H.players = H.players.filter(x => x !== p); H.pend = H.pend.filter(x => x !== p); Net.drop('r/' + id); delete sentR[id]; }
function moveSeat(oldId, newId) { // același jucător, alt telefon
  const p = hp(oldId), n = H.pend.find(x => x.id === newId); if (!p || !n || oldId === me.id) return;
  H.kick[oldId] = p.jc; Net.drop('r/' + oldId); delete sentR[oldId];
  Object.assign(p, { id: n.id, pub: n.pub, dev: n.dev, jc: n.jc, gone: false }); H.pend = H.pend.filter(x => x !== n); if (H.cfg.nar === oldId) H.cfg.nar = newId;
}
function fromPlayer(id, m, x) {
  if ((H.kick[id] ?? -1) >= m.jc) return;
  let p = hp(id); const inLobby = H.phase === 'lobby';
  if (m.left) { if (p && inLobby) { H.players = H.players.filter(y => y !== p); } else if (p) p.gone = true; H.pend = H.pend.filter(y => y.id !== id); return; }
  const info = { id, name: String(m.n || 'Fără nume').slice(0, 16), dev: String(m.dev || '').slice(0, 12), pub: m.pub, jc: m.jc };
  if (!p) {
    if (H.players.length + H.pend.length >= 30) return;
    if (inLobby) { info.name = uniq(info.name, id); H.players.push(info); }
    else { H.pend = H.pend.filter(y => y.id !== id); H.pend.push(info); }
    return;
  }
  p.gone = false; p.jc = m.jc; p.dev = info.dev; if (inLobby) p.name = uniq(info.name, id);
  if (x?.d) decide(p, x.d.k);
  if (x?.c) command(p, x.c);
}
const raw = {};
async function hostMsg(topic, payload) {
  const id = topic.slice(2); if (!H || !payload || raw[id] === payload || id === me.id) return; raw[id] = payload;
  const m = await Crypt.dec(room.key, payload); if (!H || !m || m.id !== id || !m.pub?.x || !(m.q > (H.q[id] || 0))) return;
  const known = hp(id) || H.pend.find(p => p.id === id); if (known && known.pub.x !== m.pub.x) return;
  const x = m.x ? await Crypt.dec(await Crypt.shared(me.priv, m.pub).catch(() => null), m.x) : null;
  if (!H || !(m.q > (H.q[id] || 0))) return;
  H.q[id] = m.q; fromPlayer(id, m, x); commit();
}
function pubState() {
  const dealt = (r, n) => H.phase === 'roles' ? H.players.filter(p => p.role === r).length : n; // în joc, câți sunt de fapt
  return { gid: H.gid, phase: H.phase, round: 0, host: me.id, hp: me.pub, nar: H.players.find(p => p.role === 'narrator')?.id ?? null,
    cfg: { k: dealt('killer', H.cfg.killers), p: dealt('police', H.cfg.police), d: dealt('doctor', H.cfg.doctors), nar: H.cfg.nar },
    pl: H.players.map(p => ({ id: p.id, n: p.name, d: p.dev, a: true, ok: !!p.done })),
    pend: H.pend.map(p => p.id), kick: H.kick, q: H.q };
}
function privState(p) {
  const o = { gid: H.gid, role: p.role };
  if (p.role === 'killer') o.mates = H.players.filter(y => y.role === 'killer' && y !== p).map(y => y.id);
  if (p.role === 'narrator') o.all = Object.fromEntries(H.players.map(y => [y.id, y.role]));
  return o;
}
let sentS = ''; const sentR = {};
function commit() {
  if (!H) return;
  H.v = tick(H.v); LS.set('host', H);
  S = { v: H.v, ...pubState() }; const mine = hp(me.id); R = mine?.role ? privState(mine) : null;
  render(); push();
}
let pushing = Promise.resolve();
function push() { pushing = pushing.then(pushNow).catch(e => console.warn(e)); }
async function pushNow() {
  if (!H || !room) return;
  const s = pubState(), js = JSON.stringify(s), v = H.v, rs = H.players.filter(p => p.id !== me.id && p.role).map(p => [p.id, p.pub, privState(p)]);
  for (const [id, pub, r] of rs) { const j = JSON.stringify(r); if (sentR[id] === j) continue; const e = await Crypt.enc(await Crypt.shared(me.priv, pub), { v, ...r }); if (!H) return; sentR[id] = j; Net.put('r/' + id, e); }
  if (js !== sentS) { const e = await Crypt.enc(room.key, { v, ...s }); if (!H) return; sentS = js; Net.put('s', e); }
}

// ---------- jucătorul ----------
let rawS = '', rawR = '';
async function playerMsg(topic, payload) {
  if (!payload || !room) return;
  if (topic === 's') {
    if (payload === rawS) return;
    const s = await Crypt.dec(room.key, payload); if (!s || !ses || !(s.v > (S?.v || 0))) return;
    rawS = payload; const first = !S; S = s;
    if (s.closed) return leave('Gazda a închis camera.');
    if (first) send();
    if (rawR && !R) await playerMsg('r', rawR);
    render();
  } else {
    rawR = payload; if (!S) return;
    const r = await Crypt.dec(await Crypt.shared(me.priv, S.hp).catch(() => null), payload); if (!r || !(r.v > (R?.v || 0))) return;
    R = r; render();
  }
}
let sending = Promise.resolve();
function send() { sending = sending.then(sendNow).catch(e => console.warn(e)); return sending; }
async function sendNow() {
  if (!room || !out) return;
  out.q = tick(out.q); LS.set('out', out);
  const m = { id: me.id, q: out.q, n: me.name, dev: me.dev, pub: me.pub, jc: out.jc, left: out.left || undefined };
  if (S?.hp) m.x = await Crypt.enc(await Crypt.shared(me.priv, S.hp), { d: out.d, c: out.c });
  const e = await Crypt.enc(room.key, m); if (room) Net.put('j/' + me.id, e);
}
function seen() { // „mi-am văzut rolul”
  out.d = { k: keyOf(S) }; LS.set('out', out);
  if (isHost()) { decide(hp(me.id), out.d.k); commit(); } else { send(); render(); }
}
function order(c) {
  const o = { i: rnd(8), k: keyOf(S), c };
  if (isHost()) { command(hp(me.id), o); commit(); } else { out.c = o; send(); }
}
setInterval(() => { // dacă s-a pierdut ceva pe drum, retrimite
  if (!room || !Net.up) return;
  if (isHost()) Net.again(); else if (S && out && (S.q?.[me.id] || 0) < out.q) Net.again();
}, 7000);

// ---------- intrare și ieșire ----------
async function enter(code, host) {
  try {
    ses = { code, host, at: Date.now() }; LS.set('ses', ses); S = R = null; rawS = rawR = sentS = ''; note = '';
    for (const o of [raw, sentR]) for (const k in o) delete o[k];
    out = LS.get('out'); if (!out || out.code !== code) out = { code, q: 0, jc: 1 }; if (out.left) { out.left = false; out.jc++; }
    if (host) { H = LS.get('host'); if (!H || H.code !== code) H = newHost(code); upgrade(); } else H = null;
    history.replaceState(null, '', location.pathname + location.search + '#' + code);
    render(); room = await Crypt.room(code); if (ses?.code !== code) return;
    if (host) { Net.open(room.topic, ['j/+'], hostMsg); commit(); }
    else { Net.open(room.topic, ['s', 'r/' + me.id], (t, p) => playerMsg(t[0], p)); send(); }
    enter.at = Date.now(); setTimeout(render, 10500);
  } catch (e) { console.error(e); leave('Ceva n-a mers la conectare. Încearcă din nou.'); }
}
function leave(msg = '') { Net.close(); ses = room = H = S = R = null; note = msg; LS.set('ses', null); LS.set('host', null); history.replaceState(null, '', location.pathname + location.search); Sound.all(); render(); }
async function quit() {
  if (isHost()) {
    const ids = H.players.map(p => p.id).concat(H.pend.map(p => p.id)), e = await Crypt.enc(room.key, { v: tick(H.v), closed: true, pl: [], hp: me.pub }); H = null; Net.put('s', e);
    await new Promise(r => setTimeout(r, 900)); for (const i of ids) { Net.drop('r/' + i); Net.drop('j/' + i); } await new Promise(r => setTimeout(r, 300));
  } else { out.left = true; await send(); await new Promise(r => setTimeout(r, 500)); }
  leave();
}
