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

// ===== TYPE TRANSLATIONS =====
const typeTranslations = {
    normal: 'Normal', fire: 'Feu', water: 'Eau', electric: 'Électrik',
    grass: 'Plante', ice: 'Glace', fighting: 'Combat', poison: 'Poison',
    ground: 'Sol', flying: 'Vol', psychic: 'Psy', bug: 'Insecte',
    rock: 'Roche', ghost: 'Spectre', dragon: 'Dragon', dark: 'Ténèbres',
    steel: 'Acier', fairy: 'Fée'
};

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
            currentView = btn.dataset.view;
            applyFilters();
        });
    });
    themeToggle.addEventListener('click', toggleTheme);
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
            if (entry.isIntersecting && !isLoading && currentOffset < MAX_POKEMON) {
                loadPokemonBatch();
            }
        });
    }, {
        rootMargin: '400px'
    });

    observer.observe(scrollSentinel);
}

// ===== DATA LOADING (from our Spring Boot API) =====
async function loadPokemonBatch() {
    if (isLoading || currentOffset >= MAX_POKEMON) return;
    isLoading = true;

    // Show loading indicator at bottom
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

// ===== RENDERING WITH CASCADE ANIMATION =====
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
    // Stop any currently playing cry
    if (currentCryAudio) {
        currentCryAudio.pause();
        currentCryAudio = null;
    }

    const btn = document.getElementById('cry-btn');
    if (btn) btn.classList.add('playing');

    currentCryAudio = new Audio(`${CRY_BASE}/${id}.ogg`);
    currentCryAudio.volume = 0.3;
    currentCryAudio.play().catch(() => {
        // Fallback: some cries might not exist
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

// ===== MODAL / DETAIL (calls Spring Boot API) =====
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
                <div class="stats">
                    <h3>Statistiques</h3>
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
            </div>
        `;

        // Auto-play cry on open
        playCry(pokemon.id);

    } catch (err) {
        modalBody.innerHTML = `
            <div style="padding: 3rem; text-align: center; color: #888;">
                <p>Impossible de charger les détails.</p>
            </div>
        `;
    }
}

// ===== RENDER EVOLUTIONS WITH CONDITIONS =====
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
    // Stop cry when closing modal
    if (currentCryAudio) {
        currentCryAudio.pause();
        currentCryAudio = null;
    }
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
