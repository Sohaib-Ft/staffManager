import { renderDonutChart, renderHorizontalBars } from '../../components/charts.js';
import { renderEmptyState } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { t } from '../../i18n/index.js';
import { getAllDepartments } from '../../services/department.service.js';
import { getEmployeesEnriched } from '../../services/employee.service.js';
import { exportReportToCsv, generateReportData, getReportTypes } from '../../services/report.service.js';
import { formatCurrency, formatDate, formatNumber } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, normalizeSearchText } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

let pageContext = null;

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    reportType: 'employees',
    startDate: '',
    endDate: '',
    departmentId: '',
    employeeId: '',
};

// Retourne les types de rapport dont le titre correspond à la recherche.
function getMatchingReportTypes(query) {
    const normalizedQuery = normalizeSearchText(query);
    return getReportTypes().filter(
        /* Garde les rapports dont le titre contient le texte recherché. */
        (type) => normalizeSearchText(type.label).includes(normalizedQuery));
}

// Affiche le rapport sélectionné avec ses filtres, indicateurs et graphiques.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const allTypes = getReportTypes();
    const matchingReportTypes = getMatchingReportTypes(state.search);
    if (state.search && !matchingReportTypes.length) {
        content.innerHTML = `
            <div class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                ${renderEmptyState({
                    iconName: 'search',
                    title: t('common.noSearchMatchTitle', { query: state.search }),
                    description: t('reports.searchEmptyDesc'),
                })}
            </div>
        `;
        return;
    }

    if (state.search && !matchingReportTypes.some(
        /* Vérifie si le rapport courant correspond encore au terme recherché. */
        (type) => type.id === state.reportType)) {
        state.reportType = matchingReportTypes[0].id;
    }

    const departments = getAllDepartments();
    const employees = getEmployeesEnriched();
    const report = generateReportData(state.reportType, {
        startDate: state.startDate,
        endDate: state.endDate,
        departmentId: state.departmentId,
        employeeId: state.employeeId,
    });
    const activeMeta = allTypes.find(
        /* Récupère les métadonnées du rapport affiché. */
        (r) => r.id === state.reportType) || allTypes[0];
    const companyName = pageContext?.settings?.companyName || t('app.name');
    const currencyCols = new Set(report.currencyColumns || []);

    content.innerHTML = `
        <div class="space-y-6">
            <!-- Print-only header -->
            <div class="hidden print-only border-b border-slate-300 pb-4">
                <p class="text-xs uppercase tracking-wider text-slate-500">${escapeHtml(companyName)}</p>
                <h1 class="mt-1 text-xl font-bold text-slate-900">${escapeHtml(report.title)}</h1>
                <p class="mt-1 text-xs text-slate-500">${escapeHtml(t('reports.generatedOn', { date: formatDate(getTodayISO()) }))}</p>
            </div>

            <div class="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('bar-chart-3', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('reports.pageTitle'))}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="report-print-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('printer', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.printReport'))}</span>
                    </button>
                    <button type="button" id="report-csv-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('download', 'h-4 w-4')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                </div>
            </div>

            <!-- Report Type Selector -->
            <div class="no-print flex flex-wrap gap-2">
                ${matchingReportTypes.map(
                    /* Construit le bouton de sélection de chaque rapport correspondant. */
                    (type) => `
                    <button type="button" data-report-type="${escapeHtml(type.id)}"
                        class="rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            state.reportType === type.id
                                ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }">
                        ${escapeHtml(type.label)}
                    </button>
                `).join('')}
            </div>

            <!-- Filters -->
            <section class="no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('reports.fromDate'))}</label>
                        <input id="rep-start-date" type="date" value="${escapeHtml(state.startDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('reports.toDate'))}</label>
                        <input id="rep-end-date" type="date" value="${escapeHtml(state.endDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('reports.department'))}</label>
                        <select id="rep-dept-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('reports.allDepartments'))}</option>
                            ${departments.map(
                                /* Crée une option de filtre pour chaque département. */
                                (d) => `<option value="${escapeHtml(d.id)}" ${state.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('reports.employee'))}</label>
                        <select id="rep-emp-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('reports.allEmployees'))}</option>
                            ${employees.map(
                                /* Crée une option de filtre pour chaque employé. */
                                (e) => `<option value="${escapeHtml(e.id)}" ${state.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.fullName)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="flex items-end">
                        <button type="button" id="rep-reset-btn" class="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            ${escapeHtml(t('common.resetFilters'))}
                        </button>
                    </div>
                </div>
            </section>

            <!-- Summary KPIs -->
            <section class="grid grid-cols-2 gap-4 lg:grid-cols-4">
                ${report.kpis.map(
                    /* Affiche une carte d'indicateur pour le rapport. */
                    (kpi) => `
                    <div class="print-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(kpi.label)}</p>
                        <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${kpi.isCurrency ? formatCurrency(kpi.value) : escapeHtml(typeof kpi.value === 'number' ? formatNumber(kpi.value) : kpi.value)}</p>
                    </div>
                `).join('')}
            </section>

            <!-- Charts -->
            <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div class="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 class="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(report.chartA.title)}</h3>
                    <div id="rep-chart-a"></div>
                </div>
                <div class="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 class="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(report.chartB.title)}</h3>
                    <div id="rep-chart-b"></div>
                </div>
            </section>

            <!-- Report Data Table -->
            <section class="print-card rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <div>
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(report.title)}</h3>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(activeMeta.description)}</p>
                    </div>
                    <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">${escapeHtml(t(report.rows.length === 1 ? 'common.rowCount' : 'common.rowCountPlural', { count: report.rows.length }))}</span>
                </div>
                <div class="overflow-x-auto">
                    ${report.rows.length ? `
                        <table class="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                            <thead class="bg-slate-50/80 dark:bg-slate-800/50">
                                <tr>
                                    ${report.headers.map(
                                        /* Construit la cellule d'en-tête de chaque colonne du rapport. */
                                        (h) => `<th class="whitespace-nowrap px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">${escapeHtml(h)}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                                ${report.rows.map(
                                    /* Construit une ligne de données du rapport. */
                                    (row) => `
                                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                        ${row.map(
                                            /* Formate chaque cellule selon qu'elle contient une devise ou non. */
                                            (cell, idx) => {
                                            const formatted = currencyCols.has(idx)
                                                ? formatCurrency(cell)
                                                : escapeHtml(typeof cell === 'number' ? formatNumber(cell) : cell);
                                            return `<td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">${formatted}</td>`;
                                        }).join('')}
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    ` : renderEmptyState({
                        iconName: 'bar-chart-3',
                        title: t('reports.emptyTitle'),
                        description: t('reports.emptyDesc'),
                    })}
                </div>
            </section>
        </div>
    `;

    renderDonutChart(document.getElementById('rep-chart-a'), report.chartA.data, {
        centerLabel: t('common.total'),
        emptyMessage: t('reports.emptyChart'),
    });
    renderHorizontalBars(document.getElementById('rep-chart-b'), report.chartB.data, {
        emptyMessage: t('reports.emptyChart'),
    });

    bindEvents(report);
}

// Relie les sélecteurs, filtres, commandes d'export et impression du rapport.
function bindEvents(report) {
    document.querySelectorAll('[data-report-type]').forEach(
        // Relie chaque bouton au choix de son type de rapport.
        (btn) => {
        btn.addEventListener('click',
            // Sélectionne le rapport demandé puis réaffiche son contenu.
            () => {
            state.reportType = btn.getAttribute('data-report-type');
            renderPage();
        });
    });

    document.getElementById('rep-start-date')?.addEventListener('change',
        // Met à jour la date de début du rapport.
        (e) => {
        state.startDate = e.target.value;
        renderPage();
    });

    document.getElementById('rep-end-date')?.addEventListener('change',
        // Met à jour la date de fin du rapport.
        (e) => {
        state.endDate = e.target.value;
        renderPage();
    });

    document.getElementById('rep-dept-filter')?.addEventListener('change',
        // Filtre le rapport sur le département choisi.
        (e) => {
        state.departmentId = e.target.value;
        renderPage();
    });

    document.getElementById('rep-emp-filter')?.addEventListener('change',
        // Filtre le rapport sur l'employé choisi.
        (e) => {
        state.employeeId = e.target.value;
        renderPage();
    });

    document.getElementById('rep-reset-btn')?.addEventListener('click',
        // Réinitialise les dates et les filtres du rapport.
        () => {
        state.startDate = '';
        state.endDate = '';
        state.departmentId = '';
        state.employeeId = '';
        renderPage();
    });

    document.getElementById('report-csv-btn')?.addEventListener('click',
        // Exporte les données du rapport courant au format CSV.
        () => {
        if (!report.rows.length) {
            toastError(t('reports.noExportToast'));
            return;
        }
        exportReportToCsv(state.reportType, report);
        toastSuccess(t('reports.exportedToast', { title: report.title }));
    });

    document.getElementById('report-print-btn')?.addEventListener('click',
        // Ouvre la boîte de dialogue d'impression du navigateur.
        () => {
        window.print();
    });
}

// Filtre les types de rapport en fonction de la recherche globale.
function handleGlobalSearch(value) {
    state.search = value;
    renderPage();
}

initAdminPage({
    activePage: 'reports',
    titleKey: 'reports.pageTitle',
    breadcrumbs: [{ labelKey: 'nav.reports' }],
    onSearch: handleGlobalSearch,
    renderContent:
        // Mémorise le contexte de page puis affiche le rapport sélectionné.
        (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
