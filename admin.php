<?php
session_start();
require_once __DIR__ . '/config.php';

$pdo = new PDO('sqlite:' . $DB_PATH);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('PRAGMA foreign_keys = ON');

$msg = '';
$msg_type = '';

// ===== LOGIN =====
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['admin_login'])) {
    if ($_POST['password'] === $ADMIN_PASSWORD) {
        $_SESSION['admin_auth'] = true;
    } else {
        $msg = 'Wrong password'; $msg_type = 'danger';
    }
}

// ===== LOGOUT =====
if (isset($_GET['logout'])) {
    unset($_SESSION['admin_auth']);
    header('Location: admin.php'); exit;
}

$logged_in = !empty($_SESSION['admin_auth']);

// ===== CREATE GAME =====
if ($logged_in && $_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['create_game'])) {
    $admin = trim($_POST['admin_username'] ?? '');
    if (strlen($admin) < 2 || strlen($admin) > 20) {
        $msg = 'Name must be 2-20 characters'; $msg_type = 'danger';
    } else {
        $pin = strtoupper(substr(str_shuffle('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'), 0, 6));
        $pdo->prepare("INSERT INTO games (pin, admin_username) VALUES (?, ?)")->execute([$pin, $admin]);
        $game_id = (int) $pdo->lastInsertId();
        $pdo->prepare("INSERT INTO turns (game_id, phase) VALUES (?, 'lobby')")->execute([$game_id]);
        $msg = "Game created! PIN: <strong style='font-size:1.3em;letter-spacing:.15em'>$pin</strong>"; $msg_type = 'success';
    }
}

// ===== START GAME =====
if ($logged_in && $_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['start_game'])) {
    $gid = (int) $_POST['game_id'];
    $stmt = $pdo->prepare("SELECT * FROM games WHERE id = ?"); $stmt->execute([$gid]);
    $g = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($g && $g['status'] === 'lobby') {
        $stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id"); $stmt->execute([$gid]);
        $players = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $n = count($players);
        if ($n >= 2) {
            $ADJ = [
                'alaska'=>1,'northwest_territory'=>1,'greenland'=>1,'alberta'=>1,'ontario'=>1,'quebec'=>1,
                'western_united_states'=>1,'eastern_united_states'=>1,'central_america'=>1,
                'venezuela'=>1,'peru'=>1,'brazil'=>1,'argentina'=>1,
                'north_africa'=>1,'egypt'=>1,'east_africa'=>1,'congo'=>1,'south_africa'=>1,'madagascar'=>1,
                'iceland'=>1,'scandinavia'=>1,'great_britain'=>1,'ukraine'=>1,'northern_europe'=>1,'southern_europe'=>1,'western_europe'=>1,
                'middle_east'=>1,'ural'=>1,'afghanistan'=>1,'india'=>1,'siberia'=>1,'china'=>1,'siam'=>1,
                'yakursk'=>1,'irkutsk'=>1,'mongolia'=>1,'japan'=>1,'kamchatka'=>1,
                'indonesia'=>1,'new_guinea'=>1,'western_australia'=>1,'eastern_australia'=>1,
            ];
            $terrs = array_keys($ADJ);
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
            $msg = "Game started!"; $msg_type = 'success';
        } else {
            $msg = 'Need at least 2 players to start'; $msg_type = 'warning';
        }
    }
}

// ===== DELETE GAME =====
if ($logged_in && $_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['delete_game'])) {
    $gid = (int) $_POST['game_id'];
    $pdo->beginTransaction();
    $pdo->prepare("DELETE FROM player_cards WHERE game_id = ?")->execute([$gid]);
    $pdo->prepare("DELETE FROM territories WHERE game_id = ?")->execute([$gid]);
    $pdo->prepare("DELETE FROM turns WHERE game_id = ?")->execute([$gid]);
    $pdo->prepare("DELETE FROM players WHERE game_id = ?")->execute([$gid]);
    $pdo->prepare("DELETE FROM games WHERE id = ?")->execute([$gid]);
    $pdo->commit();
    $msg = 'Game deleted'; $msg_type = 'info';
}

// ===== LOAD GAMES =====
$games = [];
$players_by_game = [];
$current_by_game = [];
if ($logged_in) {
    $stmt = $pdo->query("SELECT g.*, (SELECT COUNT(*) FROM players p WHERE p.game_id = g.id) AS player_count FROM games g ORDER BY g.created_at DESC");
    $games = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $game_ids = array_column($games, 'id');
    if (!empty($game_ids)) {
        $placeholders = implode(',', array_fill(0, count($game_ids), '?'));
        $stmt = $pdo->prepare("SELECT * FROM players WHERE game_id IN ($placeholders) ORDER BY game_id, id");
        $stmt->execute($game_ids);
        while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $players_by_game[$r['game_id']][] = $r;
        }
        $stmt = $pdo->prepare("SELECT game_id, current_player_id FROM turns WHERE game_id IN ($placeholders)");
        $stmt->execute($game_ids);
        while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $current_by_game[$r['game_id']] = (int)$r['current_player_id'];
        }
    }
}

// ===== AJAX POLL (returns game list HTML) =====
if ($logged_in && isset($_GET['ajax'])) {
    $expanded_id = (int)($_GET['expanded'] ?? 0);
    $html = '';
    foreach ($games as $g) {
        $gid = (int)$g['id'];
        $pc = (int)$g['player_count'];
        $players = $players_by_game[$gid] ?? [];
        $current_pid = $current_by_game[$gid] ?? 0;
        $expanded = ($expanded_id === $gid) ? ' expanded' : '';
        $html .= '<div class="game-block' . $expanded . '" data-game-id="' . $gid . '">';
        $html .= '<div class="game-row">';
        $html .= '<button type="button" class="game-toggle" aria-label="Expand or collapse"><span class="game-toggle-icon">▼</span></button>';
        $html .= '<div class="game-pin">' . htmlspecialchars($g['pin']) . '</div>';
        $html .= '<div><span class="status-badge ' . $g['status'] . '">' . ucfirst($g['status']) . '</span></div>';
        $html .= '<div class="game-meta">' . $pc . ' player' . ($pc !== 1 ? 's' : '') . ' &middot; ' . htmlspecialchars($g['admin_username']) . '</div>';
        $html .= '<div class="game-actions">';
        if ($g['status'] === 'lobby') {
            $html .= '<a href="index.php?pin=' . urlencode($g['pin']) . '" class="button is-small is-light">Lobby</a>';
            if ($pc >= 2) {
                $html .= '<form method="post" style="display:inline"><input type="hidden" name="start_game" value="1"><input type="hidden" name="game_id" value="' . $g['id'] . '"><button type="submit" class="button is-small is-success is-light">Start</button></form>';
            }
        }
        if ($g['status'] === 'active' || $g['status'] === 'ended') {
            $html .= '<a href="watch.php?id=' . $g['id'] . '" class="button is-small is-info is-light">Spectate</a>';
        }
        $html .= '<form method="post" style="display:inline" onsubmit="return confirm(\'Delete this game?\')"><input type="hidden" name="delete_game" value="1"><input type="hidden" name="game_id" value="' . $g['id'] . '"><button type="submit" class="button is-small is-danger is-light">Delete</button></form>';
        $html .= '</div></div>';
        $html .= '<div class="game-details">';
        if ($g['status'] === 'active' || $g['status'] === 'ended') {
            $current_player = null;
            foreach ($players as $p) {
                if ((int)$p['id'] === $current_pid) { $current_player = $p; break; }
            }
            $html .= '<div class="game-details-inner">';
            $html .= '<div class="admin-player-table">';
            foreach ($players as $p) {
                $active = !isset($p['active']) || (int)$p['active'] !== 0;
                $is_current = (int)$p['id'] === $current_pid;
                $html .= '<div class="admin-player-row' . ($active ? '' : ' player-killed') . '">';
                $html .= '<div class="admin-player-info">';
                $html .= '<span class="player-pip" style="background:' . htmlspecialchars($p['color']) . '"></span> ';
                $html .= '<span class="admin-player-name">' . htmlspecialchars($p['username']) . ' ' . $p['emoji'] . '</span>';
                $html .= '</div>';
                $html .= '<div class="admin-player-actions">';
                if ($is_current && $active) {
                    $html .= '<button type="button" class="button is-small is-warning is-light admin-skip-turn" data-game-id="' . $gid . '">SKIP</button> ';
                }
                if ($active) {
                    $html .= '<button type="button" class="button is-small is-danger is-light admin-kill-player" data-game-id="' . $gid . '" data-player-id="' . $p['id'] . '">Kill</button>';
                } else {
                    $html .= '<span class="killed-badge">(out)</span>';
                }
                $html .= '</div></div>';
            }
            $html .= '</div></div>';
        } else {
            $html .= '<div class="game-details-inner"><p style="color:var(--dim);font-size:.9rem">Expand for game details. Admin actions apply to active games.</p></div>';
        }
        $html .= '</div></div>';
    }
    header('Content-Type: application/json');
    echo json_encode(['count' => count($games), 'html' => $html]);
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Risk — Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bevan&display=swap" rel="stylesheet">
<link rel="stylesheet" href="lib/bulma.min.css">
<style>
:root{--bg:#f5f5f5;--surface:#ffffff;--border:#dadce0;--gold:#4285f4;--gold-dark:#3367d6;--accent-rgb:66,133,244;--text:#202124;--dim:#5f6368}
html,body{background:var(--bg);color:var(--text);min-height:100vh}
.hero-head-bar{background:var(--surface);border-bottom:1px solid var(--border);padding:12px 24px;display:flex;align-items:center;justify-content:space-between}
.admin-title{font-family:'Bevan',Georgia,serif;font-size:1.4rem;color:var(--gold);letter-spacing:.02em;font-weight:700}
.box{background:var(--surface)!important;border:1px solid var(--border);border-radius:12px}
.input{background:rgba(0,0,0,.03)!important;border-color:var(--border)!important;color:var(--text)!important}
.input:focus{border-color:var(--gold)!important;box-shadow:0 0 0 2px rgba(var(--accent-rgb),.25)!important}
.input::placeholder{color:var(--dim)!important}
.label{color:var(--dim)!important;font-weight:500}
.btn-gold{background:linear-gradient(180deg,var(--gold),var(--gold-dark))!important;color:#fff!important;border:none!important;font-weight:700}
.btn-gold:hover{background:linear-gradient(180deg,#5a9bf6,#4078e0)!important}
.game-block{margin-bottom:8px;border:1px solid var(--border);border-radius:8px;background:rgba(0,0,0,.02);overflow:hidden}
.game-row{display:flex;align-items:center;gap:12px;padding:12px 14px;flex-wrap:wrap}
.game-toggle{background:transparent;border:none;cursor:pointer;font-size:1rem;color:var(--gold);padding:6px 10px;margin-right:4px;line-height:1;border-radius:4px}
.game-toggle:hover{background:rgba(var(--accent-rgb),.12)}
.game-toggle-icon{display:inline-block;transition:transform .2s}
.game-block.expanded .game-toggle-icon{transform:rotate(180deg)}
.game-pin{font-family:monospace;font-size:1.1rem;font-weight:700;letter-spacing:.1em;color:var(--gold);min-width:90px}
.game-meta{font-size:.82rem;color:var(--dim);flex:1;min-width:120px}
.game-actions{display:flex;gap:6px;flex-wrap:wrap}
.game-details{display:none;border-top:1px solid var(--border);padding:12px 14px;background:rgba(0,0,0,.03)}
.game-block.expanded .game-details{display:block}
.game-details-inner{font-size:.9rem}
.admin-player-table{display:flex;flex-direction:column;gap:0;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--surface)}
.admin-player-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid var(--border);min-height:44px}
.admin-player-row:last-child{border-bottom:none}
.admin-player-row.player-killed{opacity:.65;background:rgba(0,0,0,.02)}
.admin-player-info{display:flex;align-items:center;gap:10px;min-width:0}
.admin-player-info .player-pip{width:12px;height:12px;border-radius:50%;flex-shrink:0;border:1px solid rgba(0,0,0,.12)}
.admin-player-name{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.admin-player-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
.killed-badge{font-size:.75rem;color:var(--dim)}
.status-badge{display:inline-block;font-size:.7rem;padding:2px 8px;border-radius:10px;font-weight:600}
.status-badge.lobby{background:#e8f0fe;color:#4285f4}
.status-badge.active{background:#e6f4ea;color:#34a853}
.status-badge.ended{background:#fce8e6;color:#ea4335}
.admin-toast{position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:200;padding:10px 20px;border-radius:8px;font-size:.9rem;font-weight:500;box-shadow:0 2px 12px rgba(0,0,0,.2);animation:admin-toast-in .25s ease;pointer-events:none}
.admin-toast.success{background:#e6f4ea;color:#1e8e3e;border:1px solid #34a853}
.admin-toast.error{background:#fce8e6;color:#c5221f;border:1px solid #ea4335}
@keyframes admin-toast-in{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}
</style>
</head>
<body>

<?php if (!$logged_in): ?>
<!-- ===== LOGIN ===== -->
<section class="hero is-fullheight">
<div class="hero-body">
<div class="container" style="max-width:400px">
    <h1 style="font-family:'Bevan',Georgia,serif;font-size:2.5rem;color:var(--gold);text-align:center;letter-spacing:.02em;margin-bottom:8px">RISK</h1>
    <p class="has-text-centered mb-5" style="color:var(--dim)">Admin Login</p>

    <?php if ($msg): ?>
    <div class="notification is-<?= $msg_type ?> is-light"><?= $msg ?></div>
    <?php endif; ?>

    <div class="box">
        <form method="post">
            <input type="hidden" name="admin_login" value="1">
            <div class="field">
                <label class="label">Password</label>
                <input class="input" type="password" name="password" placeholder="Enter admin password" required autofocus>
            </div>
            <button type="submit" class="button btn-gold is-fullwidth mt-3">Log In</button>
        </form>
    </div>
</div>
</div>
</section>

<?php else: ?>
<!-- ===== DASHBOARD ===== -->
<div class="hero-head-bar">
    <span class="admin-title">RISK Admin</span>
    <a href="admin.php?logout=1" class="button is-small is-light">Log out</a>
</div>

<div class="container" style="max-width:700px;padding:24px 16px">

    <?php if ($msg): ?>
    <div class="notification is-<?= $msg_type ?> is-light"><?= $msg ?></div>
    <?php endif; ?>

    <!-- CREATE GAME -->
    <div class="box mb-5">
        <h4 class="title is-5" style="color:var(--gold)">Create New Game</h4>
        <form method="post">
            <input type="hidden" name="create_game" value="1">
            <div class="field is-grouped">
                <div class="control is-expanded">
                    <input class="input" type="text" name="admin_username" placeholder="Teacher / admin name" required maxlength="20">
                </div>
                <div class="control">
                    <button type="submit" class="button btn-gold">Create Game</button>
                </div>
            </div>
        </form>
    </div>

    <!-- GAMES LIST -->
    <h4 class="title is-5 mb-3" style="color:var(--text)">Games (<span id="game-count"><?= count($games) ?></span>)</h4>

    <div id="game-list">
    <?php if (empty($games)): ?>
    <p style="color:var(--dim)">No games yet. Create one above.</p>
    <?php endif; ?>

    <?php foreach ($games as $g):
        $gid = (int)$g['id'];
        $players = $players_by_game[$gid] ?? [];
        $current_pid = $current_by_game[$gid] ?? 0;
    ?>
    <div class="game-block" data-game-id="<?= $gid ?>">
        <div class="game-row">
            <button type="button" class="game-toggle" aria-label="Expand or collapse"><span class="game-toggle-icon">▼</span></button>
            <div class="game-pin"><?= htmlspecialchars($g['pin']) ?></div>
            <div>
                <span class="status-badge <?= $g['status'] ?>"><?= ucfirst($g['status']) ?></span>
            </div>
            <div class="game-meta">
                <?= (int)$g['player_count'] ?> player<?= (int)$g['player_count'] !== 1 ? 's' : '' ?>
                &middot; <?= htmlspecialchars($g['admin_username']) ?>
            </div>
            <div class="game-actions">
                <?php if ($g['status'] === 'lobby'): ?>
                    <a href="index.php?pin=<?= urlencode($g['pin']) ?>" class="button is-small is-light">Lobby</a>
                    <?php if ((int)$g['player_count'] >= 2): ?>
                    <form method="post" style="display:inline">
                        <input type="hidden" name="start_game" value="1">
                        <input type="hidden" name="game_id" value="<?= $g['id'] ?>">
                        <button type="submit" class="button is-small is-success is-light">Start</button>
                    </form>
                    <?php endif; ?>
                <?php endif; ?>
                <?php if ($g['status'] === 'active' || $g['status'] === 'ended'): ?>
                    <a href="watch.php?id=<?= $g['id'] ?>" class="button is-small is-info is-light">Spectate</a>
                <?php endif; ?>
                <form method="post" style="display:inline" onsubmit="return confirm('Delete this game?')">
                    <input type="hidden" name="delete_game" value="1">
                    <input type="hidden" name="game_id" value="<?= $g['id'] ?>">
                    <button type="submit" class="button is-small is-danger is-light">Delete</button>
                </form>
            </div>
        </div>
        <div class="game-details">
            <?php if ($g['status'] === 'active' || $g['status'] === 'ended'):
                $current_pid = $current_by_game[$gid] ?? 0;
            ?>
            <div class="game-details-inner">
                <div class="admin-player-table">
                <?php foreach ($players as $p):
                    $active = !isset($p['active']) || (int)$p['active'] !== 0;
                    $is_current = (int)$p['id'] === $current_pid;
                ?>
                    <div class="admin-player-row <?= $active ? '' : 'player-killed' ?>">
                        <div class="admin-player-info">
                            <span class="player-pip" style="background:<?= htmlspecialchars($p['color']) ?>"></span>
                            <span class="admin-player-name"><?= htmlspecialchars($p['username']) ?> <?= $p['emoji'] ?></span>
                        </div>
                        <div class="admin-player-actions">
                            <?php if ($is_current && $active): ?>
                                <button type="button" class="button is-small is-warning is-light admin-skip-turn" data-game-id="<?= $gid ?>">SKIP</button>
                            <?php endif; ?>
                            <?php if ($active): ?>
                                <button type="button" class="button is-small is-danger is-light admin-kill-player" data-game-id="<?= $gid ?>" data-player-id="<?= $p['id'] ?>">Kill</button>
                            <?php else: ?>
                                <span class="killed-badge">(out)</span>
                            <?php endif; ?>
                        </div>
                    </div>
                <?php endforeach; ?>
                </div>
            </div>
            <?php else: ?>
            <div class="game-details-inner"><p style="color:var(--dim);font-size:.9rem">Expand for game details. Admin actions apply to active games.</p></div>
            <?php endif; ?>
        </div>
    </div>
    <?php endforeach; ?>
    </div>

</div>

<div id="admin-toast" class="admin-toast" role="alert" aria-live="polite" style="display:none"></div>

<script>
function showAdminToast(msg, isError) {
    const el = document.getElementById('admin-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'admin-toast ' + (isError ? 'error' : 'success');
    el.style.display = 'block';
    clearTimeout(showAdminToast._t);
    showAdminToast._t = setTimeout(() => { el.style.display = 'none'; }, 3500);
}
function getExpandedId() {
    const block = document.querySelector('#game-list .game-block.expanded');
    return block ? block.getAttribute('data-game-id') || '' : '';
}

async function refreshList() {
    try {
        const expanded = getExpandedId();
        const url = 'admin.php?ajax=1' + (expanded ? '&expanded=' + expanded : '');
        const r = await fetch(url);
        const d = await r.json();
        const el = document.getElementById('game-list');
        const cnt = document.getElementById('game-count');
        if (el && d.html !== undefined) el.innerHTML = d.html || '<p style="color:var(--dim)">No games yet. Create one above.</p>';
        if (cnt) cnt.textContent = d.count;
        bindGameListEvents();
    } catch(e) {}
}

function bindGameListEvents() {
    const list = document.getElementById('game-list');
    if (!list) return;
    list.querySelectorAll('.game-toggle').forEach(btn => {
        btn.onclick = () => {
            const block = btn.closest('.game-block');
            if (block) block.classList.toggle('expanded');
        };
    });
    list.querySelectorAll('.admin-skip-turn').forEach(btn => {
        btn.onclick = async () => {
            const gid = btn.getAttribute('data-game-id');
            if (!gid) return;
            btn.disabled = true;
            try {
                const fd = new FormData();
                fd.append('action', 'admin_skip_turn');
                fd.append('game_id', gid);
                const r = await fetch('api.php', { method: 'POST', body: fd });
                const d = await r.json();
                if (d.ok) {
                    showAdminToast('Done');
                    refreshList();
                } else showAdminToast(d.msg || 'Failed', true);
            } catch(e) { showAdminToast('Request failed', true); }
            btn.disabled = false;
        };
    });
    list.querySelectorAll('.admin-kill-player').forEach(btn => {
        btn.onclick = async () => {
            if (!confirm('Remove this player from the turn order for the rest of the game?')) return;
            const gid = btn.getAttribute('data-game-id');
            const pid = btn.getAttribute('data-player-id');
            if (!gid || !pid) return;
            btn.disabled = true;
            try {
                const fd = new FormData();
                fd.append('action', 'admin_kill_player');
                fd.append('game_id', gid);
                fd.append('player_id', pid);
                const r = await fetch('api.php', { method: 'POST', body: fd });
                const d = await r.json();
                if (d.ok) {
                    showAdminToast('Done');
                    refreshList();
                } else showAdminToast(d.msg || 'Failed', true);
            } catch(e) { showAdminToast('Request failed', true); }
            btn.disabled = false;
        };
    });
}

document.addEventListener('DOMContentLoaded', () => {
    bindGameListEvents();
    setInterval(refreshList, 3000);
});
</script>

<?php endif; ?>

</body>
</html>
