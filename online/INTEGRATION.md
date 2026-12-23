# KABINETT Online – Einbau in `index.html` (Anleitung für die bauende KI)

Stand: 9.12.2026. Die Online-Schicht (`online/netz.js`, `lobby.js`, `online.css`, `installieren.js`, `config.js`) ist fertig und getestet
(`online/test.html?selbsttest` = 35 von 35 OK). Hier steht, was in `index.html` angepasst wird. **Funktionsnamen stammen aus dem Stand vom 9.12.**
(Zeilennummern ändern sich, darum immer nach dem Namen suchen.) Reihenfolge: erst Schritte 1–4 (läuft schon online, aber noch seriell), dann 5–6.

## 0. Wie es zusammenspielt

* **Host** (Raum-Ersteller) führt das echte Spiel aus: `state` + `dispatch` bleiben unverändert und laufen NUR beim Host.
* **Mitspieler** schicken Aktionen (`KabinettNetz.sendeAktion(aktion)`), bekommen vom Host ihre **eigene Sicht** auf `state` und rendern damit
  (`state = sicht; render();`). Fremde Geheimnisse (`spieler[x].geheim`, fremde Stimmen in `regieren.stimmen`, `lobbyOffen`) sind schon entfernt,
  ebenso `rng`/`seed`. Das macht `KabinettNetz.standardSicht(state, spielerId)`; sie passt zum aktuellen `neuerState()`.
  Kommen neue Geheimfelder dazu: `standardSicht` in `netz.js` erweitern oder per `konfig({sichtFuer})` ersetzen.
* **Geräte ↔ Spieler:** Der Host ordnet jedem Gerät einen Spieler im Spiel zu (`state.spieler[i].id` = `'p0'`, `'p1'` …) über den **Namen**
  (`KabinettNetz.zuordnenNachNamen()`). `KabinettNetz.meineSpielerId()` liefert auf jedem Gerät die eigene ID (oder `null` = Zuschauer).

## 1. Einbinden (Kopf und Ende von `index.html`)

```html
<link rel="stylesheet" href="online/online.css">          <!-- im <head>, nach dem <style> -->
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">   <!-- ersetzt die SVG-Zeile (iPhone braucht PNG) -->
...
<script src="inhalte.js"></script>
<script src="inhalte2.js"></script>
<script src="online/config.js"></script>
<script src="online/netz.js"></script>
<script src="online/lobby.js"></script>
<script src="online/installieren.js"></script>
<script> (function(){ ... bestehendes Spiel-Skript ... })(); </script>
```

## 2. `dispatch` umleiten (wichtigste Änderung)

Die vorhandene Funktion `function dispatch(aktion)` (Abschnitt `// ---------- Aktionen ----------`) in `dispatchLokal` umbenennen
und davor eine neue `dispatch` setzen. Alle Klick-Handler (`onAppClick`, `handlePick`, `handleChoice`, `handleRate`, `onAppInput`, `onAppKeydown`)
rufen weiter `dispatch(...)` – sie müssen nicht angefasst werden.

```js
// ---------- Online ----------
const ONLINE = {an: false};
// Aktionen, die nur das eigene Gerät betreffen (nie übers Netz): Profil, Theme, Menü, Tageskrise, Fortsetzen
const LOKAL_TYPEN = ['profil_name','theme_toggle','menu_oeffnen','menu_schliessen','menu_regeln','menu_zurueck','tageskrise_start',
                     'tageskrise_waehlen','tageskrise_zurueck','fortsetzen','eilmeldung_weg'];

function dispatch(aktion){
  if(!aktion || !aktion.typ) return;
  if(!ONLINE.an || LOKAL_TYPEN.indexOf(aktion.typ) !== -1) return dispatchLokal(aktion);
  KabinettNetz.sendeAktion(aktion);      // Host: führt es sofort aus (fuehreAus unten) · Mitspieler: schickt es an den Host
}
```

Am Ende von `dispatchLokal` stehen schon `speichern(); render();` – am Host passt das. Beim **Host** muss danach der Zustand verteilt werden,
das erledigt `KabinettNetz.sendeAktion` automatisch (ruft `fuehreAus`, danach `hostAenderung`). Wenn der Host lokal etwas ändert, **ohne** `dispatch`
(z. B. Timer-`tick` im `setInterval` in `init()`), ruft man danach `KabinettNetz.hostAenderung()` auf (siehe Schritt 4).

## 3. Netz-Hooks setzen und Zustand empfangen

In `init()` (oder direkt davor) einmal:

```js
KabinettNetz.konfig({
  // Host: Aktion eines Spielers ausführen. spielerId = Absender ('p0'…) oder null
  fuehreAus: function(aktion, spielerId){
    if(!onlineErlaubt(aktion, spielerId)) return state;          // siehe Schritt 5
    dispatchLokal(aktion);
    return state;
  },
  holeZustand: function(){ return state; },
  setzeZustand: function(z){ state = stateNormalisieren(z); render(); },   // nach Host-Wechsel / Neuladen
  sichtFuer: KabinettNetz.standardSicht,
  erlaubt: null
});

KabinettNetz.onZustand(function(sicht, meta){             // nur auf Mitspieler-Geräten
  state = stateNormalisieren(sicht);
  ONLINE.meta = meta;                                      // meta.empfangenUm für den Timer
  render();                                                // NICHT speichern() aufrufen
});
KabinettNetz.onHost(function(info){                        // Host-Wechsel: ich bin jetzt Host / nicht mehr Host
  ONLINE.istHost = info.ich;
  if(info.ich) render();
});
```

`speichern()` am Anfang um `if(ONLINE.an && !KabinettNetz.istHost()) return;` ergänzen (Mitspieler speichern keinen Spielstand; der Host speichert wie bisher,
zusätzlich legt `netz.js` selbst eine Kopie in `kabinett_netz_sitzung` ab).

**Eigene Ansicht des Hosts:** Der Host hat den vollen `state` (inkl. aller Geheimaufträge). Damit er nicht aus Versehen fremde Geheimnisse anzeigt,
rendert die UI sowieso nur Daten des „aktiven Spielers“ – wichtig ist, dass im Online-Modus **jeder nur seine eigene Sicht** zeichnet (Schritt 5).
Für Gewissenhafte: im Host `render()` kurz `const echt = state; state = KabinettNetz.standardSicht(echt, KabinettNetz.meineSpielerId()); … HTML bauen …; state = echt;`.

## 4. Timer (`timerStarten`, `timerTick`, `state.timer`, `timerHTML()`)

* Nur der Host zählt: im `setInterval` in `init()`:
  ```js
  setInterval(function(){
    if(ST) return;
    if(!ONLINE.an){ if(state.timer) dispatch({typ:'tick'}); return; }
    if(KabinettNetz.istHost() && state.timer){ dispatchLokal({typ:'tick'}); KabinettNetz.hostAenderung(); }
    else if(!KabinettNetz.istHost() && state.timer){ render(); }       // Mitspieler: nur Anzeige neu zeichnen
  }, 1000);
  ```
  `hostAenderung()` ist billig: `netz.js` vergleicht den Zustand **ohne `timer.rest`** und sendet nur bei echten Änderungen.
* In `timerHTML()` auf Mitspielern statt `state.timer.rest` die Funktion `KabinettNetz.timerRest(state, ONLINE.meta)` verwenden (zählt lokal herunter).
* Der Aktions-Knopf `data-act="tick" data-n="999"` („Rede beenden“) darf nur der aktive Spieler/Host auslösen (Schritt 5).

## 5. Schutzbildschirme („Gib das Handy an …“) und „Wer ist dran“

Online gibt es kein Weitergeben. Gefundene Stellen (`passHTML(name, titel, text, aktion, knopf, extra)` + zugehörige Aktionen):

| Bereich (Screen-Funktion) | Schutz-Schritt im State | Aktion „Weiter“ | aktiver Spieler |
|---|---|---|---|
| `gruendungScreen` | `gruendungSchritt === 'schutz'` | `gruendung_weiter` | `spieler[gruendungIndex]` |
| `gruendungScreen` (Geheimauftrag zeigen) | `gruendungSchritt === 'geheim'` | `gruendung_geheim_ok` | `spieler[gruendungIndex]` |
| `wahlkampfScreen` | `wahlkampfSchritt` `'karte'`/`'rede'`/`'bewerten'` | `rede_start`, `rede_skip`, `bewerten` | `spieler[wahlkampfIndex]` (Bewertung: alle anderen) |
| `regierenScreen` Abstimmung | `regieren.abstimmungSchritt === 'schutz'` | `abstimmung_schutz_weiter`, dann `abstimmung` | `spieler[regieren.abstimmungIndex]` → **parallel**, s. u. |
| `dilemmaScreen` | `dilemma…schutz` | `dilemma_schutz_weiter`, `dilemma_wahl` … | der betroffene Spieler |
| `skandalScreen` | – | `skandal_ausrede_ende`, `skandal_abstimmung` | Beschuldigter / alle anderen |
| `tvduellScreen` | – | `tvduell_schutz_weiter`, `tvduell_rede_ende`, `tvduell_wahl_schutz_weiter`, `tvduell_wahl` | Redner (`t.redeIndex`) / Wähler (`tvduellWaehler()[t.waehlerIndex]`) |
| `lobbyScreen`/Lobby-Angebot (`state.lobbyOffen`, `lobby_start`) | – | `lobby_schutz_weiter`, `lobby_entscheidung` | `state.lobbyOffen.spielerId` / `l.spielerId` |
| `talkshowScreen` | `talkshow.schritt === 'schutz'` | `talkshow_schutz_weiter`, `talkshow_antwort` | `spieler[t.spielerIndex]` |
| Misstrauensvotum | – | `misstrauensvotum_schutz_weiter`, `misstrauensvotum_stimme` | jeweiliger Wähler |
| Tageskrise/Aufgabe (nur Solo, bleibt offline) | – | `aufgabe_schutz_weiter` … | – |

### 5a. Einfacher Weg (zuerst bauen): seriell, aber ohne Weitergeben

1. Eine Hilfsfunktion `aktiverSpielerId()` baut aus obiger Tabelle die ID des Spielers, der gerade handeln darf (oder `null` = „alle/ Host“, z. B. `wahl_weiter`, `ergebnis_weiter`, `krise_weiter`, `jahresende_weiter`, `koalition_*`, `gesetz_waehlen` → dort darf jeder, am besten der Kanzler/Host).
2. `passHTML(...)` online so ändern, dass es **nicht** das Schutzbild zeigt: Wenn `ONLINE.an`:
   * Bin ich der aktive Spieler (`KabinettNetz.meineSpielerId() === aktiverSpielerId()`)? → Das Schutz-Schritt wird sofort übersprungen: am Anfang von `passHTML` `if(ONLINE.an && istMeinZug()) { dispatch({typ: aktion}); return ''; }` ist unsauber (Aktion beim Rendern) – **besser:** Host-Funktion `onlineSchutzUeberspringen()` nach jedem `dispatchLokal` am Host: solange `state` in einem Schutz-Schritt steht (Tabelle), sofort die „Weiter“-Aktion nachziehen (Schleife, max. 5×). Dann entstehen Schutz-Schritte gar nicht erst.
   * Bin ich NICHT dran? → Statt Schutz/Formular eine Warte-Karte: `'<div class="card center"><div class="kicker">Gerade dran</div><h2>' + esc(name) + '</h2><p class="sub">Warte, bis ' + esc(name) + ' fertig ist …</p></div>'`.
3. Jede Eingabe-Aktion wird am Host geprüft (`onlineErlaubt`):
   ```js
   function onlineErlaubt(aktion, spielerId){
     const aktiv = aktiverSpielerId();                 // null = jeder darf
     if(aktiv && spielerId !== aktiv) return false;     // z. B. 'abstimmung', 'gruendung_partei', 'lobby_entscheidung'
     return true;
   }
   ```
   Ausnahme: `bewerten` (Wahlkampf) und `skandal_abstimmung`/`tvduell_wahl`: alle anderen außer dem Redner dürfen.

### 5b. Parallel (schöner, danach): alle gleichzeitig, Host wartet

Für Abstimmung (`abstimmung`), Talkshow (`talkshow_antwort`), Skandal-Abstimmung, TV-Duell-Wahl, Misstrauensvotum, Lobby-Angebote: Host sammelt alle Eingaben auf einmal.

```js
// Host, wenn regieren.schritt === 'abstimmung' beginnt (in beginneAbstimmung() bzw. danach):
async function onlineAbstimmungSammeln(){
  const ids = state.spieler.map(function(p){ return p.id; });
  const werte = await KabinettNetz.sammeln({
    id: 'abst-' + state.jahr + '-' + Date.now(), titel: 'Abstimmung', typ: 'ja_nein', spielerIds: ids,
    timeoutSek: 90, ersatz: function(){ return false; }              // wer offline/zu langsam ist, stimmt "Nein"
  });                                                                  // -> { p0: true, p1: false, ... }
  ids.forEach(function(id){ stimmeAbgeben(id, !!werte[id]); });        // vorhandene Funktion, schreibt in regieren.stimmen
  speichern(); render(); KabinettNetz.hostAenderung();
}
```
* Mitspieler: `KabinettNetz.onAnfrage(function(a){ … Ja/Nein-Knöpfe zeigen … ; KabinettNetz.sendeEingabe(a.id, true/false); })`. Die Anfrage kommt nur bei den Spielern an, die gefragt sind; `a.typ`/`a.titel`/`a.daten` bestimmen, welche Oberfläche erscheint.
* Die **„Warten auf: Ben, Cleo“-Leiste** kommt automatisch: einmalig `KabinettLobby.wartenLeiste({net: KabinettNetz})` aufrufen.
* Fremde Stimmen bleiben bis `abstimmungAuswerten()` verdeckt (`standardSicht` ersetzt `ja` durch `null`, solange `regieren.ergebnis` leer ist).

## 6. Startbildschirm „Online spielen“, Lobby, Chat

In `startScreen()` einen Knopf ergänzen: `<button class="btn" data-act="online_oeffnen">🌐 Online spielen</button>` (+ in `onAppClick` einen `case 'online_oeffnen'`).
Neue Phase `'online'` (oder ein Overlay-Container):

```js
case 'online_oeffnen': {
  state.phase = 'online'; render(); return;
}
// in screenHTML():  case 'online': return '<div id="online-lobby"></div>';
// in render(), nach app.innerHTML = ...:
if(state.phase === 'online' && !ONLINE.lobby){
  ONLINE.lobby = KabinettLobby.zeige(document.getElementById('online-lobby'), {
    net: KabinettNetz, mindestSpieler: 3,
    onZurueck: function(){ ONLINE.lobby = null; state.phase = 'start'; render(); },
    onStart: onlineStarten
  });
}
```
`onlineStarten(spielerListe)` (nur Host) baut das Spiel aus den Online-Spielern:
```js
function onlineStarten(liste){
  ONLINE.an = true;
  dispatchLokal({typ: 'neu'});
  liste.forEach(function(p){ dispatchLokal({typ: 'spieler_hinzufuegen', name: p.name}); });
  dispatchLokal({typ: 'spieler_weiter', modus: state.entwurf.modus, jahre: state.entwurf.jahre, tempo: state.entwurf.tempo});
  KabinettNetz.zuordnenNachNamen();      // Gerät -> Spieler ('p0'…) über den Namen
  KabinettNetz.sendeJetzt();             // alle bekommen ihre Sicht
}
```
Mitspieler bekommen den Startzustand über `onZustand` (Schritt 3); dort `ONLINE.an = true;` setzen und die Lobby entfernen (`ONLINE.lobby.schliessen()`), sobald `sicht.phase !== 'start' && sicht.phase !== 'online'`.
Der Leise-Modus (Haken in der Lobby, `KabinettNetz.istLeise()`) steuert aus dem Spiel heraus: Redetimer/„Reden“ durch Text-Statements (max. 80 Zeichen) ersetzen (BAUAUFTRAG-4, Abschnitt K).

Chat + Reaktionen: einmal nach Betreten des Raums `KabinettLobby.chatLeiste({net: KabinettNetz})` und `KabinettLobby.wartenLeiste({net: KabinettNetz})` aufrufen
(`onBeigetreten`-Callback der Lobby). Schnell-Reaktionen 👏😂🤡🔥👎 und 12 vorgefertigte Sprüche sind eingebaut (`KabinettNetz.REAKTIONEN`, `SPRUECHE`). Wortfilter für Namen
(`KabinettNetz.filter.pruefeName`) und Chat (`maskiere`) läuft automatisch; auch der Profilname im Start-Screen kann `pruefeName` nutzen.

Einladungslink `?raum=ABCD`: `KabinettLobby.zeige` füllt den Code automatisch vor; wenn `?raum=` in der URL steht, beim Laden direkt `ONLINE`-Lobby öffnen
(`if(KabinettLobby.codeAusLink()) dispatch({typ:'online_oeffnen'});`). Teilen-Knopf (`navigator.share`) ist in der Lobby eingebaut.

Neu laden / Verbindung weg: `KabinettNetz.wiederverbinden()` holt automatisch zurück in den letzten Raum (Host stellt seinen Spielstand aus `localStorage` wieder her,
Mitspieler bekommen ihre Sicht neu). In `init()` beim Start: `KabinettNetz.gespeicherteSitzung()` prüfen und ggf. den Knopf „Zurück in Raum XYZW“ (ist in der Lobby eingebaut) anbieten.
Fällt der Host aus, wird der **älteste verbliebene Spieler** nach ca. 4 s Host (`onHost`-Ereignis, `setzeZustand` wird aufgerufen). Der Host schickt dazu laufend eine Kopie des
vollständigen Spielstands an genau diesen Nachfolger. Kommt der alte Host zurück, wird er normaler Mitspieler.

## 7. PWA / App installieren (Service Worker, Manifest, Icons)

* Dateien (alle schon da): `sw.js` (Wurzel), `manifest.json` (jetzt mit PNG-Icons 192/512 + maskable), `icons/*.png` (erzeugt von `werkzeuge/icons-erzeugen.js` aus `icon.svg`), `online/installieren.js`.
* In `index.html` (`<head>`): `<link rel="manifest" href="manifest.json">` besteht schon; `apple-touch-icon` auf `icons/apple-touch-icon.png` ändern (iPhone kann kein SVG).
* In `init()`: `KabinettInstall.start();` (registriert `sw.js`, zeigt oben „Neue Version verfügbar – Neu laden“, wenn `VERSION` in `sw.js` erhöht wurde).
* Installieren-Knopf im Start-Screen: `<button class="btn btn--ghost" id="install-knopf" hidden>📲 App installieren</button>`, danach in `render()` wenn Start-Screen:
  `const ib = document.getElementById('install-knopf'); if(ib) KabinettInstall.knopfFuer(ib);` – der Knopf erscheint nur, wenn Installieren möglich ist
  (Android/PC-Chrome/Edge: echter Dialog; iPhone/Safari: Anleitung „Teilen → Zum Home-Bildschirm“; schon installiert: bleibt versteckt).
* **Bei jeder Veröffentlichung `VERSION` in `sw.js` hochzählen** (`kabinett-v2` …), sonst sehen Spieler mit installierter App die Änderung erst später. HTML/JS werden „erst Netz, dann Cache“ geladen.
* Wenn neue Dateien dazukommen (z. B. `inhalte3.js`): in `DATEIEN` in `sw.js` eintragen.
* Hosting: Service Worker und „Teilen“/Zwischenablage brauchen **https** (Netlify o. Ä.); auf `localhost` geht es auch.

## 8. Grenzen / Hinweise

* Sicherheit: Realtime-Kanäle sind ohne Login öffentlich. Die Trennung der Geheimnisse schützt vor versehentlichem Spicken, nicht vor Tricksern, die den Code manipulieren. Für Freunde reicht das; sagt es Nick offen.
* Größe: Zustand wird gzip-komprimiert und in 40.000-Zeichen-Stücke geteilt (im Test 160 KB Zufallstext ohne Probleme). Gesendet wird höchstens alle ~90 ms, unveränderte Sichten werden nicht erneut gesendet.
* Der Host-Tab sollte im Vordergrund bleiben (Handy-Browser drosseln Hintergrund-Tabs; bei Rückkehr verbindet `netz.js` automatisch neu). Der Host-Wechsel fängt das ab.
* Supabase Free: gleichzeitige Verbindungen/Nachrichten begrenzt – für Freundesrunden (bis 10) reichlich.
* Selbsttest der Online-Schicht jederzeit: `http://localhost:8801/online/test.html?selbsttest` (35 Prüfungen mit 3 simulierten Spielern, braucht Internet).
* Zwei Tabs manuell: `http://localhost:8801/online/test.html` in zwei Tabs, im ersten „Raum erstellen“, im zweiten Code eingeben.

## Nachtrag (Claude, 9.12.): Privat vs. Gemeinsam
Siehe BAUAUFTRAG-5.md Abschnitt G. `sichtFuer(state, spielerId)` muss zusätzlich Budget, Ausgaben, Angebote und Pläne anderer Spieler entfernen. Show-Bildschirme synchron über einen vom Host gesendeten Startzeitpunkt starten.
