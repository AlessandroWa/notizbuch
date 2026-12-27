// Fensterbänke aufmessen: Naturstein-/Kunststein-Bänke innen und außen für Werkstatt, Bestellung und Rechnung.
// Eine Ausführung (Innen/Außen, Material, Oberfläche, Stärke) mit beliebig vielen Bänken darunter.
// Daten liegen in der Notiz (note.fensterbank) und werden wie jede Notiz abgeglichen.
import { uid, esc } from './util.js';
import * as ui from './ui.js';
import { ICON, ladeLogo, kuerze, umbrechen, SB, SH, RAND } from './aufmass.js';

const ORTE = { innen: 'Innen', aussen: 'Außen' };
const MATERIAL = ['Granit', 'Marmor', 'Kalkstein', 'Keramik', 'Agglo'];
const OBERFLAECHE = ['poliert', 'geschliffen', 'feingeschliffen', 'satiniert', 'geflammt', 'gebürstet'];
const STAERKE = ['2', '3', '4'];
// von vorne gesehen
export const KANTEN = { vk: ['VK', 'Vorderkante'], rk: ['RK', 'rechte Kante'], lk: ['LK', 'linke Kante'] };
export const NASEN = { unten: ['unten', 'Wassernase unten'], links: ['Kopf links', 'Wassernase Kopf links'], rechts: ['Kopf rechts', 'Wassernase Kopf rechts'] };

const KOEPFE = ['rk', 'lk']; // Kopf: oft nur die sichtbaren vorderen 2-3 cm bearbeitet, x.kopf in cm (leer = ganze Breite)
const KUNDE = { name: '', ort: '', strasse: '', plz: '', telefon: '', hinweis: '', lieferant: '', termin: '' };
export const DOKUMENTE = { bestellung: 'Bestellung', lieferschein: 'Lieferschein' };

const neueBank = (wie = null) => ({ kopf: { ...(wie?.kopf || {}) }, id: uid(), raum: '', stk: '1', l: '', b: wie?.b || '', kanten: { ...(wie?.kanten || {}) }, nase: { ...(wie?.nase || {}) } });
const neueAusfuehrung = (ort = 'innen') => ({ id: uid(), ort, material: '', farbe: '', oberflaeche: '', staerke: '', kante: '', baenke: [neueBank()] });
export const neueFensterbaenke = () => ({ version: 1, einheit: 'cm', gruppen: [neueAusfuehrung()], bemerkung: '', kunde: { ...KUNDE } });
// Ältere Aufmaße um neue Felder ergänzen
const vollstaendig = roh => {
  const d = structuredClone(roh);
  d.bemerkung ??= ''; d.kunde = { ...KUNDE, ...d.kunde }; d.gruppen ||= [];
  for (const g of d.gruppen) { g.farbe ??= ''; g.kante ??= ''; for (const x of g.baenke) x.kopf ??= {}; }
  // Alle Maße in cm; Aufmaße aus der Zeit mit Metern werden umgerechnet
  if (d.einheit !== 'cm') {
    for (const g of d.gruppen) for (const x of g.baenke) for (const k of ['l', 'b']) { const z = zahlAus(x[k]); if (z != null) x[k] = String(+(z * 100).toFixed(4)).replace('.', ','); }
    d.einheit = 'cm';
  }
  return d;
};

// ---------- Rechnen (immer in Metern) ----------
const zahlAus = t => { const s = String(t ?? '').trim().replace(',', '.'); return /^(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : null; };
const r3 = v => Math.round((v + Number.EPSILON) * 1000) / 1000;
const fmt = (v, min = 2, max = min) => v.toLocaleString('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
const leer = x => !x.raum.trim() && !String(x.l).trim() && !String(x.b).trim();
export function rechneBank(x) {
  const l = zahlAus(x.l), b = zahlAus(x.b), stk = zahlAus(x.stk);
  const fehlt = [];
  if (!(l > 0)) fehlt.push('Länge');
  if (!(b > 0)) fehlt.push('Breite');
  if (!(stk > 0) || !Number.isInteger(stk)) fehlt.push('Stück');
  if (fehlt.length) return { leer: leer(x), fehlt };
  const L = l / 100, B = b / 100;
  const falsch = KOEPFE.find(k => { const t = String(x.kopf[k] ?? '').trim(); return x.kanten[k] && t && !(zahlAus(t) > 0 && zahlAus(t) / 100 <= B); });
  // Vertauschte Einheit oder Tippfehler auffangen (nur Hinweis)
  const hinweis = falsch ? `${KANTEN[falsch][0]} prüfen: cm am Kopf` : L > 6 || B > 1.2 || L < 0.15 || B < 0.04 ? `Maß prüfen: ${fmt(L * 100, 0, 1)} x ${fmt(B * 100, 0, 1)} cm` : '';
  return { stk, L, B, lfm: r3(stk * L), qm: r3(stk * L * B), hinweis };
}
// Köpfe (RK, LK, Wassernase am Kopf) werden bewusst nicht zusammengerechnet
export function summe(gruppen) {
  const s = { stk: 0, lfm: 0, qm: 0, vk: 0, unten: 0, offen: 0 };
  for (const g of gruppen) for (const x of g.baenke) {
    const e = rechneBank(x);
    if (e.fehlt) { if (!e.leer) s.offen++; continue; }
    s.stk += e.stk; s.lfm += e.lfm; s.qm += e.qm;
    if (x.kanten.vk) s.vk += e.lfm;
    if (g.ort === 'aussen' && x.nase.unten) s.unten += e.lfm;
  }
  return s;
}
const zeilen = s => [['Fensterbänke', s.stk ? `${s.stk} Stk` : ''], ['Länge gesamt', s.lfm, 'lfm'], ['Fläche', s.qm, 'm²'], ['Kante VK', s.vk, 'lfm'], ['Wassernase unten', s.unten, 'lfm']]
  .filter(z => z[1]).map(([n, v, e]) => [n, e ? `${fmt(v)} ${e}` : v]);
const kantenText = x => Object.keys(KANTEN).filter(k => x.kanten[k]).map(k => KANTEN[k][0] + (KOEPFE.includes(k) && String(x.kopf[k] ?? '').trim() ? ` ${String(x.kopf[k]).trim().replace('.', ',')} cm` : '')).join(', ');
const nasenText = x => Object.keys(NASEN).filter(k => x.nase[k]).map(k => NASEN[k][0]).join(', ');
const staerkeText = g => { const t = (g.staerke || '').trim(); return t ? (/^[\d.,]+$/.test(t) ? t.replace('.', ',') + ' cm' : t) + ' stark' : ''; };
const materialText = g => [g.material.trim(), g.material.trim() === 'Agglo' ? g.farbe.trim() : ''].filter(Boolean).join(' ');
// Bearbeitete Kanten sind immer gefast: „gefast und poliert“
const bearbeitung = g => { const k = g.kante.trim(); return k ? (/gefast/i.test(k) ? k : 'gefast und ' + k) : g.baenke.some(x => Object.values(x.kanten).some(Boolean)) ? 'gefast' : ''; };
export const kopfText = g => [ORTE[g.ort], materialText(g), g.oberflaeche.trim(), staerkeText(g)].filter(Boolean).join(' · ');
const massText = t => String(t).trim() ? `${String(t).trim().replace('.', ',')} cm` : '?';
const gefuellte = d => d.gruppen.map(g => ({ ...g, baenke: g.baenke.filter(x => !leer(x)) })).filter(g => g.baenke.length);

// ---------- Als Text ----------
export function alsText(titel, ort, d) {
  d = vollstaendig(d);
  const bv = [d.kunde.name, d.kunde.ort].map(t => t.trim()).filter(Boolean).join(', ');
  const z = [`${titel}${ort ? ' – ' + ort : ''}`, ...(bv ? ['Bauvorhaben: ' + bv] : []), ''], gs = gefuellte(d);
  for (const g of gs) {
    z.push(kopfText(g)); if (bearbeitung(g)) z.push('  Kanten: ' + bearbeitung(g));
    g.baenke.forEach((x, i) => {
      const k = kantenText(x), n = g.ort === 'aussen' ? nasenText(x) : '';
      z.push(`  ${i + 1}. ${x.raum.trim() ? x.raum.trim() + ': ' : ''}${String(x.stk).trim() || '?'} Stk ${massText(x.l)} x ${massText(x.b)}${k ? ' | Kanten: ' + k : ''}${n ? ' | Wassernase: ' + n : ''}`);
    });
    for (const [n, v] of zeilen(summe([g]))) z.push(`  ${n}: ${v}`);
    z.push('');
  }
  if (gs.length > 1) { z.push('Gesamt'); for (const [n, v] of zeilen(summe(gs))) z.push(`  ${n}: ${v}`); z.push(''); }
  if (d.bemerkung.trim()) z.push('Bemerkung: ' + d.bemerkung.trim());
  return z.join('\n').trim();
}

// Für die Suche: Kundendaten und jede Zeile
export function suchTexte(roh) {
  if (!roh) return [];
  const d = vollstaendig(roh);
  return [Object.values(d.kunde).map(t => String(t).trim()).filter(Boolean).join(' · '), ...alsText('', '', d).split('\n')].map(t => ({ t: t.trim() })).filter(x => x.t);
}

// ---------- Bestellung und Lieferschein ----------
export const pdfTitel = (n, art) => [DOKUMENTE[art], 'Fensterbänke', n.fensterbank?.kunde?.name?.trim(), n.fensterbank?.kunde?.ort?.trim()].filter(Boolean).join(' ');
// Was für das Dokument noch fehlt (nur Hinweis, erstellen geht trotzdem)
export function fehlendes(roh, art) {
  const d = vollstaendig(roh), gs = gefuellte(d), f = [], k = d.kunde;
  if (!k.name.trim()) f.push('Name'); if (!k.ort.trim()) f.push('Ort');
  if (art === 'lieferschein') { if (!k.strasse.trim()) f.push('Straße'); if (!k.plz.trim()) f.push('PLZ'); }
  if (!gs.length) f.push('Fensterbänke');
  if (summe(gs).offen) f.push('einzelne Maße');
  if (gs.some(g => g.baenke.some(x => rechneBank(x).hinweis))) f.push('Maße prüfen (rot markiert)');
  if (gs.some(g => !g.material.trim())) f.push('Material');
  if (gs.some(g => g.material.trim() === 'Agglo' && !g.farbe.trim())) f.push('Farbe Agglo');
  if (gs.some(g => !g.oberflaeche.trim())) f.push('Oberfläche');
  if (gs.some(g => !g.staerke.trim())) f.push('Stärke');
  if (gs.some(g => !g.kante.trim() && g.baenke.some(x => kantenText(x)))) f.push('Kantenbearbeitung');
  return f;
}

// ---------- PDF und Vorschaubild (A4, 200 dpi) ----------
const F = (g, w = 400) => `${w} ${g}px "IBM Plex Sans", system-ui, sans-serif`;
export async function seiten(titel, ort, d, { breite = SB, nurErste = false, art = '' } = {}) {
  // Die Bestellung geht nach außen: nur Name und Ort, keine Anschrift, kein Ordner, kein Notiztitel
  d = vollstaendig(d);
  const kd = d.kunde, bv = [kd.name, kd.ort].map(t => t.trim()).filter(Boolean).join(', ');
  if (art) { titel = DOKUMENTE[art] + ' Fensterbänke'; ort = 'Datum: ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
  const bild = await ladeLogo();
  await Promise.all([400, 600].map(w => document.fonts?.load(F(30, w)).catch(() => {})));
  const k = breite / SB, out = [], X = RAND, R = SB - RAND;
  const sp = { nr: X, raum: X + 50, stk: X + 390, l: X + 545, b: X + 700, kanten: X + 730, nase: X + 1050, skizze: R - 130 };
  // Schrift verkleinern statt abschneiden, damit in der Bestellung nichts fehlt
  const passend = (t, xx, max, g, w) => { let s = g; do x.font = F(s, w); while (x.measureText(t).width > max && --s > 14); x.fillText(kuerze(x, t, max), xx, y); };
  let c, x, y;
  const neueSeite = () => {
    c = document.createElement('canvas'); c.width = Math.round(SB * k); c.height = Math.round(SH * k);
    x = c.getContext('2d'); x.scale(k, k);
    x.fillStyle = '#fff'; x.fillRect(0, 0, SB, SH);
    if (bild) x.drawImage(bild, R - 300, 90, 300, 300 * 248 / 851);
    x.fillStyle = '#222'; x.font = F(50, 600); x.fillText(kuerze(x, titel, R - X - 340), X, 150);
    x.font = F(30); x.fillStyle = '#666'; x.fillText(kuerze(x, ort || '', R - X - 340), X, 200);
    linie(240, '#ccc'); y = 310; out.push(c);
  };
  const linie = (yy, f = '#ddd') => { x.strokeStyle = f; x.lineWidth = 2; x.beginPath(); x.moveTo(X, yy); x.lineTo(R, yy); x.stroke(); };
  const rechts = (t, xx) => { x.textAlign = 'right'; x.fillText(t, xx, y); x.textAlign = 'left'; };
  const kopf = g => {
    // Ausführung als ein Kasten: Überschrift, darunter alle Angaben nebeneinander
    const oben = y - 50, spalten = [['Material', materialText(g), 410], ['Oberfläche', g.oberflaeche.trim(), 270], ['Stärke', staerkeText(g).replace(' stark', ''), 160], ['Kantenbearbeitung', bearbeitung(g), 460]];
    x.fillStyle = '#E8F2EE'; x.fillRect(X, oben, R - X, 154); x.fillStyle = '#2F6F5E'; x.fillRect(X, oben, 10, 154);
    x.fillStyle = '#222'; x.font = F(34, 600); x.fillText(ORTE[g.ort] + 'fensterbänke', X + 34, y); y += 42;
    let sx = X + 34;
    for (const [n, v, b] of spalten) { x.font = F(22); x.fillStyle = '#5C6B66'; x.fillText(n, sx, y); y += 36; x.fillStyle = '#222'; passend(v || '–', sx, b - 24, 28, 600); y -= 36; sx += b; }
    y += 114;
    x.fillStyle = '#666'; x.font = F(24);
    x.fillText('Raum', sp.raum, y); rechts('Stk', sp.stk); rechts('Länge cm', sp.l); rechts('Breite cm', sp.b);
    x.fillText('Kanten', sp.kanten, y); if (g.ort === 'aussen') x.fillText('Wassernase', sp.nase, y);
    linie(y + 16, '#bbb'); y += 62;
  };
  const platz = (h, g) => { if (y + h > SH - 140) { if (nurErste) throw 'voll'; neueSeite(); if (g) kopf(g); } };
  const summen = (name, s) => {
    const zs = art === 'lieferschein' ? zeilen(s).slice(0, 1) : zeilen(s); // Monteure brauchen nur die Stückzahl
    if (!zs.length) return;
    platz(90);
    x.fillStyle = '#222'; x.font = F(28, 600); x.fillText(name, X, y + 34);
    zs.forEach(([n, v], i) => { const sx = X + 270 + i * 225; x.font = F(22); x.fillStyle = '#666'; x.fillText(n, sx, y); x.font = F(28, 600); x.fillStyle = '#222'; x.fillText(v, sx, y + 34); });
    y += 90;
  };
  neueSeite();
  const angaben = (art === 'lieferschein'
    ? [['Kunde', kd.name], ['Anschrift', [kd.strasse, [kd.plz, kd.ort].map(t => t.trim()).filter(Boolean).join(' ')].map(t => t.trim()).filter(Boolean).join(', ')], ['Telefon', kd.telefon]]
    : [['Bauvorhaben', bv], ...(art === 'bestellung' ? [['Lieferant', kd.lieferant], ['Wunschtermin', kd.termin]] : [])]).filter(z => z[1].trim());
  for (const [n, v] of angaben) { x.font = F(26); x.fillStyle = '#666'; x.fillText(n, X, y); x.fillStyle = '#222'; passend(v.trim(), X + 210, R - X - 210, 30, 600); y += 46; }
  if (angaben.length) y += 44;
  const gs = gefuellte(d);
  try {
    if (!gs.length) { x.fillStyle = '#888'; x.font = F(30); x.fillText('Noch keine Fensterbänke eingetragen.', X, y); }
    for (const g of gs) {
      platz(330); kopf(g);
      g.baenke.forEach((b, i) => {
        platz(74, g);
        const e = rechneBank(b);
        x.fillStyle = '#888'; x.font = F(26); x.fillText(String(i + 1), sp.nr, y);
        x.fillStyle = '#222'; passend(b.raum.trim() || '–', sp.raum, 280, 28); x.font = F(28);
        x.fillStyle = e.fehlt?.includes('Stück') ? '#963C30' : '#222'; rechts(String(b.stk).trim() || '?', sp.stk);
        x.font = F(30, 600); const m = t => String(t).trim().replace('.', ',') || '?';
        x.fillStyle = e.fehlt?.includes('Länge') ? '#963C30' : '#222'; rechts(m(b.l), sp.l);
        x.fillStyle = e.fehlt?.includes('Breite') ? '#963C30' : '#222'; rechts(m(b.b), sp.b);
        x.fillStyle = '#222'; passend(kantenText(b) || '–', sp.kanten, sp.nase - sp.kanten - 16, 26, 600);
        if (g.ort === 'aussen') passend(nasenText(b).replace('Kopf links, Kopf rechts', 'Kopf li. + re.') || '–', sp.nase, sp.skizze - sp.nase - 14, 24);
        zeichneSkizze(x, sp.skizze, y - 36, 130, 46, b, g.ort);
        linie(y + 24, '#eee'); y += 72;
      });
      y += 10; summen('Summe ' + ORTE[g.ort], summe([g])); y += 30;
    }
    if (gs.length > 1) { platz(120); linie(y - 50); y += 6; summen('Gesamt', summe(gs)); }
    const absatz = (name, t) => {
      if (!t.trim()) return;
      platz(130); y += 20; x.fillStyle = '#222'; x.font = F(28, 600); x.fillText(name, X, y); y += 44;
      for (const z of umbrechen(x, t.trim(), R - X, F(26))) { platz(40); x.font = F(26); x.fillStyle = '#222'; x.fillText(z, X, y); y += 40; }
      y += 20;
    };
    absatz('Bemerkung', d.bemerkung);
    if (art === 'lieferschein') absatz('Hinweis für die Monteure', kd.hinweis);
    if (gs.length) { platz(40); x.fillStyle = '#777'; x.font = F(22); x.fillText('VK = Vorderkante, RK = rechte Kante, LK = linke Kante, von vorne gesehen. Skizze: dicke Linie = bearbeitet, gestrichelt = Wassernase.', X, y); y += 34;
      if (gs.some(g => g.baenke.some(b => KOEPFE.some(k => b.kanten[k] && String(b.kopf[k] ?? '').trim())))) { platz(40); x.fillStyle = '#777'; x.font = F(22); x.fillText('RK / LK mit cm: Kopf nur auf dieser Länge bearbeitet, gemessen ab Vorderkante. Ohne Angabe: ganze Breite.', X, y); y += 34; } }
    if (art === 'lieferschein') {
      platz(190); y += 110; x.strokeStyle = '#888'; x.lineWidth = 2;
      for (const [a, b, t] of [[X, X + 420, 'Ort, Datum'], [X + 500, R, 'Ware vollständig erhalten (Unterschrift)']]) { x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.stroke(); x.fillStyle = '#666'; x.font = F(22); x.fillText(t, a, y + 32); }
    }
  } catch (e) { if (e !== 'voll') throw e; }
  out.forEach((s, i) => { const t = s.getContext('2d'); t.setTransform(k, 0, 0, k, 0, 0); t.font = F(24); t.fillStyle = '#999'; t.textAlign = 'right'; t.fillText(`Seite ${i + 1} von ${out.length}`, R, SH - 70); });
  return out;
}
// Draufsicht, Vorderkante unten: [x1, y1, x2, y2] in 0..1
const LINIEN = { vk: [0, 1, 1, 1], rk: [1, 0, 1, 1], lk: [0, 0, 0, 1], unten: [.1, .78, .9, .78], links: [.08, .12, .08, .7], rechts: [.92, .12, .92, .7] };
// Kopf mit cm-Angabe: nur das vordere Stück zeichnen
const kante = (b, k) => {
  const cm = KOEPFE.includes(k) ? zahlAus(b.kopf[k]) : null, B = zahlAus(b.b);
  if (!(cm > 0)) return LINIEN[k];
  const [a, , e] = LINIEN[k]; return [a, 1 - Math.max(.2, Math.min(1, cm / (B || 25))), e, 1];
};
const skizzenLinien = (b, ort) => [...Object.keys(KANTEN).filter(k => b.kanten[k]).map(k => [kante(b, k), false]), ...(ort === 'aussen' ? Object.keys(NASEN).filter(k => b.nase[k]).map(k => [LINIEN[k], true]) : [])];
function zeichneSkizze(x, X, Y, w, h, b, ort) {
  x.save(); x.fillStyle = '#F1F3F3'; x.fillRect(X, Y, w, h); x.strokeStyle = '#aaa'; x.lineWidth = 2; x.strokeRect(X, Y, w, h);
  for (const [[a, c, e, f], nase] of skizzenLinien(b, ort)) {
    x.strokeStyle = nase ? '#7A5714' : '#2F6F5E'; x.lineWidth = nase ? 3 : 7; x.setLineDash(nase ? [8, 5] : []);
    x.beginPath(); x.moveTo(X + a * w, Y + c * h); x.lineTo(X + e * w, Y + f * h); x.stroke();
  }
  x.restore();
}
function skizzeSvg(b, ort) {
  const l = ([a, c, e, f], nase) => `<line x1="${6 + a * 108}" y1="${6 + c * 36}" x2="${6 + e * 108}" y2="${6 + f * 36}" class="${nase ? 'nase' : 'kante'}"/>`;
  return `<svg class="fb-skizze" viewBox="0 0 120 48" role="img" aria-label="Draufsicht, vorne unten"><rect x="6" y="6" width="108" height="36"/>${skizzenLinien(b, ort).map(([z, n]) => l(z, n)).join('')}</svg>`;
}

// ---------- Ansicht ----------
export function oeffneFensterbank(root, { note, ordnerName, ort, onBack, onTitle, onChange, onExport, onDelete }) {
  const d = vollstaendig(note.fensterbank || neueFensterbaenke());
  if (!d.gruppen.length) d.gruppen.push(neueAusfuehrung());
  root.innerHTML = `<div class="am fb">
    <div class="ed-bar am-bar">
      <div class="grp grp-titel">
        <button class="ed-back" data-a="back" title="Zurück">${ICON.back}<span>${esc(ordnerName)}</span></button>
        <input class="ed-title" value="${esc(note.title)}" aria-label="Titel" maxlength="120" enterkeyhint="done">
      </div>
      <div class="grp">
        <button class="txt" data-a="kopieren" title="Als Text kopieren">Text kopieren</button>
        <button data-a="export" title="Als PDF: Bestellung oder Lieferschein" aria-label="Als PDF: Bestellung oder Lieferschein">${ICON.teilen}</button>
        <button data-a="loeschen" class="gefahr" title="Löschen (Papierkorb)" aria-label="Löschen">${ICON.korb}</button>
      </div>
    </div>
    <div class="am-body"><section class="am-main"></section><aside class="am-sum" aria-label="Zusammenfassung"></aside></div>
  </div>`;
  const $ = s => root.querySelector(s), el = $('.am'), titel = $('.ed-title'), mainEl = $('.am-main'), sumEl = $('.am-sum');
  let uhr = 0;
  const speichern = () => { clearTimeout(uhr); uhr = setTimeout(() => { uhr = 0; onChange(structuredClone(d)); }, 400); };
  const jetztSpeichern = async () => { if (uhr) { clearTimeout(uhr); uhr = 0; await onChange(structuredClone(d)); } };

  const chip = (a, v, t, an, name = '') => `<button class="am-c${an ? ' an' : ''}" data-a="${a}" data-v="${esc(v)}" aria-pressed="${!!an}"${name ? ` title="${name}" aria-label="${name}"` : ''}>${esc(t)}</button>`;
  const wahl = (feld, name, liste, wert, frei, einheit = '', vorne = '', eigenes = '') => `<div class="fb-wahl"><span class="fb-lab">${name}</span><div class="am-crow">${vorne}${liste.map(v => chip('wahl-' + feld, v, v + einheit, wert.trim() === v)).join('')}
    ${eigenes || `<input class="fb-frei" data-gf="${feld}" value="${esc(liste.includes(wert.trim()) ? '' : wert)}" placeholder="${frei}" aria-label="${name}" maxlength="60" autocomplete="off" enterkeyhint="done">`}</div></div>`;
  const infoHtml = x => { const e = rechneBank(x); return e.fehlt ? (e.leer ? '' : `<span class="fehlt">${e.fehlt.join(' und ')} fehlt</span>`) : `${fmt(e.lfm, 2, 3)} lfm · ${fmt(e.qm, 2, 3)} m²${e.hinweis ? ` <span class="fehlt">${e.hinweis}</span>` : ''}`; };
  const feld = (f, name, x, klasse = '', extra = '') => `<label class="fb-feld ${klasse}"><span class="fb-lab">${name}</span><input data-f="${f}" value="${esc(x[f])}" autocomplete="off" enterkeyhint="next" ${extra}></label>`;
  const bankHtml = (g, x, i) => `<div class="fb-bank" data-bank="${x.id}">
      <div class="fb-zeile"><b class="fb-nr">${i + 1}</b>${feld('raum', 'Raum', x, 'raum', 'placeholder="z. B. Küche" maxlength="60"')}${feld('stk', 'Stück', x, 'stk', 'inputmode="numeric" maxlength="3"')}
        ${feld('l', 'Länge (cm)', x, 'mass', `inputmode="decimal" placeholder="125,5" maxlength="8"`)}${feld('b', 'Breite (cm)', x, 'mass', `inputmode="decimal" placeholder="22" maxlength="8"`)}
        <button class="am-weg" data-a="bank-weg" aria-label="Fensterbank ${i + 1} entfernen">×</button></div>
      <div class="fb-zeile unten"><div class="fb-gruppe"><span class="fb-lab">Kanten bearbeitet</span><div class="am-crow">${Object.entries(KANTEN).map(([k, [t, n]]) => chip('kante', k, t, x.kanten[k], n) + (KOEPFE.includes(k) && x.kanten[k] ? `<label class="fb-cm"><input data-kopf="${k}" value="${esc(x.kopf[k] ?? '')}" inputmode="decimal" placeholder="ganz" maxlength="5" autocomplete="off" enterkeyhint="done" aria-label="${n} nur vorne, cm">cm</label>` : '')).join('')}</div></div>
        ${g.ort === 'aussen' ? `<div class="fb-gruppe"><span class="fb-lab">Wassernase</span><div class="am-crow">${Object.entries(NASEN).map(([k, [t, n]]) => chip('nase', k, t, x.nase[k], n)).join('')}</div></div>` : ''}
        <div class="fb-bild">${skizzeSvg(x, g.ort)}<span class="fb-info">${infoHtml(x)}</span></div></div>
    </div>`;
  const kf = (k, name, tipp = '', extra = '') => `<label class="fb-feld k-${k}"><span class="fb-lab">${name}</span><input data-kunde="${k}" value="${esc(d.kunde[k])}" placeholder="${tipp}" maxlength="120" autocomplete="off" enterkeyhint="done" ${extra}></label>`;
  function zeichneMain() {
    mainEl.innerHTML = `<div class="fb-kopf"><p class="am-tipp">Alle Maße in cm. VK = Vorderkante, RK / LK = rechte / linke Kante, von vorne gesehen. cm bei RK / LK: nur dieses Stück ab Vorderkante bearbeiten, leer = ganze Breite.</p></div>` +
      d.gruppen.map(g => `<section class="am-pos fb-gr" data-gr="${g.id}">
        <div class="fb-zeile"><div class="am-crow">${Object.entries(ORTE).map(([k, t]) => chip('ort', k, t, g.ort === k)).join('')}</div>${d.gruppen.length > 1 ? '<button class="am-opt-weg" data-a="gr-weg">Ausführung entfernen</button>' : ''}</div>
        ${wahl('material', 'Material', MATERIAL, g.material, 'genaue Bezeichnung', '', '', g.material.trim() === 'Agglo' ? `<input class="fb-frei" data-gf="farbe" value="${esc(g.farbe)}" placeholder="Farbe Agglo" aria-label="Farbe Agglo" maxlength="60" autocomplete="off" enterkeyhint="done">` : '')}${wahl('oberflaeche', 'Oberfläche', OBERFLAECHE, g.oberflaeche, 'andere')}${wahl('staerke', 'Stärke', STAERKE, g.staerke, 'andere (cm)', ' cm')}${wahl('kante', 'Kantenbearbeitung', OBERFLAECHE, g.kante, 'andere', '', '<span class="fb-und">gefast und</span>')}
        ${g.baenke.map((x, i) => bankHtml(g, x, i)).join('')}
        <button class="am-plus" data-a="bank-neu">+ Fensterbank</button></section>`).join('') +
      `<button class="am-opt" data-a="gr-neu">+ weitere Ausführung (anderes Material, innen / außen)</button>
      <div class="am-pos fb-kunde"><div class="am-pos-kopf"><b>Bauvorhaben / Kunde</b></div>
        <p class="fb-lab">Auf Bestellung und Lieferschein</p><div class="fb-zeile">${kf('name', 'Name', 'z. B. Familie Muster')}${kf('ort', 'Ort')}</div>
        <p class="fb-lab">Nur auf dem Lieferschein</p><div class="fb-zeile">${kf('strasse', 'Straße, Nr.')}${kf('plz', 'PLZ', '', 'inputmode="numeric"')}${kf('telefon', 'Telefon', '', 'inputmode="tel"')}</div><div class="fb-zeile">${kf('hinweis', 'Hinweis für die Monteure', 'z. B. Schlüssel beim Nachbarn')}</div>
        <p class="fb-lab">Nur auf der Bestellung</p><div class="fb-zeile">${kf('lieferant', 'Lieferant')}${kf('termin', 'Wunschtermin', 'z. B. KW 5')}</div></div>
      <div class="am-pos"><div class="am-pos-kopf"><b>Bemerkung</b> <span class="fb-lab">steht auf Bestellung und Lieferschein</span></div><textarea class="am-sonst" rows="3" placeholder="z. B. Ausklinkungen, Besonderheiten">${esc(d.bemerkung)}</textarea></div>`;
  }
  const sumHtml = (name, s) => `<h4>${esc(name.toUpperCase())}</h4>` + (zeilen(s).map(([n, v]) => `<div class="am-s"><span>${n}</span><b>${v}</b></div>`).join('') || '<p class="am-leer">noch nichts eingetragen</p>') + (s.offen ? `<p class="fehlt">${s.offen === 1 ? 'Bei 1 Fensterbank fehlt' : `Bei ${s.offen} Fensterbänken fehlt`} noch ein Maß.</p>` : '');
  const zeichneSumme = () => { sumEl.innerHTML = d.gruppen.map(g => sumHtml(kopfText(g), summe([g]))).join('') + (d.gruppen.length > 1 ? sumHtml('Gesamt', summe(d.gruppen)) : ''); };
  const alles = () => { zeichneMain(); zeichneSumme(); };
  alles();

  const von = z => { const g = d.gruppen.find(x => x.id === z.closest('[data-gr]')?.dataset.gr), bEl = z.closest('[data-bank]'); return { g, bEl, x: g?.baenke.find(y => y.id === bEl?.dataset.bank) }; };
  const neueNach = (g, i) => { const n = neueBank(g.baenke[i]); g.baenke.splice(i + 1, 0, n); alles(); speichern(); const f = mainEl.querySelector(`[data-bank="${n.id}"] [data-f=raum]`); f?.focus(); f?.scrollIntoView({ block: 'nearest' }); };
  mainEl.addEventListener('input', e => {
    const { g, bEl, x } = von(e.target), t = e.target;
    if (t.dataset.f && x) { x[t.dataset.f] = t.value; bEl.querySelector('.fb-info').innerHTML = infoHtml(x); }
    else if (t.dataset.gf && g) { g[t.dataset.gf] = t.value; for (const c of t.parentElement.querySelectorAll('.am-c')) { c.classList.toggle('an', c.dataset.v === t.value.trim()); c.setAttribute('aria-pressed', c.dataset.v === t.value.trim()); } }
    else if (t.dataset.kopf && x) { x.kopf[t.dataset.kopf] = t.value; bEl.querySelector('.fb-info').innerHTML = infoHtml(x); bEl.querySelector('.fb-skizze').outerHTML = skizzeSvg(x, g.ort); }
    else if (t.dataset.kunde) d.kunde[t.dataset.kunde] = t.value;
    else if (t.classList.contains('am-sonst')) d.bemerkung = t.value;
    zeichneSumme(); speichern();
  });
  // Weiter-Taste: ins nächste Feld, nach der Breite eine neue Fensterbank
  mainEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    if (!e.target.dataset.f) return e.target.blur();
    const { g, bEl, x } = von(e.target), fs = [...bEl.querySelectorAll('[data-f]')], n = fs[fs.indexOf(e.target) + 1];
    if (n) { n.focus(); n.select(); } else if (!leer(x)) { const i = g.baenke.indexOf(x); if (g.baenke[i + 1]) { const f = mainEl.querySelector(`[data-bank="${g.baenke[i + 1].id}"] [data-f=raum]`); f.focus(); } else neueNach(g, i); }
  });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v, { g, x } = von(b);
    if (a === 'back') return onBack();
    if (a === 'export') {
      const art = await ui.menue(b, [{ k: 'bestellung', t: 'Bestellung für den Lieferanten (nur Name und Ort)' }, { k: 'lieferschein', t: 'Lieferschein für die Monteure (mit Anschrift)' }]);
      if (!art) return;
      const fehlt = fehlendes(d, art);
      if (fehlt.length && !await ui.bestaetige(`${DOKUMENTE[art]}: Es fehlt noch: ${fehlt.join(', ')}. Trotzdem erstellen?`, 'Trotzdem erstellen')) return;
      await jetztSpeichern(); return onExport(art);
    }
    if (a === 'loeschen') return onDelete();
    if (a === 'kopieren') {
      const text = alsText(titel.value.trim() || note.title, ort, d);
      try { await navigator.clipboard.writeText(text); ui.meldung('Fensterbänke als Text kopiert.'); } catch { ui.meldung(text); }
      return;
    }
    if (a === 'ort') g.ort = v;
    else if (a.startsWith('wahl-')) { const k = a.slice(5); g[k] = g[k].trim() === v ? '' : v; }
    else if (a === 'kante') { x.kanten[v] = !x.kanten[v]; if (!x.kanten[v]) delete x.kopf[v]; }
    else if (a === 'nase') x.nase[v] = !x.nase[v];
    else if (a === 'bank-neu') return neueNach(g, g.baenke.length - 1);
    else if (a === 'bank-weg') {
      if (!leer(x) && !await ui.bestaetige(`Fensterbank ${g.baenke.indexOf(x) + 1}${x.raum.trim() ? ` „${x.raum.trim()}“` : ''} entfernen?`, 'Entfernen', true)) return;
      g.baenke.splice(g.baenke.indexOf(x), 1); if (!g.baenke.length) g.baenke.push(neueBank());
    }
    else if (a === 'gr-neu') { const n = neueAusfuehrung(d.gruppen.at(-1).ort === 'innen' ? 'aussen' : 'innen'); d.gruppen.push(n); alles(); speichern(); mainEl.querySelector(`[data-gr="${n.id}"]`).scrollIntoView({ block: 'start' }); return; }
    else if (a === 'gr-weg') {
      if (g.baenke.some(y => !leer(y)) && !await ui.bestaetige(`„${kopfText(g)}“ mit allen Fensterbänken entfernen?`, 'Entfernen', true)) return;
      d.gruppen.splice(d.gruppen.indexOf(g), 1);
    }
    else return;
    alles(); speichern();
  });

  let titelStand = note.title;
  titel.addEventListener('keydown', e => { if (e.key === 'Enter') titel.blur(); });
  titel.addEventListener('change', () => { const t = titel.value.trim() || 'Fensterbänke'; titel.value = t; if (t !== titelStand) { titelStand = t; onTitle(t); } });
  const beiVerstecken = () => { if (document.visibilityState === 'hidden') jetztSpeichern(); };
  document.addEventListener('visibilitychange', beiVerstecken);
  return {
    async close() {
      document.removeEventListener('visibilitychange', beiVerstecken);
      const t = titel.value.trim();
      if (t && t !== titelStand) { titelStand = t; await onTitle(t); }
      await jetztSpeichern();
    },
  };
}
