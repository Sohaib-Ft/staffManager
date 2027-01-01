import { renderDataTable } from '../../components/data-table.js';
import { openEmployeeModal } from '../../components/employee-modal.js';
import { initAdminPage } from '../../components/layout.js';
import { confirmDialog } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { setGlobalSearchValue } from '../../components/search.js';
import { t, translateStatus } from '../../i18n/index.js';
import { getAllDepartments } from '../../services/department.service.js';
import {
    deleteEmployee,
    EMPLOYMENT_STATUSES,
    EMPLOYMENT_TYPES,
    exportEmployeesToCsv,
    getEmployeesEnriched,
} from '../../services/employee.service.js';
import { formatCurrency, formatDate, formatNumber, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

const state = {
    search: new URLSearchParams(window.location.search).get('q')?.trim() || '',
    departmentId: '',
    status: '',
    employmentType: '',
    sortKey: 'id',
    sortDir: 'asc',
    page: 1,
    pageSize: 10,
};

// Filtre et trie les employés selon la recherche et les filtres sélectionnés.
function getFilteredAndSorted() {
    const all = getEmployeesEnriched();
    const q = normalizeSearchText(state.search);

    const filtered = all.filter(
        /* Garde les employés correspondant à la recherche et aux filtres choisis. */
        (emp) => {
        if (q) {
            const haystack = normalizeSearchText(`${emp.fullName} ${emp.email} ${emp.jobTitle} ${emp.departmentName}`);
            if (!haystack.includes(q)) return false;
        }
        if (state.departmentId && emp.departmentId !== state.departmentId) return false;
        if (state.status && emp.status !== state.status) return false;
        if (state.employmentType && emp.employmentType !== state.employmentType) return false;
        return true;
    });

    filtered.sort(
        /* Compare deux employés selon la colonne et le sens de tri sélectionnés. */
        (a, b) => {
        const key = state.sortKey;
        let valA = a[key] ?? '';
        let valB = b[key] ?? '';
        if (key === 'salary') {
            valA = Number(valA) || 0;
            valB = Number(valB) || 0;
            return state.sortDir === 'asc' ? valA - valB : valB - valA;
        }
        const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
        return state.sortDir === 'asc' ? cmp : -cmp;
    });

    return { all, filtered };
}

// Affiche les compteurs d'effectifs et la masse salariale des employés filtrés.
function renderSummaryStrip(all, filtered) {
    const activeCount = all.filter(
        /* Compte les employés dont le statut est actif. */
        (e) => e.status === 'Active').length;
    const inactiveCount = all.filter(
        /* Compte les employés inactifs ou dont le contrat est terminé. */
        (e) => e.status === 'Inactive' || e.status === 'Terminated').length;
    const payroll = filtered.reduce(
        /* Additionne les salaires des employés actuellement filtrés. */
        (s, e) => s + (Number(e.salary) || 0), 0);

    return `
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.totalEmployees'))}</p>
                <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatNumber(all.length)}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.activeWorkforce'))}</p>
                <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">${formatNumber(activeCount)}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.inactiveExited'))}</p>
                <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-700 dark:text-slate-300">${formatNumber(inactiveCount)}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.filteredPayroll'))}</p>
                <p class="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatCurrency(payroll)}</p>
            </div>
        </div>
    `;
}

// Affiche l'annuaire des employés, ses filtres et son tableau.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const departments = getAllDepartments();
    const { all, filtered } = getFilteredAndSorted();

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                    <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                        ${icon('users', 'h-5 w-5')}
                    </span>
                    <span>${escapeHtml(t('employees.directoryTitle'))}</span>
                </p>
                <div class="flex flex-wrap items-center gap-2.5">
                    <button type="button" id="export-employees-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('download', 'h-4 w-4 text-slate-500')}
                        <span>${escapeHtml(t('common.exportCsv'))}</span>
                    </button>
                    <button type="button" id="add-employee-btn" class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700">
                        ${icon('user-plus', 'h-4 w-4')}
                        <span>${escapeHtml(t('employees.addEmployee'))}</span>
                    </button>
                </div>
            </div>

            <div id="employees-summary">${renderSummaryStrip(all, filtered)}</div>

            <section class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
                    <select id="emp-dept-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <option value="">${escapeHtml(t('employees.allDepartments'))}</option>
                        ${departments.map(
                            /* Crée une option pour chaque département et sélectionne le filtre actif. */
                            (d) => `<option value="${escapeHtml(d.id)}" ${state.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                    </select>

                    <select id="emp-status-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <option value="">${escapeHtml(t('employees.allStatuses'))}</option>
                        ${EMPLOYMENT_STATUSES.map(
                            /* Crée une option traduite pour chaque statut d'emploi. */
                            (s) => `<option value="${escapeHtml(s)}" ${state.status === s ? 'selected' : ''}>${escapeHtml(translateStatus(s))}</option>`).join('')}
                    </select>

                    <select id="emp-type-filter" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <option value="">${escapeHtml(t('employees.allTypes'))}</option>
                        ${EMPLOYMENT_TYPES.map(
                            /* Crée une option traduite pour chaque type de contrat. */
                            (typeOpt) => `<option value="${escapeHtml(typeOpt)}" ${state.employmentType === typeOpt ? 'selected' : ''}>${escapeHtml(translateStatus(typeOpt))}</option>`).join('')}
                    </select>

                    ${(state.search || state.departmentId || state.status || state.employmentType) ? `
                        <button type="button" id="emp-clear-filters" class="h-9 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">
                            ${escapeHtml(t('common.resetFilters'))}
                        </button>
                    ` : ''}
                </div>

                <div id="employees-table-host"></div>
            </section>
        </div>
    `;

    bindEvents();
    renderTable();
}

// Affiche les employés filtrés dans le tableau paginé et relie leurs actions.
function renderTable() {
    const host = document.getElementById('employees-table-host');
    const summaryHost = document.getElementById('employees-summary');
    const { all, filtered } = getFilteredAndSorted();

    if (summaryHost) {
        summaryHost.innerHTML = renderSummaryStrip(all, filtered);
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRows = filtered.slice(start, start + state.pageSize);

    renderDataTable(host, {
        columns: [
            {
                key: 'id',
                label: t('employees.colId'),
                sortable: true,
                render: /* Affiche l'identifiant de l'employé en police monospace. */
                    (emp) => `<span class="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(emp.id)}</span>`,
            },
            {
                key: 'fullName',
                label: t('employees.colEmployee'),
                sortable: true,
                render: /* Affiche le nom, l'adresse et le lien vers le profil de l'employé. */
                    (emp) => `
                    <a href="employee-details.html?id=${encodeURIComponent(emp.id)}" class="flex items-center gap-3 group/emp">
                        ${renderAvatar(emp, 'h-9 w-9 text-xs')}
                        <div class="min-w-0">
                            <p class="truncate text-sm font-semibold text-slate-900 group-hover/emp:text-blue-600 dark:text-slate-100 dark:group-hover/emp:text-blue-400">${escapeHtml(emp.fullName)}</p>
                            <p class="truncate text-xs text-slate-500 dark:text-slate-400">${escapeHtml(emp.email)}</p>
                        </div>
                    </a>
                `,
            },
            {
                key: 'departmentName',
                label: t('employees.colDeptRole'),
                sortable: true,
                render: /* Affiche le poste et le département de l'employé. */
                    (emp) => `
                    <div>
                        <p class="text-xs font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(emp.jobTitle)}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(emp.departmentName)}</p>
                    </div>
                `,
            },
            {
                key: 'employmentType',
                label: t('employees.colType'),
                sortable: true,
                render: /* Affiche le type de contrat sous forme de badge. */
                    (emp) => renderStatusBadge(emp.employmentType),
            },
            {
                key: 'hireDate',
                label: t('employees.colHireDate'),
                sortable: true,
                render: /* Formate la date d'embauche de l'employé. */
                    (emp) => `<span class="tabular-nums text-xs">${formatDate(emp.hireDate)}</span>`,
            },
            {
                key: 'salary',
                label: t('employees.colSalary'),
                sortable: true,
                align: 'right',
                render: /* Formate le salaire de l'employé en devise. */
                    (emp) => `<span class="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">${formatCurrency(emp.salary)}</span>`,
            },
            {
                key: 'status',
                label: t('employees.colStatus'),
                sortable: true,
                render: /* Affiche le statut de l'employé sous forme de badge. */
                    (emp) => renderStatusBadge(emp.status),
            },
            {
                key: 'actions',
                label: t('employees.colActions'),
                align: 'right',
                render: /* Construit les liens de consultation, de modification et de suppression. */
                    (emp) => `
                    <div class="inline-flex items-center justify-end gap-1">
                        <a href="employee-details.html?id=${encodeURIComponent(emp.id)}" title="${escapeHtml(t('common.viewDetails'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            ${icon('eye', 'h-4 w-4')}
                        </a>
                        <button type="button" data-emp-edit="${escapeHtml(emp.id)}" title="${escapeHtml(t('employees.editEmployee'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400">
                            ${icon('pencil', 'h-4 w-4')}
                        </button>
                        <button type="button" data-emp-delete="${escapeHtml(emp.id)}" title="${escapeHtml(t('employees.deleteEmployee'))}" class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400">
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
            // Change le sens de tri ou sélectionne une nouvelle colonne.
            (key) => {
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'asc';
            }
            renderTable();
        },
        onPageChange:
            // Enregistre la page choisie et actualise le tableau.
            (nextPage) => {
            state.page = nextPage;
            renderTable();
        },
        onPageSizeChange:
            // Applique la taille de page choisie et revient à la première page.
            (nextSize) => {
            state.pageSize = nextSize;
            state.page = 1;
            renderTable();
        },
        emptyState: {
            iconName: state.search ? 'search' : 'users',
            title: state.search
                ? t('common.noSearchMatchTitle', { query: state.search })
                : all.length === 0 ? t('employees.emptyTitle') : t('employees.emptyFilteredTitle'),
            description: state.search
                ? t('common.noSearchMatchDesc')
                : all.length === 0
                ? t('employees.emptyDesc')
                : t('employees.emptyFilteredDesc'),
            actionHtml: all.length === 0
                ? `<button type="button" id="empty-add-emp-btn" class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">${icon('user-plus', 'h-4 w-4')}<span>${escapeHtml(t('employees.addEmployee'))}</span></button>`
                : '',
        },
    });

    host?.querySelector('#empty-add-emp-btn')?.addEventListener('click',
        // Ouvre le formulaire de création depuis l'état vide du tableau.
        () => {
        openEmployeeModal({ onSaved:
            // Rafraîchit l'annuaire après l'enregistrement de l'employé.
            () => renderPage() });
    });

    host?.querySelectorAll('[data-emp-edit]').forEach(
        // Relie chaque bouton de modification à l'employé correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre le formulaire de l'employé sélectionné.
            () => {
            const id = btn.getAttribute('data-emp-edit');
            const target = getEmployeesEnriched().find(
                /* Recherche l'employé associé au bouton sélectionné. */
                (e) => e.id === id);
            if (target) {
                openEmployeeModal({ employee: target, onSaved:
                    // Rafraîchit l'annuaire après l'enregistrement des modifications.
                    () => renderPage() });
            }
        });
    });

    host?.querySelectorAll('[data-emp-delete]').forEach(
        // Relie chaque bouton de suppression à l'employé correspondant.
        (btn) => {
        btn.addEventListener('click',
            // Demande confirmation puis supprime l'employé et rafraîchit l'annuaire.
            async () => {
            const id = btn.getAttribute('data-emp-delete');
            const target = getEmployeesEnriched().find(
                /* Recherche l'employé associé au bouton de suppression. */
                (e) => e.id === id);
            if (!target) return;

            const confirmed = await confirmDialog({
                title: t('employees.deleteConfirmTitle'),
                message: t('employees.deleteConfirmMsg', { name: target.fullName, id: target.id }),
                confirmLabel: t('employees.deleteConfirmTitle'),
                variant: 'danger',
            });

            if (!confirmed) return;

            try {
                deleteEmployee(id);
                toastSuccess(t('employees.removedToast', { name: target.fullName }));
                renderPage();
            } catch (err) {
                toastError(err.message || t('employees.deleteFailed'));
            }
        });
    });
}

// Relie les boutons d'employé et les filtres de l'annuaire.
function bindEvents() {
    document.getElementById('add-employee-btn')?.addEventListener('click',
        // Ouvre le formulaire de création d'un employé.
        () => {
        openEmployeeModal({ onSaved:
            // Rafraîchit l'annuaire après l'enregistrement de l'employé.
            () => renderPage() });
    });

    document.getElementById('export-employees-btn')?.addEventListener('click',
        // Exporte les employés filtrés dans un fichier CSV.
        () => {
        const { filtered } = getFilteredAndSorted();
        if (!filtered.length) {
            toastError(t('employees.noExportToast'));
            return;
        }
        exportEmployeesToCsv(filtered);
        toastSuccess(t('employees.exportedToast', { count: filtered.length }));
    });

    document.getElementById('emp-dept-filter')?.addEventListener('change',
        // Applique le département choisi et revient à la première page.
        (e) => {
        state.departmentId = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-status-filter')?.addEventListener('change',
        // Applique le statut choisi et revient à la première page.
        (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-type-filter')?.addEventListener('change',
        // Applique le type de contrat choisi et revient à la première page.
        (e) => {
        state.employmentType = e.target.value;
        state.page = 1;
        renderPage();
    });

    document.getElementById('emp-clear-filters')?.addEventListener('click',
        // Réinitialise la recherche, les filtres et la pagination.
        () => {
        state.search = '';
        setGlobalSearchValue('', { notify: false });
        state.departmentId = '';
        state.status = '';
        state.employmentType = '';
        state.page = 1;
        renderPage();
    });
}

// Applique la recherche globale et actualise les résultats des employés.
function handleGlobalSearch(value) {
    state.search = value;
    state.page = 1;
    renderTable();
}

initAdminPage({
    activePage: 'employees',
    titleKey: 'nav.employees',
    breadcrumbs: [{ labelKey: 'nav.employees' }],
    onSearch: handleGlobalSearch,
    renderContent:
        // Affiche l'annuaire et ouvre le formulaire si l'URL demande une création.
        () => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('action') === 'new') {
            renderPage();
            openEmployeeModal({ onSaved:
                // Rafraîchit l'annuaire après l'enregistrement de l'employé créé.
                () => renderPage() });
            return;
        }
        renderPage();
    },
});
