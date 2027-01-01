import { renderDataTable, renderEmptyState } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { t, translateStatus } from '../../i18n/index.js';
import {
    ATTENDANCE_STATUSES,
    DAILY_WORKING_HOURS,
    bulkUpdateDailyAttendance,
    deleteAttendance,
    exportAttendanceToCsv,
    getAttendanceWorkSummary,
    getDailyAttendanceRecords,
    getDailyAttendanceSummary,
    getEligibleEmployeesForDate,
    getMonthlyAttendanceSummary,
    initializeDailyAttendance,
    isValidISODate,
    updateAttendance,
} from '../../services/attendance.service.js';
import { getAllDepartments } from '../../services/department.service.js';
import { formatDate, formatHours, formatHoursClock, formatMonthYear, formatNumber, formatWorkBalance, renderStatusBadge } from '../../utils/formatters.js';
import { addDaysISO, escapeHtml, getMonthISO, getTodayISO, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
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

// Initialise les pointages du jour sélectionné et mémorise le résultat.
function syncDailyInitialization() {
    if (!isValidISODate(state.selectedDate)) {
        state.selectedDate = getTodayISO();
    }
    state.lastInitInfo = initializeDailyAttendance(state.selectedDate);
}

// Valide une date puis actualise les pointages affichés pour ce jour.
function setSelectedDate(nextDate) {
    if (!isValidISODate(nextDate)) {
        toastError(t('attendance.validDateError'));
        return;
    }
    state.selectedDate = nextDate;
    state.selectedEmployeeIds.clear();
    state.page = 1;
    syncDailyInitialization();
    renderPage();
}

// Affiche le formulaire de modification d'un pointage.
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
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('attendance.attendanceStatus'))} <span class="text-rose-500">*</span></label>
                    <select name="status" id="att-edit-status" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        ${ATTENDANCE_STATUSES.map(
                            /* Crée une option traduite pour chaque statut de présence. */
                            (s) => `<option value="${escapeHtml(s)}" ${record.status === s ? 'selected' : ''}>${escapeHtml(translateStatus(s))}</option>`).join('')}
                    </select>
                    <p data-error-for="status" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('attendance.calculatedHours'))}</label>
                    <div id="att-edit-hours-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        <span>${formatHoursClock(getAttendanceWorkSummary(record).workingHours)}</span>
                        <span class="ms-2 text-xs font-normal text-slate-500">${escapeHtml(formatWorkBalance(getAttendanceWorkSummary(record)))}</span>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('attendance.checkInTime'))}</label>
                    <input name="checkIn" id="att-edit-checkin" type="time" value="${escapeHtml(record.checkIn || '')}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkIn" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('attendance.checkOutTime'))}</label>
                    <input name="checkOut" id="att-edit-checkout" type="time" value="${escapeHtml(record.checkOut || '')}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="checkOut" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('attendance.notesOptional'))}</label>
                <textarea name="notes" rows="2" placeholder="${escapeHtml(t('attendance.notesPlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">${escapeHtml(record.notes || '')}</textarea>
            </div>
        </form>
    `;

    openModal({
        title: t('attendance.editModalTitle', { id: record.id }),
        subtitle: t('attendance.editModalSubtitle', { name: record.employeeName, date: formatDate(record.date) }),
        size: 'md',
        bodyHtml,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" form="attendance-edit-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${escapeHtml(t('common.saveChanges'))}</button>
        `,
        onMount:
            // Relie le formulaire aux horaires et à la sauvegarde du pointage.
            (root) => {
            const form = root.querySelector('#attendance-edit-form');
            const statusSelect = root.querySelector('#att-edit-status');
            const checkInInput = root.querySelector('#att-edit-checkin');
            const checkOutInput = root.querySelector('#att-edit-checkout');
            const hoursPreview = root.querySelector('#att-edit-hours-preview');

            // Recalcule les heures et désactive les horaires pour un statut non travaillé.
            const syncTimes = () => {
                const summary = getAttendanceWorkSummary({
                    status: statusSelect.value,
                    checkIn: checkInInput.value,
                    checkOut: checkOutInput.value,
                });
                const isNonWorking = summary.state === 'not-working';
                checkInInput.disabled = isNonWorking;
                checkOutInput.disabled = isNonWorking;
                hoursPreview.innerHTML = `<span>${formatHoursClock(summary.workingHours)}</span><span class="ms-2 text-xs font-normal text-slate-500">${escapeHtml(formatWorkBalance(summary))}</span>`;
            };

            syncTimes();
            statusSelect?.addEventListener('change', syncTimes);
            checkInInput?.addEventListener('input', syncTimes);
            checkOutInput?.addEventListener('input', syncTimes);

            form?.addEventListener('submit',
                // Enregistre les valeurs modifiées et affiche les erreurs éventuelles.
                (e) => {
                e.preventDefault();
                applyFormErrors(form, {});
                const fd = new FormData(form);
                try {
                    const nextStatus = fd.get('status');
                    updateAttendance(record.id, {
                        employeeId: record.employeeId,
                        date: record.date,
                        status: nextStatus,
                        checkIn: fd.get('checkIn'),
                        checkOut: fd.get('checkOut'),
                        notes: fd.get('notes'),
                    });
                    closeModal();
                    toastSuccess(t('attendance.updatedToast', { name: record.employeeName, status: translateStatus(nextStatus) }));
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || t('attendance.unableUpdate'));
                }
            });
        },
    });
}

// Demande confirmation avant de marquer comme absents les employés éligibles.
function openMarkAllAbsentModal(eligibleCount) {
    const formattedDate = formatDate(state.selectedDate);

    openModal({
        title: t('attendance.markAllAbsent'),
        subtitle: t('attendance.markAllAbsentSubtitle', { count: eligibleCount, date: formattedDate }),
        size: 'sm',
        bodyHtml: `
            <form id="mark-all-absent-form" class="space-y-4">
                <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    ${escapeHtml(t('attendance.markAllAbsentBody', { date: formattedDate }))}
                </p>
                <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <input id="clear-times-checkbox" type="checkbox" class="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500">
                    <span>${escapeHtml(t('attendance.clearTimesCheckbox'))}</span>
                </label>
            </form>
        `,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" form="mark-all-absent-form" class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">${escapeHtml(t('attendance.confirmMarkAllAbsent'))}</button>
        `,
        onMount:
            // Relie la confirmation du formulaire à la mise à jour collective.
            (root) => {
            root.querySelector('#mark-all-absent-form')?.addEventListener('submit',
                // Applique le statut absent tout en respectant les congés approuvés.
                (e) => {
                e.preventDefault();
                const clearTimes = Boolean(root.querySelector('#clear-times-checkbox')?.checked);
                const eligibleIds = getEligibleEmployeesForDate(state.selectedDate).map(
                    /* Récupère l'identifiant de chaque employé admissible au pointage. */
                    (emp) => emp.id);
                try {
                    const res = bulkUpdateDailyAttendance(state.selectedDate, eligibleIds, 'Absent', { clearTimes });
                    closeModal();
                    state.selectedEmployeeIds.clear();
                    const suffix = res.skippedOnLeaveCount
                        ? t('attendance.preservedOnLeaveSuffix', { count: res.skippedOnLeaveCount })
                        : '';
                    toastSuccess(t('attendance.markedAbsentToast', { count: res.updatedCount, date: formattedDate, suffix }));
                    renderPage();
                } catch (err) {
                    toastError(err.message || t('attendance.bulkFailed'));
                }
            });
        },
    });
}

// Filtre et trie les pointages quotidiens selon la recherche et les sélections.
function getFilteredDailyRows() {
    const all = getDailyAttendanceRecords(state.selectedDate);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter(
        /* Garde les pointages correspondant à la recherche, au département et au statut. */
        (rec) => {
        if (q) {
            const haystack = normalizeSearchText(`${rec.employeeId} ${rec.employeeName} ${rec.departmentName} ${rec.jobTitle} ${rec.status} ${translateStatus(rec.status)}`);
            if (!haystack.includes(q)) return false;
        }
        if (state.departmentId && rec.departmentId !== state.departmentId) return false;
        if (state.status && rec.status !== state.status) return false;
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

// Affiche les indicateurs, filtres et pointages de la vue courante.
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
        initParts.push(t('attendance.initAbsentPart', { count: state.lastInitInfo.absentCreatedCount }));
    }
    if (state.lastInitInfo?.onLeaveCreatedCount > 0) {
        initParts.push(t('attendance.initOnLeavePart', { count: state.lastInitInfo.onLeaveCreatedCount }));
    }
    const initBadge = state.lastInitInfo
        ? (initParts.length > 0
            ? t('attendance.initMixed', { parts: initParts.join(', ') })
            : (state.lastInitInfo.upgradedCount > 0
                ? t('attendance.upgradedBadge', { count: state.lastInitInfo.upgradedCount })
                : t('attendance.readyBadge', { count: daily.totalEmployees })))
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
                        <span>${escapeHtml(t('attendance.title'))}</span>
                    </p>
                    <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        ${escapeHtml(t('attendance.subtitle'))} · <strong class="text-slate-700 dark:text-slate-200">${formatDate(state.selectedDate)}</strong>
                        ${initBadge ? `<span class="ms-2 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">${escapeHtml(initBadge)}</span>` : ''}
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <div class="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                        <button type="button" id="att-prev-day" title="${escapeHtml(t('attendance.prevDay'))}" class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('chevron-left', 'h-4 w-4 rtl-flip')}
                            <span class="hidden sm:inline">${escapeHtml(t('common.prev'))}</span>
                        </button>
                        <input id="att-date-picker" type="date" value="${escapeHtml(state.selectedDate)}" aria-label="${escapeHtml(t('attendance.selectDateAria'))}" class="h-8 border-0 bg-transparent px-2 text-xs font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100">
                        <button type="button" id="att-next-day" title="${escapeHtml(t('attendance.nextDay'))}" class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                            <span class="hidden sm:inline">${escapeHtml(t('common.next'))}</span>
                            ${icon('chevron-right', 'h-4 w-4 rtl-flip')}
                        </button>
                    </div>

                    <button type="button" id="att-today-btn" ${isToday ? 'disabled' : ''} class="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${escapeHtml(t('common.today'))}
                    </button>

                    <button type="button" id="export-att-btn" class="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                </div>
            </div>

            <!-- Daily attendance and working-hours KPIs -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.totalEmployees'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(daily.totalEmployees)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.present'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(daily.Present)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.absent'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${formatNumber(daily.Absent)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.late'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${formatNumber(daily.Late)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.halfDay'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">${formatNumber(daily['Half-day'])}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.onLeave'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">${formatNumber(daily['On Leave'])}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.notMarked'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-700 dark:text-slate-300">${formatNumber(daily.notMarked)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.totalHours'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(daily.totalHours)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.averageHours'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(daily.averageHours)}</p>
                </article>
                <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.kpis.dailyTarget'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(DAILY_WORKING_HOURS)}</p>
                </article>
            </section>

            <!-- Main Attendance Card -->
            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <!-- Tabs & Bulk Actions -->
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <div class="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        <button type="button" data-att-tab="daily" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'daily' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            ${escapeHtml(t('attendance.dailyTab'))}
                        </button>
                        <button type="button" data-att-tab="monthly" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewTab === 'monthly' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                            ${escapeHtml(t('attendance.monthlyTab'))}
                        </button>
                    </div>

                    ${state.viewTab === 'daily' ? `
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" id="mark-all-present-btn" ${eligibleEmployees.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                                ${icon('check-circle-2', 'h-3.5 w-3.5')}
                                <span>${escapeHtml(t('attendance.markAllPresent'))}</span>
                            </button>
                            <button type="button" id="mark-all-absent-btn" ${eligibleEmployees.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950">
                                ${icon('user-x', 'h-3.5 w-3.5')}
                                <span>${escapeHtml(t('attendance.markAllAbsent'))}</span>
                            </button>
                        </div>
                    ` : `
                        <div class="flex items-center gap-2">
                            <label class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('attendance.monthLabel'))}</label>
                            <input id="att-month-filter" type="month" value="${escapeHtml(state.month)}" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        </div>
                    `}
                </div>

                ${state.viewTab === 'daily' ? `
                    <!-- Filter Bar -->
                    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                        <div class="flex flex-wrap items-center gap-1.5">
                            ${[
                                { value: '', label: t('attendance.allEmployeesPill'), count: all.length },
                                { value: 'Present', label: translateStatus('Present'), count: daily.Present },
                                { value: 'Absent', label: translateStatus('Absent'), count: daily.Absent },
                                { value: 'Late', label: translateStatus('Late'), count: daily.Late },
                                { value: 'Half-day', label: translateStatus('Half-day'), count: daily['Half-day'] },
                                { value: 'On Leave', label: translateStatus('On Leave'), count: daily['On Leave'] },
                            ].map(
                                /* Construit un filtre de statut avec son compteur. */
                                (pill) => `
                                <button type="button" data-status-pill="${escapeHtml(pill.value)}"
                                    class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                        state.status === pill.value
                                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }">
                                    <span>${escapeHtml(pill.label)}</span>
                                    <span class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-200">${formatNumber(pill.count)}</span>
                                </button>
                            `).join('')}
                        </div>

                        <div class="flex flex-wrap items-center gap-2.5">
                            <select id="att-dept-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                <option value="">${escapeHtml(t('attendance.allDepartments'))}</option>
                                ${departments.map(
                                    /* Crée une option pour chaque département disponible. */
                                    (d) => `<option value="${escapeHtml(d.id)}" ${state.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                            </select>

                            ${(state.search || state.departmentId || state.status) ? `
                                <button type="button" id="att-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">${escapeHtml(t('common.reset'))}</button>
                            ` : ''}
                        </div>
                    </div>

                    ${selectedCount > 0 ? `
                        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/40">
                            <div class="flex flex-wrap items-center gap-3">
                                <span class="font-semibold text-blue-900 dark:text-blue-200">${escapeHtml(t('attendance.selectedCount', { count: selectedCount }))}</span>
                                ${filtered.length > selectedCount ? `
                                    <button type="button" id="att-select-all-matching" class="font-semibold text-blue-700 underline hover:text-blue-800 dark:text-blue-300">
                                        ${escapeHtml(t('attendance.selectAllMatching', { count: filtered.length }))}
                                    </button>
                                ` : ''}
                                <button type="button" id="att-clear-selection" class="text-slate-600 hover:underline dark:text-slate-300">${escapeHtml(t('attendance.clearSelection'))}</button>
                            </div>
                            <div class="flex flex-wrap items-center gap-2">
                                <select id="bulk-target-status" class="h-8 rounded-lg border border-blue-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                                    ${ATTENDANCE_STATUSES.map(
                                        /* Crée une option traduite pour chaque statut de pointage. */
                                        (s) => `<option value="${escapeHtml(s)}">${escapeHtml(translateStatus(s))}</option>`).join('')}
                                </select>
                                <button type="button" id="bulk-apply-btn" class="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
                                    ${escapeHtml(t('attendance.applyToSelected'))}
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

// Relie les commandes de date, filtres, sélection groupée et exportation.
function bindEvents(all, filtered, monthly, eligibleEmployees) {
    document.getElementById('att-prev-day')?.addEventListener('click',
        // Affiche la journée précédente.
        () => {
        setSelectedDate(addDaysISO(state.selectedDate, -1));
    });

    document.getElementById('att-next-day')?.addEventListener('click',
        // Affiche la journée suivante.
        () => {
        setSelectedDate(addDaysISO(state.selectedDate, 1));
    });

    document.getElementById('att-today-btn')?.addEventListener('click',
        // Revient aux pointages de la journée actuelle.
        () => {
        setSelectedDate(getTodayISO());
    });

    document.getElementById('att-date-picker')?.addEventListener('change',
        // Charge la date choisie si le champ contient une valeur.
        (e) => {
        if (e.target.value) setSelectedDate(e.target.value);
    });

    document.getElementById('export-att-btn')?.addEventListener('click',
        // Exporte les pointages filtrés vers un fichier CSV.
        () => {
        if (!filtered.length) {
            toastError(t('attendance.noExportToast'));
            return;
        }
        exportAttendanceToCsv(filtered);
        toastSuccess(t('attendance.exportedToast', { count: filtered.length }));
    });

    document.querySelectorAll('[data-att-tab]').forEach(
        // Relie chaque onglet à la vue quotidienne ou mensuelle.
        (btn) => {
        btn.addEventListener('click',
            // Change la vue affichée puis actualise la page.
            () => {
            state.viewTab = btn.getAttribute('data-att-tab');
            renderPage();
        });
    });

    document.getElementById('att-month-filter')?.addEventListener('change',
        // Charge le résumé du mois choisi.
        (e) => {
        if (e.target.value) {
            state.month = e.target.value;
            renderPage();
        }
    });

    document.getElementById('mark-all-present-btn')?.addEventListener('click',
        // Confirme puis marque présents tous les employés admissibles.
        async () => {
        if (!eligibleEmployees.length) return;
        const confirmed = await confirmDialog({
            title: t('attendance.markAllPresent'),
            message: t('attendance.markAllPresentMsg', { count: eligibleEmployees.length, date: formatDate(state.selectedDate) }),
            confirmLabel: t('attendance.markAllPresent'),
            variant: 'primary',
        });
        if (!confirmed) return;

        try {
            const res = bulkUpdateDailyAttendance(
                state.selectedDate,
                eligibleEmployees.map(
                    /* Récupère les identifiants des employés admissibles. */
                    (e) => e.id),
                'Present',
                { clearTimes: false }
            );
            state.selectedEmployeeIds.clear();
            toastSuccess(t('attendance.markedPresentToast', { count: res.updatedCount }));
            renderPage();
        } catch (err) {
            toastError(err.message || t('attendance.unableUpdate'));
        }
    });

    document.getElementById('mark-all-absent-btn')?.addEventListener('click',
        // Ouvre la confirmation avant de marquer les employés absents.
        () => {
        if (!eligibleEmployees.length) return;
        openMarkAllAbsentModal(eligibleEmployees.length);
    });

    document.querySelectorAll('[data-status-pill]').forEach(
        // Relie chaque filtre rapide au statut correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Applique le statut choisi puis revient à la première page.
            () => {
            state.status = btn.getAttribute('data-status-pill');
            state.page = 1;
            renderPage();
        });
    });

    document.getElementById('att-dept-filter')?.addEventListener('change',
        // Applique le département choisi et réinitialise la pagination.
        (e) => {
        state.departmentId = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('att-clear-filters')?.addEventListener('click',
        // Réinitialise la recherche et les filtres de présence.
        () => {
        state.search = '';
        state.departmentId = '';
        state.status = '';
        state.page = 1;
        setGlobalSearchValue('', { notify: false });
        renderPage();
    });

    document.getElementById('att-select-all-matching')?.addEventListener('click',
        // Sélectionne tous les employés correspondant aux filtres courants.
        () => {
        for (const r of filtered) {
            state.selectedEmployeeIds.add(r.employeeId);
        }
        renderPage();
    });

    document.getElementById('att-clear-selection')?.addEventListener('click',
        // Efface la sélection des employés.
        () => {
        state.selectedEmployeeIds.clear();
        renderPage();
    });

    document.getElementById('bulk-apply-btn')?.addEventListener('click',
        // Demande confirmation et applique le statut choisi aux employés sélectionnés.
        async () => {
        const targetStatus = document.getElementById('bulk-target-status')?.value;
        const selectedIds = Array.from(state.selectedEmployeeIds);
        if (!selectedIds.length || !targetStatus) return;

        const translatedTarget = translateStatus(targetStatus);
        const confirmed = await confirmDialog({
            title: t('attendance.bulkApplyTitle', { status: translatedTarget }),
            message: t('attendance.bulkApplyMsg', { count: selectedIds.length, status: translatedTarget, date: formatDate(state.selectedDate) }),
            confirmLabel: t('attendance.bulkApplyConfirm', { count: selectedIds.length, status: translatedTarget }),
            variant: targetStatus === 'Absent' ? 'danger' : 'primary',
        });
        if (!confirmed) return;

        try {
            const res = bulkUpdateDailyAttendance(state.selectedDate, selectedIds, targetStatus, { clearTimes: false });
            state.selectedEmployeeIds.clear();
            const suffix = res.skippedOnLeaveCount
                ? t('attendance.preservedOnLeaveSuffix', { count: res.skippedOnLeaveCount })
                : '';
            toastSuccess(t('attendance.bulkUpdatedToast', { count: res.updatedCount, status: translatedTarget, suffix }));
            renderPage();
        } catch (err) {
            toastError(err.message || t('attendance.bulkFailed'));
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

// Affiche un résumé mensuel des pointages par employé.
function renderMonthlySummary(host, monthly) {
    const q = normalizeSearchText(state.search);
    const rows = monthly.byEmployee.filter(
        /* Garde les employés dont le nom ou l'identifiant correspond à la recherche. */
        (r) => {
        if (!q) return true;
        return normalizeSearchText(`${r.employeeName} ${r.employeeId}`).includes(q);
    });

    if (!rows.length) {
        host.innerHTML = renderEmptyState({
            iconName: 'clock',
            title: t('attendance.noMonthlyTitle'),
            description: t('attendance.noMonthlyDesc', { month: formatMonthYear(monthly.totals.month) }),
        });
        return;
    }

    host.innerHTML = `
        <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead class="bg-slate-50/80 dark:bg-slate-800/50">
                    <tr class="text-start text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th class="px-4 py-3">${escapeHtml(t('attendance.colEmployee'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.colDaysLogged'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.kpis.present'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.kpis.late'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.kpis.halfDay'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.kpis.onLeave'))}</th>
                        <th class="px-4 py-3">${escapeHtml(t('attendance.kpis.absent'))}</th>
                        <th class="px-4 py-3 text-end">${escapeHtml(t('attendance.colTotalHours'))}</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                    ${rows.map(
                        /* Construit la ligne récapitulative des heures et statuts de l'employé. */
                        (r) => `
                        <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td class="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(r.employeeName)} <span class="font-mono text-xs font-normal text-slate-400">(${escapeHtml(r.employeeId)})</span></td>
                            <td class="px-4 py-3 tabular-nums">${formatNumber(r.daysLogged)}</td>
                            <td class="px-4 py-3 tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(r.Present)}</td>
                            <td class="px-4 py-3 tabular-nums text-amber-600 dark:text-amber-400">${formatNumber(r.Late)}</td>
                            <td class="px-4 py-3 tabular-nums text-blue-600 dark:text-blue-400">${formatNumber(r['Half-day'])}</td>
                            <td class="px-4 py-3 tabular-nums text-indigo-600 dark:text-indigo-400">${formatNumber(r['On Leave'] || 0)}</td>
                            <td class="px-4 py-3 tabular-nums text-rose-600 dark:text-rose-400">${formatNumber(r.Absent)}</td>
                            <td class="px-4 py-3 text-end font-semibold tabular-nums">${formatHours(r.totalHours)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

// Affiche le tableau quotidien et relie les cases de sélection et actions de ligne.
function renderDailyTableOnly() {
    const host = document.getElementById('att-body-host');
    if (!host) return;

    const { all, filtered } = getFilteredDailyRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    const allPageSelected = pageRows.length > 0 && pageRows.every(
        /* Vérifie que chaque employé de la page est déjà sélectionné. */
        (r) => state.selectedEmployeeIds.has(r.employeeId));

    renderDataTable(host, {
        columns: [
            {
                key: 'select',
                label: t('attendance.colSelect'),
                headerHtml: `<input type="checkbox" id="att-select-page" ${allPageSelected ? 'checked' : ''} aria-label="${escapeHtml(t('attendance.selectPageAria'))}" class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">`,
                render: /* Affiche la case permettant de sélectionner cet employé. */
                    (r) => `<input type="checkbox" data-att-select="${escapeHtml(r.employeeId)}" ${state.selectedEmployeeIds.has(r.employeeId) ? 'checked' : ''} aria-label="${escapeHtml(t('attendance.selectEmpAria', { name: r.employeeName }))}" class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">`,
            },
            {
                key: 'employeeId',
                label: t('attendance.colEmpId'),
                sortable: true,
                render: /* Affiche l'identifiant de l'employé. */
                    (r) => `<span class="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(r.employeeId)}</span>`,
            },
            {
                key: 'employeeName',
                label: t('attendance.colEmployee'),
                sortable: true,
                render: /* Affiche le nom de l'employé et son avatar. */
                    (r) => `
                    <a href="employee-details.html?id=${encodeURIComponent(r.employeeId)}" class="flex items-center gap-2.5 group/emp">
                        ${renderAvatar({ firstName: r.firstName, lastName: r.lastName, photo: r.employeePhoto }, 'h-8 w-8 text-xs')}
                        <span class="truncate text-xs font-semibold text-slate-900 group-hover/emp:text-blue-600 dark:text-slate-100 dark:group-hover/emp:text-blue-400">${escapeHtml(r.employeeName)}</span>
                    </a>
                `,
            },
            {
                key: 'date',
                label: t('attendance.colDate'),
                sortable: true,
                render: /* Formate la date du pointage. */
                    (r) => `<span class="tabular-nums text-xs">${formatDate(r.date)}</span>`,
            },
            {
                key: 'departmentName',
                label: t('attendance.colDepartment'),
                sortable: true,
                render: /* Affiche le département de l'employé. */
                    (r) => `<span class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(r.departmentName)}</span>`,
            },
            {
                key: 'jobTitle',
                label: t('attendance.colJobTitle'),
                sortable: true,
                render: /* Affiche le poste de l'employé. */
                    (r) => `<span class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(r.jobTitle)}</span>`,
            },
            {
                key: 'checkIn',
                label: t('attendance.colCheckIn'),
                render: /* Affiche l'heure d'arrivée ou un tiret si elle manque. */
                    (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkIn || '—')}</span>`,
            },
            {
                key: 'checkOut',
                label: t('attendance.colCheckOut'),
                render: /* Affiche l'heure de départ ou un tiret si elle manque. */
                    (r) => `<span class="tabular-nums text-xs">${escapeHtml(r.checkOut || '—')}</span>`,
            },
            {
                key: 'workingHours',
                label: t('attendance.colHours'),
                sortable: true,
                render:
                    // Calcule et affiche les heures travaillées et leur écart à la durée cible.
                    (r) => {
                    const summary = getAttendanceWorkSummary(r);
                    return `<div class="flex flex-col"><span class="tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">${formatHoursClock(summary.workingHours)}</span><span class="text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(formatWorkBalance(summary))}</span></div>`;
                },
            },
            {
                key: 'status',
                label: t('attendance.colStatus'),
                sortable: true,
                render: /* Affiche le statut du pointage sous forme de badge. */
                    (r) => renderStatusBadge(r.status),
            },
            {
                key: 'actions',
                label: t('attendance.colActions'),
                align: 'right',
                render: /* Construit les boutons de modification et de suppression du pointage. */
                    (r) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-att-edit="${escapeHtml(r.id)}" title="${escapeHtml(t('attendance.editTitleAttr'))}" class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            ${icon('pencil', 'h-3.5 w-3.5')}
                            <span>${escapeHtml(t('attendance.editBtn'))}</span>
                        </button>
                        <button type="button" data-att-delete="${escapeHtml(r.id)}" title="${escapeHtml(t('attendance.deleteTitleAttr'))}" class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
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
        onSort:
            // Change le sens du tri ou sélectionne une autre colonne.
            (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'asc';
            }
            renderDailyTableOnly();
        },
        onPageChange:
            // Enregistre la page choisie et actualise le tableau quotidien.
            (next) => {
            state.page = next;
            renderDailyTableOnly();
        },
        onPageSizeChange:
            // Applique la taille de page choisie et revient au début.
            (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderDailyTableOnly();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'clock',
            title: all.length === 0 ? t('attendance.noEligibleTitle') : t('attendance.noMatchTitle'),
            description: all.length === 0
                ? t('attendance.noEligibleDesc')
                : t('attendance.noMatchDesc'),
        },
    });

    const recordMap = new Map(all.map(
        /* Associe chaque identifiant de pointage à ses données. */
        (r) => [r.id, r]));

    host.querySelector('#att-select-page')?.addEventListener('change',
        // Sélectionne ou désélectionne toutes les lignes de la page.
        (e) => {
        if (e.target.checked) {
            for (const r of pageRows) state.selectedEmployeeIds.add(r.employeeId);
        } else {
            for (const r of pageRows) state.selectedEmployeeIds.delete(r.employeeId);
        }
        renderPage();
    });

    host.querySelectorAll('[data-att-select]').forEach(
        // Relie chaque case à la sélection de l'employé concerné.
        (cb) => {
        cb.addEventListener('change',
            // Ajoute ou retire l'employé de la sélection puis actualise la page.
            (e) => {
            const empId = cb.getAttribute('data-att-select');
            if (e.target.checked) {
                state.selectedEmployeeIds.add(empId);
            } else {
                state.selectedEmployeeIds.delete(empId);
            }
            renderPage();
        });
    });

    host.querySelectorAll('[data-att-edit]').forEach(
        // Relie les boutons de modification aux pointages de la ligne.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre le pointage correspondant en modification.
            () => {
            const rec = recordMap.get(btn.getAttribute('data-att-edit'));
            if (rec) openEditAttendanceModal(rec);
        });
    });

    host.querySelectorAll('[data-att-delete]').forEach(
        // Relie les boutons de suppression aux pointages de la ligne.
        (btn) => {
        btn.addEventListener('click',
            // Demande confirmation avant de supprimer le pointage choisi.
            async () => {
            const rec = recordMap.get(btn.getAttribute('data-att-delete'));
            if (!rec) return;
            const confirmed = await confirmDialog({
                title: t('attendance.deleteConfirmTitle'),
                message: t('attendance.deleteConfirmMsg', { id: rec.id, name: rec.employeeName, date: formatDate(rec.date) }),
                confirmLabel: t('common.delete'),
                variant: 'danger',
            });
            if (!confirmed) return;

            try {
                deleteAttendance(rec.id);
                state.selectedEmployeeIds.delete(rec.employeeId);
                toastSuccess(t('attendance.deletedToast', { id: rec.id }));
                renderPage();
            } catch (err) {
                toastError(err.message);
            }
        });
    });
}

initAdminPage({
    activePage: 'attendance',
    titleKey: 'attendance.title',
    breadcrumbs: [{ labelKey: 'nav.attendance' }],
    onSearch:
        // Applique la recherche globale et revient à la première page.
        (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent:
        // Lit la date transmise dans l'adresse, initialise les pointages et affiche la page.
        () => {
        const params = new URLSearchParams(window.location.search);
        const paramDate = params.get('date');
        if (paramDate && isValidISODate(paramDate)) {
            state.selectedDate = paramDate;
        }
        syncDailyInitialization();
        renderPage();
    },
});
