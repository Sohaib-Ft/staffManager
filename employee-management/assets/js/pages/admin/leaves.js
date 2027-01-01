import { renderDataTable } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { approveLeaveWithConflictPrompt } from '../../components/leave-approval.js';
import { closeModal, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { t, translateLeaveType, translateStatus } from '../../i18n/index.js';
import { getEmployeesEnriched } from '../../services/employee.service.js';
import {
    createLeaveRequest,
    exportLeavesToCsv,
    getLeavesEnriched,
    getLeaveStatistics,
    LEAVE_STATUSES,
    LEAVE_TYPES,
    reviewLeaveRequest,
} from '../../services/leave.service.js';
import { formatDate, formatNumber, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getDaysBetweenInclusive, getTodayISO, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

let pageContext = null;

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    employeeId: '',
    leaveType: '',
    status: '',
    date: '',
    sortKey: 'requestDate',
    sortDir: 'desc',
    page: 1,
    pageSize: 10,
};

// Retourne le nom affiché pour l'administrateur qui examine les demandes.
function getAdminReviewerName() {
    return pageContext?.settings?.adminProfile?.displayName || pageContext?.user?.name || 'Administrator';
}

// Formate une durée de congé ou indique que la période est invalide.
function formatDurationLabel(days) {
    return days > 0 ? t(days > 1 ? 'common.dayMany' : 'common.dayOne', { count: days }) : t('leaves.invalidRange');
}

// Affiche le formulaire de création d'une demande de congé.
function openCreateLeaveModal() {
    const employees = getEmployeesEnriched();
    const today = getTodayISO();

    const bodyHtml = `
        <form id="leave-form" novalidate class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.employee'))} <span class="text-rose-500">*</span></label>
                    <select name="employeeId" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <option value="">${escapeHtml(t('leaves.selectEmployee'))}</option>
                        ${employees.map(
                            /* Crée une option pour chaque employé pouvant demander un congé. */
                            (e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.fullName)} (${escapeHtml(e.id)})</option>`).join('')}
                    </select>
                    <p data-error-for="employeeId" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.leaveType'))} <span class="text-rose-500">*</span></label>
                    <select name="leaveType" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        ${LEAVE_TYPES.map(
                            /* Crée une option traduite pour chaque type de congé. */
                            (typeOpt) => `<option value="${escapeHtml(typeOpt)}">${escapeHtml(translateLeaveType(typeOpt))}</option>`).join('')}
                    </select>
                    <p data-error-for="leaveType" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.startDate'))} <span class="text-rose-500">*</span></label>
                    <input name="startDate" id="leave-start" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="startDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.endDate'))} <span class="text-rose-500">*</span></label>
                    <input name="endDate" id="leave-end" type="date" required value="${today}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    <p data-error-for="endDate" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.duration'))}</label>
                    <div id="leave-days-preview" class="mt-1.5 flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        ${escapeHtml(formatDurationLabel(1))}
                    </div>
                </div>
            </div>

            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.reason'))} <span class="text-rose-500">*</span></label>
                <textarea name="reason" rows="3" required placeholder="${escapeHtml(t('leaves.reasonPlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"></textarea>
                <p data-error-for="reason" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>
        </form>
    `;

    openModal({
        title: t('leaves.createModalTitle'),
        subtitle: t('leaves.createModalSubtitle'),
        size: 'md',
        bodyHtml,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" form="leave-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${escapeHtml(t('leaves.submitRequest'))}</button>
        `,
        onMount:
            // Prépare l'aperçu de durée et relie l'envoi du formulaire.
            (root) => {
            const form = root.querySelector('#leave-form');
            const startInput = root.querySelector('#leave-start');
            const endInput = root.querySelector('#leave-end');
            const preview = root.querySelector('#leave-days-preview');

            // Recalcule la durée affichée selon les dates choisies.
            const syncDays = () => {
                const days = getDaysBetweenInclusive(startInput.value, endInput.value);
                preview.textContent = formatDurationLabel(days);
            };
            startInput?.addEventListener('input', syncDays);
            endInput?.addEventListener('input', syncDays);

            form?.addEventListener('submit',
                // Crée la demande de congé et affiche le résultat de l'enregistrement.
                (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    createLeaveRequest({
                        employeeId: fd.get('employeeId'),
                        leaveType: fd.get('leaveType'),
                        startDate: fd.get('startDate'),
                        endDate: fd.get('endDate'),
                        reason: fd.get('reason'),
                    });
                    closeModal();
                    toastSuccess(t('leaves.createdToast'));
                    pageContext?.refreshShell?.();
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || t('leaves.unableSubmit'));
                }
            });
        },
    });
}

// Affiche les détails d'une demande et les actions de validation si elle est en attente.
function openLeaveDetailModal(leave) {
    const isPending = leave.status === 'Pending';

    const bodyHtml = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div class="flex items-center gap-3">
                    ${renderAvatar({ firstName: leave.firstName, lastName: leave.lastName, photo: leave.employeePhoto }, 'h-11 w-11 text-sm')}
                    <div>
                        <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(leave.employeeName)}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(leave.departmentName)} · <span class="font-mono">${escapeHtml(leave.employeeId)}</span></p>
                    </div>
                </div>
                ${renderStatusBadge(leave.status)}
            </div>

            <dl class="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('leaves.colLeaveType'))}</dt>
                    <dd class="mt-1 font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(translateLeaveType(leave.leaveType))}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('leaves.duration'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(formatDurationLabel(leave.days))}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('leaves.startDate'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.startDate)}</dd>
                </div>
                <div>
                    <dt class="text-slate-400">${escapeHtml(t('leaves.endDate'))}</dt>
                    <dd class="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">${formatDate(leave.endDate)}</dd>
                </div>
            </dl>

            <div>
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.reason'))}</p>
                <p class="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">${escapeHtml(leave.reason)}</p>
            </div>

            ${isPending ? `
                <div>
                    <label for="leave-review-note" class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('leaves.reviewNoteLabel'))}</label>
                    <textarea id="leave-review-note" rows="2" placeholder="${escapeHtml(t('leaves.reviewNotePlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"></textarea>
                </div>
            ` : `
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                    <p class="font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(t('leaves.reviewedBy', { name: leave.reviewedBy || t('nav.admin'), date: formatDate(leave.reviewedAt) }))}</p>
                    ${leave.reviewNote ? `<p class="mt-1 text-slate-600 dark:text-slate-400">${escapeHtml(leave.reviewNote)}</p>` : ''}
                </div>
            `}
        </div>
    `;

    const footerHtml = isPending
        ? `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.close'))}</button>
            <button type="button" id="modal-reject-leave" class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">${escapeHtml(t('leaves.reject'))}</button>
            <button type="button" id="modal-approve-leave" class="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">${escapeHtml(t('leaves.approve'))}</button>
        `
        : `<button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.close'))}</button>`;

    openModal({
        title: t('leaves.detailTitle', { id: leave.id }),
        subtitle: t('leaves.detailSubtitle', { date: formatDate(leave.requestDate) }),
        size: 'md',
        bodyHtml,
        footerHtml,
        onMount:
            // Relie les commandes d'approbation et de refus de la demande.
            (root) => {
            // Lit la note puis approuve le congé avec résolution explicite des conflits.
            const handleApprove = () => {
                const note = root.querySelector('#leave-review-note')?.value || '';
                closeModal();
                approveLeaveWithConflictPrompt({
                    leave,
                    reviewNote: note,
                    reviewerName: getAdminReviewerName(),
                    onSuccess:
                        // Actualise la navigation et les demandes après approbation.
                        () => {
                        pageContext?.refreshShell?.();
                        renderPage();
                    },
                });
            };

            // Refuse la demande avec la note de révision puis actualise les résultats.
            const handleReject = () => {
                const note = root.querySelector('#leave-review-note')?.value || '';
                try {
                    reviewLeaveRequest(leave.id, 'Rejected', note, getAdminReviewerName());
                    closeModal();
                    toastSuccess(t('leaves.rejectedToast', { id: leave.id }));
                    pageContext?.refreshShell?.();
                    renderPage();
                } catch (err) {
                    toastError(err.message);
                }
            };

            root.querySelector('#modal-approve-leave')?.addEventListener('click', handleApprove);
            root.querySelector('#modal-reject-leave')?.addEventListener('click', handleReject);
        },
    });
}

// Filters leave requests by employee, type, status, and date.
// Filtre et trie les demandes selon les filtres actifs.
function getFilteredLeaves() {
    const all = getLeavesEnriched();
    const q = normalizeSearchText(state.search);
    const filtered = all.filter(
        /* Garde les demandes correspondant à la recherche et aux filtres choisis. */
        (lv) => {
        if (q && !normalizeSearchText(`${lv.employeeName} ${lv.leaveType} ${translateLeaveType(lv.leaveType)} ${lv.status} ${translateStatus(lv.status)}`).includes(q)) return false;
        if (state.employeeId && lv.employeeId !== state.employeeId) return false;
        if (state.leaveType && lv.leaveType !== state.leaveType) return false;
        if (state.status && lv.status !== state.status) return false;
        if (state.date && (state.date < lv.startDate || state.date > lv.endDate)) return false;
        return true;
    });

    filtered.sort(
        /* Compare deux demandes selon la colonne et le sens de tri sélectionnés. */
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

// Affiche les statistiques, filtres et demandes de congé correspondantes.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const employees = getEmployeesEnriched();
    const stats = getLeaveStatistics();
    const { all, filtered } = getFilteredLeaves();

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('calendar-days', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('leaves.heading'))}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="export-leaves-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                    <button type="button" id="add-leave-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('plus', 'h-4 w-4')}
                        <span>${escapeHtml(t('leaves.newRequest'))}</span>
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.totalRequests'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(stats.total)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.pendingReview'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">${formatNumber(stats.pending)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.approved'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(stats.approved)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.rejected'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">${formatNumber(stats.rejected)}</p>
                </div>
                <div class="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('leaves.approvedDays'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(t('common.dayShort', { count: stats.totalApprovedDays }))}</p>
                </div>
            </div>

            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <div class="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        ${['', ...LEAVE_STATUSES].map(
                            /* Construit un onglet de statut et indique s'il est actif. */
                            (st) => `
                            <button type="button" data-leave-tab="${escapeHtml(st)}" class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${state.status === st ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}">
                                ${escapeHtml(st ? translateStatus(st) : t('common.all'))}
                            </button>
                        `).join('')}
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        <select id="leave-emp-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('leaves.allEmployees'))}</option>
                            ${employees.map(
                                /* Crée une option de filtre pour chaque employé. */
                                (e) => `<option value="${escapeHtml(e.id)}" ${state.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.fullName)}</option>`).join('')}
                        </select>

                        <select id="leave-type-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <option value="">${escapeHtml(t('leaves.allLeaveTypes'))}</option>
                            ${LEAVE_TYPES.map(
                                /* Crée une option traduite pour chaque type de congé. */
                                (typeOpt) => `<option value="${escapeHtml(typeOpt)}" ${state.leaveType === typeOpt ? 'selected' : ''}>${escapeHtml(translateLeaveType(typeOpt))}</option>`).join('')}
                        </select>

                        <input id="leave-date-filter" type="date" value="${escapeHtml(state.date)}" title="${escapeHtml(t('leaves.filterDateTitle'))}" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">

                        ${(state.search || state.employeeId || state.leaveType || state.status || state.date) ? `
                            <button type="button" id="leave-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">${escapeHtml(t('common.reset'))}</button>
                        ` : ''}
                    </div>
                </div>

                <div id="leaves-table-host"></div>
            </section>
        </div>
    `;

    bindEvents(all, filtered);
}

// Relie les filtres, commandes du tableau et contrôles de pagination des congés.
function bindEvents(all, filtered) {
    document.getElementById('add-leave-btn')?.addEventListener('click', openCreateLeaveModal);

    document.getElementById('export-leaves-btn')?.addEventListener('click',
        // Exporte les demandes filtrées vers un fichier CSV.
        () => {
        if (!filtered.length) {
            toastError(t('leaves.noExportToast'));
            return;
        }
        exportLeavesToCsv(filtered);
        toastSuccess(t('leaves.exportedToast', { count: filtered.length }));
    });

    document.querySelectorAll('[data-leave-tab]').forEach(
        // Relie chaque onglet au filtre de statut correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Applique le statut choisi puis revient à la première page.
            () => {
            state.status = btn.getAttribute('data-leave-tab');
            state.page = 1;
            renderPage();
        });
    });

    document.getElementById('leave-emp-filter')?.addEventListener('change',
        // Applique le filtre de l'employé sélectionné.
        (e) => {
        state.employeeId = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('leave-type-filter')?.addEventListener('change',
        // Applique le filtre du type de congé sélectionné.
        (e) => {
        state.leaveType = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('leave-date-filter')?.addEventListener('change',
        // Applique le filtre de date aux demandes qui couvrent cette journée.
        (e) => {
        state.date = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('leave-clear-filters')?.addEventListener('click',
        // Efface la recherche et tous les filtres des demandes.
        () => {
        state.search = '';
        setGlobalSearchValue('', { notify: false });
        state.employeeId = '';
        state.leaveType = '';
        state.status = '';
        state.date = '';
        state.page = 1;
        renderPage();
    });

    const host = document.getElementById('leaves-table-host');
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'id',
                label: t('leaves.colId'),
                sortable: true,
                render: /* Affiche l'identifiant de la demande de congé. */
                    (lv) => `<span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(lv.id)}</span>`,
            },
            {
                key: 'employeeName',
                label: t('leaves.colEmployee'),
                sortable: true,
                render: /* Affiche le nom de l'employé et son département. */
                    (lv) => `
                    <div class="flex items-center gap-2.5">
                        ${renderAvatar({ firstName: lv.firstName, lastName: lv.lastName, photo: lv.employeePhoto }, 'h-8 w-8 text-xs')}
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(lv.employeeName)}</p>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(lv.departmentName)}</p>
                        </div>
                    </div>
                `,
            },
            {
                key: 'leaveType',
                label: t('leaves.colLeaveType'),
                sortable: true,
                render: /* Affiche le type de congé traduit. */
                    (lv) => `<span class="text-xs font-medium text-slate-800 dark:text-slate-200">${escapeHtml(translateLeaveType(lv.leaveType))}</span>`,
            },
            {
                key: 'startDate',
                label: t('leaves.colDates'),
                sortable: true,
                render: /* Affiche les dates de début et de fin formatées. */
                    (lv) => `<span class="tabular-nums text-xs">${formatDate(lv.startDate)} – ${formatDate(lv.endDate)}</span>`,
            },
            {
                key: 'days',
                label: t('leaves.colDays'),
                sortable: true,
                render: /* Affiche le nombre de jours de la demande. */
                    (lv) => `<span class="tabular-nums text-xs font-semibold">${escapeHtml(t('common.dayShort', { count: lv.days }))}</span>`,
            },
            {
                key: 'requestDate',
                label: t('leaves.colRequested'),
                sortable: true,
                render: /* Affiche la date de dépôt de la demande. */
                    (lv) => `<span class="tabular-nums text-xs text-slate-500 dark:text-slate-400">${formatDate(lv.requestDate)}</span>`,
            },
            {
                key: 'status',
                label: t('leaves.colStatus'),
                sortable: true,
                render: /* Affiche le statut de la demande sous forme de badge. */
                    (lv) => renderStatusBadge(lv.status),
            },
            {
                key: 'actions',
                label: t('leaves.colActions'),
                align: 'right',
                render: /* Construit les boutons de consultation et de décision de la demande. */
                    (lv) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-leave-view="${escapeHtml(lv.id)}" title="${escapeHtml(t('leaves.viewRequest'))}" class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            ${icon('eye', 'h-4 w-4')}
                        </button>
                        ${lv.status === 'Pending' ? `
                            <button type="button" data-leave-approve="${escapeHtml(lv.id)}" title="${escapeHtml(t('leaves.approveRequest'))}" class="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50">
                                ${icon('check', 'h-4 w-4')}
                            </button>
                            <button type="button" data-leave-reject="${escapeHtml(lv.id)}" title="${escapeHtml(t('leaves.rejectRequest'))}" class="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50">
                                ${icon('x', 'h-4 w-4')}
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
            // Enregistre la page choisie et actualise la liste des demandes.
            (next) => {
            state.page = next;
            renderPage();
        },
        onPageSizeChange:
            // Applique la taille de page sélectionnée et revient au début.
            (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderPage();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'calendar-days',
            title: state.search
                ? t('common.noSearchMatchTitle', { query: state.search })
                : all.length === 0 ? t('leaves.emptyTitle') : t('leaves.emptyFilteredTitle'),
            description: state.search
                ? t('common.noSearchMatchDesc')
                : all.length === 0
                ? t('leaves.emptyDesc')
                : t('leaves.emptyFilteredDesc'),
        },
    });

    const leaveMap = new Map(all.map(
        /* Associe chaque identifiant de demande à ses informations. */
        (l) => [l.id, l]));

    host?.querySelectorAll('[data-leave-view]').forEach(
        // Relie les boutons de consultation aux demandes correspondantes.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre les détails de la demande sélectionnée.
            () => {
            const lv = leaveMap.get(btn.getAttribute('data-leave-view'));
            if (lv) openLeaveDetailModal(lv);
        });
    });

    host?.querySelectorAll('[data-leave-approve]').forEach(
        // Relie les boutons d'approbation aux demandes correspondantes.
        (btn) => {
        btn.addEventListener('click',
            // Approuve la demande ou demande comment résoudre les conflits.
            () => {
            const lv = leaveMap.get(btn.getAttribute('data-leave-approve'));
            if (!lv) return;
            approveLeaveWithConflictPrompt({
                leave: lv,
                reviewerName: getAdminReviewerName(),
                onSuccess:
                    // Rafraîchit la navigation et la liste après approbation.
                    () => {
                    pageContext?.refreshShell?.();
                    renderPage();
                },
            });
        });
    });

    host?.querySelectorAll('[data-leave-reject]').forEach(
        // Relie les boutons de refus aux demandes correspondantes.
        (btn) => {
        btn.addEventListener('click',
            // Refuse la demande puis actualise les résultats affichés.
            () => {
            const id = btn.getAttribute('data-leave-reject');
            try {
                reviewLeaveRequest(id, 'Rejected', '', getAdminReviewerName());
                toastSuccess(t('leaves.rejectedToast', { id }));
                pageContext?.refreshShell?.();
                renderPage();
            } catch (err) {
                toastError(err.message);
            }
        });
    });
}

// Filtre les demandes selon le nom de l'employé, le type ou le statut.
function handleGlobalSearch(value) {
    state.search = value;
    state.page = 1;
    renderPage();
}

initAdminPage({
    activePage: 'leaves',
    titleKey: 'leaves.pageTitle',
    breadcrumbs: [{ labelKey: 'nav.leaves' }],
    onSearch: handleGlobalSearch,
    renderContent:
        // Mémorise le contexte et applique le statut éventuellement transmis par l'adresse.
        (ctx) => {
        pageContext = ctx;
        const params = new URLSearchParams(window.location.search);
        if (params.get('status')) {
            state.status = params.get('status');
        }
        renderPage();
    },
});
