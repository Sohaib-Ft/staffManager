import { renderDataTable, renderEmptyState } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import {
    ATTENDANCE_STATUSES,
    bulkUpdateDailyAttendance,
    deleteAttendance,
    exportAttendanceToCsv,
    getDailyAttendanceRecords,
    getDailyAttendanceSummary,
    getEligibleEmployeesForDate,
    getMonthlyAttendanceSummary,
    initializeDailyAttendance,
    isValidISODate,
    updateAttendance,
} from '../../services/attendance.service.js';
import { getAllDepartments } from '../../services/department.service.js';
import { formatDate, formatHours, formatMonthYear, renderStatusBadge } from '../../utils/formatters.js';
import { addDaysISO, calculateWorkingHours, escapeHtml, getMonthISO, getTodayISO, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

const state = {
    viewTab: 'daily', // 'daily' | 'monthly'
    selectedDate: getTodayISO(),
    month: getMonthISO(),
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    departmentId: '',
    status: '',
    sortKey: 'employeeId',
    sortDir: 'asc',
    page: 1,
    pageSize: 25,
    selectedEmployeeIds: new Set(),
    lastInitInfo: null,
};

function syncDailyInitialization() {
    if (!isValidISODate(state.selectedDate)) {
        state.selectedDate = getTodayISO();
    }
    state.lastInitInfo = initializeDailyAttendance(state.selectedDate);
}

function setSelectedDate(nextDate) {
    if (!isValidISODate(nextDate)) {
        toastError('Please select a valid date.');
        return;
    }
    state.selectedDate = nextDate;
    state.selectedEmployeeIds.clear();
    state.page = 1;
    syncDailyInitialization();
    renderPage();
}

function openEditAttendanceModal(record) {
    if (!record) return;

    const bodyHtml = `
        <form id="attendance-edit-form" novalidate class="space-y-4">
            <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div class="flex items-center gap-3">
                    ${renderAvatar({ firstName: record.firstName, lastName: record.lastName, photo: record.employeePhoto }, 'h-10 w-10 text-xs')}
                    <div>
                        <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(record.employeeName)}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(record.jobTitle)} · ${escapeHtml(record.departmentName)} · <span class="font-mono">${escapeHtml(record.employeeId)}</span></p>
                    </div>
                </div>
                <span class="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                    ${formatDate(record.date)}
                </span>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Attendance Status <span class="text-rose-500">*</span></label>
                    <select name="status" id="att-edit-status" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        ${ATTENDANCE_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${record.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                    </select>
                    <p data-error-for="status" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Calculated Working Hours</label>
                    <div id="att-edit-hours-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        ${formatHours(record.status === 'Absent' ? 0 : calculateWorkingHours(record.checkIn, record.checkOut))}
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Check-in time</label>
                    <input name="checkIn" id="att-edit-checkin" type="time" value="${escapeHtml(record.checkIn || '')}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkIn" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Check-out time</label>
                    <input name="checkOut" id="att-edit-checkout" type="time" value="${escapeHtml(record.checkOut || '')}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkOut" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Notes (optional)</label>
                <textarea name="notes" rows="2" placeholder="Optional remarks (e.g., transit delay, medical appointment)..." class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">${escapeHtml(record.notes || '')}</textarea>
            </div>
        </form>
    `;

    openModal({
        title: `Edit Attendance · ${record.id}`,
        subtitle: `Updates ${record.employeeName}'s record for ${formatDate(record.date)}.`,
        size: 'md',
        bodyHtml,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
            <button type="submit" form="attendance-edit-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Save changes</button>
        `,
        onMount: (root) => {
            const form = root.querySelector('#attendance-edit-form');
            const statusSelect = root.querySelector('#att-edit-status');
            const checkInInput = root.querySelector('#att-edit-checkin');
            const checkOutInput = root.querySelector('#att-edit-checkout');
            const hoursPreview = root.querySelector('#att-edit-hours-preview');

            const syncTimes = () => {
                const isNonWorking = statusSelect.value === 'Absent' || statusSelect.value === 'On Leave';
                checkInInput.disabled = isNonWorking;
                checkOutInput.disabled = isNonWorking;
                const hrs = isNonWorking ? 0 : calculateWorkingHours(checkInInput.value, checkOutInput.value);
                hoursPreview.textContent = formatHours(hrs);
            };

            syncTimes();
            statusSelect?.addEventListener('change', syncTimes);
            checkInInput?.addEventListener('input', syncTimes);
            checkOutInput?.addEventListener('input', syncTimes);

            form?.addEventListener('submit', (e) => {
                e.preventDefault();
                applyFormErrors(form, {});
                const fd = new FormData(form);
                try {
                    updateAttendance(record.id, {
                        employeeId: record.employeeId,
                        date: record.date,
                        status: fd.get('status'),
                        checkIn: fd.get('checkIn'),
                        checkOut: fd.get('checkOut'),
                        notes: fd.get('notes'),
                    });
                    closeModal();
                    toastSuccess(`Updated ${record.employeeName}'s attendance to ${fd.get('status')}.`);
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || 'Unable to update attendance.');
                }
            });
        },
    });
}

function openMarkAllAbsentModal(eligibleCount) {
    openModal({
        title: 'Mark All Absent',
        subtitle: `Applies to ${eligibleCount} eligible employee(s) on ${formatDate(state.selectedDate)}.`,
        size: 'sm',
        bodyHtml: `
            <form id="mark-all-absent-form" class="space-y-4">
                <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    All eligible employees on <strong>${formatDate(state.selectedDate)}</strong> will be marked as <strong>Absent</strong>. Existing check-in and check-out times are preserved unless you opt to clear them below.
                </p>
                <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <input id="clear-times-checkbox" type="checkbox" class="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500">
                    <span>Also clear existing check-in, check-out, and working hours for this date</span>
                </label>
            </form>
        `,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
            <button type="submit" form="mark-all-absent-form" class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">Confirm Mark All Absent</button>
        `,
        onMount: (root) => {
            root.querySelector('#mark-all-absent-form')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const clearTimes = Boolean(root.querySelector('#clear-times-checkbox')?.checked);
                const eligibleIds = getEligibleEmployeesForDate(state.selectedDate).map((emp) => emp.id);
                try {
                    const res = bulkUpdateDailyAttendance(state.selectedDate, eligibleIds, 'Absent', { clearTimes });
                    closeModal();
                    state.selectedEmployeeIds.clear();
                    const suffix = res.skippedOnLeaveCount ? ` (${res.skippedOnLeaveCount} On Leave preserved)` : '';
                    toastSuccess(`Marked ${res.updatedCount} employee(s) as Absent for ${formatDate(state.selectedDate)}${suffix}.`);
                    renderPage();
                } catch (err) {
                    toastError(err.message || 'Bulk update failed.');
                }
            });
        },
    });
}

function getFilteredDailyRows() {
    const all = getDailyAttendanceRecords(state.selectedDate);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter((rec) => {
        if (q) {
            const haystack = normalizeSearchText(`${rec.employeeId} ${rec.employeeName} ${rec.departmentName} ${rec.jobTitle} ${rec.status}`);
            if (!haystack.includes(q)) return false;
        }
        if (state.departmentId && rec.departmentId !== state.departmentId) return false;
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

function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const departments = getAllDepartments();
    const daily = getDailyAttendanceSummary(state.selectedDate);
    const monthly = getMonthlyAttendanceSummary(state.month || getMonthISO());
    const { all, filtered } = getFilteredDailyRows();
    const eligibleEmployees = getEligibleEmployeesForDate(state.selectedDate);
    const isToday = state.selectedDate === getTodayISO();

    const initParts = [];
    if (state.lastInitInfo?.absentCreatedCount > 0) {
        initParts.push(`${state.lastInitInfo.absentCreatedCount} Absent`);
    }
    if (state.lastInitInfo?.onLeaveCreatedCount > 0) {
        initParts.push(`${state.lastInitInfo.onLeaveCreatedCount} On Leave`);
    }
    const initBadge = state.lastInitInfo
        ? (initParts.length > 0
            ? `Initialized ${initParts.join(', ')}`
            : (state.lastInitInfo.upgradedCount > 0
                ? `Updated ${state.lastInitInfo.upgradedCount} record(s) to On Leave`
                : `${daily.totalEmployees} employee(s) ready`))
        : '';

    const selectedCount = state.selectedEmployeeIds.size;

    content.innerHTML = `
        <div class="space-y-6">
            <!-- Header & Date Navigation -->
            <div class="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                    <p class="inline-flex items-center gap-3 px-1 py-1 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                        <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                            ${icon('clock', 'h-5 w-5')}
                        </span>
                        <span>Attendance Management</span>
                    </p>
                    <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Manage daily employee attendance and absences · <strong class="text-slate-700 dark:text-slate-200">${formatDate(state.selectedDate)}</strong>
                        ${initBadge ? `<span class="ml-2 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">${escapeHtml(initBadge)}</span>` : ''}
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <div class="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                        <button type="button" id="att-prev-day" title="Previous day" class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('chevron-left', 'h-4 w-4')}
                            <span class="hidden sm:inline">Prev</span>
                        </button>
                        <input id="att-date-picker" type="date" value="${escapeHtml(state.selectedDate)}" aria-label="Select attendance date" class="h-8 border-0 bg-transparent px-2 text-xs font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100">
                        <button type="button" id="att-next-day" title="Next day" class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                            <span class="hidden sm:inline">Next</span>
                            ${icon('chevron-right', 'h-4 w-4')}
                        </button>
                    </div>

                    <button type="button" id="att-today-btn" ${isToday ? 'disabled' : ''} class="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        Today
                    </button>

                    <button type="button" id="export-att-btn" class="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>Export CSV</span>
                    </button>
                </div>
            </div>

            <!-- 7 Daily KPI Cards -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total Employees</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${daily.totalEmployees}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Present</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${daily.Present}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Absent</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${daily.Absent}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Late</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${daily.Late}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Half-day</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">${daily['Half-day']}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">On Leave</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">${daily['On Leave']}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Not Marked</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-700 dark:text-slate-300">${daily.notMarked}</p>
                </article>
            </section>

            <!-- Main Attendance Card -->
            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <!-- Tabs & Bulk Actions -->
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <div class="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        <button type="button" data-att-tab="daily" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'daily' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            Daily Attendance
                        </button>
                        <button type="button" data-att-tab="monthly" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'monthly' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            Monthly Summary
                        </button>
                    </div>

                    ${state.viewTab === 'daily' ? `
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" id="mark-all-present-btn" ${eligibleEmployees.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                                ${icon('check-circle-2', 'h-3.5 w-3.5')}
                                <span>Mark All Present</span>
                            </button>
                            <button type="button" id="mark-all-absent-btn" ${eligibleEmployees.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950">
                                ${icon('user-x', 'h-3.5 w-3.5')}
                                <span>Mark All Absent</span>
                            </button>
                        </div>
                    ` : `
                        <div class="flex items-center gap-2">
                            <label class="text-xs font-medium text-slate-500 dark:text-slate-400">Month:</label>
                            <input id="att-month-filter" type="month" value="${escapeHtml(state.month)}" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        </div>
                    `}
                </div>

                ${state.viewTab === 'daily' ? `
                    <!-- Filter Bar -->
                    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                        <div class="flex flex-wrap items-center gap-1.5">
                            ${[
                                { value: '', label: 'All Employees', count: all.length },
                                { value: 'Present', label: 'Present', count: daily.Present },
                                { value: 'Absent', label: 'Absent', count: daily.Absent },
                                { value: 'Late', label: 'Late', count: daily.Late },
                                { value: 'Half-day', label: 'Half-day', count: daily['Half-day'] },
                                { value: 'On Leave', label: 'On Leave', count: daily['On Leave'] },
                            ].map((pill) => `
                                <button type="button" data-status-pill="${escapeHtml(pill.value)}"
                                    class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                        state.status === pill.value
                                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }">
                                    <span>${escapeHtml(pill.label)}</span>
                                    <span class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-200">${pill.count}</span>
                                </button>
                            `).join('')}
                        </div>

                        <div class="flex flex-wrap items-center gap-2.5">


                            <select id="att-dept-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                <option value="">All Departments</option>
                                ${departments.map((d) => `<option value="${escapeHtml(d.id)}" ${state.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                            </select>

                            ${(state.search || state.departmentId || state.status) ? `
                                <button type="button" id="att-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">Reset</button>
                            ` : ''}
                        </div>
                    </div>

                    ${selectedCount > 0 ? `
                        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/40">
                            <div class="flex flex-wrap items-center gap-3">
                                <span class="font-semibold text-blue-900 dark:text-blue-200"><span class="tabular-nums">${selectedCount}</span> employee(s) selected</span>
                                ${filtered.length > selectedCount ? `
                                    <button type="button" id="att-select-all-matching" class="font-semibold text-blue-700 underline hover:text-blue-800 dark:text-blue-300">
                                        Select all ${filtered.length} matching
                                    </button>
                                ` : ''}
                                <button type="button" id="att-clear-selection" class="text-slate-600 hover:underline dark:text-slate-300">Clear selection</button>
                            </div>
                            <div class="flex flex-wrap items-center gap-2">
                                <select id="bulk-target-status" class="h-8 rounded-lg border border-blue-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                                    ${ATTENDANCE_STATUSES.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
                                </select>
                                <button type="button" id="bulk-apply-btn" class="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
                                    Apply to Selected
                                </button>
                            </div>
                        </div>
                    ` : ''}
                ` : ''}

                <div id="att-body-host"></div>
            </section>
        </div>
    `;

    bindEvents(all, filtered, monthly, eligibleEmployees);
}

function bindEvents(all, filtered, monthly, eligibleEmployees) {
    document.getElementById('att-prev-day')?.addEventListener('click', () => {
        setSelectedDate(addDaysISO(state.selectedDate, -1));
    });

    document.getElementById('att-next-day')?.addEventListener('click', () => {
        setSelectedDate(addDaysISO(state.selectedDate, 1));
    });

    document.getElementById('att-today-btn')?.addEventListener('click', () => {
        setSelectedDate(getTodayISO());
    });

    document.getElementById('att-date-picker')?.addEventListener('change', (e) => {
        if (e.target.value) setSelectedDate(e.target.value);
    });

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

    document.getElementById('att-month-filter')?.addEventListener('change', (e) => {
        if (e.target.value) {
            state.month = e.target.value;
            renderPage();
        }
    });

    document.getElementById('mark-all-present-btn')?.addEventListener('click', async () => {
        if (!eligibleEmployees.length) return;
        const confirmed = await confirmDialog({
            title: 'Mark All Present',
            message: `Mark all ${eligibleEmployees.length} eligible employee(s) as Present on ${formatDate(state.selectedDate)}? Existing check-in and check-out times will be preserved.`,
            confirmLabel: 'Mark All Present',
            variant: 'primary',
        });
        if (!confirmed) return;

        try {
            const res = bulkUpdateDailyAttendance(
                state.selectedDate,
                eligibleEmployees.map((e) => e.id),
                'Present',
                { clearTimes: false }
            );
            state.selectedEmployeeIds.clear();
            toastSuccess(`Marked ${res.updatedCount} employee(s) as Present.`);
            renderPage();
        } catch (err) {
            toastError(err.message || 'Unable to update attendance.');
        }
    });

    document.getElementById('mark-all-absent-btn')?.addEventListener('click', () => {
        if (!eligibleEmployees.length) return;
        openMarkAllAbsentModal(eligibleEmployees.length);
    });

    document.querySelectorAll('[data-status-pill]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.status = btn.getAttribute('data-status-pill');
            state.page = 1;
            renderPage();
        });
    });

    document.getElementById('att-search-input')?.addEventListener('input', (e) => {
        state.search = e.target.value;
        state.page = 1;
        setGlobalSearchValue(state.search, { notify: false });
        renderDailyTableOnly();
    });

    document.getElementById('att-dept-filter')?.addEventListener('change', (e) => {
        state.departmentId = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-clear-filters')?.addEventListener('click', () => {
        state.search = '';
        state.departmentId = '';
        state.status = '';
        state.page = 1;
        setGlobalSearchValue('', { notify: false });
        renderPage();
    });

    document.getElementById('att-select-all-matching')?.addEventListener('click', () => {
        for (const r of filtered) {
            state.selectedEmployeeIds.add(r.employeeId);
        }
        renderPage();
    });

    document.getElementById('att-clear-selection')?.addEventListener('click', () => {
        state.selectedEmployeeIds.clear();
        renderPage();
    });

    document.getElementById('bulk-apply-btn')?.addEventListener('click', async () => {
        const targetStatus = document.getElementById('bulk-target-status')?.value;
        const selectedIds = Array.from(state.selectedEmployeeIds);
        if (!selectedIds.length || !targetStatus) return;

        const confirmed = await confirmDialog({
            title: `Apply "${targetStatus}" to Selected`,
            message: `Update ${selectedIds.length} selected employee(s) to ${targetStatus} for ${formatDate(state.selectedDate)}?`,
            confirmLabel: `Mark ${selectedIds.length} ${targetStatus}`,
            variant: targetStatus === 'Absent' ? 'danger' : 'primary',
        });
        if (!confirmed) return;

        try {
            const res = bulkUpdateDailyAttendance(state.selectedDate, selectedIds, targetStatus, { clearTimes: false });
            state.selectedEmployeeIds.clear();
            const suffix = res.skippedOnLeaveCount ? ` (${res.skippedOnLeaveCount} On Leave preserved)` : '';
            toastSuccess(`Updated ${res.updatedCount} employee(s) to ${targetStatus}${suffix}.`);
            renderPage();
        } catch (err) {
            toastError(err.message || 'Bulk update failed.');
        }
    });

    const host = document.getElementById('att-body-host');
    if (!host) return;

    if (state.viewTab === 'monthly') {
        renderMonthlySummary(host, monthly);
        return;
    }

    renderDailyTableOnly();
}

function renderMonthlySummary(host, monthly) {
    const q = normalizeSearchText(state.search);
    const rows = monthly.byEmployee.filter((r) => {
        if (!q) return true;
        return normalizeSearchText(`${r.employeeName} ${r.employeeId}`).includes(q);
    });

    if (!rows.length) {
        host.innerHTML = renderEmptyState({
            iconName: 'clock',
            title: 'No monthly attendance data',
            description: `No attendance records found for ${formatMonthYear(monthly.totals.month)}.`,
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
                        <th class="px-4 py-3">On Leave</th>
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
                            <td class="px-4 py-3 tabular-nums text-indigo-600 dark:text-indigo-400">${r['On Leave'] || 0}</td>
                            <td class="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">${r.Absent}</td>
                            <td class="px-4 py-3 text-right font-semibold tabular-nums">${formatHours(r.totalHours)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function renderDailyTableOnly() {
    const host = document.getElementById('att-body-host');
    if (!host) return;

    const { all, filtered } = getFilteredDailyRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    const allPageSelected = pageRows.length > 0 && pageRows.every((r) => state.selectedEmployeeIds.has(r.employeeId));

    renderDataTable(host, {
        columns: [
            {
                key: 'select',
                label: 'Select',
                headerHtml: `<input type="checkbox" id="att-select-page" ${allPageSelected ? 'checked' : ''} aria-label="Select all employees on page" class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">`,
                render: (r) => `<input type="checkbox" data-att-select="${escapeHtml(r.employeeId)}" ${state.selectedEmployeeIds.has(r.employeeId) ? 'checked' : ''} aria-label="Select ${escapeHtml(r.employeeName)}" class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">`,
            },
            {
                key: 'employeeId',
                label: 'Employee ID',
                sortable: true,
                render: (r) => `<span class="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(r.employeeId)}</span>`,
            },
            {
                key: 'employeeName',
                label: 'Employee',
                sortable: true,
                render: (r) => `
                    <a href="employee-details.html?id=${encodeURIComponent(r.employeeId)}" class="flex items-center gap-2.5 group/emp">
                        ${renderAvatar({ firstName: r.firstName, lastName: r.lastName, photo: r.employeePhoto }, 'h-8 w-8 text-xs')}
                        <span class="truncate text-xs font-semibold text-slate-900 group-hover/emp:text-blue-600 dark:text-slate-100 dark:group-hover/emp:text-blue-400">${escapeHtml(r.employeeName)}</span>
                    </a>
                `,
            },
            {
                key: 'departmentName',
                label: 'Department',
                sortable: true,
                render: (r) => `<span class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(r.departmentName)}</span>`,
            },
            {
                key: 'jobTitle',
                label: 'Job Title',
                sortable: true,
                render: (r) => `<span class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(r.jobTitle)}</span>`,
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
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (r) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-att-edit="${escapeHtml(r.id)}" title="Edit attendance" class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            ${icon('pencil', 'h-3.5 w-3.5')}
                            <span>Edit</span>
                        </button>
                        <button type="button" data-att-delete="${escapeHtml(r.id)}" title="Delete attendance record" class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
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
        pageSizeOptions: [10, 25, 50, 100],
        totalItems: filtered.length,
        onSort: (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'asc';
            }
            renderDailyTableOnly();
        },
        onPageChange: (next) => {
            state.page = next;
            renderDailyTableOnly();
        },
        onPageSizeChange: (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderDailyTableOnly();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'clock',
            title: all.length === 0 ? 'No eligible employees for this date' : 'No matching employees',
            description: all.length === 0
                ? 'Active employees hired on or before this date will appear here automatically.'
                : 'Adjust your status, department, or search filter.',
        },
    });

    const recordMap = new Map(all.map((r) => [r.id, r]));

    host.querySelector('#att-select-page')?.addEventListener('change', (e) => {
        if (e.target.checked) {
            for (const r of pageRows) state.selectedEmployeeIds.add(r.employeeId);
        } else {
            for (const r of pageRows) state.selectedEmployeeIds.delete(r.employeeId);
        }
        renderPage();
    });

    host.querySelectorAll('[data-att-select]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
            const empId = cb.getAttribute('data-att-select');
            if (e.target.checked) {
                state.selectedEmployeeIds.add(empId);
            } else {
                state.selectedEmployeeIds.delete(empId);
            }
            renderPage();
        });
    });

    host.querySelectorAll('[data-att-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const rec = recordMap.get(btn.getAttribute('data-att-edit'));
            if (rec) openEditAttendanceModal(rec);
        });
    });

    host.querySelectorAll('[data-att-delete]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const rec = recordMap.get(btn.getAttribute('data-att-delete'));
            if (!rec) return;
            const confirmed = await confirmDialog({
                title: 'Delete Attendance Record',
                message: `Delete attendance ${rec.id} for ${rec.employeeName} on ${formatDate(rec.date)}? Note: reopening this date will re-initialize missing eligible employees as Absent.`,
                confirmLabel: 'Delete',
                variant: 'danger',
            });
            if (!confirmed) return;

            try {
                deleteAttendance(rec.id);
                state.selectedEmployeeIds.delete(rec.employeeId);
                toastSuccess(`Deleted attendance ${rec.id}.`);
                renderPage();
            } catch (err) {
                toastError(err.message);
            }
        });
    });
}

initAdminPage({
    activePage: 'attendance',
    title: 'Attendance Management',
    breadcrumbs: [{ label: 'Attendance' }],
    onSearch: (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent: () => {
        syncDailyInitialization();
        renderPage();
    },
});
