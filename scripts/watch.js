// ===== RISK ZEN — SPECTATOR (watch.js) =====

const PRETTY = {
    alaska:'Alaska',northwest_territory:'NW Territory',greenland:'Greenland',alberta:'Alberta',
    ontario:'Ontario',quebec:'Quebec',western_united_states:'W. United States',eastern_united_states:'E. United States',
    central_america:'Central America',venezuela:'Venezuela',peru:'Peru',brazil:'Brazil',argentina:'Argentina',
    north_africa:'N. Africa',egypt:'Egypt',east_africa:'E. Africa',congo:'Congo',south_africa:'S. Africa',
    madagascar:'Madagascar',iceland:'Iceland',scandinavia:'Scandinavia',great_britain:'Great Britain',
    ukraine:'Ukraine',northern_europe:'N. Europe',southern_europe:'S. Europe',western_europe:'W. Europe',
    middle_east:'Middle East',ural:'Ural',afghanistan:'Afghanistan',india:'India',siberia:'Siberia',
    china:'China',siam:'SE Asia',yakursk:'Yakutsk',irkutsk:'Irkutsk',mongolia:'Mongolia',japan:'Japan',
    kamchatka:'Kamchatka',indonesia:'Indonesia',new_guinea:'New Guinea',
    western_australia:'W. Australia',    eastern_australia:'E. Australia'
};

// Blend hex color toward white (0.25 = 25% toward white) for territory fill
function muteColor(hex, pct = 0.25) {
    const h = String(hex).replace(/^#/, '');
    if (h.length !== 6) return hex;
    const n = (s, e) => parseInt(h.slice(s, e), 16);
    const r = Math.round(n(0, 2) * (1 - pct) + 255 * pct);
    const g = Math.round(n(2, 4) * (1 - pct) + 255 * pct);
    const b = Math.round(n(4, 6) * (1 - pct) + 255 * pct);
    return '#' + [r, g, b].map(x => Math.min(255, x).toString(16).padStart(2, '0')).join('');
}

// Continent definitions (match game.js / api.php) — for continent-owned visuals
const CONTINENTS = {
    'North America': ['alaska','northwest_territory','greenland','alberta','ontario','quebec','western_united_states','eastern_united_states','central_america'],
    'South America': ['venezuela','peru','brazil','argentina'],
    'Europe': ['iceland','scandinavia','great_britain','ukraine','northern_europe','southern_europe','western_europe'],
    'Africa': ['north_africa','egypt','east_africa','congo','south_africa','madagascar'],
    'Asia': ['middle_east','ural','afghanistan','india','siberia','china','siam','yakursk','irkutsk','mongolia','japan','kamchatka'],
    'Australia': ['indonesia','new_guinea','western_australia','eastern_australia']
};

const PHASE_ICON = { lobby:'dice', draft:'dice', reinforce:'+', attack:'swords', fortify:'arrow', end:'trophy' };
const PHASE_LABEL = { lobby:'Lobby', draft:'Draft', reinforce:'Reinforce', attack:'Attack', fortify:'Fortify', end:'Game Over' };
const PHASE_ORDER = ['reinforce','attack','fortify'];
const PHASE_EMOJI = { reinforce:'➕', attack:'⚔️', fortify:'➡️', end:'🏆' };

let G = { status:'lobby', players:PLAYERS_INIT, territories:{}, turn:{current_player_id:0, phase:'lobby'} };
let prevState = null;

let glowConfig = { color: 'rgba(255,255,255,0.35)', duration: '2.5s', enabled: true };
function setGlowConfig(opts) {
    if (opts && typeof opts === 'object') {
        if (opts.color !== undefined) glowConfig.color = opts.color;
        if (opts.duration !== undefined) glowConfig.duration = opts.duration;
        if (opts.enabled !== undefined) glowConfig.enabled = !!opts.enabled;
    }
    const wrap = document.getElementById('map-wrap');
    if (wrap) {
        wrap.style.setProperty('--territory-glow-color', glowConfig.color);
        wrap.style.setProperty('--territory-pulse-duration', glowConfig.duration);
        wrap.classList.toggle('glow-enabled', glowConfig.enabled);
    }
}

function getContinentByTerritory(tname) {
    for (const [cname, terrs] of Object.entries(CONTINENTS))
        if (terrs.includes(tname)) return cname;
    return null;
}

function getContinentOwnership() {
    const out = {};
    for (const [cname, terrs] of Object.entries(CONTINENTS)) {
        const owners = terrs.map(t => (G.territories[t] && G.territories[t].owner_player_id) || null).filter(Boolean);
        const unique = [...new Set(owners.map(String))];
        if (unique.length === 1 && terrs.every(t => String((G.territories[t] || {}).owner_player_id) === unique[0]))
            out[cname] = unique[0];
    }
    return out;
}

function toggleDrawer() { document.getElementById('drawer').classList.toggle('open'); }

function escapeHtml(s) {
    if (s == null || s === undefined) return '';
    const t = document.createElement('div');
    t.textContent = s;
    return t.innerHTML;
}

function currentPlayer() {
    return G.players.find(p => parseInt(p.id) === parseInt(G.turn.current_player_id));
}

function toast(msg, ms=4000) {
    const d = document.createElement('div');
    d.className = 'toast'; d.innerHTML = msg;
    document.getElementById('toasts').appendChild(d);
    setTimeout(() => d.remove(), ms);
}

// ===== TERRITORY GLOW LAYER (behind all territories, owner color) =====
function ensureTerritoryGlowLayer() {
    const layer = document.querySelector('#layer4');
    if (!layer) return;
    let glowsGroup = document.getElementById('territory-glows');
    if (!glowsGroup) {
        glowsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        glowsGroup.id = 'territory-glows';
        glowsGroup.style.pointerEvents = 'none';
        layer.insertBefore(glowsGroup, layer.firstChild);
    }
    const ns = 'http://www.w3.org/2000/svg';
    const currentPid = G.turn ? parseInt(G.turn.current_player_id) : null;
    document.querySelectorAll('.territory').forEach(el => {
        const name = el.id;
        const t = G.territories[name];
        const owner = t ? G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id)) : null;
        const fillColor = owner ? muteColor(owner.color) : '#dadce0';
        const isCurrentPlayer = owner && currentPid !== null && parseInt(owner.id) === currentPid;
        let glowPath = glowsGroup.querySelector('#glow-' + name);
        if (!glowPath) {
            glowPath = document.createElementNS(ns, 'path');
            glowPath.id = 'glow-' + name;
            glowPath.setAttribute('d', el.getAttribute('d') || '');
            glowPath.setAttribute('stroke', 'none');
            glowPath.setAttribute('filter', 'url(#territory-glow)');
            glowsGroup.appendChild(glowPath);
        }
        glowPath.setAttribute('fill', fillColor);
        glowPath.setAttribute('class', isCurrentPlayer ? 'glow-current-player' : '');
    });
}

// ===== RENDER =====
function render() {
    const phase = G.turn ? G.turn.phase : 'lobby';
    const cp = currentPlayer();

    ensureTerritoryGlowLayer();

    const pd = document.getElementById('phase-display');
    if (G.status === 'ended') pd.innerHTML = '🏆 <span style="color:var(--win)">Game Over!</span>';
    else if (cp) pd.innerHTML = escapeHtml(cp.emoji) + ' ' + escapeHtml(cp.username);
    else pd.innerHTML = 'Waiting...';

    renderPhaseSteps(phase);
    const phaseStepsEl = document.getElementById('phase-steps');
    if (phaseStepsEl) phaseStepsEl.style.setProperty('--current-player-color', cp?.color || '');

    document.getElementById('player-emoji-bar').innerHTML = G.players.map(p => {
        const active = parseInt(p.id) === parseInt(G.turn?.current_player_id);
        const pipStyle = active ? ` style="--pip-color:${p.color}"` : '';
        return `<span class="emoji-pip ${active?'active':''}" title="${escapeHtml(p.username)}"${pipStyle}><span class="pip-ring"></span>${escapeHtml(p.emoji)}</span>`;
    }).join('');

    document.getElementById('player-list').innerHTML = G.players.map(p => {
        const isCurrent = parseInt(p.id) === parseInt(G.turn?.current_player_id);
        const myTerrs = Object.values(G.territories).filter(t => parseInt(t.owner_player_id) === parseInt(p.id));
        const totalArmies = myTerrs.reduce((s,t) => s + parseInt(t.armies), 0);
        const isEliminated = myTerrs.length === 0;
        return `<div class="p-card ${isCurrent?'current':''} ${isEliminated?'eliminated':''}">
            <span class="p-pip" style="background:${p.color}"></span>
            <span class="p-emoji">${escapeHtml(p.emoji)}</span>
            <div>
                <div class="p-name">${escapeHtml(p.username)}${isCurrent?' 👑':''}</div>
                <div class="p-stats">🗺️ ${myTerrs.length} · ⚔️ ${totalArmies}</div>
            </div>
        </div>`;
    }).join('');

    const continentOwnership = getContinentOwnership();
    document.querySelectorAll('.territory').forEach(el => {
        const name = el.id;
        const t = G.territories[name];
        if (!t) return;
        const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
        el.style.fill = owner ? muteColor(owner.color) : 'var(--border)';
        el.dataset.owner = t.owner_player_id;
        el.dataset.armies = t.armies;
        const cname = getContinentByTerritory(name);
        const continentOwner = cname ? continentOwnership[cname] : null;
        const isContinentOwned = continentOwner && String(t.owner_player_id) === String(continentOwner);
        el.classList.toggle('continent-owned', !!isContinentOwned);
        if (isContinentOwned && owner) {
            el.style.setProperty('--continent-stroke', owner.color);
        } else {
            el.style.removeProperty('--continent-stroke');
        }
    });

    renderArmyLabels();
}

function positionPhaseIndicator() {
    const c = document.getElementById('phase-steps');
    if (!c) return;
    const indicator = c.querySelector('.phase-steps-indicator');
    const activeStep = c.querySelector('.phase-step.active');
    if (indicator) {
        if (activeStep) {
            const trackRect = c.getBoundingClientRect();
            const stepRect = activeStep.getBoundingClientRect();
            indicator.style.left = (stepRect.left - trackRect.left) + 'px';
            indicator.style.width = stepRect.width + 'px';
            indicator.style.opacity = '1';
        } else {
            indicator.style.opacity = '0';
        }
    }
}
function renderPhaseSteps(phase) {
    const c = document.getElementById('phase-steps');
    const idx = PHASE_ORDER.indexOf(phase);
    const stepsHtml = PHASE_ORDER.map((p, i) => {
        let cls = 'phase-step';
        if (p === phase) cls += ' active';
        else if (i < idx) cls += ' done';
        const arrow = i < PHASE_ORDER.length - 1 ? '<span class="phase-step-arrow">▸</span>' : '';
        const icon = PHASE_EMOJI[p] || '';
        return `<span class="${cls}">${icon} ${PHASE_LABEL[p]}</span>${arrow}`;
    }).join('');
    c.innerHTML = '<span class="phase-steps-indicator" aria-hidden="true"></span>' + stepsHtml;
    positionPhaseIndicator();
    requestAnimationFrame(() => { requestAnimationFrame(positionPhaseIndicator); });
}

function renderArmyLabels() {
    const svg = document.querySelector('#map-wrap svg');
    if (!svg) return;
    const old = svg.querySelector('#army-label-group');
    if (old) old.remove();
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.id = 'army-label-group';
    g.style.pointerEvents = 'none';

    document.querySelectorAll('.territory').forEach(el => {
        const name = el.id;
        const t = G.territories[name];
        if (!t || parseInt(t.armies) < 1) return;
        const bb = el.getBBox();
        const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
        const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
        const label = (owner ? owner.emoji : '') + ' ' + t.armies;
        const territoryName = PRETTY[name] || name;

        const wrap = document.createElementNS(ns, 'g');
        wrap.setAttribute('data-territory', name);
        wrap.style.pointerEvents = 'auto';
        wrap.addEventListener('mouseenter', function() { this.classList.add('label-hover'); });
        wrap.addEventListener('mouseleave', function() { this.classList.remove('label-hover'); });

        const nameText = document.createElementNS(ns, 'text');
        nameText.setAttribute('x', cx); nameText.setAttribute('y', cy + 14);
        nameText.setAttribute('class', 'army-label-name');
        nameText.style.pointerEvents = 'none';
        nameText.textContent = (territoryName || '').toUpperCase();
        wrap.appendChild(nameText);

        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', cx - 17); rect.setAttribute('y', cy - 7);
        rect.setAttribute('width', 34); rect.setAttribute('height', 14);
        rect.setAttribute('rx', 7); rect.setAttribute('ry', 7);
        rect.setAttribute('class', 'army-label-bg');
        rect.style.pointerEvents = 'none';
        wrap.appendChild(rect);

        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', cx); text.setAttribute('y', cy);
        text.setAttribute('class', 'army-label-text');
        text.style.pointerEvents = 'none';
        text.textContent = label;
        wrap.appendChild(text);

        g.appendChild(wrap);
    });
    svg.appendChild(g);
}

// ===== DIFF + TOASTS =====
function diffAndToast(newState) {
    if (!prevState) return;

    const oldTurn = prevState.turn || {};
    const newTurn = newState.turn || {};

    // Turn change
    if (parseInt(newTurn.current_player_id) !== parseInt(oldTurn.current_player_id)) {
        const cp = newState.players.find(p => parseInt(p.id) === parseInt(newTurn.current_player_id));
        if (cp) toast(`👑 <strong>${escapeHtml(cp.emoji)} ${escapeHtml(cp.username)}</strong>'s turn`, 5000);
    }

    // Phase change (within same player)
    if (newTurn.phase !== oldTurn.phase && parseInt(newTurn.current_player_id) === parseInt(oldTurn.current_player_id)) {
        const cp = newState.players.find(p => parseInt(p.id) === parseInt(newTurn.current_player_id));
        const icon = PHASE_EMOJI[newTurn.phase] || '';
        if (newTurn.phase === 'end') {
            toast(`🏆 <strong>Game Over!</strong> ${cp ? escapeHtml(cp.emoji) + ' ' + escapeHtml(cp.username) + ' wins!' : ''}`, 10000);
        } else if (cp) {
            toast(`${icon} ${escapeHtml(cp.emoji)} ${escapeHtml(cp.username)} — <strong>${PHASE_LABEL[newTurn.phase] || newTurn.phase}</strong>`);
        }
    }

    // Territory ownership changes
    const oldTerrs = prevState.territories || {};
    const newTerrs = newState.territories || {};
    for (const tname in newTerrs) {
        const ot = oldTerrs[tname];
        const nt = newTerrs[tname];
        if (!ot || !nt) continue;
        if (parseInt(nt.owner_player_id) !== parseInt(ot.owner_player_id)) {
            const newOwner = newState.players.find(p => parseInt(p.id) === parseInt(nt.owner_player_id));
            const oldOwner = newState.players.find(p => parseInt(p.id) === parseInt(ot.owner_player_id));
            if (newOwner) {
                toast(`🏰 <strong>${newOwner.emoji} ${newOwner.username}</strong> conquered <strong>${PRETTY[tname] || tname}</strong>${oldOwner ? ' from ' + oldOwner.emoji + ' ' + oldOwner.username : ''}!`, 5000);
                const el = document.getElementById(tname);
                if (el) {
                    el.classList.remove('conquered'); void el.offsetWidth;
                    el.classList.add('conquered');
                    setTimeout(() => el.classList.remove('conquered'), 2000);
                }
            }
        }
    }

    // Game status change
    if (newState.status !== prevState.status) {
        if (newState.status === 'ended') {
            const winner = newState.players.find(p => {
                const terrs = Object.values(newTerrs).filter(t => parseInt(t.owner_player_id) === parseInt(p.id));
                return terrs.length > 0;
            });
            if (winner) toast(`🏆🏆🏆 <strong>${winner.emoji} ${winner.username} has conquered the world!</strong> 🏆🏆🏆`, 15000);
        }
    }
}

// ===== POLL =====
async function poll() {
    try {
        const qs = new URLSearchParams({ action: 'state', game_id: GID }).toString();
        const r = await fetch('api.php?' + qs);
        const d = await r.json();
        if (d.ok) {
            const newState = {
                status: d.status,
                players: d.players,
                territories: d.territories,
                turn: d.turn
            };
            diffAndToast(newState);
            prevState = JSON.parse(JSON.stringify(newState));
            G.status = d.status;
            G.players = d.players;
            G.territories = d.territories;
            G.turn = d.turn;
            render();
        }
    } catch (e) {}
}

// ===== INIT =====
document.querySelectorAll('.territory').forEach(el => {
    el.addEventListener('mouseenter', function() { this.parentNode.appendChild(this); });
    el.addEventListener('mouseenter', function() {
        document.querySelector('#army-label-group g[data-territory="' + this.id + '"]')?.classList.add('label-hover');
    });
    el.addEventListener('mouseleave', function() {
        document.querySelector('#army-label-group g[data-territory="' + this.id + '"]')?.classList.remove('label-hover');
    });
});

poll();
setInterval(poll, 2000);
if (window.innerWidth > 900) toggleDrawer();
