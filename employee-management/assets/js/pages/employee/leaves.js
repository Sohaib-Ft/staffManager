import { renderDataTable } from '../../components/data-table.js';
import { initEmployeePage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { t, translateLeaveType, translateStatus } from '../../i18n/index.js';
import {
    cancelPendingLeaveRequest,
    createLeaveRequest,
    exportEmployeeLeavesToCsv,
    getEmployeeLeaves,
    getEmployeeLeaveStatistics,
    LEAVE_STATUSES,
    LEAVE_TYPES,
} from '../../services/leave.service.js';
import { formatDate, formatNumber, renderStatusBadge } from '../../utils/formatters.js';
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

// Formate la durée d'un congé ou signale une période invalide.
function formatDurationLabel(days) {
    return days > 0 ? t(days > 1 ? 'common.dayMany' : 'common.dayOne', { count: days }) : t('leaves.invalidRange');
}

// Affiche le formulaire de demande de congé pour l'employé connecté.
function openSubmitLeaveModal(employee) {
    const today = getTodayISO();

    const bodyHtml = `
        <form id="emp-leave-form" novalidate class="space-y-4">
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.leaves.leaveType'))} <span class="text-rose-500">*</span></label>
                <select name="leaveType" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    ${LEAVE_TYPES.map(
                        /* Crée une option traduite pour chaque type de congé. */
                        (typeOpt) => `<option value="${escapeHtml(typeOpt)}">${escapeHtml(translateLeaveType(typeOpt))}</option>`).join('')}
                </select>
                <p data-error-for="leaveType" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.leaves.startDate'))} <span class="text-rose-500">*</span></label>
                    <input name="startDate" id="emp-leave-start" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="startDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.leaves.endDate'))} <span class="text-rose-500">*</span></label>
                    <input name="endDate" id="emp-leave-end" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="endDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.leaves.duration'))}</label>
                    <div id="emp-leave-days-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        ${escapeHtml(formatDurationLabel(1))}
                    </div>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.leaves.reason'))} <span class="text-rose-500">*</span></label>
                <textarea name="reason" rows="3" required placeholder="${escapeHtml(t('employeePortal.leaves.reasonPlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"></textarea>
                <p data-error-for="reason" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>
        </form>
    `;

    openModal({
        title: t('employeePortal.leaves.modalTitle'),
        subtitle: t('employeePortal.leaves.modalSubtitle'),
        size: 'md',
        bodyHtml,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" form="emp-leave-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${escapeHtml(t('employeePortal.leaves.submitRequest'))}</button>
        `,
        onMount:
            // Relie les dates à l'aperçu et à l'envoi du formulaire.
            (root) => {
            const form = root.querySelector('#emp-leave-form');
            const startInput = root.querySelector('#emp-leave-start');
            const endInput = root.querySelector('#emp-leave-end');
            const preview = root.querySelector('#emp-leave-days-preview');

            // Recalcule la durée affichée à partir des dates sélectionnées.
            const syncDays = () => {
                const days = getDaysBetweenInclusive(startInput.value, endInput.value);
                preview.textContent = formatDurationLabel(days);
            };
            startInput?.addEventListener('input', syncDays);
            endInput?.addEventListener('input', syncDays);

            form?.addEventListener('submit',
                // Valide puis enregistre la demande de congé de l'employé.
                (e) => {
                e.preventDefault();
                applyFormErrors(form, {});
                const fd = new FormData(form);
                const startDate = String(fd.get('startDate') || '');
                const endDate = String(fd.get('endDate') || '');
                const days = getDaysBetweenInclusive(startDate, endDate);

                if (startDate && endDate && days <= 0) {
                    applyFormErrors(form, { endDate: t('employeePortal.leaves.endBeforeStartInline') });
                    toastError(t('employeePortal.leaves.validDateRangeError'));
                    return;
                }

                try {
                    createLeaveRequest({
                        employeeId: employee.id,
                        leaveType: fd.get('leaveType'),
                        startDate,
                        endDate,
                        reason: fd.get('reason'),
                    });
                    closeModal();
                    toastSuccess(t('employeePortal.leaves.submittedToast'));
                    pageContext?.refreshShell?.();
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || t('employeePortal.leaves.unableSubmit'));
                }
            });
        },
    });
}

// Affiche les détails d'une demande de congé personnelle.
function openLeaveViewModal(leave) {
    const bodyHtml = `
        <div class="space-y-4 text-xs">
            <div class="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                    <p class="font-mono text-[11px] text-slate-400">${escapeHtml(leave.id)}</p>
                    <p class="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(translateLeaveType(leave.leaveType))}</p>
                </div>
                ${renderStatusBadge(leave.status)}
            </div>

            <dl class="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('employeePortal.leaves.startDate'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.startDate)}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('employeePortal.leaves.endDate'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.endDate)}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('employeePortal.leaves.duration'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(formatDurationLabel(leave.days))}</dd>
                </div>
            </dl>

            <div>
                <p class="font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.reason'))}</p>
                <p class="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 leading-5 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">${escapeHtml(leave.reason)}</p>
            </div>

            ${leave.status !== 'Pending' ? `
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <p class="font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(t('employeePortal.leaves.reviewedBy', { name: leave.reviewedBy || t('nav.admin'), date: formatDate(leave.reviewedAt) }))}</p>
                    <p class="mt-1 text-slate-600 dark:text-slate-400">${escapeHtml(leave.reviewNote || t('employeePortal.leaves.noReviewNote'))}</p>
                </div>
            ` : `<p class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.pendingDecision'))}</p>`}
        </div>
    `;

    openModal({
        title: t('employeePortal.leaves.detailTitle', { id: leave.id }),
        subtitle: t('employeePortal.leaves.detailSubtitle', { date: formatDate(leave.requestDate) }),
        size: 'md',
        bodyHtml,
        footerHtml: `<button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.close'))}</button>`,
    });
}

// Filtre et trie les demandes appartenant à l'employé.
function getFilteredLeaves(employeeId) {
    const all = getEmployeeLeaves(employeeId);
    const q = normalizeSearchText(state.search);

    const filtered = all.filter(
        /* Garde les demandes correspondant à la recherche et aux filtres sélectionnés. */
        (lv) => {
        if (q && !normalizeSearchText(`${lv.id} ${lv.leaveType} ${translateLeaveType(lv.leaveType)} ${lv.status} ${translateStatus(lv.status)} ${lv.reason} ${lv.startDate}`).includes(q)) return false;
        if (state.status && lv.status !== state.status) return false;
        if (state.leaveType && lv.leaveType !== state.leaveType) return false;
        if (state.date && (state.date < lv.startDate || state.date > lv.endDate)) return false;
        return true;
    });

    filtered.sort(
        /* Compare deux demandes selon la colonne et le sens de tri choisis. */
        (a, b) => {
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

// Affiche les statistiques, filtres et demandes de congé personnelles.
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
                    <span>${escapeHtml(t('employeePortal.leaves.heading'))}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="emp-export-leaves-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                    <button type="button" id="emp-add-leave-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('plus', 'h-4 w-4')}
                        <span>${escapeHtml(t('employeePortal.leaves.submitBtn'))}</span>
                    </button>
                </div>
            </div>

            <!-- Leave Summary -->
            <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.kpis.total'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(stats.total)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.kpis.pending'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${formatNumber(stats.pending)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.kpis.approved'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(stats.approved)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.kpis.rejected'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${formatNumber(stats.rejected)}</p>
                </div>
                <div class="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.leaves.kpis.approvedDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(t('common.dayShort', { count: stats.totalApprovedDays }))}</p>
                </div>
            </div>

            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <div class="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        ${['', ...LEAVE_STATUSES].map(
                            /* Construit un onglet pour chaque statut et marque celui actif. */
                            (st) => `
                            <button type="button" data-emp-leave-tab="${escapeHtml(st)}" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.status === st ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                                ${escapeHtml(st ? translateStatus(st) : t('common.all'))}
                            </button>
                        `).join('')}
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        <select id="emp-leave-type-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('employeePortal.leaves.allLeaveTypes'))}</option>
                            ${LEAVE_TYPES.map(
                                /* Crée une option de filtre pour chaque type de congé. */
                                (typeOpt) => `<option value="${escapeHtml(typeOpt)}" ${state.leaveType === typeOpt ? 'selected' : ''}>${escapeHtml(translateLeaveType(typeOpt))}</option>`).join('')}
                        </select>

                        <input id="emp-leave-date-filter" type="date" value="${escapeHtml(state.date)}" title="${escapeHtml(t('employeePortal.leaves.filterDateTitle'))}" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">

                        ${(state.search || state.status || state.leaveType || state.date) ? `
                            <button type="button" id="emp-leave-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">${escapeHtml(t('common.reset'))}</button>
                        ` : ''}
                    </div>
                </div>

                <div id="emp-leaves-table-host"></div>
            </section>
        </div>
    `;

    bindEvents(employee, all, filtered);
}

// Relie les formulaires, filtres, actions et contrôles de pagination des congés.
function bindEvents(employee, all, filtered) {
    document.getElementById('emp-add-leave-btn')?.addEventListener('click',
        // Ouvre une nouvelle demande de congé pour l'employé.
        () => openSubmitLeaveModal(employee));

    document.getElementById('emp-export-leaves-btn')?.addEventListener('click',
        // Exporte les demandes filtrées de l'employé au format CSV.
        () => {
        if (!filtered.length) {
            toastError(t('employeePortal.leaves.noExportToast'));
            return;
        }
        exportEmployeeLeavesToCsv(employee, filtered);
        toastSuccess(t('employeePortal.leaves.exportedToast', { count: filtered.length }));
    });

    document.querySelectorAll('[data-emp-leave-tab]').forEach(
        // Relie chaque onglet au filtre de statut correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Applique le statut choisi puis revient à la première page.
            () => {
            state.status = btn.getAttribute('data-emp-leave-tab');
            state.page = 1;
            renderPage();
        });
    });

    document.getElementById('emp-leave-type-filter')?.addEventListener('change',
        // Applique le filtre de type de congé choisi.
        (e) => {
        state.leaveType = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-leave-date-filter')?.addEventListener('change',
        // Filtre les demandes qui couvrent la date choisie.
        (e) => {
        state.date = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-leave-clear-filters')?.addEventListener('click',
        // Efface la recherche et tous les filtres de congé.
        () => {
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
                label: t('employeePortal.leaves.colRequestId'),
                sortable: true,
                render: /* Affiche l'identifiant de la demande. */
                    (lv) => `<span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(lv.id)}</span>`,
            },
            {
                key: 'leaveType',
                label: t('employeePortal.leaves.colLeaveType'),
                sortable: true,
                render: /* Affiche le type de congé traduit. */
                    (lv) => `<span class="text-xs font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(translateLeaveType(lv.leaveType))}</span>`,
            },
            {
                key: 'startDate',
                label: t('employeePortal.leaves.colStartDate'),
                sortable: true,
                render: /* Formate la date de début du congé. */
                    (lv) => `<span class="tabular-nums text-xs">${formatDate(lv.startDate)}</span>`,
            },
            {
                key: 'endDate',
                label: t('employeePortal.leaves.colEndDate'),
                sortable: true,
                render: /* Formate la date de fin du congé. */
                    (lv) => `<span class="tabular-nums text-xs">${formatDate(lv.endDate)}</span>`,
            },
            {
                key: 'days',
                label: t('employeePortal.leaves.colDays'),
                sortable: true,
                render: /* Affiche la durée du congé en jours. */
                    (lv) => `<span class="tabular-nums text-xs font-semibold">${escapeHtml(t('common.dayShort', { count: lv.days }))}</span>`,
            },
            {
                key: 'requestDate',
                label: t('employeePortal.leaves.colSubmitted'),
                sortable: true,
                render: /* Formate la date de dépôt de la demande. */
                    (lv) => `<span class="tabular-nums text-xs text-slate-500 dark:text-slate-400">${formatDate(lv.requestDate)}</span>`,
            },
            {
                key: 'status',
                label: t('employeePortal.leaves.colStatus'),
                sortable: true,
                render: /* Affiche le statut de la demande sous forme de badge. */
                    (lv) => renderStatusBadge(lv.status),
            },
            {
                key: 'reviewNote',
                label: t('employeePortal.leaves.colReviewNote'),
                render: /* Affiche la note de révision ou un tiret si elle est absente. */
                    (lv) => `<span class="block max-w-[180px] truncate text-xs text-slate-500 dark:text-slate-400" title="${escapeHtml(lv.reviewNote || '')}">${escapeHtml(lv.reviewNote || '—')}</span>`,
            },
            {
                key: 'actions',
                label: t('employeePortal.leaves.colActions'),
                align: 'right',
                render: /* Construit les boutons de consultation et d'annulation disponibles. */
                    (lv) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-emp-leave-view="${escapeHtml(lv.id)}" title="${escapeHtml(t('employeePortal.leaves.viewRequest'))}" class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            ${icon('eye', 'h-4 w-4')}
                        </button>
                        ${lv.status === 'Pending' ? `
                            <button type="button" data-emp-leave-cancel="${escapeHtml(lv.id)}" title="${escapeHtml(t('employeePortal.leaves.cancelPendingTitle'))}" class="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50">
                                ${escapeHtml(t('common.cancel'))}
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
            // Affiche la page de demandes choisie.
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
            iconName: state.search ? 'search' : 'calendar-days',
            title: all.length === 0 ? t('employeePortal.leaves.emptyTitle') : t('employeePortal.leaves.emptyFilteredTitle'),
            description: all.length === 0
                ? t('employeePortal.leaves.emptyDesc')
                : t('employeePortal.leaves.emptyFilteredDesc'),
        },
    });

    const leaveMap = new Map(all.map(
        /* Associe chaque identifiant de demande à ses informations. */
        (l) => [l.id, l]));

    host?.querySelectorAll('[data-emp-leave-view]').forEach(
        // Relie les boutons de consultation à la demande correspondante.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre les détails de la demande personnelle sélectionnée.
            () => {
            const lv = leaveMap.get(btn.getAttribute('data-emp-leave-view'));
            if (lv) openLeaveViewModal(lv);
        });
    });

    host?.querySelectorAll('[data-emp-leave-cancel]').forEach(
        // Relie les boutons d'annulation aux demandes encore en attente.
        (btn) => {
        btn.addEventListener('click',
            // Demande confirmation puis annule le congé en attente sélectionné.
            async () => {
            const id = btn.getAttribute('data-emp-leave-cancel');
            const lv = leaveMap.get(id);
            if (!lv) return;

            const confirmed = await confirmDialog({
                title: t('employeePortal.leaves.cancelConfirmTitle'),
                message: t('employeePortal.leaves.cancelConfirmMsg', {
                    type: translateLeaveType(lv.leaveType),
                    id: lv.id,
                    start: formatDate(lv.startDate),
                    end: formatDate(lv.endDate),
                }),
                confirmLabel: t('employeePortal.leaves.cancelConfirmBtn'),
                variant: 'danger',
            });
            if (!confirmed) return;

            try {
                cancelPendingLeaveRequest(lv.id, employee.id);
                toastSuccess(t('employeePortal.leaves.cancelledToast', { id: lv.id }));
                pageContext?.refreshShell?.();
                renderPage();
            } catch (err) {
                toastError(err.message || t('employeePortal.leaves.unableCancel'));
            }
        });
    });
}

initEmployeePage({
    activePage: 'leaves',
    titleKey: 'nav.myLeaves',
    breadcrumbs: [{ labelKey: 'nav.leaves' }],
    onSearch:
        // Met à jour la recherche personnelle et réinitialise la pagination.
        (val) => {
        state.search = val;
        state.page = 1;
        renderPage();
    },
    renderContent:
        // Mémorise le contexte employé et ouvre éventuellement le formulaire de demande.
        (ctx) => {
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
