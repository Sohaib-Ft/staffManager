import { getIntlLocale, t, translateStatus } from '../i18n/index.js';
import { escapeHtml } from './helpers.js';

// Formate un nombre selon la locale active et les options Intl fournies.
export function formatNumber(value, options = {}) {
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value ?? '0');
    return new Intl.NumberFormat(getIntlLocale(), options).format(num);
}

// Formate une date ISO en date lisible selon la langue active.
export function formatDate(isoString) {
    if (!isoString) return '—';
    const parts = String(isoString).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return escapeHtml(isoString);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return new Intl.DateTimeFormat(getIntlLocale(), {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(date);
}

// Formate un mois ISO (AAAA-MM) en nom de mois complet suivi de l'année.
export function formatMonthYear(isoMonth) {
    if (!isoMonth) return '—';
    const [y, m] = String(isoMonth).split('-').map(Number);
    if (!y || !m) return isoMonth;
    const formatted = new Intl.DateTimeFormat(getIntlLocale(), { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

// Formate un montant numérique en dollars américains sans décimales.
export function formatCurrency(amount) {
    const num = Number(amount);
    if (Number.isNaN(num)) {
        return new Intl.NumberFormat(getIntlLocale(), {
            style: 'currency',
            currency: 'USD',
            maximumFractionDigits: 0,
        }).format(0);
    }
    return new Intl.NumberFormat(getIntlLocale(), {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

// Convertit un nombre d'heures décimal en texte lisible de type "8h 30m".
export function formatHours(hours) {
    const num = Number(hours);
    if (Number.isNaN(num) || num <= 0) return '0h';
    const whole = Math.floor(num);
    const mins = Math.round((num - whole) * 60);
    if (mins === 0) return `${formatNumber(whole)}h`;
    return `${formatNumber(whole)}h ${formatNumber(mins)}m`;
}

// Convertit un nombre d'heures décimal en format horloge "HH:MM".
export function formatHoursClock(hours) {
    if (hours === null || hours === undefined) return '—';
    const num = Number(hours);
    if (!Number.isFinite(num) || num < 0) return '—';
    const minutes = Math.round(num * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Retourne le libellé d'écart d'heures (restantes, supplémentaires ou complètes).
export function formatWorkBalance(summary) {
    if (summary.state === 'incomplete') return t('attendance.hoursIncomplete');
    if (summary.state === 'not-working') return '—';
    if (summary.state === 'complete') return t('attendance.hoursComplete');
    const hours = formatHoursClock(Math.abs(summary.difference));
    return summary.state === 'overtime'
        ? t('attendance.hoursOvertime', { hours })
        : t('attendance.hoursRemaining', { hours });
}

// Formate un horodatage ISO en durée relative par rapport à maintenant.
export function formatRelativeTime(isoTimestamp) {
    if (!isoTimestamp) return '';
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) return '';
    const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return t('common.justNow');
    if (diffSec < 3600) return t('common.minutesAgo', { count: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return t('common.hoursAgo', { count: Math.floor(diffSec / 3600) });
    if (diffSec < 604800) return t('common.daysAgo', { count: Math.floor(diffSec / 86400) });
    return formatDate(isoTimestamp.slice(0, 10));
}

const BADGE_VARIANTS = {
    Active: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60',
    Present: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60',
    Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60',

    Inactive: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    Terminated: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/60',
    Absent: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/60',
    Rejected: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/60',

    Late: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60',
    Pending: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60',
    'On Leave': 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-800/60',

    'Half-day': 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-800/60',
    'Full-time': 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-800/60',
    'Part-time': 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-800/60',
    Contract: 'bg-cyan-50 text-cyan-700 ring-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:ring-cyan-800/60',
    Intern: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
};

// Génère le badge HTML coloré correspondant à un statut traduit.
export function renderStatusBadge(status) {
    const style = BADGE_VARIANTS[status] || 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
    return `<span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}">${escapeHtml(translateStatus(status))}</span>`;
}
