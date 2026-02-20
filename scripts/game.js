// ===== RISK ZEN — GAME.JS =====

const ADJ = {
    alaska:['northwest_territory','alberta','kamchatka'],
    northwest_territory:['alaska','greenland','alberta','ontario','quebec'],
    greenland:['northwest_territory','ontario','quebec','iceland'],
    alberta:['alaska','northwest_territory','ontario','western_united_states'],
    ontario:['northwest_territory','greenland','alberta','quebec','western_united_states','eastern_united_states'],
    quebec:['northwest_territory','greenland','ontario','eastern_united_states'],
    western_united_states:['alberta','ontario','eastern_united_states','central_america'],
    eastern_united_states:['ontario','quebec','western_united_states','central_america'],
    central_america:['western_united_states','eastern_united_states','venezuela'],
    venezuela:['central_america','peru','brazil'],
    peru:['venezuela','brazil','argentina'],
    brazil:['venezuela','peru','argentina','north_africa'],
    argentina:['peru','brazil'],
    north_africa:['brazil','western_europe','southern_europe','egypt','east_africa','congo'],
    egypt:['north_africa','southern_europe','middle_east','east_africa'],
    east_africa:['north_africa','egypt','middle_east','congo','south_africa','madagascar'],
    congo:['north_africa','east_africa','south_africa'],
    south_africa:['east_africa','congo','madagascar'],
    madagascar:['east_africa','south_africa'],
    iceland:['greenland','great_britain','scandinavia'],
    scandinavia:['iceland','great_britain','ukraine','northern_europe'],
    great_britain:['iceland','scandinavia','northern_europe','western_europe'],
    ukraine:['scandinavia','northern_europe','southern_europe','middle_east','ural','afghanistan'],
    northern_europe:['scandinavia','great_britain','ukraine','southern_europe','western_europe'],
    southern_europe:['northern_europe','western_europe','ukraine','middle_east','north_africa','egypt'],
    western_europe:['great_britain','northern_europe','southern_europe','north_africa'],
    middle_east:['egypt','east_africa','southern_europe','ukraine','afghanistan','india'],
    ural:['ukraine','afghanistan','siberia','china'],
    afghanistan:['ukraine','middle_east','ural','india','china'],
    india:['middle_east','afghanistan','china','siam'],
    siberia:['ural','china','yakursk','irkutsk','mongolia'],
    china:['ural','afghanistan','india','siberia','siam','mongolia'],
    siam:['india','china','indonesia'],
    yakursk:['siberia','irkutsk','kamchatka'],
    irkutsk:['siberia','yakursk','mongolia','kamchatka'],
    mongolia:['siberia','china','irkutsk','japan','kamchatka'],
    japan:['mongolia','kamchatka'],
    kamchatka:['alaska','yakursk','irkutsk','mongolia','japan'],
    indonesia:['siam','new_guinea','western_australia'],
    new_guinea:['indonesia','western_australia','eastern_australia'],
    western_australia:['indonesia','new_guinea','eastern_australia'],
    eastern_australia:['new_guinea','western_australia'],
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

// Continent definitions (must match api.php) — for continent-owned visuals
const CONTINENTS = {
    'North America': ['alaska','northwest_territory','greenland','alberta','ontario','quebec','western_united_states','eastern_united_states','central_america'],
    'South America': ['venezuela','peru','brazil','argentina'],
    'Europe': ['iceland','scandinavia','great_britain','ukraine','northern_europe','southern_europe','western_europe'],
    'Africa': ['north_africa','egypt','east_africa','congo','south_africa','madagascar'],
    'Asia': ['middle_east','ural','afghanistan','india','siberia','china','siam','yakursk','irkutsk','mongolia','japan','kamchatka'],
    'Australia': ['indonesia','new_guinea','western_australia','eastern_australia']
};

const PHASE_ICON = { lobby:'🎲', draft:'🎲', reinforce:'➕', attack:'⚔️', fortify:'➡️', end:'🏆' };
const PHASE_LABEL = { lobby:'Lobby', draft:'Draft', reinforce:'Reinforce', attack:'Attack', fortify:'Fortify', end:'Game Over' };
const PHASE_ORDER = ['reinforce','attack','fortify'];
const CARD_ICONS = { infantry:'🗡️', cavalry:'🐴', artillery:'💣', wild:'🌟' };

let G = { status:'active', players:PLAYERS_INIT, territories:{}, turn:{current_player_id:0, phase:'reinforce'}, my_cards:[], can_redeem:false, reinforce_left:null };
let selectedTerr = null;

// Glow/pulse config — change during events (attack, conquest, etc.)
// Example: setGlowConfig({ color: 'rgba(255,0,0,0.3)', duration: '1s' }); for attack phase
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

// Which continent (if any) each territory belongs to
function getContinentByTerritory(tname) {
    for (const [cname, terrs] of Object.entries(CONTINENTS))
        if (terrs.includes(tname)) return cname;
    return null;
}

// Returns { continentName: owner_player_id } for continents fully owned by one player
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

// ===== API =====
async function api(action, params={}) {
    const qs = new URLSearchParams({action, game_id:GID, player_id:MY_PID, ...params}).toString();
    const r = await fetch('api.php?' + qs);
    return r.json();
}

// ===== TOAST =====
function toast(msg, ms=3000) {
    const d = document.createElement('div');
    d.className = 'toast'; d.innerHTML = msg;
    document.getElementById('toasts').appendChild(d);
    setTimeout(() => d.remove(), ms);
}

// ===== DRAWER =====
function toggleDrawer() { document.getElementById('drawer').classList.toggle('open'); }

// ===== HELPERS =====
function escapeHtml(s) {
    if (s == null || s === undefined) return '';
    const t = document.createElement('div');
    t.textContent = s;
    return t.innerHTML;
}
function isMyTurn() { return G.turn && parseInt(G.turn.current_player_id) === MY_PID; }
function currentPlayer() { return G.players.find(p => parseInt(p.id) === parseInt(G.turn.current_player_id)); }
function isMine(t) { return t && parseInt(t.owner_player_id) === MY_PID; }

// ===== PHASE STEPS (capsule track + sliding indicator) =====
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
        return `<span class="${cls}">${PHASE_ICON[p]} ${PHASE_LABEL[p]}</span>${arrow}`;
    }).join('');
    c.innerHTML = '<span class="phase-steps-indicator" aria-hidden="true"></span>' + stepsHtml;
    positionPhaseIndicator();
    requestAnimationFrame(() => { requestAnimationFrame(positionPhaseIndicator); });
}

// ===== TERRITORY GLOW LAYER (behind all territories, owner color) =====
function ensureTerritoryGlowLayer() {
    const layer = document.querySelector('#layer4');
    const svg = document.querySelector('#map-wrap svg');
    if (!layer || !svg) return;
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
    const myTurn = isMyTurn();
    const cp = currentPlayer();

    ensureTerritoryGlowLayer();

    const pd = document.getElementById('phase-display');
    if (G.status === 'ended') pd.innerHTML = '🏆 <span style="color:var(--win)">Game Over!</span>';
    else if (myTurn) pd.innerHTML = '👑 <span style="color:var(--accent)">YOUR TURN</span>';
    else pd.innerHTML = (cp ? escapeHtml(cp.emoji) + ' ' + escapeHtml(cp.username) : '???');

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
                <div class="p-name">${escapeHtml(p.username)}${parseInt(p.id)===MY_PID?' <small style="color:var(--dim)">(you)</small>':''}${isCurrent?' 👑':''}</div>
                <div class="p-stats">🗺️ ${myTerrs.length} · ⚔️ ${totalArmies}</div>
            </div>
        </div>`;
    }).join('');

    const hint = document.getElementById('action-hint');
    if (G.status === 'ended') hint.innerHTML = '🏆 Game over!';
    else if (!myTurn) hint.innerHTML = '⏳ Waiting for ' + (cp ? escapeHtml(cp.emoji) + ' ' + escapeHtml(cp.username) : '...');
    else if (phase === 'reinforce') hint.innerHTML = `➕ Reinforce (${G.reinforce_left ?? '?'} left) — click your territories`;
    else if (phase === 'attack') hint.innerHTML = '⚔️ Select a territory to attack';
    else if (phase === 'fortify') hint.innerHTML = '➡️ Move armies or end turn';

    document.getElementById('btn-skip').style.display = (myTurn && phase === 'attack') ? '' : 'none';
    document.getElementById('btn-end').style.display = (myTurn && (phase === 'attack' || phase === 'fortify')) ? '' : 'none';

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
    // Don't re-render the territory card if user is mid-interaction
    const diceOpen = document.getElementById('dice-overlay')?.classList.contains('show');
    const cardOpen = document.getElementById('card-overlay')?.classList.contains('show');
    const inheritedOpen = document.getElementById('inherited-overlay')?.classList.contains('show');
    const ddOpen = !!document.querySelector('.dropdown.is-active');
    if (!diceOpen && !cardOpen && !inheritedOpen && !ddOpen && fortifyFrom === null && selectedTerr) {
        renderTerrCard(selectedTerr);
    }
}

// ===== ARMY LABELS (SVG-native) =====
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
        const armies = parseInt(t.armies);
        const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
        const label = (owner ? owner.emoji : '') + ' ' + armies;
        const territoryName = PRETTY[name] || name;

        const wrap = document.createElementNS(ns, 'g');
        wrap.setAttribute('data-territory', name);
        wrap.style.pointerEvents = 'auto';
        wrap.addEventListener('mouseenter', function() { this.classList.add('label-hover'); });
        wrap.addEventListener('mouseleave', function() { this.classList.remove('label-hover'); });
        wrap.addEventListener('click', function() { document.getElementById(this.getAttribute('data-territory'))?.click(); });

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

// =========================================================
//  TERRITORY ACTION CARD
// =========================================================

function closeTerrCard() {
    document.getElementById('terr-card').style.display = 'none';
    selectedTerr = null;
    clearHL();
}

function renderTerrCard(name) {
    const t = G.territories[name];
    if (!t) { closeTerrCard(); return; }

    const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
    const neighbors = (ADJ[name]||[]);
    const phase = G.turn ? G.turn.phase : '';
    const myTurn = isMyTurn();
    const mine = isMine(t);
    const armies = parseInt(t.armies);

    let html = '';

    // === HEADER ===
    html += `<div class="tc-header">
        <div class="tc-name">${PRETTY[name]||name}</div>
        <div class="tc-owner" style="color:${owner?.color||'var(--dim)'}">${owner ? escapeHtml(owner.emoji)+' '+escapeHtml(owner.username) : 'Unclaimed'}</div>
        <div class="tc-stats">⚔️ ${armies} armies · Borders: ${neighbors.map(n=>PRETTY[n]||n).join(', ')}</div>
    </div>`;

    // === ACTIONS ===
    if (myTurn && G.status !== 'ended') {

        // --- REINFORCE ---
        if (phase === 'reinforce') {
            if (mine) {
                const left = G.reinforce_left ?? 0;
                html += `<div class="tc-section">
                    <div class="tc-section-title">➕ Reinforce</div>
                    ${left > 0 ? `
                        <button class="button is-small btn-gold" onclick="doReinforce('${name}',1)" style="width:100%">
                            Place 1 army (${left} left)
                        </button>
                        ${left >= 5 ? `<button class="button is-small is-outlined mt-1" onclick="doReinforce('${name}',5)" style="width:100%;border-color:var(--border);color:var(--text)">Place 5</button>` : ''}
                        ${left > 1 ? `<button class="button is-small is-outlined mt-1" onclick="doReinforce('${name}',${left})" style="width:100%;border-color:var(--border);color:var(--text)">Place all (${left})</button>` : ''}
                    ` : `<div style="color:var(--dim);font-size:.82rem">All armies placed</div>`}
                </div>`;
            }
            // Card hand + redeem
            if (G.my_cards && G.my_cards.length > 0) {
                html += `<div class="tc-section">
                    <div class="tc-section-title">🃏 Your Cards (${G.my_cards.length})</div>
                    <div class="tc-cards">${G.my_cards.map(c =>
                        `<span class="tc-card-chip ${c.type}">${CARD_ICONS[c.type]} ${c.type}${c.territory ? ' · '+(PRETTY[c.territory]||c.territory) : ''}</span>`
                    ).join('')}</div>
                    ${G.can_redeem ? `<button class="button is-small btn-gold mt-2" onclick="doRedeemCards()" style="width:100%">🃏 Turn in set for armies</button>` : ''}
                </div>`;
            }
        }

        // --- ATTACK ---
        if (phase === 'attack') {
            if (mine && armies >= 2) {
                const enemies = neighbors.filter(n => { const nt = G.territories[n]; return nt && !isMine(nt); });
                if (enemies.length > 0) {
                    html += `<div class="tc-section">
                        <div class="tc-section-title">⚔️ Attack from here</div>
                        <div class="dropdown is-up" id="dd-attack">
                            <div class="dropdown-trigger">
                                <button class="button is-small" onclick="toggleDD('dd-attack')" aria-haspopup="true">
                                    <span>Choose target…</span><span class="icon is-small">▾</span>
                                </button>
                            </div>
                            <div class="dropdown-menu" role="menu">
                                <div class="dropdown-content">
                                    ${enemies.map(n => {
                                        const nt = G.territories[n];
                                        const no = G.players.find(p=>parseInt(p.id)===parseInt(nt.owner_player_id));
                                        return `<a class="dropdown-item" onclick="doAttack('${name}','${n}')" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">${no?.emoji||''} ${PRETTY[n]||n} (${nt.armies})</a>`;
                                    }).join('')}
                                </div>
                            </div>
                        </div>
                    </div>`;
                }
            }
            if (!mine) {
                const myBorders = neighbors.filter(n => { const nt = G.territories[n]; return nt && isMine(nt) && parseInt(nt.armies) >= 2; });
                if (myBorders.length > 0) {
                    html += `<div class="tc-section">
                        <div class="tc-section-title">⚔️ Attack this territory</div>
                        <div class="dropdown is-up" id="dd-attack-from">
                            <div class="dropdown-trigger">
                                <button class="button is-small" onclick="toggleDD('dd-attack-from')" aria-haspopup="true">
                                    <span>Attack from…</span><span class="icon is-small">▾</span>
                                </button>
                            </div>
                            <div class="dropdown-menu" role="menu">
                                <div class="dropdown-content">
                                    ${myBorders.map(n => {
                                        const nt = G.territories[n];
                                        return `<a class="dropdown-item" onclick="doAttack('${n}','${name}')" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">From ${PRETTY[n]||n} (${nt.armies})</a>`;
                                    }).join('')}
                                </div>
                            </div>
                        </div>
                    </div>`;
                }
            }
        }

        // --- FORTIFY ---
        if (phase === 'fortify' && mine && armies >= 2) {
            const friends = neighbors.filter(n => { const nt = G.territories[n]; return nt && isMine(nt); });
            if (friends.length > 0) {
                const max = armies - 1;
                html += `<div class="tc-section">
                    <div class="tc-section-title">➡️ Move armies from here</div>
                    <div class="dropdown is-up" id="dd-fortify">
                        <div class="dropdown-trigger">
                            <button class="button is-small" onclick="toggleDD('dd-fortify')" aria-haspopup="true">
                                <span>Move to…</span><span class="icon is-small">▾</span>
                            </button>
                        </div>
                        <div class="dropdown-menu" role="menu">
                            <div class="dropdown-content">
                                ${friends.map(n => `<a class="dropdown-item" onclick="startFortify('${name}','${n}',${max})" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">${PRETTY[n]||n}</a>`).join('')}
                            </div>
                        </div>
                    </div>
                    <div id="fortify-count-row" style="display:none" class="tc-fortify-row">
                        <input type="number" id="fortify-count" min="1" max="${max}" value="1">
                        <span style="font-size:.8rem;color:var(--dim)">/ ${max}</span>
                        <button class="button is-small btn-gold" id="fortify-go-btn">Move</button>
                    </div>
                </div>`;
            }
        }
    }

    // No action sections? Show a subtle note
    if (!html.includes('tc-section')) {
        html += `<div class="tc-section"><div style="color:var(--dim);font-size:.82rem">No actions available</div></div>`;
    }

    document.getElementById('tc-content').innerHTML = html;
    document.getElementById('terr-card').style.display = 'block';
}

// ===== DROPDOWN TOGGLE =====
function toggleDD(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('is-active');
}

// Close dropdowns on outside click
document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown.is-active').forEach(d => d.classList.remove('is-active'));
    }
});

// ===== ACTIONS =====

async function doReinforce(territory, count) {
    const d = await api('reinforce', { territory, armies: count });
    if (d.ok) {
        toast(`➕ ${count} army placed (${d.remaining} left)`);
        await poll();
        if (selectedTerr) renderTerrCard(selectedTerr);
    } else toast(d.msg || 'Error');
}

async function doRedeemCards() {
    const d = await api('redeem_cards');
    if (d.ok) {
        toast(`🃏 Redeemed cards for <strong>+${d.bonus}</strong> armies! (${d.remaining} total)`);
        await poll();
        if (selectedTerr) renderTerrCard(selectedTerr);
    } else toast(d.msg || 'Error');
}

let pendingInherited = null;

async function doAttack(from, to) {
    document.querySelectorAll('.dropdown.is-active').forEach(d => d.classList.remove('is-active'));
    const d = await api('attack', { from, to });
    if (d.ok) {
        const won = d.def_loss >= d.att_loss;
        pendingInherited = (d.cards_inherited && d.cards_inherited.length > 0)
            ? { player: d.eliminated_player, cards: d.cards_inherited } : null;
        showDiceModal(d.att_dice, d.def_dice, won, d.conquered, d.card_earned, from, to, d.min_advance, d.max_advance);
        if (d.conquered) {
            if (d.eliminated_player) toast(`☠️ Player eliminated!`, 3000);
            const el = document.getElementById(to);
            if (el) { el.classList.remove('conquered'); void el.offsetWidth; el.classList.add('conquered'); setTimeout(()=>el.classList.remove('conquered'),2000); }
        }
        if (!d.conquered) {
            setTimeout(async () => { await poll(); if (selectedTerr) renderTerrCard(selectedTerr); }, 1200);
        }
    } else { toast(d.msg || 'Attack failed'); }
}

let fortifyFrom = null, fortifyTo = null;
function startFortify(from, to, max) {
    document.querySelectorAll('.dropdown.is-active').forEach(d => d.classList.remove('is-active'));
    fortifyFrom = from; fortifyTo = to;
    const row = document.getElementById('fortify-count-row');
    if (row) {
        row.style.display = 'flex';
        const inp = document.getElementById('fortify-count');
        inp.max = max; inp.value = 1;
        document.getElementById('fortify-go-btn').onclick = () => doFortify();
    }
}

async function doFortify() {
    const count = parseInt(document.getElementById('fortify-count')?.value || 1);
    if (!fortifyFrom || !fortifyTo || count < 1) return;
    const d = await api('fortify', { from: fortifyFrom, to: fortifyTo, count });
    if (d.ok) {
        toast(`➡️ Moved ${count} armies to ${PRETTY[fortifyTo]||fortifyTo}`);
        fortifyFrom = null; fortifyTo = null;
        closeTerrCard();
        if (d.card_earned) {
            showCardModal(d.card_earned, () => { poll(); });
        } else {
            await poll();
        }
    } else toast(d.msg || 'Error');
}

function doSkip() { api('skip_attack').then(() => { closeTerrCard(); poll(); }); }

async function doEndTurn() {
    const d = await api('end_turn');
    closeTerrCard();
    if (d.ok && d.card_earned) {
        showCardModal(d.card_earned, () => { poll(); });
    } else {
        poll();
    }
}

// ===== CARD MODAL =====
function showCardModal(card, onClose) {
    const inner = document.getElementById('card-inner');
    inner.className = card.type;
    document.getElementById('card-type-icon').textContent = CARD_ICONS[card.type] || '🃏';
    document.getElementById('card-territory').textContent = card.territory ? (PRETTY[card.territory] || card.territory) : '— Any Territory —';
    document.getElementById('card-type-label').textContent = card.type;

    const overlay = document.getElementById('card-overlay');
    overlay.classList.remove('show');
    void overlay.offsetWidth;
    overlay.classList.add('show');

    window._cardCloseCallback = onClose || null;
}

function closeCard() {
    document.getElementById('card-overlay').classList.remove('show');
    if (window._cardCloseCallback) { const cb = window._cardCloseCallback; window._cardCloseCallback = null; cb(); }
}

// ===== INHERITED CARDS MODAL =====
function showInheritedCards(eliminatedPlayer, cards, onClose) {
    const ep = G.players.find(p => parseInt(p.id) === parseInt(eliminatedPlayer));
    const title = document.getElementById('inherited-title');
    title.innerHTML = `☠️ ${ep ? escapeHtml(ep.emoji) + ' ' + escapeHtml(ep.username) : 'Player'} eliminated! You took their cards:`;

    const container = document.getElementById('inherited-cards');
    container.innerHTML = cards.map(c =>
        `<div class="inherited-card ${c.type}">
            <span class="ic-icon">${CARD_ICONS[c.type] || '🃏'}</span>
            <span>${c.type}</span>
            ${c.territory ? `<small style="color:var(--dim)">${PRETTY[c.territory] || c.territory}</small>` : ''}
        </div>`
    ).join('');

    const overlay = document.getElementById('inherited-overlay');
    overlay.classList.remove('show');
    void overlay.offsetWidth;
    overlay.classList.add('show');

    window._inheritedCloseCallback = onClose || null;
}

function closeInherited() {
    document.getElementById('inherited-overlay').classList.remove('show');
    if (window._inheritedCloseCallback) { const cb = window._inheritedCloseCallback; window._inheritedCloseCallback = null; cb(); }
}

// ===== DICE MODAL =====
let diceRevealTimeoutId = null;
function showDiceModal(att, def, won, conquered, cardEarned, from, to, minAdv, maxAdv) {
    if (diceRevealTimeoutId != null) {
        clearTimeout(diceRevealTimeoutId);
        diceRevealTimeoutId = null;
    }
    const attSorted = [...att].sort((a,b)=>b-a);
    const defSorted = [...def].sort((a,b)=>b-a);

    const overlay = document.getElementById('dice-overlay');
    const res = document.getElementById('dice-result');
    const advDiv = document.getElementById('dice-advance');
    const closeBtn = document.getElementById('dice-close-btn');

    // Show overlay immediately with "rolling" placeholders (random duration 0.8s–3s)
    document.getElementById('dice-attacker').innerHTML = attSorted.map(() =>
        '<div class="big-die att rolling">?</div>'
    ).join('');
    document.getElementById('dice-defender').innerHTML = defSorted.map(() =>
        '<div class="big-die def rolling">?</div>'
    ).join('');
    res.textContent = 'Rolling…';
    res.className = 'dice-result rolling';
    res.style.display = '';
    advDiv.style.display = 'none';
    closeBtn.style.display = 'none';

    overlay.classList.remove('show');
    void overlay.offsetWidth;
    overlay.classList.add('show');

    const rollDuration = 800 + Math.random() * 2200; // 0.8s to 3s

    diceRevealTimeoutId = setTimeout(() => {
        diceRevealTimeoutId = null;
        document.getElementById('dice-attacker').innerHTML = attSorted.map(n =>
            `<div class="big-die att">${n}</div>`
        ).join('');
        document.getElementById('dice-defender').innerHTML = defSorted.map(n =>
            `<div class="big-die def">${n}</div>`
        ).join('');

        res.className = 'dice-result ' + (won ? 'win' : 'lose');
        if (conquered) {
            res.textContent = '🏰 Conquered ' + (PRETTY[to]||to) + '!';
        } else {
            res.textContent = won ? '⚔️ Attacker wins!' : '🛡️ Defender holds!';
        }

        if (conquered && maxAdv > 0) {
            advDiv.style.display = 'block';
            closeBtn.style.display = 'none';
            const inp = document.getElementById('advance-count');
            inp.min = minAdv; inp.max = maxAdv; inp.value = minAdv;
            document.getElementById('advance-max-label').textContent = '/ ' + maxAdv;
            document.getElementById('advance-btn').onclick = async () => {
                const count = parseInt(inp.value);
                if (count < minAdv || count > maxAdv) { toast('Invalid number'); return; }
                const r = await api('advance', { from, to, count });
                if (r.ok) {
                    toast(`➡️ Advanced ${count} armies into ${PRETTY[to]||to}`);
                    closeDice();
                    await poll();
                    if (pendingInherited) {
                        showInheritedCards(pendingInherited.player, pendingInherited.cards, () => {
                            pendingInherited = null;
                            if (selectedTerr) renderTerrCard(selectedTerr);
                        });
                    } else if (selectedTerr) {
                        renderTerrCard(selectedTerr);
                    }
                } else { toast(r.msg || 'Error'); }
            };
        } else {
            advDiv.style.display = 'none';
            closeBtn.style.display = '';
        }
    }, rollDuration);
}

function closeDice() {
    if (diceRevealTimeoutId != null) { clearTimeout(diceRevealTimeoutId); diceRevealTimeoutId = null; }
    document.getElementById('dice-overlay').classList.remove('show');
    poll().then(() => { if (selectedTerr) renderTerrCard(selectedTerr); });
}

// ===== CLICK HANDLER =====
function onTerrClick(e) {
    const el = e.currentTarget;
    const name = el.id;
    if (!name) return;

    selectedTerr = name;
    clearHL();
    el.classList.add('sel');

    const t = G.territories[name];
    if (t) {
        // Allow territory highlighting for all players, but only enable actions when it's their turn
        const phase = G.turn.phase;
        const myTurn = isMyTurn();
        
        if (phase === 'attack') {
            if (myTurn) {
                if (isMine(t) && parseInt(t.armies) >= 2) {
                    (ADJ[name]||[]).forEach(n => {
                        const nt = G.territories[n];
                        if (nt && !isMine(nt)) { const ne = document.getElementById(n); if (ne) ne.classList.add('atk'); }
                    });
                } else if (!isMine(t)) {
                    (ADJ[name]||[]).forEach(n => {
                        const nt = G.territories[n];
                        if (nt && isMine(nt) && parseInt(nt.armies) >= 2) { const ne = document.getElementById(n); if (ne) ne.classList.add('atk'); }
                    });
                }
            }
        }
        if (phase === 'fortify' && myTurn) {
            if (isMine(t) && parseInt(t.armies) >= 2) {
                (ADJ[name]||[]).forEach(n => {
                    const nt = G.territories[n];
                    if (nt && isMine(nt)) { const ne = document.getElementById(n); if (ne) ne.classList.add('frt'); }
                });
            }
        }
    }

    renderTerrCard(name);
}

function clearHL() {
    document.querySelectorAll('.territory').forEach(e => e.classList.remove('sel','atk','frt','dd-hover'));
}

function hlTerr(name) {
    const el = document.getElementById(name);
    if (el) { el.parentNode.appendChild(el); el.classList.add('dd-hover'); }
}
function unhlTerr(name) {
    const el = document.getElementById(name);
    if (el) el.classList.remove('dd-hover');
}

// ===== POLL =====
let pollIntervalId = null;
function schedulePoll() {
    if (pollIntervalId != null) clearInterval(pollIntervalId);
    const ms = isMyTurn() ? 1500 : 3000;
    pollIntervalId = setInterval(poll, ms);
}
async function poll() {
    const d = await api('state');
    if (d.ok) {
        G.status = d.status;
        G.players = d.players;
        G.territories = d.territories;
        G.turn = d.turn;
        G.my_cards = d.my_cards || [];
        G.can_redeem = d.can_redeem || false;
        G.reinforce_left = d.reinforce_left;
        render();
        schedulePoll();
    }
}

// ===== INIT =====
document.querySelectorAll('.territory').forEach(el => {
    el.addEventListener('click', onTerrClick);
    el.addEventListener('mouseenter', function() { this.parentNode.appendChild(this); });
    el.addEventListener('mouseenter', function() {
        document.querySelector('#army-label-group g[data-territory="' + this.id + '"]')?.classList.add('label-hover');
    });
    el.addEventListener('mouseleave', function() {
        document.querySelector('#army-label-group g[data-territory="' + this.id + '"]')?.classList.remove('label-hover');
    });
});

poll();
schedulePoll();
if (window.innerWidth > 900) toggleDrawer();
