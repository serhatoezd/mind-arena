# 😈 Mind Arena

Strategie-, Bluff- und Logikspiele im Stil von Reality-Gameshows – allein gegen den Computer oder mit mehreren Leuten abwechselnd am selben Gerät.

**▶ Jetzt spielen: <https://serhatoezd.github.io/mind-arena/>**

## Spiele

| Spiel | Spieler | Worum geht's |
|---|---|---|
| 🃏 **Zahlen-Bluff** | 2–6 | Alle legen geheim eine Karte. Die höchste Zahl, die nur einer gelegt hat, gewinnt. |
| 🔐 **Code-Knacker** | 1–4 | Einen geheimen Farbcode mit Logik knacken – allein oder im Wettlauf. |
| 💰 **Teufels-Auktion** | 2–6 | Geheim um Schätze bieten und Flüchen ausweichen. |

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
- `js/games/` – ein Modul pro Spiel

Kein Build-Schritt nötig – die Seite läuft direkt auf GitHub Pages.

## Geplant

- Online-Modus mit Raumcodes (jeder spielt am eigenen Gerät)
- Weitere Spiele
