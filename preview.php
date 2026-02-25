<?php
/**
 * Preview page — same game UI with mock data. No session or DB required.
 * Open http://localhost:8888/riskzen/preview.php to see layout without starting a game.
 */
require_once __DIR__ . '/config.php';
$ALL_TERRITORIES = [
    'alaska','northwest_territory','greenland','alberta','ontario','quebec',
    'western_united_states','eastern_united_states','central_america','venezuela','peru','brazil','argentina',
    'north_africa','egypt','east_africa','congo','south_africa','madagascar',
    'iceland','scandinavia','great_britain','ukraine','northern_europe','southern_europe','western_europe',
    'middle_east','ural','afghanistan','india','siberia','china','siam','yakursk','irkutsk','mongolia','japan','kamchatka',
    'indonesia','new_guinea','western_australia','eastern_australia',
];

$players = [
    ['id'=>'1','username'=>'You','emoji'=>'👑','color'=>'#ea4335'],
    ['id'=>'2','username'=>'Opponent A','emoji'=>'🐉','color'=>'#4285f4'],
    ['id'=>'3','username'=>'Opponent B','emoji'=>'🦁','color'=>'#34a853'],
];
$player_map = [1=>$players[0], 2=>$players[1], 3=>$players[2]];

// Assign territories to players (1–3) with 1–5 armies for a nice preview
$territories = [];
$i = 0;
foreach ($ALL_TERRITORIES as $tname) {
    $owner = ($i % 3) + 1;
    $armies = ($i % 4) + 1;
    if ($tname === 'alaska' || $tname === 'brazil') $armies = 5; // show 🏰
    $territories[$tname] = ['name'=>$tname,'owner_player_id'=>$owner,'armies'=>$armies];
    $i++;
}

$game = ['pin'=>'PREVIEW','status'=>'active'];
$turn = ['current_player_id'=>1,'phase'=>'reinforce'];

// Inline SVG with injected fills + glow filter (same as game.php)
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
<title>Risk — Preview</title>
<link rel="stylesheet" href="lib/bulma.min.css">
<link rel="stylesheet" href="assets/styles.css">
</head>
<body>

<button id="drawer-toggle" onclick="toggleDrawer()" title="Players">☰</button>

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

<!-- TERRITORY ACTION CARD -->
<div id="terr-card">
    <button class="tc-close" onclick="closeTerrCard()">✕</button>
    <div id="tc-content"></div>
</div>

<div id="actionbar">
    <div id="action-hint"></div>
    <div class="action-btns">
        <div id="dice-display"></div>
        <button class="button is-small is-outlined demo-btn" onclick="demoReinforce()" title="Reinforce: rain troops">➕ Reinforce</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoFortify()" title="Fortify: move troops A→B">➡️ Fortify</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoRollDice()" title="Dice roll">🎲 Roll Dice</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoConquest()" title="Territory conquered">🏰 Conquest</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoCard()" title="Conquest card earned">🃏 Card</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoPhase()" title="Cycle phase">🔄 Phase</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoToast()" title="Toast notification">💬 Toast</button>
        <button class="button is-small is-outlined demo-btn" onclick="demoGameOver()" title="Game Over screen">🏆 Win</button>
    </div>
</div>

<!-- CONQUEST CARD MODAL -->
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

<!-- DICE OVERLAY -->
<div id="dice-overlay" onclick="closeDice()">
    <div id="dice-modal" onclick="event.stopPropagation()">
        <div id="dice-attacker"></div>
        <div id="dice-vs">⚔️</div>
        <div id="dice-defender"></div>
        <div id="dice-result"></div>
        <button class="button btn-gold mt-3" onclick="closeDice()" style="width:100%">Got it</button>
    </div>
</div>

<!-- GAME OVER OVERLAY -->
<div id="gameover-overlay" onclick="closeGameOver()">
    <div id="gameover-modal" onclick="event.stopPropagation()">
        <div class="go-trophy">🏆</div>
        <div class="go-title">VICTORY!</div>
        <div class="go-player"><span id="go-emoji"></span> <span id="go-name"></span></div>
        <div class="go-subtitle">has conquered the world</div>
        <button class="button btn-gold mt-4" onclick="closeGameOver()" style="width:100%">Back to Map</button>
    </div>
</div>

<div id="toasts"></div>

<script>
const PREVIEW = true;
const MY_PID = 1;
const PLAYERS_INIT = <?= json_encode($players) ?>;
const TERRITORIES_INIT = <?= json_encode($territories) ?>;
const TURN_INIT = <?= json_encode($turn) ?>;
</script>
<script src="scripts/audio.js"></script>
<script src="scripts/preview.js"></script>
</body>
</html>
