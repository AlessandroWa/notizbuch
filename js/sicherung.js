// Erinnerung an die ZIP-Sicherung. Alles nur auf diesem Gerät (localStorage), damit jedes Gerät seinen eigenen Stand hat.
import { datumZeit } from './util.js';

const TAG = 86400000;
export const ABSTAENDE = [[7, 'Jede Woche'], [14, 'Alle 2 Wochen'], [30, 'Jeden Monat'], [0, 'Nie']];
export const abstand = () => +(localStorage.getItem('nb.sicherungTage') ?? 14);
export const setzeAbstand = t => { localStorage.setItem('nb.sicherungTage', String(t)); localStorage.removeItem('nb.sicherungSpaeter'); };
const letzte = () => { try { return JSON.parse(localStorage.getItem('nb.sicherung')); } catch { return null; } };

// Erster Start mit dieser Funktion: wer schon Notizen hat, wird gleich erinnert, sonst erst nach dem Abstand
export function beginne(anzahlNotizen) {
  if (!localStorage.getItem('nb.sicherungAb')) localStorage.setItem('nb.sicherungAb', String(anzahlNotizen ? 1 : Date.now()));
}
export function erledigt(notizen, bytes, am = Date.now()) {
  localStorage.setItem('nb.sicherung', JSON.stringify({ am, notizen, bytes }));
  localStorage.removeItem('nb.sicherungSpaeter');
}
export const morgen = () => localStorage.setItem('nb.sicherungSpaeter', String(new Date().setHours(24, 0, 0, 0)));

// null = nichts zu tun, sonst { tage (null = noch nie gesichert), geaendert }
export function faellig(notizen) {
  const t = abstand(), l = letzte(), ab = l?.am || +localStorage.getItem('nb.sicherungAb') || Date.now();
  if (!t || Date.now() < (+localStorage.getItem('nb.sicherungSpaeter') || 0) || Date.now() - ab < t * TAG) return null;
  const geaendert = notizen.filter(n => (n.updatedAt || 0) > (l?.am || 0)).length;
  return geaendert ? { tage: l ? Math.floor((Date.now() - l.am) / TAG) : null, geaendert } : null;
}
export function standText() {
  const l = letzte();
  return l ? `Letzte Sicherung: ${datumZeit(l.am)} Uhr, ${l.notizen} Notizen, ${(l.bytes / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB` : 'Auf diesem Gerät ist noch keine Sicherung vermerkt.';
}
