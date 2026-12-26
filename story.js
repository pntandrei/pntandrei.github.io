'use strict';
// Textele de citit cu voce tare. {n} = numele jucătorului.
const TALES = {
  roles: [
    'Bine ați venit într-un oraș liniștit, unde toată lumea se salută și nimeni nu încuie ușa. Până azi. Printre voi se ascunde cineva care nu vă vrea binele. Uitați-vă fiecare la rol și nu spuneți nimănui.',
    'Se spune că în orașul ăsta nu se întâmplă niciodată nimic. Se spune greșit. Aflați-vă rolul, ascundeți ecranul și zâmbiți ca și cum n-ar fi nimic.',
    'Primarul a trimis fiecăruia o scrisoare secretă. Citiți-o singuri. Dacă vecinul se uită peste umărul vostru, notați-l pe lista de suspecți.',
  ],
  night: [
    'S-a lăsat noaptea. Se sting luminile, una câte una. Pe străzi nu mai trece nimeni, doar vântul și un câine care latră a pagubă. Dar cineva nu doarme.',
    'Ceasul din turn bate miezul nopții. Orașul trage pătura peste cap. Undeva, o ușă scârțâie. Voi ați încuiat?',
    'Ceața coboară peste case. Felinarele pâlpâie, apoi se sting. Cineva își trage mănușile, fără grabă, și alege o adresă.',
    'Noapte fără lună. Polițistul își bea cafeaua, medicul își verifică trusa, iar cineva își ascute planul. Liniște. Prea liniște.',
    'Orașul adoarme cu greu, după ziua asta. Toți se întreabă cine urmează. Cineva știe deja răspunsul.',
  ],
  dead: [
    'Se crapă de ziuă. Cocoșul cântă, se deschid obloanele, dar într-o casă lumina rămâne stinsă. Vecinii bat la ușă. Nu răspunde nimeni. {n} nu mai e printre noi.',
    'Brutăria s-a deschis, cafeaua e gata, dar un scaun rămâne gol. Pe prag, doar un papuc și un bilet: „Știa prea multe.” Orașul își ia rămas-bun de la {n}.',
    'La trei dimineața, un țipăt a trezit tot cartierul. Când s-au aprins luminile, era prea târziu. {n} iese din poveste.',
    'Poștașul a găsit ușa deschisă, ceaiul încă fierbinte și televizorul pornit. Din păcate, {n} nu va mai afla cum se termină serialul.',
    'Dimineață, pe strada mare, lumea vorbește în șoaptă. S-a găsit o pălărie, o urmă de noroi și nicio explicație. {n} a fost victima acestei nopți.',
  ],
  saved: [
    'Azi-noapte cineva a intrat pe fereastră. Ghinion: medicul era deja acolo, cu trusa deschisă și cu o față foarte obosită. Dimineață, toată lumea e la cafea.',
    'S-a auzit un zgomot, apoi pași grăbiți, apoi un plasture lipit la fix. Medicul a ajuns la timp. Nu a murit nimeni.',
    'Trebuia să fie o noapte tragică. A fost doar una scumpă la farmacie. Medicul a salvat o viață, iar killerul fierbe de nervi.',
  ],
  quiet: [
    'S-a făcut dimineață și, surpriză, toată lumea e întreagă. Fie s-a cumințit cineva, fie n-a sunat ceasul. Nu a murit nimeni.',
    'O noapte ciudat de liniștită. Nicio urmă, niciun zgomot, niciun vinovat. Asta nu vă face mai puțin suspecți.',
  ],
  day: ['Orașul se adună în piață. Cine a dormit prost? Cine evită privirile? Cine vorbește prea mult? Aveți câteva minute să vă acuzați frumos.'],
  vote: [
    'Gata cu vorba. Orașul vrea un nume. Gândiți-vă bine: un vot greșit îl face fericit pe cine nu trebuie.',
    'Piața a amuțit. Fiecare votează o singură dată și nu dă vina pe vecin. Pe cine scoateți din oraș?',
    'A venit clipa. Cine crede că știe adevărul, să voteze. Cine nu știe, să voteze cu aceeași siguranță.',
  ],
  out: [
    'Ciocănelul a căzut. Orașul a hotărât: {n} își face bagajele. „Faceți o mare greșeală!”, se aude de la poartă. Așa zic toți.',
    'S-au numărat voturile de două ori. {n} pleacă din oraș în seara asta, fără aplauze și fără desert.',
    'Mulțimea se dă la o parte. {n} trece printre voi, vă privește pe rând și iese pe poartă. Ați făcut bine? Aflați curând.',
  ],
  none: [
    'V-ați certat până la apus și nu v-ați înțeles. Nu pleacă nimeni. Undeva în mulțime, cineva răsuflă ușurat.',
    'Orașul nu s-a putut hotărî. Judecătorul își ia ciocănelul și merge acasă. Se întunecă din nou, iar vinovatul e tot aici.',
  ],
  city: ['Clopotele bat, ferestrele se deschid, lumea iese în stradă. Orașul a scăpat! Ați mințit, ați bănuit, ați greșit, dar până la urmă ați găsit vinovatul. În noaptea asta se doarme cu ușa descuiată.'],
  mafia: ['Se lasă o liniște grea. Prea târziu v-ați dat seama. Mafia râde, își aranjează pălăria și ia cheile orașului. Data viitoare, uitați-vă mai atent la cine zâmbea.'],
};
let taleOff = 0;
function taleCard(kind, seed, name, then = '') {
  const l = TALES[kind], t = l[(seed + taleOff) % l.length].replace('{n}', name ? `<b>${esc(name)}</b>` : '<b>(spune numele)</b>');
  return `<section class="tale"><h2>Povestește</h2><p>${t}</p>${then ? `<p class="then">${then}</p>` : ''}${l.length > 1 ? btn('tale', 'Altă variantă', 'ghost') : ''}</section>`;
}
// în camera cu mai multe telefoane: doar ce știe deja toată lumea, deci se poate citi liniștit
function tale() {
  if (me.id !== (S.nar || S.host)) return '';
  const seed = S.gid * 2 + S.round, n = S.news, name = n?.dead && nameOf(n.dead), card = (k, then) => taleCard(k, seed, name, then);
  const role = n?.dead && S.pl.find(p => p.id === n.dead)?.r, was = role ? `Și acum se află adevărul: era <b>${ROLES[role].t}</b>.` : '';
  const news = () => n.k === 'dawn' ? (n.dead ? 'dead' : n.saved ? 'saved' : 'quiet') : n.dead ? 'out' : 'none';
  switch (S.phase) {
    case 'roles': return card('roles');
    case 'night': return card('night', 'Luați telefoanele aproape de voi și alegeți în liniște câte un nume. Toată lumea alege, ca să nu se dea nimeni de gol.');
    case 'day': return card(news(), `${was ? was + ' ' : ''}${TALES.day[0]}`);
    case 'vote': return taleCard('vote', seed, '', 'Votați pe telefon.');
    case 'verdict': return card(news(), was);
    case 'end': return taleCard(S.winner, 0, '', was && `Povestea se încheie cu ${esc(name)}. ${was}`);
  }
  return '';
}
// pe un singur telefon: ghid pas cu pas pentru povestitor
const soloSteps = c => ['night', 'killer', c.police && 'police', c.doctors && 'doctor', 'dawn', 'vote', 'verdict'].filter(Boolean);
function soloStory() {
  const c = solo.c, st = soloSteps(c), k = st[solo.k], r = solo.r, one = (n, a, b) => n === 1 ? a : b;
  const say = (t, then) => `<section class="tale"><h2>Povestește</h2><p>${t}</p><p class="then">${then}</p></section>`;
  setHead(['dawn', 'vote', 'verdict'].includes(k) ? (k === 'vote' ? 'Votul ' : k === 'verdict' ? 'Verdictul ' : 'Ziua ') + r : 'Noaptea ' + r, ['dawn', 'vote', 'verdict'].includes(k) ? 'day' : 'night');
  const pickers = (opts) => `<div class="two">${opts.map(([v, l]) => `<button data-a="sOut" data-v="${v}" aria-pressed="${solo.o === v}">${l}</button>`).join('')}</div>`;
  let h = '';
  if (k === 'night') h = taleCard('night', r, '', 'Toată lumea închide ochii.');
  if (k === 'killer') h = say(one(c.killers, 'Killerul deschide ochii. Alege, fără niciun sunet, pe cine elimină în noaptea asta.', 'Killerii deschid ochii și se recunosc între ei. Aleg împreună, fără niciun sunet, pe cine elimină.'), one(c.killers, 'Ține minte alegerea. Apoi spune: „Killerul închide ochii.”', 'Ține minte alegerea. Apoi spune: „Killerii închid ochii.”'));
  if (k === 'police') h = say(one(c.police, 'Polițistul deschide ochii și arată spre cineva pe care îl bănuiește.', 'Polițiștii deschid ochii și arată spre cineva pe care îl bănuiesc.'), `Dă din cap dacă este Killer. Apoi spune: „${one(c.police, 'Polițistul închide', 'Polițiștii închid')} ochii.”`);
  if (k === 'doctor') h = say(one(c.doctors, 'Medicul deschide ochii și arată pe cine salvează în noaptea asta.', 'Medicii deschid ochii și arată pe cine salvează în noaptea asta.'), `Ține minte alegerea. Apoi spune: „${one(c.doctors, 'Medicul închide', 'Medicii închid')} ochii.”`);
  if (k === 'dawn') h = '<p class="lead">Ce s-a întâmplat noaptea?</p>' + pickers([['dead', 'A murit cineva'], c.doctors ? ['saved', 'A salvat medicul'] : ['quiet', 'Nu a murit nimeni']]) + (solo.o ? taleCard(solo.o, r, '', 'Toată lumea deschide ochii. ' + TALES.day[0]) : '');
  if (k === 'vote') h = taleCard('vote', r, '', 'Numără până la trei. Toți arată cu degetul în același timp.');
  if (k === 'verdict') h = '<p class="lead">Ce a hotărât orașul?</p>' + pickers([['out', 'Iese cineva'], ['none', 'Nu iese nimeni']]) + (solo.o ? taleCard(solo.o, r, '', solo.o === 'out' ? 'Persoana eliminată își arată rolul.' : '') : '') + '<p class="hint">S-a terminat jocul?</p>' + pickers([['city', 'A câștigat orașul'], ['mafia', 'A câștigat mafia']]);
  const over = solo.o === 'city' || solo.o === 'mafia';
  return h + (over ? '' : btn('sGo', k === 'verdict' ? 'Începe noaptea ' + (r + 1) : 'Mai departe', 'main', 'data-d="1"')) + (solo.k || r > 1 ? btn('sGo', 'Pasul dinainte', 'ghost', 'data-d="-1"') : '') + `<hr>${btn('sBack', 'Joc nou, aceleași setări', over ? 'main' : 'wide')}${btn('sExit', 'Înapoi la început', 'ghost')}`;
}
