// Suche im Inhalt: Textfelder, Formulare (Aufmaß, Fensterbänke) und Text in PDFs. Handschrift und eingescannte PDFs nicht.
// Der Index liegt in einer eigenen Datenbank, getrennt von den Notizen: er ist jederzeit neu berechenbar und wird
// weder abgeglichen noch gesichert. Aufgebaut wird er beim Suchen, danach nur noch für geänderte Notizen.
import * as store from './store.js';
import { pdfTexte } from './pdf.js';
import { suchTexte as aufmassTexte } from './aufmass.js';
import { suchTexte as fensterTexte } from './fensterbank.js';
import { esc } from './util.js';

const FORM = { aufmass: aufmassTexte, fensterbank: fensterTexte };
const asP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
let dbp = null;
function db() {
  return dbp ||= (() => {
    const r = indexedDB.open('notizbuch-suche', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('notizen', { keyPath: 'id' }); r.result.createObjectStore('pdfs', { keyPath: 'id' }); };
    return asP(r).then(d => { d.onclose = () => { dbp = null; }; d.onversionchange = () => { d.close(); dbp = null; }; return d; }).catch(e => { dbp = null; throw e; });
  })();
}
// Ohne Index-Datenbank (z. B. Speicher voll) wird trotzdem gesucht, nur eben jedes Mal neu
const lies = async (s, k) => { try { return await asP((await db()).transaction(s).objectStore(s).get(k)); } catch { return undefined; } };
const schreibe = async (s, v) => { try { await asP((await db()).transaction(s, 'readwrite').objectStore(s).put(v)); } catch { /* nur Zwischenspeicher */ } };

const glatt = t => String(t || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
export const woerter = q => [...new Set(glatt(q).toLocaleLowerCase('de').split(' ').filter(Boolean))];

let index = null; // Map Notiz-ID → { id, marke, teile: [{ s: Seite | r: Raum-ID, t: Text }] }
async function lade() {
  if (index) return index;
  let alle = [];
  try { alle = await asP((await db()).transaction('notizen').objectStore('notizen').getAll()); } catch { /* neu aufbauen */ }
  index ||= new Map(alle.map(e => [e.id, e]));
  for (const id of [...index.keys()]) if (!store.note(id)) {
    index.delete(id);
    try { (await db()).transaction('notizen', 'readwrite').objectStore('notizen').delete(id); } catch { /* egal */ }
  }
  return index;
}

async function pdfSeiten(fileId) {
  const da = await lies('pdfs', fileId);
  if (da) return da.seiten;
  const f = await store.datei(fileId);
  if (!f) return null; // noch nicht aus OneDrive geholt: später noch einmal
  let seiten = [];
  try { seiten = (await pdfTexte(f.blob)).map(glatt); } catch { /* beschädigt oder geschützt: kein Text */ }
  await schreibe('pdfs', { id: fileId, seiten });
  return seiten;
}

async function lieseNotiz(n) {
  const e = { id: n.id, marke: store.syncMarke(n), teile: [] };
  if (FORM[n.art]) { e.teile = FORM[n.art](n[n.art]).map(x => ({ ...x, t: glatt(x.t) })).filter(x => x.t); return e; }
  const pages = await store.loadPages(n);
  for (const [i, p] of pages.entries()) {
    const t = (p.objects || []).filter(o => o.typ === 'text').map(o => glatt(o.text));
    if (p.bg?.art === 'pdf') { const s = await pdfSeiten(p.bg.fileId); if (s) t.push(s[p.bg.seite - 1]); else e.unvollstaendig = true; }
    const text = t.filter(Boolean).join(' · ');
    if (text) e.teile.push({ s: i + 1, t: text });
  }
  return e;
}

const veraltet = n => { const e = index.get(n.id); return !e || e.marke !== store.syncMarke(n) || e.unvollstaendig; };

// Index auf Stand bringen. weiter() → false bricht ab; melde(fertig, alle) nach jeder Notiz
let laeuft = Promise.resolve();
export function aktualisiere(weiter, melde) {
  return laeuft = laeuft.catch(() => {}).then(async () => {
    await lade();
    const offen = [...store.state.notes.values()].filter(veraltet).sort((a, b) => b.updatedAt - a.updatedAt);
    for (const [i, n] of offen.entries()) {
      if (!weiter()) return false;
      const jetzt = store.note(n.id); if (!jetzt) continue;
      try { const e = await lieseNotiz(jetzt); index.set(n.id, e); await schreibe('notizen', e); }
      catch (err) { console.warn('Suche:', err); }
      melde(i + 1, offen.length);
    }
    return true;
  });
}

// Treffer: jedes Wort muss in Titel, Ordner oder Inhalt vorkommen, mindestens eines im Inhalt
export function treffer(q) {
  const w = woerter(q), out = [];
  if (!w.length || !index) return out;
  for (const n of store.state.notes.values()) {
    const e = index.get(n.id); if (!e?.teile.length) continue;
    const kopf = glatt([n.title, ...store.path(n.folderId).map(f => f.name)].join(' ')).toLocaleLowerCase('de');
    let bester = null; const gefunden = new Set();
    for (const x of e.teile) {
      const t = x.t.toLocaleLowerCase('de'), hier = w.filter(y => t.includes(y));
      hier.forEach(y => gefunden.add(y));
      if (hier.length > (bester?.zahl || 0)) bester = { ...x, zahl: hier.length };
    }
    if (bester && w.every(y => gefunden.has(y) || kopf.includes(y))) out.push({ note: n, ...bester });
  }
  return out.sort((a, b) => b.zahl - a.zahl || b.note.updatedAt - a.note.updatedAt);
}

// Textausschnitt um den ersten Treffer, Suchwörter markiert (fertiges HTML)
export function ausschnitt(t, q) {
  const w = woerter(q), klein = t.toLocaleLowerCase('de');
  const erste = Math.min(...w.map(y => klein.indexOf(y)).filter(i => i >= 0));
  let von = Math.max(0, erste - 45); if (von) von = Math.max(von, t.indexOf(' ', von) + 1 || von); if (von > erste) von = erste;
  const bis = Math.min(t.length, erste + 110), teil = t.slice(von, bis);
  const re = new RegExp(`(${[...w].sort((a, b) => b.length - a.length).map(y => y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return (von ? '… ' : '') + teil.split(re).map((s, i) => i % 2 ? `<mark>${esc(s)}</mark>` : esc(s)).join('') + (bis < t.length ? ' …' : '');
}
