import { t } from '../i18n/index.js';
import { escapeHtml } from './helpers.js';
import { icon } from './icons.js';

const MIN_SKELETON_DURATION = 300;
const skeletonState = new WeakMap();

const SKELETON_CARD = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900';
const SKELETON_PANEL = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';

// Indique si l'utilisateur a activé la réduction des animations dans son système.
// Returns whether the user prefers reduced motion.
export function prefersReducedMotion() {
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Calcule une progression d'animation fluide qui ralentit en fin de course.
// Eases an animation progress value with the cubic ease-out curve.
export function easeOutCubic(progress) {
    return 1 - Math.pow(1 - progress, 3);
}

// Décompose une valeur affichée en cible numérique, préfixe, suffixe et décimales.
// Parses a display value into its numeric target and preserved formatting pieces.
function parseCounterTarget(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return {
            prefix: '',
            suffix: '',
            target: value,
            decimals: Number.isInteger(value) ? 0 : 2,
            useGrouping: false,
        };
    }

    const raw = String(value ?? '').trim();
    const match = raw.match(/^([^\d+-]*)([\d,]+(?:\.\d+)?)([^\d]*)$/);
    if (!match) return null;

    const [, prefix, numberPart, suffix] = match;
    const decimals = numberPart.includes('.') ? numberPart.split('.')[1].length : 0;
    const target = Number(numberPart.replace(/,/g, ''));

    if (!Number.isFinite(target)) return null;

    return {
        prefix,
        suffix,
        target,
        decimals,
        useGrouping: numberPart.includes(',') || decimals > 0,
    };
}

// Formate la valeur courante d'un compteur animé selon son style d'origine.
// Formats a numeric counter value according to its original display format.
function formatCounterValue(current, meta) {
    let formatted;
    if (meta.useGrouping) {
        formatted = current.toLocaleString('en-US', {
            minimumFractionDigits: meta.decimals,
            maximumFractionDigits: meta.decimals,
        });
    } else {
        formatted = meta.decimals > 0
            ? current.toFixed(meta.decimals)
            : String(Math.round(current));
    }

    return `${meta.prefix}${formatted}${meta.suffix}`;
}

// Anime progressivement le texte numérique d'un élément de zéro jusqu'à sa valeur finale.
// Animates an element from zero to its final numeric, percentage, or grouped value.
export function animateCounter(element, finalValue, options = {}) {
    if (!element) return undefined;

    const parsed = parseCounterTarget(finalValue);
    if (!parsed) {
        element.textContent = String(finalValue ?? '');
        return undefined;
    }

    const {
        duration = 1000,
        easing = easeOutCubic,
        format = null,
        prefix = parsed.prefix,
        suffix = parsed.suffix,
        decimals = parsed.decimals,
        useGrouping = parsed.useGrouping,
    } = options;
    const meta = {
        ...parsed,
        prefix,
        suffix,
        decimals,
        useGrouping,
    };
    // Met à jour le texte affiché de l'élément à partir de la valeur courante ou d'un formateur.
    const renderValue = (current) => {
        element.textContent = typeof format === 'function'
            ? format(current, meta)
            : formatCounterValue(current, meta);
    };

    if (prefersReducedMotion() || duration <= 0) {
        renderValue(meta.target);
        return undefined;
    }

    let frameId = null;
    const startTime = performance.now();

    // Fait avancer l'animation du compteur à chaque image jusqu'à la fin de la durée.
    // Advances the counter on each animation frame until the duration ends.
    const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easing(progress);
        renderValue(progress >= 1 ? meta.target : meta.target * eased);

        if (progress < 1) {
            frameId = requestAnimationFrame(step);
        }
    };

    renderValue(0);
    frameId = requestAnimationFrame(step);
    // Retourne une fonction permettant d'annuler l'animation en cours.
    return () => {
        if (frameId !== null) cancelAnimationFrame(frameId);
    };
}

// Génère le squelette HTML d'un en-tête de page avec titre et boutons factices.
// Renders a skeleton header that mirrors the page title and action buttons.
function renderSkeletonHeader({ actions = 2, actionWidths = [] } = {}) {
    const buttons = Array.from({ length: actions }, (_, index) => {
        const width = actionWidths[index] || 'w-32';
        return `<div class="skeleton h-9 ${width} rounded-xl"></div>`;
    }).join('');

    return `
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-3 px-2.5 py-2">
                <div class="skeleton h-9 w-9 shrink-0 rounded-lg"></div>
                <div class="skeleton h-7 w-48 rounded-lg"></div>
            </div>
            <div class="flex flex-wrap items-center gap-2.5">${buttons}</div>
        </div>
    `;
}

// Génère le squelette HTML d'une carte KPI.
// Renders a skeleton KPI card with matching radius and spacing.
function renderSkeletonKpiCard() {
    return `
        <div class="${SKELETON_CARD}">
            <div class="flex items-start justify-between gap-2">
                <div class="skeleton h-3 w-20 rounded-md"></div>
                <div class="skeleton h-8 w-8 shrink-0 rounded-xl"></div>
            </div>
            <div class="skeleton mt-3 h-7 w-16 rounded-lg"></div>
            <div class="skeleton mt-2 h-2.5 w-24 rounded-md"></div>
        </div>
    `;
}

// Génère le squelette HTML d'un tableau avec en-tête et lignes factices.
// Renders a skeleton table with a header and repeated placeholder rows.
function renderSkeletonTable({ rows = 7, withAvatar = false } = {}) {
    const headerCells = Array.from({ length: 5 }, (_, index) => (
        `<div class="skeleton h-3 ${index === 0 ? 'w-28' : 'w-20'} rounded-md"></div>`
    )).join('');

    const rowMarkup = Array.from({ length: rows }, () => `
        <div class="flex items-center gap-4 px-4 py-3.5">
            ${withAvatar ? '<div class="skeleton h-9 w-9 shrink-0 rounded-full"></div>' : ''}
            <div class="flex min-w-0 flex-1 flex-col gap-2">
                <div class="skeleton h-3 w-2/5 rounded-md"></div>
                <div class="skeleton h-2.5 w-1/4 rounded-md"></div>
            </div>
            <div class="skeleton h-3 w-20 rounded-md"></div>
            <div class="skeleton h-5 w-16 rounded-full"></div>
            <div class="skeleton h-3 w-16 rounded-md"></div>
        </div>
    `).join('');

    return `
        <div class="overflow-hidden">
            <div class="flex items-center gap-4 border-b border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                ${headerCells}
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">${rowMarkup}</div>
        </div>
    `;
}

// Génère le squelette HTML d'une carte graphique en anneau ou en barres.
// Renders a chart card skeleton with a donut or bar placeholder.
function renderSkeletonChartCard({ variant = 'donut' } = {}) {
    const body = variant === 'donut'
        ? `
            <div class="flex h-52 flex-col items-center justify-center gap-5 sm:flex-row">
                <div class="skeleton h-40 w-40 shrink-0 rounded-full"></div>
                <div class="w-full flex-1 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="skeleton h-3 w-24 rounded-md"></div>
                        <div class="skeleton h-3 w-12 rounded-md"></div>
                    </div>
                    <div class="flex items-center justify-between gap-3">
                        <div class="skeleton h-3 w-20 rounded-md"></div>
                        <div class="skeleton h-3 w-10 rounded-md"></div>
                    </div>
                    <div class="flex items-center justify-between gap-3">
                        <div class="skeleton h-3 w-28 rounded-md"></div>
                        <div class="skeleton h-3 w-12 rounded-md"></div>
                    </div>
                    <div class="flex items-center justify-between gap-3">
                        <div class="skeleton h-3 w-16 rounded-md"></div>
                        <div class="skeleton h-3 w-10 rounded-md"></div>
                    </div>
                </div>
            </div>
        `
        : `
            <div class="flex h-52 items-end gap-3 px-2">
                <div class="skeleton h-20 flex-1 rounded-t-lg"></div>
                <div class="skeleton h-32 flex-1 rounded-t-lg"></div>
                <div class="skeleton h-16 flex-1 rounded-t-lg"></div>
                <div class="skeleton h-40 flex-1 rounded-t-lg"></div>
                <div class="skeleton h-24 flex-1 rounded-t-lg"></div>
                <div class="skeleton h-36 flex-1 rounded-t-lg"></div>
            </div>
        `;

    return `
        <div class="${SKELETON_PANEL}">
            <div class="mb-4 flex items-center justify-between gap-3">
                <div class="space-y-2">
                    <div class="skeleton h-4 w-44 rounded-md"></div>
                    <div class="skeleton h-3 w-56 rounded-md"></div>
                </div>
                <div class="skeleton h-3 w-14 rounded-md"></div>
            </div>
            ${body}
        </div>
    `;
}

// Génère le squelette HTML d'une carte contenant une liste d'éléments.
// Renders a compact skeleton list card used by dashboard operational panels.
function renderSkeletonListCard({ rows = 4 } = {}) {
    const rowHtml = Array.from({ length: rows }, () => `
        <div class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div class="flex min-w-0 items-center gap-3">
                <div class="skeleton h-9 w-9 shrink-0 rounded-full"></div>
                <div class="space-y-2">
                    <div class="skeleton h-3 w-32 rounded-md"></div>
                    <div class="skeleton h-2.5 w-40 rounded-md"></div>
                </div>
            </div>
            <div class="skeleton h-6 w-16 rounded-lg"></div>
        </div>
    `).join('');

    return `
        <div class="${SKELETON_PANEL}">
            <div class="mb-4 flex items-center justify-between gap-3">
                <div class="skeleton h-4 w-40 rounded-md"></div>
                <div class="skeleton h-3 w-16 rounded-md"></div>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">${rowHtml}</div>
        </div>
    `;
}

// Génère le squelette HTML complet du tableau de bord administrateur.
// Renders the dashboard skeleton with seven KPI cards, charts, and panels.
function renderDashboardSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 3, actionWidths: ['w-28', 'w-36', 'w-32'] })}
        <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
            ${Array.from({ length: 7 }, renderSkeletonKpiCard).join('')}
        </section>
        <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
            ${renderSkeletonChartCard({ variant: 'donut' })}
            ${renderSkeletonChartCard({ variant: 'donut' })}
            ${renderSkeletonChartCard({ variant: 'bar' })}
            ${renderSkeletonChartCard({ variant: 'bar' })}
        </section>
        <section class="grid grid-cols-1 gap-6 xl:grid-cols-2">
            ${renderSkeletonListCard({ rows: 4 })}
            ${renderSkeletonListCard({ rows: 3 })}
            ${renderSkeletonListCard({ rows: 4 })}
            ${renderSkeletonListCard({ rows: 4 })}
        </section>
    `;
}

// Génère le squelette HTML de la page de liste des employés.
// Renders the employees skeleton with summary cards and a table.
function renderEmployeesSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 2, actionWidths: ['w-28', 'w-32'] })}
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            ${Array.from({ length: 4 }, renderSkeletonKpiCard).join('')}
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            <div class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                <div class="skeleton h-9 w-36 rounded-lg"></div>
                <div class="skeleton h-9 w-32 rounded-lg"></div>
                <div class="skeleton h-9 w-28 rounded-lg"></div>
            </div>
            ${renderSkeletonTable({ rows: 7, withAvatar: true })}
        </section>
    `;
}

// Génère le squelette HTML de la fiche détaillée d'un employé.
// Renders the employee profile skeleton with profile card, details, and tables.
function renderEmployeeDetailsSkeleton() {
    return `
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="skeleton h-4 w-32 rounded-md"></div>
            <div class="flex items-center gap-2.5">
                <div class="skeleton h-9 w-28 rounded-xl"></div>
                <div class="skeleton h-9 w-24 rounded-xl"></div>
            </div>
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', 'p-6')}">
            <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-4">
                    <div class="skeleton h-16 w-16 shrink-0 rounded-full"></div>
                    <div class="space-y-2.5">
                        <div class="skeleton h-6 w-48 rounded-lg"></div>
                        <div class="skeleton h-4 w-56 rounded-md"></div>
                        <div class="skeleton h-3 w-24 rounded-md"></div>
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                    ${Array.from({ length: 3 }, () => `
                        <div class="space-y-2 text-center">
                            <div class="skeleton mx-auto h-2.5 w-14 rounded-md"></div>
                            <div class="skeleton mx-auto h-4 w-16 rounded-md"></div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </section>
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section class="${SKELETON_PANEL.replace('p-5', 'p-6')}">
                <div class="skeleton h-4 w-36 rounded-md"></div>
                <div class="mt-5 space-y-3.5">
                    ${Array.from({ length: 6 }, () => `
                        <div class="flex items-center justify-between gap-4">
                            <div class="skeleton h-3 w-20 rounded-md"></div>
                            <div class="skeleton h-3 w-28 rounded-md"></div>
                        </div>
                    `).join('')}
                </div>
            </section>
            <section class="${SKELETON_PANEL.replace('p-5', 'p-6')} lg:col-span-2">
                <div class="flex items-center justify-between gap-3">
                    <div class="skeleton h-4 w-40 rounded-md"></div>
                    <div class="skeleton h-3 w-24 rounded-md"></div>
                </div>
                <div class="mt-4">${renderSkeletonTable({ rows: 4 })}</div>
                <div class="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                    <div class="flex items-center justify-between gap-3">
                        <div class="skeleton h-4 w-32 rounded-md"></div>
                        <div class="skeleton h-3 w-20 rounded-md"></div>
                    </div>
                    <div class="mt-3 space-y-2.5">
                        ${Array.from({ length: 3 }, () => '<div class="skeleton h-12 w-full rounded-xl"></div>').join('')}
                    </div>
                </div>
            </section>
        </div>
    `;
}

// Génère le squelette HTML de la page de gestion des présences.
// Renders the attendance skeleton with KPI cards, filters, and table rows.
function renderAttendanceSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 2, actionWidths: ['w-28', 'w-40'] })}
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
            ${Array.from({ length: 4 }, renderSkeletonKpiCard).join('')}
            <div class="col-span-2 lg:col-span-1">${renderSkeletonKpiCard()}</div>
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div class="skeleton h-9 w-56 rounded-xl"></div>
                <div class="flex flex-wrap items-center gap-2.5">
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                    <div class="skeleton h-9 w-28 rounded-lg"></div>
                </div>
            </div>
            ${renderSkeletonTable({ rows: 7 })}
        </section>
    `;
}

// Génère le squelette HTML de la page de gestion des congés.
// Renders the leaves skeleton with KPI cards, filter tabs, and request rows.
function renderLeavesSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 2, actionWidths: ['w-28', 'w-40'] })}
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
            ${Array.from({ length: 4 }, renderSkeletonKpiCard).join('')}
            <div class="col-span-2 lg:col-span-1">${renderSkeletonKpiCard()}</div>
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                <div class="skeleton h-9 w-72 rounded-xl"></div>
                <div class="flex flex-wrap items-center gap-2.5">
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                    <div class="skeleton h-9 w-32 rounded-lg"></div>
                </div>
            </div>
            ${renderSkeletonTable({ rows: 7 })}
        </section>
    `;
}

// Génère le squelette HTML de la page des départements.
// Renders the departments skeleton with summary cards, filters, and table rows.
function renderDepartmentsSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 1, actionWidths: ['w-36'] })}
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            ${Array.from({ length: 3 }, renderSkeletonKpiCard).join('')}
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            <div class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                <div class="skeleton h-9 w-36 rounded-lg"></div>
            </div>
            ${renderSkeletonTable({ rows: 7 })}
        </section>
    `;
}

// Génère le squelette HTML de la page des rapports.
// Renders the reports skeleton with filters, KPIs, charts, and table.
function renderReportsSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 2, actionWidths: ['w-32', 'w-28'] })}
        <div class="flex flex-wrap gap-2">
            ${Array.from({ length: 5 }, (_, index) => `<div class="skeleton h-9 ${index === 0 ? 'w-28' : 'w-32'} rounded-xl"></div>`).join('')}
        </div>
        <section class="${SKELETON_CARD} p-4">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                ${Array.from({ length: 5 }, () => `
                    <div class="space-y-2">
                        <div class="skeleton h-2.5 w-16 rounded-md"></div>
                        <div class="skeleton h-9 w-full rounded-lg"></div>
                    </div>
                `).join('')}
            </div>
        </section>
        <section class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            ${Array.from({ length: 4 }, renderSkeletonKpiCard).join('')}
        </section>
        <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
            ${renderSkeletonChartCard({ variant: 'donut' })}
            ${renderSkeletonChartCard({ variant: 'bar' })}
        </section>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <div class="space-y-2">
                    <div class="skeleton h-4 w-40 rounded-md"></div>
                    <div class="skeleton h-3 w-56 rounded-md"></div>
                </div>
                <div class="skeleton h-5 w-16 rounded-full"></div>
            </div>
            ${renderSkeletonTable({ rows: 6 })}
        </section>
    `;
}

// Génère le squelette HTML de la page des paramètres.
// Renders the settings skeleton with stacked form section cards.
function renderSettingsSkeleton() {
    const sections = Array.from({ length: 4 }, (_, index) => `
        <section class="${SKELETON_PANEL.replace('p-5', 'p-6')}">
            <div class="skeleton h-4 w-40 rounded-md"></div>
            <div class="skeleton mt-2 h-3 w-72 rounded-md"></div>
            <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                ${Array.from({ length: index === 0 ? 2 : 4 }, () => `
                    <div class="space-y-2">
                        <div class="skeleton h-3 w-24 rounded-md"></div>
                        <div class="skeleton h-10 w-full rounded-lg"></div>
                    </div>
                `).join('')}
            </div>
            <div class="flex justify-end pt-4">
                <div class="skeleton h-9 w-32 rounded-xl"></div>
            </div>
        </section>
    `).join('');

    return `<div class="mx-auto max-w-4xl space-y-6">${sections}</div>`;
}

// Génère un squelette HTML simple pour l'espace employé.
// Renders a compact skeleton for the employee portal profile card.
function renderEmployeeSkeleton() {
    return `
        <div class="rounded-lg border border-slate-200 bg-white p-6">
            <div class="skeleton h-5 w-40 rounded-md"></div>
            <div class="skeleton mt-4 h-4 w-48 rounded-md"></div>
            <div class="skeleton mt-2 h-4 w-64 rounded-md"></div>
            <div class="skeleton mt-6 h-10 w-24 rounded-md"></div>
        </div>
    `;
}

// Génère un squelette centré pour les pages de redirection ou de vérification.
// Renders a compact centered skeleton for redirect and standalone pages.
function renderRedirectSkeleton() {
    return `
        <div class="flex min-h-[40vh] items-center justify-center">
            <div class="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="skeleton mx-auto h-12 w-12 rounded-2xl"></div>
                <div class="skeleton mx-auto h-5 w-48 rounded-lg"></div>
                <div class="skeleton mx-auto h-3 w-64 rounded-md"></div>
                <div class="skeleton mx-auto mt-2 h-10 w-32 rounded-lg"></div>
            </div>
        </div>
    `;
}

// Génère un squelette générique par défaut pour les pages sans modèle spécifique.
// Renders a fallback skeleton for views without a dedicated template.
function renderGenericSkeleton() {
    return `
        ${renderSkeletonHeader({ actions: 1, actionWidths: ['w-32'] })}
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            ${Array.from({ length: 3 }, renderSkeletonKpiCard).join('')}
        </div>
        <section class="${SKELETON_PANEL.replace('p-5', '')} overflow-hidden">
            ${renderSkeletonTable({ rows: 6 })}
        </section>
    `;
}

// Sélectionne et retourne le squelette HTML correspondant au type de vue demandé.
// Returns the skeleton markup for the requested view type.
function getSkeletonMarkup(type) {
    const renderers = {
        dashboard: renderDashboardSkeleton,
        employees: renderEmployeesSkeleton,
        'employee-details': renderEmployeeDetailsSkeleton,
        employee: renderEmployeeSkeleton,
        attendance: renderAttendanceSkeleton,
        leaves: renderLeavesSkeleton,
        departments: renderDepartmentsSkeleton,
        reports: renderReportsSkeleton,
        settings: renderSettingsSkeleton,
        redirect: renderRedirectSkeleton,
        generic: renderGenericSkeleton,
    };

    const renderer = renderers[type] || renderGenericSkeleton;
    return renderer();
}

// Injecte un squelette de chargement dans un conteneur et mémorise son heure d'affichage.
// Displays a shimmering skeleton matching the requested view in a container.
export function showSkeleton(container, type = 'generic') {
    if (!container) return;

    skeletonState.set(container, {
        shownAt: performance.now(),
        type,
    });
    container.setAttribute('aria-busy', 'true');
    container.innerHTML = `
        <div data-skeleton-root class="space-y-6" aria-hidden="true">
            ${getSkeletonMarkup(type)}
        </div>
    `;
}

// Retire l'état de chargement et supprime le squelette affiché dans le conteneur.
// Removes skeleton state and any remaining skeleton markup from a container.
export function hideSkeleton(container) {
    if (!container) return;

    container.removeAttribute('aria-busy');
    skeletonState.delete(container);
    container.querySelector('[data-skeleton-root]')?.remove();
}

// Attend que le squelette soit resté visible pendant la durée minimale prévue.
// Resolves once the skeleton has been visible for the minimum display time.
export function waitForSkeleton(container) {
    if (!container) return Promise.resolve();

    const state = skeletonState.get(container);
    if (!state) return Promise.resolve();

    const remaining = Math.max(0, MIN_SKELETON_DURATION - (performance.now() - state.shownAt));
    if (remaining === 0) return Promise.resolve();

    return new Promise((resolve) => window.setTimeout(resolve, remaining));
}

// Remplace le squelette par une carte d'erreur avec un bouton pour réessayer.
// Replaces the skeleton with a discreet error card and a retry button.
export function showSkeletonError(container, { message = t('errors.couldNotLoadView'), onRetry = null } = {}) {
    if (!container) return;

    container.removeAttribute('aria-busy');
    skeletonState.delete(container);
    container.innerHTML = `
        <div class="flex min-h-[320px] items-center justify-center">
            <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                    ${icon('alert-circle', 'h-5 w-5')}
                </div>
                <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('errors.unableToLoad'))}</p>
                <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(message)}</p>
                <button type="button" data-skeleton-retry class="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                    ${escapeHtml(t('common.retry'))}
                </button>
            </div>
        </div>
    `;

    // Exécute le rappel de réessai lorsque l'utilisateur clique sur le bouton.
    container.querySelector('[data-skeleton-retry]')?.addEventListener('click', () => {
        if (typeof onRetry === 'function') onRetry();
    });
}
