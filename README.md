# Mind Arena

Spiele für Gedächtnis, Rechnen und Logik – allein gegen den Computer oder mit mehreren Leuten abwechselnd am selben Gerät.

**▶ Jetzt spielen: <https://serhatoezd.github.io/mind-arena/>**

## Spiele

| Spiel | Spieler | Worum geht's |
|---|---|---|
| ♠️ **Mind Poker** | 2–6 | 12 Karten merken, dann 3 offene Gemeinschaftskarten, aus dem Gedächtnis verdeckt 2 Karten dazu wählen; die beste Hand bekommt den Punkt. |
| 🧮 **Mind Math** | 1–4 | Eine geheime Rechnung finden; jeder Tipp zeigt, welche Zeichen stimmen. 3 Stufen. |
| 🔗 **Mind Link** | 2 | Steine so legen, dass sich alle Paare noch verbinden lassen; bei „Unmöglich!“ muss der Gegner die Wege zeichnen. 3 Stufen mit 6–9 Farben, wechselnde Formen. |
| 👣 **Mind Path** | 1–4 | Einen kurz aufleuchtenden Weg aus dem Gedächtnis nachtippen; er wird länger und schneller, alle 3 Runden wächst das Feld (bis 8×8, später schräg und mit Sprüngen). |
| ⚡ **Mind Speed** | 2 | Duell am selben Handy: Wer die Aufgabe zuerst richtig löst, bekommt den Punkt. 3 Stufen. |

Mit Countdown, Karten-Aufdeck-Animationen, Soundeffekten (abschaltbar) und Konfetti.

Jeder Platz kann von einem Menschen oder vom Computer besetzt werden.

## Lokal starten

```bash
node server.js
```

Dann <http://localhost:5173> im Browser öffnen.

## Aufbau

- `index.html` – Grundgerüst der Seite
- `css/style.css` – Design
- `js/app.js` – Startseite und Navigation
- `js/common.js` – gemeinsame Bausteine (Spieler-Setup, Geräteübergabe, Rangliste)
- `js/fx.js` – Effekte (Sound, Countdown, Aufdecken, Konfetti)
- `js/games/` – ein Modul pro Spiel
- `tests/` – automatische Tests für Aufgaben, Poker-Wertung, Rechen-Logik und Wege-Suche (`npm test`, braucht nur Node)

Kein Build-Schritt nötig – die Seite läuft direkt auf GitHub Pages.

## Geplant

- Online-Modus mit Raumcodes (jeder spielt am eigenen Gerät)
- Weitere Spiele
