// ===== RISK ZEN — AUDIO =====
// Base path relative to site root (game.php, watch.php, index.php are at root)
const AUDIO_BASE = 'assets/audio/';

const STORAGE_SOUND = 'riskzen_sound';
const STORAGE_MUSIC = 'riskzen_music';

// Event key → filename or array of filenames (random pick)
const SOUND_MAP = {
    reinforce: ['coin.wav', 'coin_3.wav', 'coin_4.wav'],
    card_earned: ['card_draw_1.wav', 'card_draw_2.wav', 'card_draw_3.wav'],
    card_redeem: ['card_fan.wav', 'card_fan_2.wav'],
    dice_reveal: ['dice_roll_1.wav', 'dice_roll_2.wav', 'dice_roll_3.wav', 'dice_roll_4.wav'],
    dice_roll: ['dice_shake_2.wav', 'dice_shake_3.wav', 'dice_shake_4.wav'],
    attack_win: ['sword_clash.wav', 'sword_clash_2.wav', 'explosion_small.wav'],
    attack_lose: ['grand_piano_negative_quick.wav'],
    conquest: ['explosion_quick.wav', 'explosion_small.wav', 'explosion_medium.wav', 'explosion_large.wav'],
    elimination: ['grand_piano_negative_long.wav'],
    your_turn: ['grand_piano_chime_positive.wav'],
    phase: ['grand_piano_chime_quick.wav'],
    error: ['grand_piano_negative_quick.wav'],
    defeat: ['grand_piano_defeated.wav'],
    victory_sting: ['applause.wav'],
    click: ['item_equip.wav', 'weapon_equip_short.wav'],
    end_turn: ['grand_piano_chime_quick.wav'],
    skip: ['weapon_unequip.wav'],
};

const MUSIC_MAP = {
    lobby: 'lobby.mp3',
    joined: 'joined.mp3',
    victory: 'victory.mp3',
};

let currentMusic = null;

function getSoundEnabled() {
    try {
        const v = localStorage.getItem(STORAGE_SOUND);
        return v === null || v === 'true';
    } catch (e) { return true; }
}

function getMusicEnabled() {
    try {
        const v = localStorage.getItem(STORAGE_MUSIC);
        return v === null || v === 'true';
    } catch (e) { return true; }
}

function setSoundEnabled(on) {
    try { localStorage.setItem(STORAGE_SOUND, on ? 'true' : 'false'); } catch (e) {}
    updateDrawerButtons();
}

function setMusicEnabled(on) {
    try { localStorage.setItem(STORAGE_MUSIC, on ? 'true' : 'false'); } catch (e) {}
    if (!on && currentMusic) {
        currentMusic.pause();
        currentMusic = null;
    }
    updateDrawerButtons();
}

function playSound(key) {
    if (!getSoundEnabled()) return;
    const files = SOUND_MAP[key];
    if (!files) return;
    const file = Array.isArray(files) ? files[Math.floor(Math.random() * files.length)] : files;
    const src = AUDIO_BASE + file;
    try {
        const a = new Audio(src);
        a.volume = 0.7;
        a.play().catch(() => {});
    } catch (e) {}
}

function playMusic(key, opts) {
    if (!getMusicEnabled()) return;
    const file = MUSIC_MAP[key];
    if (!file) return;
    if (currentMusic) {
        currentMusic.pause();
        currentMusic = null;
    }
    const src = AUDIO_BASE + file;
    try {
        const a = new Audio(src);
        a.volume = 0.5;
        if (opts && opts.loop) a.loop = true;
        currentMusic = a;
        a.play().catch(() => {});
        a.addEventListener('ended', () => { if (currentMusic === a) currentMusic = null; });
    } catch (e) {}
}

function stopMusic() {
    if (currentMusic) {
        currentMusic.pause();
        currentMusic = null;
    }
}

function updateDrawerButtons() {
    const soundBtn = document.getElementById('btn-sound');
    const musicBtn = document.getElementById('btn-music');
    if (soundBtn) {
        soundBtn.classList.toggle('is-success', getSoundEnabled());
        soundBtn.classList.toggle('is-light', !getSoundEnabled());
        soundBtn.title = getSoundEnabled() ? 'Sound effects on' : 'Sound effects off';
    }
    if (musicBtn) {
        musicBtn.classList.toggle('is-success', getMusicEnabled());
        musicBtn.classList.toggle('is-light', !getMusicEnabled());
        musicBtn.title = getMusicEnabled() ? 'Music on' : 'Music off';
    }
}

function initAudioButtons() {
    updateDrawerButtons();
    const soundBtn = document.getElementById('btn-sound');
    const musicBtn = document.getElementById('btn-music');
    if (soundBtn) soundBtn.addEventListener('click', () => setSoundEnabled(!getSoundEnabled()));
    if (musicBtn) musicBtn.addEventListener('click', () => setMusicEnabled(!getMusicEnabled()));
}

window.RiskzenAudio = {
    playSound,
    playMusic,
    stopMusic,
    getSoundEnabled,
    getMusicEnabled,
    setSoundEnabled,
    setMusicEnabled,
    initAudioButtons,
    SOUND_MAP,
    MUSIC_MAP,
};

document.addEventListener('DOMContentLoaded', initAudioButtons);
