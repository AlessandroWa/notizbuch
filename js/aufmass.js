// Aufmaß Fliesen: Formular statt leerem Blatt. Maße werden so eingegeben wie auf Papier,
// z. B. "(1,45+3,23+1,45)x1,20" – die App rechnet jede Zeile, jede Position und die Zusammenfassung.
// Daten liegen in der Notiz (note.aufmass) und werden wie jede Notiz abgeglichen.
import { uid, esc } from './util.js';
import * as ui from './ui.js';

// ---------- Positionen ----------
export const POS = {
  wand: { name: 'Geflieste Wandfläche', kurz: 'Wandfliesen', einheit: 'm²', marken: true },
  boden: { name: 'Geflieste Bodenfläche', kurz: 'Bodenfliesen', einheit: 'm²' },
  sockel: { name: 'Sockelleisten', kurz: 'Sockel', einheit: 'lfm' },
  dichtband: { name: 'Dichtband', kurz: 'Dichtband', einheit: 'lfm' },
  gehrung: { name: 'Gehrungskanten', kurz: 'Gehrungskanten', einheit: 'lfm' },
  schiene: { name: 'Edelstahlschienen', kurz: 'Edelstahlschienen', einheit: 'lfm' },
  // Treppenhaus
  podest: { name: 'Podeste', kurz: 'Podeste', einheit: 'm²', tipp: 'z. B. 2,40x1,30' },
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
  treppe: { name: 'Treppenhaus', pos: ['podest', 'flur', 'tritt', 'setz', 'treppensockel', 'sockel', 'profil'], stk: ['stufen'] },
  bad: { name: 'Bad', pos: ['wand', 'boden', 'sockel', 'dichtband', 'gehrung', 'schiene'], stk: ['dichtecken', 'manschetten', 'bohrloecher'], voranstrich: true, abdichtung: true },
};
const MARKEN = { dusche: 'Dusche · Abdichtung', wanne: 'Wanne · Abdichtung', ablage: 'Ablage' };

const leereZeile = () => ({ id: uid(), t: '' });
export function neuerRaum(name, typ = 'bad') {
  const z = {};
  for (const k of Object.keys(POS)) z[k] = [leereZeile()];
  return { id: uid(), name, typ, zeilen: z, stk: { dichtecken: 0, manschetten: 0, bohrloecher: 0 }, psch: true, sonstiges: '', fest: {} };
}
export const neuesAufmass = () => ({ version: 1, raeume: [neuerRaum('Bad', 'bad')] });

// ---------- Rechnen ----------
// Liefert { wert, lfm (längste Seite, für Ablagen), bem (Bemerkung), fehler }
export function rechne(text) {
  const roh = String(text || '').trim();
  if (!roh) return { wert: 0, lfm: 0, bem: '', leer: true };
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
    return { w: parseFloat(m[0].replace(',', '.')) };
  };
  const faktor = () => {
    if (t[i] === '-') { i++; const f = faktor(); return { w: -f.w, f: f.f, s: f.s }; }
    if (t[i] === '+') { i++; return faktor(); }
    if (t[i] === '(') { i++; const s = summe(); if (t[i] !== ')') throw new Error(') fehlt'); i++; return { w: s.w, s: s.terme }; }
    return zahl();
  };
  const produkt = () => {
    const fs = [faktor()];
    let w = fs[0].w;
    while (t[i] === '*' || t[i] === '/') {
      const op = t[i++], f = faktor();
      if (op === '*') { w *= f.w; fs.push(f); } else { w /= f.w; }
    }
    return { w, fs };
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
    // längste Seite je Summand (für "Ablage": 1,20x0,20 → 1,20 lfm)
    const lfm = s.terme.reduce((a, p) => a + (p.neg ? -1 : 1) * Math.max(...p.fs.map(f => Math.abs(f.w))), 0);
    return { wert: rund(s.w), lfm: rund(lfm), bem };
  } catch { return { wert: 0, lfm: 0, bem, fehler: true }; }
}
const rund = v => Math.round((v + Number.EPSILON) * 100) / 100;
export const zahl = v => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mitEinheit = (v, e) => e === 'Stk' ? `${v} Stk` : `${zahl(v)} ${e}`;

export function raumWerte(r) {
  const typ = TYPEN[r.typ] || TYPEN.bad;
  const summe = k => rund((r.zeilen[k] || []).reduce((a, z) => a + rechne(z.t).wert, 0));
  const w = {};
  for (const k of typ.pos) w[k] = summe(k);
  const wand = r.zeilen.wand || [];
  if (typ.pos.includes('wand')) w.ablage = rund(wand.filter(z => z.m === 'ablage').reduce((a, z) => a + rechne(z.t).lfm, 0));
  if (typ.voranstrich) {
    w.voranstrichAuto = rund(w.wand + w.boden);
    w.voranstrich = r.fest?.voranstrich ?? w.voranstrichAuto;
  }
  if (typ.abdichtung) {
    const nass = rund(wand.filter(z => z.m === 'dusche' || z.m === 'wanne').reduce((a, z) => a + rechne(z.t).wert, 0));
    w.abdichtungAuto = rund(nass + w.boden);
    w.abdichtung = r.fest?.abdichtung ?? w.abdichtungAuto;
  }
  for (const k of typ.stk) w[k] = r.stk?.[k] || 0;
  return w;
}

// Zusammenfassung in Rechnungs-Reihenfolge: [schluessel, name, wert, einheit, auto?]
export function zusammenfassung(r) {
  const w = raumWerte(r), typ = TYPEN[r.typ] || TYPEN.bad;
  const da = k => k in w;
  return [
    ['voranstrich', 'Voranstrich Haftgrund', w.voranstrich, 'm²', r.fest?.voranstrich == null ? 'automatisch = Wand + Boden' : 'von Hand festgelegt'],
    ['abdichtung', 'Abdichtung Nassbereich', w.abdichtung, 'm²', r.fest?.abdichtung == null ? 'automatisch = Dusche + Wanne + Boden' : 'von Hand festgelegt'],
    ['dichtband', 'Dichtband', w.dichtband, 'lfm'],
    ['dichtecken', 'Dichtecken', w.dichtecken, 'Stk'],
    ['manschetten', 'Dichtmanschetten', w.manschetten, 'Stk'],
    ['podest', 'Podeste', w.podest, 'm²'],
    ['flur', 'Flure', w.flur, 'm²'],
    ['tritt', 'Trittstufen', w.tritt, 'lfm'],
    ['setz', 'Setzstufen', w.setz, 'lfm'],
    ['stufen', 'Stufen', w.stufen, 'Stk'],
    ['treppensockel', 'Treppensockel (gestuft)', w.treppensockel, 'lfm'],
    ['wand', 'Wandfliesen', w.wand, 'm²'],
    ['boden', 'Bodenfliesen', w.boden, 'm²'],
    ['sockel', 'Sockelleisten', w.sockel, 'lfm'],
    ['ablage', 'Ablagen', w.ablage, 'lfm'],
    ['gehrung', 'Gehrungskanten', w.gehrung, 'lfm'],
    ['schiene', 'Edelstahlschienen', w.schiene, 'lfm'],
    ['profil', 'Stufen- / Kantenprofile', w.profil, 'lfm'],
    ['bohrloecher', r.psch ? 'Bohrlöcher (psch)' : 'Bohrlöcher', w.bohrloecher, 'Stk'],
  ].filter(([k]) => da(k) && (k !== 'voranstrich' || typ.voranstrich) && (k !== 'abdichtung' || typ.abdichtung));
}
// ---------- Wohnungen (Mehrfamilienhaus, optional) ----------
const whgKey = r => `${(r.whg || '').trim()}|${(r.geschoss || '').trim()}`;
export function whgName(r) {
  const w = (r.whg || '').trim(), g = (r.geschoss || '').trim();
  return [w ? (/^\d+$/.test(w) ? 'Wohnung ' + w : w) : '', g].filter(Boolean).join(' · ');
}
export const mitWohnungen = a => a.raeume.some(r => whgName(r));
// Räume nach Wohnung gruppiert, in der Reihenfolge des ersten Auftretens; Räume ohne Wohnung am Ende
export function gruppen(a) {
  const m = new Map();
  for (const r of a.raeume) { const k = whgKey(r); if (!m.has(k)) m.set(k, { key: k, name: whgName(r), raeume: [] }); m.get(k).raeume.push(r); }
  const g = [...m.values()];
  return [...g.filter(x => x.name), ...g.filter(x => !x.name)];
}

export function gesamt(a, raeume = a.raeume) {
  const m = new Map();
  for (const r of raeume) for (const [k, n, v, e] of zusammenfassung(r)) {
    const name = k === 'bohrloecher' ? 'Bohrlöcher' : n;
    const alt = m.get(k) || { name, v: 0, e };
    alt.v = e === 'Stk' ? alt.v + v : rund(alt.v + v);
    m.set(k, alt);
  }
  return [...m.values()].filter(x => x.v);
}

// ---------- Als Text (zum Kopieren in die Rechnung) ----------
export function alsText(titel, ort, a) {
  const z = [`${titel}${ort ? ' – ' + ort : ''}`, ''];
  const mw = mitWohnungen(a);
  for (const gr of gruppen(a)) {
  if (mw) z.push('=== ' + (gr.name || 'Ohne Wohnung') + ' ===', '');
  for (const r of gr.raeume) {
    z.push(r.name);
    for (const k of TYPEN[r.typ].pos) {
      const zeilen = (r.zeilen[k] || []).filter(x => x.t.trim());
      if (!zeilen.length) continue;
      z.push(`  ${POS[k].name}: ${mitEinheit(raumWerte(r)[k], POS[k].einheit)}`);
      for (const x of zeilen) { const e = rechne(x.t); z.push(`    ${x.t.trim()}${x.m ? ' [' + MARKEN[x.m] + (x.m === 'ablage' ? ' ' + zahl(e.lfm) + ' lfm' : '') + ']' : ''} = ${e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit)}`); }
    }
    z.push('  Zusammenfassung:');
    for (const [, n, v, e] of zusammenfassung(r)) if (v) z.push(`    ${n}: ${mitEinheit(v, e)}`);
    if (r.sonstiges.trim()) z.push('  Sonstiges: ' + r.sonstiges.trim());
    z.push('');
  }
  if (mw && gr.name) { z.push('Summe ' + gr.name); for (const g of gesamt(a, gr.raeume)) z.push(`  ${g.name}: ${mitEinheit(g.v, g.e)}`); z.push(''); }
  }
  if (a.raeume.length > 1) { z.push(mw ? 'Gesamt Haus' : 'Gesamt alle Räume'); for (const g of gesamt(a)) z.push(`  ${g.name}: ${mitEinheit(g.v, g.e)}`); }
  return z.join('\n');
}

// ---------- Seiten zeichnen (PDF und Vorschaubild), A4 bei 200 dpi ----------
const SB = 1654, SH = 2339, RAND = 130;
let logo = null;
function ladeLogo() {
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
    for (const gr of gruppen(a)) {
    if (mw) {
      platz(260); y += 10;
      ctx.fillStyle = '#f3ede3'; ctx.fillRect(RAND, y - 52, SB - 2 * RAND, 74); ctx.fillStyle = '#e09f3e'; ctx.fillRect(RAND, y - 52, 10, 74);
      zeile('   ' + (gr.name || 'Ohne Wohnung'), '', { font: '700 40px system-ui, sans-serif', h: 80 });
    }
    for (const r of gr.raeume) {
      platz(200);
      zeile(r.name, '', { font: '600 40px system-ui, sans-serif', h: 66 });
      for (const kk of TYPEN[r.typ].pos) {
        const zs = (r.zeilen[kk] || []).filter(x => x.t.trim());
        if (!zs.length) continue;
        zeile(POS[kk].name, mitEinheit(raumWerte(r)[kk], POS[kk].einheit), { font: '600 30px system-ui, sans-serif' });
        for (const x of zs) {
          const e = rechne(x.t);
          const marke = x.m ? `   [${MARKEN[x.m]}${x.m === 'ablage' ? ' ' + zahl(e.lfm) + ' lfm' : ''}]` : '';
          zeile(x.t.trim() + marke, e.fehler ? '?' : mitEinheit(e.wert, POS[kk].einheit), { mono: true, einzug: 30, farbe: e.wert < 0 ? '#b3261e' : '#333', h: 42 });
        }
        y += 8;
      }
      if (r.sonstiges.trim()) {
        zeile('Sonstiges', '', { font: '600 30px system-ui, sans-serif' });
        for (const t of umbrechen(ctx, r.sonstiges.trim(), SB - 2 * RAND - 30, '28px system-ui, sans-serif')) zeile(t, '', { einzug: 30, font: '28px system-ui, sans-serif', h: 40 });
      }
      platz(120); y += 10; linie();
      zeile('Zusammenfassung ' + r.name, '', { font: '600 32px system-ui, sans-serif' });
      for (const [, n, v, e] of zusammenfassung(r)) if (v) zeile(n, mitEinheit(v, e), { einzug: 30, h: 42 });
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
function kuerze(ctx, t, max) {
  if (ctx.measureText(t).width <= max) return t;
  while (t.length > 3 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
function umbrechen(ctx, text, max, font) {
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
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  korb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  teilen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v7.5h14V12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mehr: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>',
};

export function oeffneAufmass(root, { note, ordnerName, ort, onBack, onTitle, onChange, onExport, onDelete }) {
  const a = structuredClone(note.aufmass || neuesAufmass());
  for (const r of a.raeume) { r.zeilen ||= {}; for (const k of Object.keys(POS)) if (!r.zeilen[k]?.length) r.zeilen[k] = [leereZeile()]; r.stk ||= {}; r.fest ||= {}; r.sonstiges ??= ''; }
  let aktiv = a.raeume[0]?.id, offenesFeld = null;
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
      const w = raumWerte(r);
      const info = 'wand' in w ? `${TYPEN[r.typ].name} · ${zahl(w.wand)} m² Wand` : r.typ === 'treppe' ? `Treppenhaus · ${zahl(rund(w.podest + w.flur))} m²` : `Raum · ${zahl(w.boden)} m²`;
      return `<div class="am-r${r.id === aktiv ? ' aktiv' : ''}" data-raum="${r.id}"><button class="am-r-name" data-a="raum">${esc(r.name)}<small>${info}</small></button><button class="am-r-mehr" data-a="raum-menue" aria-label="Aktionen für ${esc(r.name)}">${ICON.mehr}</button></div>`;
    };
    raeumeEl.innerHTML = '<h4>RÄUME</h4>' + (mitWohnungen(a)
      ? gruppen(a).map(g => `<div class="am-we" data-whg="${esc(g.key)}"><span>${esc(g.name || 'Ohne Wohnung')}</span>${g.name ? `<button class="am-r-mehr" data-a="whg-menue" aria-label="Aktionen für ${esc(g.name)}">${ICON.mehr}</button>` : ''}</div>${g.raeume.map(raumHtml).join('')}`).join('')
      : a.raeume.map(raumHtml).join('')) + '<button class="am-neu" data-a="raum-neu">+ Raum</button>';
  }
  const zeileHtml = (k, z) => {
    const e = rechne(z.t);
    const marke = POS[k].marken ? `<button class="am-marke${z.m ? ' an ' + z.m : ''}" data-a="marke" title="Markieren: Dusche, Wanne oder Ablage">${z.m ? esc(MARKEN[z.m]) + (z.m === 'ablage' ? ` <b>${zahl(e.lfm)} lfm</b>` : '') : 'markieren'}</button>` : '';
    return `<div class="am-z" data-z="${z.id}"><input class="am-f" value="${esc(z.t)}" ${touch ? 'inputmode="none"' : 'inputmode="decimal"'} autocomplete="off" spellcheck="false" placeholder="${POS[k].tipp || 'z. B. (1,45+3,23)x1,20'}" aria-label="${POS[k].name}">${marke}<span class="am-erg${e.fehler ? ' fehler' : ''}">${e.leer ? '' : e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit)}</span><button class="am-weg" data-a="zeile-weg" aria-label="Zeile entfernen">×</button></div>`;
  };
  function zeichneMain() {
    const r = raum();
    const typ = TYPEN[r.typ];
    const w = raumWerte(r);
    mainEl.innerHTML = `<div class="am-kopf"><button class="am-raumname" data-a="umbenennen" title="Raum umbenennen">${esc(r.name)} <span>✎</span></button>
      <label class="am-whg"><span>Wohnung</span><input data-feld="whg" value="${esc(r.whg || '')}" placeholder="–" maxlength="20" autocomplete="off" enterkeyhint="done"></label>
      <label class="am-whg"><span>Geschoss</span><input data-feld="geschoss" value="${esc(r.geschoss || '')}" placeholder="–" maxlength="20" autocomplete="off" enterkeyhint="done"></label>
      <div class="am-typ">${Object.entries(TYPEN).map(([k, t]) => `<button data-a="typ" data-typ="${k}" class="${r.typ === k ? 'an' : ''}">${t.name}</button>`).join('')}</div></div>
      <p class="am-tipp">Eingabe wie auf Papier: <code>(1,45+3,23+1,45)x1,20</code> · Abzug mit Minus: <code>-0,80x2,05 Tür</code></p>
      ${typ.pos.map(k => `<div class="am-pos" data-pos="${k}"><div class="am-pos-kopf"><b>${POS[k].name}</b><em>${mitEinheit(w[k], POS[k].einheit)}</em></div>
        ${r.zeilen[k].map(z => zeileHtml(k, z)).join('')}
        <button class="am-plus" data-a="zeile-neu">+ Zeile</button></div>`).join('')}
      ${typ.stk.length ? `<div class="am-pos am-stk">${typ.stk.map(k => `<div class="am-zaehler" data-stk="${k}"><span>${STK[k]}</span><button data-a="minus" aria-label="weniger">−</button><b>${r.stk[k] || 0}</b><button data-a="plus" aria-label="mehr">+</button>${k === 'bohrloecher' ? `<label class="am-psch"><input type="checkbox" data-a="psch" ${r.psch ? 'checked' : ''}> psch</label>` : ''}</div>`).join('')}</div>` : ''}
      <div class="am-pos"><div class="am-pos-kopf"><b>Sonstiges</b></div><textarea class="am-sonst" rows="3" placeholder="z. B. bodengleiche Dusche mit Gefälleestrich, Duschmaß 1,40 x 1,00 m, Zusatzarbeiten …">${esc(r.sonstiges)}</textarea></div>`;
  }
  function zeichneSumme() {
    const r = raum();
    const gr = mitWohnungen(a) && whgName(r) ? gruppen(a).find(g => g.key === whgKey(r)) : null;
    sumEl.innerHTML = `<h4>ZUSAMMENFASSUNG ${esc(r.name.toUpperCase())}${whgName(r) ? ' (' + esc(whgName(r).toUpperCase()) + ')' : ''}</h4>` +
      zusammenfassung(r).map(([k, n, v, e, hinweis]) => `<div class="am-s${hinweis ? ' auto' : ''}" ${hinweis ? `data-a="fest" data-fest="${k}" role="button" tabindex="0" title="Wert von Hand festlegen"` : ''}><span>${n}</span><b>${v ? mitEinheit(v, e) : '–'}</b>${hinweis ? `<small>${hinweis}</small>` : ''}</div>`).join('') +
      (gr ? `<h4 class="am-ges am-we-sum">SUMME ${esc(gr.name.toUpperCase())}</h4>` + gesamt(a, gr.raeume).map(g => `<div class="am-s"><span>${g.name}</span><b>${mitEinheit(g.v, g.e)}</b></div>`).join('') : '') +
      (a.raeume.length > 1 ? `<h4 class="am-ges">${mitWohnungen(a) ? 'GESAMT HAUS' : 'GESAMT ALLE RÄUME'}</h4>` + (gesamt(a).map(g => `<div class="am-s"><span>${g.name}</span><b>${mitEinheit(g.v, g.e)}</b></div>`).join('') || '<p class="am-leer">noch nichts eingetragen</p>') : '');
  }
  function aktualisiereWerte() { // beim Tippen: nur Zahlen neu, Eingabefelder bleiben
    const r = raum(), w = raumWerte(r);
    for (const posEl of mainEl.querySelectorAll('[data-pos]')) {
      const k = posEl.dataset.pos;
      posEl.querySelector('.am-pos-kopf em').textContent = mitEinheit(w[k], POS[k].einheit);
      for (const zEl of posEl.querySelectorAll('[data-z]')) {
        const z = r.zeilen[k].find(x => x.id === zEl.dataset.z); if (!z) continue;
        const e = rechne(z.t), erg = zEl.querySelector('.am-erg');
        erg.textContent = e.leer ? '' : e.fehler ? '?' : mitEinheit(e.wert, POS[k].einheit);
        erg.classList.toggle('fehler', !!e.fehler);
        const m = zEl.querySelector('.am-marke b'); if (m) m.textContent = zahl(e.lfm) + ' lfm';
      }
    }
    zeichneSumme(); zeichneRaeume();
  }
  const alles = () => { zeichneRaeume(); zeichneMain(); zeichneSumme(); };
  alles();

  // ---------- Eingaben ----------
  const zeileVon = el => {
    const zEl = el.closest('[data-z]'), k = el.closest('[data-pos]')?.dataset.pos;
    return zEl && k ? { k, z: raum().zeilen[k].find(x => x.id === zEl.dataset.z), zEl } : null;
  };
  mainEl.addEventListener('input', e => {
    if (e.target.classList.contains('am-f')) { const x = zeileVon(e.target); if (x) { x.z.t = e.target.value; aktualisiereWerte(); speichern(); } }
    if (e.target.classList.contains('am-sonst')) { raum().sonstiges = e.target.value; speichern(); }
    if (e.target.dataset.feld) { raum()[e.target.dataset.feld] = e.target.value; speichern(); }
  });
  mainEl.addEventListener('change', e => {
    if (e.target.dataset.feld) { raum()[e.target.dataset.feld] = e.target.value.trim(); zeichneRaeume(); zeichneSumme(); speichern(); }
    if (e.target.dataset.a === 'psch') { raum().psch = e.target.checked; zeichneSumme(); speichern(); }
  });
  mainEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset.feld) e.target.blur();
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

  root.addEventListener('click', async e => {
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
      const n = await ui.frage('Neuer Raum', `Raum ${a.raeume.length + 1}`, 'Anlegen'); if (!n) return;
      const t = await ui.menue(b, [{ k: 'raum', t: 'Raum (Boden + Sockel)' }, { k: 'wc', t: 'Gäste-WC (wie Bad, ohne Abdichtung)' }, { k: 'treppe', t: 'Treppenhaus (Podeste, Flure, Stufen)' }, { k: 'bad', t: 'Bad (alle Positionen)' }]);
      const nr = neuerRaum(n, t || 'raum'), jetzt = raum();
      if (jetzt) { nr.whg = jetzt.whg || ''; nr.geschoss = jetzt.geschoss || ''; }
      const letzter = jetzt ? a.raeume.map(x => whgKey(x)).lastIndexOf(whgKey(jetzt)) : -1;
      a.raeume.splice(letzter + 1 || a.raeume.length, 0, nr); aktiv = nr.id; alles(); speichern(); return;
    }
    if (a2 === 'whg-menue') {
      const key = b.closest('[data-whg]').dataset.whg, liste = a.raeume.filter(x => whgKey(x) === key), erster = liste[0];
      const k = await ui.menue(b, [{ k: 'kopie', t: 'Wohnung kopieren (alle Räume mit Maßen)' }, { k: 'aendern', t: 'Nummer / Geschoss ändern' }]);
      if (!k) return;
      const alt = (erster.whg || '').trim(), naechste = /^\d+$/.test(alt) ? String(+alt + 1) : alt;
      const nr = await ui.frage(k === 'kopie' ? 'Neue Wohnung: Nummer' : 'Wohnung: Nummer', k === 'kopie' ? naechste : alt, 'Weiter'); if (!nr) return;
      const gs = await ui.frage('Geschoss (z. B. EG, 1. OG)', erster.geschoss || '–', 'Übernehmen'); if (!gs) return;
      const geschoss = gs.trim() === '–' ? '' : gs.trim();
      if (k === 'aendern') for (const x of liste) { x.whg = nr.trim(); x.geschoss = geschoss; }
      if (k === 'kopie') {
        const kopien = liste.map(x => { const c = structuredClone(x); c.id = uid(); c.whg = nr.trim(); c.geschoss = geschoss; for (const l of Object.values(c.zeilen)) for (const z of l) z.id = uid(); return c; });
        const ende = a.raeume.map(x => whgKey(x)).lastIndexOf(key);
        a.raeume.splice(ende + 1, 0, ...kopien); aktiv = kopien[0].id;
      }
      alles(); speichern(); return;
    }
    if (a2 === 'raum-menue') {
      const id = b.closest('[data-raum]').dataset.raum, rr = a.raeume.find(x => x.id === id);
      const k = await ui.menue(b, [{ k: 'name', t: 'Umbenennen' }, { k: 'kopie', t: 'Duplizieren' }, { k: 'hoch', t: 'Nach oben' }, '-', { k: 'weg', t: 'Raum löschen', gefahr: true }]);
      if (k === 'name') { const n = await ui.frage('Raum umbenennen', rr.name, 'Speichern'); if (n) rr.name = n; }
      if (k === 'kopie') { const c = structuredClone(rr); c.id = uid(); c.name = rr.name + ' (Kopie)'; for (const l of Object.values(c.zeilen)) for (const z of l) z.id = uid(); a.raeume.splice(a.raeume.indexOf(rr) + 1, 0, c); aktiv = c.id; }
      if (k === 'hoch') { const i = a.raeume.indexOf(rr); if (i > 0) { a.raeume.splice(i, 1); a.raeume.splice(i - 1, 0, rr); } }
      if (k === 'weg') {
        if (a.raeume.length === 1) return ui.meldung('Der letzte Raum kann nicht gelöscht werden.');
        if (!await ui.bestaetige(`Raum „${rr.name}“ mit allen Maßen löschen?`, 'Löschen', true)) return;
        a.raeume.splice(a.raeume.indexOf(rr), 1); if (aktiv === id) aktiv = a.raeume[0].id;
      }
      if (k) { alles(); speichern(); }
      return;
    }
    if (a2 === 'umbenennen') { const n = await ui.frage('Raum umbenennen', r.name, 'Speichern'); if (n) { r.name = n; alles(); speichern(); } return; }
    if (a2 === 'typ') { r.typ = b.dataset.typ; alles(); speichern(); return; }
    if (a2 === 'zeile-neu') {
      const k = b.closest('[data-pos]').dataset.pos, z = leereZeile();
      r.zeilen[k].push(z); zeichneMain(); speichern(); fokus(z.id); return;
    }
    if (a2 === 'zeile-weg') {
      const x = zeileVon(b); if (!x) return;
      const liste = r.zeilen[x.k];
      if (liste.length > 1) liste.splice(liste.indexOf(x.z), 1); else { x.z.t = ''; delete x.z.m; }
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
      b.parentElement.querySelector('b').textContent = r.stk[k]; zeichneSumme(); speichern(); return;
    }
    if (a2 === 'fest') {
      const k = b.dataset.fest, w = raumWerte(r);
      const wahl = await ui.menue(b, [{ k: 'hand', t: 'Wert von Hand eintragen …' }, { k: 'auto', t: `Automatisch (${zahl(w[k + 'Auto'])} m²)` }]);
      if (wahl === 'auto') delete r.fest[k];
      if (wahl === 'hand') {
        const t = await ui.frage(`${k === 'voranstrich' ? 'Voranstrich' : 'Abdichtung'} in m²`, zahl(w[k]), 'Übernehmen');
        if (t) { const e = rechne(t); if (e.fehler) return ui.meldung('Das ist keine gültige Zahl.'); r.fest[k] = e.wert; }
      }
      zeichneSumme(); speichern(); return;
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
