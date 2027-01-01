import { renderDataTable } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { t, translateStatus } from '../../i18n/index.js';
import {
    assignEmployeesToDepartment,
    createDepartment,
    deleteDepartment,
    getAllDepartments,
    getDepartmentsWithCounts,
    updateDepartment,
} from '../../services/department.service.js';
import { getAllEmployees, getEmployeesEnriched } from '../../services/employee.service.js';
import { formatDate, formatNumber, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    status: '',
    sortKey: 'id',
    sortDir: 'asc',
    page: 1,
    pageSize: 10,
};

// Affiche le formulaire de création ou de modification d'un département.
function openDepartmentModal(department = null) {
    const isEdit = Boolean(department);
    const employees = getAllEmployees();
    const data = department || {
        name: '',
        description: '',
        managerId: '',
        createdAt: getTodayISO(),
        status: 'Active',
    };

    const bodyHtml = `
        <form id="department-form" novalidate class="space-y-4">
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.deptName'))} <span class="text-rose-500">*</span></label>
                <input name="name" type="text" required value="${escapeHtml(data.name)}" placeholder="${escapeHtml(t('departments.deptNamePlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                <p data-error-for="name" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.description'))}</label>
                <textarea name="description" rows="3" placeholder="${escapeHtml(t('departments.descriptionPlaceholder'))}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">${escapeHtml(data.description)}</textarea>
            </div>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.manager'))}</label>
                    <select name="managerId" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <option value="">${escapeHtml(t('common.unassigned'))}</option>
                        ${employees.map(
                            /* Crée une option de responsable pour chaque employé. */
                            (e) => `<option value="${escapeHtml(e.id)}" ${data.managerId === e.id ? 'selected' : ''}>${escapeHtml(`${e.firstName} ${e.lastName}`)} (${escapeHtml(e.jobTitle)})</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.colStatus'))} <span class="text-rose-500">*</span></label>
                    <select name="status" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <option value="Active" ${data.status === 'Active' ? 'selected' : ''}>${escapeHtml(translateStatus('Active'))}</option>
                        <option value="Inactive" ${data.status === 'Inactive' ? 'selected' : ''}>${escapeHtml(translateStatus('Inactive'))}</option>
                    </select>
                    <p data-error-for="status" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.creationDate'))}</label>
                <input name="createdAt" type="date" value="${escapeHtml(data.createdAt)}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            </div>
        </form>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
        <button type="submit" form="department-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${escapeHtml(isEdit ? t('common.saveChanges') : t('departments.createBtn'))}</button>
    `;

    openModal({
        title: isEdit ? t('departments.editTitle', { id: department.id }) : t('departments.createTitle'),
        subtitle: t('departments.modalSubtitle'),
        size: 'md',
        bodyHtml,
        footerHtml,
        onMount:
            // Relie le formulaire à la sauvegarde du département.
            (root) => {
            const form = root.querySelector('#department-form');
            form?.addEventListener('submit',
                // Valide les champs puis crée ou met à jour le département.
                (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                const payload = {
                    name: fd.get('name'),
                    description: fd.get('description'),
                    managerId: fd.get('managerId'),
                    status: fd.get('status'),
                    createdAt: fd.get('createdAt'),
                };

                try {
                    const saved = isEdit ? updateDepartment(department.id, payload) : createDepartment(payload);
                    closeModal();
                    toastSuccess(t(isEdit ? 'departments.updatedToast' : 'departments.createdToast', { name: saved.name }));
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || t('departments.unableSave'));
                }
            });
        },
    });
}

// Affiche les membres du département et permet d'y affecter d'autres employés.
function openDepartmentDetailsModal(dept) {
    const allEmployees = getEmployeesEnriched();
    const members = allEmployees.filter(
        /* Garde les employés appartenant à ce département. */
        (e) => e.departmentId === dept.id);
    const otherEmployees = allEmployees.filter(
        /* Garde les employés qui peuvent être affectés à ce département. */
        (e) => e.departmentId !== dept.id);
    const managerLabel = dept.managerName === 'Unassigned' ? t('common.unassigned') : dept.managerName;

    const bodyHtml = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                    <div class="flex items-center gap-2">
                        <span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(dept.id)}</span>
                        ${renderStatusBadge(dept.status)}
                    </div>
                    <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(dept.description || t('departments.noDescription'))}</p>
                </div>
                <div class="text-end text-xs text-slate-500 dark:text-slate-400">
                    <p>${escapeHtml(t('departments.managerPrefix'))} <strong class="text-slate-900 dark:text-slate-100">${escapeHtml(managerLabel)}</strong></p>
                    <p class="mt-1">${escapeHtml(t('departments.createdPrefix'))} <strong class="text-slate-900 dark:text-slate-100">${formatDate(dept.createdAt)}</strong></p>
                </div>
            </div>

            <div>
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(t('departments.membersHeading', { count: members.length }))}</h3>
                ${members.length ? `
                    <div class="mt-2.5 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        ${members.map(
                            /* Présente un membre avec son profil et son statut. */
                            (m) => `
                            <div class="flex items-center justify-between gap-3 px-3.5 py-2.5">
                                <a href="employee-details.html?id=${encodeURIComponent(m.id)}" class="flex min-w-0 items-center gap-3 hover:opacity-80">
                                    ${renderAvatar(m, 'h-8 w-8 text-xs')}
                                    <div class="min-w-0">
                                        <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(m.fullName)}</p>
                                        <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(m.jobTitle)}</p>
                                    </div>
                                </a>
                                ${renderStatusBadge(m.status)}
                            </div>
                        `).join('')}
                    </div>
                ` : `<p class="mt-2.5 rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800">${escapeHtml(t('departments.noMembers'))}</p>`}
            </div>

            ${otherEmployees.length ? `
                <form id="assign-emp-form" class="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.assignHeading', { name: dept.name }))}</label>
                    <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('departments.assignHint'))}</p>
                    <div class="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                        ${otherEmployees.map(
                            /* Présente un employé qui peut être affecté au département. */
                            (emp) => `
                            <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800">
                                <span class="flex items-center gap-2">
                                    <input type="checkbox" name="employeeIds" value="${escapeHtml(emp.id)}" class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-slate-800 dark:text-slate-200">${escapeHtml(emp.fullName)}</span>
                                </span>
                                <span class="text-[11px] text-slate-400">${escapeHtml(emp.departmentName)}</span>
                            </label>
                        `).join('')}
                    </div>
                    <div class="mt-3 flex justify-end">
                        <button type="submit" class="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">${escapeHtml(t('departments.assignBtn'))}</button>
                    </div>
                </form>
            ` : ''}
        </div>
    `;

    openModal({
        title: dept.name,
        subtitle: t('departments.detailsSubtitle', { total: dept.employeeCount, active: dept.activeEmployeeCount }),
        size: 'lg',
        bodyHtml,
        footerHtml: `<button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.close'))}</button>`,
        onMount:
            // Relie le formulaire d'affectation à la sélection des employés.
            (root) => {
            const form = root.querySelector('#assign-emp-form');
            form?.addEventListener('submit',
                // Affecte les employés sélectionnés et actualise la page.
                (e) => {
                e.preventDefault();
                const selected = Array.from(form.querySelectorAll('input[name="employeeIds"]:checked')).map(
                    /* Récupère l'identifiant de chaque employé sélectionné. */
                    (el) => el.value);
                if (!selected.length) {
                    toastError(t('departments.selectAtLeastOne'));
                    return;
                }
                const count = assignEmployeesToDepartment(dept.id, selected);
                closeModal();
                toastSuccess(t('departments.assignedToast', { count, name: dept.name }));
                renderPage();
            });
        },
    });
}

// Supprime un département vide ou demande de réaffecter ses employés avant suppression.
async function handleDeleteDepartment(dept) {
    const allDepts = getAllDepartments();
    const otherDepts = allDepts.filter(
        /* Trouve les départements de destination possibles. */
        (d) => d.id !== dept.id);

    if (dept.employeeCount === 0) {
        const confirmed = await confirmDialog({
            title: t('departments.deleteConfirmTitle'),
            message: t('departments.deleteConfirmMsg', { name: dept.name, id: dept.id }),
            confirmLabel: t('departments.deleteConfirmTitle'),
            variant: 'danger',
        });
        if (!confirmed) return;

        try {
            deleteDepartment(dept.id);
            toastSuccess(t('departments.deletedToast', { name: dept.name }));
            renderPage();
        } catch (err) {
            toastError(err.message);
        }
        return;
    }

    if (otherDepts.length === 0) {
        toastError(t('departments.cannotDeleteLast', { name: dept.name, count: dept.employeeCount }));
        return;
    }

    openModal({
        title: t('departments.reassignTitle', { name: dept.name }),
        subtitle: t('departments.reassignSubtitle', { count: dept.employeeCount }),
        size: 'sm',
        bodyHtml: `
            <form id="reassign-delete-form" class="space-y-4">
                <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    ${escapeHtml(t('departments.reassignBody', { count: dept.employeeCount, name: dept.name }))}
                </p>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('departments.reassignTo'))} <span class="text-rose-500">*</span></label>
                    <select name="reassignTo" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                                        ${otherDepts.map(
                                            /* Crée une option de réaffectation pour chaque autre département. */
                                            (d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('')}
                    </select>
                </div>
            </form>
        `,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">${escapeHtml(t('common.cancel'))}</button>
            <button type="submit" form="reassign-delete-form" class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">${escapeHtml(t('departments.reassignBtn'))}</button>
        `,
        onMount:
            // Relie le formulaire à la réaffectation et à la suppression du département.
            (root) => {
            root.querySelector('#reassign-delete-form')?.addEventListener('submit',
                // Déplace les employés vers le département choisi puis supprime l'ancien.
                (e) => {
                e.preventDefault();
                const targetDeptId = new FormData(e.target).get('reassignTo');
                try {
                    deleteDepartment(dept.id, targetDeptId);
                    closeModal();
                    toastSuccess(t('departments.reassignedDeletedToast', { name: dept.name }));
                    renderPage();
                } catch (err) {
                    toastError(err.message);
                }
            });
        },
    });
}

// Affiche les statistiques, filtres et tableau des départements.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const allDepts = getDepartmentsWithCounts();
    const q = normalizeSearchText(state.search);
    const filtered = allDepts.filter(
        /* Retient les départements correspondant à la recherche et au statut choisi. */
        (d) => {
        if (q && !normalizeSearchText(`${d.name} ${d.managerName}`).includes(q)) return false;
        if (state.status && d.status !== state.status) return false;
        return true;
    });

    filtered.sort(
        /* Compare deux départements selon la colonne et le sens de tri choisis. */
        (a, b) => {
        const key = state.sortKey;
        if (key === 'employeeCount') {
            const valA = Number(a.employeeCount) || 0;
            const valB = Number(b.employeeCount) || 0;
            return state.sortDir === 'asc' ? valA - valB : valB - valA;
        }
        const valA = a[key] ?? '';
        const valB = b[key] ?? '';
        const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
        return state.sortDir === 'asc' ? cmp : -cmp;
    });

    const totalAssigned = allDepts.reduce(
        /* Additionne les effectifs de tous les départements. */
        (s, d) => s + d.employeeCount, 0);
    const activeDepts = allDepts.filter(
        /* Compte les départements au statut actif. */
        (d) => d.status === 'Active').length;

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('building-2', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('departments.title'))}</span>
                </p>
                <button type="button" id="add-dept-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                    ${icon('plus', 'h-4 w-4')}
                    <span>${escapeHtml(t('departments.addDepartment'))}</span>
                </button>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('departments.totalDepartments'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(allDepts.length)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('departments.activeDepartments'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(activeDepts)}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('departments.assignedStaff'))}</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(totalAssigned)}</p>
                </div>
            </div>

            <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <select id="dept-status-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <option value="">${escapeHtml(t('departments.allStatuses'))}</option>
                        <option value="Active" ${state.status === 'Active' ? 'selected' : ''}>${escapeHtml(translateStatus('Active'))}</option>
                        <option value="Inactive" ${state.status === 'Inactive' ? 'selected' : ''}>${escapeHtml(translateStatus('Inactive'))}</option>
                    </select>
                </div>

                <div id="dept-table-host"></div>
            </section>
        </div>
    `;

    const host = document.getElementById('dept-table-host');
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'id',
                label: t('departments.colId'),
                sortable: true,
                render: /* Affiche l'identifiant du département en police monospace. */
                    (dept) => `<span class="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(dept.id)}</span>`,
            },
            {
                key: 'name',
                label: t('departments.colDepartment'),
                sortable: true,
                render: /* Affiche le nom et la description du département. */
                    (dept) => `
                    <div class="flex items-center gap-3">
                        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                            ${icon('building-2', 'h-4 w-4')}
                        </span>
                        <div class="min-w-0">
                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(dept.name)}</p>
                            <p class="max-w-[280px] truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(dept.description || t('departments.noDescription'))}</p>
                        </div>
                    </div>
                `,
            },
            {
                key: 'managerName',
                label: t('departments.colManager'),
                sortable: true,
                render: /* Affiche le responsable ou le libellé « non assigné ». */
                    (dept) => `<span class="text-xs font-medium text-slate-800 dark:text-slate-200">${escapeHtml(dept.managerName === 'Unassigned' ? t('common.unassigned') : dept.managerName)}</span>`,
            },
            {
                key: 'employeeCount',
                label: t('departments.colMembers'),
                sortable: true,
                render: /* Affiche l'effectif total et le nombre de membres actifs. */
                    (dept) => `
                    <span class="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">${formatNumber(dept.employeeCount)}</span>
                    <span class="block text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('departments.activeCount', { count: dept.activeEmployeeCount }))}</span>
                `,
            },
            {
                key: 'createdAt',
                label: t('departments.colCreated'),
                sortable: true,
                render: /* Formate la date de création du département. */
                    (dept) => `<span class="tabular-nums text-xs text-slate-500 dark:text-slate-400">${formatDate(dept.createdAt)}</span>`,
            },
            {
                key: 'status',
                label: t('departments.colStatus'),
                sortable: true,
                render: /* Affiche le statut du département sous forme de badge. */
                    (dept) => renderStatusBadge(dept.status),
            },
            {
                key: 'actions',
                label: t('departments.colActions'),
                align: 'right',
                render: /* Construit les boutons de consultation, de modification et de suppression. */
                    (dept) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-dept-view="${escapeHtml(dept.id)}" title="${escapeHtml(t('departments.membersAndAssign'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('users', 'h-4 w-4')}
                        </button>
                        <button type="button" data-dept-edit="${escapeHtml(dept.id)}" title="${escapeHtml(t('departments.editDepartment'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('pencil', 'h-4 w-4')}
                        </button>
                        <button type="button" data-dept-delete="${escapeHtml(dept.id)}" title="${escapeHtml(t('departments.deleteDepartment'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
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
        onSort:
            // Change le sens du tri ou sélectionne une autre colonne.
            (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'asc';
            }
            state.page = 1;
            renderPage();
        },
        onPageChange:
            // Enregistre la nouvelle page et actualise le tableau.
            (nextPage) => {
            state.page = nextPage;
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
            iconName: state.search ? 'search' : 'building-2',
            title: state.search
                ? t('common.noSearchMatchTitle', { query: state.search })
                : allDepts.length === 0 ? t('departments.emptyTitle') : t('departments.emptyFilteredTitle'),
            description: state.search
                ? t('common.noSearchMatchDesc')
                : allDepts.length === 0 ? t('departments.emptyDesc') : t('departments.emptyFilteredDesc'),
        },
    });

    document.getElementById('add-dept-btn')?.addEventListener('click',
        // Ouvre le formulaire de création d'un département.
        () => openDepartmentModal());

    document.getElementById('dept-status-filter')?.addEventListener('change',
        // Applique le statut choisi puis réinitialise la pagination.
        (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });

    const deptMap = new Map(allDepts.map(
        /* Associe chaque identifiant de département à ses données. */
        (d) => [d.id, d]));

    host?.querySelectorAll('[data-dept-view]').forEach(
        // Relie les boutons de consultation aux départements concernés.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre les détails du département sélectionné.
            () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-view'));
            if (dept) openDepartmentDetailsModal(dept);
        });
    });

    host?.querySelectorAll('[data-dept-edit]').forEach(
        // Relie les boutons de modification aux départements concernés.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre le formulaire du département sélectionné.
            () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-edit'));
            if (dept) openDepartmentModal(dept);
        });
    });

    host?.querySelectorAll('[data-dept-delete]').forEach(
        // Relie les boutons de suppression aux départements concernés.
        (btn) => {
        btn.addEventListener('click',
            // Lance la suppression ou la réaffectation du département sélectionné.
            () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-delete'));
            if (dept) handleDeleteDepartment(dept);
        });
    });
}

// Filtre les départements selon leur nom ou le nom de leur responsable.
function handleGlobalSearch(value) {
    state.search = value;
    state.page = 1;
    renderPage();
}

initAdminPage({
    activePage: 'departments',
    titleKey: 'nav.departments',
    breadcrumbs: [{ labelKey: 'nav.departments' }],
    onSearch: handleGlobalSearch,
    renderContent: renderPage,
});
