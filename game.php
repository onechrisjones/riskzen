<?php
session_start();
require_once __DIR__ . '/config.php';
if (!isset($_SESSION['player_id']) || !isset($_SESSION['game_id'])) { header('Location: index.php'); exit; }
$DB_PATH = __DIR__ . '/db/games.db';
$pdo = new PDO('sqlite:' . $DB_PATH);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$gid = (int) $_SESSION['game_id'];
$pid = (int) $_SESSION['player_id'];
$my_username = $_SESSION['username'];
$my_emoji = $_SESSION['emoji'];

// Load game
$stmt = $pdo->prepare("SELECT * FROM games WHERE id = ?"); $stmt->execute([$gid]);
$game = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$game) { header('Location: index.php'); exit; }
if ($game['status'] === 'lobby') { header('Location: index.php?pin='.$game['pin']); exit; }

$stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id"); $stmt->execute([$gid]);
$players = $stmt->fetchAll(PDO::FETCH_ASSOC);
$player_map = []; foreach ($players as $p) $player_map[(int)$p['id']] = $p;

$stmt = $pdo->prepare("SELECT * FROM turns WHERE game_id = ? ORDER BY id DESC LIMIT 1"); $stmt->execute([$gid]);
$turn = $stmt->fetch(PDO::FETCH_ASSOC);

$stmt = $pdo->prepare("SELECT * FROM territories WHERE game_id = ?"); $stmt->execute([$gid]);
$territories = []; while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) $territories[$r['name']] = $r;

// Inline SVG with injected fills + glow filter (drawn behind territories, owner color)
$svg = file_get_contents(__DIR__ . '/assets/risk_map.svg');
$svg = preg_replace('/width="[^"]*"/', '', $svg, 1);
$svg = preg_replace('/height="[^"]*"/', '', $svg, 1);
$svg = preg_replace('/<svg([^>]*)>/', '<svg$1 style="background:transparent" preserveAspectRatio="xMidYMid meet"><defs><filter id="territory-glow" color-interpolation-filters="sRGB" x="-50%" y="-50%" width="200%" height="200%" filterUnits="objectBoundingBox"><feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur"/></filter></defs>', $svg, 1);
$svg = str_replace('fill="#FFFFFF"', 'fill="none"', $svg);
$svg = str_replace('stroke="#000000"', 'stroke="none"', $svg);
$svg = preg_replace('/opacity="[^"]*"/', 'opacity="1"', $svg);
foreach ($territories as $tname => $t) {
    $owner = $player_map[(int)$t['owner_player_id']] ?? null;
    $color = $owner ? territory_fill_color($owner['color']) : '#dadce0';
    $svg = str_replace(
        'id="'.$tname.'"',
        'id="'.$tname.'" data-name="'.$tname.'" data-owner="'.(int)$t['owner_player_id'].'" data-armies="'.(int)$t['armies'].'" fill="'.$color.'" class="territory"',
        $svg
    );
}

?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>Risk — <?= htmlspecialchars($game['pin']) ?></title>
<link rel="stylesheet" href="lib/bulma.min.css">
<link rel="stylesheet" href="assets/styles.css">
</head>
<body>

<!-- LEFT DRAWER TOGGLE -->
<button id="drawer-toggle" onclick="toggleDrawer()" title="Players">☰</button>

<!-- LEFT DRAWER -->
<aside id="drawer">
    <div class="drawer-header">
        <span style="font-size:1.4rem">⚔️</span>
        <strong style="color:var(--gold)">Players</strong>
        <button onclick="toggleDrawer()" class="drawer-close">✕</button>
    </div>
    <div id="player-list"></div>
    <div class="drawer-audio-buttons">
        <div class="buttons has-addons">
            <button type="button" id="btn-sound" class="button is-small is-success" title="Sound effects on">🔊 Sound</button>
            <button type="button" id="btn-music" class="button is-small is-success" title="Music on">♪ Music</button>
        </div>
    </div>
</aside>
<div id="drawer-overlay" onclick="toggleDrawer()"></div>

<!-- TOP TURN BAR -->
<div id="topbar">
    <div id="phase-display"></div>
    <div class="phase-steps-wrap"><div id="phase-steps" class="phase-steps"></div></div>
    <div id="player-emoji-bar"></div>
</div>

<!-- MAP: single view, no zoom/pan -->
<div id="map-wrap">
    <div id="map-viewport">
        <?php
        $waterHtml = '<div class="water-bg" aria-hidden="true">';
        if (!empty($WATER_PARTICLES_ENABLED)) {
            for ($i = 0; $i < 5600; $i++) {
                $s = ($i * 257 + 31) % 5600;
                $x = ($s % 97) + (($s % 7) / 7.0) * 2 + 1;
                $y = ((int)($s / 97) / 57.0) * 91 + (($s % 11) / 11.0) * 2 + 2;
                $delay = (($i * 2) % 200) / 10 - 10;
                $waterHtml .= '<span class="particle" style="left:' . $x . '%;top:' . $y . '%;animation-delay:' . $delay . 's"></span>';
            }
        }
        $waterHtml .= '</div>';
        echo $waterHtml . '<div class="map-svg-wrap">' . $svg . '</div><div id="effect-layer" class="effect-layer" aria-hidden="true"></div>';
        ?>
    </div>
</div>

<!-- TERRITORY ACTION CARD -->
<div id="terr-card">
    <button class="tc-close" onclick="closeTerrCard()">✕</button>
    <div id="tc-content"></div>
</div>

<!-- BOTTOM ACTION BAR -->
<div id="actionbar">
    <div id="action-hint"></div>
    <div class="action-btns">
        <div id="dice-display"></div>
        <button id="btn-skip" class="button is-small is-warning is-outlined" onclick="doSkip()" style="display:none">⚔️ Skip Attack</button>
        <button id="btn-end" class="button is-small btn-gold" onclick="doEndTurn()" style="display:none">✅ End Turn</button>
    </div>
</div>

<!-- CARD OVERLAY -->
<div id="card-overlay" onclick="closeCard()">
    <div id="card-modal" onclick="event.stopPropagation()">
        <div id="card-inner">
            <div id="card-type-icon"></div>
            <div id="card-territory"></div>
            <div id="card-type-label"></div>
            <div id="card-footer">🃏 Conquest Card</div>
        </div>
        <button class="button is-small btn-gold mt-2" onclick="closeCard()" style="width:100%">Got it</button>
    </div>
</div>

<!-- INHERITED CARDS OVERLAY -->
<div id="inherited-overlay" onclick="closeInherited()">
    <div id="inherited-modal" onclick="event.stopPropagation()">
        <div id="inherited-title"></div>
        <div id="inherited-cards"></div>
        <button class="button is-small btn-gold mt-3" onclick="closeInherited()" style="width:100%">Got it</button>
    </div>
</div>

<!-- DICE OVERLAY -->
<div id="dice-overlay" onclick="closeDice()">
    <div id="dice-modal" onclick="event.stopPropagation()">
        <div id="dice-attacker"></div>
        <div id="dice-vs">⚔️</div>
        <div id="dice-defender"></div>
        <div id="dice-result"></div>
        <div id="dice-advance" style="display:none">
            <div style="font-size:.85rem;color:var(--dim);margin-top:12px">Move troops into conquered territory:</div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:8px;justify-content:center">
                <input type="number" id="advance-count" min="1" max="1" value="1" style="width:70px;text-align:center;font-weight:700;font-size:1.1rem;border-radius:8px;border:1px solid var(--border);padding:6px;background:var(--bg);color:var(--text)">
                <span id="advance-max-label" style="font-size:.85rem;color:var(--dim)"></span>
            </div>
            <button class="button btn-gold mt-3" id="advance-btn" style="width:100%">Advance</button>
        </div>
        <button class="button is-small is-light mt-3" id="dice-close-btn" onclick="closeDice()" style="width:100%">OK</button>
    </div>
</div>

<!-- TOAST -->
<div id="toasts"></div>

<script>
const GID = <?= $gid ?>;
const MY_PID = <?= $pid ?>;
const MY_EMOJI = '<?= $my_emoji ?>';
const PLAYERS_INIT = <?= json_encode($players) ?>;
// ADJ loaded from game.js
</script>
<script src="scripts/audio.js"></script>
<script src="scripts/game.js"></script>
</body>
</html>
