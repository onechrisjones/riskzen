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

function getTerritoryName(el) {
    return (el && (el.getAttribute('data-name') || el.id)) || '';
}
function getTerrElements(name) {
    return document.querySelectorAll('#map-wrap [data-name="' + name + '"]');
}

// Adjacency (for fortify detection and territory center lookup)
const ADJ = {
    alaska:['northwest_territory','alberta','kamchatka'],northwest_territory:['alaska','greenland','alberta','ontario','quebec'],
    greenland:['northwest_territory','ontario','quebec','iceland'],alberta:['alaska','northwest_territory','ontario','western_united_states'],
    ontario:['northwest_territory','greenland','alberta','quebec','western_united_states','eastern_united_states'],
    quebec:['northwest_territory','greenland','ontario','eastern_united_states'],
    western_united_states:['alberta','ontario','eastern_united_states','central_america'],
    eastern_united_states:['ontario','quebec','western_united_states','central_america'],
    central_america:['western_united_states','eastern_united_states','venezuela'],
    venezuela:['central_america','peru','brazil'],peru:['venezuela','brazil','argentina'],
    brazil:['venezuela','peru','argentina','north_africa'],argentina:['peru','brazil'],
    north_africa:['brazil','western_europe','southern_europe','egypt','east_africa','congo'],
    egypt:['north_africa','southern_europe','middle_east','east_africa'],
    east_africa:['north_africa','egypt','middle_east','congo','south_africa','madagascar'],
    congo:['north_africa','east_africa','south_africa'],south_africa:['east_africa','congo','madagascar'],
    madagascar:['east_africa','south_africa'],iceland:['greenland','great_britain','scandinavia'],
    scandinavia:['iceland','great_britain','ukraine','northern_europe'],
    great_britain:['iceland','scandinavia','northern_europe','western_europe'],
    ukraine:['scandinavia','northern_europe','southern_europe','middle_east','ural','afghanistan'],
    northern_europe:['scandinavia','great_britain','ukraine','southern_europe','western_europe'],
    southern_europe:['northern_europe','western_europe','ukraine','middle_east','north_africa','egypt'],
    western_europe:['great_britain','northern_europe','southern_europe','north_africa'],
    middle_east:['egypt','east_africa','southern_europe','ukraine','afghanistan','india'],
    ural:['ukraine','afghanistan','siberia','china'],afghanistan:['ukraine','middle_east','ural','india','china'],
    india:['middle_east','afghanistan','china','siam'],siberia:['ural','china','yakursk','irkutsk','mongolia'],
    china:['ural','afghanistan','india','siberia','siam','mongolia'],siam:['india','china','indonesia'],
    yakursk:['siberia','irkutsk','kamchatka'],irkutsk:['siberia','yakursk','mongolia','kamchatka'],
    mongolia:['siberia','china','irkutsk','japan','kamchatka'],japan:['mongolia','kamchatka'],
    kamchatka:['alaska','yakursk','irkutsk','mongolia','japan'],indonesia:['siam','new_guinea','western_australia'],
    new_guinea:['indonesia','western_australia','eastern_australia'],western_australia:['indonesia','new_guinea','eastern_australia'],
    eastern_australia:['new_guinea','western_australia'],
};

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
    const cp = currentPlayer();

    // Debug: log if territories data exists
    const terrCount = Object.keys(G.territories).length;
    const svgCount = document.querySelectorAll('#map-wrap .map-svg-wrap svg').length;
    const pathCount = document.querySelectorAll('#map-wrap .map-svg-wrap svg .territory').length;
    if (terrCount === 0 || svgCount === 0 || pathCount === 0) {
        console.log('Watch render debug: territories=' + terrCount + ', svgs=' + svgCount + ', paths=' + pathCount);
    }

    ensureTerritoryGlowLayer();

    const topbar = document.getElementById('topbar');
    if (topbar) topbar.style.setProperty('--topbar-player-color', cp?.color || 'var(--accent)');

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
                <div class="p-name">${escapeHtml(p.username)}</div>
                <div class="p-stats">🗺️ ${myTerrs.length} · ⚔️ ${totalArmies}</div>
            </div>
        </div>`;
    }).join('');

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
            const icon = PHASE_EMOJI[p] || '';
            return `<span class="${cls}">${icon} ${PHASE_LABEL[p]}</span>${arrow}`;
        }).join('');
        c.innerHTML = '<span class="phase-steps-indicator" aria-hidden="true"></span>' + stepsHtml;
    }
    positionPhaseIndicator();
    requestAnimationFrame(() => { requestAnimationFrame(positionPhaseIndicator); });
}

function renderArmyLabels() {
    const ns = 'http://www.w3.org/2000/svg';
    const svgs = document.querySelectorAll('#map-wrap .map-svg-wrap svg');
    if (!svgs.length) return;
    
    svgs.forEach((svg, copyIndex) => {
        const old = svg.querySelector('[id^="army-label-group"]');
        if (old) old.remove();
        const suffix = copyIndex === 0 ? '' : '-copy-' + copyIndex;
        const g = document.createElementNS(ns, 'g');
        g.id = 'army-label-group' + suffix;
        g.style.pointerEvents = 'none';

        const territories = svg.querySelectorAll('.territory');
        territories.forEach(el => {
            const name = getTerritoryName(el);
            const t = G.territories[name];
            if (!t || parseInt(t.armies) < 1) return;
            
            let bb;
            try {
                bb = el.getBBox();
                if (!bb || bb.width === 0 || bb.height === 0) return;
            } catch (e) {
                return;
            }
            
            const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
            const armies = parseInt(t.armies);
            const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
            const label = (owner ? owner.emoji : '') + ' ' + armies;
            const terrId = el.id;
            const territoryName = PRETTY[name] || name;

            const wrap = document.createElementNS(ns, 'g');
            wrap.setAttribute('data-territory', terrId);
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
    });
}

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

// ===== AUDIO =====
function playS(key) { try { window.RiskzenAudio && window.RiskzenAudio.playSound(key); } catch(e) {} }
function playM(key, opts) { try { window.RiskzenAudio && window.RiskzenAudio.playMusic(key, opts); } catch(e) {} }

// ===== DIFF + TOASTS =====
function diffAndToast(newState) {
    if (!prevState) return;

    const oldTurn = prevState.turn || {};
    const newTurn = newState.turn || {};
    const oldTerrs = prevState.territories || {};
    const newTerrs = newState.territories || {};

    // Turn change
    if (parseInt(newTurn.current_player_id) !== parseInt(oldTurn.current_player_id)) {
        playS('your_turn');
        const cp = newState.players.find(p => parseInt(p.id) === parseInt(newTurn.current_player_id));
        if (cp) toast(`👑 <strong>${escapeHtml(cp.emoji)} ${escapeHtml(cp.username)}</strong>'s turn`, 5000);
    }

    // Phase change (within same player)
    if (newTurn.phase !== oldTurn.phase && parseInt(newTurn.current_player_id) === parseInt(oldTurn.current_player_id)) {
        const cp = newState.players.find(p => parseInt(p.id) === parseInt(newTurn.current_player_id));
        const icon = PHASE_EMOJI[newTurn.phase] || '';
        if (newTurn.phase === 'end') {
            playM('victory');
            playS('victory_sting');
            toast(`🏆 <strong>Game Over!</strong> ${cp ? escapeHtml(cp.emoji) + ' ' + escapeHtml(cp.username) + ' wins!' : ''}`, 10000);
        } else if (cp) {
            playS('phase');
            toast(`${icon} ${escapeHtml(cp.emoji)} ${escapeHtml(cp.username)} — <strong>${PHASE_LABEL[newTurn.phase] || newTurn.phase}</strong>`);
        }
    }

    // Reinforce: same owner, army count increased → rain particles into that territory
    for (const tname in newTerrs) {
        const ot = oldTerrs[tname];
        const nt = newTerrs[tname];
        if (!ot || !nt) continue;
        if (parseInt(nt.owner_player_id) !== parseInt(ot.owner_player_id)) continue;
        const added = parseInt(nt.armies) - parseInt(ot.armies);
        if (added > 0) {
            const owner = newState.players.find(p => parseInt(p.id) === parseInt(nt.owner_player_id));
            playReinforceParticles(tname, added * 6, owner ? owner.color : null);
        }
    }

    // Fortify: one territory lost armies, adjacent same-owner gained → A→B particles
    for (const fromName in newTerrs) {
        const otFrom = oldTerrs[fromName];
        const ntFrom = newTerrs[fromName];
        if (!otFrom || !ntFrom) continue;
        const lost = parseInt(otFrom.armies) - parseInt(ntFrom.armies);
        if (lost <= 0) continue;
        const neighbors = ADJ[fromName];
        if (!neighbors) continue;
        for (const toName of neighbors) {
            const otTo = oldTerrs[toName];
            const ntTo = newTerrs[toName];
            if (!otTo || !ntTo) continue;
            if (parseInt(ntTo.owner_player_id) !== parseInt(otFrom.owner_player_id)) continue;
            const gained = parseInt(ntTo.armies) - parseInt(otTo.armies);
            if (gained > 0) {
                const moveCount = Math.min(lost, gained);
                const owner = newState.players.find(p => parseInt(p.id) === parseInt(ntFrom.owner_player_id));
                playFortifyParticles(fromName, toName, moveCount, owner ? owner.color : null);
                break;
            }
        }
    }

    // Territory ownership changes
    for (const tname in newTerrs) {
        const ot = oldTerrs[tname];
        const nt = newTerrs[tname];
        if (!ot || !nt) continue;
        if (parseInt(nt.owner_player_id) !== parseInt(ot.owner_player_id)) {
            playS('conquest');
            const newOwner = newState.players.find(p => parseInt(p.id) === parseInt(nt.owner_player_id));
            const oldOwner = newState.players.find(p => parseInt(p.id) === parseInt(ot.owner_player_id));
            if (newOwner) {
                toast(`🏰 <strong>${newOwner.emoji} ${newOwner.username}</strong> conquered <strong>${PRETTY[tname] || tname}</strong>${oldOwner ? ' from ' + oldOwner.emoji + ' ' + oldOwner.username : ''}!`, 5000);
                getTerrElements(tname).forEach(el => {
                    el.classList.remove('conquered'); void el.offsetWidth;
                    el.classList.add('conquered');
                    setTimeout(() => el.classList.remove('conquered'), 2000);
                });
            }
        }
    }

    // Game status change
    if (newState.status !== prevState.status) {
        if (newState.status === 'ended') {
            playM('victory');
            playS('victory_sting');
            const winner = newState.players.find(p => {
                const terrs = Object.values(newTerrs).filter(t => parseInt(t.owner_player_id) === parseInt(p.id));
                return terrs.length > 0;
            });
            if (winner) toast(`🏆🏆🏆 <strong>${winner.emoji} ${winner.username} has conquered the world!</strong> 🏆🏆🏆`, 15000);
        }
    }
}

// ===== POLL =====
const WATCH_POLL_VISIBLE = 2000;
const WATCH_POLL_BACKGROUND = 10000;
let watchPollIntervalId = null;
let watchFirstPollDone = false;

function scheduleWatchPoll() {
    if (watchPollIntervalId != null) clearInterval(watchPollIntervalId);
    const ms = document.hidden ? WATCH_POLL_BACKGROUND : WATCH_POLL_VISIBLE;
    watchPollIntervalId = setInterval(poll, ms);
}

async function poll() {
    try {
        const qs = new URLSearchParams({ action: 'state', game_id: GID }).toString();
        const r = await fetch('api.php?' + qs);
        const d = await r.json();
        if (d.ok) {
            if (!watchFirstPollDone) {
                watchFirstPollDone = true;
                playM('lobby', { loop: true });
            }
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
    } catch (e) {
        console.error('Watch poll error:', e);
    }
}

function bindMapEvents() {
    document.querySelectorAll('#map-wrap .territory').forEach(el => {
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
}

// Debug function - call from console: debugWatch()
window.debugWatch = function() {
    console.log('G.territories keys:', Object.keys(G.territories).length ? Object.keys(G.territories).slice(0, 5) : 'EMPTY');
    console.log('G.players:', G.players.length);
    console.log('SVG found:', document.querySelectorAll('#map-wrap .map-svg-wrap svg').length);
    console.log('.territory paths:', document.querySelectorAll('#map-wrap .map-svg-wrap svg .territory').length);
    console.log('Army label groups:', document.querySelectorAll('[id^="army-label-group"]').length);
    const svg = document.querySelector('#map-wrap .map-svg-wrap svg');
    if (svg) {
        const terr = svg.querySelector('.territory');
        if (terr) {
            console.log('Sample territory:', terr.id, 'data-name:', terr.getAttribute('data-name'));
            try {
                const bb = terr.getBBox();
                console.log('getBBox:', bb.x, bb.y, bb.width, bb.height);
            } catch (e) {
                console.log('getBBox error:', e);
            }
        }
    }
};

// ===== INIT =====
bindMapEvents();

// Initial poll
poll();

// Retry render after SVG has been laid out
setTimeout(() => {
    if (Object.keys(G.territories).length > 0) {
        render();
    }
}, 500);

scheduleWatchPoll();
document.addEventListener('visibilitychange', () => { scheduleWatchPoll(); });
if (window.innerWidth > 900) toggleDrawer();
