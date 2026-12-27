// Seitenübersicht einer Notiz: Seiten antippen (auch mehrere), verschieben, kopieren, leere Seite einfügen, löschen.
// Alle Änderungen laufen über aendern() des Editors und lassen sich dort rückgängig machen.
import { seitenCanvas } from './vorschau.js';
import { uid } from './util.js';
import * as ui from './ui.js';

const kopie = p => ({ ...structuredClone(p), id: uid(), strokes: p.strokes.map(s => ({ ...structuredClone(s), id: uid() })), objects: (p.objects || []).map(o => ({ ...structuredClone(o), id: uid() })) });
const leer = p => !p.bg && !p.strokes.length && !(p.objects || []).length;

// pages: Liste des Editors (wird dort geändert), aendern(neueListe), zurueck() = Rückgängig, neueSeite(papier), springe(i)
export function oeffneSeiten({ pages, aktuell, aendern, zurueck, neueSeite, springe }) {
  const d = document.createElement('dialog');
  d.className = 'dlg seiten-dlg'; document.body.append(d);
  d.innerHTML = `<div class="seiten-kopf"><h2>Seiten</h2><span class="seiten-wahl" role="status"></span><button type="button" data-s="fertig" class="knopf primaer klein">Fertig</button></div>
    <div class="seiten-gitter"></div>
    <div class="seiten-leiste">
      <button type="button" data-s="oeffnen">Öffnen</button><button type="button" data-s="vor" aria-label="Eine Stelle nach vorne">← Nach vorne</button><button type="button" data-s="nach" aria-label="Eine Stelle nach hinten">Nach hinten →</button><button type="button" data-s="stelle">An Stelle …</button>
      <button type="button" data-s="kopie">Kopieren</button><button type="button" data-s="leer">Leere Seite davor</button><button type="button" data-s="weg" class="rot">Löschen</button><button type="button" data-s="undo">Rückgängig</button>
    </div>`;
  const $ = s => d.querySelector(s), gitter = $('.seiten-gitter');
  let wahl = new Set(pages[aktuell] ? [pages[aktuell]] : []), schritte = 0, zu = false;

  // Bilder erst zeichnen, wenn die Seite zu sehen ist (große PDFs), eines nach dem anderen
  const bilder = new Map(), warten = [];
  let malt = false;
  async function male() {
    if (malt) return; malt = true;
    while (warten.length && !zu) {
      const p = warten.shift(); if (bilder.has(p) || !pages.includes(p)) continue;
      try { bilder.set(p, await seitenCanvas(p, 260)); } catch { continue; }
      const el = gitter.querySelector(`[data-id="${p.id}"] .seiten-bild`); if (el) el.replaceChildren(bilder.get(p));
    }
    malt = false;
  }
  const seher = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { seher.unobserve(e.target); const p = pages.find(x => x.id === e.target.dataset.id); if (p && !bilder.has(p)) warten.push(p); }
    male();
  }, { root: gitter, rootMargin: '300px' });

  const auswahl = () => pages.filter(p => wahl.has(p));
  function knoepfe() {
    const w = auswahl(), n = w.length, i = pages.indexOf(w[0]), j = pages.indexOf(w.at(-1));
    $('.seiten-wahl').textContent = n ? `${n} von ${pages.length} ausgewählt` : `${pages.length} ${pages.length === 1 ? 'Seite' : 'Seiten'}, zum Auswählen antippen`;
    const aus = { oeffnen: n !== 1, vor: !n || i === 0, nach: !n || j === pages.length - 1, stelle: !n || n === pages.length, kopie: !n, leer: n !== 1, weg: !n || n === pages.length, undo: !schritte };
    for (const [k, v] of Object.entries(aus)) $(`[data-s=${k}]`).disabled = v;
    $('[data-s=weg]').title = n === pages.length ? 'Eine Seite muss bleiben' : '';
    for (const el of gitter.children) el.setAttribute('aria-pressed', wahl.has(pages.find(p => p.id === el.dataset.id)));
  }
  function zeichne() {
    seher.disconnect();
    gitter.replaceChildren(...pages.map((p, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'seiten-karte'; b.dataset.id = p.id; b.setAttribute('aria-label', 'Seite ' + (i + 1));
      b.innerHTML = `<span class="seiten-bild" style="aspect-ratio:${p.w}/${p.h}"></span><span>${i + 1}</span>`;
      if (bilder.has(p)) b.firstChild.append(bilder.get(p)); else seher.observe(b);
      return b;
    }));
    knoepfe();
  }
  const setze = (neu, gewaehlt = auswahl()) => {
    aendern(neu); schritte++; wahl = new Set(gewaehlt); zeichne();
    gitter.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  };
  const ende = () => { if (zu) return; zu = true; seher.disconnect(); d.close(); d.remove(); for (const c of bilder.values()) c.width = c.height = 0; };

  d.addEventListener('click', async e => {
    const karte = e.target.closest('.seiten-karte');
    if (karte) { const p = pages.find(x => x.id === karte.dataset.id); wahl.has(p) ? wahl.delete(p) : wahl.add(p); return knoepfe(); }
    const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
    const w = auswahl(), rest = pages.filter(p => !wahl.has(p)), i = pages.indexOf(w[0]);
    if (s === 'fertig') return ende();
    if (s === 'oeffnen') { ende(); return springe(i); }
    if (s === 'undo') { zurueck(); schritte--; wahl = new Set(auswahl()); return zeichne(); }
    // Mehrere Seiten wandern als Block, bezogen auf die erste (nach vorne) bzw. letzte (nach hinten)
    if (s === 'vor') { rest.splice(Math.max(0, i - 1), 0, ...w); return setze(rest); }
    if (s === 'nach') { const danach = pages[pages.indexOf(w.at(-1)) + 1]; rest.splice(rest.indexOf(danach) + 1, 0, ...w); return setze(rest); }
    if (s === 'stelle') {
      const t = await ui.frage(`Als Seite Nummer (1 bis ${rest.length + 1})`, String(i + 1), 'Verschieben'); if (!t) return;
      const n = Math.round(+t); if (!(n >= 1 && n <= rest.length + 1)) return ui.meldung(`Bitte eine Zahl von 1 bis ${rest.length + 1} eingeben.`);
      rest.splice(n - 1, 0, ...w); return setze(rest);
    }
    if (s === 'kopie') { const neu = w.map(kopie), l = [...pages]; l.splice(pages.indexOf(w.at(-1)) + 1, 0, ...neu); return setze(l, neu); }
    if (s === 'leer') { const p = neueSeite(w[0].paper && !w[0].bg ? w[0].paper : pages.find(x => !x.bg)?.paper || 'liniert'), l = [...pages]; l.splice(i, 0, p); return setze(l, [p]); }
    if (s === 'weg') {
      if (w.some(p => !leer(p)) && !await ui.bestaetige(`${w.length === 1 ? `Seite ${i + 1}` : w.length + ' Seiten'} löschen? Mit „Rückgängig“ kommt sie zurück, solange die Notiz offen ist.`.replace('kommt sie', w.length === 1 ? 'kommt sie' : 'kommen sie'), 'Löschen', true)) return;
      return setze(rest, []);
    }
  });
  d.addEventListener('cancel', e => { e.preventDefault(); ende(); });
  zeichne(); d.showModal();
  gitter.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
}
