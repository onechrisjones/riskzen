<?php
// ===== RISK ZEN CONFIG =====

// Admin password — change this string to set a new password.
$ADMIN_PASSWORD = 'riskzen';

// Database path
$DB_PATH = __DIR__ . '/db/games.db';

// Player colors (6 max)
$COLORS = ['#ea4335','#4285f4','#34a853','#fbbc04','#9c27b0','#ff9800'];

// Emoji picker options
$EMOJIS = ['🦈','🌴','🔥','👑','🐉','🦁','🌟','⚡','🎯','🏴‍☠️','🦅','🐺','🌊','🎲','🗡️','🛡️','🏰','🎭','🦊','🐻','🦖','🌋','🎪','🚀','💎','🔮','🎸','🦋','🌸','🍀','🦉','🐙','🎩','🪐','🧊','🌈','⭐','🔱','🦚','🐬','🏹','🦇','🍄','🎠','🧭','🪶','🦜','🐯','🦎','🫧'];

// Water background: floating particles (heavy on low-end devices — set true to re-enable)
$WATER_PARTICLES_ENABLED = false;

// Blend a hex color toward white (0 = no change, 0.25 = 25% toward white). Returns hex.
function territory_fill_color($hex, $toward_white = 0.25) {
    $hex = ltrim($hex, '#');
    if (strlen($hex) !== 6) return '#' . $hex;
    $r = hexdec(substr($hex, 0, 2));
    $g = hexdec(substr($hex, 2, 2));
    $b = hexdec(substr($hex, 4, 2));
    $r = (int) round($r * (1 - $toward_white) + 255 * $toward_white);
    $g = (int) round($g * (1 - $toward_white) + 255 * $toward_white);
    $b = (int) round($b * (1 - $toward_white) + 255 * $toward_white);
    return sprintf('#%02x%02x%02x', min(255, $r), min(255, $g), min(255, $b));
}
