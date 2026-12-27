# Notizbuch

Persönliches Notizbuch nach dem Vorbild von Notability, für iPad mit Apple Pencil und Windows-PC.
Web-App (PWA), läuft komplett offline, alle Daten bleiben auf dem Gerät. Bauplan: siehe `BAUPLAN.md`.

## Stand: Version 0.7.0

### Erinnerungen und ältere Versionen (seit 0.15.0)
- **OneDrive-Anmeldung**: Hinweis in der Ordneransicht in den letzten 3 Stunden vor Ablauf („Verlängern“). Nach dem Ablauf
  nennt der Hinweis die Zahl der Notizen, die noch nicht in OneDrive sind. Die 24 Stunden gibt Microsoft vor.
- **Sicherung**: Erinnerung alle 2 Wochen (einstellbar), nur wenn seitdem etwas geändert wurde. Gemerkt je Gerät.
- **Ältere Versionen** (Menü „⋯“ an der Notiz): Stand vor dem Weiterschreiben, nach je 30 Minuten in derselben Notiz ein
  weiterer. Höchstens 10 je Notiz und 30 Tage, nur auf diesem Gerät (eigene IndexedDB `notizbuch-versionen`, nicht in der
  Sicherung). PDFs und Fotos werden nicht doppelt gespeichert. Wird die Notiz gelöscht, entfallen ihre Versionen.
- Test: `node test/versionen.mjs`

### Suche im Inhalt, Seitenübersicht, Radierer (seit 0.14.0)
- **Suche** findet auch Textfelder, Aufmaß- und Fensterbank-Zeilen und Text in PDFs, mit Textausschnitt. Ein Treffer öffnet
  gleich die Seite bzw. den Raum. Handschrift und eingescannte PDFs werden nicht durchsucht. Der Index liegt nur auf dem
  Gerät (eigene IndexedDB `notizbuch-suche`), wird beim ersten Suchen aufgebaut und danach nur für geänderte Notizen erneuert.
- **Seitenübersicht**: Kachel-Knopf oder Seitenzahl unten rechts. Seiten antippen (auch mehrere), verschieben, kopieren,
  leere Seite davor, löschen. „Rückgängig“ geht, solange die Notiz offen ist; gelöschte Seiten liegen nicht im Papierkorb.
- **Radierer**: „Ganzer Strich“ oder „Nur die Stelle“. Symbole, Linien und Texte bleiben wie bisher stehen.
- Test: `node test/seiten.mjs`

### Messen mit dem Laser und Maß bis Mauerwerk (seit 0.13.0)
`js/messen.js`: Knopf „Messen“ an jeder Position im Aufmaß Fliesen. Der Laser muss Maße als Bluetooth-Tastatur in Metern senden (mit
oder ohne Enter, Komma oder Punkt); Maße werden auf cm gerundet. Heraus kommt eine normale Zeile wie `(1,45+3,23)x1,20`.
Abrechnung je Aufmaß (`aufmass.vob`): Vorgabe ist die gemessene Fläche. Mit „VOB vereinbart“ (DIN 18352) kommt je Wandseite der
Aufbau dazu, der beim Messen auf der Wand war (`r.wandArt`: Fliese auf Putz, Fliese auf Trockenbau, nur Putz, Rohbau). Wandseiten je
Zeile in `z.ws`; gilt für Wand (nur Länge), Boden, Flure, Podeste, nicht für Höhe, Sockel, Voranstrich und Abdichtung. Text und PDF
zeigen Maß und Zuschlag getrennt. Hinweise bei Aussparungen bis 0,1 m² und Sockel-Unterbrechungen bis 1 m, kein automatisches Streichen.
Der Wortlaut der aktuellen Norm wurde nicht im Original geprüft.

### Animation (seit 0.12.0)
`js/laeufer.js`: kleine Figuren laufen alle 3 Minuten unten durch die Übersicht, nie in einer offenen Notiz. Auswahl unter
Einstellungen › Animation (eine Figur, „Abwechselnd“ oder „Aus“), je Gerät in `nb.animation`. Weihnachtsfiguren kommen bei
„Abwechselnd“ nur im Dezember. Neue Figuren in `FIGUREN` eintragen.

### Fensterbänke: Bestellung und Lieferschein (seit 0.12.0)
Teilen › Bestellung (für den Lieferanten: nur Name und Ort, keine Anschrift, kein Ordner, kein Notiztitel) oder Lieferschein
(für die Monteure: volle Anschrift, Telefon, Hinweis, Unterschrift). Kundendaten in `fensterbank.kunde`. Fehlende Angaben
werden vorher gemeldet. Agglo mit Farbe (`farbe`), Kantenbearbeitung je Ausführung (`kante`, immer „gefast und …“), Köpfe RK/LK
wahlweise nur einige cm ab Vorderkante (`kopf`). Köpfe werden nicht zusammengerechnet.

### Fensterbänke aufmessen (seit 0.11.0)
Neu › „Fensterbänke aufmessen“ (`js/fensterbank.js`, Daten in `note.fensterbank`): je Ausführung Innen/Außen, Material,
Oberfläche, Stärke; darunter Bänke mit Raum, Stück, Länge, Breite und bearbeiteten Kanten VK/RK/LK (von vorne gesehen).
Außen zusätzlich Wassernase unten, Kopf links, Kopf rechts. Maße immer in cm (alte Aufmaße in m werden umgerechnet). Summen für Stück,
lfm, m², VK und Wassernase unten, Text und PDF mit Skizze. Neue Formulare werden in `FORMULARE` (`js/main.js`) eingetragen.

### Aufmaß und Rechnung (seit 0.10.0)
Zusammenfassung je Raum mit Haken „in Rechnung übernommen“ (`r.uebernommen` merkt den übernommenen Wert; ändert sich das
Maß, ist der Haken weg und der alte Rechnungswert steht dabei). Stand je Raum in der Raumliste. Nicht im PDF und Text.
Ablagen: lfm = Stückzahl x längeres Maß, auch in Klammern (`2x1,20x0,20`, `(1,20x0,20)`), Abzug mit Minus.
Raumart „Fensterbänke“ im eigenen Bereich „Innenfensterbänke“: lfm = Stückzahl x Länge, eine Tiefe zählt nicht mit.
Silikonfuge in jedem Raum zuschaltbar (`r.opt`). Bereiche immer sortiert: Wohnungen nach Nummer, Treppenhaus,
Innenfensterbänke, ohne Zuordnung.
Editor: ein ruhender Finger (Daumen beim Halten) zählt nicht mehr als Zoom-Finger, Wischen mit zwei Fingern verschiebt nur.

### Design NEO (seit 0.9.0)
WALZ-Farbkonzept NEO (J11) wie die anderen Programme: schieferblaue Leiste links (84 px, Logo, Ordner, Suche, Papierkorb,
Abgleich, Einstellungen), weiße Ordnerliste, weiße Karten auf hellem Grau, Grün als einziger Akzent, Schrift IBM Plex Sans
(liegt in `vendor/fonts`, SIL OFL). Farben nur über die Variablen aus `walz.css` (`app.css` oben). Ordner behalten ihre
farbigen Symbole. Einstellungen › Darstellung: automatisch (wie das Gerät), hell oder dunkel.

### Neu in 0.7.0
- Aussehen nach Entwurf B: farbige Ordner-Symbole, Anzahl je Ordner, Unterordner mit Linie, farbige Kacheln;
  Unterordner zeigen die Farbe ihres Hauptordners (eigene Farbe möglich)
- PDFs und Fotos in den offenen Ordner oder auf einen Ordner ziehen; Knopf „Importieren“; am PC „Öffnen mit“
- Karten zeigen die ganze erste Seite; fehlende Vorschaubilder werden automatisch erzeugt
- Zwei-Finger-Tipp = Rückgängig
- Ordner per Pfeil ein-/ausklappen, auch wenn ein Unterordner offen ist


### Neu in 0.5.0: OneDrive-Abgleich
- Alles wird im OneDrive-Ordner **„Notizbuch“** gespeichert: `index.json` (Ordner), `notizen/<id>.json` (je Notiz),
  `dateien/<id>` (PDFs, Fotos).
- Hochladen wenige Sekunden nach jeder Änderung, offline gesammelt bis wieder Netz da ist.
  Holen beim Start, beim Zurückkehren in die App und alle 5 Minuten.
- Konflikt (gleiche Notiz auf zwei Geräten offline geändert): neuere gewinnt, ältere bleibt als „(Konflikt)“.
- Gelöscht wird auf anderen Geräten nur, wenn in der App gelöscht wurde; fehlt eine Datei in OneDrive, wird sie neu hochgeladen.
- Statuszeile unten in der Seitenleiste, Einstellungen › OneDrive-Abgleich.

### Aufmaß Fliesen (seit 0.8.0)
Neu › „Aufmaß Fliesen“: Formular statt leerem Blatt (`js/aufmass.js`, Daten in `note.aufmass`, Abgleich wie jede Notiz).
Räume (umbenennen, duplizieren, sortieren) als „Raum“ (Boden + Sockel), „Gäste-WC“ (wie Bad, ohne Abdichtung) oder „Bad“. Je Position beliebig viele Zeilen, Eingabe wie
auf Papier (`(1,45+3,23+1,45)x1,20`, Abzug `-0,80x2,05 Tür`), jede Zeile wird gerechnet (auf 2 Stellen gerundet).
Wandzeilen markierbar: Dusche/Wanne (zählt zur Abdichtung), Ablage (Fläche bleibt in der Wand, längstes Maß zusätzlich als
lfm Ablage). Voranstrich = Wand + Boden, Abdichtung = Dusche + Wanne + Boden, beides von Hand überschreibbar. Sockel auch
im Bad. Zähler für Dichtecken, Manschetten, Bohrlöcher (psch), Feld „Sonstiges“. Zusammenfassung je Raum und gesamt,
„Text kopieren“ für die Rechnung, PDF mit Rechenwegen und WALZ-Logo. Auf iPad/Handy eigene Zahlentastatur.
Raum-Dialog (seit 0.8.5): „+ Raum“ und Antippen von Name/Chips öffnen einen Dialog: Was (Raum, Gäste-WC, Treppenlauf, Bad),
Wo (Wohnung, Treppenhaus, neue Wohnung, ohne), Geschoss (KG–DG oder frei; Treppenlauf: von → bis), Name als Vorschlag
(folgt der Raumart, bis man ihn selbst ändert). Bereiche links: Wohnungen, Treppenhaus, ohne Zuordnung.
Treppenhaus (seit 0.8.4): Raumart mit Podesten, Fluren (m²), Tritt-/Setzstufen (Anzahl x Breite = lfm), Stufen (Stk),
Treppensockel gestuft, Sockel, Stufen-/Kantenprofile (lfm).
Mehrfamilienhaus (seit 0.8.3): je Raum optional Wohnung und Geschoss; dann Liste nach Wohnungen gruppiert, „Wohnung kopieren“
(alle Räume mit Maßen, nächste Nummer vorgeschlagen), Summe je Wohnung und „Gesamt Haus“ in App, PDF und Text.

### Ordner an Teams senden (seit 0.7.9)
Ordner-Kachel (Maus drüber, Papierflieger) oder Ordner-Aktionen › „An Teams senden …“: jede Notiz wird als eigenes PDF
nach OneDrive `Notizbuch-Versand/<Ordner Datum Uhrzeit>/…` gelegt (Unterordner bleiben). Dann erzeugt die App einen Link,
den nur Leute aus der Firma ansehen können, kopiert ihn und öffnet „In Teams teilen“ – dort Person oder Chat wählen.
Braucht keine zusätzliche Berechtigung (Files.ReadWrite reicht). Der Abgleich fasst `Notizbuch-Versand` nie an.

### Blättern im Editor (seit 0.7.8)
In einer offenen Notiz führen die Pfeile links/rechts (Mitte des Bildschirms) zur vorherigen/nächsten Notiz im selben
Ordner, in der Reihenfolge der Ordneransicht. Am Anfang bzw. Ende fehlt der jeweilige Pfeil.

### Schnell-Knöpfe beim Überfahren (seit 0.7.7)
Mit der Maus über eine Notiz oder einen Ordner fahren: oben rechts erscheinen Teilen (als PDF; beim Ordner alle Notizen
inkl. Unterordner in einem PDF) und X (ohne Nachfrage in den Papierkorb, mit „Rückgängig“). Auf dem iPad bleiben die
bisherigen Menüs (… bzw. Ordner-Aktionen).

### Löschen im Editor (seit 0.7.6)
Papierkorb-Knopf oben rechts in der offenen Notiz: löscht ohne Nachfrage, die Notiz kommt 30 Tage in den Papierkorb,
unten erscheint kurz „Rückgängig“.

### Eingang (seit 0.7.5)
PDFs und Fotos in OneDrive unter `Notizbuch-Eingang/<Ordner>/<Unterordner>/` holt die App beim Abgleich als Notiz in
den passenden Ordner (vorhandener Pfad, sonst eindeutig gleichnamiger Ordner, sonst neu angelegt; ohne Ordner: To Do)
und löscht sie danach im Eingang. Gleichen zwei Geräte gleichzeitig ab, gewinnt das erste Löschen, das andere verwirft
seine Kopie. Die App schreibt nur in `Notizbuch` und löscht nur in `Notizbuch-Eingang`.

### Einrichtung OneDrive (einmalig, im Microsoft-Konto der Firma)
1. https://entra.microsoft.com › Anwendungen › App-Registrierungen › **Neue Registrierung**
2. Name `Notizbuch`, Kontotyp **Nur Konten in diesem Organisationsverzeichnis**
3. Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**, `https://alessandrowa.github.io/notizbuch/`
4. API-Berechtigungen › Microsoft Graph › Delegiert: `Files.ReadWrite`, `offline_access` (`User.Read` ist schon da),
   ggf. **Administratorzustimmung erteilen**
5. Die **Anwendungs-ID (Client)** in der App unter Einstellungen › OneDrive-Abgleich › Einrichtung eintragen
   (oder fest in `js/sync.js`, `STANDARD_CLIENT_ID`). Mandant ist `marmor-walz.de`.
6. „Bei OneDrive anmelden“. Microsoft hält Web-Apps nur 24 h angemeldet, danach ggf. kurz neu anmelden.


### Neu in 0.4.0
- **Vorlage „Beratungsgespräch“** (Neu › Vorlage): Kunde, Adresse, Telefon/E-Mail, Worum geht es, Interesse,
  Material/Formate, Nächster Schritt, darunter freie Fläche.
- **Begradigen**: Stift am Ende des Strichs kurz ruhig halten → gerade Linie (rastet bei 0/45/90°), weiterziehen verlängert.
- **Badewanne** als Symbol (170 × 75 cm).
- **Zoom**: zwei Finger (bis 500 %), am PC Strg + Mausrad; Knopf unten links setzt auf 100 % zurück.
  Seiten werden dafür in Kacheln gezeichnet, nur sichtbare Kacheln belegen Speicher; PDFs bleiben scharf.
- **Fotos einfügen** (Kamera oder Mediathek), verkleinert auf max. 2000 px, verschieben/größer/drehen, darauf schreiben.
- **Lasso**: Handschrift und Objekte einkreisen, verschieben, duplizieren, löschen.
- **Textfelder**: Werkzeug „T“, auf die Seite tippen; ausgewählten Text nochmal antippen = ändern.
- **PDF-Export** (Knopf oben rechts im Editor oder „⋯“ an der Notiz): jede Seite als Bild mit 200 dpi.

### Neu in 0.3.0 (Bauschritt 3, Teil 1: Badskizzen)
- Sanitär-Symbole als Vektor (Draufsicht): WC wandhängend, Waschbecken, Doppel-WT, Urinal, Duschtasse,
  Dusche mit Rinne (Rinne bleibt an der Schmalseite). Echte Größen im Maßstab (Standard 1:20, je Seite 1:10/20/25/50).
- Auswählen: verschieben (rastet am Raster ein), Ecken ziehen = Größe, Punkt = frei drehen (rastet bei 90°),
  Leiste: 90°, Spiegeln, Duplizieren, Maße in cm, Löschen. Rückgängig/Wiederholen. Radierer löscht keine Objekte.
- Linie (rastet bei 0/45/90°), Rechteck, Maßlinie mit automatischer Länge in m/cm.
- Aussehen: Anthrazit aus dem WALZ-Logo (#424041), Firmenlogo oben links, gedämpfte Ordnerfarben
  (vorhandene Ordner werden automatisch umgestellt).

### Neu in 0.2.0 (Bauschritt 2, Teil 1)
- **Aus Notability übernehmen** (Einstellungen): ZIP des OneDrive-Ordners „Notability“ oder einzelne PDFs.
  Ordner werden 1:1 angelegt bzw. mit vorhandenen zusammengeführt, jede PDF wird eine Notiz.
  Schon übernommene Notizen werden übersprungen, d. h. man kann jederzeit nachholen.
- PDF-Seiten anzeigen und darauf schreiben/markieren (pdf.js, liegt in `vendor/`, läuft offline).
- Mehrere Seiten pro Notiz untereinander, „Neue Seite“ am Ende, Anzeige „Seite x von y“.
  Nur sichtbare Seiten belegen Speicher.
- „Neu › PDF importieren“ im gerade offenen Ordner.
- Sicherung jetzt als **ZIP** (inkl. PDFs). Alte JSON-Sicherungen lassen sich weiter laden.

### Bauschritt 1 (0.1.0)
- Installierbar (iPad: Safari › Teilen › „Zum Home-Bildschirm“, PC: Edge/Chrome › „App installieren“), startet offline.
- Seitenleiste mit Ordnern: anlegen, umbenennen, färben, verschieben, löschen, beliebig tief.
- To Do als Eingang. „Neu“ legt die Notiz im gerade offenen Ordner an.
- Notiz mit Stift schreiben (Technik aus `stift-test.html`): Stift, Textmarker, Radierer (ganze Striche),
  6 Farben, 3 Stärken, Rückgängig/Wiederholen, Papier liniert/kariert/blanko/Millimeter, „Nur Stift“
  (Finger blättert mit Schwung, schreibt nicht). Speichert automatisch.
- Vorschaukarten (erste Seite, Titel, Datum, neueste zuerst), Suche über Titel und Ordnernamen.
- Einstellungen: Sicherung exportieren/laden (eine JSON-Datei), Speicherstatus.

## Technik
Reines HTML/CSS/JavaScript (ES-Module), kein Framework, kein Build. Hosting: GitHub Pages.

| Datei | Inhalt |
|---|---|
| `index.html`, `app.css` | Grundgerüst, Aussehen |
| `js/main.js` | Oberfläche, Navigation (`#/ordner/…`, `#/notiz/…`, `#/suche/…`, `#/einstellungen`) |
| `js/editor.js` | Schreiben mit dem Stift |
| `js/ink.js` | Papier und Striche zeichnen, Radierer-Treffer, Vorschaubild |
| `js/store.js` | Datenmodell (Ordner, Notizen, Seiten) |
| `js/db.js` | IndexedDB |
| `js/backup.js` | Sicherung als eine Datei |
| `js/pdf.js` | PDF-Seiten zeichnen (pdf.js) |
| `js/import.js` | Übernahme aus Notability (ZIP/PDF) |
| `js/zip.js` | ZIP lesen/schreiben (ohne Fremdbibliothek) |
| `js/vorschau.js` | Vorschaubild der ersten Seite |
| `js/vorlagen.js` | Vorlagen (Beratungsgespräch) |
| `js/pdfexport.js` | Notiz als PDF |
| `js/sync.js` | OneDrive-Abgleich (Anmeldung, Microsoft Graph) |
| `js/objekte.js` | Sanitär-Symbole, Linien, Rechtecke, Maße: zeichnen, treffen, einrasten |
| `vendor/pdfjs/` | pdf.js 4.10.38 (Mozilla, Apache 2.0) |
| `sw.js` | Offline (Service Worker) |

## Datenmodell (IndexedDB „notizbuch“)
- `folders`: `{id, name, color, parentId, sort, system?, createdAt, updatedAt}` (`system: 'todo'` = Eingang)
- `notes`: `{id, folderId, title, pageIds[], fileIds?[], quelle?, createdAt, updatedAt, thumbAt?}` (`quelle` = Pfad im Notability-Export, verhindert Doppel-Import)
- `pages`: `{id, noteId, w: 1000, h, paper, bg?, strokes[], objects[]}`, Breite immer 1000 Einheiten (A4 hoch: h = 1414)
  - `bg`: `{art: 'pdf', fileId, seite}` = PDF-Seite als Hintergrund
  - Strich: `{id, t: 'pen'|'marker', c: '#farbe', w: stärke, pts: [x, y, druck, x, y, druck, …]}`
  - `objects[]`: Kasten `{id, typ: 'symbol'|'rechteck'|'bild'|'text', art?, x, y (Mitte), w, h, rot, spiegel, fileId?, text?, gr?}` oder
    Linie `{id, typ: 'linie'|'mass', x1, y1, x2, y2, c, lw}`; später auch Bilder und Textfelder
  - `massstab`: 10/20/25/50 (Standard 20)
- Notiz zusätzlich `syncAt` (letzte Änderung für den Abgleich); `meta`: `geloescht` (Grabsteine), `syncstand`, `onedrive` (Anmeldung)
- `thumbs`: `{noteId, blob}` Vorschaubild, `files`: `{id, noteId, name, type, blob}` PDFs (später Fotos), `meta`

## Neue Version veröffentlichen
1. `VERSION` in `js/util.js` **und** `sw.js` erhöhen (sonst bekommen installierte Geräte die Änderung nicht).
2. Tests: `node test/smoke.mjs`, `node test/import.mjs`, `node test/skizze.mjs`, `node test/funktionen.mjs`, `node test/onedrive.mjs`, `node test/ziehen.mjs`, `node test/oberflaeche.mjs`, `node test/papierkorb.mjs`, `node test/todo.mjs` (brauchen Playwright; OneDrive wird im Test nachgestellt).
3. Auf GitHub pushen; GitHub Pages veröffentlicht automatisch.

## Lokal starten
```bash
python3 -m http.server 8000
```
Dann http://localhost:8000 öffnen. (Offline-Modus/Service Worker nur über https oder localhost.)
