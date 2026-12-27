// Oberfläche: Seitenleiste, Ordneransicht, Suche, Einstellungen, Editor. Navigation über #-Adressen.
import * as store from './store.js';
import * as ui from './ui.js';
import { exportiere, lies, stelleWiederHer } from './backup.js';
import { importiere, importiereAusOneDrive, ordnungWiederherstellen, zaehleDoppelte, doppelteZusammenfuehren, einsortierbar, todoEinsortieren } from './import.js';
import { VORLAGEN } from './vorlagen.js';
import { pdfAusSeiten } from './pdfexport.js';
import { makeThumb, seitenCanvas } from './vorschau.js';
import { oeffneAufmass, neuesAufmass, seiten as aufmassSeiten } from './aufmass.js';
import * as laeufer from './laeufer.js';
import { oeffneFensterbank, neueFensterbaenke, seiten as fensterbankSeiten, pdfTitel as fensterbankTitel } from './fensterbank.js';
import * as sync from './sync.js';
import { ziehenEinrichten } from './ziehen.js';
import { openEditor } from './editor.js';
import * as inhalt from './suche.js';
import * as versionen from './versionen.js';
import * as sicherung from './sicherung.js';
import { PAPIERE } from './ink.js';
import { esc, datum, VERSION } from './util.js';

const side = document.getElementById('side');
const main = document.getElementById('main');
const rail = document.getElementById('rail');

// ---------- Darstellung: automatisch (wie das Gerät), hell oder dunkel ----------
const darstellung = () => localStorage.getItem('nb.darstellung') || '';
function setzeDarstellung(v) {
  if (v) { localStorage.setItem('nb.darstellung', v); document.documentElement.dataset.theme = v; }
  else { localStorage.removeItem('nb.darstellung'); delete document.documentElement.dataset.theme; }
  faerbeStatusleiste();
}
function faerbeStatusleiste() {
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--leiste').trim() || '#1D2A33';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', faerbeStatusleiste);
const ORDNER_PFAD = 'M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2.2h7A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z';
const ordnerSymbol = (farbe, gr = 22) => `<svg class="osym" width="${gr}" height="${gr}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ORDNER_PFAD}" fill="${farbe}"/><path d="M3 9h18" stroke="rgba(255,255,255,.35)" stroke-width="1.4"/></svg>`;
// Anzahl Notizen je Ordner inklusive Unterordner
function zaehleAlle() {
  const direkt = new Map();
  for (const n of store.state.notes.values()) direkt.set(n.folderId, (direkt.get(n.folderId) || 0) + 1);
  const summe = new Map();
  const lauf = id => { let z = direkt.get(id) || 0; for (const k of store.children(id)) z += lauf(k.id); summe.set(id, z); return z; };
  for (const f of store.children(null)) lauf(f.id);
  return summe;
}
const SVG = {
  senden: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3.5L10.5 13.5M21 3.5l-6.5 17-4-7-7-4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  teilen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v7.5h14V12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  aktualisieren: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-13.7 5.6M4 12a8 8 0 0 1 13.7-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18 3v4h-4M6 21v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  korb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.8l1.6 2.3 2.7-.7.7 2.7 2.6 1-.9 2.6 1.8 2.1-2.2 1.7.3 2.8-2.8.2-1.2 2.5-2.5-1.2L12 21.2l-1.6-2.3-2.7.7-.7-2.7-2.6-1 .9-2.6L3.5 11l2.2-1.7-.3-2.8 2.8-.2 1.2-2.5 2.5 1.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  lupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  mehr: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18.5" cy="12" r="1.8" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

// ---------- Zustand ----------
const offen = new Set(JSON.parse(localStorage.getItem('nb.offen') || '[]'));
const merkeOffen = () => localStorage.setItem('nb.offen', JSON.stringify([...offen]));
let editor = null;
let zuletztAufgeklappt = null;
let offeneNotiz = null;
let aktuellerOrdner = null;

const route = () => {
  const [, art = '', wert = ''] = location.hash.match(/^#\/([^/]*)\/?(.*)$/) || [];
  return { art, wert: decodeURIComponent(wert) };
};
const geh = (h, ersetzen = false) => {
  if (location.hash === h) return render();
  if (ersetzen) { history.replaceState(null, '', h); render(); } else location.hash = h;
};

// ---------- Seitenleiste ----------
function zeichneSeite() {
  const { art, wert } = route();
  const aktiv = art === 'ordner' ? wert : null;
  // Den Weg zum geöffneten Ordner nur beim Öffnen aufklappen, danach bestimmt der Pfeil
  if (aktiv && aktiv !== zuletztAufgeklappt) { for (const f of store.path(aktiv).slice(0, -1)) offen.add(f.id); zuletztAufgeklappt = aktiv; merkeOffen(); }
  const anzahl = zaehleAlle();
  const zeilen = [];
  const lauf = (pid, tiefe) => {
    for (const f of store.children(pid)) {
      const kinder = store.children(f.id).length > 0;
      const auf = offen.has(f.id), c = store.farbe(f), ist = f.id === aktiv;
      zeilen.push(`<div class="baum-zeile${ist ? ' aktiv' : ''}${tiefe ? ' unter' : ''}" data-ordner="${f.id}" data-zieh="ordner:${f.id}" style="--tiefe:${tiefe};--farbe:${c}" role="treeitem" ${kinder ? `aria-expanded="${auf}"` : ''}>
        ${ordnerSymbol(c, tiefe ? 18 : 22)}<span class="nm">${esc(f.name)}</span>
        ${anzahl.get(f.id) ? `<span class="anz">${anzahl.get(f.id)}</span>` : ''}
        ${kinder ? `<button class="chev${auf ? ' auf' : ''}" data-a="klapp" data-id="${f.id}" aria-label="${auf ? 'Zuklappen' : 'Aufklappen'}">${SVG.chev}</button>` : '<span class="chev-platz"></span>'}
      </div>`);
      if (kinder && auf) lauf(f.id, tiefe + 1);
    }
  };
  lauf(null, 0);
  const q = art === 'suche' ? wert : '';
  side.innerHTML = `
    <div class="side-oben">
      <img class="logo" src="icons/logo-walz.svg" alt="WALZ">
      <span class="sp"></span>
      <button class="rund aktualisieren" data-a="aktualisieren" aria-label="Jetzt aktualisieren" title="Jetzt aktualisieren: mit OneDrive abgleichen">${SVG.aktualisieren}</button>
      <button class="rund" data-a="einstellungen" aria-label="Einstellungen" title="Einstellungen">${SVG.gear}</button>
    </div>
    <label class="suche">${SVG.lupe}<input type="search" id="suche" placeholder="Suchen" value="${esc(q)}" autocomplete="off" enterkeyhint="search"></label>
    <div class="side-kopf" data-ziel="oben"><span>Ordner</span><button class="rund" data-a="neuer-ordner" aria-label="Neuer Ordner" title="Neuer Ordner">${SVG.plus}</button></div>
    <nav class="baum" role="tree" aria-label="Ordner">${zeilen.join('')}</nav>
    <button class="papierkorb-zeile${art === 'papierkorb' ? ' aktiv' : ''}" data-a="papierkorb">${SVG.korb}<span>Papierkorb</span><span class="anz" id="korb-anz" hidden></span></button>
    <button class="sync-zeile" id="sync-zeile" data-a="einstellungen" hidden></button>`;
  store.papierkorb().then(l => { for (const a of [document.getElementById('korb-anz'), document.getElementById('rail-korb')]) if (a) { a.hidden = !l.length; a.textContent = l.length; } }).catch(() => {});
  const railAktiv = art === 'suche' ? 'suche' : art === 'papierkorb' ? 'papierkorb' : art === 'einstellungen' ? 'einstellungen' : 'ordner';
  for (const b of rail.querySelectorAll('[data-a]')) b.classList.toggle('on', b.dataset.a === railAktiv);
  zeigeSync();
}

// Statuszeile OneDrive (unten in der Seitenleiste und in den Einstellungen)
function syncText() {
  const st = sync.status;
  if (!sync.eingerichtet()) return '';
  if (!st.angemeldet) return st.fehler === 'OneDrive: Anmeldung abgelaufen' ? 'OneDrive: Anmeldung abgelaufen – tippen' : (st.fehler || 'OneDrive: nicht angemeldet');
  if (st.laeuft) return 'OneDrive: wird abgeglichen …';
  if (st.fehler) return st.fehler;
  if (!navigator.onLine) return st.ausstehend ? 'Offline: Änderungen werden später hochgeladen' : 'Offline';
  if (st.ausstehend) return 'OneDrive: Änderungen werden hochgeladen …';
  if (st.zuletzt) return 'OneDrive: abgeglichen ' + new Date(st.zuletzt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return 'OneDrive: verbunden';
}
// Knopf "Jetzt aktualisieren": sofort abgleichen und nach neuer App-Version schauen
async function aktualisieren() {
  swReg?.update().catch(() => {});
  if (!sync.eingerichtet()) return ui.meldung('Der OneDrive-Abgleich ist auf diesem Gerät noch nicht eingerichtet: Einstellungen › OneDrive-Abgleich.');
  if (!navigator.onLine) return hinweis('Keine Internetverbindung – Änderungen werden später abgeglichen');
  if (!sync.status.angemeldet) return sync.anmelden();
  await sync.abgleichen();
  if (sync.status.laeuft) await sync.abgleichen();
  if (sync.anmeldungAbgelaufen()) return; // Hinweis oben erscheint, ggf. stille Erneuerung läuft
  if (sync.status.fehler) return ui.meldung(sync.status.fehler);
  hinweis('Alles aktuell · ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  render();
}

function zeigeSync() {
  for (const knopf of document.querySelectorAll('.aktualisieren')) {
    knopf.classList.toggle('dreht', !!sync.status.laeuft);
    knopf.classList.toggle('warnung', !!sync.status.fehler || (sync.eingerichtet() && !sync.status.angemeldet));
    knopf.hidden = !sync.eingerichtet();
  }
  let banner = document.getElementById('anmelde-banner');
  if (sync.anmeldungAbgelaufen() && !editor) {
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'anmelde-banner'; banner.setAttribute('role', 'alert');
      banner.innerHTML = '<span><b>OneDrive-Anmeldung abgelaufen.</b> Änderungen werden gerade nicht abgeglichen.</span><button>Neu anmelden</button>';
      banner.querySelector('button').onclick = () => sync.anmelden();
      document.body.append(banner);
      const b = banner;
      sync.offeneNotizen().then(z => { if (z) b.querySelector('span').innerHTML = `<b>${z} ${z === 1 ? 'Notiz ist' : 'Notizen sind'} noch nicht in OneDrive.</b> Die Anmeldung ist abgelaufen, gespeichert ist alles auf diesem Gerät.`; }).catch(() => {});
    }
  } else banner?.remove();
  const t = syncText();
  const z = document.getElementById('sync-zeile');
  if (z) { z.hidden = !t; z.textContent = t; z.classList.toggle('warnung', !!sync.status.fehler || !sync.status.angemeldet); }
  const e = document.getElementById('sync-status');
  if (e) e.textContent = t || 'Noch nicht eingerichtet.';
  zeigeHinweise();
}
// Hinweise oben in der Ordneransicht: Anmeldung läuft bald ab, Sicherung ist fällig. Nie beim Schreiben.
const VORLAUF = 3 * 3600000;
function zeigeHinweise() {
  const el = document.getElementById('hinweise');
  if (!el) return;
  const ende = sync.laeuftAb(), rest = ende - Date.now(), teile = [];
  if (ende && rest > 0 && rest < VORLAUF && navigator.onLine && Date.now() > (+localStorage.getItem('nb.ablaufSpaeter') || 0))
    teile.push(`<div class="einsortier-hinweis erinnerung"><span><b>OneDrive-Anmeldung läuft um ${new Date(ende).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr ab</b><br>Jetzt verlängern, dann gilt sie wieder 24 Stunden.</span><button class="knopf klein" data-a="ablauf-spaeter">Später</button><button class="knopf klein primaer" data-a="ablauf-verlaengern">Verlängern</button></div>`);
  const s = sicherung.faellig([...store.state.notes.values()]);
  if (s) teile.push(`<div class="einsortier-hinweis erinnerung"><span><b>${s.tage === null ? 'Noch keine Sicherung vermerkt' : `Letzte Sicherung vor ${s.tage} Tagen`}</b><br>${s.tage === null ? 'Die ZIP-Sicherung ist unabhängig von OneDrive.' : `Seitdem ${s.geaendert} ${s.geaendert === 1 ? 'Notiz' : 'Notizen'} geändert`}</span><button class="knopf klein" data-a="sicherung-spaeter">Morgen</button><button class="knopf klein primaer" data-a="sicherung">Jetzt sichern</button></div>`);
  const h = teile.join('');
  if (el.dataset.stand !== h) { el.innerHTML = h; el.dataset.stand = h; }
}
setInterval(() => { if (document.visibilityState === 'visible') zeigeHinweise(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') zeigeHinweise(); });
window.addEventListener('online', zeigeSync);
window.addEventListener('offline', zeigeSync);

rail.addEventListener('click', e => {
  const r = e.target.closest('[data-a]')?.dataset.a;
  if (r === 'ordner') return geh('#/ordner/' + (store.folder(aktuellerOrdner) ? aktuellerOrdner : store.folder(localStorage.getItem('nb.zuletzt')) ? localStorage.getItem('nb.zuletzt') : store.todoId()));
  if (r === 'suche') { const i = document.getElementById('suche'); i?.focus(); i?.select(); return; }
  if (r === 'papierkorb') return geh('#/papierkorb');
  if (r === 'einstellungen') return geh('#/einstellungen');
  if (r === 'aktualisieren') return aktualisieren();
});
side.addEventListener('click', async e => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'klapp') {
    const id = e.target.closest('[data-a]').dataset.id;
    offen.has(id) ? offen.delete(id) : offen.add(id);
    merkeOffen(); zeichneSeite(); return;
  }
  if (a === 'aktualisieren') return aktualisieren();
  if (a === 'einstellungen') { schliesseSeite(); return geh('#/einstellungen'); }
  if (a === 'papierkorb') { schliesseSeite(); return geh('#/papierkorb'); }
  if (a === 'neuer-ordner') return neuerOrdner(null);
  const z = e.target.closest('[data-ordner]');
  if (z) { schliesseSeite(); geh('#/ordner/' + z.dataset.ordner); }
});
side.addEventListener('input', e => {
  if (e.target.id !== 'suche') return;
  const q = e.target.value;
  const h = q.trim() ? '#/suche/' + encodeURIComponent(q) : '#/ordner/' + (aktuellerOrdner || store.todoId());
  history.replaceState(null, '', h);
  zeichneHaupt();
});
// ---------- Dateien hereinziehen (aus Mail, Outlook, Explorer, „Dateien“) ----------
function dateienEinrichten() {
  let ziel = null, tief = 0;
  const hatDateien = e => [...(e.dataTransfer?.types || [])].includes('Files');
  const zielBei = e => {
    if (editor) return null;
    const zeile = e.target.closest?.('#side [data-ordner]');
    if (zeile) return { el: zeile, id: zeile.dataset.ordner };
    const kachelEl = e.target.closest?.('#main .kachel[data-ordner]');
    if (kachelEl) return { el: kachelEl, id: kachelEl.dataset.ordner };
    if (e.target.closest?.('#main')) return { el: main, id: route().art === 'ordner' ? aktuellerOrdner : store.todoId() };
    return null;
  };
  const markiere = z => {
    if (ziel?.el === z?.el) return;
    ziel?.el.classList.remove('datei-ziel');
    ziel = z;
    if (z) { z.el.classList.add('datei-ziel'); main.dataset.zielname = store.folder(z.id)?.name || ''; }
  };
  document.addEventListener('dragenter', e => { if (hatDateien(e)) { tief++; } });
  document.addEventListener('dragover', e => {
    if (!hatDateien(e)) return;
    const z = zielBei(e);
    if (!z) { markiere(null); return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    markiere(z);
  });
  document.addEventListener('dragleave', e => { if (hatDateien(e) && --tief <= 0) { tief = 0; markiere(null); } });
  document.addEventListener('drop', e => {
    if (!hatDateien(e)) return;
    e.preventDefault();
    const z = ziel || zielBei(e);
    tief = 0; markiere(null);
    const dateien = [...e.dataTransfer.files].filter(d => /\.(pdf|jpe?g|png|heic|heif|webp)$/i.test(d.name) || /^(application\/pdf|image\/)/.test(d.type));
    if (!z) return;
    if (!dateien.length) return ui.meldung('Hier lassen sich PDFs und Fotos ablegen. Kommt aus Outlook nichts an, den Anhang erst speichern und dann hereinziehen.');
    uebernehme(dateien, z.id);
  });
  // Am PC: Rechtsklick auf eine PDF › Öffnen mit › Notizbuch (landet im To Do)
  if ('launchQueue' in window) {
    window.launchQueue.setConsumer(async p => {
      if (!p.files?.length) return;
      const dateien = await Promise.all(p.files.map(h => h.getFile()));
      uebernehme(dateien, store.todoId());
    });
  }
}

// ---------- Mehrere auswählen und verschieben ----------
let auswahl = null; // {ordner, set: Set('ordner:id' | 'notiz:id')}
function markiereAuswahl() {
  for (const el of main.querySelectorAll('[data-zieh]')) {
    el.classList.toggle('waehlbar', !!auswahl);
    el.classList.toggle('gewaehlt', !!auswahl?.set.has(el.dataset.zieh));
  }
  let leiste = document.querySelector('.auswahl-leiste');
  if (!auswahl) { leiste?.remove(); return; }
  if (!leiste) {
    leiste = document.createElement('div');
    leiste.className = 'auswahl-leiste';
    leiste.innerHTML = '<b></b><button data-x="alle">Alle</button><button class="primaer" data-x="move">Verschieben nach …</button><button data-x="fertig">Fertig</button>';
    leiste.addEventListener('click', async e => {
      const x = e.target.closest('[data-x]')?.dataset.x;
      if (x === 'fertig') return beendeAuswahl();
      if (x === 'alle') { for (const el of main.querySelectorAll('[data-zieh]')) auswahl.set.add(el.dataset.zieh); return markiereAuswahl(); }
      if (x === 'move') return verschiebeAuswahl();
    });
    document.body.append(leiste);
  }
  const n = auswahl.set.size;
  leiste.querySelector('b').textContent = n === 1 ? '1 ausgewählt' : `${n} ausgewählt`;
  leiste.querySelector('[data-x=move]').disabled = !n;
}
function beendeAuswahl() { auswahl = null; markiereAuswahl(); }

async function verschiebeAuswahl() {
  const teile = [...auswahl.set].map(k => k.split(':'));
  const ordner = teile.filter(([t]) => t === 'ordner').map(([, id]) => id);
  const notizen = teile.filter(([t]) => t === 'notiz').map(([, id]) => id);
  const ausschluss = ordner.flatMap(id => store.descendants(id));
  const ziel = await ui.waehleOrdner(`${auswahl.set.size} verschieben nach`, { ausschluss, oberste: !notizen.length });
  if (ziel === undefined) return;
  let ok = 0, nein = 0;
  for (const id of ordner) { try { await store.ordneOrdner(id, ziel); ok++; } catch { nein++; } }
  for (const id of notizen) { await store.moveNote(id, ziel || store.todoId()); ok++; }
  const name = ziel ? `„${store.folder(ziel).name}“` : 'die oberste Ebene';
  hinweis(`${ok} nach ${name} verschoben` + (nein ? `, ${nein} ging nicht` : ''));
  if (ziel) { offen.add(ziel); merkeOffen(); }
  beendeAuswahl();
  render();
}

// ---------- Updates ----------
// Neue Version liegt bereit, sobald der neue Service Worker übernimmt. Dann neu laden – aber nie mitten
// im Schreiben: im Editor wird gewartet, bis die Notiz verlassen wird.
let swReg = null, updateBereit = false;
async function updatesEinrichten() {
  const hatteSchon = !!navigator.serviceWorker.controller;
  try { swReg = await navigator.serviceWorker.register('./sw.js'); } catch (err) { console.warn('Service Worker:', err); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hatteSchon) return; // allererste Installation: nichts zu tun
    updateBereit = true;
    if (!editor) location.reload();
    else hinweis('Neue Version geladen – wird nach dem Schließen der Notiz aktiv');
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') swReg?.update().catch(() => {}); });
}
async function nachUpdateSuchen() {
  if (!swReg) return ui.meldung('Updates gibt es nur in der installierten App (über https).');
  hinweis('Suche nach Update …');
  try { await swReg.update(); } catch { return ui.meldung('Keine Verbindung. Bitte später nochmal versuchen.'); }
  setTimeout(() => { if (!updateBereit && !swReg.installing && !swReg.waiting) ui.meldung(`Du hast die neueste Version (${VERSION}).`); }, 2500);
}

// ---------- Papierkorb ----------
async function zeichnePapierkorb() {
  const liste = await store.papierkorb();
  const tage = e => Math.max(0, 30 - Math.floor((Date.now() - e.am) / 86400000));
  main.innerHTML = kopf('<span>Papierkorb</span>', liste.length ? '<button class="knopf klein" data-a="korb-leeren">Papierkorb leeren</button>' : '') +
    `<h1>${SVG.korb}<span>Papierkorb</span></h1>
    <p class="unterzeile">Gelöschte Ordner und Notizen bleiben 30 Tage hier, mit allen PDFs, Fotos und Handschrift.</p>
    ${liste.length ? `<section class="korb-liste">${liste.map(e => `<div class="korb-eintrag" data-korb="${e.id}">
      ${e.art === 'ordner' ? ordnerSymbol('#8a8687', 30) : '<span class="zieh-blatt"></span>'}
      <div class="korb-text"><b>${esc(e.name)}</b><span>${e.art === 'ordner' ? `Ordner · ${e.notizen} Notiz${e.notizen === 1 ? '' : 'en'}${e.ordner ? ` · ${e.ordner} Unterordner` : ''}` : 'Notiz'} · gelöscht am ${datum(e.am)} · noch ${tage(e)} Tage</span></div>
      <button class="knopf klein primaer" data-a="korb-zurueck">Wiederherstellen</button>
      <button class="rund klein" data-a="korb-weg" aria-label="Endgültig löschen" title="Endgültig löschen">${SVG.korb}</button>
    </div>`).join('')}</section>` : '<p class="leer">Der Papierkorb ist leer.</p>'}`;
}
async function ausPapierkorb(eintragId) {
  try {
    const r = await store.wiederherstellen(eintragId);
    hinweis(`„${r.name}“ ist wieder da`);
    if (r.art === 'ordner') { offen.add(store.folder(r.id).parentId); merkeOffen(); return geh('#/ordner/' + r.id); }
    return geh('#/ordner/' + r.ordnerId);
  } catch (err) { ui.meldung(err.message || String(err)); }
}
// Hinweis mit "Rückgängig" direkt nach dem Löschen
function angebotRueckgaengig(text, eintragId) {
  let t = document.getElementById('rueckgaengig');
  if (!t) {
    t = document.createElement('div'); t.id = 'rueckgaengig'; t.setAttribute('role', 'status');
    t.innerHTML = '<span></span><button>Rückgängig</button>';
    document.body.append(t);
  }
  t.querySelector('span').textContent = text;
  t.querySelector('button').onclick = () => { t.classList.remove('sichtbar'); ausPapierkorb(eintragId); };
  t.classList.add('sichtbar');
  clearTimeout(t.uhr);
  t.uhr = setTimeout(() => t.classList.remove('sichtbar'), 8000);
}

// Kurzer Hinweis unten in der Mitte
function hinweis(text) {
  let t = document.getElementById('hinweis');
  if (!t) { t = document.createElement('div'); t.id = 'hinweis'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = text;
  t.classList.add('sichtbar');
  clearTimeout(t.uhr);
  t.uhr = setTimeout(() => t.classList.remove('sichtbar'), 2500);
}

const schliesseSeite = () => document.body.classList.remove('side-offen');

// ---------- Hauptbereich ----------
const zaehler = id => {
  const n = store.notesIn(id).length, o = store.children(id).length;
  const t = n === 0 ? 'keine Notiz' : n === 1 ? 'eine Notiz' : `${n} Notizen`;
  return o ? `${t} · ${o} Ordner` : t;
};

// Beim Überfahren mit der Maus: Teilen (als PDF) und X (ohne Nachfrage in den Papierkorb)
const schnell = (art, name, loeschbar = true) => `<div class="schnell">
  ${art === 'ordner' ? `<button data-a="ordner-teams" title="An Teams senden (alle Notizen als PDFs)" aria-label="${esc(name)} an Teams senden">${SVG.senden}</button>` : ''}
  <button data-a="${art}-teilen" title="Als PDF teilen" aria-label="${esc(name)} als PDF teilen">${SVG.teilen}</button>
  ${loeschbar ? `<button data-a="${art}-x" class="x" title="Löschen (Papierkorb)" aria-label="${esc(name)} löschen">${SVG.x}</button>` : ''}
</div>`;

const kachel = f => `<div class="kachel" role="button" tabindex="0" data-ordner="${f.id}" data-zieh="ordner:${f.id}" style="--farbe:${store.farbe(f)}">${schnell('ordner', f.name, !f.system)}${ordnerSymbol(store.farbe(f), 34)}<b>${esc(f.name)}</b><span>${zaehler(f.id)}</span></div>`;

const karte = (n, unterzeile = datum(n.updatedAt)) => `<article class="karte" data-notiz="${n.id}" data-zieh="notiz:${n.id}">
  ${schnell('notiz', n.title)}
  <button class="karte-bild" data-a="oeffnen" aria-label="${esc(n.title)} öffnen"><img alt="" data-thumb="${n.id}" hidden></button>
  <div class="karte-fuss">
    <div class="karte-text"><b>${esc(n.title)}</b><span><i style="background:${store.farbe(store.folder(n.folderId))}"></i>${esc(unterzeile)}</span></div>
    <button class="rund klein" data-a="notiz-menue" aria-label="Aktionen für ${esc(n.title)}">${SVG.mehr}</button>
  </div>
</article>`;

const kopf = (crumbs, knoepfe) => `<header class="kopf">
  <button class="rund nur-schmal" data-a="seite" aria-label="Ordner anzeigen">${SVG.menu}</button>
  <nav class="krumen" aria-label="Pfad">${crumbs}</nav>
  <div class="kopf-knoepfe">${knoepfe}</div>
</header>`;

const neuKnopf = '<button class="neu" data-a="neu">' + SVG.plus + '<span>Neu</span></button>';
const importKnopf = '<button class="knopf klein" data-a="importieren" title="PDFs oder Fotos importieren">' + SVG.import + '<span>Importieren</span></button>';

function zeichneOrdner(id) {
  if (auswahl && auswahl.ordner !== id) beendeAuswahl();
  const f = store.folder(id);
  if (!f) return geh('#/ordner/' + store.todoId(), true);
  aktuellerOrdner = id;
  localStorage.setItem('nb.zuletzt', id);
  const pfad = store.path(id).slice(0, -1);
  const unter = store.children(id), notizen = store.notesIn(id);
  main.innerHTML = kopf(
    pfad.map(p => `<a href="#/ordner/${p.id}">${esc(p.name)}</a>`).join('<span>›</span>'),
    `${unter.length || notizen.length ? '<button class="knopf klein" data-a="auswahl-an">Auswählen</button>' : ''}${importKnopf}<button class="rund" data-a="ordner-menue" aria-label="Ordner-Aktionen" title="Ordner-Aktionen">${SVG.mehr}</button>${neuKnopf}`) +
    `<div id="hinweise"></div><h1>${ordnerSymbol(store.farbe(f), 44)}<span>${esc(f.name)}</span></h1>
    ${f.system === 'todo' && einsortierbar().length ? `<div class="einsortier-hinweis"><span><b>${einsortierbar().length} Notizen aus Notability</b> liegen hier im To Do. Die App kann sie an ihren Platz zurücklegen.</span><button class="knopf klein primaer" data-a="todo-einsortieren">Automatisch einsortieren</button></div>` : ''}
    <p class="unterzeile">${[unter.length ? `${unter.length} Ordner` : '', notizen.length ? `${notizen.length} ${notizen.length === 1 ? 'Notiz' : 'Notizen'}` : ''].filter(Boolean).join(' · ') || 'leer'}</p>
    ${unter.length ? `<h2 class="abschnitt">Ordner</h2><section class="kacheln" aria-label="Unterordner">${unter.map(kachel).join('')}</section>` : ''}
    ${notizen.length ? `<h2 class="abschnitt">Notizen</h2><section class="karten" aria-label="Notizen">${notizen.map(n => karte(n)).join('')}</section>`
      : `<p class="leer">${f.system === 'todo' ? 'Hier landen neue Notizen, bis du sie einsortierst.' : 'Noch keine Notizen in diesem Ordner.'}<br>Tippe auf „Neu“ oder „Importieren“ – oder zieh PDFs einfach hier herein.</p>`}`;
  ladeVorschauen();
  markiereAuswahl();
  zeigeHinweise();
}

let suchLauf = 0; // jede neue Suche beendet die vorige
let sprung = null; // Treffer in einer Notiz: { id, s: Seite | r: Raum }
function zeichneSuche(q) {
  const s = q.trim().toLocaleLowerCase('de');
  const ordner = [...store.state.folders.values()].filter(f => f.name.toLocaleLowerCase('de').includes(s));
  const notizen = [...store.state.notes.values()].filter(n =>
    n.title.toLocaleLowerCase('de').includes(s) || store.path(n.folderId).some(f => f.name.toLocaleLowerCase('de').includes(s)))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  main.innerHTML = kopf('<span>Suche</span>', neuKnopf) + `<h1>„${esc(q.trim())}“</h1>
    ${ordner.length ? `<section class="kacheln">${ordner.map(kachel).join('')}</section>` : ''}
    ${notizen.length ? `<section class="karten">${notizen.map(n => karte(n, store.path(n.folderId).map(f => f.name).join(' › ') + ' · ' + datum(n.updatedAt))).join('')}</section>` : ''}
    <section id="treffer" aria-live="polite"></section>`;
  ladeVorschauen();

  // Inhalt: sofort mit dem, was schon gelesen ist, dann fehlende Notizen nachlesen
  const lauf = ++suchLauf, imTitel = new Set(notizen.map(n => n.id)), hier = () => lauf === suchLauf && route().art === 'suche';
  let zuletzt = 0;
  const zeige = (fertig, alle, ende) => {
    const el = document.getElementById('treffer');
    if (!el || !hier() || (!ende && Date.now() - zuletzt < 300)) return;
    zuletzt = Date.now();
    const t = inhalt.treffer(q).filter(x => !imTitel.has(x.note.id));
    el.innerHTML = (t.length ? `<h2 class="abschnitt">Im Inhalt gefunden</h2><div class="treffer-liste">${t.slice(0, 100).map(x => `<button data-a="treffer" data-id="${x.note.id}" ${x.s ? `data-s="${x.s}"` : ''} ${x.r ? `data-r="${x.r}"` : ''}>
        <b>${esc(x.note.title)}</b><small>${esc(ortVon(x.note))}${x.s > 1 ? ' · Seite ' + x.s : ''} · ${datum(x.note.updatedAt)}</small><span>${inhalt.ausschnitt(x.t, q)}</span></button>`).join('')}</div>${t.length > 100 ? `<p class="leer">Weitere ${t.length - 100} Treffer. Bitte genauer suchen.</p>` : ''}` : '')
      + (!ende ? `<p class="such-stand">Inhalt wird gelesen … ${alle ? `${fertig} von ${alle} Notizen` : ''}</p>`
        : !t.length && !ordner.length && !notizen.length ? '<p class="leer">Nichts gefunden. Gesucht wird in Titeln, Ordnern, Textfeldern, Aufmaßen und PDFs, nicht in Handschrift oder eingescannten PDFs.</p>' : '');
  };
  zeige(0, 0, false);
  setTimeout(() => { if (hier()) inhalt.aktualisiere(hier, (f, a) => zeige(f, a, false)).then(ok => { if (ok) zeige(0, 0, true); }).catch(err => { console.warn(err); zeige(0, 0, true); }); }, 200);
}

async function zeichneEinstellungen() {
  main.innerHTML = kopf('<span>Einstellungen</span>', '') + `<h1>Einstellungen</h1>
  <section class="einst">
    <h2>Darstellung</h2>
    <p>Hell oder dunkel – oder automatisch wie am Gerät eingestellt.</p>
    <div class="wahl" role="radiogroup" aria-label="Darstellung">${[['', 'Automatisch'], ['hell', 'Hell'], ['dunkel', 'Dunkel']].map(([v, t]) => `<button class="wahl-p${darstellung() === v ? ' an' : ''}" role="radio" aria-checked="${darstellung() === v}" data-a="darstellung" data-v="${v}">${t}</button>`).join('')}</div>
    <h2>Animation</h2>
    <p>Läuft alle paar Minuten unten durch die Übersicht, nie beim Schreiben. Gilt nur für dieses Gerät.</p>
    <div class="wahl" role="radiogroup" aria-label="Animation">${[...Object.entries(laeufer.FIGUREN).map(([v, f]) => [v, f[0]]), ['wechsel', 'Abwechselnd'], ['aus', 'Aus']].map(([v, t]) => `<button class="wahl-p${laeufer.auswahl() === v ? ' an' : ''}" role="radio" aria-checked="${laeufer.auswahl() === v}" data-a="animation" data-v="${v}">${t}</button>`).join('')}</div>
    <h2>OneDrive-Abgleich</h2>
    ${sync.eingerichtet() ? `
      <p id="sync-status"></p>
      <p>${sync.status.angemeldet ? `Angemeldet${sync.status.konto ? ' als ' + esc(sync.status.konto) : ''}. Alles wird im OneDrive-Ordner „Notizbuch“ gespeichert und mit deinen anderen Geräten abgeglichen. PDFs und Fotos, die du in OneDrive unter „Notizbuch-Eingang/Ordnername/“ ablegst, holt die App automatisch in diesen Ordner.` : 'Mit dem Firmenkonto anmelden, dann werden alle Notizen automatisch im OneDrive-Ordner „Notizbuch“ gespeichert.'}</p>
      <div class="reihe">${sync.status.angemeldet
        ? '<button class="knopf primaer" data-a="sync-jetzt">Jetzt abgleichen</button><button class="knopf" data-a="sync-ab">Abmelden</button>'
        : '<button class="knopf primaer" data-a="sync-an">Bei OneDrive anmelden</button>'}</div>`
    : `<p>Noch nicht eingerichtet. Dafür muss die App einmal im Microsoft-Konto der Firma registriert werden (Anleitung in der README auf GitHub). Danach hier die Anwendungs-ID (Client-ID) eintragen.</p>`}
    <details class="erweitert"${sync.eingerichtet() ? '' : ' open'}><summary>Einrichtung (Client-ID)</summary>
      <label>Anwendungs-ID (Client)<input id="sync-client" value="${esc(sync.konfig().clientId)}" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autocomplete="off"></label>
      <label>Verzeichnis (Mandant)<input id="sync-mandant" value="${esc(sync.konfig().mandant)}" autocomplete="off"></label>
      <p class="klein">Umleitungs-URI für die Registrierung: <code>${esc(sync.rueckAdresse())}</code></p>
      <button class="knopf" data-a="sync-konfig">Speichern</button>
    </details>
    ${(() => { const d = zaehleDoppelte(); return d.ordner || d.notizen ? `<h2>Doppelte aufräumen</h2>
    <p>Es gibt <b>${d.ordner} doppelte Ordner</b>${d.notizen ? ` und <b>${d.notizen} doppelte Notizen</b>` : ''} (gleicher Name an gleicher Stelle). Zusammenführen legt sie zu einem Ordner zusammen. Notizen mit Handschrift bleiben alle erhalten, reine Doppel kommen in den Papierkorb.</p>
    <div class="reihe"><button class="knopf primaer" data-a="doppelte">Doppelte zusammenführen</button></div>` : ''; })()}
    <h2>Aus Notability übernehmen</h2>
    <p>In OneDrive den Ordner „Notability“ herunterladen (ergibt eine ZIP-Datei) und hier auswählen. Die Ordner werden übernommen, jede PDF wird eine Notiz, auf der du weiterschreiben kannst. Schon übernommene Notizen werden übersprungen, du kannst also jederzeit nachholen. Deine eigene Sortierung bleibt erhalten: Neue Notizen kommen dorthin, wo die übrigen Notizen aus demselben Notability-Ordner bei dir jetzt liegen.</p>
    <div class="reihe">${sync.eingerichtet() && sync.status.angemeldet ? '<button class="knopf primaer" data-a="notability-od">Aus OneDrive übernehmen</button>' : ''}
    <button class="knopf${sync.status.angemeldet ? '' : ' primaer'}" data-a="notability">ZIP oder PDFs auswählen …</button>
    <button class="knopf" data-a="ordnung">Notfall: alles zurück wie in Notability</button></div>
    <h2>Sicherung</h2>
    <p>Alle Ordner, Notizen und PDFs in eine ZIP-Datei sichern, z. B. in „Dateien“ auf dem iPad oder auf dem Mac. Mit „Sicherung laden“ lässt sie sich auf jedem Gerät wieder einspielen.</p>
    <div class="reihe"><button class="knopf primaer" data-a="sicherung">Sicherung exportieren</button>
    <button class="knopf" data-a="import">Sicherung laden …</button>
    <p class="klein">Erinnern, wenn seitdem etwas geändert wurde (nur dieses Gerät):</p>
    <div class="wahl" role="radiogroup" aria-label="An die Sicherung erinnern">${sicherung.ABSTAENDE.map(([v, t]) => `<button class="wahl-p${sicherung.abstand() === v ? ' an' : ''}" role="radio" aria-checked="${sicherung.abstand() === v}" data-a="sicherung-abstand" data-v="${v}">${t}</button>`).join('')}</div>
    <p id="sicherung-stand">${esc(sicherung.standText())}</p>
    <input type="file" id="import-datei" accept=".zip,.json,application/zip,application/json" hidden></div>
    <h2>Speicher</h2>
    <p id="speicher">Wird geprüft …</p>
    <h2>App</h2>
    <p>Version ${VERSION} · läuft komplett offline, alle Daten bleiben auf diesem Gerät.
    <button class="knopf" data-a="update" style="margin-left:8px">Nach Update suchen</button><br>
    ${store.state.folders.size} Ordner · ${store.state.notes.size} Notizen</p>
  </section>`;
  const p = document.getElementById('speicher');
  const sm = navigator.storage;
  const dauer = sm?.persisted ? await sm.persisted() : false;
  const est = sm?.estimate ? await sm.estimate() : null;
  const mb = b => (b / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
  zeigeSync();
  p.innerHTML = (dauer ? '✅ Dauerhafter Speicher ist aktiv: das System löscht die Daten nicht von selbst.'
    : '⚠️ Dauerhafter Speicher ist (noch) nicht bestätigt. Auf dem iPad die App über „Zum Home-Bildschirm“ installieren und von dort öffnen; trotzdem regelmäßig sichern.')
    + (est ? `<br>Belegt: ${mb(est.usage || 0)}${est.quota ? ' von ca. ' + mb(est.quota) : ''}` : '');
}

// Ordnerpfad als Text ("Auftrag › BV Hochfelde")
const ortVon = n => store.path(n.folderId).map(f => f.name).join(' › ');

// Dokumente mit eigenem Formular statt Schreibfläche: Daten in n[art], Seiten für PDF und Vorschaubild
const FORMULARE = {
  aufmass: { name: 'Aufmaß Fliesen', titel: 'Aufmaß Fliesen', oeffne: oeffneAufmass, neu: neuesAufmass, seiten: aufmassSeiten },
  fensterbank: { name: 'Fensterbänke aufmessen', titel: 'Fensterbänke', oeffne: oeffneFensterbank, neu: neueFensterbaenke, seiten: fensterbankSeiten, pdfTitel: fensterbankTitel },
};
const formularSeiten = (n, opt) => FORMULARE[n.art].seiten(n.title, ortVon(n), n[n.art] || FORMULARE[n.art].neu(), opt);

// Vorschaubild einer Notiz (Aufmaß: erste PDF-Seite, sonst erste Seite)
async function vorschauFuer(n) {
  if (FORMULARE[n.art]) {
    const [c] = await formularSeiten(n, { breite: 420, nurErste: true });
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
  }
  const [p] = await store.loadPages(n);
  return makeThumb(p);
}
// Seiten einer Notiz für das PDF
// art: Dokumentart eines Formulars (z. B. 'bestellung'), leer = allgemeine Fassung
async function pdfQuellen(n, art) {
  if (FORMULARE[n.art]) return (await formularSeiten(n, { art })).map(c => () => c);
  return (await store.loadPages(n)).map(p => () => seitenCanvas(p, 1654));
}

async function oeffneFormular(n, startRaum) {
  const id = n.id;
  document.body.classList.add('schreiben');
  offeneNotiz = id;
  main.innerHTML = '';
  const v = versionen.sitzung(id);
  editor = FORMULARE[n.art].oeffne(main, {
    note: n, ort: ortVon(n), startRaum,
    ordnerName: store.folder(n.folderId)?.name || 'Zurück',
    onBack: () => geh('#/ordner/' + (store.note(id)?.folderId || store.todoId())),
    onTitle: t => store.updateNote(id, { title: t }),
    onChange: async a => { if (!store.note(id)) return; v.vorher(); await store.updateNote(id, { [n.art]: a }); vorschauNeu(id); },
    onExport: art => alsPdf(id, art),
    onDelete: () => loescheOffeneNotiz(id),
  });
}
const vorschauNeu = (() => { const uhren = new Map(); return id => { clearTimeout(uhren.get(id)); uhren.set(id, setTimeout(async () => { const n = store.note(id); if (n) await store.saveThumb(id, await vorschauFuer(n)).catch(() => {}); }, 1500)); }; })();

async function oeffneNotiz(id) {
  const n = store.note(id);
  const ziel = sprung?.id === id ? sprung : null; sprung = null;
  if (!n) return geh('#/ordner/' + store.todoId(), true);
  if (FORMULARE[n.art]) return oeffneFormular(n, ziel?.r);
  const pages = await store.loadPages(n);
  if (route().art !== 'notiz' || route().wert !== id) return; // inzwischen weg-navigiert
  document.body.classList.add('schreiben');
  offeneNotiz = id;
  main.innerHTML = '';
  const v = versionen.sitzung(id);
  editor = openEditor(main, {
    note: n, pages,
    ordnerName: store.folder(n.folderId)?.name || 'Zurück',
    onBack: () => geh('#/ordner/' + (store.note(id)?.folderId || store.todoId())),
    onTitle: t => store.updateNote(id, { title: t }),
    onSavePage: p => { v.vorher(); return store.savePage(p); },
    onSeiten: l => { v.vorher(); return store.setzeSeiten(id, l); },
    startSeite: ziel?.s ? +ziel.s : 0,
    onAddFile: (blob, typ) => store.addFile(id, blob, typ),
    onExport: () => alsPdf(id),
    onDelete: () => loescheOffeneNotiz(id),
    nachbarn: { zurueck: nachbar(n, -1)?.title, weiter: nachbar(n, 1)?.title },
    onBlaettern: r => { const z = nachbar(store.note(id) || n, r); if (z) geh('#/notiz/' + z.id, true); },
    neueSeite: paper => store.newPage(id, paper),
    onSaveThumb: b => store.saveThumb(id, b),
  });
}

// Nächste/vorherige Notiz im selben Ordner (Reihenfolge wie in der Ordneransicht)
function nachbar(n, r) {
  const liste = store.notesIn(n.folderId), i = liste.findIndex(x => x.id === n.id);
  return i < 0 ? null : liste[i + r] || null;
}

// Löschen-Knopf im Editor: ohne Nachfrage in den Papierkorb, zurück zum Ordner, mit "Rückgängig"
async function loescheOffeneNotiz(id) {
  const n = store.note(id);
  if (!n || editor === null) return;
  const e = editor; editor = null;
  await e.close();
  offeneNotiz = null;
  const eintrag = await store.notizInPapierkorb(id);
  sync.geaendert();
  geh('#/ordner/' + (store.folder(n.folderId) ? n.folderId : store.todoId()));
  angebotRueckgaengig(`„${n.title}“ gelöscht`, eintrag);
}

// Vorschaubilder nachladen (Blob aus IndexedDB, als Objekt-URL zwischengespeichert)
const vorschauCache = new Map();
// Fehlende Vorschaubilder nach und nach im Hintergrund erzeugen
const vorschauWarteschlange = [];
let vorschauLaeuft = false;
async function erzeugeFehlende() {
  if (vorschauLaeuft) return;
  vorschauLaeuft = true;
  try {
    while (vorschauWarteschlange.length) {
      const id = vorschauWarteschlange.shift(), n = store.note(id);
      if (!n || n.thumbAt) continue;
      try { await store.saveThumb(id, await vorschauFuer(n)); } catch { store.state.notes.set(id, { ...store.note(id), thumbAt: -1 }); continue; }
      const img = main.querySelector(`img[data-thumb="${id}"]`);
      if (img) await ladeVorschauen(img);
    }
  } finally { vorschauLaeuft = false; }
}
async function ladeVorschauen(nur = null) {
  for (const img of nur ? [nur] : main.querySelectorAll('img[data-thumb]')) {
    const n = store.note(img.dataset.thumb);
    if (!n) continue;
    if (!n.thumbAt) { if (!vorschauWarteschlange.includes(n.id)) vorschauWarteschlange.push(n.id); continue; }
    if (n.thumbAt < 0) continue;
    let c = vorschauCache.get(n.id);
    if (!c || c.at !== n.thumbAt) {
      const t = await store.getThumb(n.id);
      if (!t) continue;
      if (c) URL.revokeObjectURL(c.url);
      c = { at: n.thumbAt, url: URL.createObjectURL(t.blob) };
      vorschauCache.set(n.id, c);
    }
    img.src = c.url; img.hidden = false;
  }
  if (!nur) erzeugeFehlende();
}

// ---------- Aktionen im Hauptbereich ----------
main.addEventListener('keydown', e => { // Ordner-Kachel ist ein div: mit Enter/Leertaste öffnen
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.kachel[data-ordner]')) { e.preventDefault(); e.target.click(); }
});
main.addEventListener('click', async e => {
  if (e.target.closest('.ed')) return; // Klicks im Editor behandelt der Editor selbst
  if (auswahl) {
    const z = e.target.closest('[data-zieh]');
    if (z && !e.target.closest('[data-a=notiz-menue], .schnell')) {
      e.preventDefault();
      auswahl.set.has(z.dataset.zieh) ? auswahl.set.delete(z.dataset.zieh) : auswahl.set.add(z.dataset.zieh);
      markiereAuswahl();
      return;
    }
  }
  const el = e.target.closest('[data-a],[data-ordner]');
  if (!el) return;
  const a = el.dataset.a;
  if (a === 'treffer') { sprung = { ...el.dataset }; return geh('#/notiz/' + el.dataset.id); }
  if (!a && el.dataset.ordner) return geh('#/ordner/' + el.dataset.ordner);
  const nid = el.closest('[data-notiz]')?.dataset.notiz;
  if (a === 'seite') return document.body.classList.toggle('side-offen');
  if (a === 'todo-einsortieren') {
    const f = ui.fortschritt('Wird einsortiert');
    let r;
    try { r = await todoEinsortieren((t, x, k) => f.setze(t, x, k)); } catch (err) { f.zu(); return ui.meldung('Fehler: ' + (err.message || err)); }
    f.zu();
    await ui.meldung(`${r.ok} Notizen einsortiert.` + (r.rest ? ` ${r.rest} bleiben im To Do (eigene Notizen oder ohne passenden Ordner).` : ''));
    return render();
  }
  if (a === 'auswahl-an') { auswahl = { ordner: aktuellerOrdner, set: new Set() }; return markiereAuswahl(); }
  if (a === 'oeffnen') return geh('#/notiz/' + nid);
  if (a === 'neu') return neuMenue(el);
  if (a === 'importieren') { const ziel = zielOrdner(); return waehleDateien('.pdf,application/pdf,image/*', d => uebernehme(d, ziel)); }
  if (a === 'ordner-menue') return ordnerMenue(el, aktuellerOrdner);
  if (a === 'notiz-menue') return notizMenue(el, nid);
  if (a === 'notiz-teilen') return alsPdf(nid);
  if (a === 'notiz-x') return notizWeg(nid);
  if (a === 'ordner-teilen') return ordnerAlsPdf(el.closest('[data-ordner]').dataset.ordner);
  if (a === 'ordner-teams') return ordnerAnTeams(el.closest('[data-ordner]').dataset.ordner);
  if (a === 'ordner-x') return ordnerWeg(el.closest('[data-ordner]').dataset.ordner);
  if (a === 'animation') { laeufer.setzeAuswahl(el.dataset.v); return zeichneEinstellungen(); }
  if (a === 'darstellung') { setzeDarstellung(el.dataset.v); return zeichneEinstellungen(); }
  if (a === 'sicherung') return exportieren(el);
  if (a === 'sicherung-spaeter') { sicherung.morgen(); return zeigeHinweise(); }
  if (a === 'sicherung-abstand') { sicherung.setzeAbstand(+el.dataset.v); return zeichneEinstellungen(); }
  if (a === 'ablauf-spaeter') { localStorage.setItem('nb.ablaufSpaeter', String(Date.now() + 3600000)); return zeigeHinweise(); }
  if (a === 'ablauf-verlaengern') return sync.anmelden(false, true);
  if (a === 'ordnung') {
    if (!await ui.bestaetige('ACHTUNG: Das macht dein eigenes Einsortieren rückgängig! Alle aus Notability übernommenen Notizen wandern zurück in ihre ursprünglichen Notability-Ordner, auch die, die du selbst verschoben hast. Doppelte ohne eigene Handschrift werden entfernt, leere Ordner aufgeräumt. Nur benutzen, wenn alles durcheinander ist.', 'Trotzdem zurücksetzen', true)) return;
    const f = ui.fortschritt('Ordnung wird wiederhergestellt');
    let r;
    try { r = await ordnungWiederherstellen((t, x) => f.setze(t, x)); }
    catch (err) { f.zu(); return ui.meldung('Fehler: ' + (err.message || err)); }
    f.zu();
    await ui.meldung(`Fertig: ${r.notizen} Notizen geprüft, ${r.verschoben} zurückgelegt${r.doppelt ? `, ${r.doppelt} doppelte entfernt` : ''}${r.weg ? `, ${r.weg} leere Ordner aufgeräumt` : ''}.`);
    return geh('#/ordner/' + store.todoId());
  }
  if (a === 'update') return nachUpdateSuchen();
  if (a === 'doppelte') {
    if (!await ui.bestaetige('Gleichnamige Ordner an gleicher Stelle zusammenlegen und doppelte Notizen ohne Handschrift in den Papierkorb legen?', 'Zusammenführen')) return;
    const f = ui.fortschritt('Doppelte zusammenführen');
    let r;
    try { r = await doppelteZusammenfuehren((t, x, k) => f.setze(t, x, k)); } catch (err) { f.zu(); return ui.meldung('Fehler: ' + (err.message || err)); }
    f.zu();
    await ui.meldung(`Fertig: ${r.ordner} Ordner zusammengelegt, ${r.notizen} doppelte Notizen in den Papierkorb.`);
    return render();
  }
  if (a === 'korb-zurueck') return ausPapierkorb(el.closest('[data-korb]').dataset.korb);
  if (a === 'korb-weg') {
    if (!await ui.bestaetige('Endgültig löschen? Das lässt sich nicht mehr rückgängig machen.', 'Endgültig löschen', true)) return;
    await store.endgueltigLoeschen(el.closest('[data-korb]').dataset.korb); return render();
  }
  if (a === 'korb-leeren') {
    if (!await ui.bestaetige('Papierkorb leeren? Alles darin wird endgültig gelöscht.', 'Leeren', true)) return;
    for (const e of await store.papierkorb()) await store.endgueltigLoeschen(e.id);
    return render();
  }
  if (a === 'sync-an') return sync.anmelden();
  if (a === 'sync-ab') { if (await ui.bestaetige('Von OneDrive abmelden? Die Daten auf diesem Gerät bleiben erhalten, werden aber nicht mehr abgeglichen.', 'Abmelden')) { await sync.abmelden(); render(); } return; }
  if (a === 'sync-jetzt') { await sync.abgleichen(); return render(); }
  if (a === 'sync-konfig') {
    const id = document.getElementById('sync-client').value.trim(), m = document.getElementById('sync-mandant').value.trim();
    if (id && !/^[0-9a-f-]{36}$/i.test(id)) return ui.meldung('Die Anwendungs-ID sieht nicht richtig aus (Format xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).');
    sync.setzeKonfig(id, m);
    await ui.meldung(id ? 'Gespeichert. Jetzt „Bei OneDrive anmelden“ tippen.' : 'Gespeichert.');
    return render();
  }
  if (a === 'import') return document.getElementById('import-datei').click();
  if (a === 'notability-od') return uebernehmeAusOneDrive();
  if (a === 'notability') return waehleDateien('.zip,.pdf,application/zip,application/pdf', d => uebernehme(d, store.todoId()));
});
main.addEventListener('change', async e => {
  if (e.target.id !== 'import-datei' || !e.target.files[0]) return;
  try {
    const d = await lies(e.target.files[0]);
    const ok = await ui.bestaetige(`Sicherung vom ${datum(d.exportiertAm)} mit ${d.folders.length} Ordnern und ${d.notes.length} Notizen laden? Alle Daten auf diesem Gerät werden dadurch ERSETZT.`, 'Ersetzen und laden', true);
    if (!ok) return;
    const f = ui.fortschritt('Sicherung wird geladen');
    try { await stelleWiederHer(d, (t, x) => f.setze(t, x)); } finally { f.zu(); }
    await store.init();
    await ui.meldung('Sicherung geladen.');
    geh('#/ordner/' + store.todoId());
  } catch (err) { ui.meldung(err.message || String(err)); }
  finally { e.target.value = ''; }
});

// Datei-Auswahl öffnen (mehrere Dateien möglich).
function waehleDateien(accept, fertig) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = accept; i.multiple = true; i.hidden = true;
  i.addEventListener('change', () => { const d = [...i.files]; i.remove(); if (d.length) fertig(d); });
  document.body.append(i);
  i.click();
}

// PDFs oder Notability-ZIP übernehmen.
async function uebernehme(dateien, zielOrdner, oeffnen = false) {
  navigator.storage?.persist?.().catch(() => {});
  const f = ui.fortschritt('Wird übernommen');
  let erg;
  if (sync.eingerichtet() && sync.status.angemeldet && navigator.onLine) { f.setze('Abgleich mit OneDrive …', null); await sync.abgleichen().catch(() => {}); }
  try { erg = await importiere(dateien, zielOrdner, (t, x, k) => f.setze(t, x, k)); }
  catch (err) { f.zu(); return ui.meldung(err.message || String(err)); }
  f.zu();
  await zeigeImportBericht(erg);
  if (oeffnen && dateien.length === 1 && erg.notizen === 1 && erg.letzte && !erg.fehler.length && zielOrdner === aktuellerOrdner) return geh('#/notiz/' + erg.letzte);
  render();
}

// Datei weitergeben: am iPad über "Teilen" (In Dateien sichern, AirDrop, Mail …), sonst herunterladen.
let gibtGerade = false; // nie zwei Teilen-Fenster übereinander (z. B. nach doppeltem Tippen)
async function gibDatei(datei, text) {
  if (gibtGerade) return;
  gibtGerade = true;
  try { return await gibDateiAus(datei, text); } finally { gibtGerade = false; }
}
async function gibDateiAus(datei, text) {
  const tablet = matchMedia('(pointer: coarse)').matches;
  if (tablet && navigator.canShare?.({ files: [datei] })) {
    // Teilen braucht ein frisches Antippen, deshalb erst bestätigen lassen.
    const mb = (datei.size / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 });
    if (!await ui.bestaetige(`${text} (${mb} MB).`, 'Teilen …')) return;
    const start = Date.now();
    try { await navigator.share({ files: [datei], title: datei.name }); hinweis('Geteilt'); return true; }
    // Herunterladen nur, wenn das Teilen gar nicht erst aufging. Manche Apps melden nach dem Versenden einen Fehler.
    catch (err) { if (err.name === 'AbortError' || Date.now() - start > 1000) return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(datei); a.download = datei.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

async function alsPdf(id, art = '') {
  const n = store.note(id);
  if (!n) return;
  const titel = (art && FORMULARE[n.art]?.pdfTitel?.(n, art)) || n.title;
  const f = ui.fortschritt('PDF wird erstellt');
  let datei;
  try { datei = await pdfAusSeiten(titel, await pdfQuellen(n, art), (t, x) => f.setze(t, x)); }
  catch (err) { f.zu(); return ui.meldung('PDF-Export fehlgeschlagen: ' + (err.message || err)); }
  f.zu();
  await gibDatei(datei, `PDF „${titel}“ ist fertig`);
}

// Ganzer Ordner (mit Unterordnern) als ein PDF
async function ordnerAlsPdf(id) {
  const f = store.folder(id);
  if (!f) return;
  const notizen = [];
  const sammle = fid => { notizen.push(...store.notesIn(fid)); for (const u of store.children(fid)) sammle(u.id); };
  sammle(id);
  if (!notizen.length) return ui.meldung(`Im Ordner „${f.name}“ sind keine Notizen.`);
  const fo = ui.fortschritt('PDF wird erstellt');
  let datei;
  try {
    const pages = [];
    for (const n of notizen) pages.push(...await pdfQuellen(n));
    datei = await pdfAusSeiten(f.name, pages, (t, x) => fo.setze(t, x));
  } catch (err) { fo.zu(); return ui.meldung('PDF-Export fehlgeschlagen: ' + (err.message || err)); }
  fo.zu();
  await gibDatei(datei, `PDF „${f.name}“ (${notizen.length} Notiz${notizen.length === 1 ? '' : 'en'}) ist fertig`);
}

// Ganzer Ordner an Teams: jede Notiz als eigenes PDF nach OneDrive „Notizbuch-Versand“, Unterordner bleiben,
// dann Firmen-Link erzeugen und „In Teams teilen“ öffnen (dort Person/Chat wählen).
async function ordnerAnTeams(id) {
  const f = store.folder(id);
  if (!f) return;
  try { sync.versandBereit(); } catch (err) { return ui.meldung(err.message); }
  const liste = [];
  const sammle = (fid, teile) => {
    const namen = new Map();
    for (const n of store.notesIn(fid)) {
      let name = sync.dateiName(n.title);
      const k = name.toLocaleLowerCase('de'), z = (namen.get(k) || 0) + 1; namen.set(k, z);
      if (z > 1) name += ` (${z})`;
      liste.push({ n, teile: [...teile, name + '.pdf'] });
    }
    for (const u of store.children(fid)) sammle(u.id, [...teile, sync.dateiName(u.name)]);
  };
  const jetzt = new Date(), zwei = x => String(x).padStart(2, '0');
  const wurzel = `${sync.dateiName(f.name)} ${jetzt.getFullYear()}-${zwei(jetzt.getMonth() + 1)}-${zwei(jetzt.getDate())} ${zwei(jetzt.getHours())}.${zwei(jetzt.getMinutes())}`;
  sammle(id, [wurzel]);
  if (!liste.length) return ui.meldung(`Im Ordner „${f.name}“ sind keine Notizen.`);
  if (!await ui.bestaetige(`Ordner „${f.name}“ an Teams senden? ${liste.length} Notiz${liste.length === 1 ? ' wird' : 'en werden'} als PDF in dein OneDrive (Ordner „Notizbuch-Versand“) gelegt. Danach wählst du in Teams, an wen.`, 'Weiter')) return;
  const fo = ui.fortschritt('Wird für Teams vorbereitet');
  let link;
  try {
    for (let i = 0; i < liste.length; i++) {
      const { n, teile } = liste[i];
      fo.setze(`PDF ${i + 1} von ${liste.length}`, i / liste.length, teile.slice(1).join(' › '));
      const datei = await pdfAusSeiten(n.title, await pdfQuellen(n));
      await sync.versandDatei(teile, datei);
    }
    fo.setze('Link wird erstellt', 1);
    link = await sync.versandLink(wurzel);
  } catch (err) { fo.zu(); return ui.meldung('Senden fehlgeschlagen: ' + (err.message || err)); }
  fo.zu();
  try { await navigator.clipboard?.writeText(link); } catch { /* nicht schlimm */ }
  if (!await ui.bestaetige(`Fertig: ${liste.length} PDF${liste.length === 1 ? '' : 's'} liegen bereit. Jetzt in Teams auswählen, an wen der Ordner geht. (Der Link ist auch kopiert und funktioniert nur für Leute aus der Firma.)`, 'In Teams teilen')) return;
  const url = 'https://teams.microsoft.com/share?href=' + encodeURIComponent(link) + '&msgText=' + encodeURIComponent(`Ordner „${f.name}“`);
  const w = window.open(url, '_blank');
  if (w) w.opener = null; else location.href = url;
}

// X auf Karte/Kachel: ohne Nachfrage in den Papierkorb, mit "Rückgängig"
async function notizWeg(id) {
  const n = store.note(id);
  if (!n) return;
  const eintrag = await store.notizInPapierkorb(id);
  angebotRueckgaengig(`„${n.title}“ gelöscht`, eintrag);
  render();
}
async function ordnerWeg(id) {
  const f = store.folder(id);
  if (!f || f.system) return;
  const eintrag = await store.ordnerInPapierkorb(id);
  angebotRueckgaengig(`Ordner „${f.name}“ gelöscht`, eintrag);
  render();
}

async function zeigeImportBericht(erg) {
  let text = erg.gesamt > 1 ? `In der Auswahl: ${erg.gesamt} PDFs\n` : '';
  text += `Neu übernommen: ${erg.notizen}`;
  if (erg.ordner) text += ` (${erg.ordner} Ordner angelegt)`;
  if (erg.uebersprungen) text += `\nSchon vorhanden: ${erg.uebersprungen}`;
  if (erg.fehler.length) text += `\nNicht lesbar: ${erg.fehler.length}\n\n` + erg.fehler.map(f => '• ' + f).join('\n');
  if (erg.neu.length && erg.gesamt > 1 && erg.neu.length <= 300) text += '\n\nNeu dazugekommen:\n' + erg.neu.map(f => '• ' + f).join('\n');
  await ui.meldung(text);
}

async function uebernehmeAusOneDrive() {
  if (!navigator.onLine) return ui.meldung('Dafür braucht es eine Internetverbindung.');
  navigator.storage?.persist?.().catch(() => {});
  const f = ui.fortschritt('Aus OneDrive übernehmen');
  let erg;
  try {
    // erst abgleichen: was ein anderes Gerät schon übernommen hat, wird so erkannt und nicht doppelt angelegt
    f.setze('Abgleich mit OneDrive …', null);
    await sync.abgleichen();
    if (sync.status.fehler) throw new Error(sync.status.fehler);
    const liste = await sync.notabilityListe((t, x, k) => f.setze(t, x, k));
    erg = await importiereAusOneDrive(liste, (t, x, k) => f.setze(t, x, k));
  } catch (err) { f.zu(); return ui.meldung('Übernehmen fehlgeschlagen: ' + (err.message || err)); }
  f.zu();
  await zeigeImportBericht(erg);
  render();
}

async function exportieren(knopf) {
  knopf.disabled = true;
  const f = ui.fortschritt('Sicherung wird erstellt'), beginn = Date.now(), anzahl = store.state.notes.size;
  let datei;
  try { datei = await exportiere((t, x) => f.setze(t, x)); }
  catch (err) { knopf.disabled = false; return ui.meldung('Export fehlgeschlagen: ' + (err.message || err)); }
  finally { f.zu(); }
  try {
    if (await gibDatei(datei, 'Sicherung ist fertig. Im nächsten Schritt „In Dateien sichern“ wählen')) {
      sicherung.erledigt(anzahl, datei.size, beginn);
      const z = document.getElementById('sicherung-stand'); if (z) z.textContent = sicherung.standText();
      zeigeHinweise();
    }
  } catch (err) { ui.meldung('Export fehlgeschlagen: ' + (err.message || err)); }
  finally { knopf.disabled = false; }
}

function zielOrdner() {
  const { art } = route();
  return art === 'ordner' && aktuellerOrdner ? aktuellerOrdner : store.todoId();
}

async function neuMenue(knopf) {
  const k = await ui.menue(knopf, [
    ...Object.entries(FORMULARE).map(([k, f]) => ({ k, t: f.name })), '-',
    ...Object.entries(PAPIERE).map(([p, t]) => ({ k: 'notiz:' + p, t: `Neue Notiz · ${t}` })),
    ...Object.entries(VORLAGEN).map(([v, d]) => ({ k: 'vorlage:' + v, t: `Vorlage · ${d.name}` })),
    '-', { k: 'pdf', t: 'PDF oder Foto importieren …' },
    '-', { k: 'ordner', t: route().art === 'ordner' ? 'Neuer Unterordner' : 'Neuer Ordner' },
  ]);
  if (!k) return;
  if (k === 'pdf') { const ziel = zielOrdner(); return waehleDateien('.pdf,application/pdf,image/*', d => uebernehme(d, ziel, true)); }
  if (k === 'ordner') return neuerOrdner(route().art === 'ordner' ? aktuellerOrdner : null);
  if (FORMULARE[k]) {
    const n = await store.createNote(zielOrdner(), 'blanko');
    await store.updateNote(n.id, { title: FORMULARE[k].titel + ' ' + datum(Date.now()), art: k, [k]: FORMULARE[k].neu() });
    return geh('#/notiz/' + n.id);
  }
  if (k.startsWith('vorlage:')) {
    const v = VORLAGEN[k.split(':')[1]];
    const n = await store.createNote(zielOrdner(), v.paper);
    await store.updateNote(n.id, { title: v.titel() });
    const [p] = await store.loadPages(n);
    p.objects = v.objekte();
    await store.savePage(p);
    await store.saveThumb(n.id, await makeThumb(p)).catch(() => {});
    return geh('#/notiz/' + n.id);
  }
  const n = await store.createNote(zielOrdner(), k.split(':')[1]);
  geh('#/notiz/' + n.id);
}

async function neuerOrdner(parentId) {
  const name = await ui.frage(parentId ? `Neuer Ordner in „${store.folder(parentId).name}“` : 'Neuer Ordner', '', 'Anlegen');
  if (!name) return;
  const farbe = parentId ? store.folder(parentId).color : undefined;
  const f = await store.createFolder({ name, parentId, color: farbe });
  if (parentId) { offen.add(parentId); merkeOffen(); }
  geh('#/ordner/' + f.id);
}

async function ordnerMenue(knopf, id) {
  const f = store.folder(id);
  const k = await ui.menue(knopf, [
    { k: 'mehrere', t: 'Mehrere auswählen' }, { k: 'teams', t: 'An Teams senden …' }, { k: 'pdf', t: 'Als ein PDF teilen' }, { k: 'neu', t: 'Unterordner anlegen' }, { k: 'name', t: 'Umbenennen' }, { k: 'farbe', t: 'Farbe ändern' },
    ...(f.parentId && f.eigeneFarbe ? [{ k: 'farbe-erben', t: 'Farbe wie Hauptordner' }] : []),
    ...(f.system ? [] : [{ k: 'move', t: 'Verschieben nach …' }, { k: 'einsortieren', t: 'In vorhandene Ordner einsortieren' }, '-', { k: 'del', t: 'Ordner löschen', gefahr: true }]),
  ]);
  if (k === 'mehrere') { auswahl = { ordner: id, set: new Set() }; return markiereAuswahl(); }
  if (k === 'teams') return ordnerAnTeams(id);
  if (k === 'pdf') return ordnerAlsPdf(id);
  if (k === 'neu') return neuerOrdner(id);
  if (k === 'name') { const n = await ui.frage('Ordner umbenennen', f.name, 'Speichern'); if (n) await store.updateFolder(id, { name: n }); }
  if (k === 'farbe') { const c = await ui.waehleFarbe(store.farbe(f)); if (c) await store.updateFolder(id, { color: c, eigeneFarbe: !!f.parentId }); }
  if (k === 'farbe-erben') await store.updateFolder(id, { eigeneFarbe: false });
  if (k === 'move') {
    const ziel = await ui.waehleOrdner(`„${f.name}“ verschieben nach`, { ausschluss: store.descendants(id), oberste: true });
    if (ziel === undefined) return;
    await store.moveFolder(id, ziel);
    if (ziel) { offen.add(ziel); merkeOffen(); }
  }
  if (k === 'einsortieren') {
    const ebene = f.parentId ? `„${store.folder(f.parentId).name}“` : 'die oberste Ebene';
    if (!await ui.bestaetige(`Den Inhalt von „${f.name}“ in ${ebene} einsortieren? Gleichnamige Ordner werden zusammengelegt (z. B. „Auftrag“ in „Auftrag“), danach verschwindet „${f.name}“. Es wird nichts gelöscht.`, 'Einsortieren')) return;
    const eltern = f.parentId;
    const r = await store.einsortieren(id);
    await ui.meldung(`Fertig: ${r.ordner} Ordner zusammengelegt${r.notizen ? `, ${r.notizen} Notizen umsortiert` : ''}.`);
    return geh('#/ordner/' + (eltern || store.todoId()), true);
  }
  if (k === 'del') {
    const { ordner, notizen } = store.folderInhalt(id);
    const text = `Ordner „${f.name}“ löschen?` + (ordner || notizen ? ` Darin sind ${notizen} Notiz${notizen === 1 ? '' : 'en'} und ${ordner} Unterordner.` : '') + ' Er kommt 30 Tage in den Papierkorb und lässt sich von dort wiederherstellen.';
    if (!await ui.bestaetige(text, 'Löschen', true)) return;
    const eltern = f.parentId;
    const eintrag = await store.ordnerInPapierkorb(id);
    angebotRueckgaengig(`Ordner „${f.name}“ gelöscht`, eintrag);
    return geh('#/ordner/' + (eltern || store.todoId()), true);
  }
  render();
}

async function notizMenue(knopf, id) {
  const n = store.note(id);
  const k = await ui.menue(knopf, [
    { k: 'oeffnen', t: 'Öffnen' }, { k: 'name', t: 'Umbenennen' }, { k: 'move', t: 'Verschieben nach …' },
    { k: 'pdf', t: 'Als PDF exportieren' }, { k: 'versionen', t: 'Ältere Versionen' },
    '-', { k: 'del', t: 'Notiz löschen', gefahr: true },
  ]);
  if (k === 'oeffnen') return geh('#/notiz/' + id);
  if (k === 'pdf') return alsPdf(id);
  if (k === 'versionen') {
    const e = await versionen.oeffneVersionen(id, async (x, pages) => FORMULARE[x.art] ? (await formularSeiten(x, { breite: 700 })).map(c => () => c) : pages.map(p => () => seitenCanvas(p, 700)));
    if (!e) return;
    const z = e.id || id;
    await store.saveThumb(z, await vorschauFuer(store.note(z))).catch(() => {});
    hinweis(e.art === 'kopie' ? 'Als Kopie angelegt' : 'Version zurückgeholt');
  }
  if (k === 'name') { const t = await ui.frage('Notiz umbenennen', n.title, 'Speichern'); if (t) await store.updateNote(id, { title: t }, { touch: false }); }
  if (k === 'move') {
    const ziel = await ui.waehleOrdner(`„${n.title}“ verschieben nach`, { ausschluss: [n.folderId] });
    if (ziel) await store.moveNote(id, ziel);
  }
  if (k === 'del') {
    if (!await ui.bestaetige(`Notiz „${n.title}“ löschen? Sie kommt 30 Tage in den Papierkorb.`, 'Löschen', true)) return;
    const eintrag = await store.notizInPapierkorb(id);
    angebotRueckgaengig(`„${n.title}“ gelöscht`, eintrag);
  }
  render();
}

// ---------- Anzeigen ----------
function zeichneHaupt() {
  const { art, wert } = route();
  if (art === 'suche' && wert.trim()) return zeichneSuche(wert);
  if (art === 'einstellungen') return zeichneEinstellungen();
  if (art === 'papierkorb') return zeichnePapierkorb();
  return zeichneOrdner(art === 'ordner' ? wert : aktuellerOrdner || store.todoId());
}

let laeuft = Promise.resolve();
function render() {
  laeuft = laeuft.then(async () => {
    if (editor) { const e = editor; editor = null; await e.close(); offeneNotiz = null; sync.geaendert(); if (updateBereit) { location.reload(); return; } }
    document.body.classList.remove('schreiben');
    const { art, wert } = route();
    if (auswahl && art !== 'ordner') beendeAuswahl();
    if (art === 'notiz') return oeffneNotiz(wert);
    if (!art) return geh('#/ordner/' + (store.folder(localStorage.getItem('nb.zuletzt')) ? localStorage.getItem('nb.zuletzt') : store.todoId()), true);
    zeichneSeite();
    zeichneHaupt();
  }).catch(err => { console.error(err); ui.meldung('Fehler: ' + (err.message || err)); });
  return laeuft;
}

// ---------- Start ----------
(async () => {
  try {
    await store.init();
  } catch (err) {
    main.innerHTML = `<p class="leer">Der Speicher konnte nicht geöffnet werden: ${esc(err.message || err)}<br>Im privaten Modus von Safari funktioniert die App nicht.</p>`;
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  store.papierkorbAufraeumen().catch(() => {});
  versionen.aufraeumen().catch(() => {});
  sicherung.beginne(store.state.notes.size);
  try { await sync.nachAnmeldung(); } catch (err) { console.warn(err); }
  store.beiAenderung(sync.geaendert);
  window.notizbuchSync = sync; // für Tests und Fehlersuche
  sync.beiStatus(zeigeSync);
  faerbeStatusleiste();
  window.addEventListener('hashchange', render);
  dateienEinrichten();
  ziehenEinrichten({
    fertig: () => render(),
    meldung: hinweis,
    klappeAuf: id => { offen.add(id); merkeOffen(); zeichneSeite(); },
  });
  render();
  sync.start({
    gesperrt: () => offeneNotiz,
    darfUmleiten: () => !editor && !document.querySelector('dialog[open]'),
    nachAbgleich: async ids => {
      for (const id of ids) {
        const n = store.note(id);
        if (!n) continue;
        try { await store.saveThumb(id, await vorschauFuer(n)); } catch { /* Vorschau später */ }
      }
      if (sync.status.eingangNeu) { hinweis(`${sync.status.eingangNeu} Datei${sync.status.eingangNeu === 1 ? '' : 'en'} aus dem OneDrive-Eingang übernommen`); sync.status.eingangNeu = 0; }
      const { art } = route();
      if (art === 'ordner' || art === 'suche') render();
      else if (art !== 'notiz') zeichneSeite();
    },
  });
  laeufer.starte();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) updatesEinrichten();
})();
document.addEventListener('gesturestart', e => e.preventDefault());
