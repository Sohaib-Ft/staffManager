import { renderDataTable } from '../../components/data-table.js';
import { initAdminPage } from '../../components/layout.js';
import { closeModal, confirmDialog, openModal } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import {
    assignEmployeesToDepartment,
    createDepartment,
    deleteDepartment,
    getAllDepartments,
    getDepartmentsWithCounts,
    updateDepartment,
} from '../../services/department.service.js';
import { getAllEmployees, getEmployeesEnriched } from '../../services/employee.service.js';
import { formatDate, renderStatusBadge } from '../../utils/formatters.js';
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
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Department name <span class="text-rose-500">*</span></label>
                <input name="name" type="text" required value="${escapeHtml(data.name)}" placeholder="e.g. Engineering" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                <p data-error-for="name" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
            </div>
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Description</label>
                <textarea name="description" rows="3" placeholder="Responsibilities and scope of this department..." class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">${escapeHtml(data.description)}</textarea>
            </div>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Department manager</label>
                    <select name="managerId" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <option value="">Unassigned</option>
                        ${employees.map((e) => `<option value="${escapeHtml(e.id)}" ${data.managerId === e.id ? 'selected' : ''}>${escapeHtml(`${e.firstName} ${e.lastName}`)} (${escapeHtml(e.jobTitle)})</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Status <span class="text-rose-500">*</span></label>
                    <select name="status" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <option value="Active" ${data.status === 'Active' ? 'selected' : ''}>Active</option>
                        <option value="Inactive" ${data.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
                    </select>
                    <p data-error-for="status" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                </div>
            </div>
            <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Creation date</label>
                <input name="createdAt" type="date" value="${escapeHtml(data.createdAt)}" class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            </div>
        </form>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
        <button type="submit" form="department-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">${isEdit ? 'Save changes' : 'Create department'}</button>
    `;

    openModal({
        title: isEdit ? `Edit Department · ${department.id}` : 'Create Department',
        subtitle: 'Manage organizational structure and leadership.',
        size: 'md',
        bodyHtml,
        footerHtml,
        onMount: (root) => {
            const form = root.querySelector('#department-form');
            form?.addEventListener('submit', (e) => {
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
                    toastSuccess(isEdit ? `Updated ${saved.name}.` : `Created ${saved.name}.`);
                    renderPage();
                } catch (err) {
                    if (err.errors) applyFormErrors(form, err.errors);
                    toastError(err.message || 'Unable to save department.');
                }
            });
        },
    });
}

function openDepartmentDetailsModal(dept) {
    const allEmployees = getEmployeesEnriched();
    const members = allEmployees.filter((e) => e.departmentId === dept.id);
    const otherEmployees = allEmployees.filter((e) => e.departmentId !== dept.id);

    const bodyHtml = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                    <div class="flex items-center gap-2">
                        <span class="font-mono text-xs text-slate-500 dark:text-slate-400">${escapeHtml(dept.id)}</span>
                        ${renderStatusBadge(dept.status)}
                    </div>
                    <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(dept.description || 'No description provided.')}</p>
                </div>
                <div class="text-right text-xs text-slate-500 dark:text-slate-400">
                    <p>Manager: <strong class="text-slate-900 dark:text-slate-100">${escapeHtml(dept.managerName)}</strong></p>
                    <p class="mt-1">Created: <strong class="text-slate-900 dark:text-slate-100">${formatDate(dept.createdAt)}</strong></p>
                </div>
            </div>

            <div>
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Department Members (${members.length})</h3>
                ${members.length ? `
                    <div class="mt-2.5 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        ${members.map((m) => `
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
                ` : '<p class="mt-2.5 rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800">No employees assigned to this department yet.</p>'}
            </div>

            ${otherEmployees.length ? `
                <form id="assign-emp-form" class="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300">Assign Employees to ${escapeHtml(dept.name)}</label>
                    <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Select one or more employees to transfer into this department.</p>
                    <div class="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                        ${otherEmployees.map((emp) => `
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
                        <button type="submit" class="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">Assign Selected</button>
                    </div>
                </form>
            ` : ''}
        </div>
    `;

    openModal({
        title: dept.name,
        subtitle: `${dept.employeeCount} total member${dept.employeeCount === 1 ? '' : 's'} · ${dept.activeEmployeeCount} active`,
        size: 'lg',
        bodyHtml,
        footerHtml: `<button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Close</button>`,
        onMount: (root) => {
            const form = root.querySelector('#assign-emp-form');
            form?.addEventListener('submit', (e) => {
                e.preventDefault();
                const selected = Array.from(form.querySelectorAll('input[name="employeeIds"]:checked')).map((el) => el.value);
                if (!selected.length) {
                    toastError('Select at least one employee to assign.');
                    return;
                }
                const count = assignEmployeesToDepartment(dept.id, selected);
                closeModal();
                toastSuccess(`Assigned ${count} employee(s) to ${dept.name}.`);
                renderPage();
            });
        },
    });
}

async function handleDeleteDepartment(dept) {
    const allDepts = getAllDepartments();
    const otherDepts = allDepts.filter((d) => d.id !== dept.id);

    if (dept.employeeCount === 0) {
        const confirmed = await confirmDialog({
            title: 'Delete Department',
            message: `Delete "${dept.name}" (${dept.id})? This action cannot be undone.`,
            confirmLabel: 'Delete Department',
            variant: 'danger',
        });
        if (!confirmed) return;

        try {
            deleteDepartment(dept.id);
            toastSuccess(`Deleted department "${dept.name}".`);
            renderPage();
        } catch (err) {
            toastError(err.message);
        }
        return;
    }

    if (otherDepts.length === 0) {
        toastError(`Cannot delete "${dept.name}" because ${dept.employeeCount} employee(s) belong to it and no other department exists for reassignment.`);
        return;
    }

    openModal({
        title: `Reassign & Delete "${dept.name}"`,
        subtitle: `${dept.employeeCount} employee(s) currently belong to this department.`,
        size: 'sm',
        bodyHtml: `
            <form id="reassign-delete-form" class="space-y-4">
                <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    Departments with assigned employees cannot be deleted directly. Choose a destination department to reassign all ${dept.employeeCount} member(s) before deleting <strong>${escapeHtml(dept.name)}</strong>.
                </p>
                <div>
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Reassign employees to <span class="text-rose-500">*</span></label>
                    <select name="reassignTo" required class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        ${otherDepts.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('')}
                    </select>
                </div>
            </form>
        `,
        footerHtml: `
            <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Cancel</button>
            <button type="submit" form="reassign-delete-form" class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">Reassign & Delete</button>
        `,
        onMount: (root) => {
            root.querySelector('#reassign-delete-form')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const targetDeptId = new FormData(e.target).get('reassignTo');
                try {
                    deleteDepartment(dept.id, targetDeptId);
                    closeModal();
                    toastSuccess(`Reassigned employees and deleted "${dept.name}".`);
                    renderPage();
                } catch (err) {
                    toastError(err.message);
                }
            });
        },
    });
}

// Renders department statistics, filters, and the department table.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const allDepts = getDepartmentsWithCounts();
    const q = normalizeSearchText(state.search);
    const filtered = allDepts.filter((d) => {
        if (q && !normalizeSearchText(`${d.name} ${d.managerName}`).includes(q)) return false;
        if (state.status && d.status !== state.status) return false;
        return true;
    });

    filtered.sort((a, b) => {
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

    const totalAssigned = allDepts.reduce((s, d) => s + d.employeeCount, 0);
    const activeDepts = allDepts.filter((d) => d.status === 'Active').length;

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('building-2', 'h-5 w-5')}
                    </span>
                    <span>Department management</span>
                </p>
                <button type="button" id="add-dept-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                    ${icon('plus', 'h-4 w-4')}
                    <span>Add Department</span>
                </button>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total Departments</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${allDepts.length}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Active Departments</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${activeDepts}</p>
                </div>
                <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Assigned Staff</p>
                    <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${totalAssigned}</p>
                </div>
            </div>

            <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <select id="dept-status-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <option value="">All Statuses</option>
                        <option value="Active" ${state.status === 'Active' ? 'selected' : ''}>Active</option>
                        <option value="Inactive" ${state.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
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
                label: 'ID',
                sortable: true,
                render: (dept) => `<span class="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(dept.id)}</span>`,
            },
            {
                key: 'name',
                label: 'Department',
                sortable: true,
                render: (dept) => `
                    <div class="flex items-center gap-3">
                        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                            ${icon('building-2', 'h-4 w-4')}
                        </span>
                        <div class="min-w-0">
                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(dept.name)}</p>
                            <p class="max-w-[280px] truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(dept.description || 'No description provided.')}</p>
                        </div>
                    </div>
                `,
            },
            {
                key: 'managerName',
                label: 'Manager',
                sortable: true,
                render: (dept) => `<span class="text-xs font-medium text-slate-800 dark:text-slate-200">${escapeHtml(dept.managerName)}</span>`,
            },
            {
                key: 'employeeCount',
                label: 'Members',
                sortable: true,
                render: (dept) => `
                    <span class="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">${dept.employeeCount}</span>
                    <span class="block text-[11px] text-slate-500 dark:text-slate-400">${dept.activeEmployeeCount} active</span>
                `,
            },
            {
                key: 'createdAt',
                label: 'Created',
                sortable: true,
                render: (dept) => `<span class="tabular-nums text-xs text-slate-500 dark:text-slate-400">${formatDate(dept.createdAt)}</span>`,
            },
            {
                key: 'status',
                label: 'Status',
                sortable: true,
                render: (dept) => renderStatusBadge(dept.status),
            },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (dept) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <button type="button" data-dept-view="${escapeHtml(dept.id)}" title="Members & Assign" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('users', 'h-4 w-4')}
                        </button>
                        <button type="button" data-dept-edit="${escapeHtml(dept.id)}" title="Edit department" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('pencil', 'h-4 w-4')}
                        </button>
                        <button type="button" data-dept-delete="${escapeHtml(dept.id)}" title="Delete department" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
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
                state.sortDir = 'asc';
            }
            state.page = 1;
            renderPage();
        },
        onPageChange: (nextPage) => {
            state.page = nextPage;
            renderPage();
        },
        onPageSizeChange: (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderPage();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'building-2',
            title: state.search
                ? `Aucun résultat pour « ${state.search} »`
                : allDepts.length === 0 ? 'No departments created' : 'No matching departments',
            description: state.search
                ? 'Essayez un autre terme de recherche.'
                : allDepts.length === 0 ? 'Create your first department to organize employees.' : 'Adjust your search or status filter.',
        },
    });

    document.getElementById('add-dept-btn')?.addEventListener('click', () => openDepartmentModal());

    document.getElementById('dept-status-filter')?.addEventListener('change', (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });

    const deptMap = new Map(allDepts.map((d) => [d.id, d]));

    host?.querySelectorAll('[data-dept-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-view'));
            if (dept) openDepartmentDetailsModal(dept);
        });
    });

    host?.querySelectorAll('[data-dept-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-edit'));
            if (dept) openDepartmentModal(dept);
        });
    });

    host?.querySelectorAll('[data-dept-delete]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dept = deptMap.get(btn.getAttribute('data-dept-delete'));
            if (dept) handleDeleteDepartment(dept);
        });
    });
}

// Applies a topbar search to departments by name and manager.
function handleGlobalSearch(value) {
    state.search = value;
    state.page = 1;
    renderPage();
}

initAdminPage({
    activePage: 'departments',
    title: 'Departments',
    breadcrumbs: [{ label: 'Departments' }],
    onSearch: handleGlobalSearch,
    renderContent: renderPage,
});
