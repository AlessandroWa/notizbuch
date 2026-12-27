// Aufmaß Fliesen: Formular statt leerem Blatt. Maße werden so eingegeben wie auf Papier,
// z. B. "(1,45+3,23+1,45)x1,20" – die App rechnet jede Zeile, jede Position und die Zusammenfassung.
// Daten liegen in der Notiz (note.aufmass) und werden wie jede Notiz abgeglichen.
import { uid, esc } from './util.js';
import * as ui from './ui.js';
import { oeffneMessen } from './messen.js';

// ---------- Positionen ----------
export const POS = {
  wand: { name: 'Geflieste Wandfläche', kurz: 'Wandfliesen', einheit: 'm²', marken: true },
  boden: { name: 'Geflieste Bodenfläche', kurz: 'Bodenfliesen', einheit: 'm²' },
  sockel: { name: 'Sockelleisten', kurz: 'Sockel', einheit: 'lfm' },
  dichtband: { name: 'Dichtband', kurz: 'Dichtband', einheit: 'lfm' },
  gehrung: { name: 'Gehrung (Jolly)', kurz: 'Gehrung (Jolly)', einheit: 'lfm' },
  schiene: { name: 'Edelstahlschienen', kurz: 'Edelstahlschienen', einheit: 'lfm' },
  silikon: { name: 'Silikonfuge', kurz: 'Silikonfuge', einheit: 'lfm', tipp: 'z. B. 2x2,50+1,80' },
  // Fensterbänke: zählen nach Länge, eine mitgeschriebene Tiefe (1,20x0,25) wird nicht eingerechnet
  fensterbank: { name: 'Fensterbänke', kurz: 'Fensterbänke', einheit: 'lfm', laenge: true, tipp: 'z. B. 1,20 Küche oder 3x1,20' },
  // Treppenhaus
  podest: { name: 'Zwischenpodest', kurz: 'Zwischenpodest', einheit: 'm²', tipp: 'z. B. 2,40x1,30' },
  flur: { name: 'Flure', kurz: 'Flure', einheit: 'm²', tipp: 'z. B. (4,10x1,20)' },
  tritt: { name: 'Trittstufen', kurz: 'Trittstufen', einheit: 'lfm', tipp: 'Anzahl x Breite, z. B. 14x1,20' },
  setz: { name: 'Setzstufen', kurz: 'Setzstufen', einheit: 'lfm', tipp: 'Anzahl x Breite, z. B. 15x1,20' },
  treppensockel: { name: 'Treppensockel (gestuft)', kurz: 'Treppensockel', einheit: 'lfm', tipp: 'z. B. 2x4,30' },
  profil: { name: 'Stufen- / Kantenprofile', kurz: 'Profile', einheit: 'lfm', tipp: 'z. B. 14x1,20' },
};
const STK = { dichtecken: 'Dichtecken', manschetten: 'Dichtmanschetten', bohrloecher: 'Bohrlöcher', stufen: 'Stufen' };
// Raumarten: Raum (Boden + Sockel), Gäste-WC (wie Bad, aber ohne Abdichtung), Bad (alles)
const TYPEN = {
  raum: { name: 'Raum', pos: ['boden', 'sockel'], stk: [] },
  wc: { name: 'Gäste-WC', pos: ['wand', 'boden', 'sockel', 'gehrung', 'schiene'], stk: ['bohrloecher'], voranstrich: true },
  treppe: { name: 'Treppenlauf', pos: ['tritt', 'setz', 'treppensockel', 'podest', 'sockel', 'profil'], stk: ['stufen'] },
  fenster: { name: 'Fensterbänke', pos: ['fensterbank', 'gehrung'], stk: [] },
  bad: { name: 'Bad', pos: ['wand', 'boden', 'sockel', 'dichtband', 'gehrung', 'schiene'], stk: ['dichtecken', 'manschetten', 'bohrloecher'], voranstrich: true, abdichtung: true },
};
const SYMBOL = { raum: '▭', wc: '🚽', bad: '🛁', treppe: '⌸', fenster: '▬' };
const GESCHOSSE = ['KG', 'EG', '1. OG', '2. OG', '3. OG', 'DG'];
const NAMEN = ['Flur', 'Diele', 'Küche', 'Wohnen', 'Abstellraum', 'HWR', 'Balkon', 'Terrasse'];
const MARKEN = { dusche: 'Dusche · Abdichtung', wanne: 'Wanne · Abdichtung', ablage: 'Ablage' };

// Zuschaltbare Positionen (in jedem Raum möglich, aber nicht bei jedem Bauvorhaben gebraucht)
const OPTIONAL = ['silikon'];
const gefuellt = (r, k) => (r.zeilen?.[k] || []).some(z => z.t.trim());
export const posVon = r => [...(TYPEN[r.typ] || TYPEN.bad).pos, ...OPTIONAL.filter(k => r.opt?.[k] || gefuellt(r, k))];

const leereZeile = () => ({ id: uid(), t: '' });
export function neuerRaum(name, typ = 'bad') {
  const z = {};
  for (const k of Object.keys(POS)) z[k] = [leereZeile()];
  return { id: uid(), name, typ, zeilen: z, stk: { dichtecken: 0, manschetten: 0, bohrloecher: 0 }, psch: true, sonstiges: '', fest: {} };
}
export const neuesAufmass = () => ({ version: 1, raeume: [neuerRaum('Bad', 'bad')] });

// ---------- Rechnen ----------
// Liefert { wert, lfm (Stückzahl x längste Seite, für Ablagen), laenge (für Fensterbänke), bem (Bemerkung), fehler }
export function rechne(text) {
  const roh = String(text || '').trim();
  if (!roh) return { wert: 0, lfm: 0, laenge: 0, bem: '', leer: true };
  // Bemerkung: ab dem ersten Buchstaben, der kein Mal-Zeichen ist ("- 0,80x2,05 Tür")
  let ende = roh.length;
  for (let i = 0; i < roh.length; i++) {
    const c = roh[i];
    if (/[a-zäöüß]/i.test(c) && !(/[x×]/i.test(c) && /^\s*[\d(,.]/.test(roh.slice(i + 1)) && /[\d)\s]/.test(roh[i - 1] || ''))) { ende = i; break; }
  }
  const formel = roh.slice(0, ende), bem = roh.slice(ende).trim();
  const t = formel.replace(/\s+/g, '').replace(/[x×*·]/gi, '*').replace(/[−–]/g, '-').replace(/:/g, '/');
  let i = 0;
  const zahl = () => {
    const m = /^\d+(?:[.,]\d*)?|^[.,]\d+/.exec(t.slice(i));
    if (!m) throw new Error('Zahl erwartet');
    i += m[0].length;
    return { w: parseFloat(m[0].replace(',', '.')), ganz: /^\d+$/.test(m[0]) };
  };
  const faktor = () => {
    if (t[i] === '-') { i++; const f = faktor(); return { ...f, w: -f.w, minus: !f.minus }; }
    if (t[i] === '+') { i++; return faktor(); }
    if (t[i] === '(') { i++; const s = summe(); if (t[i] !== ')') throw new Error(') fehlt'); i++; return { w: s.w, s: s.terme }; }
    return zahl();
  };
  const produkt = () => {
    const fs = [faktor()];
    let w = fs[0].w, geteilt = false;
    while (t[i] === '*' || t[i] === '/') {
      const op = t[i++], f = faktor();
      if (op === '*') { w *= f.w; fs.push(f); } else { w /= f.w; geteilt = true; }
    }
    return { w, fs, geteilt };
  };
  const summe = () => {
    const terme = [produkt()];
    let w = terme[0].w;
    while (t[i] === '+' || t[i] === '-') {
      const op = t[i++], p = produkt();
      if (op === '-') { p.w = -p.w; p.neg = true; }
      w += p.w; terme.push(p);
    }
    return { w, terme };
  };
  try {
    if (!t) throw new Error('leer');
    const s = summe();
    if (i < t.length) throw new Error('unerwartet: ' + t[i]);
    if (!isFinite(s.w)) throw new Error('ungültig');
    return { wert: rund(s.w), lfm: rund(summeVon(s.terme, seite)), laenge: rund(summeVon(s.terme, laenge)), masse: masseVon(s.terme), bem };
  } catch { return { wert: 0, lfm: 0, laenge: 0, bem, fehler: true }; }
}
// Länge je Summand, vorzeichenrichtig. Steckt die Fläche in einer Klammer, z. B. (1,20x0,20) oder
// 2x(1,20x0,20+0,80x0,20), wird in der Klammer gemessen und mit dem Rest malgenommen.
function summeVon(terme, messe) {
  return terme.reduce((a, p) => {
    const innen = p.fs.find(f => f.s?.some(q => q.fs.length > 1 || q.fs[0].s));
    if (!innen) return a + Math.sign(p.w) * messe(p.fs);
    const rest = p.fs.filter(f => f !== innen).reduce((m, f) => m * f.w, 1);
    return a + (p.neg ? -1 : 1) * (innen.minus ? -1 : 1) * rest * summeVon(innen.s, messe);
  }, 0);
}
// Ablage: zwei Maße bleiben Länge und Tiefe, weitere ganze Zahlen sind Stückzahlen (2x1,20x0,20 → 2 x 1,20)
function seite(fs) {
  const masse = [...fs]; let stueck = 1;
  while (masse.length > 2) { const i = masse.findIndex(f => f.ganz); if (i < 0) break; stueck *= Math.abs(masse.splice(i, 1)[0].w); }
  return stueck * Math.max(...masse.map(f => Math.abs(f.w)));
}
// Fensterbank: ganze Zahlen sind Stückzahlen, vom Rest zählt das längste Maß (3x1,20 → 3,60; 1,20x0,25 → 1,20)
function laenge(fs) {
  const masse = fs.filter(f => !f.ganz), stueck = fs.filter(f => f.ganz).reduce((m, f) => m * Math.abs(f.w), 1);
  return masse.length ? stueck * Math.max(...masse.map(f => Math.abs(f.w))) : stueck;
}
// Einfache Zeile "Stück x Maß x Maß" zerlegen: { stueck, dims: [{ w, n (Anzahl Summanden) }], neg }, sonst null
function masseVon(terme) {
  if (terme.length !== 1 || terme[0].geteilt) return null;
  const p = terme[0];
  if (p.fs.length === 1 && p.fs[0].s?.length === 1) { const m = masseVon(p.fs[0].s); return m && { ...m, neg: p.w < 0 }; }
  if (p.fs.some(f => f.s?.some(q => q.fs.length > 1 || q.fs[0].s || q.geteilt))) return null;
  const masse = [...p.fs]; let stueck = 1;
  while (masse.length > 2) { const i = masse.findIndex(f => f.ganz); if (i < 0) return null; stueck *= Math.abs(masse.splice(i, 1)[0].w); }
  return { stueck, dims: masse.map(f => ({ w: Math.abs(f.w), n: f.s ? f.s.filter(q => !q.neg).length : 1 })), neg: p.w < 0 };
}

// ---------- Maß bis Mauerwerk (nur wenn VOB vereinbart, a.vob.an) ----------
// DIN 18352: gemessen wird bis zum angrenzenden, ungeputzten, nicht bekleideten Bauteil. Zuschlag je Wandseite = was beim
// Messen schon auf der Wand war (r.wandArt). z.ws = [Wandseiten am ersten Maß, am zweiten Maß]. An Wänden nur in der Länge,
// nicht in der Höhe. Vorgabe ist die gemessene Fläche.
export const VOB_VORGABE = { an: false, putz: 1.5, kleber: 0.4, fliese: 0.8 };
const VOB_POS = { wand: [true, false], boden: [true, true], flur: [true, true], podest: [true, true] };
export const WANDART = {
  fliese: { name: 'Fliese auf Putz', teile: ['putz', 'kleber', 'fliese'] },
  trocken: { name: 'Fliese auf Trockenbau', teile: ['kleber', 'fliese'] },
  putz: { name: 'nur Putz', teile: ['putz'] },
  roh: { name: 'Rohbau / ohne Putz', teile: [] },
};
const TEIL = { putz: 'Putz', kleber: 'Kleber', fliese: 'Fliese' };
const wandArtVon = r => WANDART[r.wandArt] ? r.wandArt : r.typ === 'bad' || r.typ === 'wc' ? 'fliese' : 'putz';
export const zuschlagCm = (r, vob) => vob?.an ? Math.round(WANDART[wandArtVon(r)].teile.reduce((s, k) => s + (+vob[k] || 0), 0) * 10) / 10 : 0;
const cm = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const m3 = v => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

// Zeile mit allem: { ...rechneZeile, zu (Zuschlag m²), zuText, wandWahl (Wandseiten wählbar), ws, tipp }
export function zeileVoll(r, k, z, vob) {
  const e = { ...rechneZeile(k, z.t), zu: 0 };
  if (!vob?.an || e.leer || e.fehler || !e.masse) return e;
  const { stueck, dims, neg } = e.masse;
  if (neg) {
    if (POS[k].einheit === 'm²' && dims.length === 2 && dims[0].w * dims[1].w <= 0.1 + 1e-9) e.tipp = 'VOB: bis 0,1 m² kein Abzug nötig';
    if (k === 'sockel' && dims.length === 1 && dims[0].w <= 1) e.tipp = 'VOB: Unterbrechung bis 1 m, kein Abzug nötig';
    return e;
  }
  const wo = VOB_POS[k], d = zuschlagCm(r, vob);
  if (!wo || dims.length !== 2 || z.m === 'ablage') return e;
  e.wandWahl = true;
  e.ws = dims.map((x, i) => wo[i] ? Math.min(z.ws?.[i] || 0, 2 * x.n) : 0);
  if (!d || !(e.ws[0] + e.ws[1])) return e;
  const [l, b] = dims.map((x, i) => x.w + e.ws[i] * d / 100);
  e.zu = rund(rund(stueck * l * b) - e.wert);
  e.zuText = `bis Mauerwerk ${stueck > 1 ? stueck + 'x' : ''}${m3(l)}x${m3(b)}  (${e.ws[0] + e.ws[1]} Wandseiten je ${cm(d)} cm)`.replace('1 Wandseiten je', '1 Wandseite,');
  return e;
}
const vobText = vob => `Abrechnung nach VOB/C DIN 18352, Maße bis zum Mauerwerk. Putz ${cm(vob.putz)} cm, Kleber ${cm(vob.kleber)} cm, Fliese ${cm(vob.fliese)} cm.`;
const wandText = (r, vob) => `Wände: ${WANDART[wandArtVon(r)].name}, Zuschlag ${cm(zuschlagCm(r, vob))} cm je Wandseite`;

// Ergebnis einer Zeile in der Einheit ihrer Position
export function rechneZeile(k, t) { const e = rechne(t); return POS[k].laenge ? { ...e, wert: e.laenge } : e; }
const rund = v => Math.round((v + Number.EPSILON) * 100) / 100;
export const zahl = v => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mitEinheit = (v, e) => e === 'Stk' ? `${v} Stk` : `${zahl(v)} ${e}`;

export function raumWerte(r, vob) {
  const typ = TYPEN[r.typ] || TYPEN.bad;
  const w = {}, gemessen = {};
  for (const k of posVon(r)) {
    const es = (r.zeilen[k] || []).map(z => zeileVoll(r, k, z, vob));
    gemessen[k] = rund(es.reduce((a, e) => a + e.wert, 0));
    w[k] = rund(gemessen[k] + es.reduce((a, e) => a + e.zu, 0));
  }
  const wand = r.zeilen.wand || [];
  if (typ.pos.includes('wand')) w.ablage = rund(wand.filter(z => z.m === 'ablage').reduce((a, z) => a + rechne(z.t).lfm, 0));
  if (typ.voranstrich) {
    w.voranstrichAuto = rund(gemessen.wand + gemessen.boden);
    w.voranstrich = r.fest?.voranstrich ?? w.voranstrichAuto;
  }
  if (typ.abdichtung) {
    const nass = rund(wand.filter(z => z.m === 'dusche' || z.m === 'wanne').reduce((a, z) => a + rechne(z.t).wert, 0));
    w.abdichtungAuto = rund(nass + gemessen.boden);
    w.abdichtung = r.fest?.abdichtung ?? w.abdichtungAuto;
  }
  for (const k of typ.stk) w[k] = r.stk?.[k] || 0;
  return w;
}

// Zusammenfassung in Rechnungs-Reihenfolge: [schluessel, name, wert, einheit, auto?]
export function zusammenfassung(r, vob) {
  const ohne = vob?.an ? ', ohne Zuschlag' : '';
  const w = raumWerte(r, vob), typ = TYPEN[r.typ] || TYPEN.bad;
  const da = k => k in w;
  return [
    ['voranstrich', 'Voranstrich Haftgrund', w.voranstrich, 'm²', r.fest?.voranstrich == null ? 'automatisch = Wand + Boden' + ohne : 'von Hand festgelegt'],
    ['abdichtung', 'Abdichtung Nassbereich', w.abdichtung, 'm²', r.fest?.abdichtung == null ? 'automatisch = Dusche + Wanne + Boden' + ohne : 'von Hand festgelegt'],
    ['dichtband', 'Dichtband', w.dichtband, 'lfm'],
    ['dichtecken', 'Dichtecken', w.dichtecken, 'Stk'],
    ['manschetten', 'Dichtmanschetten', w.manschetten, 'Stk'],
    ['tritt', 'Trittstufen', w.tritt, 'lfm'],
    ['setz', 'Setzstufen', w.setz, 'lfm'],
    ['stufen', 'Stufen', w.stufen, 'Stk'],
    ['treppensockel', 'Treppensockel (gestuft)', w.treppensockel, 'lfm'],
    ['podest', 'Zwischenpodest', w.podest, 'm²'],
    ['wand', 'Wandfliesen', w.wand, 'm²'],
    ['boden', 'Bodenfliesen', w.boden, 'm²'],
    ['sockel', 'Sockelleisten', w.sockel, 'lfm'],
    ['ablage', 'Ablagen', w.ablage, 'lfm'],
    ['fensterbank', 'Fensterbänke', w.fensterbank, 'lfm'],
    ['gehrung', 'Gehrung (Jolly)', w.gehrung, 'lfm'],
    ['schiene', 'Edelstahlschienen', w.schiene, 'lfm'],
    ['profil', 'Stufen- / Kantenprofile', w.profil, 'lfm'],
    ['silikon', 'Silikonfuge', w.silikon, 'lfm'],
    ['bohrloecher', r.psch ? 'Bohrlöcher (psch)' : 'Bohrlöcher', w.bohrloecher, 'Stk'],
  ].filter(([k]) => da(k) && (k !== 'voranstrich' || typ.voranstrich) && (k !== 'abdichtung' || typ.abdichtung));
}

// ---------- „In Rechnung übernommen“ ----------
// Gemerkt wird der übernommene Wert (r.uebernommen[position]). Ändert sich das Maß danach, passt er nicht mehr:
// der Haken ist weg und die Zeile zeigt, welcher Wert in der Rechnung steht.
export function hakenVon(r, k, v) {
  const alt = r.uebernommen?.[k];
  return { an: alt != null && alt === v, alt: alt != null && alt !== v ? alt : null };
}
export function standVon(r, vob) {
  const zeilen = zusammenfassung(r, vob).filter(([k, , v]) => v || r.uebernommen?.[k] != null);
  return { alle: zeilen.length, fertig: zeilen.filter(([k, , v]) => hakenVon(r, k, v).an).length };
}

// ---------- Bereiche: Wohnungen (Mehrfamilienhaus), Treppenhaus, ohne – alles optional ----------
// Raum: bereich 'whg' (mit whg + geschoss), 'treppe' (Treppenhaus), 'fenster' (Innenfensterbänke) oder '' (ohne)
export const bereichVon = r => r.bereich ?? ((r.whg || '').trim() ? 'whg' : r.typ === 'treppe' ? 'treppe' : '');
const whgKey = r => bereichVon(r) === 'whg' ? `W|${(r.whg || '').trim()}|${(r.geschoss || '').trim()}` : bereichVon(r) === 'treppe' ? 'T|' : bereichVon(r) === 'fenster' ? 'F|' : 'O|';
export function whgName(r) {
  if (bereichVon(r) === 'treppe') return 'Treppenhaus';
  if (bereichVon(r) === 'fenster') return 'Innenfensterbänke';
  if (bereichVon(r) !== 'whg') return '';
  const w = (r.whg || '').trim(), g = (r.geschoss || '').trim();
  return [w ? (/^\d+$/.test(w) ? 'Wohnung ' + w : w) : 'Wohnung', g].filter(Boolean).join(' · ');
}
export const mitWohnungen = a => a.raeume.some(r => bereichVon(r));
// Wohnungen nach Nummer (1, 2, 2a, 10 – auch in „WE 2a“), ohne Nummer danach nach Name, dann nach Geschoss
const stelle = g => { const i = GESCHOSSE.indexOf((g || '').trim()); return i < 0 ? GESCHOSSE.length : i; };
function vergleicheWhg(x, y) {
  const a = x.raeume[0], b = y.raeume[0], nr = r => { const m = /\d+/.exec(r.whg || ''); return m ? +m[0] : Infinity; };
  const na = nr(a), nb = nr(b);
  if (na !== nb) return na < nb ? -1 : 1;
  return (a.whg || '').localeCompare(b.whg || '', 'de', { numeric: true }) || stelle(a.geschoss) - stelle(b.geschoss) || (a.geschoss || '').localeCompare(b.geschoss || '', 'de', { numeric: true });
}
// Räume nach Bereich gruppiert, immer in dieser Reihenfolge: Wohnungen, Treppenhaus, Innenfensterbänke, ohne
export function gruppen(a) {
  const m = new Map();
  for (const r of a.raeume) { const k = whgKey(r); if (!m.has(k)) m.set(k, { key: k, name: whgName(r), raeume: [], art: k[0] }); m.get(k).raeume.push(r); }
  const g = [...m.values()];
  return [...g.filter(x => x.art === 'W').sort(vergleicheWhg), ...['T', 'F', 'O'].flatMap(art => g.filter(x => x.art === art))];
}
// Namensvorschlag aus Raumart, Bereich und Geschoss
export function nameVorschlag(r) {
  const gs = (r.geschoss || '').trim(), bis = (r.bis || '').trim();
  if (r.typ === 'treppe') return 'Treppe' + (gs || bis ? ` ${gs || '…'} → ${bis || '…'}` : '');
  if (r.typ === 'bad') return 'Bad';
  if (r.typ === 'wc') return 'Gäste-WC';
  if (r.typ === 'fenster') return 'Fensterbänke' + (gs ? ' ' + gs : '');
  return 'Flur' + (bereichVon(r) !== 'whg' && gs ? ' ' + gs : '');
}

export function gesamt(a, raeume = a.raeume) {
  const m = new Map();
  for (const r of raeume) for (const [k, n, v, e] of zusammenfassung(r, a.vob)) {
    const name = k === 'bohrloecher' ? 'Bohrlöcher' : n;
    const alt = m.get(k) || { name, v: 0, e };
    alt.v = e === 'Stk' ? alt.v + v : rund(alt.v + v);
    m.set(k, alt);
  }
  return [...m.values()].filter(x => x.v);
}

const hatZuschlag = (r, vob) => vob?.an && posVon(r).some(k => (r.zeilen[k] || []).some(z => zeileVoll(r, k, z, vob).zu));

// Für die Suche: [{ r: Raum-ID, t: Text }], je ausgefüllter Zeile einer
export function suchTexte(a) {
  return (a?.raeume || []).flatMap(r => {
    const wo = [whgName(r), r.name].filter(Boolean).join(' · ');
    const zeilen = Object.keys(POS).flatMap(k => (r.zeilen?.[k] || []).filter(z => z.t.trim()).map(z => `${POS[k].name}: ${z.t.trim()}${z.m ? ' ' + MARKEN[z.m] : ''}`));
    return [...zeilen, r.sonstiges?.trim()].filter(Boolean).map(t => ({ r: r.id, t: `${wo} · ${t}` })).concat(zeilen.length || r.sonstiges?.trim() ? [] : [{ r: r.id, t: wo }]);
  });
}

// ---------- Als Text (zum Kopieren in die Rechnung) ----------
export function alsText(titel, ort, a) {
  const z = [`${titel}${ort ? ' – ' + ort : ''}`, ''];
  if (a.vob?.an) z.push(vobText(a.vob), '');
  const mw = mitWohnungen(a);
  for (const gr of gruppen(a)) {
  if (mw) z.push('=== ' + (gr.name || 'Ohne Zuordnung') + ' ===', '');
  for (const r of gr.raeume) {
    z.push(r.name);
    if (hatZuschlag(r, a.vob)) z.push('  ' + wandText(r, a.vob));
    for (const k of posVon(r)) {
      const zeilen = (r.zeilen[k] || []).filter(x => x.t.trim());
      if (!zeilen.length) continue;
      z.push(`  ${POS[k].name}: ${mitEinheit(raumWerte(r, a.vob)[k], POS[k].einheit)}`);
      for (const x of zeilen) { const e = zeileVoll(r, k, x, a.vob); z.push(`    ${x.t.trim()}${x.m ? ' [' + MARKEN[x.m] + (x.m === 'ablage' ? ' ' + zahl(e.lfm) + ' lfm' : '') + ']' : ''} = ${e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit)}`); if (e.zu) z.push(`      ${e.zuText} = +${mitEinheit(e.zu, POS[k].einheit)}`); }
    }
    z.push('  Zusammenfassung:');
    for (const [, n, v, e] of zusammenfassung(r, a.vob)) if (v) z.push(`    ${n}: ${mitEinheit(v, e)}`);
    if (r.sonstiges.trim()) z.push('  Sonstiges: ' + r.sonstiges.trim());
    z.push('');
  }
  if (mw && gr.name) { z.push('Summe ' + gr.name); for (const g of gesamt(a, gr.raeume)) z.push(`  ${g.name}: ${mitEinheit(g.v, g.e)}`); z.push(''); }
  }
  if (a.raeume.length > 1) { z.push(mw ? 'Gesamt Haus' : 'Gesamt alle Räume'); for (const g of gesamt(a)) z.push(`  ${g.name}: ${mitEinheit(g.v, g.e)}`); }
  return z.join('\n');
}

// ---------- Seiten zeichnen (PDF und Vorschaubild), A4 bei 200 dpi ----------
export const SB = 1654, SH = 2339, RAND = 130;
let logo = null;
export function ladeLogo() {
  if (logo) return logo;
  logo = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = new URL('../icons/logo-walz.svg', import.meta.url).href; });
  return logo;
}
export async function seiten(titel, ort, a, { breite = SB, nurErste = false } = {}) {
  const bild = await ladeLogo();
  const k = breite / SB, out = [];
  let c, ctx, y;
  const neueSeite = () => {
    c = document.createElement('canvas'); c.width = Math.round(SB * k); c.height = Math.round(SH * k);
    ctx = c.getContext('2d'); ctx.scale(k, k);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SB, SH);
    if (bild) ctx.drawImage(bild, SB - RAND - 300, 90, 300, 300 * 248 / 851);
    ctx.fillStyle = '#222'; ctx.font = '600 50px system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(titel, RAND, 150);
    ctx.font = '30px system-ui, sans-serif'; ctx.fillStyle = '#666';
    ctx.fillText(ort || '', RAND, 200);
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(RAND, 240); ctx.lineTo(SB - RAND, 240); ctx.stroke();
    y = 310; out.push(c);
  };
  const platz = h => { if (y + h > SH - 140) { if (nurErste) throw 'voll'; neueSeite(); } };
  const zeile = (links, rechts, { font = '30px system-ui, sans-serif', farbe = '#222', einzug = 0, h = 46, mono = false } = {}) => {
    platz(h);
    ctx.font = mono ? '28px ui-monospace, Menlo, Consolas, monospace' : font; ctx.fillStyle = farbe;
    ctx.fillText(kuerze(ctx, links, SB - 2 * RAND - einzug - 260), RAND + einzug, y);
    if (rechts) { ctx.textAlign = 'right'; ctx.fillText(rechts, SB - RAND, y); ctx.textAlign = 'left'; }
    y += h;
  };
  const linie = () => { ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(RAND, y - 30); ctx.lineTo(SB - RAND, y - 30); ctx.stroke(); };
  neueSeite();
  try {
    const mw = mitWohnungen(a);
    if (a.vob?.an) { for (const t of umbrechen(ctx, vobText(a.vob), SB - 2 * RAND - 280, '26px system-ui, sans-serif')) zeile(t, '', { font: '26px system-ui, sans-serif', farbe: '#666', h: 38 }); y += 24; }
    for (const gr of gruppen(a)) {
    if (mw) {
      platz(260); y += 10;
      ctx.fillStyle = '#f3ede3'; ctx.fillRect(RAND, y - 52, SB - 2 * RAND, 74); ctx.fillStyle = '#e09f3e'; ctx.fillRect(RAND, y - 52, 10, 74);
      zeile('   ' + (gr.name || 'Ohne Zuordnung'), '', { font: '700 40px system-ui, sans-serif', h: 80 });
    }
    for (const r of gr.raeume) {
      platz(200);
      zeile(r.name, '', { font: '600 40px system-ui, sans-serif', h: 66 });
      if (hatZuschlag(r, a.vob)) zeile(wandText(r, a.vob), '', { font: '26px system-ui, sans-serif', farbe: '#666', h: 46 });
      for (const kk of posVon(r)) {
        const zs = (r.zeilen[kk] || []).filter(x => x.t.trim());
        if (!zs.length) continue;
        zeile(POS[kk].name, mitEinheit(raumWerte(r, a.vob)[kk], POS[kk].einheit), { font: '600 30px system-ui, sans-serif' });
        for (const x of zs) {
          const e = zeileVoll(r, kk, x, a.vob);
          const marke = x.m ? `   [${MARKEN[x.m]}${x.m === 'ablage' ? ' ' + zahl(e.lfm) + ' lfm' : ''}]` : '';
          zeile(x.t.trim() + marke, e.fehler ? '?' : mitEinheit(e.wert, POS[kk].einheit), { mono: true, einzug: 30, farbe: e.wert < 0 ? '#b3261e' : '#333', h: 42 });
          if (e.zu) zeile(e.zuText, '+' + mitEinheit(e.zu, POS[kk].einheit), { font: '26px system-ui, sans-serif', einzug: 60, farbe: '#666', h: 40 });
        }
        y += 8;
      }
      if (r.sonstiges.trim()) {
        zeile('Sonstiges', '', { font: '600 30px system-ui, sans-serif' });
        for (const t of umbrechen(ctx, r.sonstiges.trim(), SB - 2 * RAND - 30, '28px system-ui, sans-serif')) zeile(t, '', { einzug: 30, font: '28px system-ui, sans-serif', h: 40 });
      }
      platz(120); y += 10; linie();
      zeile('Zusammenfassung ' + r.name, '', { font: '600 32px system-ui, sans-serif' });
      for (const [, n, v, e] of zusammenfassung(r, a.vob)) if (v) zeile(n, mitEinheit(v, e), { einzug: 30, h: 42 });
      y += 40;
    }
    if (mw && gr.name) {
      platz(140); linie();
      zeile('Summe ' + gr.name, '', { font: '700 34px system-ui, sans-serif', h: 56 });
      for (const g of gesamt(a, gr.raeume)) zeile(g.name, mitEinheit(g.v, g.e), { einzug: 30, font: '600 30px system-ui, sans-serif' });
      y += 40;
    }
    }
    if (a.raeume.length > 1) {
      platz(160); linie();
      zeile(mw ? 'Gesamt Haus' : 'Gesamt alle Räume', '', { font: '600 40px system-ui, sans-serif', h: 66 });
      for (const g of gesamt(a)) zeile(g.name, mitEinheit(g.v, g.e), { einzug: 30, font: '600 30px system-ui, sans-serif' });
    }
  } catch (e) { if (e !== 'voll') throw e; }
  out.forEach((s, i) => { const x = s.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.font = '24px system-ui, sans-serif'; x.fillStyle = '#999'; x.textAlign = 'right'; x.fillText(`Seite ${i + 1} von ${out.length}`, SB - RAND, SH - 70); });
  return out;
}
export function kuerze(ctx, t, max) {
  if (ctx.measureText(t).width <= max) return t;
  while (t.length > 3 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
export function umbrechen(ctx, text, max, font) {
  ctx.font = font;
  const out = [];
  for (const absatz of text.split('\n')) {
    let z = '';
    for (const w of absatz.split(' ')) { const n = z ? z + ' ' + w : w; if (ctx.measureText(n).width > max && z) { out.push(z); z = w; } else z = n; }
    out.push(z);
  }
  return out;
}

// ---------- Ansicht ----------
export const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  korb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  teilen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v7.5h14V12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mehr: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>',
};

export function oeffneAufmass(root, { note, ordnerName, ort, onBack, onTitle, onChange, onExport, onDelete, startRaum }) {
  const a = structuredClone(note.aufmass || neuesAufmass());
  for (const r of a.raeume) { r.zeilen ||= {}; for (const k of Object.keys(POS)) if (!r.zeilen[k]?.length) r.zeilen[k] = [leereZeile()]; r.stk ||= {}; r.fest ||= {}; r.sonstiges ??= ''; }
  let aktiv = a.raeume.some(r => r.id === startRaum) ? startRaum : gruppen(a)[0]?.raeume[0]?.id, offenesFeld = null;
  const touch = matchMedia('(pointer: coarse)').matches;

  root.innerHTML = `<div class="am">
    <div class="ed-bar am-bar">
      <div class="grp grp-titel">
        <button class="ed-back" data-a="back" title="Zurück">${ICON.back}<span>${esc(ordnerName)}</span></button>
        <input class="ed-title" value="${esc(note.title)}" aria-label="Titel" maxlength="120" enterkeyhint="done">
      </div>
      <div class="grp">
        <button class="txt" data-a="kopieren" title="Als Text kopieren (für die Rechnung)">Text kopieren</button>
        <button data-a="export" title="PDF für die Rechnung" aria-label="PDF für die Rechnung">${ICON.teilen}</button>
        <button data-a="loeschen" class="gefahr" title="Aufmaß löschen (Papierkorb)" aria-label="Aufmaß löschen">${ICON.korb}</button>
      </div>
    </div>
    <div class="am-body">
      <aside class="am-raeume" aria-label="Räume"></aside>
      <section class="am-main"></section>
      <aside class="am-sum" aria-label="Zusammenfassung"></aside>
    </div>
    <div class="am-pad" hidden>
      ${['7', '8', '9', '(', ')', '⌫', '4', '5', '6', 'x', '+', '−', '1', '2', '3', '0', ',', 'Zeile +'].map(t => `<button data-t="${t}" class="${/\d/.test(t) ? '' : 'op'}">${t}</button>`).join('')}
      <button data-t="fertig" class="ok">Fertig</button>
    </div>
  </div>`;
  const $ = s => root.querySelector(s);
  const titel = $('.ed-title'), raeumeEl = $('.am-raeume'), mainEl = $('.am-main'), sumEl = $('.am-sum'), pad = $('.am-pad');
  const raum = () => a.raeume.find(r => r.id === aktiv) || a.raeume[0];

  let uhr = 0;
  const speichern = () => { clearTimeout(uhr); uhr = setTimeout(() => { uhr = 0; onChange(structuredClone(a)); }, 400); };
  const jetztSpeichern = async () => { if (uhr) { clearTimeout(uhr); uhr = 0; await onChange(structuredClone(a)); } };

  function zeichneRaeume() {
    const raumHtml = r => {
      const w = raumWerte(r, a.vob);
      const info = 'wand' in w ? `${zahl(w.wand)} m² Wand` : r.typ === 'treppe' ? `${w.stufen || 0} Stufen${w.podest ? ' · ' + zahl(w.podest) + ' m² Podest' : ''}` : r.typ === 'fenster' ? `${zahl(w.fensterbank)} lfm` : `${zahl(w.boden)} m²`;
      const st = standVon(r, a.vob), stand = !st.alle ? '' : st.fertig === st.alle ? '<span class="am-stand fertig" title="Alles in die Rechnung übernommen">✓ fertig</span>' : `<span class="am-stand" title="${st.fertig} von ${st.alle} in die Rechnung übernommen">${st.fertig} / ${st.alle}</span>`;
      return `<div class="am-r${r.id === aktiv ? ' aktiv' : ''}" data-raum="${r.id}"><button class="am-r-name" data-a="raum"><span class="am-ic" aria-hidden="true">${SYMBOL[r.typ] || ''}</span><span>${esc(r.name)}<small>${TYPEN[r.typ]?.name} · ${info}</small>${stand}</span></button><button class="am-r-mehr" data-a="raum-menue" aria-label="Aktionen für ${esc(r.name)}">${ICON.mehr}</button></div>`;
    };
    raeumeEl.innerHTML = '<h4>RÄUME</h4>' + (mitWohnungen(a)
      ? gruppen(a).map(g => `<div class="am-we${g.art === 'T' ? ' treppe' : g.art === 'F' ? ' fenster' : g.art === 'O' ? ' ohne' : ''}" data-whg="${esc(g.key)}"><span>${esc(g.name || 'Ohne Zuordnung')}</span>${g.art === 'W' ? `<button class="am-r-mehr" data-a="whg-menue" aria-label="Aktionen für ${esc(g.name)}">${ICON.mehr}</button>` : ''}</div>${g.raeume.map(raumHtml).join('')}`).join('')
      : a.raeume.map(raumHtml).join('')) + '<button class="am-neu" data-a="raum-neu">+ Raum</button>';
  }
  // Unter der Zeile (nur bei VOB): Wandseiten mit Zuschlag bzw. Hinweis bei kleinen Abzügen
  const vobHtml = (e, k) => e.tipp ? `<span class="am-vob-tipp">${e.tipp}</span>`
    : e.wandWahl ? `<button data-a="wandseiten">${e.ws[0] + e.ws[1] ? `${e.ws[0] + e.ws[1]} ${e.ws[0] + e.ws[1] === 1 ? 'Wandseite' : 'Wandseiten'}` : 'Wandseiten angeben'}</button>${e.zu ? `<span>bis Mauerwerk <b>+${mitEinheit(e.zu, POS[k].einheit)}</b></span>` : ''}` : '';
  const zeileHtml = (k, z) => {
    const e = zeileVoll(raum(), k, z, a.vob);
    const marke = POS[k].marken ? `<button class="am-marke${z.m ? ' an ' + z.m : ''}" data-a="marke" title="Markieren: Dusche, Wanne oder Ablage">${z.m ? esc(MARKEN[z.m]) + (z.m === 'ablage' ? ` <b>${zahl(e.lfm)} lfm</b>` : '') : 'markieren'}</button>` : '';
    return `<div class="am-z" data-z="${z.id}"><input class="am-f" value="${esc(z.t)}" ${touch ? 'inputmode="none"' : 'inputmode="decimal"'} autocomplete="off" spellcheck="false" placeholder="${POS[k].tipp || 'z. B. (1,45+3,23)x1,20'}" aria-label="${POS[k].name}">${marke}<span class="am-erg${e.fehler ? ' fehler' : ''}">${e.leer ? '' : e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit)}</span><button class="am-weg" data-a="zeile-weg" aria-label="Zeile entfernen">×</button><div class="am-vob">${vobHtml(e, k)}</div></div>`;
  };
  function zeichneMain() {
    const r = raum();
    const typ = TYPEN[r.typ];
    const w = raumWerte(r, a.vob);
    // Dichtecken und Manschetten stehen direkt unter dem Dichtband, die übrigen Zähler am Ende
    const beimBand = typ.stk.filter(k => k === 'dichtecken' || k === 'manschetten');
    const zaehler = ks => !ks.length ? '' : `<div class="am-pos am-stk">${ks.map(k => `<div class="am-zaehler" data-stk="${k}"><span>${STK[k]}</span><button data-a="minus" aria-label="weniger">−</button><b>${r.stk[k] || 0}</b><button data-a="plus" aria-label="mehr">+</button>${k === 'bohrloecher' ? `<label class="am-psch"><input type="checkbox" data-a="psch" ${r.psch ? 'checked' : ''}> psch</label>` : ''}</div>`).join('')}</div>`;
    const ber = bereichVon(r), gs = (r.geschoss || '').trim(), bis = (r.bis || '').trim();
    const chips = [`${SYMBOL[r.typ] || ''} ${TYPEN[r.typ].name}`, whgName(r),
      ber === 'whg' ? '' : r.typ === 'treppe' ? (gs || bis ? `${gs || '…'} → ${bis || '…'}` : '') : gs].filter(Boolean);
    mainEl.innerHTML = `<div class="am-kopf"><button class="am-raumname" data-a="bearbeiten" title="Raum bearbeiten">${esc(r.name)} <span>✎</span></button>
      ${chips.map(c => `<button class="am-chip" data-a="bearbeiten">${esc(c)}</button>`).join('')}
      <button class="am-chip" data-a="abrechnung">${a.vob?.an ? 'Abrechnung: VOB' : 'Abrechnung: gemessene Fläche'}</button>
      ${a.vob?.an && posVon(r).some(k => VOB_POS[k]) ? `<button class="am-chip" data-a="wandart">Wände: ${WANDART[wandArtVon(r)].name} · ${cm(zuschlagCm(r, a.vob))} cm</button>` : ''}</div>
      <p class="am-tipp">Eingabe wie auf Papier: <code>(1,45+3,23+1,45)x1,20</code> · Abzug mit Minus: <code>-0,80x2,05 Tür</code></p>
      ${posVon(r).map(k => `<div class="am-pos" data-pos="${k}"><div class="am-pos-kopf"><b>${POS[k].name}</b>${OPTIONAL.includes(k) ? `<button class="am-opt-weg" data-a="opt-weg" data-opt="${k}">entfernen</button>` : ''}<em>${mitEinheit(w[k], POS[k].einheit)}</em></div>
        ${r.zeilen[k].map(z => zeileHtml(k, z)).join('')}
        <button class="am-plus" data-a="zeile-neu">+ Zeile</button><button class="am-plus am-messen" data-a="messen">Messen</button></div>${k === 'dichtband' ? zaehler(beimBand) : ''}`).join('')}
      ${zaehler(typ.stk.filter(k => !beimBand.includes(k)))}
      ${OPTIONAL.filter(k => !posVon(r).includes(k)).map(k => `<button class="am-opt" data-a="opt-an" data-opt="${k}">+ ${POS[k].name}</button>`).join('')}
      <div class="am-pos"><div class="am-pos-kopf"><b>Sonstiges</b></div><textarea class="am-sonst" rows="3" placeholder="z. B. bodengleiche Dusche mit Gefälleestrich, Duschmaß 1,40 x 1,00 m, Zusatzarbeiten …">${esc(r.sonstiges)}</textarea></div>`;
  }
  function zeichneSumme() {
    const r = raum();
    const gr = mitWohnungen(a) && bereichVon(r) ? gruppen(a).find(g => g.key === whgKey(r)) : null;
    const st = standVon(r, a.vob), voll = st.alle > 0 && st.fertig === st.alle;
    sumEl.innerHTML = `<h4>ZUSAMMENFASSUNG ${esc(r.name.toUpperCase())}${whgName(r) ? ' (' + esc(whgName(r).toUpperCase()) + ')' : ''}</h4>` +
      (st.alle ? `<div class="am-rechnung"><span>${st.fertig} von ${st.alle} in Rechnung</span><button data-a="haken-alle">${voll ? 'Haken entfernen' : 'alle abhaken'}</button><i style="--anteil:${Math.round(100 * st.fertig / st.alle)}%"></i></div>` : '') +
      zusammenfassung(r, a.vob).map(([k, n, v, e, hinweis]) => {
        const h = hakenVon(r, k, v), zaehlt = v || h.alt != null;
        const haken = zaehlt ? `<button class="am-haken" data-a="haken" data-k="${k}" role="checkbox" aria-checked="${h.an}" aria-label="${esc(n)} in Rechnung übernommen" title="In Rechnung übernommen"></button>` : '<i class="am-haken-leer"></i>';
        return `<div class="am-s mit-haken${hinweis ? ' auto' : ''}${h.an ? ' erledigt' : ''}" ${hinweis ? `data-a="fest" data-fest="${k}" role="button" tabindex="0" title="Wert von Hand festlegen"` : ''}>${haken}<span>${n}</span><b>${v ? mitEinheit(v, e) : '–'}</b>${h.alt != null ? `<small class="am-alt">geändert, in Rechnung: ${mitEinheit(h.alt, e)}</small>` : ''}${hinweis ? `<small>${hinweis}</small>` : ''}</div>`;
      }).join('') +
      (gr ? `<h4 class="am-ges am-we-sum">SUMME ${esc(gr.name.toUpperCase())}</h4>` + gesamt(a, gr.raeume).map(g => `<div class="am-s"><span>${g.name}</span><b>${mitEinheit(g.v, g.e)}</b></div>`).join('') : '') +
      (a.raeume.length > 1 ? `<h4 class="am-ges">${mitWohnungen(a) ? 'GESAMT HAUS' : 'GESAMT ALLE RÄUME'}</h4>` + (gesamt(a).map(g => `<div class="am-s"><span>${g.name}</span><b>${mitEinheit(g.v, g.e)}</b></div>`).join('') || '<p class="am-leer">noch nichts eingetragen</p>') : '');
  }
  function aktualisiereWerte() { // beim Tippen: nur Zahlen neu, Eingabefelder bleiben
    const r = raum(), w = raumWerte(r, a.vob);
    for (const posEl of mainEl.querySelectorAll('[data-pos]')) {
      const k = posEl.dataset.pos;
      posEl.querySelector('.am-pos-kopf em').textContent = mitEinheit(w[k], POS[k].einheit);
      for (const zEl of posEl.querySelectorAll('[data-z]')) {
        const z = r.zeilen[k].find(x => x.id === zEl.dataset.z); if (!z) continue;
        const e = zeileVoll(r, k, z, a.vob), erg = zEl.querySelector('.am-erg');
        erg.textContent = e.leer ? '' : e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit);
        erg.classList.toggle('fehler', !!e.fehler);
        const vobEl = zEl.querySelector('.am-vob'), vh = vobHtml(e, k); if (vobEl.innerHTML !== vh) vobEl.innerHTML = vh;
        const m = zEl.querySelector('.am-marke b'); if (m) m.textContent = zahl(e.lfm) + ' lfm';
      }
    }
    zeichneSumme(); zeichneRaeume();
  }
  const alles = () => { zeichneRaeume(); zeichneMain(); zeichneSumme(); };
  alles();

  // ---------- Dialog „Raum bearbeiten“ (auch für „+ Raum“) ----------
  // Was (Raumart) → Wo (Wohnung / Treppenhaus / ohne) → Geschoss (beim Treppenlauf: von → bis) → Name (Vorschlag).
  function raumDialog(r, neu) {
    const st = { typ: r.typ, bereich: bereichVon(r), whg: r.whg || '', geschoss: r.geschoss || '', bis: r.bis || '', name: r.name, nameFest: !!r.nameFest };
    if (neu || !st.name) st.nameFest = false;
    else if (!('nameFest' in r)) st.nameFest = st.name !== nameVorschlag({ ...r, bereich: st.bereich });
    const wohnungen = gruppen({ raeume: a.raeume.filter(x => x !== r) }).filter(g => g.art === 'W').map(g => ({ whg: g.raeume[0].whg || '', geschoss: g.raeume[0].geschoss || '', name: g.name }));
    const naechsteNr = () => { const n = wohnungen.map(w => +w.whg).filter(x => x > 0); return n.length ? String(Math.max(...n) + 1) : '1'; };
    let whgNeu = st.bereich === 'whg' && !wohnungen.some(w => w.whg === st.whg && w.geschoss === st.geschoss);
    return new Promise(res => {
      const d = document.createElement('dialog');
      d.className = 'dlg am-dlg';
      document.body.append(d);
      const chip = (dt, v, t, an) => `<button type="button" class="am-c${an ? ' an' : ''}" data-dt="${dt}" data-v="${esc(v)}">${esc(t)}</button>`;
      const geschossZeile = (dt, wert) => `<div class="am-crow">${GESCHOSSE.map(g => chip(dt, g, g, wert === g)).join('')}<input class="am-dlg-frei" data-frei="${dt}" value="${esc(GESCHOSSE.includes(wert) ? '' : wert)}" placeholder="anderes" maxlength="20"></div>`;
      const zeichne = () => {
        if (!st.nameFest) st.name = nameVorschlag(st);
        const t = st.typ === 'treppe';
        d.innerHTML = `<form method="dialog"><h2>${neu ? 'Neuer Raum' : 'Raum bearbeiten'}</h2>
          <div class="am-lab">WAS WIRD AUFGEMESSEN?</div>
          <div class="am-crow">${Object.entries(TYPEN).map(([k, x]) => chip('typ', k, `${SYMBOL[k]} ${x.name}`, st.typ === k)).join('')}</div>
          <div class="am-lab">WO? (BEREICH)</div>
          <div class="am-crow">${st.typ === 'fenster' ? chip('bereich', 'fenster', 'Innenfensterbänke', true) + '<span class="am-dlg-tipp">Alle Fensterbänke außerhalb von Bad und WC zusammen</span>' : wohnungen.map(w => chip('whg', `${w.whg}|${w.geschoss}`, w.name, st.bereich === 'whg' && !whgNeu && w.whg === st.whg && w.geschoss === st.geschoss)).join('')
            + chip('bereich', 'treppe', 'Treppenhaus', st.bereich === 'treppe') + chip('bereich', 'neu', '+ neue Wohnung', st.bereich === 'whg' && whgNeu) + chip('bereich', '', 'ohne', !st.bereich)}</div>
          ${st.bereich === 'whg' && whgNeu ? `<div class="am-lab">WOHNUNG: NUMMER</div><input class="am-dlg-whg" value="${esc(st.whg)}" placeholder="z. B. 3 oder WE 3" maxlength="20">` : ''}
          ${st.bereich === 'whg' && !whgNeu ? '' : t
            ? `<div class="am-lab">TREPPENLAUF VON</div>${geschossZeile('gs', st.geschoss)}<div class="am-lab">BIS</div>${geschossZeile('bis', st.bis)}`
            : `<div class="am-lab">GESCHOSS${st.bereich === 'whg' ? ' DER WOHNUNG' : ' (OPTIONAL)'}</div>${geschossZeile('gs', st.geschoss)}`}
          <div class="am-lab">NAME</div>
          ${st.typ === 'raum' ? `<div class="am-crow klein">${NAMEN.map(n => chip('name', n + (st.bereich !== 'whg' && st.geschoss ? ' ' + st.geschoss : ''), n, false)).join('')}</div>` : ''}
          <input class="am-dlg-name" value="${esc(st.name)}" maxlength="60" required>
          <p class="am-dlg-tipp">${st.nameFest ? 'Eigener Name – bleibt beim Umstellen erhalten.' : 'Wird automatisch vorgeschlagen, kann überschrieben werden.'}</p>
          <div class="dlg-knoepfe"><button type="button" data-x="abbrechen">Abbrechen</button><button class="primaer">${neu ? 'Anlegen' : 'Übernehmen'}</button></div></form>`;
      };
      zeichne();
      let fertig = false;
      const zu = ok => { if (fertig) return; fertig = true; d.close(); d.remove(); res(ok); };
      d.addEventListener('click', e => {
        if (e.target === d) return zu(false);
        if (e.target.closest('[data-x=abbrechen]')) return zu(false);
        const c = e.target.closest('[data-dt]'); if (!c) return;
        const v = c.dataset.v;
        if (c.dataset.dt === 'typ') { if (v === 'treppe' && st.typ !== 'treppe') { if (st.bereich === 'whg') st.geschoss = ''; st.bereich = 'treppe'; whgNeu = false; }
          if (v === 'fenster' && st.bereich !== 'fenster') { if (st.bereich === 'whg') st.geschoss = ''; st.bereich = 'fenster'; whgNeu = false; } // immer gesammelt als eigenes Aufmaß
          if (v !== 'fenster' && st.bereich === 'fenster') st.bereich = '';
          st.typ = v;
        }
        if (c.dataset.dt === 'whg') { const [w, g] = v.split('|'); st.bereich = 'whg'; whgNeu = false; st.whg = w; st.geschoss = g; }
        if (c.dataset.dt === 'bereich') {
          if (v === 'neu') { st.bereich = 'whg'; whgNeu = true; st.whg = naechsteNr(); st.geschoss = ''; }
          else { if (st.bereich === 'whg') st.geschoss = ''; st.bereich = v; whgNeu = false; }
        }
        if (c.dataset.dt === 'gs') st.geschoss = st.geschoss === v ? '' : v;
        if (c.dataset.dt === 'bis') st.bis = st.bis === v ? '' : v;
        if (c.dataset.dt === 'name') { st.name = v; st.nameFest = true; }
        zeichne();
      });
      d.addEventListener('input', e => {
        if (e.target.classList.contains('am-dlg-name')) { st.name = e.target.value; st.nameFest = e.target.value.trim() !== nameVorschlag(st); d.querySelector('.am-dlg-tipp').textContent = st.nameFest ? 'Eigener Name – bleibt beim Umstellen erhalten.' : 'Wird automatisch vorgeschlagen, kann überschrieben werden.'; }
        if (e.target.classList.contains('am-dlg-whg')) { st.whg = e.target.value; }
        if (e.target.dataset.frei) { st[e.target.dataset.frei === 'gs' ? 'geschoss' : 'bis'] = e.target.value.trim(); for (const c of d.querySelectorAll(`[data-dt=${e.target.dataset.frei}]`)) c.classList.remove('an'); if (!st.nameFest) { st.name = nameVorschlag(st); d.querySelector('.am-dlg-name').value = st.name; } }
      });
      d.addEventListener('submit', e => {
        e.preventDefault();
        const name = (d.querySelector('.am-dlg-name').value || '').trim() || nameVorschlag(st);
        Object.assign(r, { typ: st.typ, bereich: st.bereich, whg: st.bereich === 'whg' ? st.whg.trim() : '', geschoss: st.geschoss, bis: st.typ === 'treppe' ? st.bis : '', name, nameFest: st.nameFest });
        zu(true);
      });
      d.addEventListener('cancel', e => { e.preventDefault(); zu(false); });
      d.showModal();
    });
  }

  // ---------- Abrechnung: gemessene Fläche oder VOB ----------
  function vobDialog() {
    let letzte = {}; try { letzte = JSON.parse(localStorage.getItem('nb.vob') || '{}'); } catch { /* Vorgabe */ }
    const v = { ...VOB_VORGABE, ...letzte, an: false, ...a.vob };
    return kleinerDialog(() => `<h2>Abrechnung</h2>
      <div class="am-crow"><button type="button" class="am-c${v.an ? '' : ' an'}" data-w="aus">Gemessene Fläche</button><button type="button" class="am-c${v.an ? ' an' : ''}" data-w="an">VOB vereinbart</button></div>
      ${v.an ? `<div class="am-lab">AUFBAU AUF DEM MAUERWERK (CM)</div><div class="am-dicken">${Object.entries(TEIL).map(([k, t]) => `<label>${t}<input data-dicke="${k}" inputmode="decimal" value="${cm(v[k])}" maxlength="5"></label>`).join('')}</div>
      <p class="am-dlg-tipp">Gilt für das ganze Aufmaß. Was davon auf der Wand war, stellst du je Raum ein. Gemessenes Maß und Zuschlag stehen im PDF getrennt.</p>
      <p class="am-dlg-tipp">Nur verwenden, wenn die VOB vereinbart ist. Bei Privatkunden sind diese Regeln meist nicht wirksam.</p>` : '<p class="am-dlg-tipp">Es zählt nur, was du gemessen hast. Richtig für Privatkunden ohne VOB.</p>'}`,
    e => { const w = e.target.closest('[data-w]')?.dataset.w; if (w) { v.an = w === 'an'; return true; } },
    d => {
      for (const i of d.querySelectorAll('[data-dicke]')) {
        const n = /^\d+([.,]\d+)?$/.test(i.value.trim()) ? parseFloat(i.value.replace(',', '.')) : NaN;
        if (!(n >= 0 && n <= 10)) { i.focus(); i.setCustomValidity('Bitte 0 bis 10 cm eintragen'); i.reportValidity(); i.addEventListener('input', () => i.setCustomValidity(''), { once: true }); return false; }
        v[i.dataset.dicke] = n;
      }
      a.vob = v; const { an, ...dicken } = v; localStorage.setItem('nb.vob', JSON.stringify(dicken));
      return true;
    });
  }
  function wandDialog(r, k, z) {
    const e = zeileVoll(r, k, z, a.vob), ws = [...e.ws], namen = k === 'wand' ? ['Länge', 'Höhe'] : ['1. Maß', '2. Maß'];
    return kleinerDialog(() => `<h2>Wandseiten</h2><p class="am-dlg-tipp">Wie viele Enden der Maße stoßen an eine Wand? Von Wand zu Wand sind es 2, an einer freien Kante eine weniger.</p>
      ${e.masse.dims.map((x, i) => !VOB_POS[k][i] ? '' : `<div class="am-zaehler am-ws"><span>${namen[i]} ${zahl(x.w)} m</span><button type="button" data-ws="${i}" data-um="-1" aria-label="weniger">−</button><b>${ws[i]}</b><button type="button" data-ws="${i}" data-um="1" aria-label="mehr">+</button></div>`).join('')}
      <div class="ms-ergebnis"><span>${esc(z.t.trim())}</span><b>${(n => mitEinheit(n.wert, 'm²') + (n.zu ? ` + ${mitEinheit(n.zu, 'm²')}` : ''))(zeileVoll(r, k, { ...z, ws }, a.vob))}</b></div>`,
    ev => { const b = ev.target.closest('[data-ws]'); if (b) { const i = +b.dataset.ws; ws[i] = Math.max(0, Math.min(2 * e.masse.dims[i].n, ws[i] + +b.dataset.um)); return true; } },
    () => { z.ws = ws; return true; });
  }
  // inhalt() → HTML; klick(e) → true = neu zeichnen; ok(d) → true = übernehmen und schließen
  function kleinerDialog(inhalt, klick, ok) {
    return new Promise(res => {
      const d = document.createElement('dialog'); d.className = 'dlg am-dlg'; document.body.append(d);
      const zeichne = () => { d.innerHTML = `<form method="dialog">${inhalt()}<div class="dlg-knoepfe"><button type="button" data-x="abbrechen">Abbrechen</button><button class="primaer">Übernehmen</button></div></form>`; };
      let fertig = false;
      const zu = w => { if (fertig) return; fertig = true; d.close(); d.remove(); res(w); };
      d.addEventListener('click', e => { if (e.target.closest('[data-x]')) return zu(false); if (klick(e)) zeichne(); });
      d.addEventListener('submit', e => { e.preventDefault(); if (ok(d)) zu(true); });
      d.addEventListener('cancel', e => { e.preventDefault(); zu(false); });
      zeichne(); d.showModal();
    });
  }

  // ---------- Eingaben ----------
  const zeileVon = el => {
    const zEl = el.closest('[data-z]'), k = el.closest('[data-pos]')?.dataset.pos;
    return zEl && k ? { k, z: raum().zeilen[k].find(x => x.id === zEl.dataset.z), zEl } : null;
  };
  mainEl.addEventListener('input', e => {
    if (e.target.classList.contains('am-f')) { const x = zeileVon(e.target); if (x) { x.z.t = e.target.value; aktualisiereWerte(); speichern(); } }
    if (e.target.classList.contains('am-sonst')) { raum().sonstiges = e.target.value; speichern(); }
  });
  mainEl.addEventListener('change', e => {
    if (e.target.dataset.a === 'psch') { raum().psch = e.target.checked; zeichneSumme(); speichern(); }
  });
  mainEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList.contains('am-f')) { e.preventDefault(); neueZeileNach(e.target); }
  });
  function neueZeileNach(input) {
    const x = zeileVon(input); if (!x) return;
    const liste = raum().zeilen[x.k], z = leereZeile();
    liste.splice(liste.indexOf(x.z) + 1, 0, z);
    zeichneMain(); speichern();
    fokus(z.id);
  }
  const fokus = id => { const i = mainEl.querySelector(`[data-z="${id}"] .am-f`); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };

  // Klicks am eigenen Element abfangen, nicht am Hauptbereich: der bleibt bestehen und würde bei jedem Öffnen
  // einen weiteren Empfänger sammeln (dann gingen Dialoge doppelt auf).
  root.querySelector('.am').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a2 = b.dataset.a, r = raum();
    if (a2 === 'back') return onBack();
    if (a2 === 'export') { await jetztSpeichern(); return onExport(); }
    if (a2 === 'loeschen') return onDelete();
    if (a2 === 'kopieren') {
      const text = alsText(titel.value.trim() || note.title, ort, a);
      try { await navigator.clipboard.writeText(text); ui.meldung('Aufmaß als Text kopiert. Du kannst es jetzt in die Rechnung einfügen.'); }
      catch { ui.meldung(text); }
      return;
    }
    if (a2 === 'raum') { aktiv = b.closest('[data-raum]').dataset.raum; return alles(); }
    if (a2 === 'raum-neu') {
      const jetzt = raum();
      const nr = neuerRaum('', 'raum');
      if (jetzt && bereichVon(jetzt) !== 'fenster') { nr.bereich = bereichVon(jetzt); nr.whg = jetzt.whg || ''; nr.geschoss = nr.bereich === 'whg' ? jetzt.geschoss || '' : ''; }
      if (!await raumDialog(nr, true)) return;
      const letzter = a.raeume.map(x => whgKey(x)).lastIndexOf(whgKey(nr));
      a.raeume.splice(letzter >= 0 ? letzter + 1 : a.raeume.length, 0, nr); aktiv = nr.id; alles(); speichern(); return;
    }
    if (a2 === 'haken' || a2 === 'haken-alle') {
      r.uebernommen ||= {};
      const st = standVon(r, a.vob), voll = st.fertig === st.alle;
      for (const [k, , v] of zusammenfassung(r, a.vob)) {
        if (a2 === 'haken' && k !== b.dataset.k) continue;
        const aus = a2 === 'haken' ? hakenVon(r, k, v).an : voll;
        if (aus || !v) delete r.uebernommen[k]; else r.uebernommen[k] = v;
      }
      zeichneSumme(); zeichneRaeume(); speichern(); return;
    }
    if (a2 === 'opt-an') {
      const k = b.dataset.opt; (r.opt ||= {})[k] = true;
      alles(); speichern(); fokus(r.zeilen[k][0].id); return;
    }
    if (a2 === 'opt-weg') {
      const k = b.dataset.opt;
      if (gefuellt(r, k) && !await ui.bestaetige(`„${POS[k].name}“ mit den eingetragenen Maßen aus diesem Raum entfernen?`, 'Entfernen', true)) return;
      delete r.opt?.[k]; delete r.uebernommen?.[k]; r.zeilen[k] = [leereZeile()];
      alles(); speichern(); return;
    }
    if (a2 === 'bearbeiten') { if (await raumDialog(r, false)) { alles(); speichern(); } return; }
    if (a2 === 'whg-menue') {
      const key = b.closest('[data-whg]').dataset.whg, liste = a.raeume.filter(x => whgKey(x) === key), erster = liste[0];
      const k = await ui.menue(b, [{ k: 'kopie', t: 'Wohnung kopieren (alle Räume mit Maßen)' }, { k: 'aendern', t: 'Nummer / Geschoss ändern' }]);
      if (!k) return;
      const alt = (erster.whg || '').trim(), naechste = /^\d+$/.test(alt) ? String(+alt + 1) : alt;
      const nr = await ui.frage(k === 'kopie' ? 'Neue Wohnung: Nummer' : 'Wohnung: Nummer', k === 'kopie' ? naechste : alt, 'Weiter'); if (!nr) return;
      const gs = await ui.frage('Geschoss (z. B. EG, 1. OG)', erster.geschoss || '–', 'Übernehmen'); if (!gs) return;
      const geschoss = gs.trim() === '–' ? '' : gs.trim();
      if (k === 'aendern') for (const x of liste) { x.bereich = 'whg'; x.whg = nr.trim(); x.geschoss = geschoss; }
      if (k === 'kopie') {
        const kopien = liste.map(x => { const c = structuredClone(x); c.id = uid(); c.bereich = 'whg'; c.whg = nr.trim(); c.geschoss = geschoss; delete c.uebernommen; for (const l of Object.values(c.zeilen)) for (const z of l) z.id = uid(); return c; });
        const ende = a.raeume.map(x => whgKey(x)).lastIndexOf(key);
        a.raeume.splice(ende + 1, 0, ...kopien); aktiv = kopien[0].id;
      }
      alles(); speichern(); return;
    }
    if (a2 === 'raum-menue') {
      const id = b.closest('[data-raum]').dataset.raum, rr = a.raeume.find(x => x.id === id);
      const k = await ui.menue(b, [{ k: 'name', t: 'Bearbeiten (Name, Art, Bereich, Geschoss)' }, { k: 'kopie', t: 'Duplizieren' }, { k: 'hoch', t: 'Nach oben' }, '-', { k: 'weg', t: 'Raum löschen', gefahr: true }]);
      if (k === 'name' && !await raumDialog(rr, false)) return;
      if (k === 'kopie') { const c = structuredClone(rr); c.id = uid(); c.name = rr.name + ' (Kopie)'; delete c.uebernommen; for (const l of Object.values(c.zeilen)) for (const z of l) z.id = uid(); a.raeume.splice(a.raeume.indexOf(rr) + 1, 0, c); aktiv = c.id; }
      if (k === 'hoch') { // innerhalb des Bereichs, die Bereiche selbst sind immer sortiert
        const i = a.raeume.indexOf(rr), vor = a.raeume.slice(0, i).map(whgKey).lastIndexOf(whgKey(rr));
        if (vor >= 0) { a.raeume.splice(i, 1); a.raeume.splice(vor, 0, rr); }
      }
      if (k === 'weg') {
        if (a.raeume.length === 1) return ui.meldung('Der letzte Raum kann nicht gelöscht werden.');
        if (!await ui.bestaetige(`Raum „${rr.name}“ mit allen Maßen löschen?`, 'Löschen', true)) return;
        a.raeume.splice(a.raeume.indexOf(rr), 1); if (aktiv === id) aktiv = a.raeume[0].id;
      }
      if (k) { alles(); speichern(); }
      return;
    }
    if (a2 === 'messen') {
      const k = b.closest('[data-pos]').dataset.pos, flaeche = POS[k].einheit === 'm²'; padZu();
      await oeffneMessen({
        name: POS[k].name, flaeche, zweitName: k === 'wand' ? 'Höhe' : 'Breite', wand: a.vob?.an && VOB_POS[k] || null,
        rechne: (t, ws) => { const e = zeileVoll(r, k, { t, ws }, a.vob); return mitEinheit(e.wert, POS[k].einheit) + (e.zu ? ` + ${mitEinheit(e.zu, POS[k].einheit)}` : ''); },
        zeile: (t, ws) => {
          const liste = r.zeilen[k], letzte = liste.at(-1), z = letzte && !letzte.t.trim() && !letzte.m ? letzte : leereZeile();
          if (z !== letzte) liste.push(z);
          z.t = t; if (ws) z.ws = ws; else delete z.ws;
          alles(); speichern();
        },
      });
      return;
    }
    if (a2 === 'abrechnung') { if (await vobDialog()) { alles(); speichern(); } return; }
    if (a2 === 'wandart') {
      const k = await ui.menue(b, Object.entries(WANDART).map(([k, x]) => ({ k, t: `${x.name} (${cm(zuschlagCm({ wandArt: k }, a.vob))} cm)` })));
      if (k) { r.wandArt = k; alles(); speichern(); } return;
    }
    if (a2 === 'wandseiten') {
      const x = zeileVon(b); if (!x) return;
      if (await wandDialog(r, x.k, x.z)) { alles(); speichern(); } return;
    }
    if (a2 === 'zeile-neu') {
      const k = b.closest('[data-pos]').dataset.pos, z = leereZeile();
      r.zeilen[k].push(z); zeichneMain(); speichern(); fokus(z.id); return;
    }
    if (a2 === 'zeile-weg') {
      const x = zeileVon(b); if (!x) return;
      const liste = r.zeilen[x.k];
      if (liste.length > 1) liste.splice(liste.indexOf(x.z), 1); else { x.z.t = ''; delete x.z.m; delete x.z.ws; }
      zeichneMain(); zeichneSumme(); zeichneRaeume(); speichern(); return;
    }
    if (a2 === 'marke') {
      const x = zeileVon(b); if (!x) return;
      const k = await ui.menue(b, [
        ...(TYPEN[r.typ]?.abdichtung ? [{ k: 'dusche', t: 'Dusche (zählt zur Abdichtung)' }, { k: 'wanne', t: 'Wanne (zählt zur Abdichtung)' }] : []),
        { k: 'ablage', t: 'Ablage (längstes Maß als lfm Ablage)' }, '-', { k: 'keine', t: 'Keine Markierung' }]);
      if (!k) return;
      if (k === 'keine') delete x.z.m; else x.z.m = k;
      zeichneMain(); zeichneSumme(); zeichneRaeume(); speichern(); return;
    }
    if (a2 === 'plus' || a2 === 'minus') {
      const k = b.closest('[data-stk]').dataset.stk;
      r.stk[k] = Math.max(0, (r.stk[k] || 0) + (a2 === 'plus' ? 1 : -1));
      b.parentElement.querySelector('b').textContent = r.stk[k]; zeichneSumme(); zeichneRaeume(); speichern(); return;
    }
    if (a2 === 'fest') {
      const k = b.dataset.fest, w = raumWerte(r, a.vob);
      const wahl = await ui.menue(b, [{ k: 'hand', t: 'Wert von Hand eintragen …' }, { k: 'auto', t: `Automatisch (${zahl(w[k + 'Auto'])} m²)` }]);
      if (wahl === 'auto') delete r.fest[k];
      if (wahl === 'hand') {
        const t = await ui.frage(`${k === 'voranstrich' ? 'Voranstrich' : 'Abdichtung'} in m²`, zahl(w[k]), 'Übernehmen');
        if (t) { const e = rechne(t); if (e.fehler) return ui.meldung('Das ist keine gültige Zahl.'); r.fest[k] = e.wert; }
      }
      zeichneSumme(); zeichneRaeume(); speichern(); return;
    }
  });
  sumEl.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-fest]')) { e.preventDefault(); e.target.click(); } });

  // ---------- Zahlentastatur (Tablet/Handy) ----------
  // Die Tastatur bleibt offen, bis "Fertig" oder außerhalb (nicht in ein Maßfeld) getippt wird.
  // Sie hängt nicht am Fokus: Safari auf dem iPad nimmt dem Feld beim Tippen auf eine Taste den Fokus.
  const padZu = () => { pad.hidden = true; root.querySelector('.am').classList.remove('mit-pad'); offenesFeld?.classList.remove('am-aktiv'); offenesFeld = null; };
  const padAuf = i => {
    offenesFeld?.classList.remove('am-aktiv');
    offenesFeld = i; i.classList.add('am-aktiv');
    if (touch) { pad.hidden = false; root.querySelector('.am').classList.add('mit-pad'); }
  };
  mainEl.addEventListener('focusin', e => { if (e.target.classList.contains('am-f')) padAuf(e.target); });
  const ausserhalb = e => {
    if (pad.hidden || pad.contains(e.target) || e.target.closest?.('.am-f, .dlg, .menue-hg')) return;
    padZu();
  };
  document.addEventListener('pointerdown', ausserhalb, true);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) pad.addEventListener(ev, e => e.preventDefault(), { passive: false }); // Fokus im Feld lassen
  let letzterDruck = 0;
  const taste = e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    e.preventDefault();
    if (e.type === 'click' && Date.now() - letzterDruck < 600) return; // schon über touchend verarbeitet
    if (e.type === 'touchend') letzterDruck = Date.now();
    let i = offenesFeld;
    if (i && !i.isConnected) i = offenesFeld = mainEl.querySelector(`[data-z="${i.closest?.('[data-z]')?.dataset.z}"] .am-f`) || null;
    if (t === 'fertig' || !i) { i?.blur(); return padZu(); }
    if (t === 'Zeile +') return neueZeileNach(i);
    const s = i.selectionStart ?? i.value.length, en = i.selectionEnd ?? s;
    if (t === '⌫') { if (s === en && s > 0) i.setRangeText('', s - 1, s, 'end'); else i.setRangeText('', s, en, 'end'); }
    else i.setRangeText(t === '−' ? '-' : t, s, en, 'end');
    i.dispatchEvent(new Event('input', { bubbles: true }));
    if (document.activeElement !== i) i.focus({ preventScroll: true });
  };
  pad.addEventListener('touchend', taste, { passive: false });
  pad.addEventListener('click', taste);

  // ---------- Titel ----------
  let titelStand = note.title;
  titel.addEventListener('keydown', e => { if (e.key === 'Enter') titel.blur(); });
  titel.addEventListener('change', () => { const t = titel.value.trim() || 'Aufmaß'; titel.value = t; if (t !== titelStand) { titelStand = t; onTitle(t); } });

  const beiVerstecken = () => { if (document.visibilityState === 'hidden') jetztSpeichern(); };
  document.addEventListener('visibilitychange', beiVerstecken);
  return {
    async close() {
      document.removeEventListener('visibilitychange', beiVerstecken);
      document.removeEventListener('pointerdown', ausserhalb, true);
      const t = titel.value.trim();
      if (t && t !== titelStand) { titelStand = t; await onTitle(t); }
      await jetztSpeichern();
    },
  };
}
