import { renderDataTable } from '../../components/data-table.js';
import { initEmployeePage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { getLocalizedMonths, t, translateStatus } from '../../i18n/index.js';
import {
    ATTENDANCE_STATUSES,
    DAILY_WORKING_HOURS,
    clockInEmployee,
    clockOutEmployee,
    exportEmployeeAttendanceToCsv,
    getAttendanceWorkSummary,
    getEmployeeAttendance,
    getEmployeeAttendanceSummary,
    getTodayEmployeeAttendance,
} from '../../services/attendance.service.js';
import { formatDate, formatHours, formatHoursClock, formatNumber, formatWorkBalance, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, normalizeSearchText } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

let pageContext = null;

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    dateQuery: '',
    month: '',
    year: '',
    status: '',
    startDate: '',
    endDate: '',
    sortKey: 'date',
    sortDir: 'desc',
    page: 1,
    pageSize: 10,
};

// Retourne les années présentes dans les pointages avec l'année courante.
function getAvailableYears(records) {
    const years = new Set([String(new Date().getFullYear())]);
    for (const r of records) {
        if (r.date && String(r.date).length >= 4) {
            years.add(String(r.date).slice(0, 4));
        }
    }
    return Array.from(years).sort(
        /* Classe les années de la plus récente à la plus ancienne. */
        (a, b) => b.localeCompare(a));
}

// Filtre et trie les pointages personnels selon les critères choisis.
function getFilteredRecords(employeeId) {
    const all = getEmployeeAttendance(employeeId);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter(
        /* Garde les pointages correspondant à la recherche et aux filtres de date et de statut. */
        (rec) => {
        const d = String(rec.date || '');
        if (q && !normalizeSearchText(`${rec.date} ${rec.status} ${translateStatus(rec.status)} ${rec.notes || ''}`).includes(q)) return false;
        if (state.dateQuery && d !== state.dateQuery) return false;
        if (state.month && d.slice(5, 7) !== state.month) return false;
        if (state.year && !d.startsWith(`${state.year}-`)) return false;
        if (state.status && rec.status !== state.status) return false;
        if (state.startDate && d < state.startDate) return false;
        if (state.endDate && d > state.endDate) return false;
        return true;
    });

    filtered.sort(
        /* Compare deux pointages selon la colonne et le sens de tri choisis. */
        (a, b) => {
        const key = state.sortKey;
        let valA = a[key] ?? '';
        let valB = b[key] ?? '';
        if (key === 'workingHours') {
            valA = Number(valA) || 0;
            valB = Number(valB) || 0;
            return state.sortDir === 'asc' ? valA - valB : valB - valA;
        }
        const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
        return state.sortDir === 'asc' ? cmp : -cmp;
    });

    return { all, filtered };
}

// Affiche le pointage du jour et l'action d'arrivée ou de départ disponible.
function renderClockActionBanner(employeeId) {
    const today = getTodayISO();
    const todayRecord = getTodayEmployeeAttendance(employeeId, today);

    if (!todayRecord) {
        return `
            <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div>
                    <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.attendance.todayPrefix', { date: formatDate(today) }))}</p>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.notClockedIn'))}</p>
                </div>
                <button type="button" id="emp-clock-in-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                    ${icon('clock', 'h-4 w-4')}
                    <span>${escapeHtml(t('employeePortal.attendance.clockInNow'))}</span>
                </button>
            </div>
        `;
    }

    const canClockOut = Boolean(todayRecord.checkIn) && !todayRecord.checkOut && todayRecord.status !== 'Absent' && todayRecord.status !== 'On Leave';
    const todayHours = getAttendanceWorkSummary(todayRecord);

    return `
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div class="flex flex-wrap items-center gap-3">
                ${renderStatusBadge(todayRecord.status)}
                <div class="text-xs">
                    <p class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.attendance.todayPrefix', { date: formatDate(today) }))}</p>
                    <p class="mt-0.5 tabular-nums text-slate-500 dark:text-slate-400">
                        ${escapeHtml(t('employeePortal.attendance.checkInLabel'))} <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(todayRecord.checkIn || '—')}</strong>
                        · ${escapeHtml(t('employeePortal.attendance.checkOutLabel'))} <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(todayRecord.checkOut || t('employeePortal.attendance.pendingCheckout'))}</strong>
                        · ${formatHoursClock(todayHours.workingHours)} · ${escapeHtml(formatWorkBalance(todayHours))}
                    </p>
                </div>
            </div>
            ${canClockOut ? `
                <button type="button" id="emp-clock-out-btn" class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700">
                    ${icon('check-circle-2', 'h-4 w-4')}
                    <span>${escapeHtml(t('employeePortal.attendance.clockOut'))}</span>
                </button>
            ` : `
                <span class="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    ${escapeHtml(t('employeePortal.attendance.loggedToday'))}
                </span>
            `}
        </div>
    `;
}

// Affiche les statistiques, filtres et pointages personnels de l'employé.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const employee = pageContext.getEmployee() || pageContext.employee;
    if (!employee) return;

    const { all, filtered } = getFilteredRecords(employee.id);
    const summary = getEmployeeAttendanceSummary(employee.id, filtered);
    const years = getAvailableYears(all);
    const months = getLocalizedMonths();
    const hasFilters = Boolean(state.search || state.dateQuery || state.month || state.year || state.status || state.startDate || state.endDate);

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        ${icon('clock', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('employeePortal.attendance.heading'))}</span>
                </p>
                <button type="button" id="emp-export-att-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    ${icon('download', 'h-4 w-4 text-slate-500')}
                    <span>${escapeHtml(t('common.exportCsv'))}</span>
                </button>
            </div>

            ${renderClockActionBanner(employee.id)}

            <!-- Summary KPIs -->
            <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.presentDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(summary.Present)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.absentDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${formatNumber(summary.Absent)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.lateDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${formatNumber(summary.Late)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.halfDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">${formatNumber(summary['Half-day'])}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.onLeaveDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">${formatNumber(summary['On Leave'] || 0)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.totalHours'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(summary.totalHours)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.kpis.averageHours'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(summary.averageHours)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.dailyTarget'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(DAILY_WORKING_HOURS)}</p>
                </div>
            </div>

            <!-- Filters & Table -->
            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-7 dark:border-slate-800">
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.searchByDate'))}</label>
                        <input id="att-date-query" type="date" value="${escapeHtml(state.dateQuery)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.month'))}</label>
                        <select id="att-month-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.attendance.allMonths'))}</option>
                            ${months.map(
                                /* Crée une option de filtre pour chaque mois localisé. */
                                (m) => `<option value="${m.value}" ${state.month === m.value ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.year'))}</label>
                        <select id="att-year-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.attendance.allYears'))}</option>
                            ${years.map(
                                /* Crée une option de filtre pour chaque année disponible. */
                                (y) => `<option value="${y}" ${state.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.status'))}</label>
                        <select id="att-status-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.attendance.allStatuses'))}</option>
                            ${ATTENDANCE_STATUSES.map(
                                /* Crée une option traduite pour chaque statut de présence. */
                                (s) => `<option value="${escapeHtml(s)}" ${state.status === s ? 'selected' : ''}>${escapeHtml(translateStatus(s))}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.startDate'))}</label>
                        <input id="att-start-date" type="date" value="${escapeHtml(state.startDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.attendance.endDate'))}</label>
                        <input id="att-end-date" type="date" value="${escapeHtml(state.endDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div class="flex items-end">
                        <button type="button" id="att-clear-filters" ${hasFilters ? '' : 'disabled'} class="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            ${escapeHtml(t('common.clearFilters'))}
                        </button>
                    </div>
                </div>

                <div id="emp-att-table-host"></div>
            </section>
        </div>
    `;

    bindEvents(employee, all, filtered);
}

// Relie les commandes de pointage, filtres, export et pagination.
function bindEvents(employee, all, filtered) {
    document.getElementById('emp-clock-in-btn')?.addEventListener('click',
        // Enregistre l'heure d'arrivée et actualise le profil de l'employé.
        () => {
        try {
            const rec = clockInEmployee(employee.id);
            toastSuccess(t('employeePortal.attendance.clockedInToast', { time: rec.checkIn }));
            pageContext.refreshShell();
            renderPage();
        } catch (err) {
            toastError(err.message || t('employeePortal.attendance.unableClockIn'));
        }
    });

    document.getElementById('emp-clock-out-btn')?.addEventListener('click',
        // Enregistre l'heure de départ et actualise le profil de l'employé.
        () => {
        try {
            const rec = clockOutEmployee(employee.id);
            toastSuccess(t('employeePortal.attendance.clockedOutToast', { time: rec.checkOut, hours: formatHours(rec.workingHours) }));
            pageContext.refreshShell();
            renderPage();
        } catch (err) {
            toastError(err.message || t('employeePortal.attendance.unableClockOut'));
        }
    });

    document.getElementById('emp-export-att-btn')?.addEventListener('click',
        // Exporte les pointages filtrés de l'employé au format CSV.
        () => {
        if (!filtered.length) {
            toastError(t('employeePortal.attendance.noExportToast'));
            return;
        }
        exportEmployeeAttendanceToCsv(employee, filtered);
        toastSuccess(t('employeePortal.attendance.exportedToast', { count: filtered.length }));
    });

    document.getElementById('att-date-query')?.addEventListener('change',
        // Filtre les pointages sur la date exacte choisie.
        (e) => {
        state.dateQuery = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-month-filter')?.addEventListener('change',
        // Filtre les pointages sur le mois choisi.
        (e) => {
        state.month = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-year-filter')?.addEventListener('change',
        // Filtre les pointages sur l'année choisie.
        (e) => {
        state.year = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-status-filter')?.addEventListener('change',
        // Filtre les pointages sur le statut choisi.
        (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-start-date')?.addEventListener('change',
        // Définit la date de début de la période filtrée.
        (e) => {
        state.startDate = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-end-date')?.addEventListener('change',
        // Définit la date de fin de la période filtrée.
        (e) => {
        state.endDate = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-clear-filters')?.addEventListener('click',
        // Réinitialise la recherche, les filtres de présence et la pagination.
        () => {
        state.search = '';
        state.dateQuery = '';
        state.month = '';
        state.year = '';
        state.status = '';
        state.startDate = '';
        state.endDate = '';
        state.page = 1;
        setGlobalSearchValue('', { notify: false });
        renderPage();
    });

    const host = document.getElementById('emp-att-table-host');
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'date',
                label: t('employeePortal.attendance.colDate'),
                sortable: true,
                render: /* Formate la date du pointage. */
                    (r) => `<span class="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">${formatDate(r.date)}</span>`,
            },
            {
                key: 'checkIn',
                label: t('employeePortal.attendance.colCheckIn'),
                sortable: true,
                render: /* Affiche l'heure d'arrivée ou un tiret si elle manque. */
                    (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkIn || '—')}</span>`,
            },
            {
                key: 'checkOut',
                label: t('employeePortal.attendance.colCheckOut'),
                sortable: true,
                render: /* Affiche l'heure de départ ou un tiret si elle manque. */
                    (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkOut || '—')}</span>`,
            },
            {
                key: 'workingHours',
                label: t('employeePortal.attendance.colWorkingHours'),
                sortable: true,
                render:
                    // Calcule et affiche les heures travaillées et leur bilan journalier.
                    (r) => {
                    const workSummary = getAttendanceWorkSummary(r);
                    return `<div class="flex flex-col"><span class="tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">${formatHoursClock(workSummary.workingHours)}</span><span class="text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(formatWorkBalance(workSummary))}</span></div>`;
                },
            },
            {
                key: 'status',
                label: t('employeePortal.attendance.colStatus'),
                sortable: true,
                render: /* Affiche le statut du pointage sous forme de badge. */
                    (r) => renderStatusBadge(r.status),
            },
            {
                key: 'notes',
                label: t('employeePortal.attendance.colNotes'),
                render: /* Affiche les notes du pointage ou un tiret si elles manquent. */
                    (r) => `<span class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(r.notes || '—')}</span>`,
            },
        ],
        rows: pageRows,
        sortKey: state.sortKey,
        sortDir: state.sortDir,
        page: state.page,
        pageSize: state.pageSize,
        totalItems: filtered.length,
        onSort:
            // Change le sens du tri ou sélectionne une autre colonne.
            (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'desc';
            }
            renderPage();
        },
        onPageChange:
            // Affiche la page de pointages choisie.
            (next) => {
            state.page = next;
            renderPage();
        },
        onPageSizeChange:
            // Applique la taille de page choisie et revient au début.
            (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderPage();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'clock',
            title: all.length === 0 ? t('employeePortal.attendance.emptyTitle') : t('employeePortal.attendance.emptyFilteredTitle'),
            description: all.length === 0
                ? t('employeePortal.attendance.emptyDesc')
                : t('employeePortal.attendance.emptyFilteredDesc'),
        },
    });
}

initEmployeePage({
    activePage: 'attendance',
    titleKey: 'nav.myAttendance',
    breadcrumbs: [{ labelKey: 'nav.attendance' }],
    onSearch:
        // Applique la recherche globale puis revient à la première page.
        (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent:
        // Mémorise le contexte employé et affiche ses pointages.
        (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
