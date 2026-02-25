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

// ===== AUDIO (optional; audio.js provides RiskzenAudio) =====
function playS(key) { try { window.RiskzenAudio && window.RiskzenAudio.playSound(key); } catch(e) {} }
function playM(key, opts) { try { window.RiskzenAudio && window.RiskzenAudio.playMusic(key, opts); } catch(e) {} }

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
let lastRenderedPhase = null;
function renderPhaseSteps(phase) {
    const c = document.getElementById('phase-steps');
    if (phase !== lastRenderedPhase) {
        lastRenderedPhase = phase;
        const idx = PHASE_ORDER.indexOf(phase);
        const stepsHtml = PHASE_ORDER.map((p, i) => {
            let cls = 'phase-step';
            if (p === phase) cls += ' active';
            else if (i < idx) cls += ' done';
            const arrow = i < PHASE_ORDER.length - 1 ? '<span class="phase-step-arrow">▸</span>' : '';
            return `<span class="${cls}">${PHASE_ICON[p]} ${PHASE_LABEL[p]}</span>${arrow}`;
        }).join('');
        c.innerHTML = '<span class="phase-steps-indicator" aria-hidden="true"></span>' + stepsHtml;
    }
    positionPhaseIndicator();
    requestAnimationFrame(() => { requestAnimationFrame(positionPhaseIndicator); });
}

// Territory identity: support multiple map copies (id can be "alaska" or "alaska-copy-1")
function getTerritoryName(el) {
    return (el && (el.getAttribute('data-name') || el.id)) || '';
}
function getTerrElements(name) {
    return document.querySelectorAll('#map-wrap [data-name="' + name + '"]');
}

// ===== TERRITORY GLOW LAYER (behind all territories, owner color) — per copy =====
function ensureTerritoryGlowLayer() {
    const currentPid = G.turn ? parseInt(G.turn.current_player_id) : null;
    document.querySelectorAll('#map-wrap .map-svg-wrap svg').forEach(svg => {
        const layer = svg.querySelector('[id^="layer4"]');
        if (!layer) return;
        const filterEl = svg.querySelector('filter[id^="territory-glow"]');
        const filterId = filterEl ? filterEl.id : 'territory-glow';
        const glowsId = 'territory-glows' + (filterId !== 'territory-glow' ? filterId.replace('territory-glow', '') : '');
        let glowsGroup = svg.querySelector('#' + glowsId);
        if (!glowsGroup) {
            glowsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            glowsGroup.id = glowsId;
            glowsGroup.style.pointerEvents = 'none';
            layer.insertBefore(glowsGroup, layer.firstChild);
        }
        const ns = 'http://www.w3.org/2000/svg';
        svg.querySelectorAll('.territory').forEach(el => {
            const name = getTerritoryName(el);
            const t = G.territories[name];
            const owner = t ? G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id)) : null;
            const fillColor = owner ? muteColor(owner.color) : '#dadce0';
            const isCurrentPlayer = owner && currentPid !== null && parseInt(owner.id) === currentPid;
            const glowPathId = 'glow-' + el.id;
            let glowPath = glowsGroup.querySelector('#' + glowPathId);
            if (!glowPath) {
                glowPath = document.createElementNS(ns, 'path');
                glowPath.id = glowPathId;
                glowPath.setAttribute('d', el.getAttribute('d') || '');
                glowPath.setAttribute('stroke', 'none');
                glowPath.setAttribute('filter', 'url(#' + filterId + ')');
                glowsGroup.appendChild(glowPath);
            }
            glowPath.setAttribute('fill', fillColor);
            glowPath.setAttribute('class', isCurrentPlayer ? 'glow-current-player' : '');
        });
    });
}

// ===== RENDER =====
function render() {
    const phase = G.turn ? G.turn.phase : 'lobby';
    const myTurn = isMyTurn();
    const cp = currentPlayer();

    ensureTerritoryGlowLayer();

    const topbar = document.getElementById('topbar');
    if (topbar) {
        topbar.style.setProperty('--topbar-player-color', cp?.color || 'var(--accent)');
        topbar.classList.toggle('your-turn', myTurn);
    }
    const pd = document.getElementById('phase-display');
    if (G.status === 'ended') pd.innerHTML = '🏆 <span style="color:var(--win)">Game Over!</span>';
    else if (myTurn) pd.innerHTML = '<span style="color:var(--text)">Your turn</span>';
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
                <div class="p-name">${escapeHtml(p.username)}${parseInt(p.id)===MY_PID?' <small style="color:var(--dim)">(you)</small>':''}</div>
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

    if (G.status === 'ended') document.title = 'Risk — Game over';
    else if (!myTurn) document.title = 'Risk — Waiting for ' + (cp ? cp.username : '...');
    else document.title = 'Risk — Your turn · ' + (PHASE_LABEL[phase] || phase);

    document.getElementById('btn-skip').style.display = (myTurn && phase === 'attack') ? '' : 'none';
    document.getElementById('btn-end').style.display = (myTurn && (phase === 'attack' || phase === 'fortify')) ? '' : 'none';

    const continentOwnership = getContinentOwnership();
    document.querySelectorAll('.territory').forEach(el => {
        const name = getTerritoryName(el);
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

// ===== ARMY LABELS (SVG-native) — one group per map copy =====
function renderArmyLabels() {
    const ns = 'http://www.w3.org/2000/svg';
    document.querySelectorAll('#map-wrap .map-svg-wrap svg').forEach((svg, copyIndex) => {
        const old = svg.querySelector('[id^="army-label-group"]');
        if (old) old.remove();
        const suffix = copyIndex === 0 ? '' : '-copy-' + copyIndex;
        const g = document.createElementNS(ns, 'g');
        g.id = 'army-label-group' + suffix;
        g.style.pointerEvents = 'none';

        svg.querySelectorAll('.territory').forEach(el => {
            const name = getTerritoryName(el);
            const t = G.territories[name];
            if (!t || parseInt(t.armies) < 1) return;
            const bb = el.getBBox();
            const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
            const armies = parseInt(t.armies);
            const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
            const label = (owner ? owner.emoji : '') + ' ' + armies;
            const territoryName = PRETTY[name] || name;
            const terrId = el.id;

            const wrap = document.createElementNS(ns, 'g');
            wrap.setAttribute('data-territory', terrId);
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
    });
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

// ===== PARTICLE EFFECTS (reinforce rain, fortify A→B) =====
function getTerritoryCenterInViewport(territoryName) {
    const viewport = document.getElementById('map-viewport');
    const svg = viewport && viewport.querySelector('.map-svg-wrap svg');
    const path = svg && svg.querySelector('.territory[data-name="' + territoryName + '"]');
    if (!path || !svg) return null;
    const bb = path.getBBox();
    const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
    const pt = svg.createSVGPoint();
    pt.x = cx; pt.y = cy;
    const screenPt = pt.matrixTransform(path.getScreenCTM());
    const vpRect = viewport.getBoundingClientRect();
    return { x: screenPt.x - vpRect.left, y: screenPt.y - vpRect.top };
}
function playReinforceParticles(territoryName, count, color) {
    const center = getTerritoryCenterInViewport(territoryName);
    const layer = document.getElementById('effect-layer');
    if (!center || !layer) return;
    const num = Math.min(count || 5, 22);
    const spreadX = 40;
    for (let i = 0; i < num; i++) {
        const el = document.createElement('span');
        el.className = 'reinforce-particle';
        const rx = (Math.random() - 0.5) * spreadX;
        const drift = (Math.random() - 0.5) * 12;
        const dropY = center.y + (Math.random() - 0.5) * 18;
        el.style.left = center.x + (Math.random() - 0.5) * 30 + 'px';
        el.style.top = '0';
        el.style.background = color || 'var(--accent)';
        el.style.setProperty('--rx', rx + 'px');
        el.style.setProperty('--dy', dropY + 'px');
        el.style.setProperty('--drift', drift + 'px');
        el.style.animationDelay = (i * 0.04) + 's';
        layer.appendChild(el);
        setTimeout(() => el.remove(), 2000);
    }
}
function playFortifyParticles(fromName, toName, count, color) {
    const A = getTerritoryCenterInViewport(fromName);
    const B = getTerritoryCenterInViewport(toName);
    const layer = document.getElementById('effect-layer');
    if (!A || !B || !layer) return;
    const num = Math.min(Math.max(1, count), 12);
    const ctrlY = Math.min(A.y, B.y) - 40;
    for (let i = 0; i < num; i++) {
        const mx = A.x + (B.x - A.x) * 0.5 + (Math.random() - 0.5) * 20;
        const my = ctrlY + (Math.random() - 0.5) * 15;
        const el = document.createElement('span');
        el.className = 'fortify-particle';
        el.style.left = '0'; el.style.top = '0';
        el.style.background = color || 'var(--accent)';
        el.style.setProperty('--ax', A.x + (Math.random() - 0.5) * 8 + 'px');
        el.style.setProperty('--ay', A.y + (Math.random() - 0.5) * 8 + 'px');
        el.style.setProperty('--bx', B.x + (Math.random() - 0.5) * 8 + 'px');
        el.style.setProperty('--by', B.y + (Math.random() - 0.5) * 8 + 'px');
        el.style.setProperty('--mx', mx + 'px');
        el.style.setProperty('--my', my + 'px');
        el.style.animationDelay = (i * 0.08) + 's';
        layer.appendChild(el);
        setTimeout(() => el.remove(), 2200);
    }
}

// ===== ACTIONS =====

async function doReinforce(territory, count) {
    const d = await api('reinforce', { territory, armies: count });
    if (d.ok) {
        playS('reinforce');
        const cp = currentPlayer();
        playReinforceParticles(territory, count * 6, cp ? cp.color : null);
        toast(`➕ ${count} army placed (${d.remaining} left)`);
        await poll();
        if (selectedTerr) renderTerrCard(selectedTerr);
    } else { playS('error'); toast(d.msg || 'Error'); }
}

async function doRedeemCards() {
    const d = await api('redeem_cards');
    if (d.ok) {
        playS('card_redeem');
        toast(`🃏 Redeemed cards for <strong>+${d.bonus}</strong> armies! (${d.remaining} total)`);
        await poll();
        if (selectedTerr) renderTerrCard(selectedTerr);
    } else { playS('error'); toast(d.msg || 'Error'); }
}

let pendingInherited = null;

async function doAttack(from, to) {
    document.querySelectorAll('.dropdown.is-active').forEach(d => d.classList.remove('is-active'));
    const d = await api('attack', { from, to });
    if (d.ok) {
        playS('dice_roll');
        const won = d.def_loss >= d.att_loss;
        pendingInherited = (d.cards_inherited && d.cards_inherited.length > 0)
            ? { player: d.eliminated_player, cards: d.cards_inherited } : null;
        showDiceModal(d.att_dice, d.def_dice, won, d.conquered, d.card_earned, from, to, d.min_advance, d.max_advance);
        if (d.conquered) {
            if (d.eliminated_player) toast(`☠️ Player eliminated!`, 3000);
            getTerrElements(to).forEach(el => { el.classList.remove('conquered'); void el.offsetWidth; el.classList.add('conquered'); setTimeout(()=>el.classList.remove('conquered'),2000); });
        }
        if (!d.conquered) {
            setTimeout(async () => { await poll(); if (selectedTerr) renderTerrCard(selectedTerr); }, 1200);
        }
    } else { playS('error'); toast(d.msg || 'Attack failed'); }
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
    const from = fortifyFrom, to = fortifyTo;
    const fromT = G.territories[from];
    const owner = fromT ? G.players.find(p => parseInt(p.id) === parseInt(fromT.owner_player_id)) : null;
    const d = await api('fortify', { from, to, count });
    if (d.ok) {
        playS('phase');
        playFortifyParticles(from, to, count, owner ? owner.color : null);
        toast(`➡️ Moved ${count} armies to ${PRETTY[to]||to}`);
        fortifyFrom = null; fortifyTo = null;
        closeTerrCard();
        if (d.card_earned) {
            showCardModal(d.card_earned, () => { poll(); });
        } else {
            await poll();
        }
    } else { playS('error'); toast(d.msg || 'Error'); }
}

function doSkip() {
    playS('skip');
    api('skip_attack').then(() => { closeTerrCard(); poll(); });
}

async function doEndTurn() {
    playS('end_turn');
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

    playS('card_earned');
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
    playS('elimination');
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
        playS('dice_reveal');
        playS(won ? 'attack_win' : 'attack_lose');
        if (conquered) playS('conquest');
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
                    playS('phase');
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
                } else { playS('error'); toast(r.msg || 'Error'); }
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
    const name = getTerritoryName(el);
    if (!name) return;
    selectedTerr = name;
    clearHL();
    getTerrElements(name).forEach(elt => elt.classList.add('sel'));
    const t = G.territories[name];
    if (t) {
        const phase = G.turn.phase;
        const myTurn = isMyTurn();
        if (phase === 'attack' && myTurn) {
            if (isMine(t) && parseInt(t.armies) >= 2) {
                (ADJ[name]||[]).forEach(n => {
                    const nt = G.territories[n];
                    if (nt && !isMine(nt)) getTerrElements(n).forEach(ne => ne.classList.add('atk'));
                });
            } else if (!isMine(t)) {
                (ADJ[name]||[]).forEach(n => {
                    const nt = G.territories[n];
                    if (nt && isMine(nt) && parseInt(nt.armies) >= 2) getTerrElements(n).forEach(ne => ne.classList.add('atk'));
                });
            }
        }
        if (phase === 'fortify' && myTurn && isMine(t) && parseInt(t.armies) >= 2) {
            (ADJ[name]||[]).forEach(n => {
                const nt = G.territories[n];
                if (nt && isMine(nt)) getTerrElements(n).forEach(ne => ne.classList.add('frt'));
            });
        }
    }
    renderTerrCard(name);
}

function clearHL() {
    document.querySelectorAll('#map-wrap .territory').forEach(e => e.classList.remove('sel','atk','frt','dd-hover'));
}

function hlTerr(name) {
    getTerrElements(name).forEach(el => { el.parentNode.appendChild(el); el.classList.add('dd-hover'); });
}
function unhlTerr(name) {
    getTerrElements(name).forEach(el => el.classList.remove('dd-hover'));
}

// ===== POLL =====
let pollIntervalId = null;
let lastTurnPlayerId = null;
let lastStatus = null;
let firstPollDone = false;
const POLL_FAST = 1500;
const POLL_SLOW = 3000;
const POLL_BACKGROUND = 10000;

function schedulePoll() {
    if (pollIntervalId != null) clearInterval(pollIntervalId);
    const hidden = document.hidden;
    const ms = hidden ? POLL_BACKGROUND : (isMyTurn() ? POLL_FAST : POLL_SLOW);
    pollIntervalId = setInterval(poll, ms);
}
async function poll() {
    const d = await api('state');
    if (d.ok) {
        const prevStatus = G.status;
        const prevTurnId = G.turn ? parseInt(G.turn.current_player_id) : null;
        G.status = d.status;
        G.players = d.players;
        G.territories = d.territories;
        G.turn = d.turn;
        G.my_cards = d.my_cards || [];
        G.can_redeem = d.can_redeem || false;
        G.reinforce_left = d.reinforce_left;
        const nowTurnId = G.turn ? parseInt(G.turn.current_player_id) : null;
        if (!firstPollDone && G.status === 'active') {
            firstPollDone = true;
            playM('lobby', { loop: true });
        }
        if (G.status === 'ended' && prevStatus !== 'ended') {
            const myTerrs = Object.values(G.territories).filter(t => parseInt(t.owner_player_id) === MY_PID);
            if (myTerrs.length > 0) {
                playM('victory');
                playS('victory_sting');
            } else {
                playS('defeat');
            }
        } else if (nowTurnId === MY_PID && prevTurnId !== MY_PID && G.status === 'active') {
            playS('your_turn');
        }
        lastTurnPlayerId = nowTurnId;
        lastStatus = G.status;
        render();
        schedulePoll();
    }
}
document.addEventListener('visibilitychange', () => { schedulePoll(); });

// ===== INIT =====
function getTerritoryNameFromElement(el) {
    if (!el) return '';
    const path = el.closest?.('.territory');
    if (path) return getTerritoryName(path);
    const label = el.closest?.('g[data-territory]');
    if (label) return label.getAttribute('data-territory') || '';
    return '';
}

let lastMapHoverTerr = null;
function clearMapHover() {
    if (lastMapHoverTerr) {
        getTerrElements(lastMapHoverTerr).forEach(el => {
            el.classList.remove('terr-hover');
            const svg = el.closest('svg');
            if (svg) svg.querySelector('g[data-territory="' + el.id + '"]')?.classList.remove('label-hover');
        });
        lastMapHoverTerr = null;
    }
}
function setMapHover(name) {
    if (name === lastMapHoverTerr) return;
    clearMapHover();
    if (!name) return;
    lastMapHoverTerr = name;
    getTerrElements(name).forEach(el => {
        el.classList.add('terr-hover');
        const svg = el.closest('svg');
        if (svg) svg.querySelector('g[data-territory="' + el.id + '"]')?.classList.add('label-hover');
    });
}

function doSelectTerritory(name) {
    if (!name) return;
    selectedTerr = name;
    clearHL();
    getTerrElements(name).forEach(elt => elt.classList.add('sel'));
    const t = G.territories[name];
    if (t) {
        const phase = G.turn.phase;
        const myTurn = isMyTurn();
        if (phase === 'attack' && myTurn) {
            if (isMine(t) && parseInt(t.armies) >= 2) {
                (ADJ[name]||[]).forEach(n => {
                    const nt = G.territories[n];
                    if (nt && !isMine(nt)) getTerrElements(n).forEach(ne => ne.classList.add('atk'));
                });
            } else if (!isMine(t)) {
                (ADJ[name]||[]).forEach(n => {
                    const nt = G.territories[n];
                    if (nt && isMine(nt) && parseInt(nt.armies) >= 2) getTerrElements(n).forEach(ne => ne.classList.add('atk'));
                });
            }
        }
        if (phase === 'fortify' && myTurn && isMine(t) && parseInt(t.armies) >= 2) {
            (ADJ[name]||[]).forEach(n => {
                const nt = G.territories[n];
                if (nt && isMine(nt)) getTerrElements(n).forEach(ne => ne.classList.add('frt'));
            });
        }
    }
    renderTerrCard(name);
}

function bindMapEvents() {
    document.querySelectorAll('#map-wrap .territory').forEach(el => {
        el.addEventListener('click', onTerrClick);
        el.addEventListener('mouseenter', function() { this.parentNode.appendChild(this); });
        el.addEventListener('mouseenter', function() {
            const svg = this.closest('svg');
            if (svg) svg.querySelector('g[data-territory="' + this.id + '"]')?.classList.add('label-hover');
        });
        el.addEventListener('mouseleave', function() {
            const svg = this.closest('svg');
            if (svg) svg.querySelector('g[data-territory="' + this.id + '"]')?.classList.remove('label-hover');
        });
    });

    var viewport = document.getElementById('map-viewport');
    if (viewport) {
        viewport.addEventListener('mousemove', function(e) {
            var under = document.elementFromPoint(e.clientX, e.clientY);
            var name = getTerritoryNameFromElement(under);
            setMapHover(name);
        });
        viewport.addEventListener('mouseleave', clearMapHover);
        viewport.addEventListener('click', function(e) {
            var under = document.elementFromPoint(e.clientX, e.clientY);
            var name = getTerritoryNameFromElement(under);
            if (name) {
                e.preventDefault();
                e.stopPropagation();
                doSelectTerritory(name);
            }
        }, true);
    }
}

bindMapEvents();

poll();
schedulePoll();
if (window.innerWidth > 900) toggleDrawer();
