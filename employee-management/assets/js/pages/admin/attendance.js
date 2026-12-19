import { renderDataTable, renderEmptyState } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import {
    ATTENDANCE_STATUSES,
    createAttendance,
    deleteAttendance,
    exportAttendanceToCsv,
    getAttendanceEnriched,
    getDailyAttendanceSummary,
    getMonthlyAttendanceSummary,
    updateAttendance,
} from '../../services/attendance.service.js';
import { getEmployeesEnriched } from '../../services/employee.service.js';
import { formatDate, formatHours, formatMonthYear, renderStatusBadge } from '../../utils/formatters.js';
import { calculateWorkingHours, escapeHtml, getMonthISO, getTodayISO, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

const state = {
    viewTab: 'records', // 'records' | 'monthly'
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    employeeId: '',
    date: '',
    month: getMonthISO(),
    status: '',
    sortKey: 'date',
    sortDir: 'desc',
    page: 1,
    pageSize: 10,
};

function openAttendanceModal(record = null) {
    const isEdit = Boolean(record);
    const employees = getEmployeesEnriched();
    const data = record || {
        employeeId: employees[0]?.id || '',
        date: state.date || getTodayISO(),
        checkIn: '09:00',
        checkOut: '17:30',
        status: 'Present',
        notes: '',
    };

    const bodyHtml = `
        <form id="attendance-form" novalidate class="space-y-4">
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Employee <span class="text-rose-500">*</span></label>
                <select name="employeeId" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <option value="">Select employee</option>
                    ${employees.map((e) => `<option value="${escapeHtml(e.id)}" ${data.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.fullName)} (${escapeHtml(e.id)})</option>`).join('')}
                </select>
                <p data-error-for="employeeId" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Date <span class="text-rose-500">*</span></label>
                    <input name="date" type="date" required value="${escapeHtml(data.date)}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="date" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Status <span class="text-rose-500">*</span></label>
                    <select name="status" id="att-status-select" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        ${ATTENDANCE_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${data.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                    </select>
                    <p data-error-for="status" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Check-in time</label>
                    <input name="checkIn" id="att-checkin" type="time" value="${escapeHtml(data.checkIn)}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkIn" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Check-out time</label>
                    <input name="checkOut" id="att-checkout" type="time" value="${escapeHtml(data.checkOut)}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkOut" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Calculated Hours</label>
                    <div id="att-hours-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        ${formatHours(data.status === 'Absent' ? 0 : calculateWorkingHours(data.checkIn, data.checkOut))}
                    </div>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Notes (optional)</label>
                <textarea name="notes" rows="2" placeholder="Optional remarks..." class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">${escapeHtml(data.notes || '')}</textarea>
            </div>
        </form>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
        <button type="submit" form="attendance-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${isEdit ? 'Save changes' : 'Record attendance'}</button>
    `;

    openModal({
        title: isEdit ? `Edit Attendance · ${record.id}` : 'Record Attendance',
        subtitle: 'Only one attendance entry per employee per date is permitted.',
        size: 'md',
        bodyHtml,
        footerHtml,
        onMount: (root) => {
            const form = root.querySelector('#attendance-form');
            const statusSelect = root.querySelector('#att-status-select');
            const checkInInput = root.querySelector('#att-checkin');
            const checkOutInput = root.querySelector('#att-checkout');
            const hoursPreview = root.querySelector('#att-hours-preview');

            const syncTimeInputs = () => {
                const isAbsent = statusSelect.value === 'Absent';
                checkInInput.disabled = isAbsent;
                checkOutInput.disabled = isAbsent;
                const hours = isAbsent ? 0 : calculateWorkingHours(checkInInput.value, checkOutInput.value);
                hoursPreview.textContent = formatHours(hours);
            };

            syncTimeInputs();
            statusSelect?.addEventListener('change', syncTimeInputs);
            checkInInput?.addEventListener('input', syncTimeInputs);
            checkOutInput?.addEventListener('input', syncTimeInputs);

            form?.addEventListener('submit', (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                const payload = {
                    employeeId: fd.get('employeeId'),
                    date: fd.get('date'),
                    status: fd.get('status'),
                    checkIn: fd.get('checkIn'),
                    checkOut: fd.get('checkOut'),
                    notes: fd.get('notes'),
                };

                try {
                    if (isEdit) {
                        updateAttendance(record.id, payload);
                        toastSuccess('Attendance record updated.');
                    } else {
                        createAttendance(payload);
                        toastSuccess('Attendance recorded.');
                    }
                    closeModal();
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || 'Could not save attendance.');
                }
            });
        },
    });
}

// Filters attendance records by employee, status, date, and month.
function getFilteredRecords() {
    const all = getAttendanceEnriched();
    const q = normalizeSearchText(state.search);
    const filtered = all.filter((rec) => {
        if (q && !normalizeSearchText(`${rec.employeeName} ${rec.status}`).includes(q)) return false;
        if (state.employeeId && rec.employeeId !== state.employeeId) return false;
        if (state.date && rec.date !== state.date) return false;
        if (!state.date && state.month && !String(rec.date).startsWith(state.month)) return false;
        if (state.status && rec.status !== state.status) return false;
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

// Renders the attendance dashboard and the active record view.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const employees = getEmployeesEnriched();
    const summaryDate = state.date || getTodayISO();
    const daily = getDailyAttendanceSummary(summaryDate);
    const monthly = getMonthlyAttendanceSummary(state.month || getMonthISO());
    const { all, filtered } = getFilteredRecords();

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('clock', 'h-5 w-5')}
                    </span>
                    <span>Attendance overview</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="export-att-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>Export CSV</span>
                    </button>
                    <button type="button" id="add-att-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('plus', 'h-4 w-4')}
                        <span>Record Attendance</span>
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Present (${formatDate(summaryDate)})</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${daily.Present}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Late</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${daily.Late}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Half-day</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">${daily['Half-day']}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Absent</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${daily.Absent}</p>
                </div>
                <div class="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Month Hours (${escapeHtml(formatMonthYear(monthly.totals.month))})</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(monthly.totals.totalHours)}</p>
                </div>
            </div>

            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <div class="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        <button type="button" data-att-tab="records" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'records' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            Attendance Log
                        </button>
                        <button type="button" data-att-tab="monthly" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'monthly' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            Monthly Summary
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        <select id="att-emp-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Employees</option>
                            ${employees.map((e) => `<option value="${escapeHtml(e.id)}" ${state.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.fullName)}</option>`).join('')}
                        </select>

                        <input id="att-month-filter" type="month" value="${escapeHtml(state.month)}" title="Filter by month" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">

                        <input id="att-date-filter" type="date" value="${escapeHtml(state.date)}" title="Filter by exact date" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">

                        <select id="att-status-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Statuses</option>
                            ${ATTENDANCE_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${state.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>

                        ${(state.employeeId || state.date || state.status || state.search) ? `
                            <button type="button" id="att-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">Reset</button>
                        ` : ''}
                    </div>
                </div>

                <div id="att-body-host"></div>
            </section>
        </div>
    `;

    bindEvents(all, filtered, monthly);
}

// Binds attendance filters, table actions, and monthly summary rendering.
function bindEvents(all, filtered, monthly) {
    document.getElementById('add-att-btn')?.addEventListener('click', () => openAttendanceModal());

    document.getElementById('export-att-btn')?.addEventListener('click', () => {
        if (!filtered.length) {
            toastError('No attendance records match the current filters.');
            return;
        }
        exportAttendanceToCsv(filtered);
        toastSuccess(`Exported ${filtered.length} attendance record(s).`);
    });

    document.querySelectorAll('[data-att-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.viewTab = btn.getAttribute('data-att-tab');
            renderPage();
        });
    });

    document.getElementById('att-emp-filter')?.addEventListener('change', (e) => {
        state.employeeId = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-month-filter')?.addEventListener('change', (e) => {
        state.month = e.target.value;
        state.date = '';
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-date-filter')?.addEventListener('change', (e) => {
        state.date = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-status-filter')?.addEventListener('change', (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-clear-filters')?.addEventListener('click', () => {
        state.employeeId = '';
        state.date = '';
        state.status = '';
        state.month = getMonthISO();
        state.search = '';
        setGlobalSearchValue('', { notify: false });
        state.page = 1;
        renderPage();
    });

    const host = document.getElementById('att-body-host');
    if (!host) return;

    if (state.viewTab === 'monthly') {
        const q = normalizeSearchText(state.search);
        const rows = monthly.byEmployee.filter((r) => {
            if (state.employeeId && r.employeeId !== state.employeeId) return false;
            if (!q) return true;

            const statuses = ['Present', 'Late', 'Half-day', 'Absent']
                .filter((status) => Number(r[status]) > 0)
                .join(' ');
            return normalizeSearchText(`${r.employeeName} ${statuses}`).includes(q);
        });
        if (!rows.length) {
            host.innerHTML = renderEmptyState({
                iconName: state.search ? 'search' : 'clock',
                title: state.search
                    ? `Aucun résultat pour « ${state.search} »`
                    : 'No monthly attendance data',
                description: state.search
                    ? 'Essayez un autre terme de recherche.'
                    : `No attendance records found for ${formatMonthYear(monthly.totals.month)}.`,
            });
            return;
        }
        host.innerHTML = `
            <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                    <thead class="bg-slate-50/80 dark:bg-slate-800/50">
                        <tr class="text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th class="px-4 py-3">Employee</th>
                            <th class="px-4 py-3">Days Logged</th>
                            <th class="px-4 py-3">Present</th>
                            <th class="px-4 py-3">Late</th>
                            <th class="px-4 py-3">Half-day</th>
                            <th class="px-4 py-3">Absent</th>
                            <th class="px-4 py-3 text-right">Total Hours</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                        ${rows.map((r) => `
                            <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td class="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(r.employeeName)} <span class="font-mono text-xs font-normal text-slate-400">(${escapeHtml(r.employeeId)})</span></td>
                                <td class="px-4 py-3 tabular-nums">${r.daysLogged}</td>
                                <td class="px-4 py-3 tabular-nums text-emerald-600 dark:text-emerald-400">${r.Present}</td>
                                <td class="px-4 py-3 tabular-nums text-amber-600 dark:text-amber-400">${r.Late}</td>
                                <td class="px-4 py-3 tabular-nums text-blue-600 dark:text-blue-400">${r['Half-day']}</td>
                                <td class="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">${r.Absent}</td>
                                <td class="px-4 py-3 text-right font-semibold tabular-nums">${formatHours(r.totalHours)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        return;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'id',
                label: 'ID',
                sortable: true,
                render: (r) => `<span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(r.id)}</span>`,
            },
            {
                key: 'employeeName',
                label: 'Employee',
                sortable: true,
                render: (r) => `
                    <div class="flex items-center gap-2.5">
                        ${renderAvatar({ firstName: r.firstName, lastName: r.lastName, photo: r.employeePhoto }, 'h-8 w-8 text-xs')}
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(r.employeeName)}</p>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(r.departmentName)}</p>
                        </div>
                    </div>
                `,
            },
            {
                key: 'date',
                label: 'Date',
                sortable: true,
                render: (r) => `<span class="tabular-nums text-xs font-medium">${formatDate(r.date)}</span>`,
            },
            {
                key: 'checkIn',
                label: 'Check-in',
                render: (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkIn || '—')}</span>`,
            },
            {
                key: 'checkOut',
                label: 'Check-out',
                render: (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkOut || '—')}</span>`,
            },
            {
                key: 'workingHours',
                label: 'Hours',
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
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (r) => `
                    <div class="inline-flex items-center gap-1">
                        <button type="button" data-att-edit="${escapeHtml(r.id)}" title="Edit record" class="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('pencil', 'h-4 w-4')}
                        </button>
                        <button type="button" data-att-delete="${escapeHtml(r.id)}" title="Delete record" class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
                            ${icon('trash-2', 'h-4 w-4')}
                        </button>
                    </div>
                `,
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
            title: state.search
                ? `Aucun résultat pour « ${state.search} »`
                : all.length === 0 ? 'No attendance records yet' : 'No matching attendance records',
            description: state.search
                ? 'Essayez un autre terme de recherche.'
                : all.length === 0
                ? 'Record daily attendance for your workforce to calculate working hours.'
                : 'Try changing the month, date, employee, or status filter.',
        },
    });

    const recordMap = new Map(all.map((r) => [r.id, r]));

    host.querySelectorAll('[data-att-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const rec = recordMap.get(btn.getAttribute('data-att-edit'));
            if (rec) openAttendanceModal(rec);
        });
    });

    host.querySelectorAll('[data-att-delete]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const rec = recordMap.get(btn.getAttribute('data-att-delete'));
            if (!rec) return;
            const confirmed = await confirmDialog({
                title: 'Delete Attendance Record',
                message: `Delete attendance ${rec.id} for ${rec.employeeName} on ${formatDate(rec.date)}?`,
                confirmLabel: 'Delete',
                variant: 'danger',
            });
            if (!confirmed) return;

            try {
                deleteAttendance(rec.id);
                toastSuccess(`Deleted attendance ${rec.id}.`);
                renderPage();
            } catch (err) {
                toastError(err.message);
            }
        });
    });
}

// Applies a topbar search to attendance records by employee or status.
function handleGlobalSearch(value) {
    state.search = value;
    state.page = 1;
    renderPage();
}

initAdminPage({
    activePage: 'attendance',
    title: 'Attendance',
    breadcrumbs: [{ label: 'Attendance' }],
    onSearch: handleGlobalSearch,
    renderContent: () => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('action') === 'new') {
            renderPage();
            openAttendanceModal();
            return;
        }
        renderPage();
    },
});
