<?php
session_start();
require_once __DIR__ . '/config.php';
if (empty($_SESSION['admin_auth'])) { header('Location: admin.php'); exit; }

$DB_PATH = __DIR__ . '/db/games.db';
$pdo = new PDO('sqlite:' . $DB_PATH);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$gid = (int) ($_GET['id'] ?? 0);
if (!$gid) { header('Location: admin.php'); exit; }

$stmt = $pdo->prepare("SELECT * FROM games WHERE id = ?"); $stmt->execute([$gid]);
$game = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$game) { header('Location: admin.php'); exit; }

$stmt_all = $pdo->query("SELECT id, pin, admin_username, status FROM games ORDER BY id DESC");
$all_games = $stmt_all->fetchAll(PDO::FETCH_ASSOC);

$stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id"); $stmt->execute([$gid]);
$players = $stmt->fetchAll(PDO::FETCH_ASSOC);
$player_map = []; foreach ($players as $p) $player_map[(int)$p['id']] = $p;

$stmt = $pdo->prepare("SELECT * FROM territories WHERE game_id = ?"); $stmt->execute([$gid]);
$territories = []; while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) $territories[$r['name']] = $r;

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
<title>Risk — Spectating <?= htmlspecialchars($game['admin_username']) ?> (<?= htmlspecialchars($game['pin']) ?>)</title>
<link rel="stylesheet" href="lib/bulma.min.css">
<link rel="stylesheet" href="assets/styles.css">
</head>
<body>

<button id="drawer-toggle" onclick="toggleDrawer()" title="Players">&#9776;</button>

<aside id="drawer">
    <div class="drawer-header">
        <span style="font-size:1.4rem">&#9876;&#65039;</span>
        <strong style="color:var(--accent)">Players</strong>
        <button onclick="toggleDrawer()" class="drawer-close">&times;</button>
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

<div id="topbar">
    <div id="phase-display"></div>
    <div class="phase-steps-wrap"><div id="phase-steps" class="phase-steps"></div></div>
    <div id="player-emoji-bar"></div>
</div>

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

<div id="actionbar">
    <div id="action-hint" style="color:var(--dim);font-size:.85rem;display:flex;align-items:center;gap:10px;flex:1;min-width:0">
        <span>Spectating</span>
        <label class="watch-game-select-wrap">
            <select id="watch-game-select" class="watch-game-select" onchange="var v=this.value;if(v) location.href='watch.php?id='+v;" title="Switch game">
                <?php foreach ($all_games as $g): ?>
                <option value="<?= (int)$g['id'] ?>" <?= (int)$g['id'] === $gid ? 'selected' : '' ?>><?= htmlspecialchars($g['admin_username']) ?> — <?= htmlspecialchars($g['pin']) ?> — <?= ucfirst($g['status']) ?></option>
                <?php endforeach; ?>
            </select>
        </label>
    </div>
    <div class="action-btns">
        <a href="admin.php" class="button is-small is-light">&larr; Admin</a>
    </div>
</div>

<div id="toasts"></div>

<script>
const GID = <?= $gid ?>;
const PLAYERS_INIT = <?= json_encode($players) ?>;
</script>
<script src="scripts/audio.js"></script>
<script src="scripts/watch.js"></script>
</body>
</html>
