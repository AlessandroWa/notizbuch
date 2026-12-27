// Geführtes Messen fürs Aufmaß: Maße kommen vom Lasermessgerät (sendet wie eine Tastatur) oder werden getippt.
// Die App setzt Klammer, Plus und Mal selbst und liefert eine normale Aufmaß-Zeile, z. B. "(1,45+3,23)x1,20".
import { esc } from './util.js';
import * as ui from './ui.js';

const MAX = 100; // m, darüber ist es fast sicher die falsche Einheit am Laser
const z2 = v => v.toFixed(2).replace('.', ',');

// Messwert lesen: "1.452", "1,452 m", "1452 mm", "145,2 cm" → Meter auf cm gerundet, sonst { fehler }
export function liesMass(text) {
  const m = /^\s*[+]?(\d+(?:[.,]\d*)?|[.,]\d+)\s*(m|cm|mm)?\s*$/i.exec(String(text || ''));
  if (!m) return { fehler: 'Das ist kein einzelnes Maß. Bitte noch einmal messen.' };
  const v = parseFloat(m[1].replace(',', '.')) / ({ cm: 100, mm: 1000 }[(m[2] || 'm').toLowerCase()] || 1);
  if (v > MAX) return { fehler: `${m[1]} m ist zu groß. Bitte in Metern eingeben und den Laser auf Meter stellen.` };
  const w = Math.round((v + Number.EPSILON) * 100) / 100;
  return w > 0 ? { wert: w } : { fehler: 'Das Maß ist 0. Bitte noch einmal messen.' };
}

// Zeile fürs Aufmaß aus den Maßen
export function zeilenText({ laengen, zwei, stueck = 1, abzug = false, bem = '' }) {
  const l = laengen.map(z2).join('+'), klammer = laengen.length > 1 && (zwei != null || stueck > 1 || abzug);
  return (abzug ? '-' : '') + (stueck > 1 ? stueck + 'x' : '') + (klammer ? `(${l})` : l) + (zwei != null ? 'x' + z2(zwei) : '') + (bem ? ' ' + bem : '');
}

// opt: { name, flaeche (Länge x zweites Maß), zweitName, wand: [Länge, zweites Maß] = Wandseiten wählbar?, rechne(text) → "7,36 m²",
//        zeile(text, wandseiten) übernimmt die Zeile }
export function oeffneMessen(opt) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.className = 'dlg am-dlg ms'; document.body.append(d);
    const touch = matchMedia('(pointer: coarse)').matches;
    let st, hinweis = '', gespeichert = 0;
    const neu = abzug => { st = { abzug, laengen: [], zwei: null, ziel: 'l', stueck: 1, bem: '' }; };
    neu(false);
    const fertig = () => st.laengen.length > 0 && (!opt.flaeche || !!st.zwei);
    const text = () => zeilenText({ laengen: st.laengen.map(x => x.v), zwei: st.zwei?.v, stueck: st.stueck, abzug: st.abzug, bem: st.bem });
    const erstName = () => st.abzug ? 'Breite' : opt.flaeche ? 'Längen' : 'Länge';
    const zweitName = () => st.abzug && opt.zweitName === 'Breite' ? 'Tiefe' : opt.zweitName;

    d.innerHTML = `<h2></h2><div class="ms-inhalt"></div>
      <label class="ms-eingabe"><span></span><input class="ms-wert" ${touch ? 'inputmode="none"' : 'inputmode="decimal"'} autocomplete="off" spellcheck="false" aria-label="Messwert in Metern"><b>m</b><button type="button" class="am-c" data-m="weiter">Weiter</button></label>
      <p class="ms-hinweis" role="status"></p>
      ${touch ? `<div class="ms-pad">${['7', '8', '9', '⌫', '4', '5', '6', ',', '1', '2', '3', '0'].map(t => `<button type="button" data-taste="${t}">${t}</button>`).join('')}</div>` : ''}
      <div class="ms-knoepfe"></div>
      <div class="dlg-knoepfe"><button type="button" data-m="zu">Schließen</button><button type="button" data-m="abzug" class="ms-ab">Übernehmen, dann Abzug</button><button type="button" class="primaer" data-m="ok">Übernehmen</button></div>`;
    const $ = s => d.querySelector(s), feld = $('.ms-wert');

    const chip = (x, art, i) => `<span class="ms-mass"><b>${z2(x.v)}</b><button type="button" data-m="weg" data-art="${art}" data-i="${i}" aria-label="Maß ${z2(x.v)} entfernen">×</button>${
      opt.wand && !st.abzug && opt.wand[art === 'l' ? 0 : 1] ? `<button type="button" class="ms-wand" data-m="wand" data-art="${art}" data-i="${i}" title="Wie viele Enden stoßen an eine Wand?">${x.w === 1 ? '1 Wand' : x.w + ' Wände'}</button>` : ''}</span>`;
    const platz = `<span class="ms-mass leer">messen …</span>`;
    function zeichne() {
      $('h2').textContent = (st.abzug ? 'Abzug messen: ' : 'Messen: ') + opt.name;
      $('.ms-inhalt').innerHTML = `<div class="ms-reihe"><i>${erstName()}</i>${st.laengen.map((x, i) => chip(x, 'l', i)).join('')}${st.ziel === 'l' ? platz : ''}</div>
        ${opt.flaeche ? `<div class="ms-reihe"><i>${zweitName()}</i>${st.zwei ? chip(st.zwei, 'z', 0) : st.ziel === 'z' ? platz : '<span class="ms-spaeter">danach</span>'}</div>` : ''}
        ${st.abzug ? `<div class="ms-reihe"><i>Was</i>${['Tür', 'Fenster', 'Öffnung'].map(b => `<button type="button" class="am-c${st.bem === b ? ' an' : ''}" data-m="bem" data-v="${b}">${b}</button>`).join('')}</div>` : ''}
        ${opt.flaeche && !st.abzug ? '' : `<div class="ms-reihe"><i>Stück</i><button type="button" class="ms-st" data-m="minus" aria-label="weniger">−</button><b class="ms-stk">${st.stueck}</b><button type="button" class="ms-st" data-m="plus" aria-label="mehr">+</button></div>`}
        <div class="ms-ergebnis"><code>${st.laengen.length ? esc(text()) : 'noch kein Maß'}</code><b>${fertig() ? esc(opt.rechne(text(), seiten())) : ''}</b></div>`;
      $('.ms-eingabe span').textContent = st.ziel === 'l' ? (st.abzug ? 'Breite' : `Länge ${st.laengen.length + 1}`) : st.ziel === 'z' ? zweitName() : 'Fertig';
      $('.ms-hinweis').textContent = hinweis || (gespeichert ? `${gespeichert} ${gespeichert === 1 ? 'Zeile' : 'Zeilen'} übernommen.` : 'Am Laser messen oder Zahl eintippen und „Weiter“.');
      $('.ms-hinweis').classList.toggle('fehler', !!hinweis);
      $('.ms-knoepfe').innerHTML = [
        opt.flaeche && st.ziel === 'l' && !st.zwei && st.laengen.length ? `<button type="button" class="am-c an" data-m="zwei">${zweitName()} messen</button>` : '',
        st.ziel !== 'l' && !st.abzug ? '<button type="button" class="am-c" data-m="laenge">+ Länge</button>' : '',
        st.laengen.length ? '<button type="button" class="am-c" data-m="zurueck">Letztes Maß zurück</button>' : ''].join('');
      $('[data-m=ok]').disabled = $('[data-m=abzug]').disabled = !fertig() && !feld.value.trim();
    }
    const seiten = () => opt.wand && !st.abzug ? [opt.wand[0] ? st.laengen.reduce((s, x) => s + x.w, 0) : 0, opt.wand[1] && st.zwei ? st.zwei.w : 0] : null;
    const fokus = () => feld.focus({ preventScroll: true });

    // Ein Maß festhalten. false = nicht angenommen (Hinweis steht da)
    function nimm() {
      stoss = null; clearTimeout(uhr);
      const t = feld.value; feld.value = ''; hinweis = '';
      if (!t.trim()) { zeichne(); return true; }
      const m = liesMass(t);
      if (m.fehler) hinweis = m.fehler;
      else if (!st.ziel) hinweis = `${z2(m.wert)} m nicht verwendet: Die Zeile ist fertig. Erst übernehmen oder „+ Länge“.`;
      else {
        const x = { v: m.wert, w: 2 };
        if (st.ziel === 'z') { st.zwei = x; st.ziel = null; }
        else { st.laengen.push(x); if (st.abzug) st.ziel = opt.flaeche && !st.zwei ? 'z' : null; }
        if (m.wert > 20) hinweis = `${z2(m.wert)} m ist ungewöhnlich lang. Stimmt die Einheit?`;
      }
      zeichne();
      return !m.fehler;
    }

    // Laser ohne Enter am Ende: kommt eine Zahl schneller, als man tippt, gilt sie nach kurzer Pause als gemessen
    let stoss = null, uhr = 0;
    feld.addEventListener('input', e => {
      const jetzt = performance.now(), n = (e.data || '').length || 1;
      stoss = stoss && jetzt - stoss.zeit < 120 ? { zeit: jetzt, n: stoss.n + n } : { zeit: jetzt, n: feld.value.length === n ? n : -99 };
      clearTimeout(uhr);
      if (stoss.n >= 3) uhr = setTimeout(nimm, 350);
      hinweis = ''; $('[data-m=ok]').disabled = $('[data-m=abzug]').disabled = !fertig() && !feld.value.trim();
    });
    d.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || (e.key === 'Tab' && feld.value.trim())) && (e.target === feld || !e.target.closest('button'))) { e.preventDefault(); nimm(); fokus(); return; }
      // Fokus verloren (Safari): Ziffern vom Laser trotzdem ins Feld leiten
      if (e.target !== feld && /^[\d.,]$/.test(e.key)) fokus();
    });

    let zuGemacht = false;
    const zu = async () => {
      if (zuGemacht) return;
      if ((st.laengen.length || feld.value.trim()) && !await ui.bestaetige('Die gemessenen Maße dieser Zeile sind noch nicht übernommen. Verwerfen?', 'Verwerfen', true)) return fokus();
      ende();
    };
    const ende = () => { if (zuGemacht) return; zuGemacht = true; clearTimeout(uhr); d.close(); d.remove(); res(gespeichert); };
    function uebernehmen() {
      if (!nimm() || hinweis.includes('nicht verwendet')) return false;
      if (!fertig()) { hinweis = `Es fehlt noch: ${st.laengen.length ? zweitName() : erstName()}.`; if (st.laengen.length) st.ziel = 'z'; zeichne(); return false; }
      opt.zeile(text(), seiten()); gespeichert++;
      return true;
    }
    d.addEventListener('click', e => {
      const taste = e.target.closest('[data-taste]')?.dataset.taste;
      if (taste) {
        feld.value = taste === '⌫' ? feld.value.slice(0, -1) : feld.value + taste;
        stoss = null; clearTimeout(uhr); hinweis = '';
        $('[data-m=ok]').disabled = $('[data-m=abzug]').disabled = !fertig() && !feld.value.trim();
        return fokus();
      }
      const b = e.target.closest('[data-m]'); if (!b) return;
      const a = b.dataset.m, liste = b.dataset.art === 'z' ? null : st.laengen, i = +b.dataset.i;
      if (a === 'zu') return zu();
      if (a === 'ok') { if (uebernehmen()) return ende(); return fokus(); }
      if (a === 'abzug') { if (uebernehmen()) { neu(true); zeichne(); } return fokus(); }
      if (a === 'weiter') { nimm(); return fokus(); }
      hinweis = '';
      if (a === 'zwei') { if (nimm()) st.ziel = 'z'; }
      if (a === 'laenge') st.ziel = 'l';
      if (a === 'zurueck') { if (st.zwei) { st.zwei = null; st.ziel = 'z'; } else { st.laengen.pop(); st.ziel = 'l'; } }
      if (a === 'weg') { if (liste) { liste.splice(i, 1); if (!liste.length || st.abzug) st.ziel = 'l'; } else { st.zwei = null; st.ziel = 'z'; } }
      if (a === 'wand') { const x = liste ? liste[i] : st.zwei; x.w = (x.w + 2) % 3; }
      if (a === 'bem') st.bem = st.bem === b.dataset.v ? '' : b.dataset.v;
      if (a === 'plus') st.stueck++;
      if (a === 'minus') st.stueck = Math.max(1, st.stueck - 1);
      zeichne(); fokus();
    });
    d.addEventListener('cancel', e => { e.preventDefault(); zu(); });
    zeichne(); d.showModal(); fokus();
  });
}
