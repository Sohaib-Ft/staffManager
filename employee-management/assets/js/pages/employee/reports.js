import { renderBarChart, renderDonutChart, renderHorizontalBars } from '../../components/charts.js';
import { renderEmptyState } from '../../components/data-table.js';
import { initEmployeePage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { getLocalizedMonths, t } from '../../i18n/index.js';
import { getEmployeeAttendance } from '../../services/attendance.service.js';
import { getEmployeeLeaves } from '../../services/leave.service.js';
import {
    exportReportToCsv,
    generateEmployeeReportData,
    getEmployeeReportTypes,
} from '../../services/report.service.js';
import { formatDate, formatNumber } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, normalizeSearchText } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

let pageContext = null;

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    reportType: 'attendance',
    startDate: '',
    endDate: '',
    month: '',
    year: '',
};

// Retourne les années présentes dans les présences et congés de l'employé.
function getAvailableYears(employeeId) {
    const years = new Set([String(new Date().getFullYear())]);
    for (const r of getEmployeeAttendance(employeeId)) {
        if (r.date) years.add(String(r.date).slice(0, 4));
    }
    for (const l of getEmployeeLeaves(employeeId)) {
        if (l.startDate) years.add(String(l.startDate).slice(0, 4));
    }
    return Array.from(years).sort(
        /* Classe les années de la plus récente à la plus ancienne. */
        (a, b) => b.localeCompare(a));
}

// Retourne les types de rapport dont le titre correspond à la recherche.
function getMatchingReportTypes(query) {
    const q = normalizeSearchText(query);
    return getEmployeeReportTypes().filter(
        /* Garde les rapports dont le titre contient le texte recherché. */
        (type) => normalizeSearchText(type.label).includes(q));
}

// Affiche le rapport personnel sélectionné avec ses filtres et graphiques.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const employee = pageContext.getEmployee() || pageContext.employee;
    if (!employee) return;

    const allTypes = getEmployeeReportTypes();
    const matchingTypes = getMatchingReportTypes(state.search);
    if (state.search && !matchingTypes.length) {
        content.innerHTML = `
            <div class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                ${renderEmptyState({
                    iconName: 'search',
                    title: t('employeePortal.reports.searchEmptyTitle', { query: state.search }),
                    description: t('employeePortal.reports.searchEmptyDesc'),
                })}
            </div>
        `;
        return;
    }

    if (state.search && !matchingTypes.some(
        /* Vérifie si le type de rapport actif correspond à la recherche. */
        (type) => type.id === state.reportType)) {
        state.reportType = matchingTypes[0].id;
    }

    const report = generateEmployeeReportData(employee.id, state.reportType, {
        startDate: state.startDate,
        endDate: state.endDate,
        month: state.month,
        year: state.year,
    });
    const activeMeta = allTypes.find(
        /* Récupère les métadonnées du rapport personnel affiché. */
        (type) => type.id === state.reportType) || allTypes[0];
    const years = getAvailableYears(employee.id);
    const months = getLocalizedMonths();
    const fullName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
    const companyName = pageContext.settings?.companyName || t('app.name');

    content.innerHTML = `
        <div class="space-y-6">
            <div class="hidden print-only border-b border-slate-300 pb-4">
                <p class="text-xs uppercase tracking-wider text-slate-500">${escapeHtml(companyName)} · ${escapeHtml(fullName)} (${escapeHtml(employee.id)})</p>
                <h1 class="mt-1 text-xl font-bold text-slate-900">${escapeHtml(report.title)}</h1>
                <p class="mt-1 text-xs text-slate-500">${escapeHtml(t('reports.generatedOn', { date: formatDate(getTodayISO()) }))}</p>
            </div>

            <div class="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        ${icon('bar-chart-3', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('employeePortal.reports.heading'))}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="emp-report-print-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('printer', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.printReport'))}</span>
                    </button>
                    <button type="button" id="emp-report-csv-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('download', 'h-4 w-4')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                </div>
            </div>

            <!-- Report Type Selector -->
            <div class="no-print flex flex-wrap gap-2">
                ${matchingTypes.map(
                    /* Construit le bouton de sélection de chaque rapport correspondant. */
                    (type) => `
                    <button type="button" data-emp-report-type="${escapeHtml(type.id)}"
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
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.reports.startDate'))}</label>
                        <input id="emp-rep-start" type="date" value="${escapeHtml(state.startDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.reports.endDate'))}</label>
                        <input id="emp-rep-end" type="date" value="${escapeHtml(state.endDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.reports.month'))}</label>
                        <select id="emp-rep-month" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.reports.allMonths'))}</option>
                            ${months.map(
                                /* Crée une option de filtre pour chaque mois localisé. */
                                (m) => `<option value="${m.value}" ${state.month === m.value ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.reports.year'))}</label>
                        <select id="emp-rep-year" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.reports.allYears'))}</option>
                            ${years.map(
                                /* Crée une option de filtre pour chaque année disponible. */
                                (y) => `<option value="${y}" ${state.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                        </select>
                    </div>
                    <div class="flex items-end">
                        <button type="button" id="emp-rep-reset" class="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            ${escapeHtml(t('common.resetFilters'))}
                        </button>
                    </div>
                </div>
            </section>

            <!-- Summary KPIs -->
            <section class="grid grid-cols-2 gap-4 lg:grid-cols-4">
                ${report.kpis.map(
                    /* Affiche une carte d'indicateur pour le rapport personnel. */
                    (kpi) => `
                    <div class="print-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(kpi.label)}</p>
                        <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(typeof kpi.value === 'number' ? formatNumber(kpi.value) : kpi.value)}</p>
                    </div>
                `).join('')}
            </section>

            <!-- Charts -->
            <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div class="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 class="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(report.chartA.title)}</h3>
                    <div id="emp-rep-chart-a"></div>
                </div>
                <div class="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 class="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(report.chartB.title)}</h3>
                    <div id="emp-rep-chart-b"></div>
                </div>
            </section>

            <!-- Report Table -->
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
                                        /* Construit l'en-tête d'une colonne du rapport. */
                                        (h) => `<th class="whitespace-nowrap px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">${escapeHtml(h)}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                                ${report.rows.map(
                                    /* Construit une ligne des données du rapport. */
                                    (row) => `
                                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                        ${row.map(
                                            /* Formate la valeur de chaque cellule du rapport. */
                                            (cell) => `<td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">${escapeHtml(typeof cell === 'number' ? formatNumber(cell) : cell)}</td>`).join('')}
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    ` : renderEmptyState({
                        iconName: 'bar-chart-3',
                        title: t('employeePortal.reports.emptyTitle'),
                        description: t('employeePortal.reports.emptyDesc'),
                    })}
                </div>
            </section>
        </div>
    `;

    renderDonutChart(document.getElementById('emp-rep-chart-a'), report.chartA.data, {
        centerLabel: t('common.total'),
        emptyMessage: t('employeePortal.reports.emptyPersonalChart'),
    });

    if (state.reportType === 'leaves') {
        renderHorizontalBars(document.getElementById('emp-rep-chart-b'), report.chartB.data, {
            emptyMessage: t('employeePortal.reports.emptyLeaveChart'),
        });
    } else {
        renderBarChart(document.getElementById('emp-rep-chart-b'), report.chartB.data, {
            emptyMessage: t('employeePortal.reports.emptyHoursChart'),
            valueSuffix: report.chartB.unit || '',
        });
    }

    bindEvents(report);
}

// Relie les sélecteurs, filtres, export et impression du rapport personnel.
function bindEvents(report) {
    document.querySelectorAll('[data-emp-report-type]').forEach(
        // Relie chaque bouton au choix du type de rapport correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Sélectionne le rapport choisi puis réaffiche les données.
            () => {
            state.reportType = btn.getAttribute('data-emp-report-type');
            renderPage();
        });
    });

    document.getElementById('emp-rep-start')?.addEventListener('change',
        // Met à jour la date de début des données du rapport.
        (e) => {
        state.startDate = e.target.value;
        renderPage();
    });
    document.getElementById('emp-rep-end')?.addEventListener('change',
        // Met à jour la date de fin des données du rapport.
        (e) => {
        state.endDate = e.target.value;
        renderPage();
    });
    document.getElementById('emp-rep-month')?.addEventListener('change',
        // Filtre les données du rapport sur le mois choisi.
        (e) => {
        state.month = e.target.value;
        renderPage();
    });
    document.getElementById('emp-rep-year')?.addEventListener('change',
        // Filtre les données du rapport sur l'année choisie.
        (e) => {
        state.year = e.target.value;
        renderPage();
    });
    document.getElementById('emp-rep-reset')?.addEventListener('click',
        // Réinitialise les dates et filtres du rapport.
        () => {
        state.startDate = '';
        state.endDate = '';
        state.month = '';
        state.year = '';
        renderPage();
    });

    document.getElementById('emp-report-csv-btn')?.addEventListener('click',
        // Exporte les données du rapport personnel au format CSV.
        () => {
        if (!report.rows.length) {
            toastError(t('reports.noExportToast'));
            return;
        }
        exportReportToCsv(`my-${state.reportType}`, report);
        toastSuccess(t('reports.exportedToast', { title: report.title }));
    });

    document.getElementById('emp-report-print-btn')?.addEventListener('click',
        // Ouvre la boîte d'impression du navigateur pour le rapport.
        () => {
        window.print();
    });
}

initEmployeePage({
    activePage: 'reports',
    titleKey: 'nav.myReports',
    breadcrumbs: [{ labelKey: 'nav.reports' }],
    onSearch:
        // Met à jour le terme de recherche puis réaffiche le rapport.
        (val) => {
        state.search = val;
        renderPage();
    },
    renderContent:
        // Mémorise le contexte employé et affiche son rapport.
        (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
