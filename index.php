<?php
session_start();
require_once __DIR__ . '/config.php';

// ===== DB INIT =====
$pdo = new PDO('sqlite:' . $DB_PATH);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('PRAGMA foreign_keys = ON');
$pdo->exec("
CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY,
    pin TEXT UNIQUE NOT NULL,
    admin_username TEXT NOT NULL,
    status TEXT DEFAULT 'lobby',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY,
    game_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    emoji TEXT NOT NULL,
    color TEXT NOT NULL,
    connected INTEGER DEFAULT 1,
    active INTEGER DEFAULT 1,
    FOREIGN KEY(game_id) REFERENCES games(id),
    UNIQUE(game_id, username),
    UNIQUE(game_id, emoji)
);
CREATE TABLE IF NOT EXISTS territories (
    id INTEGER PRIMARY KEY,
    game_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    owner_player_id INTEGER DEFAULT 0,
    armies INTEGER DEFAULT 0,
    FOREIGN KEY(game_id) REFERENCES games(id)
);
CREATE TABLE IF NOT EXISTS turns (
    id INTEGER PRIMARY KEY,
    game_id INTEGER NOT NULL,
    current_player_id INTEGER DEFAULT 0,
    phase TEXT DEFAULT 'lobby',
    conquered_this_turn INTEGER DEFAULT 0,
    sets_redeemed INTEGER DEFAULT 0,
    FOREIGN KEY(game_id) REFERENCES games(id)
);
CREATE TABLE IF NOT EXISTS player_cards (
    id INTEGER PRIMARY KEY,
    game_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    territory TEXT,
    FOREIGN KEY(game_id) REFERENCES games(id),
    FOREIGN KEY(player_id) REFERENCES players(id)
);
");

// ===== AJAX LOBBY POLL =====
if (isset($_GET['ajax']) && isset($_GET['pin'])) {
    $pin = strtoupper(trim($_GET['pin']));
    $stmt = $pdo->prepare("SELECT * FROM games WHERE pin = ?"); $stmt->execute([$pin]);
    $g = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$g) { echo json_encode(['status'=>'gone']); exit; }
    $stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id"); $stmt->execute([$g['id']]);
    $ps = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $html = '';
    foreach ($ps as $p) {
        $html .= '<div class="player-card">';
        $html .= '<span class="player-pip" style="background:'.htmlspecialchars($p['color']).'"></span>';
        $html .= '<span class="player-emoji">'.$p['emoji'].'</span>';
        $html .= '<strong>'.htmlspecialchars($p['username']).'</strong>';
        $html .= '</div>';
    }
    header('Content-Type: application/json');
    echo json_encode(['status'=>$g['status'], 'count'=>count($ps), 'html'=>$html]);
    exit;
}

$msg = '';
$msg_type = '';

// ===== PLAYER: JOIN GAME =====
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['join_game'])) {
    $pin = strtoupper(trim($_POST['pin'] ?? ''));
    $username = trim($_POST['username'] ?? '');
    $emoji = $_POST['emoji'] ?? '';
    if (!$pin || !$username || !$emoji) {
        $msg = 'All fields required'; $msg_type = 'danger';
    } else {
        $stmt = $pdo->prepare("SELECT id, status FROM games WHERE pin = ?");
        $stmt->execute([$pin]);
        $game = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$game) { $msg = 'Invalid PIN'; $msg_type = 'danger'; }
        elseif ($game['status'] !== 'lobby') {
            // Rejoin: match exact PIN + username + emoji to existing player
            $gid = (int) $game['id'];
            $stmt = $pdo->prepare("SELECT id FROM players WHERE game_id = ? AND username = ? AND emoji = ?");
            $stmt->execute([$gid, $username, $emoji]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                $_SESSION['player_id'] = (int) $row['id'];
                $_SESSION['game_id'] = $gid;
                $_SESSION['username'] = $username;
                $_SESSION['emoji'] = $emoji;
                header('Location: game.php');
                exit;
            }
            $msg = 'No matching player in this game. Use the same username and emoji you joined with.'; $msg_type = 'warning';
        } else {
            $gid = (int) $game['id'];
            $stmt = $pdo->prepare("SELECT COUNT(*) FROM players WHERE game_id = ?");
            $stmt->execute([$gid]);
            $count = (int) $stmt->fetchColumn();
            if ($count >= 6) { $msg = 'Game is full (6 max)'; $msg_type = 'warning'; }
            else {
                $stmt = $pdo->prepare("SELECT COUNT(*) FROM players WHERE game_id = ? AND username = ?");
                $stmt->execute([$gid, $username]);
                if ((int)$stmt->fetchColumn() > 0) { $msg = 'Username already taken in this game'; $msg_type = 'danger'; }
                else {
                    $stmt = $pdo->prepare("SELECT COUNT(*) FROM players WHERE game_id = ? AND emoji = ?");
                    $stmt->execute([$gid, $emoji]);
                    if ((int)$stmt->fetchColumn() > 0) { $msg = 'Emoji already taken'; $msg_type = 'danger'; }
                    else {
                        $color = $COLORS[$count];
                        $stmt = $pdo->prepare("INSERT INTO players (game_id, username, emoji, color) VALUES (?, ?, ?, ?)");
                        $stmt->execute([$gid, $username, $emoji, $color]);
                        $pid = (int) $pdo->lastInsertId();
                        $_SESSION['player_id'] = $pid;
                        $_SESSION['game_id'] = $gid;
                        $_SESSION['username'] = $username;
                        $_SESSION['emoji'] = $emoji;
                        header('Location: index.php?pin=' . urlencode($pin));
                        exit;
                    }
                }
            }
        }
    }
}

$show_rejoin = isset($_GET['rejoin']);

// ===== LOBBY DATA =====
$lobby_game = null;
$lobby_players = [];
$already_joined = false;
if (isset($_GET['pin'])) {
    $stmt = $pdo->prepare("SELECT * FROM games WHERE pin = ?");
    $stmt->execute([strtoupper($_GET['pin'])]);
    $lobby_game = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($lobby_game) {
        if ($lobby_game['status'] === 'active' && isset($_SESSION['game_id']) && $_SESSION['game_id'] == $lobby_game['id']) {
            header('Location: game.php'); exit;
        }
        $stmt = $pdo->prepare("SELECT * FROM players WHERE game_id = ? ORDER BY id");
        $stmt->execute([$lobby_game['id']]);
        $lobby_players = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $taken_emojis = array_column($lobby_players, 'emoji');
        if (isset($_SESSION['player_id']) && isset($_SESSION['game_id']) && $_SESSION['game_id'] == $lobby_game['id']) {
            $already_joined = true;
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Risk</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bevan&display=swap" rel="stylesheet">
<link rel="stylesheet" href="lib/bulma.min.css">
<style>
:root{--bg:#f5f5f5;--surface:#ffffff;--border:#dadce0;--gold:#4285f4;--gold-dark:#3367d6;--accent-rgb:66,133,244;--text:#202124;--dim:#5f6368}
html,body{background:var(--bg);color:var(--text);min-height:100vh}
.hero{background:linear-gradient(135deg,#e8f0fe,#f0f4f8,#e8f0fe)!important}
.risk-title{font-family:'Bevan',Georgia,serif;font-size:4rem;color:var(--gold);text-shadow:0 2px 20px rgba(var(--accent-rgb),.3);letter-spacing:.02em}
.box{background:var(--surface)!important;border:1px solid var(--border);border-radius:12px}
.input,.select select,.textarea{background:rgba(0,0,0,.03)!important;border-color:var(--border)!important;color:var(--text)!important}
.input:focus,.select select:focus{border-color:var(--gold)!important;box-shadow:0 0 0 2px rgba(var(--accent-rgb),.25)!important}
.input::placeholder{color:var(--dim)!important}
.label{color:var(--dim)!important;font-weight:500}
.btn-gold{background:linear-gradient(180deg,var(--gold),var(--gold-dark))!important;color:#fff!important;border:none!important;font-weight:700}
.btn-gold:hover{background:linear-gradient(180deg,#5a9bf6,#4078e0)!important}
.emoji-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;max-height:200px;overflow-y:auto}
.emoji-btn{font-size:1.5rem;padding:4px;background:rgba(0,0,0,.03);border:2px solid transparent;border-radius:8px;cursor:pointer;text-align:center;transition:all .15s}
.emoji-btn:hover{background:rgba(var(--accent-rgb),.12);border-color:var(--gold)}
.emoji-btn.selected{background:rgba(var(--accent-rgb),.18);border-color:var(--gold);box-shadow:0 0 8px rgba(var(--accent-rgb),.35)}
.emoji-btn.taken{opacity:.25;pointer-events:none;cursor:not-allowed}
.player-card{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:8px;background:rgba(0,0,0,.03);margin-bottom:8px}
.player-pip{width:16px;height:16px;border-radius:50%;border:2px solid var(--border);flex-shrink:0}
.player-emoji{font-size:1.6rem}
.status-badge{display:inline-block;font-size:.7rem;padding:2px 8px;border-radius:10px;font-weight:600;margin-left:8px}
.status-badge.lobby{background:#e8f0fe;color:#4285f4}
.status-badge.active{background:#e6f4ea;color:#34a853}
.loader{display:inline-block;width:20px;height:20px;border:3px solid var(--border);border-top-color:var(--gold);border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
</style>
</head>
<body>

<section class="hero is-fullheight">
<div class="hero-body">
<div class="container" style="max-width:560px">

    <h1 class="risk-title has-text-centered mb-2">RISK</h1>
    <p class="has-text-centered mb-5" style="color:var(--dim)">Classroom Edition</p>

    <?php if ($msg): ?>
    <div class="notification is-<?= $msg_type ?> is-light"><?= $msg ?></div>
    <?php endif; ?>

    <?php if ($lobby_game): ?>
    <!-- ===== LOBBY VIEW ===== -->
    <div class="box">
        <h4 class="title is-5" style="color:var(--gold)">
            Game Lobby — PIN: <code style="color:var(--gold);font-size:1.2em"><?= htmlspecialchars($lobby_game['pin']) ?></code>
            <span class="status-badge <?= $lobby_game['status'] ?>"><?= ucfirst($lobby_game['status']) ?></span>
        </h4>
        <p id="lobby-count" class="mb-4" style="color:var(--dim)"><?= count($lobby_players) ?>/6 players joined</p>

        <div id="lobby-players">
        <?php foreach ($lobby_players as $p): ?>
        <div class="player-card">
            <span class="player-pip" style="background:<?= $p['color'] ?>"></span>
            <span class="player-emoji"><?= $p['emoji'] ?></span>
            <strong><?= htmlspecialchars($p['username']) ?></strong>
        </div>
        <?php endforeach; ?>
        </div>

        <?php if ($already_joined): ?>
        <hr style="border-color:var(--border)">
        <div class="has-text-centered" style="padding:20px 0">
            <p style="font-size:1.4rem"><?= htmlspecialchars($_SESSION['emoji'] ?? '') ?></p>
            <p style="font-weight:600;margin:4px 0"><?= htmlspecialchars($_SESSION['username'] ?? '') ?></p>
            <p style="color:var(--dim);font-size:.9rem;margin-top:12px">Waiting for the game to start...</p>
            <div style="margin-top:8px"><span class="loader"></span></div>
        </div>
        <?php elseif ($lobby_game['status'] === 'lobby' && count($lobby_players) < 6): ?>
        <hr style="border-color:var(--border)">
        <h5 class="title is-6 mt-4" style="color:var(--text)">Join this game</h5>
        <form method="post">
            <input type="hidden" name="join_game" value="1">
            <input type="hidden" name="pin" value="<?= htmlspecialchars($lobby_game['pin']) ?>">
            <div class="field">
                <label class="label">Your Name</label>
                <input class="input" type="text" name="username" placeholder="Pick a cool name" required maxlength="20">
            </div>
            <div class="field">
                <label class="label">Pick Your Emoji</label>
                <input type="hidden" name="emoji" id="selected-emoji" required>
                <div class="emoji-grid" id="emoji-picker">
                    <?php foreach ($EMOJIS as $e):
                        $taken = in_array($e, $taken_emojis ?? []);
                    ?>
                    <div class="emoji-btn <?= $taken ? 'taken' : '' ?>" data-emoji="<?= $e ?>" <?= $taken ? '' : 'onclick="pickEmoji(this)"' ?>><?= $e ?></div>
                    <?php endforeach; ?>
                </div>
            </div>
            <button type="submit" class="button btn-gold is-fullwidth mt-4">Join Game</button>
        </form>
        <?php elseif ($lobby_game['status'] === 'active'): ?>
        <p class="has-text-centered mt-4" style="color:var(--dim)">This game is already in progress.</p>
        <?php endif; ?>
    </div>
    <p class="has-text-centered mt-3"><a href="index.php" style="color:var(--dim)">&larr; Back</a></p>

    <?php else: ?>
    <!-- ===== JOIN FORM or REJOIN FORM ===== -->
    <?php if ($show_rejoin): ?>
    <div class="box">
        <h4 class="title is-5" style="color:var(--gold)">Rejoin game</h4>
        <p class="mb-4" style="color:var(--dim);font-size:.9rem">Enter the same PIN, name, and emoji you used when you joined.</p>
        <form method="post">
            <input type="hidden" name="join_game" value="1">
            <div class="field">
                <label class="label">Game PIN</label>
                <input class="input" type="text" name="pin" placeholder="6-character PIN" required maxlength="6" style="text-transform:uppercase;letter-spacing:.2em;font-size:1.2rem;text-align:center" autofocus>
            </div>
            <div class="field">
                <label class="label">Your Name</label>
                <input class="input" type="text" name="username" placeholder="Same name you used" required maxlength="20">
            </div>
            <div class="field">
                <label class="label">Your Emoji</label>
                <input type="hidden" name="emoji" id="selected-emoji" required>
                <div class="emoji-grid" id="emoji-picker">
                    <?php foreach ($EMOJIS as $e): ?>
                    <div class="emoji-btn" data-emoji="<?= $e ?>" onclick="pickEmoji(this)"><?= $e ?></div>
                    <?php endforeach; ?>
                </div>
            </div>
            <button type="submit" class="button btn-gold is-fullwidth mt-4">Rejoin game</button>
        </form>
        <p class="has-text-centered mt-3"><a href="index.php" style="color:var(--dim)">&larr; Back</a></p>
    </div>
    <?php else: ?>
    <div class="box">
        <form method="get">
            <div class="field">
                <label class="label">Game PIN</label>
                <input class="input" type="text" name="pin" placeholder="Enter 6-character PIN" required maxlength="6" style="text-transform:uppercase;letter-spacing:.2em;font-size:1.2rem;text-align:center" autofocus>
            </div>
            <button type="submit" class="button btn-gold is-fullwidth mt-3">Find Game</button>
        </form>
        <p class="has-text-centered mt-3" style="color:var(--dim)">
            <a href="index.php?rejoin=1" style="color:var(--gold)">Rejoin game</a>
        </p>
    </div>
    <?php endif; ?>
    <?php endif; ?>

</div>
</div>
</section>

<script src="scripts/audio.js"></script>
<script>
function pickEmoji(el) {
    document.querySelectorAll('.emoji-btn').forEach(b => b.classList.remove('selected'));
    el.classList.add('selected');
    document.getElementById('selected-emoji').value = el.dataset.emoji;
}
<?php if ($lobby_game && $lobby_game['status'] === 'lobby'): ?>
// Lobby music (may be blocked until user interaction)
document.addEventListener('DOMContentLoaded', function() {
    if (window.RiskzenAudio && window.RiskzenAudio.getMusicEnabled()) {
        window.RiskzenAudio.playMusic('lobby', { loop: true });
    }
});
// Poll lobby without full page reload (preserves form state)
setInterval(async () => {
    try {
        const r = await fetch('index.php?pin=<?= urlencode($lobby_game['pin']) ?>&ajax=1');
        const d = await r.json();
        if (d.status === 'active') { location.href = 'game.php'; return; }
        const el = document.getElementById('lobby-players');
        if (el && d.html) el.innerHTML = d.html;
        const cnt = document.getElementById('lobby-count');
        if (cnt) cnt.textContent = d.count + '/6 players joined';
    } catch(e) {}
}, 4000);
<?php endif; ?>
</script>
</body>
</html>
