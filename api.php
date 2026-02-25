<?php
session_start();
$DB_PATH = __DIR__ . '/db/games.db';
$pdo = new PDO('sqlite:' . $DB_PATH);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('PRAGMA foreign_keys = ON');

// One-time migration: add players.active for "kill player" (skip all future turns)
try {
    $pdo->exec('ALTER TABLE players ADD COLUMN active INTEGER DEFAULT 1');
} catch (Throwable $e) {
    // Column already exists
}

header('Content-Type: application/json');
$action = $_GET['action'] ?? $_POST['action'] ?? '';

// Allow player_id from request (supports same-browser multi-tab testing)
$REQ_PID = (int) ($_GET['player_id'] ?? $_POST['player_id'] ?? 0);
$REQ_GID = (int) ($_GET['game_id'] ?? $_POST['game_id'] ?? 0);

// ===== TERRITORY ADJACENCY GRAPH =====
$ADJ = [
    'alaska'=>['northwest_territory','alberta','kamchatka'],
    'northwest_territory'=>['alaska','greenland','alberta','ontario','quebec'],
    'greenland'=>['northwest_territory','ontario','quebec','iceland'],
    'alberta'=>['alaska','northwest_territory','ontario','western_united_states'],
    'ontario'=>['northwest_territory','greenland','alberta','quebec','western_united_states','eastern_united_states'],
    'quebec'=>['northwest_territory','greenland','ontario','eastern_united_states'],
    'western_united_states'=>['alberta','ontario','eastern_united_states','central_america'],
    'eastern_united_states'=>['ontario','quebec','western_united_states','central_america'],
    'central_america'=>['western_united_states','eastern_united_states','venezuela'],
    'venezuela'=>['central_america','peru','brazil'],
    'peru'=>['venezuela','brazil','argentina'],
    'brazil'=>['venezuela','peru','argentina','north_africa'],
    'argentina'=>['peru','brazil'],
    'north_africa'=>['brazil','western_europe','southern_europe','egypt','east_africa','congo'],
    'egypt'=>['north_africa','southern_europe','middle_east','east_africa'],
    'east_africa'=>['north_africa','egypt','middle_east','congo','south_africa','madagascar'],
    'congo'=>['north_africa','east_africa','south_africa'],
    'south_africa'=>['east_africa','congo','madagascar'],
    'madagascar'=>['east_africa','south_africa'],
    'iceland'=>['greenland','great_britain','scandinavia'],
    'scandinavia'=>['iceland','great_britain','ukraine','northern_europe'],
    'great_britain'=>['iceland','scandinavia','northern_europe','western_europe'],
    'ukraine'=>['scandinavia','northern_europe','southern_europe','middle_east','ural','afghanistan'],
    'northern_europe'=>['scandinavia','great_britain','ukraine','southern_europe','western_europe'],
    'southern_europe'=>['northern_europe','western_europe','ukraine','middle_east','north_africa','egypt'],
    'western_europe'=>['great_britain','northern_europe','southern_europe','north_africa'],
    'middle_east'=>['egypt','east_africa','southern_europe','ukraine','afghanistan','india'],
    'ural'=>['ukraine','afghanistan','siberia','china'],
    'afghanistan'=>['ukraine','middle_east','ural','india','china'],
    'india'=>['middle_east','afghanistan','china','siam'],
    'siberia'=>['ural','china','yakursk','irkutsk','mongolia'],
    'china'=>['ural','afghanistan','india','siberia','siam','mongolia'],
    'siam'=>['india','china','indonesia'],
    'yakursk'=>['siberia','irkutsk','kamchatka'],
    'irkutsk'=>['siberia','yakursk','mongolia','kamchatka'],
    'mongolia'=>['siberia','china','irkutsk','japan','kamchatka'],
    'japan'=>['mongolia','kamchatka'],
    'kamchatka'=>['alaska','yakursk','irkutsk','mongolia','japan'],
    'indonesia'=>['siam','new_guinea','western_australia'],
    'new_guinea'=>['indonesia','western_australia','eastern_australia'],
    'western_australia'=>['indonesia','new_guinea','eastern_australia'],
    'eastern_australia'=>['new_guinea','western_australia'],
];

$CONTINENTS = [
    'North America' => ['bonus'=>5, 'territories'=>['alaska','northwest_territory','greenland','alberta','ontario','quebec','western_united_states','eastern_united_states','central_america']],
    'South America' => ['bonus'=>2, 'territories'=>['venezuela','peru','brazil','argentina']],
    'Europe' => ['bonus'=>5, 'territories'=>['iceland','scandinavia','great_britain','ukraine','northern_europe','southern_europe','western_europe']],
    'Africa' => ['bonus'=>3, 'territories'=>['north_africa','egypt','east_africa','congo','south_africa','madagascar']],
    'Asia' => ['bonus'=>7, 'territories'=>['middle_east','ural','afghanistan','india','siberia','china','siam','yakursk','irkutsk','mongolia','japan','kamchatka']],
    'Australia' => ['bonus'=>2, 'territories'=>['indonesia','new_guinea','western_australia','eastern_australia']],
];

$ALL_TERRITORIES = array_keys($ADJ);

// Card set bonus schedule (escalating)
$SET_BONUSES = [4, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

// ===== HELPERS =====
function json_ok($data = []) { echo json_encode(array_merge(['ok'=>true], $data)); exit; }
function json_err($msg) { echo json_encode(['ok'=>false, 'msg'=>$msg]); exit; }

function get_game_state($pdo, $game_id) {
    $stmt = $pdo->prepare("SELECT * FROM games WHERE id = ?"); $stmt->execute([$game_id]);
    $g = $stmt->fetch(PDO::FETCH_ASSOC); if (!$g) return null;
    $stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id"); $stmt->execute([$game_id]);
    $g['players'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $stmt = $pdo->prepare("SELECT * FROM territories WHERE game_id = ?"); $stmt->execute([$game_id]);
    $g['territories'] = []; while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) $g['territories'][$r['name']] = $r;
    $stmt = $pdo->prepare("SELECT * FROM turns WHERE game_id = ? ORDER BY id DESC LIMIT 1"); $stmt->execute([$game_id]);
    $g['turn'] = $stmt->fetch(PDO::FETCH_ASSOC);
    return $g;
}

function calc_reinforce_bonus($pdo, $gid, $pid) {
    global $CONTINENTS;
    $stmt = $pdo->prepare("SELECT name FROM territories WHERE game_id = ? AND owner_player_id = ?");
    $stmt->execute([$gid, $pid]);
    $my_terrs = $stmt->fetchAll(PDO::FETCH_COLUMN);
    $bonus = max(3, intdiv(count($my_terrs), 3));
    foreach ($CONTINENTS as $cdata) {
        $owns_all = true;
        foreach ($cdata['territories'] as $ct) {
            if (!in_array($ct, $my_terrs)) { $owns_all = false; break; }
        }
        if ($owns_all) $bonus += $cdata['bonus'];
    }
    return $bonus;
}

function draw_card($pdo, $gid, $pid) {
    global $ALL_TERRITORIES;
    $types = ['infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry','infantry',
              'cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry','cavalry',
              'artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery','artillery',
              'wild','wild'];
    $type = $types[array_rand($types)];
    $terr = ($type === 'wild') ? null : $ALL_TERRITORIES[array_rand($ALL_TERRITORIES)];
    $pdo->prepare("INSERT INTO player_cards (game_id, player_id, type, territory) VALUES (?,?,?,?)")
        ->execute([$gid, $pid, $type, $terr]);
    return ['type' => $type, 'territory' => $terr];
}

function get_player_cards($pdo, $gid, $pid) {
    $stmt = $pdo->prepare("SELECT id, type, territory FROM player_cards WHERE game_id = ? AND player_id = ? ORDER BY id");
    $stmt->execute([$gid, $pid]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function find_valid_sets($cards) {
    $n = count($cards);
    $sets = [];
    for ($i = 0; $i < $n - 2; $i++) {
        for ($j = $i + 1; $j < $n - 1; $j++) {
            for ($k = $j + 1; $k < $n; $k++) {
                $trio = [$cards[$i], $cards[$j], $cards[$k]];
                $types = array_map(fn($c) => $c['type'], $trio);
                $non_wild = array_filter($types, fn($t) => $t !== 'wild');
                $wilds = count($types) - count($non_wild);
                $unique_non_wild = array_unique(array_values($non_wild));

                $valid = false;
                if (count($unique_non_wild) === 1 && (count($non_wild) + $wilds) === 3) $valid = true;
                if (count($unique_non_wild) === 3) $valid = true;
                if (count($unique_non_wild) === 2 && $wilds >= 1) $valid = true;
                if ($wilds >= 2) $valid = true;

                if ($valid) {
                    $sets[] = array_map(fn($c) => (int)$c['id'], $trio);
                }
            }
        }
    }
    return $sets;
}

// ===== POLL / STATE =====
if ($action === 'state') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $g = get_game_state($pdo, $gid);
    if (!$g) json_err('Game not found');

    $my_cards = $pid ? get_player_cards($pdo, $gid, $pid) : [];
    $valid_sets = find_valid_sets($my_cards);
    $rl_key = "reinforce_left_{$pid}";
    $reinforce_left = $_SESSION[$rl_key] ?? null;

    if ($g['turn']['phase'] === 'reinforce' && (int)$g['turn']['current_player_id'] === $pid && $reinforce_left === null) {
        $reinforce_left = calc_reinforce_bonus($pdo, $gid, $pid);
        $_SESSION[$rl_key] = $reinforce_left;
    }

    json_ok([
        'status' => $g['status'],
        'players' => $g['players'],
        'territories' => $g['territories'],
        'turn' => $g['turn'],
        'my_cards' => $my_cards,
        'can_redeem' => count($valid_sets) > 0,
        'reinforce_left' => ($g['turn']['phase'] === 'reinforce' && (int)$g['turn']['current_player_id'] === $pid) ? ($reinforce_left ?? 0) : null,
    ]);
}

// ===== START GAME =====
if ($action === 'start') {
    $gid = (int) ($_POST['game_id'] ?? $_GET['game_id'] ?? 0);
    $g = get_game_state($pdo, $gid);
    if (!$g || $g['status'] !== 'lobby') json_err('Cannot start');
    $players = $g['players'];
    $n = count($players);
    if ($n < 2) json_err('Need 2+ players');

    $terrs = $ALL_TERRITORIES;
    shuffle($terrs);
    $pdo->beginTransaction();
    foreach ($terrs as $i => $tname) {
        $owner = $players[$i % $n];
        $pdo->prepare("INSERT INTO territories (game_id, name, owner_player_id, armies) VALUES (?,?,?,1)")
            ->execute([$gid, $tname, $owner['id']]);
    }
    $pdo->prepare("UPDATE turns SET current_player_id = ?, phase = 'reinforce', conquered_this_turn = 0, sets_redeemed = 0 WHERE game_id = ?")
        ->execute([$players[0]['id'], $gid]);
    $pdo->prepare("UPDATE games SET status = 'active' WHERE id = ?")->execute([$gid]);
    $pdo->commit();

    $redirect = $_POST['redirect'] ?? $_GET['redirect'] ?? 'game.php';
    if (!headers_sent()) { header('Location: ' . $redirect); exit; }
    json_ok();
}

// ===== REDEEM CARDS =====
if ($action === 'redeem_cards') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    if (!$gid || !$pid) json_err('Not in game');
    $g = get_game_state($pdo, $gid);
    if (!$g || $g['turn']['phase'] !== 'reinforce' || (int)$g['turn']['current_player_id'] !== $pid) json_err('Can only redeem during reinforce on your turn');

    $my_cards = get_player_cards($pdo, $gid, $pid);
    $valid_sets = find_valid_sets($my_cards);
    if (empty($valid_sets)) json_err('No valid card set to turn in');

    $set_ids = $valid_sets[0];
    $sets_redeemed = (int)($g['turn']['sets_redeemed'] ?? 0);
    global $SET_BONUSES;
    $bonus = $SET_BONUSES[min($sets_redeemed, count($SET_BONUSES) - 1)];

    $pdo->beginTransaction();
    foreach ($set_ids as $cid) {
        $pdo->prepare("DELETE FROM player_cards WHERE id = ? AND player_id = ?")->execute([$cid, $pid]);
    }
    $pdo->prepare("UPDATE turns SET sets_redeemed = sets_redeemed + 1 WHERE game_id = ?")->execute([$gid]);

    $rl_key = "reinforce_left_{$pid}";
    if (!isset($_SESSION[$rl_key])) {
        $_SESSION[$rl_key] = calc_reinforce_bonus($pdo, $gid, $pid);
    }
    $_SESSION[$rl_key] += $bonus;

    $pdo->commit();
    json_ok(['bonus' => $bonus, 'remaining' => $_SESSION[$rl_key]]);
}

// ===== REINFORCE (place armies) =====
if ($action === 'reinforce') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $terr_name = $_GET['territory'] ?? $_POST['territory'] ?? '';
    $count = max(1, (int) ($_GET['armies'] ?? $_POST['armies'] ?? 1));
    if (!$gid || !$pid) json_err('Not in game');
    $g = get_game_state($pdo, $gid);
    if (!$g || $g['turn']['phase'] !== 'reinforce' || (int)$g['turn']['current_player_id'] !== $pid) json_err('Not your turn / wrong phase');
    $t = $g['territories'][$terr_name] ?? null;
    if (!$t || (int)$t['owner_player_id'] !== $pid) json_err('Not your territory');

    $rl_key = "reinforce_left_{$pid}";
    if (!isset($_SESSION[$rl_key])) {
        $_SESSION[$rl_key] = calc_reinforce_bonus($pdo, $gid, $pid);
    }
    if ($_SESSION[$rl_key] < $count) json_err('Not enough armies left');

    $pdo->prepare("UPDATE territories SET armies = armies + ? WHERE game_id = ? AND name = ?")->execute([$count, $gid, $terr_name]);
    $_SESSION[$rl_key] -= $count;

    if ($_SESSION[$rl_key] <= 0) {
        unset($_SESSION[$rl_key]);
        $pdo->prepare("UPDATE turns SET phase = 'attack' WHERE game_id = ?")->execute([$gid]);
    }
    json_ok(['remaining' => $_SESSION[$rl_key] ?? 0]);
}

// ===== ATTACK =====
if ($action === 'attack') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $from = $_GET['from'] ?? '';
    $to = $_GET['to'] ?? '';
    if (!$gid || !$pid) json_err('Not in game');
    $g = get_game_state($pdo, $gid);
    if (!$g || $g['turn']['phase'] !== 'attack' || (int)$g['turn']['current_player_id'] !== $pid) json_err('Not your turn');
    $ft = $g['territories'][$from] ?? null;
    $tt = $g['territories'][$to] ?? null;
    if (!$ft || !$tt) json_err('Invalid territories');
    if ((int)$ft['owner_player_id'] !== $pid) json_err('Not your territory');
    if ((int)$tt['owner_player_id'] === $pid) json_err('Cannot attack yourself');
    if (!in_array($to, $ADJ[$from] ?? [])) json_err('Not adjacent');
    if ((int)$ft['armies'] < 2) json_err('Need 2+ armies to attack');

    $att_count = min(3, (int)$ft['armies'] - 1);
    $def_count = min(2, (int)$tt['armies']);
    $att_dice = []; for ($i = 0; $i < $att_count; $i++) $att_dice[] = rand(1, 6);
    $def_dice = []; for ($i = 0; $i < $def_count; $i++) $def_dice[] = rand(1, 6);
    rsort($att_dice); rsort($def_dice);

    $att_loss = $def_loss = 0;
    for ($i = 0; $i < min(count($att_dice), count($def_dice)); $i++) {
        if ($att_dice[$i] > $def_dice[$i]) $def_loss++; else $att_loss++;
    }

    $pdo->beginTransaction();
    $pdo->prepare("UPDATE territories SET armies = armies - ? WHERE game_id = ? AND name = ?")->execute([$att_loss, $gid, $from]);
    $pdo->prepare("UPDATE territories SET armies = armies - ? WHERE game_id = ? AND name = ?")->execute([$def_loss, $gid, $to]);

    $conquered = false;
    $card_earned = null;
    $cards_inherited = [];
    $eliminated_player = null;
    $min_advance = 0;
    $max_advance = 0;
    $defender_pid = (int) $tt['owner_player_id'];

    $stmt = $pdo->prepare("SELECT armies FROM territories WHERE game_id = ? AND name = ?"); $stmt->execute([$gid, $to]);
    $remaining_def = (int) $stmt->fetchColumn();
    if ($remaining_def <= 0) {
        $pdo->prepare("UPDATE territories SET owner_player_id = ?, armies = 0 WHERE game_id = ? AND name = ?")->execute([$pid, $gid, $to]);
        $conquered = true;

        $stmt2 = $pdo->prepare("SELECT armies FROM territories WHERE game_id = ? AND name = ?"); $stmt2->execute([$gid, $from]);
        $from_armies = (int) $stmt2->fetchColumn();
        $min_advance = $att_count;
        $max_advance = $from_armies - 1;
        if ($min_advance > $max_advance) $min_advance = $max_advance;

        $stmt_turn = $pdo->prepare("SELECT conquered_this_turn FROM turns WHERE game_id = ? ORDER BY id DESC LIMIT 1");
        $stmt_turn->execute([$gid]);
        $already_conquered = (int)$stmt_turn->fetchColumn();
        if ($already_conquered === 0) {
            $card_earned = draw_card($pdo, $gid, $pid);
            $pdo->prepare("UPDATE turns SET conquered_this_turn = 1 WHERE game_id = ?")->execute([$gid]);
        }

        // Check if defender is eliminated
        $stmt_elim = $pdo->prepare("SELECT COUNT(*) FROM territories WHERE game_id = ? AND owner_player_id = ?");
        $stmt_elim->execute([$gid, $defender_pid]);
        if ((int)$stmt_elim->fetchColumn() === 0) {
            // Transfer all defender's cards to attacker
            $stmt_cards = $pdo->prepare("SELECT id, type, territory FROM player_cards WHERE game_id = ? AND player_id = ?");
            $stmt_cards->execute([$gid, $defender_pid]);
            $cards_inherited = $stmt_cards->fetchAll(PDO::FETCH_ASSOC);
            if (!empty($cards_inherited)) {
                $pdo->prepare("UPDATE player_cards SET player_id = ? WHERE game_id = ? AND player_id = ?")
                    ->execute([$pid, $gid, $defender_pid]);
            }
            $eliminated_player = $defender_pid;
        }

        // Win check
        $stmt_win = $pdo->prepare("SELECT COUNT(DISTINCT owner_player_id) FROM territories WHERE game_id = ?"); $stmt_win->execute([$gid]);
        if ((int)$stmt_win->fetchColumn() === 1) {
            $pdo->prepare("UPDATE games SET status = 'ended' WHERE id = ?")->execute([$gid]);
            $pdo->prepare("UPDATE turns SET phase = 'end' WHERE game_id = ?")->execute([$gid]);
        }
    }
    $pdo->commit();

    json_ok([
        'att_dice'=>$att_dice, 'def_dice'=>$def_dice,
        'att_loss'=>$att_loss, 'def_loss'=>$def_loss,
        'conquered'=>$conquered, 'card_earned'=>$card_earned,
        'cards_inherited'=>$cards_inherited, 'eliminated_player'=>$eliminated_player,
        'from'=>$from, 'to'=>$to,
        'min_advance'=>$min_advance, 'max_advance'=>$max_advance
    ]);
}

// ===== ADVANCE (move troops into conquered territory) =====
if ($action === 'advance') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $from = $_GET['from'] ?? '';
    $to = $_GET['to'] ?? '';
    $count = max(1, (int) ($_GET['count'] ?? 1));
    if (!$gid || !$pid) json_err('Not in game');
    $g = get_game_state($pdo, $gid);
    if (!$g || (int)$g['turn']['current_player_id'] !== $pid) json_err('Not your turn');
    $ft = $g['territories'][$from] ?? null;
    $tt = $g['territories'][$to] ?? null;
    if (!$ft || !$tt) json_err('Invalid territories');
    if ((int)$ft['owner_player_id'] !== $pid || (int)$tt['owner_player_id'] !== $pid) json_err('Both must be yours');
    if ((int)$tt['armies'] !== 0) json_err('Territory already has troops');
    if ((int)$ft['armies'] - $count < 1) json_err('Must leave at least 1 army behind');

    $pdo->beginTransaction();
    $pdo->prepare("UPDATE territories SET armies = armies - ? WHERE game_id = ? AND name = ?")->execute([$count, $gid, $from]);
    $pdo->prepare("UPDATE territories SET armies = ? WHERE game_id = ? AND name = ?")->execute([$count, $gid, $to]);

    $stmt = $pdo->prepare("SELECT COUNT(DISTINCT owner_player_id) FROM territories WHERE game_id = ?"); $stmt->execute([$gid]);
    if ((int)$stmt->fetchColumn() === 1) {
        $pdo->prepare("UPDATE games SET status = 'ended' WHERE id = ?")->execute([$gid]);
        $pdo->prepare("UPDATE turns SET phase = 'end' WHERE game_id = ?")->execute([$gid]);
    }
    $pdo->commit();
    json_ok();
}

// Helper: get the conquest card earned this turn (if any)
function get_turn_card($pdo, $gid, $pid, $turn) {
    if ((int)($turn['conquered_this_turn'] ?? 0) !== 1) return null;
    $stmt = $pdo->prepare("SELECT id, type, territory FROM player_cards WHERE game_id = ? AND player_id = ? ORDER BY id DESC LIMIT 1");
    $stmt->execute([$gid, $pid]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

// ===== SKIP ATTACK → FORTIFY =====
if ($action === 'skip_attack') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $g = get_game_state($pdo, $gid);
    if ($g && $g['turn']['phase'] === 'attack' && (int)$g['turn']['current_player_id'] === $pid) {
        $pdo->prepare("UPDATE turns SET phase = 'fortify' WHERE game_id = ?")->execute([$gid]);
    }
    json_ok();
}

// ===== FORTIFY =====
if ($action === 'fortify') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $from = $_GET['from'] ?? '';
    $to = $_GET['to'] ?? '';
    $count = max(1, (int) ($_GET['count'] ?? 1));
    $g = get_game_state($pdo, $gid);
    if (!$g || $g['turn']['phase'] !== 'fortify' || (int)$g['turn']['current_player_id'] !== $pid) json_err('Wrong phase/player');
    $ft = $g['territories'][$from] ?? null;
    $tt = $g['territories'][$to] ?? null;
    if (!$ft || !$tt || (int)$ft['owner_player_id'] !== $pid || (int)$tt['owner_player_id'] !== $pid) json_err('Both must be yours');
    if (!in_array($to, $ADJ[$from] ?? [])) json_err('Not adjacent');
    if ((int)$ft['armies'] - $count < 1) json_err('Must leave at least 1');

    $card_earned = get_turn_card($pdo, $gid, $pid, $g['turn']);

    $pdo->prepare("UPDATE territories SET armies = armies - ? WHERE game_id = ? AND name = ?")->execute([$count, $gid, $from]);
    $pdo->prepare("UPDATE territories SET armies = armies + ? WHERE game_id = ? AND name = ?")->execute([$count, $gid, $to]);
    advance_turn($pdo, $gid);
    json_ok(['card_earned' => $card_earned]);
}

// ===== END TURN =====
if ($action === 'end_turn') {
    $gid = $REQ_GID ?: (int) ($_SESSION['game_id'] ?? 0);
    $pid = $REQ_PID ?: (int) ($_SESSION['player_id'] ?? 0);
    $g = get_game_state($pdo, $gid);
    if (!$g || (int)$g['turn']['current_player_id'] !== $pid) json_err('Not your turn');

    $card_earned = get_turn_card($pdo, $gid, $pid, $g['turn']);

    advance_turn($pdo, $gid);
    json_ok(['card_earned' => $card_earned]);
}

function advance_turn($pdo, $gid) {
    $g = get_game_state($pdo, $gid);
    $players = $g['players'];
    $current = (int) $g['turn']['current_player_id'];
    // Only consider active players (not "killed") for turn order
    $ids = [];
    foreach ($players as $p) {
        if (isset($p['active']) && (int)$p['active'] === 0) continue;
        $ids[] = (int)$p['id'];
    }
    if (empty($ids)) return;
    $idx = array_search($current, $ids);
    if ($idx === false) $idx = -1;
    for ($i = 1; $i <= count($ids); $i++) {
        $next_idx = ($idx + $i) % count($ids);
        $next_pid = $ids[$next_idx];
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM territories WHERE game_id = ? AND owner_player_id = ?");
        $stmt->execute([$gid, $next_pid]);
        if ((int)$stmt->fetchColumn() > 0) {
            $pdo->prepare("UPDATE turns SET current_player_id = ?, phase = 'reinforce', conquered_this_turn = 0 WHERE game_id = ?")
                ->execute([$next_pid, $gid]);
            unset($_SESSION["reinforce_left_{$current}"]);
            unset($_SESSION["reinforce_left_{$next_pid}"]);
            return;
        }
    }
}

// ===== ADMIN: SKIP CURRENT TURN (once) =====
if ($action === 'admin_skip_turn') {
    if (empty($_SESSION['admin_auth'])) json_err('Admin only');
    $gid = (int) ($_GET['game_id'] ?? $_POST['game_id'] ?? 0);
    if (!$gid) json_err('game_id required');
    $g = get_game_state($pdo, $gid);
    if (!$g) json_err('Game not found');
    if ($g['status'] !== 'active') json_err('Game not active');
    advance_turn($pdo, $gid);
    $g2 = get_game_state($pdo, $gid);
    json_ok(['current_player_id' => (int)($g2['turn']['current_player_id'] ?? 0)]);
}

// ===== ADMIN: KILL PLAYER (skip all future turns) =====
if ($action === 'admin_kill_player') {
    if (empty($_SESSION['admin_auth'])) json_err('Admin only');
    $gid = (int) ($_GET['game_id'] ?? $_POST['game_id'] ?? 0);
    $pid = (int) ($_GET['player_id'] ?? $_POST['player_id'] ?? 0);
    if (!$gid || !$pid) json_err('game_id and player_id required');
    $stmt = $pdo->prepare("SELECT id FROM players WHERE id = ? AND game_id = ?");
    $stmt->execute([$pid, $gid]);
    if (!$stmt->fetch()) json_err('Player not in game');
    $pdo->prepare("UPDATE players SET active = 0 WHERE id = ? AND game_id = ?")->execute([$pid, $gid]);
    $g = get_game_state($pdo, $gid);
    if ((int)($g['turn']['current_player_id'] ?? 0) === $pid) advance_turn($pdo, $gid);
    json_ok();
}

json_err('Unknown action: ' . $action);
