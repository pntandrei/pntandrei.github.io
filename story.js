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
// Ghidul povestitorului, pas cu pas. Nu cere nicio alegere: doar ce citește și ce urmează.
// g = { k: pasul, r: runda, o: finalul }, c = câți sunt din fiecare rol, who(rol) = numele lor, dacă le știm
const guideSteps = c => ['night', 'killer', c.police && 'police', c.doctors && 'doctor', 'dawn', 'vote', 'verdict'].filter(Boolean);
function guide(g, c, who = () => '', killers = '') {
  const k = guideSteps(c)[g.k], r = g.r, one = (n, a, b) => n === 1 ? a : b, day = ['dawn', 'vote', 'verdict'].includes(k);
  setHead((k === 'vote' ? 'Votul ' : k === 'verdict' ? 'Verdictul ' : day ? 'Ziua ' : 'Noaptea ') + r, day ? 'day' : 'night');
  if (g.o) return taleCard(g.o, 0, '');
  const say = (t, then, names = '') => `${names}<section class="tale"><h2>Povestește</h2><p>${t}</p><p class="then">${then}</p></section>`;
  const gone = r > 1 ? ' Dacă a ieșit din joc, spune textul oricum, ca să nu se afle.' : '';
  const either = (a, ka, b, kb, then) => { const p = x => { const l = TALES[x]; return l[(r + taleOff) % l.length].replace('{n}', '<b>(spune numele)</b>'); }; return `<section class="tale"><h2>${a}</h2><p>${p(ka)}</p></section><section class="tale"><h2>${b}</h2><p>${p(kb)}</p></section>${then ? `<p>${then}</p>` : ''}${btn('tale', 'Altă variantă', 'ghost')}`; };
  switch (k) {
    case 'night': return taleCard('night', r, '', 'Toată lumea închide ochii.');
    case 'killer': return say(one(c.killers, 'Killerul deschide ochii. Arată, fără niciun sunet, pe cine elimină în noaptea asta.', 'Killerii deschid ochii și se recunosc între ei. Arată împreună, fără niciun sunet, pe cine elimină.'), one(c.killers, 'Ține minte pe cine a arătat. Apoi spune: „Killerul închide ochii.”', 'Ține minte pe cine au arătat. Apoi spune: „Killerii închid ochii.”'), who('killer'));
    case 'police': return say(one(c.police, 'Polițistul deschide ochii și arată spre cineva pe care îl bănuiește.', 'Polițiștii deschid ochii și arată spre cineva pe care îl bănuiesc.'), `Dă din cap ${killers ? 'doar dacă arată spre ' + killers : 'dacă este Killer'}. Apoi spune: „${one(c.police, 'Polițistul închide', 'Polițiștii închid')} ochii.”${gone}`, who('police'));
    case 'doctor': return say(one(c.doctors, 'Medicul deschide ochii și arată pe cine salvează în noaptea asta.', 'Medicii deschid ochii și arată pe cine salvează în noaptea asta.'), `Ține minte alegerea. Apoi spune: „${one(c.doctors, 'Medicul închide', 'Medicii închid')} ochii.”${gone}`, who('doctor'));
    case 'dawn': return `<p class="lead">Toată lumea deschide ochii. Citește ce se potrivește.</p>${either('Dacă a murit cineva', 'dead', 'Dacă nu a murit nimeni', c.doctors ? 'saved' : 'quiet', TALES.day[0])}`;
    case 'vote': return taleCard('vote', r, '', 'Numără până la trei. Toți arată cu degetul în același timp.');
    case 'verdict': return `${either('Dacă iese cineva', 'out', 'Dacă nu iese nimeni', 'none')}<h2>S-a terminat jocul?</h2><p class="hint">${one(c.killers, 'Orașul câștigă când iese killerul. Mafia câștigă când killerul rămâne cu o singură persoană.', 'Orașul câștigă când au ieșit toți killerii. Mafia câștigă când killerii sunt cel puțin la fel de mulți ca restul.')}</p><div class="two">${btn('gEnd', 'A câștigat orașul', '', 'data-v="city"')}${btn('gEnd', 'A câștigat mafia', '', 'data-v="mafia"')}</div>`;
  }
}
const guideNext = (g, c, first) => g.o ? btn('gGo', 'Înapoi, nu s-a terminat', 'ghost', 'data-d="-1"') : btn('gGo', guideSteps(c)[g.k] === 'verdict' ? 'Începe noaptea ' + (g.r + 1) : 'Mai departe', 'main', 'data-d="1"') + (first ? '' : btn('gGo', 'Pasul dinainte', 'ghost', 'data-d="-1"'));
function soloStory() { // pe un singur telefon
  const g = solo; return guide(g, g.c) + guideNext(g, g.c, !g.k && g.r === 1) + `<hr>${btn('sBack', 'Joc nou, aceleași setări', g.o ? 'main' : 'wide')}${btn('sExit', 'Înapoi la început', 'ghost')}`;
}
