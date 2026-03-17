// ===== CONFIG =====
const API_BASE = '/api';
const POKEMON_PER_PAGE = 40;
const MAX_POKEMON = 1025;

// Pokemon cry URL
const CRY_BASE = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest';

// ===== STATE =====
let allPokemon = [];
let displayedPokemon = [];
let favorites = JSON.parse(localStorage.getItem('pokedex-favorites') || '[]');
let currentView = 'all';
let currentOffset = 0;
let isLoading = false;
let currentCryAudio = null;

// Team state
let team = JSON.parse(localStorage.getItem('pokedex-team') || '[]');

// Quiz state
let quizScore = { correct: 0, total: 0 };
let currentQuizPokemon = null;
let quizRevealed = false;

// ===== TYPE TRANSLATIONS =====
const typeTranslations = {
    normal: 'Normal', fire: 'Feu', water: 'Eau', electric: 'Électrik',
    grass: 'Plante', ice: 'Glace', fighting: 'Combat', poison: 'Poison',
    ground: 'Sol', flying: 'Vol', psychic: 'Psy', bug: 'Insecte',
    rock: 'Roche', ghost: 'Spectre', dragon: 'Dragon', dark: 'Ténèbres',
    steel: 'Acier', fairy: 'Fée'
};

const typeList = Object.keys(typeTranslations);

const statNames = {
    hp: 'PV', attack: 'ATK', defense: 'DEF',
    'special-attack': 'ATS', 'special-defense': 'ASD', speed: 'VIT'
};

const learnMethodLabels = {
    'level-up': 'Niveau',
    'machine': 'CT/CS',
    'tutor': 'Tuteur',
    'egg': 'Oeuf'
};

// Gen ranges
const genRanges = {
    1: [1, 151], 2: [152, 251], 3: [252, 386], 4: [387, 493],
    5: [494, 649], 6: [650, 721], 7: [722, 809], 8: [810, 905], 9: [906, 1025]
};

// ===== TYPE EFFECTIVENESS CHART (Gen VI+) =====
// TYPE_CHART[attacker][defender] = multiplier (default 1)
const TYPE_CHART = {
    normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
    fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
    poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
    ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
    rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
    dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
    dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
    steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
    fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
};

// ===== DOM =====
const grid = document.getElementById('pokemon-grid');
const searchInput = document.getElementById('search');
const typeFilter = document.getElementById('type-filter');
const genFilter = document.getElementById('gen-filter');
const sortFilter = document.getElementById('sort-filter');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modal-body');
const modalClose = document.querySelector('.modal-close');
const countDisplay = document.getElementById('pokemon-count');
const navBtns = document.querySelectorAll('.nav-btn');
const themeToggle = document.getElementById('theme-toggle');
const scrollSentinel = document.getElementById('scroll-sentinel');

// ===== INIT =====
async function init() {
    initTheme();
    populateTypeFilter();
    setupEventListeners();
    setupInfiniteScroll();
    await loadPokemonBatch();
}

function populateTypeFilter() {
    Object.entries(typeTranslations).forEach(([key, value]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = value;
        typeFilter.appendChild(option);
    });
}

function setupEventListeners() {
    searchInput.addEventListener('input', debounce(applyFilters, 300));
    typeFilter.addEventListener('change', applyFilters);
    genFilter.addEventListener('change', applyFilters);
    sortFilter.addEventListener('change', applyFilters);
    modalClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });
    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            navBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            switchView(btn.dataset.view);
        });
    });
    themeToggle.addEventListener('click', toggleTheme);

    // Team search
    const teamSearchInput = document.getElementById('team-search-input');
    if (teamSearchInput) {
        teamSearchInput.addEventListener('input', debounce(searchTeamPokemon, 300));
    }

    // Close dropdowns when clicking outside
    document.addEventListener('click', (e) => {
        // Team search
        const teamResults = document.getElementById('team-search-results');
        const teamInput = document.getElementById('team-search-input');
        if (teamResults && teamInput && !teamResults.contains(e.target) && e.target !== teamInput) {
            teamResults.style.display = 'none';
        }
        // Compare searches
        [1, 2].forEach(slot => {
            const r = document.getElementById(`compare-results-${slot}`);
            const inp = document.getElementById(`compare-search-${slot}`);
            if (r && inp && !r.contains(e.target) && e.target !== inp) {
                r.style.display = 'none';
            }
        });
    });
}

// ===== VIEW SWITCHING =====
function switchView(view) {
    // Hide all views
    document.getElementById('pokedex-view').style.display = 'none';
    document.getElementById('type-chart-view').style.display = 'none';
    document.getElementById('team-view').style.display = 'none';
    document.getElementById('quiz-view').style.display = 'none';
    document.getElementById('compare-view').style.display = 'none';

    currentView = view;

    switch (view) {
        case 'all':
        case 'favorites':
            document.getElementById('pokedex-view').style.display = '';
            applyFilters();
            break;
        case 'types':
            document.getElementById('type-chart-view').style.display = '';
            renderTypeChart();
            break;
        case 'team':
            document.getElementById('team-view').style.display = '';
            renderTeamBuilder();
            break;
        case 'quiz':
            document.getElementById('quiz-view').style.display = '';
            break;
        case 'compare':
            document.getElementById('compare-view').style.display = '';
            initCompare();
            break;
    }
}

// ===== RANDOM POKEMON =====
function openRandomPokemon() {
    const randomId = Math.floor(Math.random() * MAX_POKEMON) + 1;
    openDetail(randomId);
}

// ===== THEME =====
function initTheme() {
    const saved = localStorage.getItem('pokedex-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    themeToggle.textContent = saved === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('pokedex-theme', next);
    themeToggle.textContent = next === 'dark' ? '☀️' : '🌙';
}

// ===== INFINITE SCROLL =====
function setupInfiniteScroll() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting && !isLoading && currentOffset < MAX_POKEMON
                && (currentView === 'all' || currentView === 'favorites')) {
                loadPokemonBatch();
            }
        });
    }, {
        rootMargin: '400px'
    });

    observer.observe(scrollSentinel);
}

// ===== DATA LOADING =====
async function loadPokemonBatch() {
    if (isLoading || currentOffset >= MAX_POKEMON) return;
    isLoading = true;

    scrollSentinel.innerHTML = '<div class="loading"><div class="pokeball-spinner"></div><p>Chargement...</p></div>';

    try {
        const res = await fetch(`${API_BASE}/pokemon?offset=${currentOffset}&limit=${POKEMON_PER_PAGE}`);
        if (!res.ok) throw new Error('API error');

        const newPokemon = await res.json();
        allPokemon.push(...newPokemon);
        currentOffset += POKEMON_PER_PAGE;
    } catch (err) {
        console.error('Erreur chargement:', err);
        if (allPokemon.length === 0) {
            grid.innerHTML = `
                <div class="no-results">
                    <div class="emoji">⚠️</div>
                    <p>Erreur de chargement. Vérifie que le serveur Spring Boot tourne.</p>
                </div>
            `;
        }
    }

    isLoading = false;
    scrollSentinel.innerHTML = currentOffset >= MAX_POKEMON ? '' : '';
    applyFilters();
}

// ===== FILTERING & SORTING =====
function applyFilters() {
    const search = searchInput.value.toLowerCase().trim();
    const type = typeFilter.value;
    const gen = genFilter.value;
    const sort = sortFilter.value;

    let list = currentView === 'favorites'
        ? allPokemon.filter(p => favorites.includes(p.id))
        : [...allPokemon];

    if (search) {
        list = list.filter(p =>
            p.name.includes(search) ||
            String(p.id).includes(search)
        );
    }

    if (type) {
        list = list.filter(p => p.types.includes(type));
    }

    if (gen) {
        const [min, max] = genRanges[gen];
        list = list.filter(p => p.id >= min && p.id <= max);
    }

    switch (sort) {
        case 'id-desc':
            list.sort((a, b) => b.id - a.id);
            break;
        case 'name-asc':
            list.sort((a, b) => a.name.localeCompare(b.name));
            break;
        case 'name-desc':
            list.sort((a, b) => b.name.localeCompare(a.name));
            break;
        default:
            list.sort((a, b) => a.id - b.id);
    }

    displayedPokemon = list;
    renderGrid();
}

// ===== RENDERING =====
function renderGrid() {
    if (displayedPokemon.length === 0) {
        grid.innerHTML = `
            <div class="no-results">
                <div class="emoji">😢</div>
                <p>${currentView === 'favorites'
                    ? 'Aucun favori pour le moment !'
                    : 'Aucun Pokémon trouvé...'}</p>
            </div>
        `;
        countDisplay.textContent = '';
        return;
    }

    countDisplay.textContent = `${displayedPokemon.length} Pokémon`;

    grid.innerHTML = displayedPokemon.map((p, index) => `
        <div class="pokemon-card card-animate" onclick="openDetail(${p.id})" data-id="${p.id}"
             style="box-shadow: 0 2px 12px ${getTypeColor(p.types[0])}25; animation-delay: ${Math.min(index * 30, 600)}ms">
            <div class="card-bg" style="background: ${getTypeGradient(p.types)}"></div>
            <span class="pokemon-number">#${String(p.id).padStart(4, '0')}</span>
            <button class="fav-btn ${favorites.includes(p.id) ? 'active' : ''}"
                    onclick="event.stopPropagation(); toggleFavorite(${p.id})">
                ★
            </button>
            <img src="${p.sprite}" alt="${p.name}" loading="lazy"
                 onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 96 96%22><text y=%2250%%22 x=%2250%%22 text-anchor=%22middle%22 font-size=%2248%22>?</text></svg>'">
            <div class="pokemon-name">${p.name}</div>
            <div class="types">
                ${p.types.map(t => `<span class="type-badge type-${t}">${typeTranslations[t] || t}</span>`).join('')}
            </div>
        </div>
    `).join('');
}

// ===== FAVORITES =====
function toggleFavorite(id) {
    const index = favorites.indexOf(id);
    if (index === -1) {
        favorites.push(id);
    } else {
        favorites.splice(index, 1);
    }
    localStorage.setItem('pokedex-favorites', JSON.stringify(favorites));

    const card = document.querySelector(`.pokemon-card[data-id="${id}"] .fav-btn`);
    if (card) card.classList.toggle('active');

    if (currentView === 'favorites') {
        applyFilters();
    }
}

// ===== CRY SOUND =====
function playCry(id) {
    if (currentCryAudio) {
        currentCryAudio.pause();
        currentCryAudio = null;
    }

    const btn = document.getElementById('cry-btn');
    if (btn) btn.classList.add('playing');

    currentCryAudio = new Audio(`${CRY_BASE}/${id}.ogg`);
    currentCryAudio.volume = 0.3;
    currentCryAudio.play().catch(() => {
        if (btn) btn.classList.remove('playing');
    });
    currentCryAudio.addEventListener('ended', () => {
        if (btn) btn.classList.remove('playing');
        currentCryAudio = null;
    });
}

// ===== SHINY TOGGLE =====
function toggleShiny(spriteNormal, spriteShiny) {
    const img = document.getElementById('modal-pokemon-img');
    const btn = document.getElementById('shiny-toggle');
    if (!img || !btn) return;

    const isShiny = img.dataset.shiny === 'true';
    if (isShiny) {
        img.src = spriteNormal;
        img.dataset.shiny = 'false';
        btn.classList.remove('active');
        btn.innerHTML = '✨ Shiny';
    } else {
        img.src = spriteShiny;
        img.dataset.shiny = 'true';
        btn.classList.add('active');
        btn.innerHTML = '✨ Normal';
    }
}

// ===== MODAL / DETAIL =====
async function openDetail(id) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';

    modalBody.innerHTML = `
        <div style="padding: 3rem; text-align: center;">
            <div class="pokeball-spinner"></div>
            <p>Chargement...</p>
        </div>
    `;

    try {
        const res = await fetch(`${API_BASE}/pokemon/${id}`);
        if (!res.ok) throw new Error('Not found');

        const pokemon = await res.json();
        const typeGradient = getTypeGradient(pokemon.types);
        const hasShiny = pokemon.spriteShiny && pokemon.spriteShiny !== 'null';

        // Calculate defensive matchups
        const defMatchups = getDefensiveMatchups(pokemon.types);

        modalBody.innerHTML = `
            <div class="modal-header" style="background: ${typeGradient}">
                <span class="pokemon-id">#${String(pokemon.id).padStart(4, '0')}</span>
                <h2>${pokemon.name}</h2>
                <img id="modal-pokemon-img" src="${pokemon.sprite}" alt="${pokemon.name}" data-shiny="false">
                <div class="modal-actions">
                    <button id="cry-btn" class="cry-btn" onclick="playCry(${pokemon.id})" title="Écouter le cri">
                        🔊 Cri
                    </button>
                    ${hasShiny ? `
                        <button id="shiny-toggle" class="shiny-btn"
                                onclick="toggleShiny('${pokemon.sprite}', '${pokemon.spriteShiny}')">
                            ✨ Shiny
                        </button>
                    ` : ''}
                    <button class="modal-fav-btn" onclick="toggleFavorite(${pokemon.id}); updateModalFav(${pokemon.id})">
                        ${favorites.includes(pokemon.id) ? '★ Favori' : '☆ Ajouter aux favoris'}
                    </button>
                    <button class="team-add-btn" onclick="addToTeamFromModal(${pokemon.id})">
                        ➕ Équipe
                    </button>
                </div>
            </div>
            <div class="modal-info">
                <div class="modal-types">
                    ${pokemon.types.map(t => `<span class="type-badge type-${t}">${typeTranslations[t] || t}</span>`).join('')}
                </div>
                <div class="info-row">
                    <div class="info-item">
                        <div class="label">Taille</div>
                        <div class="value">${(pokemon.height / 10).toFixed(1)} m</div>
                    </div>
                    <div class="info-item">
                        <div class="label">Poids</div>
                        <div class="value">${(pokemon.weight / 10).toFixed(1)} kg</div>
                    </div>
                    <div class="info-item">
                        <div class="label">Total</div>
                        <div class="value">${pokemon.stats.reduce((a, s) => a + s.value, 0)}</div>
                    </div>
                </div>
                <div class="description">${pokemon.description || 'Aucune description disponible.'}</div>

                ${renderDefensiveMatchups(defMatchups)}

                <div class="stats">
                    <h3>Statistiques</h3>
                    ${renderRadarChart(pokemon.stats)}
                    ${pokemon.stats.map(s => `
                        <div class="stat-row">
                            <span class="stat-name">${statNames[s.name] || s.name}</span>
                            <div class="stat-bar-bg">
                                <div class="stat-bar" style="width: ${Math.min(s.value / 255 * 100, 100)}%; background: ${getStatColor(s.value)}"></div>
                            </div>
                            <span class="stat-value">${s.value}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="abilities">
                    <h3>Talents</h3>
                    <div class="ability-list">
                        ${pokemon.abilities.map(a => `<span class="ability-tag">${a.replace(/-/g, ' ')}</span>`).join('')}
                    </div>
                </div>
                ${renderEvolutions(pokemon.evolutions)}
                ${renderMoves(pokemon.moves)}
                <div id="encounters-section" class="encounters-section">
                    <h3>Localisations</h3>
                    <div id="encounters-content" class="encounters-loading">
                        <div class="pokeball-spinner" style="width:30px;height:30px;border-width:3px"></div>
                        <span>Chargement...</span>
                    </div>
                </div>
            </div>
        `;

        // Auto-play cry on open
        playCry(pokemon.id);

        // Load encounters async
        loadEncounters(pokemon.id);

    } catch (err) {
        modalBody.innerHTML = `
            <div style="padding: 3rem; text-align: center; color: #888;">
                <p>Impossible de charger les détails.</p>
            </div>
        `;
    }
}

// ===== DEFENSIVE MATCHUPS =====
function getEffectiveness(attackType, defenseType) {
    if (TYPE_CHART[attackType] && TYPE_CHART[attackType][defenseType] !== undefined) {
        return TYPE_CHART[attackType][defenseType];
    }
    return 1;
}

function getDefensiveMatchups(types) {
    const matchups = {};
    typeList.forEach(attackType => {
        let multiplier = 1;
        types.forEach(defType => {
            multiplier *= getEffectiveness(attackType, defType);
        });
        matchups[attackType] = multiplier;
    });
    return matchups;
}

function renderDefensiveMatchups(matchups) {
    const weaknesses = [];
    const resistances = [];
    const immunities = [];

    Object.entries(matchups).forEach(([type, mult]) => {
        if (mult === 0) immunities.push({ type, mult });
        else if (mult > 1) weaknesses.push({ type, mult });
        else if (mult < 1) resistances.push({ type, mult });
    });

    if (weaknesses.length === 0 && resistances.length === 0 && immunities.length === 0) return '';

    let html = '<div class="matchups-section"><h3>Forces / Faiblesses</h3>';

    if (weaknesses.length > 0) {
        html += '<div class="matchup-group"><div class="matchup-label">Faiblesses</div><div class="matchup-badges">';
        weaknesses.sort((a, b) => b.mult - a.mult).forEach(w => {
            html += `<span class="type-badge type-${w.type} matchup-badge">${typeTranslations[w.type]} <small>×${w.mult}</small></span>`;
        });
        html += '</div></div>';
    }

    if (resistances.length > 0) {
        html += '<div class="matchup-group"><div class="matchup-label">Résistances</div><div class="matchup-badges">';
        resistances.sort((a, b) => a.mult - b.mult).forEach(r => {
            html += `<span class="type-badge type-${r.type} matchup-badge resist">${typeTranslations[r.type]} <small>×${r.mult}</small></span>`;
        });
        html += '</div></div>';
    }

    if (immunities.length > 0) {
        html += '<div class="matchup-group"><div class="matchup-label">Immunités</div><div class="matchup-badges">';
        immunities.forEach(i => {
            html += `<span class="type-badge type-${i.type} matchup-badge immune-badge">${typeTranslations[i.type]} <small>×0</small></span>`;
        });
        html += '</div></div>';
    }

    html += '</div>';
    return html;
}

// ===== ENCOUNTERS / LOCATIONS =====
async function loadEncounters(id) {
    try {
        const res = await fetch(`${API_BASE}/pokemon/${id}/encounters`);
        const encounters = await res.json();
        const container = document.getElementById('encounters-content');
        if (!container) return;

        if (encounters.length === 0) {
            container.innerHTML = '<p class="no-encounters">Aucune localisation connue (légendaire, starter, fossile...)</p>';
            return;
        }

        container.innerHTML = encounters.map(enc => {
            const versions = enc.versions.map(v =>
                `<span class="encounter-version">${v.version} (${v.maxChance}%)</span>`
            ).join('');
            return `
                <div class="encounter-item">
                    <div class="encounter-location">📍 ${enc.location}</div>
                    <div class="encounter-versions">${versions}</div>
                </div>
            `;
        }).join('');

    } catch (err) {
        const container = document.getElementById('encounters-content');
        if (container) container.innerHTML = '<p class="no-encounters">Impossible de charger les localisations.</p>';
    }
}

// ===== RENDER EVOLUTIONS =====
function renderEvolutions(evolutions) {
    if (!evolutions || evolutions.length <= 1) return '';

    const evoHTML = evolutions.map((evo, i) => {
        let html = `
            <div class="evo-pokemon" onclick="openDetail(${evo.id})">
                <img src="${evo.sprite}" alt="${evo.name}" loading="lazy">
                <div class="evo-name">${evo.name}</div>
                ${evo.condition ? `<div class="evo-condition">${evo.condition}</div>` : ''}
            </div>
        `;
        if (i < evolutions.length - 1) {
            const nextCondition = evolutions[i + 1].condition;
            html += `
                <div class="evo-arrow-block">
                    <span class="evo-arrow">→</span>
                    ${nextCondition ? `<span class="evo-arrow-label">${nextCondition}</span>` : ''}
                </div>
            `;
        }
        return html;
    }).join('');

    return `
        <div class="evolutions">
            <h3>Évolutions</h3>
            <div class="evo-chain">${evoHTML}</div>
        </div>
    `;
}

// ===== RENDER MOVES =====
function renderMoves(moves) {
    if (!moves || moves.length === 0) return '';

    const groups = {};
    moves.forEach(m => {
        const method = m.learnMethod;
        if (!groups[method]) groups[method] = [];
        groups[method].push(m);
    });

    const methods = Object.keys(groups);
    const tabBtns = methods.map((method, i) => `
        <button class="move-tab ${i === 0 ? 'active' : ''}"
                onclick="switchMoveTab('${method}')">
            ${learnMethodLabels[method] || method}
            <span class="move-count">${groups[method].length}</span>
        </button>
    `).join('');

    const tabContents = methods.map((method, i) => {
        const methodMoves = groups[method];
        const rows = methodMoves.map(m => `
            <tr>
                <td class="move-name">${m.name.replace(/-/g, ' ')}</td>
                <td class="move-level">${m.learnMethod === 'level-up' && m.level > 0 ? 'Niv. ' + m.level : '-'}</td>
            </tr>
        `).join('');

        return `
            <div class="move-tab-content ${i === 0 ? 'active' : ''}" data-method="${method}">
                <table class="moves-table">
                    <thead>
                        <tr>
                            <th>Attaque</th>
                            <th>${method === 'level-up' ? 'Niveau' : ''}</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }).join('');

    return `
        <div class="moves-section">
            <h3>Attaques</h3>
            <div class="move-tabs">${tabBtns}</div>
            ${tabContents}
        </div>
    `;
}

function switchMoveTab(method) {
    document.querySelectorAll('.move-tab').forEach(btn => btn.classList.remove('active'));
    event.currentTarget.classList.add('active');
    document.querySelectorAll('.move-tab-content').forEach(el => el.classList.remove('active'));
    document.querySelector(`.move-tab-content[data-method="${method}"]`).classList.add('active');
}

function updateModalFav(id) {
    const btn = document.querySelector('.modal-fav-btn');
    if (btn) {
        btn.innerHTML = favorites.includes(id) ? '★ Favori' : '☆ Ajouter aux favoris';
    }
}

function closeModal() {
    modal.classList.remove('active');
    document.body.style.overflow = '';
    if (currentCryAudio) {
        currentCryAudio.pause();
        currentCryAudio = null;
    }
}

// ================================================================
//                      TYPE CHART VIEW
// ================================================================
function renderTypeChart() {
    const container = document.getElementById('type-chart-container');
    if (!container) return;

    let html = '<table class="type-chart-table"><thead><tr><th class="corner-cell">ATK ↓ / DEF →</th>';

    // Column headers (defending types)
    typeList.forEach(t => {
        html += `<th><span class="type-badge type-${t} tc-badge">${typeTranslations[t]}</span></th>`;
    });
    html += '</tr></thead><tbody>';

    // Rows (attacking types)
    typeList.forEach(atkType => {
        html += `<tr><td><span class="type-badge type-${atkType} tc-badge">${typeTranslations[atkType]}</span></td>`;
        typeList.forEach(defType => {
            const eff = getEffectiveness(atkType, defType);
            let cellClass = 'tc-neutral';
            let label = '';
            if (eff === 2) { cellClass = 'tc-super'; label = '2'; }
            else if (eff === 0.5) { cellClass = 'tc-not'; label = '½'; }
            else if (eff === 0) { cellClass = 'tc-immune'; label = '0'; }
            html += `<td class="tc-cell ${cellClass}">${label}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody></table>';
    container.innerHTML = html;
}

// ================================================================
//                      TEAM BUILDER
// ================================================================
function renderTeamBuilder() {
    renderTeamSlots();
    renderTeamAnalysis();
}

function renderTeamSlots() {
    const container = document.getElementById('team-slots');
    if (!container) return;

    let html = '';
    for (let i = 0; i < 6; i++) {
        const member = team[i];
        if (member) {
            html += `
                <div class="team-slot filled" onclick="openDetail(${member.id})">
                    <button class="team-remove" onclick="event.stopPropagation(); removeFromTeam(${i})" title="Retirer">×</button>
                    <div class="slot-bg" style="background: ${getTypeGradient(member.types)}"></div>
                    <img src="${member.sprite}" alt="${member.name}">
                    <div class="slot-name">${member.name}</div>
                    <div class="slot-types">
                        ${member.types.map(t => `<span class="type-badge type-${t} small-badge">${typeTranslations[t]}</span>`).join('')}
                    </div>
                </div>
            `;
        } else {
            html += `
                <div class="team-slot empty">
                    <div class="slot-placeholder">+</div>
                    <div class="slot-label">Vide</div>
                </div>
            `;
        }
    }
    container.innerHTML = html;
}

function renderTeamAnalysis() {
    const container = document.getElementById('team-analysis');
    if (!container || team.length === 0) {
        if (container) container.innerHTML = '<p class="team-empty-msg">Ajoute des Pokémon à ton équipe pour voir l\'analyse de couverture !</p>';
        return;
    }

    // Calculate team defensive matchups
    const teamWeaknesses = {};
    const teamResistances = {};
    const teamImmunities = {};

    typeList.forEach(atkType => {
        let weakCount = 0;
        let resistCount = 0;
        let immuneCount = 0;

        team.forEach(member => {
            const matchup = getDefensiveMatchups(member.types);
            if (matchup[atkType] === 0) immuneCount++;
            else if (matchup[atkType] > 1) weakCount++;
            else if (matchup[atkType] < 1) resistCount++;
        });

        teamWeaknesses[atkType] = weakCount;
        teamResistances[atkType] = resistCount;
        teamImmunities[atkType] = immuneCount;
    });

    // Offensive coverage: which types can we hit super-effectively?
    const offensiveCoverage = {};
    typeList.forEach(defType => {
        let covered = false;
        team.forEach(member => {
            member.types.forEach(atkType => {
                if (getEffectiveness(atkType, defType) > 1) covered = true;
            });
        });
        offensiveCoverage[defType] = covered;
    });

    const uncoveredTypes = typeList.filter(t => !offensiveCoverage[t]);
    const dangerTypes = typeList.filter(t => teamWeaknesses[t] >= 3);

    let html = '<div class="analysis-grid">';

    // Offensive coverage
    html += '<div class="analysis-card"><h4>⚔️ Couverture offensive</h4><p class="analysis-desc">Types touchés en super efficace par les types de ton équipe</p><div class="coverage-badges">';
    typeList.forEach(t => {
        const covered = offensiveCoverage[t];
        html += `<span class="type-badge type-${t} coverage-badge ${covered ? 'covered' : 'not-covered'}">${typeTranslations[t]}</span>`;
    });
    html += '</div>';
    if (uncoveredTypes.length > 0) {
        html += `<p class="analysis-warn">⚠️ Non couvert : ${uncoveredTypes.map(t => typeTranslations[t]).join(', ')}</p>`;
    } else {
        html += '<p class="analysis-ok">✅ Tous les types sont couverts !</p>';
    }
    html += '</div>';

    // Defensive analysis
    html += '<div class="analysis-card"><h4>🛡️ Analyse défensive</h4><p class="analysis-desc">Nombre de membres de l\'équipe faibles à chaque type</p><div class="defense-bars">';
    typeList.forEach(t => {
        const weak = teamWeaknesses[t];
        const resist = teamResistances[t];
        const immune = teamImmunities[t];
        const barWidth = (weak / team.length) * 100;
        const danger = weak >= 3 ? 'danger' : weak >= 2 ? 'warning' : '';
        html += `
            <div class="defense-row">
                <span class="type-badge type-${t} small-badge">${typeTranslations[t]}</span>
                <div class="defense-bar-bg">
                    <div class="defense-bar ${danger}" style="width: ${barWidth}%"></div>
                </div>
                <span class="defense-count ${danger}">${weak}/${team.length}</span>
            </div>
        `;
    });
    html += '</div>';
    if (dangerTypes.length > 0) {
        html += `<p class="analysis-warn">🚨 Attention : ${dangerTypes.map(t => typeTranslations[t]).join(', ')} (3+ membres faibles)</p>`;
    }
    html += '</div>';

    html += '</div>';
    container.innerHTML = html;
}

function addToTeamById(id) {
    const pokemon = allPokemon.find(p => p.id === id);
    if (!pokemon) return;

    if (team.length >= 6) {
        alert('Ton équipe est déjà complète (6 Pokémon max) !');
        return;
    }
    if (team.some(m => m.id === pokemon.id)) {
        alert(pokemon.name + ' est déjà dans ton équipe !');
        return;
    }
    team.push({
        id: pokemon.id,
        name: pokemon.name,
        types: pokemon.types,
        sprite: pokemon.sprite
    });
    localStorage.setItem('pokedex-team', JSON.stringify(team));

    // Clear search
    const input = document.getElementById('team-search-input');
    const results = document.getElementById('team-search-results');
    if (input) input.value = '';
    if (results) { results.innerHTML = ''; results.style.display = 'none'; }

    renderTeamBuilder();
}

function addToTeamFromModal(id) {
    const pokemon = allPokemon.find(p => p.id === id);
    if (!pokemon) return;

    if (team.length >= 6) {
        alert('Ton équipe est déjà complète (6 Pokémon max) !');
        return;
    }
    if (team.some(m => m.id === pokemon.id)) {
        alert(pokemon.name + ' est déjà dans ton équipe !');
        return;
    }
    team.push({
        id: pokemon.id,
        name: pokemon.name,
        types: pokemon.types,
        sprite: pokemon.sprite
    });
    localStorage.setItem('pokedex-team', JSON.stringify(team));
    alert(pokemon.name + ' ajouté à ton équipe !');
}

function removeFromTeam(index) {
    team.splice(index, 1);
    localStorage.setItem('pokedex-team', JSON.stringify(team));
    renderTeamBuilder();
}

function searchTeamPokemon() {
    const input = document.getElementById('team-search-input');
    const results = document.getElementById('team-search-results');
    if (!input || !results) return;

    const query = input.value.toLowerCase().trim();
    if (query.length < 2) {
        results.innerHTML = '';
        results.style.display = 'none';
        return;
    }

    const matches = allPokemon
        .filter(p => p.name.includes(query) || String(p.id).includes(query))
        .slice(0, 10);

    if (matches.length === 0) {
        results.innerHTML = '<div class="team-result-item no-click">Aucun résultat</div>';
    } else {
        results.innerHTML = matches.map(p => `
            <div class="team-result-item" onclick="addToTeamById(${p.id})">
                <img src="${p.sprite}" alt="${p.name}" class="team-result-img">
                <span class="team-result-name">${p.name}</span>
                <span class="team-result-types">${p.types.map(t => typeTranslations[t]).join(' / ')}</span>
            </div>
        `).join('');
    }
    results.style.display = 'block';
}

// ================================================================
//                          QUIZ
// ================================================================
function startQuiz() {
    if (allPokemon.length < 10) {
        document.getElementById('quiz-container').innerHTML = `
            <div class="quiz-start-msg">
                <div class="emoji">⏳</div>
                <p>Attends que les Pokémon soient chargés...</p>
            </div>
        `;
        return;
    }

    quizRevealed = false;
    // Pick a random Pokemon
    currentQuizPokemon = allPokemon[Math.floor(Math.random() * allPokemon.length)];

    // Generate 4 choices: 1 correct + 3 wrong
    const wrongChoices = [];
    while (wrongChoices.length < 3) {
        const random = allPokemon[Math.floor(Math.random() * allPokemon.length)];
        if (random.id !== currentQuizPokemon.id && !wrongChoices.some(w => w.id === random.id)) {
            wrongChoices.push(random);
        }
    }

    const allChoices = [currentQuizPokemon, ...wrongChoices];
    // Shuffle
    for (let i = allChoices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allChoices[i], allChoices[j]] = [allChoices[j], allChoices[i]];
    }

    const container = document.getElementById('quiz-container');
    container.innerHTML = `
        <div class="quiz-pokemon">
            <img id="quiz-img" src="${currentQuizPokemon.sprite}" alt="?" class="quiz-silhouette">
        </div>
        <div class="quiz-choices">
            ${allChoices.map(c => `
                <button class="quiz-choice" onclick="checkQuizAnswer('${c.name}', this)" data-name="${c.name}">
                    ${c.name}
                </button>
            `).join('')}
        </div>
    `;
}

function checkQuizAnswer(name, btn) {
    if (quizRevealed) return;
    quizRevealed = true;
    quizScore.total++;

    const correct = name === currentQuizPokemon.name;
    if (correct) quizScore.correct++;

    // Reveal the image
    const img = document.getElementById('quiz-img');
    if (img) img.classList.remove('quiz-silhouette');

    // Mark buttons
    document.querySelectorAll('.quiz-choice').forEach(b => {
        if (b.dataset.name === currentQuizPokemon.name) {
            b.classList.add('correct');
        } else if (b === btn && !correct) {
            b.classList.add('wrong');
        }
        b.disabled = true;
    });

    // Update score
    document.getElementById('quiz-score').textContent = `Score : ${quizScore.correct} / ${quizScore.total}`;

    // Next button
    const container = document.getElementById('quiz-container');
    const nextDiv = document.createElement('div');
    nextDiv.className = 'quiz-next';
    nextDiv.innerHTML = `
        <p class="quiz-result ${correct ? 'correct' : 'wrong'}">
            ${correct ? '✅ Bravo !' : `❌ C'était ${currentQuizPokemon.name} !`}
        </p>
        <button class="quiz-next-btn" onclick="startQuiz()">Suivant →</button>
    `;
    container.appendChild(nextDiv);
}

// ================================================================
//                      RADAR CHART (SVG)
// ================================================================
function renderRadarChart(stats) {
    const cx = 120, cy = 120, r = 85;
    const statOrder = ['hp', 'attack', 'defense', 'speed', 'special-defense', 'special-attack'];
    const labels = ['PV', 'ATK', 'DEF', 'VIT', 'ASD', 'ATS'];
    const maxStat = 255;

    const values = statOrder.map(name => {
        const stat = stats.find(s => s.name === name);
        return stat ? stat.value : 0;
    });

    function polarToXY(angle, distance) {
        return {
            x: cx + distance * Math.cos(angle - Math.PI / 2),
            y: cy + distance * Math.sin(angle - Math.PI / 2)
        };
    }

    // Grid hexagons
    let gridHtml = '';
    [0.25, 0.5, 0.75, 1].forEach(level => {
        const pts = Array.from({length: 6}, (_, i) => {
            const p = polarToXY((Math.PI * 2 * i) / 6, r * level);
            return `${p.x},${p.y}`;
        });
        gridHtml += `<polygon points="${pts.join(' ')}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`;
    });

    // Axis lines
    let axesHtml = '';
    for (let i = 0; i < 6; i++) {
        const p = polarToXY((Math.PI * 2 * i) / 6, r);
        axesHtml += `<line x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
    }

    // Stat polygon
    const statPts = values.map((val, i) => {
        const p = polarToXY((Math.PI * 2 * i) / 6, r * (val / maxStat));
        return `${p.x},${p.y}`;
    });

    // Dots
    let dotsHtml = '';
    values.forEach((val, i) => {
        const p = polarToXY((Math.PI * 2 * i) / 6, r * (val / maxStat));
        dotsHtml += `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="#dc0a2d" stroke="white" stroke-width="1"/>`;
    });

    // Labels
    let labelsHtml = '';
    values.forEach((val, i) => {
        const p = polarToXY((Math.PI * 2 * i) / 6, r + 28);
        labelsHtml += `<text x="${p.x}" y="${p.y - 6}" text-anchor="middle" dominant-baseline="central" class="radar-label">${labels[i]}</text>`;
        labelsHtml += `<text x="${p.x}" y="${p.y + 8}" text-anchor="middle" dominant-baseline="central" class="radar-value">${val}</text>`;
    });

    return `
        <div class="radar-chart-container">
            <svg viewBox="0 0 240 240" class="radar-chart">
                ${gridHtml}
                ${axesHtml}
                <polygon points="${statPts.join(' ')}" fill="rgba(220, 10, 45, 0.2)" stroke="#dc0a2d" stroke-width="2.5"/>
                ${dotsHtml}
                ${labelsHtml}
            </svg>
        </div>
    `;
}

// ================================================================
//                      COMPARATOR
// ================================================================
let compareSlots = [null, null];
let compareDetails = [null, null];

function initCompare() {
    const input1 = document.getElementById('compare-search-1');
    const input2 = document.getElementById('compare-search-2');

    // Remove old listeners by cloning
    ['compare-search-1', 'compare-search-2'].forEach((id, idx) => {
        const el = document.getElementById(id);
        const clone = el.cloneNode(true);
        el.parentNode.replaceChild(clone, el);
        clone.addEventListener('input', debounce(() => searchCompare(idx + 1), 300));
    });
}

function searchCompare(slot) {
    const input = document.getElementById(`compare-search-${slot}`);
    const results = document.getElementById(`compare-results-${slot}`);
    if (!input || !results) return;

    const query = input.value.toLowerCase().trim();
    if (query.length < 2) {
        results.innerHTML = '';
        results.style.display = 'none';
        return;
    }

    const matches = allPokemon
        .filter(p => p.name.includes(query) || String(p.id).includes(query))
        .slice(0, 8);

    if (matches.length === 0) {
        results.innerHTML = '<div class="compare-result-item">Aucun résultat</div>';
    } else {
        results.innerHTML = matches.map(p => `
            <div class="compare-result-item" onclick="selectCompare(${slot}, ${p.id})">
                <img src="${p.sprite}" alt="${p.name}">
                <span>${p.name}</span>
            </div>
        `).join('');
    }
    results.style.display = 'block';
}

async function selectCompare(slot, id) {
    const input = document.getElementById(`compare-search-${slot}`);
    const results = document.getElementById(`compare-results-${slot}`);
    const pokemon = allPokemon.find(p => p.id === id);

    if (input && pokemon) input.value = pokemon.name;
    if (results) results.style.display = 'none';

    compareSlots[slot - 1] = pokemon;

    // Fetch full detail
    try {
        const res = await fetch(`${API_BASE}/pokemon/${id}`);
        if (res.ok) {
            compareDetails[slot - 1] = await res.json();
        }
    } catch (e) {}

    if (compareSlots[0] && compareSlots[1] && compareDetails[0] && compareDetails[1]) {
        renderComparison();
    }
}

function renderComparison() {
    const p1 = compareDetails[0];
    const p2 = compareDetails[1];
    const container = document.getElementById('compare-content');
    if (!container) return;

    const total1 = p1.stats.reduce((a, s) => a + s.value, 0);
    const total2 = p2.stats.reduce((a, s) => a + s.value, 0);

    let statsHtml = '';
    const statOrder = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
    statOrder.forEach(name => {
        const s1 = p1.stats.find(s => s.name === name);
        const s2 = p2.stats.find(s => s.name === name);
        const v1 = s1 ? s1.value : 0;
        const v2 = s2 ? s2.value : 0;
        const max = 255;
        const winner = v1 > v2 ? 'left' : v2 > v1 ? 'right' : '';

        statsHtml += `
            <div class="cmp-stat-row">
                <span class="cmp-val ${winner === 'left' ? 'winner' : ''}">${v1}</span>
                <div class="cmp-bars">
                    <div class="cmp-bar-left">
                        <div class="cmp-bar-fill ${winner === 'left' ? 'winner' : ''}" style="width: ${(v1 / max) * 100}%"></div>
                    </div>
                    <span class="cmp-stat-name">${statNames[name] || name}</span>
                    <div class="cmp-bar-right">
                        <div class="cmp-bar-fill ${winner === 'right' ? 'winner' : ''}" style="width: ${(v2 / max) * 100}%"></div>
                    </div>
                </div>
                <span class="cmp-val ${winner === 'right' ? 'winner' : ''}">${v2}</span>
            </div>
        `;
    });

    container.innerHTML = `
        <div class="compare-cards">
            <div class="cmp-card" onclick="openDetail(${p1.id})">
                <div class="cmp-card-header" style="background: ${getTypeGradient(p1.types)}">
                    <img src="${p1.sprite}" alt="${p1.name}">
                </div>
                <div class="cmp-card-info">
                    <h3>${p1.name}</h3>
                    <div class="cmp-types">${p1.types.map(t => `<span class="type-badge type-${t} small-badge">${typeTranslations[t]}</span>`).join('')}</div>
                    <div class="cmp-meta">${(p1.height / 10).toFixed(1)}m · ${(p1.weight / 10).toFixed(1)}kg</div>
                </div>
            </div>
            <div class="cmp-vs-big">⚔️</div>
            <div class="cmp-card" onclick="openDetail(${p2.id})">
                <div class="cmp-card-header" style="background: ${getTypeGradient(p2.types)}">
                    <img src="${p2.sprite}" alt="${p2.name}">
                </div>
                <div class="cmp-card-info">
                    <h3>${p2.name}</h3>
                    <div class="cmp-types">${p2.types.map(t => `<span class="type-badge type-${t} small-badge">${typeTranslations[t]}</span>`).join('')}</div>
                    <div class="cmp-meta">${(p2.height / 10).toFixed(1)}m · ${(p2.weight / 10).toFixed(1)}kg</div>
                </div>
            </div>
        </div>
        <div class="cmp-stats-section">
            <h3>📊 Comparaison des stats</h3>
            ${statsHtml}
            <div class="cmp-stat-row cmp-total">
                <span class="cmp-val ${total1 > total2 ? 'winner' : ''}">${total1}</span>
                <div class="cmp-bars">
                    <div class="cmp-bar-left"><div class="cmp-bar-fill total ${total1 >= total2 ? 'winner' : ''}" style="width: ${(total1 / 800) * 100}%"></div></div>
                    <span class="cmp-stat-name">TOTAL</span>
                    <div class="cmp-bar-right"><div class="cmp-bar-fill total ${total2 >= total1 ? 'winner' : ''}" style="width: ${(total2 / 800) * 100}%"></div></div>
                </div>
                <span class="cmp-val ${total2 > total1 ? 'winner' : ''}">${total2}</span>
            </div>
        </div>
    `;
}

// ===== HELPERS =====
function getTypeColor(type) {
    const colors = {
        normal: '#9099a1', fire: '#ff9c54', water: '#4d90d5', electric: '#f4d23b',
        grass: '#63bb5b', ice: '#74cec0', fighting: '#ce4069', poison: '#ab6ac8',
        ground: '#d97746', flying: '#8fa8dd', psychic: '#f97176', bug: '#90c12c',
        rock: '#c7b78b', ghost: '#5269ac', dragon: '#0a6dc4', dark: '#5a5366',
        steel: '#5a8ea1', fairy: '#ec8fe6'
    };
    return colors[type] || '#9099a1';
}

function getTypeGradient(types) {
    const c1 = getTypeColor(types[0]);
    if (types.length === 1) {
        return `linear-gradient(135deg, ${c1}, ${adjustColor(c1, -30)})`;
    }
    const c2 = getTypeColor(types[1]);
    return `linear-gradient(135deg, ${c1} 0%, ${c1} 45%, ${c2} 55%, ${c2} 100%)`;
}

function adjustColor(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + amount));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amount));
    const b = Math.min(255, Math.max(0, (num & 0x0000FF) + amount));
    return `#${(1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1)}`;
}

function getStatColor(value) {
    if (value < 50) return '#f34444';
    if (value < 80) return '#ff7f0f';
    if (value < 100) return '#ffdd57';
    if (value < 130) return '#a0e515';
    return '#23cd5e';
}

function debounce(fn, delay) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

// ===== START =====
init();
