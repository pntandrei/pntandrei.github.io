'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let sel = null, showRole = false, lastKey = '', solo = null, qr = { code: '', svg: '' };
const roleTag = r => r ? `<span class="r-${r}">${ROLES[r].t}</span>` : '';
const btn = (a, label, cls = 'main', extra = '') => `<button class="${cls}" data-a="${a}" ${extra}>${label}</button>`;

const HOUSE = '<svg viewBox="0 0 80 72" aria-hidden="true"><path class="wall" d="M12 32 40 9l28 23v38H12z"/><path class="roof" d="M7 34 40 7l33 27"/><rect class="win" x="25" y="34" width="30" height="28" rx="2"/><path class="who" d="M40 40a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM29 62c1-7 6-9 11-9s10 2 11 9z"/><path class="bars" d="M26 40l28 16M26 56l28-16"/></svg>';
function town({ can = () => false, sub = () => '', del = false } = {}) {
  return `<div class="town">${S.pl.map(p => `<div class="cell"><button class="house ${p.a ? '' : 'off'} ${sel === p.id ? 'sel' : ''}" data-a="pick" data-id="${esc(p.id)}" ${can(p) ? `aria-pressed="${sel === p.id}"` : 'disabled'}>${HOUSE}<span class="nm">${esc(p.n)}</span><span class="sub">${sub(p) || (p.id === me.id ? 'tu' : '&nbsp;')}</span></button>${del && p.id !== me.id ? `<button class="x" data-a="kick" data-id="${esc(p.id)}" aria-label="Scoate pe ${esc(p.n)}">×</button>` : ''}</div>`).join('')}</div>`;
}
function setHead(title, sky) { $('#title').textContent = title; $('#title').classList.toggle('long', title.length > 13); document.body.dataset.sky = sky; $('meta[name=theme-color]').content = sky === 'day' ? '#f28f4b' : '#15121d'; }

let parked = false;
function render() {
  if (parked) return;
  const app = $('#app'); let html;
  if (solo) html = vSolo(); else if (!ses) html = vHome(); else if (!S) html = vWait(); else html = vRoom();
  if (app._h !== html) { app._h = html; app.innerHTML = html; }
  $('#sound').hidden = !(solo?.step === 'end' || (S && isCtrl() && !['lobby', 'end'].includes(S.phase)));
  $('#mask').hidden = !(solo?.step === 'end' || (S && ses && !['lobby', 'end'].includes(S.phase)));
  $('#fun').hidden = !(solo?.step === 'end' || (S && ses && S.phase !== 'night' && S.phase !== 'roles')); // noaptea e liniște
  if (!$('#sound').hidden && Sound.ctx && !Sound.ready) { Sound.ready = true; Sound.preload(); }
  $('#autowrap').hidden = !!solo; paintNet(); clock();
}
function paintNet() { const n = $('#net'), on = !!Net.up; n.hidden = !ses || !!solo || on; n.textContent = 'Se conectează…'; }
Net.onStatus = () => { paintNet(); if (!S) render(); };

function vHome() {
  setHead('Mafia', 'night');
  const h = location.hash.slice(1).toUpperCase(), code = /^[A-Z0-9]{5}$/.test(h) ? h : '';
  const name = `<label class="f" for="name">Numele tău</label><input type="text" id="name" maxlength="16" autocomplete="given-name" autocapitalize="words" value="${esc(me.name)}" placeholder="Cum îți zic ceilalți">`;
  const n = note ? `<p class="err" role="alert">${esc(note)}</p>` : '';
  if (code) return `${n}<p class="lead">Intri în camera <b>${code}</b>.</p>${name}${btn('joinHash', 'Intră în joc', 'main', `data-c="${code}"`)}${btn('home', 'Altă cameră sau joc nou', 'ghost')}`;
  return `${n}<p class="lead">Fiecare joacă de pe telefonul lui.</p>${name}${btn('create', 'Fă o cameră nouă')}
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
  if (k !== lastKey) { taleOff = 0; cue(lastKey, S); lastKey = k; sel = null; showRole = false; }
  if (!mine) {
    setHead('Camera ' + ses.code, 'night');
    if ((S.kick[me.id] ?? -1) >= out.jc) return `<p class="lead">Nu mai ești în camera asta de pe telefonul ăsta.</p>${btn('rejoin', 'Intră din nou')}${btn('drop', 'Înapoi la început', 'wide')}`;
    if (S.pend.includes(me.id)) return `<p class="lead">Jocul a început deja, ${esc(me.name)}. Intri automat la următorul.</p><p>Jucai deja și ai schimbat telefonul? Gazda poate muta locul tău aici.</p>${btn('quit', 'Ieși din cameră', 'ghost')}`;
    return `<p class="lead">Aproape gata, te anunț gazdei…</p>${btn('quit', 'Renunță', 'ghost')}`;
  }
  const v = { lobby: vLobby, roles: vRoles, night: vNight, day: vDay, vote: vVote, verdict: vVerdict, end: vEnd }[S.phase](mine);
  return v + (isHost() && S.phase !== 'lobby' ? vPending() : '') + `<hr>${btn('quit', isHost() ? 'Închide camera' : 'Ieși din cameră', 'ghost')}`;
}
function vLobby() {
  setHead(isHost() ? 'Camera ta' : 'Camera ' + ses.code, 'night');
  const list = `<h2>${N(S.pl.length, 'jucător', 'jucători')}</h2>${town({ sub: p => [p.id === me.id ? 'tu' : p.id === S.host ? 'gazda' : '', esc(p.d)].filter(Boolean).join(', '), del: isHost() })}`;
  if (!isHost()) return `<p class="lead">Ești înăuntru, ${esc(nameOf(me.id))}. Așteptăm să pornească gazda.</p>${list}`;
  const c = H.cfg, st = cfgState(), step = (key, label, small) => `<div class="row"><span>${label}<small>${small}</small></span><span class="step"><button data-a="cfg" data-k="${key}" data-d="-1" aria-label="Mai puțini: ${label}">−</button><b>${c[key]}</b><button data-a="cfg" data-k="${key}" data-d="1" aria-label="Mai mulți: ${label}">+</button></span></div>`;
  const seg = (v, l) => `<button data-a="nar" data-v="${v}" aria-pressed="${c.nar === v}">${l}</button>`;
  return `<div class="room"><div class="qr">${qrFor(ses.code)}</div><div>Cod<b>${ses.code}</b><span class="hint">Scanați cu camera sau deschideți linkul.</span></div></div>
  ${btn('share', 'Trimite linkul', 'wide')}${list}
  ${btn('start', 'Începe jocul', 'main', st.err ? 'disabled' : '')}${st.err ? `<p class="err">${st.err}</p>` : `<p class="hint">${st.citizens === 0 ? 'Fără cetățeni simpli.' : N(st.citizens, 'cetățean simplu', 'cetățeni simpli') + '.'}${st.active < 5 ? ' Merge mai bine de la 5 jucători în sus.' : ''}</p>`}
  <h2>Roluri</h2>${step('killers', 'Killeri', 'Elimină câte un jucător noaptea')}${step('police', 'Polițiști', 'Verifică identitatea jucătorilor')}${step('doctors', 'Medici', 'Salvează un jucător pe noapte')}
  <h2>Povestitor</h2><div class="seg">${seg('none', 'Fără')}${seg('host', 'Eu')}${seg('random', 'La sorți')}</div><p class="hint">${{ none: 'Joacă toată lumea, telefoanele conduc jocul.', host: 'Tu conduci jocul și vezi toate rolurile.', random: 'Unul dintre voi, ales la întâmplare, conduce jocul.' }[c.nar]}</p>
  <label class="check"><input type="checkbox" data-a="reveal" ${c.reveal ? 'checked' : ''}> Arată rolul celor eliminați</label>`;
}
function secret() {
  if (!R || R.gid !== S.gid) return '<div class="card"><p>Se aduce cardul tău…</p></div>';
  const r = ROLES[R.role];
  return `<div class="card"><div class="ic">${r.i}</div><div class="rt r-${R.role}">${r.t}</div><p>${r.d}</p>${R.mates?.length ? `<p>Ceilalți killeri: <b>${R.mates.map(i => esc(nameOf(i))).join(', ')}</b></p>` : ''}${R.checks?.length ? `<p>${R.checks.map(c => `Noaptea ${c.r}: <b>${esc(c.n)}</b> ${c.k ? 'este Killer' : 'nu este Killer'}`).join('<br>')}</p>` : ''}</div>`;
}
const peek = () => (showRole ? secret() : '') + btn('peek', showRole ? 'Ascunde cardul' : 'Vezi cardul tău secret', 'wide');
const waiting = () => { const w = S.pl.filter(p => p.a && !p.ok && p.id !== S.nar); return w.length ? `<p class="hint">Mai așteptăm: ${w.map(p => esc(p.n)).join(', ')}.</p>` : ''; };
function vRoles(m) {
  setHead('Rolul tău', 'night');
  const nar = S.nar === me.id;
  if (nar) return tale() + secret() + narList() + waiting() + ctrl('Începe noaptea');
  const wasOk = m.ok || (out.d?.k === keyOf(S));
  let h;
  if (!showRole) h = `<div class="card"><div class="ic">🕵️</div><div class="rt">Rol ascuns</div><p>Ai grijă să nu se uite nimeni în ecranul tău.</p></div>${btn('peek', wasOk ? 'Mai arată-mi o dată' : 'Arată rolul', wasOk ? 'wide' : 'main')}`;
  else h = secret() + btn('seen', 'Am înțeles, ascunde', 'main', R ? '' : 'disabled');
  return tale() + h + waiting() + (isCtrl() ? ctrl('Începe noaptea') : wasOk ? '<p>Noaptea începe când e gata toată lumea.</p>' : '');
}
const ASK = { killer: 'Pe cine elimini în noaptea asta?', police: 'Pe cine verifici?', doctor: 'Pe cine salvezi?', citizen: 'Pe cine bănuiești? (nu are efect, dar alege și tu)' };
function vNight(m) {
  setHead('Noaptea ' + S.round, 'night');
  const go = ctrl('Treci la dimineață');
  if (S.nar === me.id) return `${tale()}${S.dawn ? '<p class="news">Au ales toți. Se face dimineață…</p>' : waiting()}${narList()}${go}`;
  if (!m.a) return `${tale()}<p class="lead">Ești eliminat. Stai cuminte și nu da nimic de gol.</p>${town({ sub: stat })}${S.dawn ? '<p class="news">Se face dimineață…</p>' : waiting()}${go}`;
  if (!R || R.gid !== S.gid) return secret();
  const killer = R.role === 'killer', picks = Object.entries(R.picks || {});
  const chk = R.role === 'police' && m.ok ? R.checks?.filter(c => c.r === S.round).pop() : null;
  const d = out.d?.k === keyOf(S) && S.pl.find(p => p.id === out.d.t)?.a ? out.d.t : null; // dacă cel ales a ieșit din joc, alegi din nou
  const agree = !killer || picks.every(([, t]) => t === d), locked = chk || (d && (!killer || S.dawn));
  const can = p => !locked && !S.dawn && p.a && p.id !== S.nar && (killer ? p.id !== me.id && !R.mates.includes(p.id) : R.role === 'doctor' || p.id !== me.id);
  const team = killer && R.mates.length ? `<p>${R.mates.filter(i => S.pl.find(p => p.id === i)?.a).map(i => `${esc(nameOf(i))}: ${R.picks[i] ? `<b>${esc(nameOf(R.picks[i]))}</b>` : 'nu a ales încă'}`).join('<br>')}</p>` : '';
  let h = tale() + `<p class="lead">${locked ? `Ai ales: <b>${esc(chk ? chk.n : nameOf(d))}</b>.` : ASK[R.role]}</p>`;
  if (chk) h += `<p class="news">${esc(chk.n)} ${chk.k ? 'este Killer' : 'nu este Killer'}.</p>`;
  if (killer) h += team + (d ? `<p>Ai ales <b>${esc(nameOf(d))}</b>.${agree ? '' : ' Trebuie să alegeți aceeași persoană.'}</p>` : '');
  h += town({ can, sub: stat });
  if (!locked && !S.dawn) h += btn('confirm', sel ? `Confirmă: ${esc(nameOf(sel))}` : 'Alege pe cineva', 'main', sel ? '' : 'disabled');
  return h + (S.dawn ? '<p class="news">Au ales toți. Se face dimineață…</p>' : waiting()) + go;
}
const stat = p => p.r ? roleTag(p.r) : p.id === me.id ? 'tu' : p.a && p.ok ? 'gata' : '';
function story() {
  const n = S.news; if (!n) return '';
  const role = id => { const r = S.pl.find(p => p.id === id)?.r; return r ? ` Era ${roleTag(r)}.` : ''; };
  if (n.k === 'dawn') return `<p class="news">${n.dead ? `${esc(nameOf(n.dead))} nu s-a mai trezit.${role(n.dead)}` : n.saved ? 'Nu a murit nimeni. Medicul a ajuns la timp.' : 'Noaptea a trecut în liniște. Nu a murit nimeni.'}</p>`;
  const by = {}; for (const [a, t] of n.votes) (by[t] ||= []).push(a);
  return `<p class="news">${n.dead ? `Orașul a decis: ${esc(nameOf(n.dead))} iese din joc.${role(n.dead)}` : n.tie ? 'Egalitate. Nu iese nimeni.' : 'Orașul nu a eliminat pe nimeni.'}</p><ul class="list">${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([t, a]) => `<li><b>${t === '-' ? 'Nimeni' : esc(nameOf(t))}: ${N(a.length, 'vot', 'voturi')}</b><br><span class="hint">${a.map(i => esc(nameOf(i))).join(', ')}</span></li>`).join('')}</ul>`;
}
function vDay(m) {
  setHead('Ziua ' + S.round, 'day');
  return `${story()}${tale()}<p>${m.a ? 'Discutați: cine pare killer?' : 'Ești eliminat, poți doar asculta.'} <span class="clock" id="clock"></span></p>${town({ sub: stat })}${S.nar === me.id ? narList() : peek()}${ctrl('Începe votul')}${isCtrl() ? '' : '<p class="hint">Gazda pornește votul când ați terminat discuția.</p>'}`;
}
function vVote(m) {
  setHead('Votul ' + S.round, 'day');
  const d = out.d?.k === keyOf(S) && (out.d.t === '-' || S.pl.find(p => p.id === out.d.t)?.a) ? out.d.t : null, go = ctrl('Închide votul');
  if (S.nar === me.id) return tale() + waiting() + narList() + go;
  if (!m.a) return `${tale()}<p class="lead">Se votează. Tu ești eliminat.</p>${town({ sub: stat })}${waiting()}${go}`;
  return `${tale()}<p class="lead">${d ? `Ai votat: <b>${d === '-' ? 'Nimeni' : esc(nameOf(d))}</b>. Te poți răzgândi până votează toți.` : 'Pe cine scoateți din oraș?'}</p>${town({ can: p => p.a && p.id !== me.id && p.id !== S.nar, sub: p => p.r ? roleTag(p.r) : p.id === me.id ? 'tu' : p.a && p.ok ? 'a votat' : '' })}${btn('confirm', sel ? `Votează: ${esc(nameOf(sel))}` : 'Alege pe cineva', 'main', sel ? '' : 'disabled')}${btn('skip', 'Nu votez pe nimeni', 'wide')}${waiting()}${go}`;
}
function vVerdict() { setHead('Verdictul', 'day'); return story() + tale() + town({ sub: stat }) + (S.nar === me.id ? narList() : '') + ctrl('Începe noaptea') + (isCtrl() ? '' : '<p class="hint">Urmează noaptea.</p>'); }
function vEnd() {
  const city = S.winner === 'city'; setHead(city ? 'A câștigat orașul' : 'A câștigat mafia', city ? 'day' : 'night');
  return story() + tale() + town({ sub: stat }) + (isCtrl() ? btn('next', 'Joc nou, aceeași cameră') : '<p>Rămâi aici. Gazda poate porni un joc nou.</p>');
}
function narList() {
  if (!R?.all) return '';
  const a = S.phase === 'vote' ? R.votes : R.acts;
  return `<h2>Ce vezi doar tu</h2><ul class="list">${S.pl.filter(p => p.id !== S.nar).map(p => `<li>${p.a ? '' : '<s>'}<b>${esc(p.n)}</b>${p.a ? '' : '</s>'} ${roleTag(R.all[p.id])}${a?.[p.id] ? `<br>a ales: <b>${a[p.id] === '-' ? 'Nimeni' : esc(nameOf(a[p.id]))}</b>` : ''}</li>`).join('')}</ul>`;
}
function ctrl(label) {
  if (!isCtrl()) return '';
  const w = ['roles', 'night', 'vote'].includes(S.phase) && S.pl.some(p => p.a && !p.ok && p.id !== S.nar);
  return `<div class="ctrl"><h2>${S.nar === me.id ? 'Conduci jocul' : 'Ești gazda'}</h2>${btn('next', w ? label + ' fără să mai aștepți' : label, w ? 'wide' : 'main', w ? 'data-ask="1"' : '')}${btn('outAsk', 'A plecat cineva din joc', 'ghost')}</div>${outOpen ? `<p>Pe cine scoți?</p><div class="two">${S.pl.filter(p => p.a && p.id !== S.nar).map(p => btn('out', esc(p.n), '', `data-id="${esc(p.id)}"`)).join('')}</div>` : ''}`;
}
let outOpen = false;
function vPending() {
  if (!H.pend.length) return '';
  return `<h2>Așteaptă să intre</h2><ul class="list">${H.pend.map(n => { const opts = H.players.filter(p => p.id !== me.id).sort((a, b) => (b.name.toLowerCase() === n.name.toLowerCase()) - (a.name.toLowerCase() === n.name.toLowerCase())); return `<li><b>${esc(n.name)}</b> (${esc(n.dev)}) intră la jocul următor. Dacă juca deja de pe alt telefon, mută-i locul:<div class="two">${opts.map(p => btn('move', 'Este ' + esc(p.name), '', `data-id="${esc(p.id)}" data-n="${esc(n.id)}"`)).join('')}</div></li>`; }).join('')}</ul>`;
}
function qrFor(code) {
  if (qr.code !== code) { const q = qrcode(0, 'M'); q.addData(linkFor(code)); q.make(); qr = { code, svg: q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }; }
  return qr.svg;
}
const linkFor = code => location.origin + location.pathname + '#' + code;
function clock() { const c = $('#clock'); if (c && S?.t0) { const s = Math.max(0, Math.round((Date.now() - S.t0) / 1000)); c.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } }
setInterval(clock, 1000);

// sunete automate, doar pe telefonul care conduce
function cue(prev, s) {
  if (!prev || s.gid !== +prev.split(':')[0] || !$('#auto').checked || me.id !== (s.nar || s.host)) { if (s.phase === 'lobby') Sound.all(); return; }
  if (s.phase === 'night') { Sound.play('night'); if (!Sound.yt) Sound.start(); return; }
  if (s.phase === 'vote' || s.phase === 'roles') return;
  Sound.stop(); if (s.phase === 'end') Sound.stopYt();
  const dawn = s.news?.k === 'dawn'; let t = 0;
  if (dawn) { Sound.play('dawn'); t = 3200; if (s.news.dead) Sound.play('kill', t); else if (s.news.saved) Sound.play('doctor', t); if (s.news.dead) t += 3600; }
  else if (s.news) { Sound.play('gavel'); t = 2600; }
  if (s.phase === 'end') Sound.play(s.winner === 'city' ? 'city' : 'mafia', t);
}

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
    return solo.show ? `<div class="card"><div class="ic">${r.i}</div><div class="rt r-${solo.deck[solo.i]}">${r.t}</div><p>${solo.deck[solo.i] === 'police' ? 'Noaptea întrebi povestitorul dacă un jucător este Killer.' : solo.deck[solo.i] === 'narrator' ? 'Ești moderatorul jocului. Conduci etapele de zi și noapte.' : r.d}</p></div>${btn('sNext', 'Ascunde și dă mai departe')}`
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
  start: () => { startGame(); scrollTo(0, 0); },
  cfg(el) { const k = el.dataset.k, c = H.cfg; c[k] = Math.max(k === 'killers' ? 1 : 0, Math.min(10, c[k] + +el.dataset.d)); if (k === 'killers') c.touched = true; commit(); },
  nar(el) { H.cfg.nar = el.dataset.v; tune(); commit(); }, reveal(el) { H.cfg.reveal = el.checked; commit(); },
  kick(el) { const p = hp(el.dataset.id); if (p && confirm(`Scoți din cameră: ${p.name}?`)) { kickOut(p.id); commit(); } },
  move(el) { moveSeat(el.dataset.id, el.dataset.n); commit(); },
  peek() { showRole = !showRole; render(); }, seen() { showRole = false; choose('ok'); },
  pick(el) { sel = sel === el.dataset.id ? null : el.dataset.id; render(); }, confirm() { if (sel) { const t = sel; sel = null; choose(t); } }, skip() { sel = null; choose('-'); },
  next(el) { if (el.dataset.ask && !confirm('Nu au răspuns toți. Treci mai departe?')) return; outOpen = false; order('next'); scrollTo(0, 0); },
  outAsk() { outOpen = !outOpen; render(); }, out(el) { if (confirm(`${nameOf(el.dataset.id)} iese din joc?`)) { outOpen = false; order('out', el.dataset.id); } },
  sfx: el => Sound.play(el.dataset.s), synth: () => Sound.loop ? Sound.stop() : Sound.start(), yt: el => Sound.toggleYt(+el.dataset.n, el.dataset.v),
  solo() { me.name = $('#name').value.trim() || me.name; solo = { step: 'setup', c: LS.get('solo', soloDef()) }; render(); scrollTo(0, 0); },
  sCfg(el) { const k = el.dataset.k, c = solo.c, lim = { players: [3, 30], narrator: [0, 1], killers: [1, 29], police: [0, 29], doctors: [0, 29] }[k]; c[k] = Math.max(lim[0], Math.min(lim[1], c[k] + +el.dataset.d)); LS.set('solo', c); render(); },
  sReset() { solo.c = soloDef(); LS.set('solo', solo.c); render(); },
  sStart() { const c = solo.c, d = [...Array(c.narrator).fill('narrator'), ...Array(c.killers).fill('killer'), ...Array(c.police).fill('police'), ...Array(c.doctors).fill('doctor')]; while (d.length < c.players) d.push('citizen'); Object.assign(solo, { step: 'deal', deck: shuffle(d), i: 0, show: false }); render(); scrollTo(0, 0); },
  sNext() { if (!solo.show) solo.show = true; else { solo.show = false; if (++solo.i >= solo.c.players) Object.assign(solo, { step: 'end', k: 0, r: 1, o: null }); } render(); scrollTo(0, 0); },
  tale() { taleOff++; render(); },
  sGo(el) { // trece pasul și pornește sunetul potrivit
    const n = soloSteps(solo.c).length, d = +el.dataset.d; solo.k += d; solo.o = null; if (solo.k >= n) { solo.k = 0; solo.r++; } else if (solo.k < 0) { solo.k = n - 1; solo.r--; } render(); scrollTo(0, 0);
    if (d < 0) return; const k = soloSteps(solo.c)[solo.k];
    if (k === 'night') { Sound.play('night'); if (!Sound.yt) Sound.start(); } else if (k === 'dawn') { Sound.stop(); Sound.play('dawn'); } else if (k === 'verdict') Sound.play('gavel'); else if (k !== 'vote') Sound.play(k === 'killer' ? 'kill' : k);
  },
  sOut(el) { solo.o = el.dataset.v; render(); if (solo.o === 'dead') Sound.play('kill'); if (solo.o === 'saved') Sound.play('doctor'); if (solo.o === 'city' || solo.o === 'mafia') { Sound.stop(); Sound.play(solo.o); } },
  mask: () => Sound.mask(),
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); return; } if (!ses) return; awake(); if (Date.now() - hiddenAt > 4000) Net.kick(); if (H) { ready(); commit(); } });
addEventListener('online', () => Net.kick());
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(c) || c === ses?.code) return; if (ses && H && !swap(ses.code, c)) { history.replaceState(null, '', location.pathname + location.search + '#' + ses.code); return; } if (ses) leave(); history.replaceState(null, '', '#' + c); solo = null; render(); });
const swap = (a, b) => confirm(`Ai deja camera ${a} deschisă. O lași și intri în ${b}?`);
// o singură filă activă pe telefon: ultima deschisă
const tab = rnd(8), bc = 'BroadcastChannel' in window ? new BroadcastChannel('mafia') : null;
if (bc) { bc.postMessage(tab); bc.onmessage = e => { if (e.data === tab) return; parked = true; Net.close(); clearTimeout(dawnT); H = S = R = room = ses = null; Sound.all(); $('#app').innerHTML = '<p class="lead">Jocul e deschis în altă filă pe telefonul ăsta.</p><button class="main" onclick="location.reload()">Joacă aici</button>'; $('#sound').hidden = true; }; }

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
  me = LS.get('me'); const ua = navigator.userAgent;
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Alt dispozitiv';
  if (!me?.priv) me = { id: rnd(10), name: '', ...await Crypt.pair() };
  me.dev = dev; LS.set('me', me);
  $('#auto').checked = LS.get('auto', true); $('#auto').addEventListener('change', e => { LS.set('auto', e.target.checked); if (!e.target.checked) Sound.stop(); });
  let s = LS.get('ses'); const h = location.hash.slice(1).toUpperCase();
  if (s?.host && /^[A-Z0-9]{5}$/.test(h) && h !== s.code && swap(s.code, h)) { LS.set('ses', null); LS.set('host', null); s = null; }
  const fresh = s && Date.now() - s.at < 12 * 3600e3;
  if (fresh && (!/^[A-Z0-9]{5}$/.test(h) || h === s.code || s.host)) { await enter(s.code, s.host); awake(); } else render();
})();
