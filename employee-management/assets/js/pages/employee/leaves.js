import { renderDataTable } from '../../components/data-table.js';
import { initEmployeePage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import {
    cancelPendingLeaveRequest,
    createLeaveRequest,
    exportEmployeeLeavesToCsv,
    getEmployeeLeaves,
    getEmployeeLeaveStatistics,
    LEAVE_STATUSES,
    LEAVE_TYPES,
} from '../../services/leave.service.js';
import { formatDate, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getDaysBetweenInclusive, getTodayISO, normalizeSearchText } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

let pageContext = null;

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    status: new URLSearchParams(window.location.search).get('status') || '',
    leaveType: '',
    date: '',
    sortKey: 'requestDate',
    sortDir: 'desc',
    page: 1,
    pageSize: 10,
};

function openSubmitLeaveModal(employee) {
    const today = getTodayISO();

    const bodyHtml = `
        <form id="emp-leave-form" novalidate class="space-y-4">


            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Leave Type <span class="text-rose-500">*</span></label>
                <select name="leaveType" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    ${LEAVE_TYPES.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
                </select>
                <p data-error-for="leaveType" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Start Date <span class="text-rose-500">*</span></label>
                    <input name="startDate" id="emp-leave-start" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="startDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">End Date <span class="text-rose-500">*</span></label>
                    <input name="endDate" id="emp-leave-end" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="endDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Duration</label>
                    <div id="emp-leave-days-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        1 day
                    </div>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Reason <span class="text-rose-500">*</span></label>
                <textarea name="reason" rows="3" required placeholder="Briefly describe the reason for your leave request..." class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"></textarea>
                <p data-error-for="reason" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>
        </form>
    `;

    openModal({
        title: 'Submit Leave Request',
        subtitle: 'Your request will be reviewed by an Administrator.',
        size: 'md',
        bodyHtml,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
            <button type="submit" form="emp-leave-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Submit Request</button>
        `,
        onMount: (root) => {
            const form = root.querySelector('#emp-leave-form');
            const startInput = root.querySelector('#emp-leave-start');
            const endInput = root.querySelector('#emp-leave-end');
            const preview = root.querySelector('#emp-leave-days-preview');

            const syncDays = () => {
                const days = getDaysBetweenInclusive(startInput.value, endInput.value);
                preview.textContent = days > 0 ? `${days} day${days > 1 ? 's' : ''}` : 'Invalid range';
            };
            startInput?.addEventListener('input', syncDays);
            endInput?.addEventListener('input', syncDays);

            form?.addEventListener('submit', (e) => {
                e.preventDefault();
                applyFormErrors(form, {});
                const fd = new FormData(form);
                const startDate = String(fd.get('startDate') || '');
                const endDate = String(fd.get('endDate') || '');
                const days = getDaysBetweenInclusive(startDate, endDate);

                if (startDate && endDate && days <= 0) {
                    applyFormErrors(form, { endDate: 'End date must not be before start date.' });
                    toastError('Please select a valid date range.');
                    return;
                }

                try {
                    // Always enforce authenticated employee.id; never accept an employeeId from form input.
                    createLeaveRequest({
                        employeeId: employee.id,
                        leaveType: fd.get('leaveType'),
                        startDate,
                        endDate,
                        reason: fd.get('reason'),
                    });
                    closeModal();
                    toastSuccess('Leave request submitted.');
                    pageContext?.refreshShell?.();
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || 'Unable to submit leave request.');
                }
            });
        },
    });
}

function openLeaveViewModal(leave) {
    const bodyHtml = `
        <div class="space-y-4 text-xs">
            <div class="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                    <p class="font-mono text-[11px] text-slate-400">${escapeHtml(leave.id)}</p>
                    <p class="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(leave.leaveType)}</p>
                </div>
                ${renderStatusBadge(leave.status)}
            </div>

            <dl class="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div>
                    <dt class="text-slate-400">Start Date</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.startDate)}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">End Date</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.endDate)}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">Duration</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${leave.days} day${leave.days > 1 ? 's' : ''}</dd>
                </div>
            </dl>

            <div>
                <p class="font-medium text-slate-500 dark:text-slate-400">Reason</p>
                <p class="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 leading-5 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">${escapeHtml(leave.reason)}</p>
            </div>

            ${leave.status !== 'Pending' ? `
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <p class="font-semibold text-slate-800 dark:text-slate-200">Reviewed by ${escapeHtml(leave.reviewedBy || 'Administrator')} on ${formatDate(leave.reviewedAt)}</p>
                    <p class="mt-1 text-slate-600 dark:text-slate-400">${escapeHtml(leave.reviewNote || 'No review note provided.')}</p>
                </div>
            ` : '<p class="text-slate-500 dark:text-slate-400">Status: Pending administrator decision.</p>'}
        </div>
    `;

    openModal({
        title: `Leave Request · ${leave.id}`,
        subtitle: `Submitted on ${formatDate(leave.requestDate)}`,
        size: 'md',
        bodyHtml,
        footerHtml: `<button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Close</button>`,
    });
}

function getFilteredLeaves(employeeId) {
    const all = getEmployeeLeaves(employeeId);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter((lv) => {
        if (q && !normalizeSearchText(`${lv.id} ${lv.leaveType} ${lv.status} ${lv.reason} ${lv.startDate}`).includes(q)) return false;
        if (state.status && lv.status !== state.status) return false;
        if (state.leaveType && lv.leaveType !== state.leaveType) return false;
        if (state.date && (state.date < lv.startDate || state.date > lv.endDate)) return false;
        return true;
    });

    filtered.sort((a, b) => {
        const key = state.sortKey;
        let valA = a[key] ?? '';
        let valB = b[key] ?? '';
        if (key === 'days') {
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
    if (!content || !pageContext) return;

    const employee = pageContext.getEmployee() || pageContext.employee;
    if (!employee) return;

    const stats = getEmployeeLeaveStatistics(employee.id);
    const { all, filtered } = getFilteredLeaves(employee.id);

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        ${icon('calendar-days', 'h-5 w-5')}
                    </span>
                    <span>My leave requests</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="emp-export-leaves-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>Export CSV</span>
                    </button>
                    <button type="button" id="emp-add-leave-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('plus', 'h-4 w-4')}
                        <span>Submit Leave Request</span>
                    </button>
                </div>
            </div>

            <!-- Leave Summary -->
            <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total Requests</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${stats.total}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Requests</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${stats.pending}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Approved Requests</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${stats.approved}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Rejected Requests</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${stats.rejected}</p>
                </div>
                <div class="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Approved Leave Days</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${stats.totalApprovedDays}d</p>
                </div>
            </div>

            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <div class="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        ${['', ...LEAVE_STATUSES].map((st) => `
                            <button type="button" data-emp-leave-tab="${escapeHtml(st)}" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.status === st ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                                ${st || 'All'}
                            </button>
                        `).join('')}
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        <select id="emp-leave-type-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">All Leave Types</option>
                            ${LEAVE_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${state.leaveType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                        </select>

                        <input id="emp-leave-date-filter" type="date" value="${escapeHtml(state.date)}" title="Filter requests covering date" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">

                        ${(state.search || state.status || state.leaveType || state.date) ? `
                            <button type="button" id="emp-leave-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">Reset</button>
                        ` : ''}
                    </div>
                </div>

                <div id="emp-leaves-table-host"></div>
            </section>
        </div>
    `;

    bindEvents(employee, all, filtered);
}

function bindEvents(employee, all, filtered) {
    document.getElementById('emp-add-leave-btn')?.addEventListener('click', () => openSubmitLeaveModal(employee));

    document.getElementById('emp-export-leaves-btn')?.addEventListener('click', () => {
        if (!filtered.length) {
            toastError('No leave requests match your filters.');
            return;
        }
        exportEmployeeLeavesToCsv(employee, filtered);
        toastSuccess(`Exported ${filtered.length} personal leave request(s).`);
    });

    document.querySelectorAll('[data-emp-leave-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.status = btn.getAttribute('data-emp-leave-tab');
            state.page = 1;
            renderPage();
        });
    });

    document.getElementById('emp-leave-type-filter')?.addEventListener('change', (e) => {
        state.leaveType = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-leave-date-filter')?.addEventListener('change', (e) => {
        state.date = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-leave-clear-filters')?.addEventListener('click', () => {
        state.search = '';
        state.status = '';
        state.leaveType = '';
        state.date = '';
        state.page = 1;
        setGlobalSearchValue('', { notify: false });
        renderPage();
    });

    const host = document.getElementById('emp-leaves-table-host');
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'id',
                label: 'Request ID',
                sortable: true,
                render: (lv) => `<span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(lv.id)}</span>`,
            },
            {
                key: 'leaveType',
                label: 'Leave Type',
                sortable: true,
                render: (lv) => `<span class="text-xs font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(lv.leaveType)}</span>`,
            },
            {
                key: 'startDate',
                label: 'Start Date',
                sortable: true,
                render: (lv) => `<span class="tabular-nums text-xs">${formatDate(lv.startDate)}</span>`,
            },
            {
                key: 'endDate',
                label: 'End Date',
                sortable: true,
                render: (lv) => `<span class="tabular-nums text-xs">${formatDate(lv.endDate)}</span>`,
            },
            {
                key: 'days',
                label: 'Days',
                sortable: true,
                render: (lv) => `<span class="tabular-nums text-xs font-semibold">${lv.days}d</span>`,
            },
            {
                key: 'requestDate',
                label: 'Submitted',
                sortable: true,
                render: (lv) => `<span class="tabular-nums text-xs text-slate-500 dark:text-slate-400">${formatDate(lv.requestDate)}</span>`,
            },
            {
                key: 'status',
                label: 'Status',
                sortable: true,
                render: (lv) => renderStatusBadge(lv.status),
            },
            {
                key: 'reviewNote',
                label: 'Review Note',
                render: (lv) => `<span class="block max-w-[180px] truncate text-xs text-slate-500 dark:text-slate-400" title="${escapeHtml(lv.reviewNote || '')}">${escapeHtml(lv.reviewNote || '—')}</span>`,
            },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (lv) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-emp-leave-view="${escapeHtml(lv.id)}" title="View request" class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            ${icon('eye', 'h-4 w-4')}
                        </button>
                        ${lv.status === 'Pending' ? `
                            <button type="button" data-emp-leave-cancel="${escapeHtml(lv.id)}" title="Cancel pending request" class="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50">
                                Cancel
                            </button>
                        ` : ''}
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
            iconName: state.search ? 'search' : 'calendar-days',
            title: all.length === 0 ? 'No leave requests submitted' : 'No matching leave requests',
            description: all.length === 0
                ? 'Submit a leave request whenever you need time off.'
                : 'Adjust your status, leave type, or date filter.',
        },
    });

    const leaveMap = new Map(all.map((l) => [l.id, l]));

    host?.querySelectorAll('[data-emp-leave-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const lv = leaveMap.get(btn.getAttribute('data-emp-leave-view'));
            if (lv) openLeaveViewModal(lv);
        });
    });

    host?.querySelectorAll('[data-emp-leave-cancel]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-emp-leave-cancel');
            const lv = leaveMap.get(id);
            if (!lv) return;

            const confirmed = await confirmDialog({
                title: 'Cancel Leave Request',
                message: `Cancel your pending ${lv.leaveType} request (${lv.id}) from ${formatDate(lv.startDate)} to ${formatDate(lv.endDate)}?`,
                confirmLabel: 'Cancel Request',
                variant: 'danger',
            });
            if (!confirmed) return;

            try {
                cancelPendingLeaveRequest(lv.id, employee.id);
                toastSuccess(`Cancelled leave request ${lv.id}.`);
                pageContext?.refreshShell?.();
                renderPage();
            } catch (err) {
                toastError(err.message || 'Unable to cancel leave request.');
            }
        });
    });
}

initEmployeePage({
    activePage: 'leaves',
    title: 'My Leaves',
    breadcrumbs: [{ label: 'Leaves' }],
    onSearch: (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent: (ctx) => {
        pageContext = ctx;
        const params = new URLSearchParams(window.location.search);
        if (params.get('action') === 'new') {
            renderPage();
            openSubmitLeaveModal(ctx.employee);
            return;
        }
        renderPage();
    },
});
