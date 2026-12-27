// Ältere Versionen einer Notiz: der Stand, bevor weitergeschrieben wurde. Liegt nur auf diesem Gerät, in einer eigenen
// Datenbank (kein Abgleich, nicht in der Sicherung). PDFs und Fotos werden nicht doppelt gespeichert, sie bleiben an der Notiz.
import * as store from './store.js';
import { uid, esc, datum } from './util.js';
import * as ui from './ui.js';

const HOECHSTENS = 10, TAGE = 30, PAUSE = 30 * 60000;
const asP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
let dbp = null;
function db() {
  return dbp ||= (() => {
    const r = indexedDB.open('notizbuch-versionen', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('liste', { keyPath: 'id' }).createIndex('noteId', 'noteId'); r.result.createObjectStore('daten', { keyPath: 'id' }); };
    return asP(r).then(d => { d.onclose = () => { dbp = null; }; d.onversionchange = () => { d.close(); dbp = null; }; return d; }).catch(e => { dbp = null; throw e; });
  })();
}
async function schreibe(fn) {
  const t = (await db()).transaction(['liste', 'daten'], 'readwrite');
  fn(t.objectStore('liste'), t.objectStore('daten'));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error || new Error('Speichern abgebrochen')); });
}
const loesche = ids => ids.length ? schreibe((l, d) => { for (const id of ids) { l.delete(id); d.delete(id); } }) : null;

const FORM = ['aufmass', 'fensterbank'];
const istFormular = n => FORM.includes(n.art);
// Gespeicherten Stand lesen (eigene Kopie, unabhängig vom offenen Editor)
async function stand(id) {
  const n = structuredClone(store.note(id));
  return { note: n, pages: istFormular(n) ? [] : await store.loadPages(n) };
}
const leer = ({ note: n, pages }) => istFormular(n) ? n.updatedAt - n.createdAt < 2000
  : pages.every(p => !p.bg && !p.strokes.length && !(p.objects || []).length);

export async function versionen(noteId) {
  const l = await asP((await db()).transaction('liste').objectStore('liste').index('noteId').getAll(noteId));
  return l.sort((a, b) => b.am - a.am || b.erfasst - a.erfasst);
}
const inhalt = async id => asP((await db()).transaction('daten').objectStore('daten').get(id));

async function merke(s) {
  if (leer(s)) return;
  const am = s.note.updatedAt, da = await versionen(s.note.id);
  if (da.some(v => v.am === am)) return; // seitdem nichts geändert
  const id = uid();
  await schreibe((l, d) => { l.put({ id, noteId: s.note.id, am, erfasst: Date.now(), seiten: s.pages.length }); d.put({ id, ...s }); });
  // Zu viele: die Version weglassen, die am dichtesten an der nächstneueren liegt. So bleiben auch ältere Tage erhalten.
  const alle = await versionen(s.note.id), weg = [];
  while (alle.length > HOECHSTENS) {
    let k = 3; // die drei neuesten bleiben immer
    for (let i = 3; i < alle.length; i++) if (alle[i - 1].am - alle[i].am < alle[k - 1].am - alle[k].am) k = i;
    weg.push(alle.splice(k, 1)[0].id);
  }
  await loesche(weg);
}

// Beim Öffnen einer Notiz anlegen, vorher() vor jedem Speichern rufen. Der Stand wird schon beim Öffnen gelesen, damit
// das Speichern nie warten muss. Nach einer halben Stunde in derselben Notiz kommt ein weiterer Stand dazu.
export function sitzung(noteId) {
  const lies = () => stand(noteId).catch(e => { console.warn('Version:', e); return null; });
  let s = lies(), am = 0;
  return {
    vorher() {
      if (!store.note(noteId)) return;
      if (!s && Date.now() - am > PAUSE) s = lies(); // liest noch vor dem folgenden Schreibvorgang
      if (!s) return;
      const x = s; s = null; am = Date.now();
      x.then(v => v && merke(v)).catch(e => console.warn('Version:', e));
    },
  };
}

export async function aufraeumen(tage = TAGE) {
  const alle = await asP((await db()).transaction('liste').objectStore('liste').getAll()), grenze = Date.now() - tage * 86400000;
  await loesche(alle.filter(v => v.erfasst < grenze || !store.note(v.noteId)).map(v => v.id));
}

async function zurueckholen(noteId, v) {
  await merke(await stand(noteId)); // jetziger Stand wird selbst zu einer Version
  await store.ersetzeInhalt(noteId, v.note, v.pages);
}

// ---------- Dialog ----------
const uhr = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
export function wann(t) {
  const tag = x => new Date(x).setHours(0, 0, 0, 0), d = Math.round((tag(Date.now()) - tag(t)) / 86400000);
  return (d === 0 ? 'Heute' : d === 1 ? 'Gestern' : new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })) + ', ' + uhr(t) + ' Uhr';
}
const seitenText = n => `${n} ${n === 1 ? 'Seite' : 'Seiten'}`;

// bilder(note, pages) → [() => Canvas] (Seiten zum Ansehen). Ergebnis: { art: 'zurueck' } | { art: 'kopie', id } | undefined
export async function oeffneVersionen(noteId, bilder) {
  const n = store.note(noteId), liste = await versionen(noteId);
  if (!liste.length) { await ui.meldung('Von dieser Notiz gibt es auf diesem Gerät noch keine ältere Version. Die App merkt sich ab jetzt den Stand, bevor du weiterschreibst.'); return; }
  const jetzt = await stand(noteId), heute = new Set(n.pageIds);
  const d = document.createElement('dialog'); d.className = 'dlg ver-dlg'; document.body.append(d);
  d.innerHTML = `<div class="seiten-kopf"><h2>Ältere Versionen</h2><span class="seiten-wahl">${esc(n.title)}</span><button type="button" class="knopf klein" data-v="zu">Schließen</button></div>
    <div class="ver-mitte"><div class="ver-liste">${liste.map(v => `<button type="button" data-id="${v.id}"><b>${wann(v.am)}</b><small>${istFormular(n) ? datum(v.am) : seitenText(v.seiten)}</small></button>`).join('')}</div>
      <div class="ver-bilder"><figure><figcaption>Jetzt</figcaption><div class="ver-bild" data-b="jetzt"></div></figure><figure><figcaption class="alt"></figcaption><div class="ver-bild" data-b="alt"></div></figure></div></div>
    <div class="ver-blatt"><button type="button" class="knopf klein" data-v="vor" aria-label="Vorherige Seite">←</button><span></span><button type="button" class="knopf klein" data-v="nach" aria-label="Nächste Seite">→</button></div>
    <p class="ver-hinweis">Beim Zurückholen bleibt der jetzige Stand als Version erhalten.</p>
    <div class="dlg-knoepfe"><button type="button" data-v="kopie">Als Kopie anlegen</button><button type="button" class="primaer" data-v="holen">Diese Version zurückholen</button></div>`;
  const $ = s => d.querySelector(s);
  let v = null, seite = 0, lauf = 0, arbeitet = false, qJetzt = null, qAlt = [];
  const zeige = async () => {
    const l = ++lauf, max = Math.max(qJetzt.length, qAlt.length);
    $('.ver-blatt').hidden = max < 2; $('.ver-blatt span').textContent = `Seite ${seite + 1} von ${max}`;
    $('[data-v=vor]').disabled = seite === 0; $('[data-v=nach]').disabled = seite >= max - 1;
    for (const [b, q] of [['jetzt', qJetzt], ['alt', qAlt]]) {
      const el = $(`[data-b=${b}]`), c = q[seite] ? await Promise.resolve(q[seite]()).catch(() => null) : null;
      if (l !== lauf) return;
      if (c) el.replaceChildren(c); else el.innerHTML = '<span>Seite gibt es hier nicht</span>';
    }
  };
  const waehle = async id => {
    for (const b of d.querySelectorAll('.ver-liste button')) b.setAttribute('aria-pressed', b.dataset.id === id);
    const x = await inhalt(id), eintrag = liste.find(y => y.id === id);
    if (!x) return ui.meldung('Diese Version lässt sich nicht mehr lesen.');
    const q = await bilder({ ...x.note, title: n.title }, x.pages);
    qJetzt ||= await bilder(jetzt.note, jetzt.pages);
    v = x; qAlt = q;
    const fehlt = x.pages.map((p, i) => heute.has(p.id) ? 0 : i + 1).filter(Boolean);
    $('.alt').textContent = wann(eintrag.am) + (fehlt.length ? ` · ${fehlt.length === 1 ? `Seite ${fehlt[0]} fehlt heute` : `${fehlt.length} Seiten fehlen heute`}` : '');
    seite = fehlt.length ? fehlt[0] - 1 : 0;
    return zeige();
  };
  return new Promise(res => {
    let wert;
    d.addEventListener('close', () => { lauf++; d.remove(); res(wert); });
    d.addEventListener('click', async e => {
      const id = e.target.closest('[data-id]')?.dataset.id, k = e.target.closest('[data-v]')?.dataset.v;
      if (arbeitet) return;
      if (id) return waehle(id);
      if (k === 'zu') return d.close();
      if (k === 'vor') { seite--; return zeige(); }
      if (k === 'nach') { seite++; return zeige(); }
      if ((k !== 'holen' && k !== 'kopie') || !v) return;
      arbeitet = true;
      try {
        if (k === 'holen') { await zurueckholen(noteId, v); wert = { art: 'zurueck' }; }
        else wert = { art: 'kopie', id: await store.kopieAus(noteId, v.note, v.pages, `${n.title} (Version ${datum(v.note.updatedAt)})`) };
        d.close();
      } catch (err) { arbeitet = false; ui.meldung('Hat nicht geklappt: ' + (err.message || err)); }
    });
    d.showModal(); waehle(liste[0].id);
  });
}
