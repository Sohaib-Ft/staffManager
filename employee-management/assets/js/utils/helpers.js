// Échappe les caractères spéciaux HTML pour éviter toute injection dans le DOM.
export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Normalise une chaîne en minuscules sans accents pour faciliter la recherche.
// Normalizes search text so matching ignores case and diacritical marks.
export function normalizeSearchText(value) {
    return String(value ?? '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

// Retarde l'exécution d'une fonction jusqu'à la fin d'une pause de saisie.
export function debounce(fn, delay = 200) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

// Retourne la date locale du jour au format ISO (AAAA-MM-JJ).
export function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Retourne le mois courant au format ISO (AAAA-MM).
export function getMonthISO(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

// Ajoute ou retire un nombre de jours à une date ISO et renvoie la nouvelle date.
export function addDaysISO(isoDate, offsetDays) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + offsetDays);
    const ry = dt.getFullYear();
    const rm = String(dt.getMonth() + 1).padStart(2, '0');
    const rd = String(dt.getDate()).padStart(2, '0');
    return `${ry}-${rm}-${rd}`;
}

// Calcule le nombre de jours inclusifs entre deux dates ISO.
export function getDaysBetweenInclusive(startISO, endISO) {
    if (!startISO || !endISO) return 0;
    const [sy, sm, sd] = startISO.split('-').map(Number);
    const [ey, em, ed] = endISO.split('-').map(Number);
    const start = Date.UTC(sy, sm - 1, sd);
    const end = Date.UTC(ey, em - 1, ed);
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
    return Math.round((end - start) / 86400000) + 1;
}

// Vérifie si deux intervalles de dates se chevauchent.
export function datesOverlap(startA, endA, startB, endB) {
    if (!startA || !endA || !startB || !endB) return false;
    return startA <= endB && startB <= endA;
}

// Génère la liste de toutes les dates ISO comprises entre deux bornes incluses.
/**
 * Generates an inclusive array of YYYY-MM-DD strings between startISO and endISO.
 */
export function getDateRangeInclusive(startISO, endISO) {
    if (!startISO || !endISO || endISO < startISO) return [];
    const [sy, sm, sd] = String(startISO).slice(0, 10).split('-').map(Number);
    const [ey, em, ed] = String(endISO).slice(0, 10).split('-').map(Number);
    if ([sy, sm, sd, ey, em, ed].some(Number.isNaN)) return [];

    const startMs = Date.UTC(sy, sm - 1, sd);
    const endMs = Date.UTC(ey, em - 1, ed);
    if (endMs < startMs) return [];

    const dates = [];
    for (let ms = startMs; ms <= endMs; ms += 86400000) {
        const dt = new Date(ms);
        const y = dt.getUTCFullYear();
        const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const d = String(dt.getUTCDate()).padStart(2, '0');
        dates.push(`${y}-${m}-${d}`);
    }
    return dates;
}

// Calcule le nombre de minutes travaillées entre une heure d'arrivée et de départ.
export function calculateWorkingMinutes(checkIn, checkOut) {
    const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (typeof checkIn !== 'string' || typeof checkOut !== 'string'
        || !timePattern.test(checkIn) || !timePattern.test(checkOut)) return null;
    const [inH, inM] = checkIn.split(':').map(Number);
    const [outH, outM] = checkOut.split(':').map(Number);
    const startMinutes = inH * 60 + inM;
    const endMinutes = outH * 60 + outM;
    if (endMinutes < startMinutes) return null;
    return endMinutes - startMinutes;
}

// Convertit la durée travaillée entre arrivée et départ en heures décimales.
/**
 * Calculates actual elapsed hours from HH:MM values as decimal hours.
 * Invalid, incomplete, and reversed time ranges return zero; equal times are valid.
 */
export function calculateWorkingHours(checkIn, checkOut) {
    const minutes = calculateWorkingMinutes(checkIn, checkOut);
    return minutes === null ? 0 : Math.round((minutes / 60) * 10000) / 10000;
}

// Extrait les initiales en majuscules à partir du prénom et du nom.
export function getInitials(firstName = '', lastName = '') {
    const first = String(firstName).trim();
    const last = String(lastName).trim();
    if (!first && !last) return 'NA';
    if (!last) {
        const parts = first.split(/\s+/);
        return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
    }
    return ((first[0] || '') + (last[0] || '')).toUpperCase();
}

const AVATAR_PALETTES = [
    'bg-blue-50 text-blue-700 ring-blue-200/70 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800/50',
    'bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/50',
    'bg-amber-50 text-amber-700 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/50',
    'bg-indigo-50 text-indigo-700 ring-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/50',
    'bg-cyan-50 text-cyan-700 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/50',
    'bg-rose-50 text-rose-700 ring-rose-200/70 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/50',
];

// Choisit une palette de couleurs stable pour un avatar à partir d'une graine texte.
export function getAvatarPalette(seed = '') {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
        hash = ((hash << 5) - hash) + seed.charCodeAt(i);
        hash |= 0;
    }
    return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

// Génère le HTML d'un avatar avec photo ou initiales de secours.
export function renderAvatar(person, sizeClass = 'h-9 w-9 text-xs') {
    const first = person?.firstName || person?.name || '';
    const last = person?.lastName || '';
    const fullName = `${first} ${last}`.trim() || 'User';
    const photo = person?.photo;

    if (photo) {
        return `<img src="${escapeHtml(photo)}" alt="${escapeHtml(fullName)}" class="${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
        <span style="display:none" class="${sizeClass} shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${getAvatarPalette(fullName)}">${escapeHtml(getInitials(first, last))}</span>`;
    }

    return `<span class="${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${getAvatarPalette(fullName)}">${escapeHtml(getInitials(first, last))}</span>`;
}

// Construit un fichier CSV encodé en UTF-8 et déclenche son téléchargement.
export function toCsvAndDownload(filename, headers, rows) {
    // Protège une cellule CSV contenant des virgules, guillemets ou retours à la ligne.
    const escapeCell = (cell) => {
        const str = cell === null || cell === undefined ? '' : String(cell);
        if (/[",\n\r]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    };

    const lines = [
        headers.map(escapeCell).join(','),
        ...rows.map((row) => row.map(escapeCell).join(',')),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// Sérialise des données en JSON formaté et lance le téléchargement du fichier.
export function downloadJsonFile(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
