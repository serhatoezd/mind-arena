# 😈 Mind Arena

Strategie-, Bluff- und Logikspiele im Stil von Reality-Gameshows – allein gegen den Computer oder mit mehreren Leuten abwechselnd am selben Gerät.

**▶ Jetzt spielen: <https://serhatoezd.github.io/mind-arena/>**

## Spiele

| Spiel | Spieler | Worum geht's |
|---|---|---|
| 🃏 **Zahlen-Bluff** | 2–6 | Die höchste einzigartige Zahl holt den Topf – mit Jackpot, Underdog-Regel und Doppel-Joker. |
| 🧠 **Gedächtnis-Poker** | 2–6 | Gemeinschaftskarten merken, dann geheim 2 von 3 eigenen Karten wählen und Chips setzen. |
| 💎 **Neon-Auktion** | 2–6 | Geheim um Schätze, Schild und Dieb bieten und Flüchen ausweichen. |
| 🔐 **Code-Knacker** | 1–4 | Farbcode knacken – 3 Stufen, Hinweise, Highscore oder Wettrennen über mehrere Runden. |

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

Kein Build-Schritt nötig – die Seite läuft direkt auf GitHub Pages.

## Geplant

- Online-Modus mit Raumcodes (jeder spielt am eigenen Gerät)
- Weitere Spiele
