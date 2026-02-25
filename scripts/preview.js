// ===== RISK ZEN — PREVIEW (demo buttons + territory action card) =====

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
const ALL_TERRITORIES = Object.keys(ADJ);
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

const PHASE_ICON = { lobby:'🎲', draft:'🎲', reinforce:'➕', attack:'⚔️', fortify:'➡️', end:'🏆' };
const PHASE_LABEL = { lobby:'Lobby', draft:'Draft', reinforce:'Reinforce', attack:'Attack', fortify:'Fortify', end:'Game Over' };
const PHASE_ORDER = ['reinforce','attack','fortify'];
const CARD_ICONS = { infantry:'🗡️', cavalry:'🐴', artillery:'💣', wild:'🌟' };

let G = {
    status:'active', players:PLAYERS_INIT, territories:TERRITORIES_INIT, turn:TURN_INIT,
    my_cards:[
        {id:1,type:'infantry',territory:'alaska'},{id:2,type:'cavalry',territory:'brazil'},
        {id:3,type:'artillery',territory:'japan'},{id:4,type:'wild',territory:null}
    ],
    can_redeem:true, reinforce_left:7
};
let selectedTerr = null;

function toggleDrawer() { document.getElementById('drawer').classList.toggle('open'); }
function escapeHtml(s) {
    if (s == null || s === undefined) return '';
    const t = document.createElement('div');
    t.textContent = s;
    return t.innerHTML;
}
function currentPlayer() { return G.players.find(p => parseInt(p.id) === parseInt(G.turn.current_player_id)); }
function isMine(t) { return t && parseInt(t.owner_player_id) === MY_PID; }

function toast(msg, ms=3000) {
    const d = document.createElement('div');
    d.className = 'toast'; d.innerHTML = msg;
    document.getElementById('toasts').appendChild(d);
    setTimeout(() => d.remove(), ms);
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
            if (p === phase) cls += ' active'; else if (i < idx) cls += ' done';
            const arrow = i < PHASE_ORDER.length - 1 ? '<span class="phase-step-arrow">▸</span>' : '';
            return `<span class="${cls}">${PHASE_ICON[p]} ${PHASE_LABEL[p]}</span>${arrow}`;
        }).join('');
        c.innerHTML = '<span class="phase-steps-indicator" aria-hidden="true"></span>' + stepsHtml;
    }
    positionPhaseIndicator();
    requestAnimationFrame(() => { requestAnimationFrame(positionPhaseIndicator); });
}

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

function render() {
    const phase = G.turn ? G.turn.phase : 'lobby';
    const myTurn = parseInt(G.turn.current_player_id) === MY_PID;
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
        const active = parseInt(p.id) === parseInt(G.turn.current_player_id);
        const pipStyle = active ? ` style="--pip-color:${p.color}"` : '';
        return `<span class="emoji-pip ${active?'active':''}" title="${escapeHtml(p.username)}"${pipStyle}><span class="pip-ring"></span>${escapeHtml(p.emoji)}</span>`;
    }).join('');

    document.getElementById('player-list').innerHTML = G.players.map(p => {
        const isCurrent = parseInt(p.id) === parseInt(G.turn.current_player_id);
        const myTerrs = Object.values(G.territories).filter(t => parseInt(t.owner_player_id) === parseInt(p.id));
        const totalArmies = myTerrs.reduce((s,t) => s + parseInt(t.armies), 0);
        return `<div class="p-card ${isCurrent?'current':''}">
            <span class="p-pip" style="background:${p.color}"></span>
            <span class="p-emoji">${escapeHtml(p.emoji)}</span>
            <div>
                <div class="p-name">${escapeHtml(p.username)}${parseInt(p.id)===MY_PID?' <small style="color:var(--dim)">(you)</small>':''}</div>
                <div class="p-stats">🗺️ ${myTerrs.length} · ⚔️ ${totalArmies}</div>
            </div>
        </div>`;
    }).join('');

    document.getElementById('action-hint').innerHTML = '🧪 Preview demos ▸';

    document.querySelectorAll('.territory').forEach(el => {
        const name = getTerritoryName(el);
        const t = G.territories[name];
        if (!t) return;
        const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
        el.style.fill = owner ? muteColor(owner.color) : 'var(--border)';
    });

    renderArmyLabels();
    if (selectedTerr) renderTerrCard(selectedTerr);
}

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
            const cx = bb.x + bb.width/2, cy = bb.y + bb.height/2;
            const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
            const label = (owner ? owner.emoji : '') + ' ' + t.armies;
            const terrId = el.id;
            const territoryName = PRETTY[name] || name;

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
            rect.setAttribute('x', cx-17); rect.setAttribute('y', cy-7);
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

// ===== TERRITORY ACTION CARD =====
function closeTerrCard() {
    document.getElementById('terr-card').style.display = 'none';
    selectedTerr = null;
    document.querySelectorAll('#map-wrap .territory').forEach(e => e.classList.remove('sel','atk','frt','dd-hover'));
}

function renderTerrCard(name) {
    const t = G.territories[name];
    if (!t) { closeTerrCard(); return; }
    const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
    const neighbors = ADJ[name]||[];
    const phase = G.turn.phase;
    const mine = isMine(t);
    const armies = parseInt(t.armies);

    let html = `<div class="tc-header">
        <div class="tc-name">${PRETTY[name]||name}</div>
        <div class="tc-owner" style="color:${owner?.color||'var(--dim)'}">${owner ? escapeHtml(owner.emoji)+' '+escapeHtml(owner.username) : 'Unclaimed'}</div>
        <div class="tc-stats">⚔️ ${armies} armies · Borders: ${neighbors.map(n=>PRETTY[n]||n).join(', ')}</div>
    </div>`;

    if (phase === 'reinforce' && mine) {
        const left = G.reinforce_left ?? 0;
        html += `<div class="tc-section">
            <div class="tc-section-title">➕ Reinforce</div>
            ${left > 0 ? `<button class="button is-small btn-gold" onclick="toast('➕ Army placed (demo)')" style="width:100%">Place 1 army (${left} left)</button>` : `<div style="color:var(--dim);font-size:.82rem">All armies placed</div>`}
        </div>`;
        if (G.my_cards.length > 0) {
            html += `<div class="tc-section">
                <div class="tc-section-title">🃏 Your Cards (${G.my_cards.length})</div>
                <div class="tc-cards">${G.my_cards.map(c =>
                    `<span class="tc-card-chip ${c.type}">${CARD_ICONS[c.type]} ${c.type}${c.territory ? ' · '+(PRETTY[c.territory]||c.territory) : ''}</span>`
                ).join('')}</div>
                ${G.can_redeem ? `<button class="button is-small btn-gold mt-2" onclick="toast('🃏 Redeemed cards! (demo)')" style="width:100%">🃏 Turn in set</button>` : ''}
            </div>`;
        }
    }

    if (phase === 'attack') {
        if (mine && armies >= 2) {
            const enemies = neighbors.filter(n => { const nt = G.territories[n]; return nt && !isMine(nt); });
            if (enemies.length) {
                html += `<div class="tc-section">
                    <div class="tc-section-title">⚔️ Attack from here</div>
                    <div class="dropdown is-up" id="dd-attack">
                        <div class="dropdown-trigger"><button class="button is-small" onclick="toggleDD('dd-attack')"><span>Choose target…</span><span class="icon is-small">▾</span></button></div>
                        <div class="dropdown-menu"><div class="dropdown-content">
                            ${enemies.map(n => { const nt=G.territories[n]; const no=G.players.find(p=>parseInt(p.id)===parseInt(nt.owner_player_id));
                                return `<a class="dropdown-item" onclick="toast('⚔️ Attacking ${PRETTY[n]} (demo)')" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">${no ? escapeHtml(no.emoji) : ''} ${PRETTY[n]||n} (${nt.armies})</a>`; }).join('')}
                        </div></div>
                    </div>
                </div>`;
            }
        }
        if (!mine) {
            const myBorders = neighbors.filter(n => { const nt=G.territories[n]; return nt && isMine(nt) && parseInt(nt.armies) >= 2; });
            if (myBorders.length) {
                html += `<div class="tc-section">
                    <div class="tc-section-title">⚔️ Attack this territory</div>
                    <div class="dropdown is-up" id="dd-attack-from">
                        <div class="dropdown-trigger"><button class="button is-small" onclick="toggleDD('dd-attack-from')"><span>Attack from…</span><span class="icon is-small">▾</span></button></div>
                        <div class="dropdown-menu"><div class="dropdown-content">
                            ${myBorders.map(n => { const nt=G.territories[n]; return `<a class="dropdown-item" onclick="toast('⚔️ Attacking from ${PRETTY[n]} (demo)')" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">From ${PRETTY[n]||n} (${nt.armies})</a>`; }).join('')}
                        </div></div>
                    </div>
                </div>`;
            }
        }
    }

    if (phase === 'fortify' && mine && armies >= 2) {
        const friends = neighbors.filter(n => { const nt=G.territories[n]; return nt && isMine(nt); });
        if (friends.length) {
            html += `<div class="tc-section">
                <div class="tc-section-title">➡️ Move armies</div>
                <div class="dropdown is-up" id="dd-fortify">
                    <div class="dropdown-trigger"><button class="button is-small" onclick="toggleDD('dd-fortify')"><span>Move to…</span><span class="icon is-small">▾</span></button></div>
                    <div class="dropdown-menu"><div class="dropdown-content">
                        ${friends.map(n => `<a class="dropdown-item" onclick="toast('➡️ Moving to ${PRETTY[n]} (demo)')" onmouseenter="hlTerr('${n}')" onmouseleave="unhlTerr('${n}')">${PRETTY[n]||n}</a>`).join('')}
                    </div></div>
                </div>
            </div>`;
        }
    }

    if (!html.includes('tc-section')) html += `<div class="tc-section"><div style="color:var(--dim);font-size:.82rem">No actions available</div></div>`;

    document.getElementById('tc-content').innerHTML = html;
    document.getElementById('terr-card').style.display = 'block';
}

function toggleDD(id) { const el = document.getElementById(id); if (el) el.classList.toggle('is-active'); }

function hlTerr(name) {
    getTerrElements(name).forEach(el => { el.parentNode.appendChild(el); el.classList.add('dd-hover'); });
}
function unhlTerr(name) {
    getTerrElements(name).forEach(el => el.classList.remove('dd-hover'));
}
document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown')) document.querySelectorAll('.dropdown.is-active').forEach(d => d.classList.remove('is-active')); });

function getTerritoryNameFromElement(el) {
    if (!el) return '';
    var path = el.closest?.('.territory');
    if (path) return getTerritoryName(path);
    var label = el.closest?.('g[data-territory]');
    if (label) return label.getAttribute('data-territory') || '';
    return '';
}

var lastMapHoverTerrPreview = null;
function clearMapHoverPreview() {
    if (lastMapHoverTerrPreview) {
        getTerrElements(lastMapHoverTerrPreview).forEach(function(el) {
            el.classList.remove('terr-hover');
            var svg = el.closest('svg');
            if (svg) svg.querySelector('g[data-territory="' + el.id + '"]')?.classList.remove('label-hover');
        });
        lastMapHoverTerrPreview = null;
    }
}
function setMapHoverPreview(name) {
    if (name === lastMapHoverTerrPreview) return;
    clearMapHoverPreview();
    if (!name) return;
    lastMapHoverTerrPreview = name;
    getTerrElements(name).forEach(function(el) {
        el.classList.add('terr-hover');
        var svg = el.closest('svg');
        if (svg) svg.querySelector('g[data-territory="' + el.id + '"]')?.classList.add('label-hover');
    });
}

function doSelectTerritoryPreview(name) {
    if (!name) return;
    selectedTerr = name;
    document.querySelectorAll('#map-wrap .territory').forEach(function(x) { x.classList.remove('sel','atk','frt','dd-hover'); });
    getTerrElements(name).forEach(function(elt) { elt.classList.add('sel'); });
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
            setMapHoverPreview(name);
        });
        viewport.addEventListener('mouseleave', clearMapHoverPreview);
        function handleViewportPointer(e) {
            var under = document.elementFromPoint(e.clientX, e.clientY);
            var name = getTerritoryNameFromElement(under);
            if (name) {
                e.preventDefault();
                e.stopPropagation();
                doSelectTerritoryPreview(name);
            }
        }
        viewport.addEventListener('mousedown', handleViewportPointer, true);
        viewport.addEventListener('click', handleViewportPointer, true);
    }
}

function onTerrClick(e) {
    const el = e.currentTarget;
    const name = getTerritoryName(el);
    if (!name) return;
    selectedTerr = name;
    document.querySelectorAll('#map-wrap .territory').forEach(x => x.classList.remove('sel','atk','frt','dd-hover'));
    getTerrElements(name).forEach(elt => elt.classList.add('sel'));
    renderTerrCard(name);
}

// ===== PARTICLE EFFECTS (preview) =====
function getTerritoryCenterInViewport(territoryName) {
    const viewport = document.getElementById('map-viewport');
    const svg = viewport && viewport.querySelector('.map-svg-wrap svg');
    const path = svg && svg.querySelector('.territory[data-name="' + territoryName + '"]');
    if (!path || !svg) return null;
    const bb = path.getBBox();
    const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
    const pt = svg.createSVGPoint();
    pt.x = cx;
    pt.y = cy;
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
    const midX = (A.x + B.x) / 2;
    const midY = (A.y + B.y) / 2;
    const ctrlY = Math.min(A.y, B.y) - 40;
    for (let i = 0; i < num; i++) {
        const t = i / (num + 1);
        const mx = A.x + (B.x - A.x) * 0.5 + (Math.random() - 0.5) * 20;
        const my = ctrlY + (Math.random() - 0.5) * 15;
        const el = document.createElement('span');
        el.className = 'fortify-particle';
        el.style.left = '0';
        el.style.top = '0';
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

// ===== DEMO FUNCTIONS =====
function rand(a,b) { return Math.floor(Math.random()*(b-a+1))+a; }
function pick(arr) { return arr[Math.floor(Math.random()*arr.length)]; }

function demoReinforce() {
    const tn = pick(ALL_TERRITORIES);
    const t = G.territories[tn];
    if (!t) return;
    const owner = G.players.find(p => parseInt(p.id) === parseInt(t.owner_player_id));
    const add = rand(1, 3);
    G.territories[tn].armies = parseInt(t.armies) + add;
    playS('reinforce');
    render();
    playReinforceParticles(tn, add * 6, owner ? owner.color : null);
    toast(`➕ Placed ${add} in <strong>${PRETTY[tn]}</strong>`, 2500);
}

function demoFortify() {
    const from = pick(ALL_TERRITORIES);
    const fromT = G.territories[from];
    if (!fromT || parseInt(fromT.armies) < 2) { toast('Need 2+ armies to fortify (demo)'); return; }
    const neighbors = ADJ[from] || [];
    const mine = neighbors.filter(n => {
        const t = G.territories[n];
        return t && parseInt(t.owner_player_id) === parseInt(fromT.owner_player_id);
    });
    if (!mine.length) { toast('Pick a territory with friendly neighbor (demo)'); return; }
    const to = pick(mine);
    const toT = G.territories[to];
    const move = Math.min(rand(1, 3), parseInt(fromT.armies) - 1, 5);
    if (move < 1) return;
    G.territories[from].armies = parseInt(fromT.armies) - move;
    G.territories[to].armies = parseInt(toT.armies) + move;
    playS('phase');
    const owner = G.players.find(p => parseInt(p.id) === parseInt(fromT.owner_player_id));
    render();
    playFortifyParticles(from, to, move, owner ? owner.color : null);
    toast(`➡️ Moved ${move} to <strong>${PRETTY[to]}</strong>`, 2500);
}

function demoRollDice() {
    const na=rand(1,3), nd=rand(1,2);
    const att=Array.from({length:na},()=>rand(1,6)).sort((a,b)=>b-a);
    const def=Array.from({length:nd},()=>rand(1,6)).sort((a,b)=>b-a);
    let al=0,dl=0;
    for(let i=0;i<Math.min(att.length,def.length);i++){if(att[i]>def[i])dl++;else al++;}
    const won=dl>=al;
    playS('dice_roll');
    const ov=document.getElementById('dice-overlay');
    ov.classList.remove('show'); void ov.offsetWidth;
    document.getElementById('dice-attacker').innerHTML=att.map(()=>'<div class="big-die att rolling">?</div>').join('');
    document.getElementById('dice-defender').innerHTML=def.map(()=>'<div class="big-die def rolling">?</div>').join('');
    const res=document.getElementById('dice-result');
    res.className='dice-result rolling';
    res.textContent='Rolling…';
    ov.classList.add('show');
    const rollDuration=800+Math.random()*2200;
    setTimeout(()=>{
        playS('dice_reveal');
        playS(won ? 'attack_win' : 'attack_lose');
        document.getElementById('dice-attacker').innerHTML=att.map(n=>`<div class="big-die att">${n}</div>`).join('');
        document.getElementById('dice-defender').innerHTML=def.map(n=>`<div class="big-die def">${n}</div>`).join('');
        res.className='dice-result '+(won?'win':'lose');
        res.textContent=won?`⚔️ Attacker wins! (-${al} att, -${dl} def)`:`🛡️ Defender holds! (-${al} att, -${dl} def)`;
        toast(won?'⚔️ Attack succeeded!':'🛡️ Attack repelled!',2500);
    },rollDuration);
    setTimeout(()=>ov.classList.remove('show'),rollDuration+5000);
}
function closeDice(){document.getElementById('dice-overlay').classList.remove('show');}

function demoConquest() {
    playS('conquest');
    const tn=pick(ALL_TERRITORIES);
    const els = getTerrElements(tn);
    if (!els.length) return;
    const oldO=parseInt(G.territories[tn].owner_player_id);
    const newO=pick(G.players.map(p=>parseInt(p.id)).filter(id=>id!==oldO));
    const no=G.players.find(p=>parseInt(p.id)===newO);
    G.territories[tn].owner_player_id=newO;G.territories[tn].armies=rand(1,3);
    els.forEach(el => { el.classList.remove('conquered'); void el.offsetWidth; el.classList.add('conquered'); setTimeout(()=>el.classList.remove('conquered'),2000); });
    render(); toast(`🏰 ${escapeHtml(no.emoji)} ${escapeHtml(no.username)} conquered <strong>${PRETTY[tn]}</strong>!`,3000);
}

const CARD_TYPES=[{type:'infantry',icon:'🗡️',label:'Infantry'},{type:'cavalry',icon:'🐴',label:'Cavalry'},{type:'artillery',icon:'💣',label:'Artillery'},{type:'wild',icon:'🌟',label:'Wild Card'}];
function demoCard() {
    playS('card_earned');
    const card=pick(CARD_TYPES);const tn=card.type==='wild'?null:pick(ALL_TERRITORIES);
    const inner=document.getElementById('card-inner');inner.className=card.type;
    document.getElementById('card-type-icon').textContent=card.icon;
    document.getElementById('card-territory').textContent=tn?(PRETTY[tn]||tn):'— Any Territory —';
    document.getElementById('card-type-label').textContent=card.label;
    const ov=document.getElementById('card-overlay');ov.classList.remove('show');void ov.offsetWidth;ov.classList.add('show');
    toast(`🃏 You earned a <strong>${card.label}</strong> card!`,2500);
}
function closeCard(){document.getElementById('card-overlay').classList.remove('show');}

let phaseIdx=0;
function demoPhase() {
    playS('phase');
    phaseIdx=(phaseIdx+1)%PHASE_ORDER.length;
    G.turn.phase=PHASE_ORDER[phaseIdx];
    if(phaseIdx===0){const ids=G.players.map(p=>parseInt(p.id));const ci=ids.indexOf(parseInt(G.turn.current_player_id));G.turn.current_player_id=ids[(ci+1)%ids.length];}
    render();
    const cp=currentPlayer();toast(`${PHASE_ICON[G.turn.phase]} Phase: <strong>${PHASE_LABEL[G.turn.phase]}</strong> — ${escapeHtml(cp.emoji)} ${escapeHtml(cp.username)}`,2000);
    if(selectedTerr)renderTerrCard(selectedTerr);
}

function demoToast(){toast(pick(['➕ Army placed (4 left)','⚔️ Need 2+ armies','🚫 Not your territory!','🏰 Conquered Alaska!','🃏 Card earned!','➡️ Moved 3 armies','⏳ Waiting...','👑 Your turn!','🎲 Rolling dice...','🛡️ Defense holds!']),3000);}

function demoGameOver() {
    playM('victory');
    playS('victory_sting');
    const w=pick(G.players);
    document.getElementById('go-emoji').textContent=w.emoji;
    document.getElementById('go-name').textContent=w.username;
    document.getElementById('go-name').style.color=w.color;
    const ov=document.getElementById('gameover-overlay');ov.classList.remove('show');void ov.offsetWidth;ov.classList.add('show');
}
function closeGameOver(){document.getElementById('gameover-overlay').classList.remove('show');}

// ===== INIT =====
bindMapEvents();
render();
playM('lobby', { loop: true });
if (window.innerWidth > 900) toggleDrawer();
