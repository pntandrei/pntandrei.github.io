'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let showRole = false, setOpen = false, narOpen = false, lastKey = '', solo = null, qr = { code: '', svg: '' };
const roleTag = r => `<span class="r-${r}">${ROLES[r].t}</span>`;
const btn = (a, label, cls = 'main', extra = '') => `<button class="${cls}" data-a="${a}" ${extra}>${label}</button>`;

const HOUSE = '<svg viewBox="0 0 80 72" aria-hidden="true"><path class="wall" d="M12 32 40 9l28 23v38H12z"/><path class="roof" d="M7 34 40 7l33 27"/><rect class="win" x="25" y="34" width="30" height="28" rx="2"/><path class="who" d="M40 40a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM29 62c1-7 6-9 11-9s10 2 11 9z"/><path class="bars" d="M26 40l28 16M26 56l28-16"/></svg>';
function town() {
  return `<div class="town">${S.pl.map(p => `<div class="cell"><button class="house" disabled>${HOUSE}<span class="nm">${esc(p.n)}</span><span class="sub">${[p.id === me.id ? 'tu' : p.id === S.host ? 'gazda' : '', esc(p.d)].filter(Boolean).join(', ')}</span></button>${isHost() && p.id !== me.id ? `<button class="x" data-a="kick" data-id="${esc(p.id)}" aria-label="Scoate pe ${esc(p.n)}">×</button>` : ''}</div>`).join('')}</div>`;
}
function setHead(title, sky) { $('#title').textContent = title; $('#title').classList.toggle('long', title.length > 13); document.body.dataset.sky = sky; $('meta[name=theme-color]').content = sky === 'day' ? '#f28f4b' : '#15121d'; }

// Versiune nouă? Pagina se reîncarcă singură la începutul unui joc. Camera, rolul și pasul povestitorului rămân.
const BUILD = +new URL(document.querySelector('script[src*="ui.js"]').src).searchParams.get('v');
async function update() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }), v = r.ok ? +(await r.text()) : 0;
    if (!(v > BUILD) || sessionStorage.getItem('mafia.upd') === String(v)) return; // o singură încercare pentru fiecare versiune
    sessionStorage.setItem('mafia.upd', v);
    const q = new URLSearchParams(location.search); q.set('u', v); location.replace(location.pathname + '?' + q + location.hash);
  } catch {}
}

let parked = false;
function render() {
  if (parked) return;
  const app = $('#app'); let html;
  if (solo) html = vSolo(); else if (!ses) html = vHome(); else if (!S) html = vWait(); else html = vRoom();
  if (app._h !== html) { app._h = html; app.innerHTML = html; }
  const play = solo?.step === 'end' || (S && ses && S.phase !== 'lobby');
  $('#sound').hidden = !(solo?.step === 'end' || (play && isCtrl())); $('#mask').hidden = !play; $('#fun').hidden = !(play || (S && ses));
  if (!$('#sound').hidden && Sound.ctx && !Sound.ready) { Sound.ready = true; Sound.preload(); }
  $('#autowrap').hidden = !!solo; paintNet();
}
function paintNet() { const n = $('#net'), on = !!Net.up; n.hidden = !ses || !!solo || on; n.textContent = 'Se conectează…'; }
Net.onStatus = () => { paintNet(); if (!S) render(); };

function vHome() {
  setHead('Mafia', 'night');
  const h = location.hash.slice(1).toUpperCase(), code = /^[A-Z0-9]{5}$/.test(h) ? h : '';
  const name = `<label class="f" for="name">Numele tău</label><input type="text" id="name" maxlength="16" autocomplete="given-name" autocapitalize="words" value="${esc(me.name)}" placeholder="Cum îți zic ceilalți">`;
  const n = note ? `<p class="err" role="alert">${esc(note)}</p>` : '';
  if (code) return `${n}<p class="lead">Intri în camera <b>${code}</b>.</p>${name}${btn('joinHash', 'Intră în joc', 'main', `data-c="${code}"`)}${btn('home', 'Altă cameră sau joc nou', 'ghost')}`;
  return `${n}<p class="lead">Fiecare își află rolul pe telefonul lui.</p>${name}${btn('create', 'Fă o cameră nouă')}
  <label class="f" for="code">Ai primit un cod?</label><div class="codein"><input type="text" id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE">${btn('joinCode', 'Intră', '')}</div>
  <hr><p class="hint">Fără internet sau aveți un singur telefon? Îl dați din mână în mână.</p>${btn('solo', 'Joacă pe un singur telefon', 'wide')}`;
}
function vWait() {
  setHead('Camera ' + ses.code, 'night');
  const late = Date.now() - (enter.at || Date.now()) > 10000;
  if (!late) return `<p class="lead">Se caută camera…</p>${btn('drop', 'Renunță', 'ghost')}`;
  return `<p class="lead">${Net.up ? 'Nu găsesc camera asta.' : 'Nu mă pot conecta.'}</p><p>${Net.up ? 'Verifică dacă ai scris bine codul și dacă gazda are pagina deschisă.' : 'Verifică internetul de pe telefon. Încerc mai departe singur.'}</p>${btn('retry', 'Încearcă din nou')}${btn('drop', 'Înapoi la început', 'wide')}`;
}

const N = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${n === 0 || (n % 100 > 0 && n % 100 < 20) ? '' : 'de '}${many}`;
function vRoom() {
  const k = keyOf(S), mine = S.pl.find(p => p.id === me.id);
  if (k !== lastKey) { taleOff = 0; if (lastKey) { Sound.all(); update(); } lastKey = k; showRole = false; }
  if (!mine) {
    setHead('Camera ' + ses.code, 'night');
    if ((S.kick[me.id] ?? -1) >= out.jc) return `<p class="lead">Nu mai ești în camera asta de pe telefonul ăsta.</p>${btn('rejoin', 'Intră din nou')}${btn('drop', 'Înapoi la început', 'wide')}`;
    if (S.pend.includes(me.id)) return `<p class="lead">Jocul a început deja, ${esc(me.name)}. Intri automat la următorul.</p><p>Jucai deja și ai schimbat telefonul? Gazda poate muta locul tău aici.</p>${btn('quit', 'Ieși din cameră', 'ghost')}`;
    return `<p class="lead">Aproape gata, te anunț gazdei…</p>${btn('quit', 'Renunță', 'ghost')}`;
  }
  return (S.phase === 'lobby' ? vLobby() : vPlay(mine)) + `<hr>${btn('quit', isHost() ? 'Închide camera' : 'Ieși din cameră', 'ghost')}`;
}
function vLobby() {
  setHead(isHost() ? 'Camera ta' : 'Camera ' + ses.code, 'night');
  const list = `<h2>${N(S.pl.length, 'jucător', 'jucători')}</h2>${town()}`, luck = 'Povestitorul se trage la sorți.';
  if (!isHost()) return `<p class="lead">Ești înăuntru, ${esc(nameOf(me.id))}. Așteptăm să pornească gazda.</p><p class="hint">${S.pl.some(p => p.id === S.cfg.nar) ? `Povestitor: ${esc(nameOf(S.cfg.nar))}.` : luck}</p>${list}`;
  const c = H.cfg, st = cfgState(), step = (key, label, small) => `<div class="row"><span>${label}<small>${small}</small></span><span class="step"><button data-a="cfg" data-k="${key}" data-d="-1" aria-label="Mai puțini: ${label}">−</button><b>${c[key]}</b><button data-a="cfg" data-k="${key}" data-d="1" aria-label="Mai mulți: ${label}">+</button></span></div>`;
  const roles = [N(c.killers, 'killer', 'killeri'), c.police && N(c.police, 'polițist', 'polițiști'), c.doctors && N(c.doctors, 'medic', 'medici'), st.citizens > 0 && N(st.citizens, 'cetățean', 'cetățeni')].filter(Boolean).join(', ');
  return `<div class="room"><div class="qr">${qrFor(ses.code)}</div><div>Cod<b>${ses.code}</b><span class="hint">Scanați cu camera sau deschideți linkul.</span></div></div>
  ${btn('share', 'Trimite linkul', 'wide')}${list}
  ${btn('start', 'Împarte rolurile', 'main', st.err ? 'disabled' : '')}${st.err ? `<p class="err">${st.err}</p>` : `<p>${roles}.</p>${suggested(st.active) > c.killers ? `<p class="hint">Sunteți mulți. Dacă vreți ${suggested(st.active)} killeri, apasă „Schimbă rolurile”.</p>` : ''}`}
  ${narPick('Povestitor')}${btn('setup', setOpen ? 'Ascunde setările' : 'Schimbă rolurile', 'ghost', `aria-expanded="${setOpen}"`)}${setOpen ? `${step('killers', 'Killeri', 'Elimină câte un jucător noaptea')}${step('police', 'Polițiști', 'Verifică identitatea jucătorilor')}${step('doctors', 'Medici', 'Salvează un jucător pe noapte')}` : ''}`;
}
function narPick(title) { // gazda alege povestitorul dintre cei intrați, și în timpul unui joc
  const n = nextNar(), who = p => p.id === me.id ? `Eu (${esc(p.name)})` : esc(p.name), one = (v, l, on) => `<button data-a="nar" data-v="${esc(v)}" aria-pressed="${on}">${l}</button>`;
  return `<div class="pick"><p>${title}: <b>${n ? who(n) : 'la sorți'}</b></p>${btn('narOpen', narOpen ? 'Închide lista' : 'Alege povestitorul', 'wide', `aria-expanded="${narOpen}"`)}${narOpen ? `<div class="seg">${one('random', 'La sorți', !n)}${candidates().map(p => one(p.id, who(p), p === n)).join('')}</div>` : ''}</div>`;
}
function secret() {
  if (!R || R.gid !== S.gid) return '<div class="card"><p>Se aduce cardul tău…</p></div>';
  const r = ROLES[R.role];
  return `<div class="card"><div class="ic">${r.i}</div><div class="rt r-${R.role}">${r.t}</div><p>${r.d}</p>${R.mates?.length ? `<p>Ceilalți killeri: <b>${R.mates.map(i => esc(nameOf(i))).join(', ')}</b></p>` : ''}</div>`;
}
function vPlay(m) {
  if (S.nar === me.id) return vNarrator();
  setHead('Rolul tău', 'night');
  const ok = m.ok || out.d?.k === keyOf(S);
  return `<p class="narbar"><span aria-hidden="true">📖</span><span>Povestitor: <b>${esc(nameOf(S.nar))}</b></span></p>` + (showRole ? secret() + btn('seen', 'Am înțeles, ascunde', 'main', R ? '' : 'disabled')
    : `<div class="card"><div class="ic">🕵️</div><div class="rt">Rol ascuns</div><p>${ok ? 'Lasă telefonul jos și ascultă povestitorul.' : 'Ai grijă să nu se uite nimeni în ecranul tău.'}</p></div>${btn('peek', ok ? 'Mai arată-mi o dată' : 'Arată rolul', ok ? 'wide' : 'main')}`) + (isHost() ? bar() : '');
}
let gd = null; // unde a ajuns povestitorul; rămâne și după reîncărcarea paginii
const gdCfg = () => ({ killers: S.cfg.k, police: S.cfg.p, doctors: S.cfg.d });
function vNarrator() {
  const id = `${ses.code}:${S.gid}`; if (gd?.id !== id) { gd = LS.get('guide'); if (gd?.id !== id) gd = { id, k: -1, r: 1, o: null }; }
  if (!R?.all || R.gid !== S.gid) { setHead('Povestitor', 'night'); return secret(); }
  const names = r => S.pl.filter(p => R.all[p.id] === r).map(p => esc(p.n)).join(', '), who = r => { const n = names(r); return n ? `<p class="who">${roleTag(r)}: <b>${n}</b></p>` : ''; };
  const all = showRole ? `<div class="all">${['killer', 'police', 'doctor', 'citizen'].map(who).join('')}</div>` : '';
  const peek = btn('peek', showRole ? 'Ascunde rolurile' : 'Vezi rolurile tuturor', 'wide');
  if (gd.k < 0) {
    setHead('Povestitor', 'night'); const w = S.pl.filter(p => !p.ok && p.id !== me.id).map(p => esc(p.n));
    return `<p class="narbar"><span aria-hidden="true">📖</span><span><b>Tu ești povestitorul.</b> Citești cu voce tare și conduci jocul.</span></p>${taleCard('roles', S.gid, '')}<p>${w.length ? `Încă nu și-au văzut rolul: <b>${w.join(', ')}</b>.` : 'Toți și-au văzut rolul.'}</p>${all}${peek}${btn('gGo', 'Începe noaptea', 'main', 'data-d="1"')}${isHost() ? bar() : ''}`;
  }
  return guide(gd, gdCfg(), who, S.pl.filter(p => R.all[p.id] === 'killer').map(p => `<b>${esc(p.n)}</b>`).join(' sau ')) + guideNext(gd, gdCfg(), false) + (gd.o ? '' : all + peek) + bar();
}
const bar = () => `<hr>${btn('again', 'Joc nou, alte roluri', gd?.o && S.nar === me.id ? 'main' : 'wide')}${isHost() ? narPick('Povestitor la jocul următor') + btn('toroom', 'Înapoi în cameră', 'ghost') + vPending() : ''}`;
function vPending() {
  if (!H.pend.length) return '';
  return `<h2>Așteaptă să intre</h2><ul class="list">${H.pend.map(n => { const opts = H.players.filter(p => p.id !== me.id).sort((a, b) => (b.name.toLowerCase() === n.name.toLowerCase()) - (a.name.toLowerCase() === n.name.toLowerCase())); return `<li><b>${esc(n.name)}</b> (${esc(n.dev)}) intră la jocul următor. Dacă juca deja de pe alt telefon, mută-i locul:<div class="two">${opts.map(p => btn('move', 'Este ' + esc(p.name), '', `data-id="${esc(p.id)}" data-n="${esc(n.id)}"`)).join('')}</div></li>`; }).join('')}</ul>`;
}
function qrFor(code) {
  if (qr.code !== code) { const q = qrcode(0, 'M'); q.addData(linkFor(code)); q.make(); qr = { code, svg: q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }; }
  return qr.svg;
}
const linkFor = code => location.origin + location.pathname + '#' + code;

const FUN = [['part', '💨', 'Pârț'], ['ragait', '🍺', 'Râgâit'], ['ras', '😂', 'Râsete'], ['trista', '🎺', 'Trompetă tristă'], ['badum', '🥁', 'Ba-dum-tss'], ['boing', '🤸', 'Boing'], ['claxon', '📯', 'Claxon'], ['palma', '👋', 'Palmă'], ['rata', '🦆', 'Rață'], ['oaie', '🐑', 'Oaie'], ['porc', '🐷', 'Porc'], ['maimuta', '🐵', 'Maimuță'], ['zombi', '🧟', 'Zombi'], ['sforait', '😴', 'Sforăit'], ['toaleta', '🚽', 'Toaletă'], ['aplauze', '👏', 'Aplauze']];
$('#fungrid').innerHTML = FUN.map(([f, e, l]) => `<button data-a="sfx" data-s="fun-${f}"><span>${e}</span>${l}</button>`).join('');

// ---------- un singur telefon (varianta originală) ----------
function vSolo() {
  const c = solo.c;
  if (solo.step === 'setup') {
    setHead('Un singur telefon', 'night');
    const cit = c.players - c.narrator - c.killers - c.police - c.doctors, warn = cit < 0 ? 'Prea multe roluri speciale pentru numărul de jucători!' : c.killers >= (c.players - c.narrator) / 2 ? 'Atenție: Killerii sunt majoritari sau la egalitate!' : '';
    const st = (k, l, s) => `<div class="row"><span>${l}<small>${s}</small></span><span class="step"><button data-a="sCfg" data-k="${k}" data-d="-1" aria-label="Mai puțin: ${l}">−</button><b>${c[k]}</b><button data-a="sCfg" data-k="${k}" data-d="1" aria-label="Mai mult: ${l}">+</button></span></div>`;
    return `${st('players', 'Total jucători', 'Telefonul trece pe la fiecare')}${st('narrator', 'Povestitor', 'Moderează jocul (0 sau 1)')}${st('killers', 'Killeri', 'Elimină câte un jucător noaptea')}${st('police', 'Polițiști', 'Verifică identitatea jucătorilor')}${st('doctors', 'Medici', 'Salvează un jucător pe noapte')}
    <p style="margin-top:14px">Cetățeni simpli: <b>${Math.max(0, cit)}</b></p>${warn ? `<p class="err">${warn}</p>` : ''}${btn('sStart', 'Începe jocul', 'main', cit < 0 ? 'disabled' : '')}${btn('sReset', 'Setări implicite', 'wide')}${btn('sExit', 'Înapoi', 'ghost')}`;
  }
  if (solo.step === 'deal') {
    setHead(`Jucătorul ${solo.i + 1} din ${c.players}`, 'night');
    const r = ROLES[solo.deck[solo.i]];
    return solo.show ? `<div class="card"><div class="ic">${r.i}</div><div class="rt r-${solo.deck[solo.i]}">${r.t}</div><p>${r.d}</p></div>${btn('sNext', 'Ascunde și dă mai departe')}`
      : `<p class="lead">Dă telefonul la jucătorul ${solo.i + 1}.</p><div class="card"><div class="ic">🕵️</div><div class="rt">Rol ascuns</div><p>Asigură-te că nu se uită nimeni în ecranul tău înainte să apeși butonul.</p></div>${btn('sNext', 'Arată rolul')}${btn('sBack', 'Renunță la împărțire', 'ghost')}`;
  }
  return soloStory();
}
const soloDef = () => ({ players: 6, narrator: 1, killers: 1, police: 1, doctors: 1 });
const saveName = () => { const v = $('#name').value.trim().replace(/\s+/g, ' ').slice(0, 16); if (!v) { note = 'Scrie-ți mai întâi numele.'; render(); $('#name').focus(); return false; } me.name = v; LS.set('me', me); return true; };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
async function busy(el, f) { el.disabled = true; try { await f(); } finally { el.disabled = false; } }

const act = {
  help: () => $('#rules').showModal(), closeRules: () => $('#rules').close(),
  create: () => saveName() && enter(rnd(5, ABC), true),
  joinHash: el => saveName() && enter(el.dataset.c, false),
  joinCode() { const c = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), n = $('#name').value; if (!/^[A-Z0-9]{5}$/.test(c)) { me.name = n.trim().slice(0, 16); note = 'Codul are 5 litere și cifre.'; render(); $('#code').value = c; return; } if (saveName()) enter(c, false); else $('#code').value = c; },
  home() { me.name = $('#name').value.trim() || me.name; note = ''; history.replaceState(null, '', location.pathname + location.search); render(); },
  drop: () => leave(), retry: () => enter(ses.code, ses.host),
  rejoin() { out.jc++; out.left = false; out.d = out.c = null; send(); render(); },
  quit: el => confirm(isHost() ? 'Închizi camera pentru toată lumea?' : 'Ieși din cameră?') && busy(el, quit),
  async share() { const url = linkFor(ses.code), t = `Intră la Mafia, camera ${ses.code}:`; if (navigator.share) { try { await navigator.share({ title: 'Mafia', text: t, url }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(url); const b = $('[data-a=share]'); if (b) b.textContent = 'Link copiat'; } catch { prompt('Copiază linkul:', url); } },
  setup() { setOpen = !setOpen; render(); }, start: () => { startGame(); scrollTo(0, 0); },
  cfg(el) { const k = el.dataset.k, c = H.cfg; c[k] = Math.max(k === 'killers' ? 1 : 0, Math.min(10, c[k] + +el.dataset.d)); commit(); },
  narOpen() { narOpen = !narOpen; render(); }, nar(el) { H.cfg.nar = el.dataset.v; narOpen = false; commit(); },
  kick(el) { const p = hp(el.dataset.id); if (p && confirm(`Scoți din cameră: ${p.name}?`)) { kickOut(p.id); commit(); } },
  move(el) { moveSeat(el.dataset.id, el.dataset.n); commit(); },
  peek() { showRole = !showRole; render(); }, seen() { showRole = false; seen(); },
  again() { if (gd?.o || confirm('Se împart alte roluri și începe un joc nou. Continui?')) { order('again'); scrollTo(0, 0); } },
  toroom() { if (confirm('Se oprește jocul și vă întoarceți cu toții în cameră. Continui?')) { toLobby(); commit(); scrollTo(0, 0); } },
  sfx: el => Sound.play(el.dataset.s), synth: () => Sound.loop ? Sound.stop() : Sound.start(), yt: el => Sound.toggleYt(+el.dataset.n, el.dataset.v),
  solo() { me.name = $('#name').value.trim() || me.name; solo = { step: 'setup', c: LS.get('solo', soloDef()) }; render(); scrollTo(0, 0); },
  sCfg(el) { const k = el.dataset.k, c = solo.c, lim = { players: [3, 30], narrator: [0, 1], killers: [1, 29], police: [0, 29], doctors: [0, 29] }[k]; c[k] = Math.max(lim[0], Math.min(lim[1], c[k] + +el.dataset.d)); LS.set('solo', c); render(); },
  sReset() { solo.c = soloDef(); LS.set('solo', solo.c); render(); },
  sStart() { const c = solo.c, d = [...Array(c.narrator).fill('narrator'), ...Array(c.killers).fill('killer'), ...Array(c.police).fill('police'), ...Array(c.doctors).fill('doctor')]; while (d.length < c.players) d.push('citizen'); Object.assign(solo, { step: 'deal', deck: shuffle(d), i: 0, show: false }); render(); scrollTo(0, 0); },
  sNext() { if (!solo.show) solo.show = true; else { solo.show = false; if (++solo.i >= solo.c.players) Object.assign(solo, { step: 'end', k: 0, r: 1, o: null }); } render(); scrollTo(0, 0); },
  tale() { taleOff++; render(); },
  gGo(el) { // trece pasul și pornește sunetul potrivit
    const g = solo || gd, st = guideSteps(solo ? solo.c : gdCfg()), d = +el.dataset.d; showRole = false; if (g.o) g.o = null; else g.k += d;
    if (g.k >= st.length) { g.k = 0; g.r++; } else if (g.k < 0 && g.r > 1) { g.k = st.length - 1; g.r--; }
    if (!solo) LS.set('guide', gd); render(); scrollTo(0, 0);
    if (d < 0 || !(solo || $('#auto').checked)) return; const k = st[g.k];
    if (k === 'night') { Sound.play('night'); if (!Sound.yt) Sound.start(); } else if (k === 'dawn') { Sound.stop(); Sound.play('dawn'); } else if (k === 'verdict') Sound.play('gavel'); else if (k !== 'vote') Sound.play(k === 'killer' ? 'kill' : k);
  },
  gEnd(el) { const g = solo || gd; g.o = el.dataset.v; if (!solo) LS.set('guide', gd); render(); scrollTo(0, 0); Sound.stop(); if (solo || $('#auto').checked) Sound.play(g.o); },
  mask: () => Sound.mask(), hush: () => Sound.all(),
  sBack() { Sound.all(); solo.step = 'setup'; render(); }, sExit() { Sound.all(); solo = null; render(); },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (el && !el.disabled && el.type !== 'checkbox') act[el.dataset.a]?.(el);
  if (ses || solo) { try { Sound.ac(); } catch {} awake(); }
});
document.addEventListener('change', e => { const a = e.target.dataset.a; if (a) act[a]?.(e.target); });
document.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; if (e.target.id === 'code') act.joinCode(); else if (e.target.id === 'name') { const j = $('[data-a=joinHash]'); if (j) act.joinHash(j); } });

// ecranul rămâne aprins, iar după blocare se reconectează singur
let lock = null, hiddenAt = 0;
async function awake() { if (lock || !(ses || solo) || document.hidden) return; try { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); return; } if (!ses) return; awake(); if (Date.now() - hiddenAt > 4000) Net.kick(); if (H) commit(); });
addEventListener('online', () => Net.kick());
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(c) || c === ses?.code) return; if (ses && H && !swap(ses.code, c)) { history.replaceState(null, '', location.pathname + location.search + '#' + ses.code); return; } if (ses) leave(); history.replaceState(null, '', '#' + c); solo = null; render(); });
const swap = (a, b) => confirm(`Ai deja camera ${a} deschisă. O lași și intri în ${b}?`);
// o singură filă activă pe telefon: ultima deschisă
const tab = rnd(8), bc = 'BroadcastChannel' in window ? new BroadcastChannel('mafia') : null;
if (bc) { bc.postMessage(tab); bc.onmessage = e => { if (e.data === tab) return; parked = true; Net.close(); H = S = R = room = ses = null; Sound.all(); $('#app').innerHTML = '<p class="lead">Jocul e deschis în altă filă pe telefonul ăsta.</p><button class="main" onclick="location.reload()">Joacă aici</button>'; $('#sound').hidden = true; }; }

async function selftest() { // ?test=1 verifică serverele de mesaje
  setHead('Verificare', 'night'); const app = $('#app'); app.innerHTML = '';
  await Promise.all(BROKERS.map(url => new Promise(done => {
    const li = document.createElement('p'), t0 = Date.now(), top = 'mafiaro1/test/' + rnd(16), say = m => { li.textContent = `${new URL(url).host}: ${m}`; }; app.append(li); say('se verifică');
    const c = mqtt.connect(url, { clientId: 'mf_' + rnd(14), connectTimeout: 9000, reconnectPeriod: 0, protocolVersion: 4 }), end = m => { say(m); c.end(true); done(); };
    c.on('connect', () => c.publish(top, 'ok', { retain: true }, () => c.subscribe(top)));
    c.on('message', (t, p, k) => { if (p.toString() === 'ok') { c.publish(top, '', { retain: true }, () => end(`merge, ${Date.now() - t0} ms${k.retain ? ', cu memorie' : ''}`)); } });
    c.on('error', e => end('eroare ' + e.message)); setTimeout(() => { if (!li.textContent.includes('merge')) end('nu răspunde'); }, 10000);
  })));
  app.insertAdjacentHTML('beforeend', '<p><b>Verificare terminată.</b></p>');
}
(async () => {
  if (new URLSearchParams(location.search).has('test')) return selftest();
  if (!window.crypto?.subtle) { $('#app').innerHTML = '<p class="lead">Deschide pagina prin https, într-un browser actual.</p>'; return; }
  update(); me = LS.get('me'); const ua = navigator.userAgent;
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Alt dispozitiv';
  if (!me?.priv) me = { id: rnd(10), name: '', ...await Crypt.pair() };
  me.dev = dev; LS.set('me', me);
  $('#auto').checked = LS.get('auto', true); $('#auto').addEventListener('change', e => { LS.set('auto', e.target.checked); if (!e.target.checked) Sound.stop(); });
  let s = LS.get('ses'); const h = location.hash.slice(1).toUpperCase();
  if (s?.host && /^[A-Z0-9]{5}$/.test(h) && h !== s.code && swap(s.code, h)) { LS.set('ses', null); LS.set('host', null); s = null; }
  const fresh = s && Date.now() - s.at < 12 * 3600e3;
  if (fresh && (!/^[A-Z0-9]{5}$/.test(h) || h === s.code || s.host)) { await enter(s.code, s.host); awake(); } else render();
})();
