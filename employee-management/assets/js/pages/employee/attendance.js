import { renderDataTable } from '../../components/data-table.js';
import { initEmployeePage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import {
    ATTENDANCE_STATUSES,
    clockInEmployee,
    clockOutEmployee,
    exportEmployeeAttendanceToCsv,
    getEmployeeAttendance,
    getEmployeeAttendanceSummary,
    getTodayEmployeeAttendance,
} from '../../services/attendance.service.js';
import { formatDate, formatHours, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, normalizeSearchText } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

let pageContext = null;

const MONTHS = [
    { value: '01', label: 'January' },
    { value: '02', label: 'February' },
    { value: '03', label: 'March' },
    { value: '04', label: 'April' },
    { value: '05', label: 'May' },
    { value: '06', label: 'June' },
    { value: '07', label: 'July' },
    { value: '08', label: 'August' },
    { value: '09', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
];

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

function getAvailableYears(records) {
    const years = new Set([String(new Date().getFullYear())]);
    for (const r of records) {
        if (r.date && String(r.date).length >= 4) {
            years.add(String(r.date).slice(0, 4));
        }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
}

function getFilteredRecords(employeeId) {
    const all = getEmployeeAttendance(employeeId);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter((rec) => {
        const d = String(rec.date || '');
        if (q && !normalizeSearchText(`${rec.date} ${rec.status} ${rec.notes || ''}`).includes(q)) return false;
        if (state.dateQuery && d !== state.dateQuery) return false;
        if (state.month && d.slice(5, 7) !== state.month) return false;
        if (state.year && !d.startsWith(`${state.year}-`)) return false;
        if (state.status && rec.status !== state.status) return false;
        if (state.startDate && d < state.startDate) return false;
        if (state.endDate && d > state.endDate) return false;
        return true;
    });

    filtered.sort((a, b) => {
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

function renderClockActionBanner(employeeId) {
    const today = getTodayISO();
    const todayRecord = getTodayEmployeeAttendance(employeeId, today);

    if (!todayRecord) {
        return `
            <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div>
                    <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">Today · ${formatDate(today)}</p>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">You have not clocked in today yet.</p>
                </div>
                <button type="button" id="emp-clock-in-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                    ${icon('clock', 'h-4 w-4')}
                    <span>Clock In Now</span>
                </button>
            </div>
        `;
    }

    const canClockOut = Boolean(todayRecord.checkIn) && !todayRecord.checkOut && todayRecord.status !== 'Absent' && todayRecord.status !== 'On Leave';

    return `
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div class="flex flex-wrap items-center gap-3">
                ${renderStatusBadge(todayRecord.status)}
                <div class="text-xs">
                    <p class="font-semibold text-slate-900 dark:text-slate-100">Today · ${formatDate(today)}</p>
                    <p class="mt-0.5 tabular-nums text-slate-500 dark:text-slate-400">
                        Check-in: <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(todayRecord.checkIn || '—')}</strong>
                        · Check-out: <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(todayRecord.checkOut || 'Pending')}</strong>
                        ${todayRecord.workingHours ? ` · ${formatHours(todayRecord.workingHours)}` : ''}
                    </p>
                </div>
            </div>
            ${canClockOut ? `
                <button type="button" id="emp-clock-out-btn" class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700">
                    ${icon('check-circle-2', 'h-4 w-4')}
                    <span>Clock Out</span>
                </button>
            ` : `
                <span class="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Attendance logged for today
                </span>
            `}
        </div>
    `;
}

function renderPage() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const employee = pageContext.getEmployee() || pageContext.employee;
    if (!employee) return;

    const { all, filtered } = getFilteredRecords(employee.id);
    const summary = getEmployeeAttendanceSummary(employee.id, filtered);
    const years = getAvailableYears(all);
    const hasFilters = Boolean(state.search || state.dateQuery || state.month || state.year || state.status || state.startDate || state.endDate);

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        ${icon('clock', 'h-5 w-5')}
                    </span>
                    <span>My attendance</span>
                </p>
                <button type="button" id="emp-export-att-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    ${icon('download', 'h-4 w-4 text-slate-500')}
                    <span>Export CSV</span>
                </button>
            </div>

            ${renderClockActionBanner(employee.id)}

            <!-- Summary KPIs -->
            <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Present Days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${summary.Present}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Absent Days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${summary.Absent}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Late Days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${summary.Late}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Half-days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">${summary['Half-day']}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">On Leave Days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">${summary['On Leave'] || 0}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total Working Hours</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(summary.totalHours)}</p>
                </div>
            </div>

            <!-- Filters & Table -->
            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-7 dark:border-slate-800">
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Search by date</label>
                        <input id="att-date-query" type="date" value="${escapeHtml(state.dateQuery)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Month</label>
                        <select id="att-month-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Months</option>
                            ${MONTHS.map((m) => `<option value="${m.value}" ${state.month === m.value ? 'selected' : ''}>${m.label}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Year</label>
                        <select id="att-year-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Years</option>
                            ${years.map((y) => `<option value="${y}" ${state.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Status</label>
                        <select id="att-status-filter" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Statuses</option>
                            ${ATTENDANCE_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${state.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Start date</label>
                        <input id="att-start-date" type="date" value="${escapeHtml(state.startDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div>
                        <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">End date</label>
                        <input id="att-end-date" type="date" value="${escapeHtml(state.endDate)}" class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    </div>
                    <div class="flex items-end">
                        <button type="button" id="att-clear-filters" ${hasFilters ? '' : 'disabled'} class="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            Clear Filters
                        </button>
                    </div>
                </div>

                <div id="emp-att-table-host"></div>
            </section>
        </div>
    `;

    bindEvents(employee, all, filtered);
}

function bindEvents(employee, all, filtered) {
    document.getElementById('emp-clock-in-btn')?.addEventListener('click', () => {
        try {
            const rec = clockInEmployee(employee.id);
            toastSuccess(`Clocked in at ${rec.checkIn}.`);
            pageContext.refreshShell();
            renderPage();
        } catch (err) {
            toastError(err.message || 'Unable to clock in.');
        }
    });

    document.getElementById('emp-clock-out-btn')?.addEventListener('click', () => {
        try {
            const rec = clockOutEmployee(employee.id);
            toastSuccess(`Clocked out at ${rec.checkOut} (${formatHours(rec.workingHours)}).`);
            pageContext.refreshShell();
            renderPage();
        } catch (err) {
            toastError(err.message || 'Unable to clock out.');
        }
    });

    document.getElementById('emp-export-att-btn')?.addEventListener('click', () => {
        if (!filtered.length) {
            toastError('No attendance records match your filters.');
            return;
        }
        exportEmployeeAttendanceToCsv(employee, filtered);
        toastSuccess(`Exported ${filtered.length} personal attendance record(s).`);
    });

    document.getElementById('att-date-query')?.addEventListener('change', (e) => {
        state.dateQuery = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-month-filter')?.addEventListener('change', (e) => {
        state.month = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-year-filter')?.addEventListener('change', (e) => {
        state.year = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-status-filter')?.addEventListener('change', (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-start-date')?.addEventListener('change', (e) => {
        state.startDate = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-end-date')?.addEventListener('change', (e) => {
        state.endDate = e.target.value;
        state.page = 1;
        renderPage();
    });
    document.getElementById('att-clear-filters')?.addEventListener('click', () => {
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
                label: 'Date',
                sortable: true,
                render: (r) => `<span class="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">${formatDate(r.date)}</span>`,
            },
            {
                key: 'checkIn',
                label: 'Check In',
                sortable: true,
                render: (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkIn || '—')}</span>`,
            },
            {
                key: 'checkOut',
                label: 'Check Out',
                sortable: true,
                render: (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkOut || '—')}</span>`,
            },
            {
                key: 'workingHours',
                label: 'Working Hours',
                sortable: true,
                render: (r) => `<span class="tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">${formatHours(r.workingHours)}</span>`,
            },
            {
                key: 'status',
                label: 'Status',
                sortable: true,
                render: (r) => renderStatusBadge(r.status),
            },
            {
                key: 'notes',
                label: 'Notes',
                render: (r) => `<span class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(r.notes || '—')}</span>`,
            },
        ],
        rows: pageRows,
        sortKey: state.sortKey,
        sortDir: state.sortDir,
        page: state.page,
        pageSize: state.pageSize,
        totalItems: filtered.length,
        onSort: (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'desc';
            }
            renderPage();
        },
        onPageChange: (next) => {
            state.page = next;
            renderPage();
        },
        onPageSizeChange: (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderPage();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'clock',
            title: all.length === 0 ? 'No attendance records yet' : 'No matching attendance records',
            description: all.length === 0
                ? 'Clock in above or wait for HR to log your daily attendance.'
                : 'Try clearing or adjusting your date, month, year, or status filters.',
        },
    });
}

initEmployeePage({
    activePage: 'attendance',
    title: 'My Attendance',
    breadcrumbs: [{ label: 'Attendance' }],
    onSearch: (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent: (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
