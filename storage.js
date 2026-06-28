/** Persistance localStorage — bibliothèque (stw-library) et citations (stw-citations) */

const KEY_LIBRARY = 'stw-library';
const KEY_CITATIONS = 'stw-citations';
const KEY_MONTHLY = 'stw-monthly';

export function loadLibrary() {
    try {
        const raw = localStorage.getItem(KEY_LIBRARY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

export function saveLibrary(library) {
    localStorage.setItem(KEY_LIBRARY, JSON.stringify(library));
}

export function isFilmWatched(filmIdOrTitle, library = null) {
    const lib = library || loadLibrary();
    const key = (filmIdOrTitle || '').toLowerCase();
    return lib.some(entry =>
        (entry.id && entry.id.toLowerCase() === key) ||
        (entry.titre && entry.titre.toLowerCase() === key) ||
        (entry.emoji && entry.emoji === filmIdOrTitle)
    );
}

export function markFilmWatched(film) {
    const library = loadLibrary();
    if (isFilmWatched(film.id || film.titre, library)) return library;

    const entry = {
        id: film.id,
        emoji: film.emoji,
        titre: film.titre,
        date: new Date().toLocaleDateString('fr-FR'),
    };
    library.push(entry);
    saveLibrary(library);
    return library;
}

export function unmarkFilmWatched(emojiOrId) {
    const library = loadLibrary().filter(entry =>
        entry.emoji !== emojiOrId &&
        entry.id !== emojiOrId &&
        entry.titre?.toLowerCase() !== (emojiOrId || '').toLowerCase()
    );
    saveLibrary(library);
    return library;
}

export function loadCitations() {
    try {
        const raw = localStorage.getItem(KEY_CITATIONS);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

export function saveCitations(citations) {
    localStorage.setItem(KEY_CITATIONS, JSON.stringify(citations));
}

export function getCitationCount(filmId, citations = null) {
    const c = citations || loadCitations();
    return c[filmId] || 0;
}

export function incrementCitation(filmId) {
    const citations = loadCitations();
    citations[filmId] = (citations[filmId] || 0) + 1;
    saveCitations(citations);
    return citations[filmId];
}

/* ===== Verrou mensuel — nb d'activations par mode et par mois ===== */
function currentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function loadMonthly() {
    try {
        const raw = localStorage.getItem(KEY_MONTHLY);
        const all = raw ? JSON.parse(raw) : {};
        return all[currentMonthKey()] || {};
    } catch {
        return {};
    }
}

function saveMonthly(monthData) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(KEY_MONTHLY) || '{}'); } catch { all = {}; }
    all[currentMonthKey()] = monthData;
    localStorage.setItem(KEY_MONTHLY, JSON.stringify(all));
}

export function getMonthlyUsed(modeId) {
    return loadMonthly()[modeId] || 0;
}

export function getMonthlyRemaining(modeId, max) {
    return Math.max(0, max - getMonthlyUsed(modeId));
}

export function incrementMonthly(modeId) {
    const data = loadMonthly();
    data[modeId] = (data[modeId] || 0) + 1;
    saveMonthly(data);
    return data[modeId];
}

export function resetMonthly(modeId) {
    const data = loadMonthly();
    delete data[modeId];
    saveMonthly(data);
}

export function filterUnwatchedFilms(films, library = null) {
    const lib = library || loadLibrary();
    return films.filter(f => !isFilmWatched(f.id, lib) && !isFilmWatched(f.titre, lib));
}
