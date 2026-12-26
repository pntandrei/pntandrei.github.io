'use strict';
// Regulile jocului și starea. Telefonul gazdei ține adevărul (H); ceilalți primesc
// starea publică (S) și, separat, cardul lor secret (R), criptat doar pentru ei.
const ROLES = {
  narrator: { t: 'Povestitor', i: '📖', d: 'Ești moderatorul jocului. Conduci etapele de zi și noapte și vezi toate rolurile.' },
  killer: { t: 'Killer', i: '🔪', d: 'Elimini câte un jucător pe timp de noapte fără să fii prins ziua.' },
  police: { t: 'Polițist', i: '🚓', d: 'Noaptea verifici un jucător și afli dacă este Killer. Rezultatul rămâne pe cardul tău secret.' },
  doctor: { t: 'Medic', i: '⚕️', d: 'Noaptea salvezi o persoană de atacul Killerilor. Te poți salva și pe tine.' },
  citizen: { t: 'Cetățean', i: '🧑', d: 'Fii atent la detalii și votează Killerii pe timp de zi.' },
};
const DAWN_MS = 6000;
let me, ses, H = null, S = null, R = null, room = null, out = null, note = '';
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tick = v => Math.max((v || 0) + 1, Date.now());
const keyOf = s => `${s.gid}:${s.phase}:${s.round}`;
const nameOf = id => S?.pl.find(p => p.id === id)?.n ?? '?';
const isHost = () => !!H;
const isCtrl = () => !!S && (S.host === me.id || S.nar === me.id);

// ---------- gazda ----------
const hp = id => H.players.find(p => p.id === id);
const living = () => H.players.filter(p => p.alive && p.role !== 'narrator');
const suggested = n => n <= 6 ? 1 : n <= 10 ? 2 : n <= 15 ? 3 : 4;
function newHost(code) {
  return { v: 0, code, gid: 1, phase: 'lobby', round: 0, cfg: { killers: 1, police: 1, doctors: 1, nar: 'none', reveal: true, touched: false },
    players: [{ id: me.id, name: me.name, dev: me.dev, pub: me.pub, jc: 0, alive: true }], pend: [], kick: {}, q: {}, cq: {}, acts: {}, votes: {}, checks: {}, news: null, winner: null, t0: 0, dawnAt: 0 };
}
function cfgState() {
  const c = H.cfg, n = H.players.length, active = n - (c.nar === 'none' ? 0 : 1);
  const citizens = active - c.killers - c.police - c.doctors;
  let err = '';
  if (active < 3) err = `Mai e nevoie de ${3 - active === 1 ? 'un jucător' : (3 - active) + ' jucători'}.`;
  else if (citizens < 0) err = 'Prea multe roluri speciale pentru numărul de jucători.';
  else if (c.killers * 2 >= active) err = 'Prea mulți killeri: ar câștiga din prima.';
  return { active, citizens, err };
}
function startGame() {
  if (H.phase !== 'lobby' || cfgState().err) return;
  const c = H.cfg, ps = H.players;
  let pool = ps.slice();
  if (c.nar !== 'none') { const nar = c.nar === 'host' ? hp(me.id) : ps[randInt(ps.length)]; nar.role = 'narrator'; pool = ps.filter(p => p !== nar); }
  const deck = [...Array(c.killers).fill('killer'), ...Array(c.police).fill('police'), ...Array(c.doctors).fill('doctor')];
  while (deck.length < pool.length) deck.push('citizen');
  shuffle(deck); pool.forEach((p, i) => p.role = deck[i]);
  ps.forEach(p => { p.alive = true; p.done = false; });
  Object.assign(H, { phase: 'roles', round: 0, acts: {}, votes: {}, checks: {}, news: null, winner: null, dawnAt: 0 });
  commit();
}
function toNight() { Object.assign(H, { phase: 'night', round: H.round + 1, acts: {}, votes: {}, news: null, dawnAt: 0 }); }
function checkWin() {
  const l = living(), k = l.filter(p => p.role === 'killer').length;
  H.winner = k === 0 ? 'city' : k >= l.length - k ? 'mafia' : null;
  if (H.winner) H.phase = 'end';
  return !!H.winner;
}
function leaders(list) {
  const n = {}; for (const t of list) n[t] = (n[t] || 0) + 1;
  const m = Math.max(0, ...Object.values(n)); return Object.keys(n).filter(t => n[t] === m);
}
const killerPicks = () => living().filter(p => p.role === 'killer').map(p => H.acts[p.id]).filter(Boolean);
function endNight() {
  const t = leaders(killerPicks()), victim = t.length ? t[randInt(t.length)] : null;
  const saved = victim && living().some(p => p.role === 'doctor' && H.acts[p.id] === victim);
  H.news = { k: 'dawn', dead: victim && !saved ? victim : null, saved: !!saved };
  if (H.news.dead) hp(victim).alive = false;
  H.dawnAt = 0; H.phase = 'day'; H.t0 = Date.now(); checkWin();
}
function endVote() {
  const v = living().filter(p => H.votes[p.id]).map(p => [p.id, H.votes[p.id]]), t = leaders(v.map(x => x[1]));
  const dead = t.length === 1 && t[0] !== '-' ? t[0] : null;
  H.news = { k: 'vote', dead, tie: t.length > 1, votes: v };
  if (dead) hp(dead).alive = false;
  H.phase = 'verdict'; checkWin();
}
function ready() { // trece singur mai departe când au răspuns toți
  if (H.phase === 'night') {
    const l = living(), kp = killerPicks();
    const all = l.every(p => H.acts[p.id]) && new Set(kp).size === 1;
    if (all && !H.dawnAt) { H.dawnAt = Date.now() + DAWN_MS; }
    if (!all) H.dawnAt = 0;
    armDawn();
  } else if (H.phase === 'vote' && living().every(p => H.votes[p.id])) endVote();
}
let dawnT;
function armDawn() {
  clearTimeout(dawnT); if (!H?.dawnAt) return;
  const k = keyOf(H); dawnT = setTimeout(() => { if (H && keyOf(H) === k && H.dawnAt) { endNight(); commit(); } }, Math.max(0, H.dawnAt - Date.now()));
}
function next() {
  switch (H.phase) {
    case 'roles': toNight(); break;
    case 'night': endNight(); break;
    case 'day': H.phase = 'vote'; H.votes = {}; break;
    case 'vote': endVote(); break;
    case 'verdict': toNight(); break;
    case 'end': toLobby(); break;
  }
}
function toLobby() {
  H.players = H.players.filter(p => !p.gone).concat(H.pend.map(p => ({ ...p })));
  H.players.forEach(p => { p.alive = true; p.done = false; delete p.role; }); H.pend = [];
  Object.assign(H, { phase: 'lobby', gid: H.gid + 1, round: 0, news: null, winner: null, acts: {}, votes: {}, checks: {}, dawnAt: 0 });
  tune();
}
function tune() { if (!H.cfg.touched) H.cfg.killers = suggested(H.players.length - (H.cfg.nar === 'none' ? 0 : 1)); }
function uniq(name, id) {
  const used = new Set(H.players.filter(p => p.id !== id).map(p => p.name.toLowerCase())); let n = name, i = 2;
  while (used.has(n.toLowerCase())) n = `${name} ${i++}`; return n;
}
function decide(p, k, t) {
  if (k !== keyOf(H) || p.role === 'narrator') return;
  if (H.phase === 'roles') { p.done = true; return; }
  if (!p.alive) return;
  const tp = hp(t), okT = tp && tp.alive && tp.role !== 'narrator';
  if (H.phase === 'night') {
    if (!okT || H.dawnAt || (H.acts[p.id] && p.role !== 'killer')) return;
    if (p.role === 'killer' ? tp.role === 'killer' : p.role !== 'doctor' && tp === p) return;
    H.acts[p.id] = t;
    if (p.role === 'police') (H.checks[p.id] ||= []).push({ n: tp.name, k: tp.role === 'killer', r: H.round });
    ready();
  } else if (H.phase === 'vote' && (t === '-' || (okT && tp !== p))) { H.votes[p.id] = t; ready(); }
}
function command(p, c) {
  if (!c || c.k !== keyOf(H) || H.cq[p.id] === c.i || !(p.id === me.id || p.role === 'narrator')) return;
  H.cq[p.id] = c.i;
  if (c.c === 'next') next();
  if (c.c === 'out') { const t = hp(c.a); if (t?.alive && t.role && t.role !== 'narrator' && !['lobby', 'end'].includes(H.phase)) { t.alive = false; for (const o of [H.acts, H.votes]) { delete o[t.id]; for (const x in o) if (o[x] === t.id) delete o[x]; } H.dawnAt = 0; if (!checkWin()) ready(); } }
}
function kickOut(id) { const p = hp(id) || H.pend.find(x => x.id === id); if (!p) return; H.kick[id] = p.jc; H.players = H.players.filter(x => x !== p); H.pend = H.pend.filter(x => x !== p); Net.drop('r/' + id); delete sentR[id]; tune(); }
function moveSeat(oldId, newId) { // același jucător, alt telefon
  const p = hp(oldId), n = H.pend.find(x => x.id === newId); if (!p || !n || oldId === me.id) return;
  H.kick[oldId] = p.jc; Net.drop('r/' + oldId); delete sentR[oldId];
  Object.assign(p, { id: n.id, pub: n.pub, dev: n.dev, jc: n.jc, gone: false }); H.pend = H.pend.filter(x => x !== n);
  for (const o of [H.acts, H.votes, H.checks]) { if (o[oldId]) { o[newId] = o[oldId]; delete o[oldId]; } for (const x in o) if (o[x] === oldId) o[x] = newId; }
  if (H.phase === 'night' && !H.dawnAt && !['killer', 'police'].includes(p.role)) delete H.acts[newId]; // alege din nou pe telefonul nou
  if (H.news) { if (H.news.dead === oldId) H.news.dead = newId; H.news.votes?.forEach(v => { if (v[0] === oldId) v[0] = newId; if (v[1] === oldId) v[1] = newId; }); }
}
function fromPlayer(id, m, x) {
  if ((H.kick[id] ?? -1) >= m.jc) return;
  let p = hp(id); const inLobby = H.phase === 'lobby';
  if (m.left) { if (p && inLobby) { H.players = H.players.filter(y => y !== p); tune(); } else if (p) p.gone = true; H.pend = H.pend.filter(y => y.id !== id); return; }
  const info = { id, name: String(m.n || 'Fără nume').slice(0, 16), dev: String(m.dev || '').slice(0, 12), pub: m.pub, jc: m.jc };
  if (!p) {
    if (H.players.length + H.pend.length >= 30) return;
    if (inLobby) { info.name = uniq(info.name, id); H.players.push({ ...info, alive: true }); tune(); }
    else { H.pend = H.pend.filter(y => y.id !== id); H.pend.push(info); }
    return;
  }
  p.gone = false; p.jc = m.jc; p.dev = info.dev; if (inLobby) p.name = uniq(info.name, id);
  if (x?.d) decide(p, x.d.k, x.d.t);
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
  const show = p => H.phase === 'end' || p.role === 'narrator' || (!p.alive && H.cfg.reveal);
  const done = p => H.phase === 'roles' ? !!p.done : H.phase === 'night' ? !!H.acts[p.id] : H.phase === 'vote' ? !!H.votes[p.id] : false;
  return { gid: H.gid, phase: H.phase, round: H.round, host: me.id, hp: me.pub, nar: H.players.find(p => p.role === 'narrator')?.id ?? null, reveal: H.cfg.reveal,
    cfg: { k: H.cfg.killers, p: H.cfg.police, d: H.cfg.doctors, nar: H.cfg.nar },
    pl: H.players.map(p => ({ id: p.id, n: p.name, d: p.dev, a: p.alive, ok: done(p), g: !!p.gone, r: p.role && show(p) ? p.role : undefined })),
    pend: H.pend.map(p => p.id), kick: H.kick, q: H.q, news: H.news, winner: H.winner, t0: H.t0, dawn: !!H.dawnAt };
}
function privState(p) {
  const o = { gid: H.gid, role: p.role };
  if (p.role === 'killer') { const k = H.players.filter(y => y.role === 'killer' && y !== p); o.mates = k.map(y => y.id); o.picks = H.phase === 'night' ? Object.fromEntries(k.filter(y => H.acts[y.id]).map(y => [y.id, H.acts[y.id]])) : {}; }
  if (p.role === 'police') o.checks = H.checks[p.id] || [];
  if (p.role === 'narrator') { o.all = Object.fromEntries(H.players.map(y => [y.id, y.role])); o.acts = H.phase === 'night' ? { ...H.acts } : {}; o.votes = H.phase === 'vote' ? { ...H.votes } : {}; }
  return o;
}
let sentS = ''; const sentR = {};
function commit() {
  if (!H) return;
  H.v = tick(H.v); LS.set('host', H);
  S = { v: H.v, ...pubState() }; const mine = hp(me.id); R = mine?.role ? privState(mine) : null;
  armDawn(); render(); push();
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
function choose(t) { // rol văzut, alegere de noapte sau vot
  const d = { k: keyOf(S), t };
  if (isHost()) { out.d = d; LS.set('out', out); decide(hp(me.id), d.k, t); commit(); } else { out.d = d; send(); render(); }
}
function order(c, a) {
  const o = { i: rnd(8), k: keyOf(S), c, a };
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
    if (host) { H = LS.get('host'); if (!H || H.code !== code) H = newHost(code); } else H = null;
    history.replaceState(null, '', location.pathname + location.search + '#' + code);
    render(); room = await Crypt.room(code); if (ses?.code !== code) return;
    if (host) { Net.open(room.topic, ['j/+'], hostMsg); ready(); commit(); }
    else { Net.open(room.topic, ['s', 'r/' + me.id], (t, p) => playerMsg(t[0], p)); send(); }
    enter.at = Date.now(); setTimeout(render, 10500);
  } catch (e) { console.error(e); leave('Ceva n-a mers la conectare. Încearcă din nou.'); }
}
function leave(msg = '') { Net.close(); clearTimeout(dawnT); ses = room = H = S = R = null; note = msg; LS.set('ses', null); LS.set('host', null); history.replaceState(null, '', location.pathname + location.search); Sound.all(); render(); }
async function quit() {
  if (isHost()) {
    const ids = H.players.map(p => p.id).concat(H.pend.map(p => p.id)), e = await Crypt.enc(room.key, { v: tick(H.v), closed: true, pl: [], hp: me.pub }); H = null; Net.put('s', e);
    await new Promise(r => setTimeout(r, 900)); for (const i of ids) { Net.drop('r/' + i); Net.drop('j/' + i); } await new Promise(r => setTimeout(r, 300));
  } else { out.left = true; await send(); await new Promise(r => setTimeout(r, 500)); }
  leave();
}
