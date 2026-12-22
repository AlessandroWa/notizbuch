// Kleine Figuren, die unten durch die Übersicht laufen. Eigene Zeichnungen, sehen auf jedem Gerät gleich aus.
const bein = (x, y, l, farbe, schuh, k) => `<g class="lf-b ${k}" style="transform-origin:${x}px ${y}px"><path d="M${x} ${y}v${l}" stroke="${farbe}" stroke-width="7" stroke-linecap="round"/><path d="M${x + 3} ${y + l + 3}h-9" stroke="${schuh}" stroke-width="6" stroke-linecap="round"/></g>`;
const fliese = `<svg class="lf-fliese" viewBox="0 0 44 44" style="width:40px;height:40px"><g><rect x="6" y="6" width="32" height="32" rx="2" fill="#F4F7F6" stroke="#2F6F5E" stroke-width="2.5"/><path d="M22 10l12 12-12 12-12-12z" fill="#5FB08F"/><circle cx="22" cy="22" r="4" fill="#F4F7F6"/><circle cx="17" cy="20" r="1.6" fill="#1D2A30"/></g></svg>`;
const standbein = (x, zu, farbe, schuh) => `<path d="M${x} 60L${zu} 81" stroke="${farbe}" stroke-width="7" stroke-linecap="round"/><path d="M${zu + 3} 84h-9" stroke="${schuh}" stroke-width="6" stroke-linecap="round"/>`;
const TURM = ['#5FB08F', '#E9EEEC', '#6FA8C9', '#F2C66D', '#E9EEEC', '#D98B6A', '#5FB08F', '#E9EEEC', '#6FA8C9'];
const ARME = {
  kelle: `<g class="lf-a a" style="transform-origin:46px 38px"><path d="M46 38l-17-4" stroke="#EE9650" stroke-width="7" stroke-linecap="round"/><circle cx="27" cy="33" r="4" fill="#F2C39B"/><path d="M27 33l-4-8" stroke="#8A5A33" stroke-width="4" stroke-linecap="round"/><path d="M12 24l17-6 2 5-17 6z" fill="#AEB9BE" stroke="#77848A"/></g>`,
  turm: `<g class="lf-turm">${TURM.map((f, i) => `<rect class="lf-t${i > 5 ? ' oben' : ''}" x="${2 + (i % 3) * 2 - (i % 2) * 3}" y="${41 - i * 7}" width="30" height="6" rx="1" fill="${f}" stroke="#5B6B70" stroke-width="1.2"/>`).join('')}</g><path d="M46 38l-4 12-20 1" stroke="#EE9650" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="51" r="4" fill="#F2C39B"/>`,
  flex: `<g class="lf-ruettel"><path d="M46 38l-12 12-10 3" stroke="#EE9650" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 51L6 56" stroke="#2B3A40" stroke-width="9" stroke-linecap="round"/><path d="M16 53l-6 2" stroke="#E8B93C" stroke-width="9"/><ellipse cx="1" cy="62" rx="13" ry="4" fill="#AEB9BE" stroke="#77848A"/><circle cx="24" cy="53" r="4" fill="#F2C39B"/></g><path d="M33 22l9-1 4 9-10 3z" fill="#fff" stroke="#A9B4B8" stroke-width="1.2"/><path d="M45 24l11-3" stroke="#A9B4B8" stroke-width="1.5"/>`,
  surf: `<g class="lf-a a" style="transform-origin:46px 38px"><path d="M46 38l-19 3" stroke="#EE9650" stroke-width="7" stroke-linecap="round"/><circle cx="24" cy="41" r="4" fill="#F2C39B"/></g>`,
};
// arm: 'kelle' (rennt mit Kelle), 'turm' (trägt Fliesenstapel), 'surf' (steht auf der Fliese)
const mann = ({ muetze = false, arm = 'kelle' } = {}) => `<svg viewBox="0 0 90 92" style="width:84px;height:86px" fill="none"><g class="lf-hopp">
  ${arm === 'surf' ? standbein(50, 66, '#24466B', '#3A2A20') : bein(50, 60, 20, '#24466B', '#3A2A20', 'b')}
  <g class="lf-a b" style="transform-origin:50px 38px"><path d="M50 38l14 12" stroke="#D9803A" stroke-width="7" stroke-linecap="round"/><circle cx="66" cy="52" r="4" fill="#F2C39B"/></g>
  <path d="M42 34q8-4 16 0l-1 28H42z" fill="#D9803A"/><path d="M43 44h14v18H43z" fill="#2F5F93"/><path d="M45 34v11M55 34v11" stroke="#2F5F93" stroke-width="3"/>
  ${arm === 'surf' ? standbein(48, 32, '#2F5F93', '#4A3628') : bein(48, 60, 20, '#2F5F93', '#4A3628', 'a')}
  <circle cx="46" cy="22" r="11" fill="#F2C39B"/><circle cx="41" cy="21" r="1.7" fill="#1D2A30"/><ellipse cx="38.5" cy="27.5" rx="2.6" ry="3.2" fill="#7A2E26"/><path d="M36 24h-3" stroke="#E5A97C" stroke-width="4" stroke-linecap="round"/><path d="M39 17l5-1" stroke="#5B3D28" stroke-width="2" stroke-linecap="round"/>
  ${muetze ? '<path d="M35 14q10-12 22 0q10 0 12 10" fill="#C23B32"/><path d="M35 15h23" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="69" cy="25" r="4" fill="#fff"/>' : '<path d="M35 16q1-12 12-12t11 12z" fill="#1F7A5C"/><path d="M36 16h-9" stroke="#1F7A5C" stroke-width="4" stroke-linecap="round"/>'}
  ${ARME[arm]}
  </g><g class="lf-schweiss"><path d="M62 14l6-4M64 21l7-1" stroke="#6FB3DC" stroke-width="2.5" stroke-linecap="round"/></g></svg>`;
const wanne = `<svg viewBox="0 0 120 92" style="width:112px;height:86px" fill="none"><g class="lf-hopp">
  ${bein(38, 62, 13, '#C9A24B', '#A98432', 'b')}${bein(86, 62, 13, '#C9A24B', '#A98432', 'a')}
  <circle cx="52" cy="27" r="7" fill="#DDF0FA"/><circle cx="64" cy="24" r="9" fill="#EAF6FC"/><circle cx="78" cy="27" r="7" fill="#DDF0FA"/><circle cx="90" cy="28" r="5" fill="#EAF6FC"/>
  <g class="lf-ente"><ellipse cx="38" cy="24" rx="11" ry="7" fill="#F6C93B"/><circle cx="31" cy="14" r="7" fill="#F6C93B"/><path d="M25 15h-7l6 4z" fill="#E8742C"/><circle cx="29" cy="12.5" r="1.6" fill="#1D2A30"/></g>
  <path d="M16 30h90q-2 34-26 34H42q-24 0-26-34z" fill="#fff" stroke="#8FA0A6" stroke-width="2.5"/><path d="M12 30h98" stroke="#8FA0A6" stroke-width="6" stroke-linecap="round"/>
  <circle cx="34" cy="43" r="2.5" fill="#1D2A30"/><circle cx="48" cy="43" r="2.5" fill="#1D2A30"/><path d="M36 51q5 5 10 0" stroke="#1D2A30" stroke-width="2.5" stroke-linecap="round"/>
  ${bein(46, 63, 14, '#E0B95C', '#C9A24B', 'a')}${bein(78, 63, 14, '#E0B95C', '#C9A24B', 'b')}</g></svg>`;
const schlitten = '<i>🦌</i><i>🦌</i><i>🦌</i><b><u>🎅</u>🛷</b><b><u>🎁</u>🛷</b>';
const brett = `<svg class="lf-brett" viewBox="0 0 96 26" style="width:92px;height:25px"><rect x="3" y="3" width="90" height="9" rx="2" fill="#F4F7F6" stroke="#2F6F5E" stroke-width="2.5"/><path d="M14 7.5h68" stroke="#5FB08F" stroke-width="3" stroke-dasharray="10 6"/><g class="lf-rad" style="transform-origin:22px 18px"><circle cx="22" cy="18" r="6" fill="#E8742C"/><path d="M22 13v10" stroke="#fff" stroke-width="2"/></g><g class="lf-rad" style="transform-origin:74px 18px"><circle cx="74" cy="18" r="6" fill="#E8742C"/><path d="M74 13v10" stroke="#fff" stroke-width="2"/></g></svg>`;
const wind = '<svg viewBox="0 0 40 60" style="width:40px;height:60px"><path class="lf-schweiss" d="M2 12h26M8 30h30M2 48h20" stroke="#9DB4BD" stroke-width="3" stroke-linecap="round"/></svg>';
// Rollwagen mit Fliese, auf der geschliffen wird, und die Staubwolke dahinter
const wagen = `<svg viewBox="0 0 74 40" style="width:70px;height:38px" fill="none"><rect x="4" y="5" width="66" height="8" rx="1.5" fill="#5FB08F" stroke="#2F6F5E" stroke-width="2"/><rect x="2" y="14" width="70" height="6" rx="2" fill="#8A5A33"/>${[16, 58].map(x => `<g class="lf-rad" style="transform-origin:${x}px 30px"><circle cx="${x}" cy="30" r="8" fill="#33434A"/><path d="M${x} 24v12" stroke="#C3CCD0" stroke-width="2.5"/></g>`).join('')}</svg>`;
const STAUB = Array.from({ length: 16 }, (_, i) => [(i * 7) % 30, -.15 * i, 14 + (i * 5) % 11]); // x, Start in s, Größe
const staub = `<svg class="lf-staub" viewBox="0 0 200 92" style="width:196px;height:90px">${STAUB.map(([x, d, r], i) => `<circle class="lf-wolke" style="animation-delay:${d}s" cx="${x + 14}" cy="${70 - (i % 3) * 9}" r="${r}" fill="${i % 2 ? '#B3AB9C' : '#CBC4B7'}"/>`).join('')}</svg>`;
// Fliese mit Fliegenflügeln
const fliege = `<svg class="lf-fliege" viewBox="0 0 74 70" style="width:72px;height:68px" fill="none"><g class="lf-fluegel" style="transform-origin:44px 30px"><ellipse cx="54" cy="16" rx="17" ry="8" transform="rotate(-38 54 16)" fill="#D5EAF5" stroke="#8FB3C6" stroke-width="1.5"/><ellipse cx="40" cy="12" rx="15" ry="7" transform="rotate(-78 40 12)" fill="#E6F3FA" stroke="#8FB3C6" stroke-width="1.5"/></g>
  <path d="M30 58l-4 8M40 60l-1 8M50 58l4 8" stroke="#33434A" stroke-width="2.5" stroke-linecap="round"/><rect x="22" y="26" width="34" height="34" rx="3" fill="#F4F7F6" stroke="#2F6F5E" stroke-width="2.5"/><path d="M42 33l10 10-10 10-10-10z" fill="#5FB08F"/>
  <path d="M18 27q-4-9-10-9M25 24q-1-8-6-12" stroke="#33434A" stroke-width="2" stroke-linecap="round"/><circle cx="18" cy="36" r="9" fill="#C23B32"/><circle cx="28" cy="33" r="7" fill="#D9574D"/><circle cx="15" cy="34" r="2.6" fill="#fff"/><circle cx="26" cy="31" r="2" fill="#fff"/><path d="M14 49q5 5 10 1" stroke="#1D2A30" stroke-width="2.2" stroke-linecap="round"/></svg>`;
// Fliese auf Beinen, verfolgt von der Trennscheibe
const flucht = `<svg viewBox="0 0 64 80" style="width:62px;height:78px" fill="none"><g class="lf-hopp">${bein(38, 52, 15, '#24584A', '#3A2A20', 'b')}<rect x="10" y="10" width="44" height="44" rx="3" fill="#F4F7F6" stroke="#2F6F5E" stroke-width="2.5"/><path d="M10 24V13q0-3 3-3h11zM54 40v11q0 3-3 3H40z" fill="#5FB08F"/>
  <circle cx="23" cy="29" r="6" fill="#fff" stroke="#1D2A30" stroke-width="1.8"/><circle cx="38" cy="29" r="6" fill="#fff" stroke="#1D2A30" stroke-width="1.8"/><circle cx="25" cy="29" r="2.4" fill="#1D2A30"/><circle cx="40" cy="29" r="2.4" fill="#1D2A30"/><ellipse cx="29" cy="43" rx="5" ry="4.5" fill="#7A2E26"/>${bein(27, 52, 15, '#2F6F5E', '#4A3628', 'a')}</g><g class="lf-schweiss"><path d="M58 12l5-4M60 21l6-1" stroke="#6FB3DC" stroke-width="2.5" stroke-linecap="round"/></g></svg>`;
const zaehne = Array.from({ length: 12 }, (_, i) => `<path d="M34 1l7 9H29z" transform="rotate(${i * 30} 37 38)" fill="#8D9AA0"/>`).join('');
const scheibe = `<svg viewBox="0 0 92 76" style="width:88px;height:73px" fill="none"><g class="lf-saege" style="transform-origin:37px 38px">${zaehne}<circle cx="37" cy="38" r="29" fill="#C3CCD0" stroke="#7D8A90" stroke-width="2"/><path d="M37 13v8M37 55v8M12 38h8M54 38h8" stroke="#8D9AA0" stroke-width="3" stroke-linecap="round"/></g>
  <path d="M19 28l11 5M44 33l10-5" stroke="#7A2E26" stroke-width="3.5" stroke-linecap="round"/><circle cx="26" cy="37" r="3.4" fill="#C23B32"/><circle cx="47" cy="37" r="3.4" fill="#C23B32"/><path d="M23 48l5 4 4-4 5 4 4-4 5 4 4-4" stroke="#1D2A30" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  <g class="lf-schweiss"><path d="M66 66l10-6M68 71h14M64 60l7-9" stroke="#F0A030" stroke-width="3" stroke-linecap="round"/></g></svg>`;
// Schnecke mit gefliestem Haus, zieht eine Fuge hinter sich her
const haus = ['#5FB08F', '#E9EEEC', '#6FA8C9', '#F2C66D', '#2F6F5E', '#D98B6A', '#E9EEEC', '#6FA8C9', '#5FB08F'].map((f, i) => `<rect x="${47 + (i % 3) * 17}" y="${8 + Math.floor(i / 3) * 17}" width="15" height="15" rx="2" fill="${f}"/>`).join('');
const schnecke = `<svg viewBox="0 0 190 84" style="width:180px;height:80px" fill="none"><path d="M112 79h76" stroke="#B9C2C5" stroke-width="5" stroke-linecap="round" stroke-dasharray="26 5"/><g class="lf-kriech"><path d="M10 50q-2-16 10-18 12 0 12 16 2 14 16 14h58q12 6 18 17H26Q8 78 10 50z" fill="#E3B98C" stroke="#B98A5A" stroke-width="2"/><path d="M17 34l-6-17M27 33l2-18" stroke="#E3B98C" stroke-width="4" stroke-linecap="round"/><circle cx="11" cy="14" r="5" fill="#fff" stroke="#1D2A30" stroke-width="1.6"/><circle cx="29" cy="12" r="5" fill="#fff" stroke="#1D2A30" stroke-width="1.6"/><circle cx="9.5" cy="15" r="2" fill="#1D2A30"/><circle cx="27.5" cy="13" r="2" fill="#1D2A30"/><path d="M12 48q4 4 9 1" stroke="#7A4A2A" stroke-width="2.2" stroke-linecap="round"/><rect x="43" y="4" width="57" height="57" rx="14" fill="#8A969B"/><g clip-path="inset(0 round 12px)">${haus}</g></g></svg>`;
export const FIGUREN = {
  fliese: ['Fliesenleger', () => fliese + mann()],
  wanne: ['Badewanne', () => wanne + mann()],
  turm: ['Fliesenturm', () => mann({ arm: 'turm' })],
  fliege: ['Fliesen-Fliege', () => fliege + mann()],
  flucht: ['Fliese auf der Flucht', () => flucht + scheibe],
  staub: ['Staubiger Fliesenleger', () => wagen + mann({ arm: 'flex' }) + staub],
  surfer: ['Fliesen-Skater', () => `<span class="lf-skate">${mann({ arm: 'surf' })}${brett}</span>${wind}`],
  schnecke: ['Fliesen-Schnecke', () => schnecke],
  nikolaus: ['Fliesenleger mit Weihnachtsmütze', () => fliese + mann({ muetze: true })],
  schlitten: ['Weihnachtsschlitten', () => schlitten],
};
const WEIHNACHT = ['nikolaus', 'schlitten']; // bei „Abwechselnd“ nur im Dezember
// Auswahl gilt je Gerät: eine Figur, 'wechsel' (reihum) oder 'aus'
const KEY = 'nb.animation', ERSTE = 4000, PAUSE = 3 * 60 * 1000;
export const auswahl = () => { const v = localStorage.getItem(KEY); return FIGUREN[v] || v === 'wechsel' || v === 'aus' ? v : 'fliese'; };
export function setzeAuswahl(v) { localStorage.setItem(KEY, v); weg(); if (v !== 'aus') lauf(true); }
const weg = () => document.querySelector('.laeufer')?.remove();
let reihe = 0;
// sofort = Vorschau aus den Einstellungen, läuft auch bei „Bewegung reduzieren“
function lauf(sofort = false) {
  const v = auswahl();
  if (v === 'aus' || document.hidden || document.body.classList.contains('schreiben') || document.querySelector('.laeufer, dialog[open]')) return;
  if (!sofort && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const alle = Object.keys(FIGUREN).filter(k => new Date().getMonth() === 11 || !WEIHNACHT.includes(k)), art = v === 'wechsel' ? alle[reihe++ % alle.length] : v;
  const d = document.createElement('div');
  d.className = 'laeufer ' + art; d.setAttribute('aria-hidden', 'true'); d.innerHTML = FIGUREN[art][1]();
  d.addEventListener('animationend', e => { if (e.target === d) d.remove(); });
  document.body.append(d);
}
export function starte() { setTimeout(lauf, ERSTE); setInterval(lauf, PAUSE); }
