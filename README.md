# 🗺️ Risk Zen

**A streamlined, classroom-friendly web version of Risk.**  
Host a game, share a PIN, and play in the browser—no apps, no accounts. Perfect for teachers running games for ~20 players on a LAN.

---

## ✨ What It Is

Risk Zen is a **turn-based, multi-player Risk clone** that runs on a PHP backend (SQLite) and vanilla JS frontend. One host creates a game and gets a **6-character PIN**. Players join from any device by entering the PIN, picking a name and emoji, and then the host starts the game. From there it’s classic Risk: **reinforce → attack → fortify**, with continent bonuses, conquest cards, and a sliding phase indicator.

- **No sign-ups** — join with PIN + name + emoji  
- **2–6 players** per game  
- **Spectator mode** — watch any game by ID  
- **Preview/demo page** — try the UI with mock data  
- **Sound & music** — optional effects and looping lobby music, toggles in the drawer  

---

## 🎮 How to Play

1. **Host:** Open the admin page, create a game, and share the **PIN**.
2. **Players:** Open the main page, enter the PIN, choose a **username** and **emoji**, and join.
3. **Start:** When 2+ players are in, the host clicks **Start** in the admin.
4. **Turns:** Each turn has three phases:
   - **Reinforce** — Place armies (and optionally turn in card sets for bonus armies).
   - **Attack** — Roll dice to attack from your territories into adjacent enemy territories.
   - **Fortify** — Move armies between your adjacent territories (once per turn).
5. **Win** by controlling all 42 territories.

---

## 🛠 Tech Stack

| Layer   | Tech |
|--------|------|
| Backend | PHP 7.4+ (sessions, SQLite) |
| Data    | SQLite (`db/games.db`) |
| Frontend | Vanilla JS, Bulma CSS |
| Map     | Inline SVG (classic Risk-style world map) |

**No Node, no build step.** Drop the folder into a PHP-capable server (e.g. MAMP, XAMPP, or any host with PHP + SQLite) and open `index.php`. The frontend polls `api.php` for game state; all actions (reinforce, attack, fortify, etc.) go through the same API.

---

## 📁 Project Structure

```
riskzen/
├── index.php          # Lobby: join game with PIN, create session
├── game.php           # Main game UI (requires session)
├── watch.php          # Spectator view (game_id in URL)
├── preview.php        # Demo UI with mock data
├── admin.php          # Host: create game, start, delete
├── api.php            # JSON API: state, reinforce, attack, advance, fortify, etc.
├── config.php         # DB path, admin password, colors, emojis, optional particle toggle
├── lib/
│   └── bulma.min.css
├── assets/
│   ├── styles.css     # All app styles (map, topbar, dice, labels, etc.)
│   ├── risk_map.svg   # World map (territories + layers)
│   └── audio/         # Sound effects (.wav) and music (.mp3) for game & lobby
├── scripts/
│   ├── game.js        # Game logic, polling, dice, cards, territory labels
│   ├── audio.js       # Sound/music layer, drawer toggles, localStorage prefs
│   ├── watch.js       # Spectator polling + toasts
│   └── preview.js     # Demo buttons + mock state
└── db/
    └── games.db       # Created on first run (not in repo)
```

---

## 🚀 Setup

1. **Clone or download** this repo into a directory served by PHP (e.g. `htdocs/riskzen`).
2. **PHP 7.4+** with the **SQLite** extension enabled (standard in most PHP installs).
3. **Ensure the `db` folder is writable** so PHP can create `db/games.db` on first run. Create the folder if it doesn’t exist.
4. **Optional:** Edit `config.php`:
   - `$ADMIN_PASSWORD` — password for the admin page (change before any public or shared use)
   - `$DB_PATH` — path to the SQLite file (default: `db/games.db`)
   - `$COLORS` / `$EMOJIS` — player colors and emoji picker list
   - `$WATER_PARTICLES_ENABLED` — set to `true` for animated water particles (heavier on low-end devices)
5. Open in browser:
   - **Players:** `http://your-server/riskzen/`
   - **Admin:** `http://your-server/riskzen/admin.php`
   - **Preview:** `http://your-server/riskzen/preview.php`
   - **Spectate:** `http://your-server/riskzen/watch.php?game_id=123` (use a real game ID)

---

## 🎯 Features in the UI

- **Phase stepper** — Bulma-style capsule with a sliding pill showing the current phase (Reinforce / Attack / Fortify); pill color matches the current player.
- **Territory glow** — Soft glow behind each territory in the owner’s color; **current player’s** territories pulse faster and with more contrast.
- **Territory labels** — Name (italic, spaced, below the bubble) + troop count in a pill; labels are semi-transparent until you hover the territory (or its label), then they brighten.
- **Dice roll** — After an attack, a short “rolling” animation (random 0.8–3 s) before the result is revealed.
- **Continent outline** — When one player owns a whole continent, its border is highlighted in their color.
- **Conquest cards** — Earned on first conquest per turn; turn in sets of three during Reinforce for bonus armies (escalating schedule).
- **Responsive layout** — Topbar, drawer for player list, bottom action bar; works on desktop and tablets.

---

## 🔊 Sound & Music

The game includes optional **sound effects** (dice, attacks, cards, phase changes, victory/defeat) and **music** (lobby, “joined” jingle, victory sting). All audio is driven by `scripts/audio.js`.

- **Toggles:** In the game (and spectator/watch) screen, open the **drawer** (player list) and use the **Sound** and **Music** buttons to turn effects and music on or off. Preferences are stored in `localStorage` (`riskzen_sound`, `riskzen_music`) and persist across sessions.
- **Lobby music** loops on the main game screen, the spectate (watch) screen, and the preview/demo page. Music respects the Music toggle.
- **Browser autoplay:** Many browsers block autoplay until the user has interacted with the page. If music doesn’t start, click anywhere or interact once; the game will play lobby music when appropriate after that.

---

## 📜 Rules (vs Classic Risk)

- **Setup:** Territories are assigned randomly (one per player, round-robin) with 1 army each; no manual placement phase.
- **Reinforcement:** `max(3, floor(territories/3))` plus continent bonuses; card turn-in is optional (no forced turn-in at 5+ cards).
- **Combat:** Attacker 1–3 dice, defender 1–2 dice; defender always rolls max (no choice). One conquest card per turn when you take at least one territory.
- **Fortify:** One move per turn between two adjacent friendly territories.
- **Cards:** Valid sets (same type, three types, or wilds) turned in during Reinforce only; escalating bonus; no territory-match bonus. Eliminated players’ cards go to the conqueror.

---

## 🌐 Browser & Requirements

- **Modern browsers** (Chrome, Firefox, Safari, Edge) with JavaScript enabled.
- **Sound** uses the Web Audio / HTML5 Audio APIs; no plugins required. If sound doesn’t play, check the Sound/Music toggles in the drawer and ensure the browser allows audio (e.g. after a click).

---

## ⚠️ Troubleshooting

| Issue | What to try |
|-------|-------------|
| **“Database error” or game won’t start** | Ensure the `db` directory exists and is writable by the web server. |
| **No sound / no music** | Use the Sound and Music buttons in the drawer; they may be off. Some browsers mute until the user has clicked or tapped the page. |
| **Admin page 404** | Use the full URL, e.g. `http://your-server/riskzen/admin.php`. |
| **Players can’t join** | Confirm they’re using the correct 6-character PIN from the admin “Create game” screen and the same base URL (including port) as the host. |

---

## 🔒 Security Note

Designed for **trusted LAN / classroom use**. The API accepts `player_id` and `game_id` from the request (for same-browser multi-tab testing). For a public deployment you’d want to tie actions to session or tokens and harden admin auth.

---

## 📄 License

Use and modify as you like. No warranty.

---

**Risk Zen** — *Conquer the map, one territory at a time.*
