import { renderEmptyState } from '../../components/data-table.js';
import { openCredentialsModal, openEmployeeModal } from '../../components/employee-modal.js';
import { initAdminPage } from '../../components/layout.js';
import { confirmDialog } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { t, translateGender, translateLeaveType } from '../../i18n/index.js';
import { getAttendanceEnriched, getAttendanceWorkSummary } from '../../services/attendance.service.js';
import { createEmployeeAuthAccount } from '../../services/auth.service.js';
import { deleteEmployee, getEmployeesEnriched, linkEmployeeAuthAccount } from '../../services/employee.service.js';
import { getLeavesEnriched } from '../../services/leave.service.js';
import { formatCurrency, formatDate, formatHoursClock, formatWorkBalance, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';

// Lit l'identifiant de l'employé dans les paramètres de l'adresse.
function getEmployeeIdFromUrl() {
    return new URLSearchParams(window.location.search).get('id') || '';
}

// Affiche le profil, les présences et les congés de l'employé sélectionné.
function renderDetails() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const id = getEmployeeIdFromUrl();
    const employee = getEmployeesEnriched().find(
        /* Recherche le dossier correspondant à l'identifiant de l'adresse. */
        (e) => e.id === id);

    if (!employee) {
        content.innerHTML = `
            <div class="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                ${renderEmptyState({
                    iconName: 'users',
                    title: t('employees.details.notFoundTitle'),
                    description: t('employees.details.notFoundDesc'),
                    actionHtml: `<a href="employees.html" class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">${icon('arrow-left', 'h-4 w-4 rtl-flip')}<span>${escapeHtml(t('employees.details.backToEmployees'))}</span></a>`,
                })}
            </div>
        `;
        return;
    }

    const attendanceRecords = getAttendanceEnriched().filter(
        /* Garde uniquement les présences de l'employé consulté. */
        (a) => a.employeeId === employee.id);
    const leaveRecords = getLeavesEnriched().filter(
        /* Garde uniquement les congés de l'employé consulté. */
        (l) => l.employeeId === employee.id);
    const totalHours = attendanceRecords.reduce(
        /* Additionne les heures travaillées dans ses enregistrements de présence. */
        (s, r) => s + (Number(r.workingHours) || 0), 0);
    const approvedLeaveDays = leaveRecords
        .filter(
            /* Ne conserve que les demandes de congé approuvées. */
            (l) => l.status === 'Approved')
        .reduce(
            /* Additionne les jours de congé approuvés. */
            (s, l) => s + (Number(l.days) || 0), 0);

    content.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <a href="employees.html" class="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
                    ${icon('arrow-left', 'h-4 w-4 rtl-flip')}
                    <span>${escapeHtml(t('employees.details.backToEmployees'))}</span>
                </a>
                <div class="flex items-center gap-2.5">
                    <button type="button" id="detail-edit-btn" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('pencil', 'h-4 w-4')}
                        <span>${escapeHtml(t('employees.details.editProfile'))}</span>
                    </button>
                    <button type="button" id="detail-delete-btn" class="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950">
                        ${icon('trash-2', 'h-4 w-4')}
                        <span>${escapeHtml(t('common.delete'))}</span>
                    </button>
                </div>
            </div>

            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div class="flex items-center gap-4">
                        ${renderAvatar(employee, 'h-16 w-16 text-lg')}
                        <div>
                            <div class="flex flex-wrap items-center gap-2.5">
                                <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">${escapeHtml(employee.fullName)}</h2>
                                ${renderStatusBadge(employee.status)}
                                ${renderStatusBadge(employee.employmentType)}
                            </div>
                            <p class="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">${escapeHtml(employee.jobTitle)} · ${escapeHtml(employee.departmentName)}</p>
                            <p class="mt-0.5 font-mono text-xs text-slate-400">${escapeHtml(employee.id)}</p>
                        </div>
                    </div>
                    <div class="grid grid-cols-3 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-center dark:border-slate-800 dark:bg-slate-800/50">
                        <div>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.details.salary'))}</p>
                            <p class="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatCurrency(employee.salary)}</p>
                        </div>
                        <div>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.details.loggedHours'))}</p>
                            <p class="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">${formatHours(totalHours)}</p>
                        </div>
                        <div>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.details.approvedLeave'))}</p>
                            <p class="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">${escapeHtml(t('common.dayShort', { count: approvedLeaveDays }))}</p>
                        </div>
                    </div>
                </div>
            </section>

            <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employees.details.contactAndPersonal'))}</h3>
                    <dl class="mt-4 space-y-3 text-xs">
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.emailLabel'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">${escapeHtml(employee.email)}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.phoneNumber'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">${escapeHtml(employee.phone)}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.gender'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">${escapeHtml(translateGender(employee.gender) || '—')}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.dateOfBirth'))}</dt>
                            <dd class="text-end font-medium tabular-nums text-slate-900 dark:text-slate-100">${formatDate(employee.dateOfBirth)}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.address'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">${escapeHtml(employee.address || '—')}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.colHireDate'))}</dt>
                            <dd class="text-end font-medium tabular-nums text-slate-900 dark:text-slate-100">${formatDate(employee.hireDate)}</dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.details.authAccount'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">
                                ${employee.authUserId
                                    ? `<span class="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60">${escapeHtml(t('employees.details.linkedAuth', { id: employee.authUserId }))}</span>`
                                    : `<div class="flex flex-col items-end gap-1.5">
                                        <span class="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60">${escapeHtml(t('employees.details.notLinked'))}</span>
                                        <button type="button" id="link-auth-account-btn" class="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employees.details.createAndLinkAuth'))}</button>
                                       </div>`
                                }
                            </dd>
                        </div>
                        <div class="flex items-start justify-between gap-4">
                            <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.details.emergencyContact'))}</dt>
                            <dd class="text-end font-medium text-slate-900 dark:text-slate-100">
                                ${employee.emergencyContact?.name
                                    ? `${escapeHtml(employee.emergencyContact.name)} (${escapeHtml(employee.emergencyContact.relationship || t('employees.details.contactFallback'))})<br><span class="text-slate-500">${escapeHtml(employee.emergencyContact.phone || '')}</span>`
                                    : '—'}
                            </dd>
                        </div>
                    </dl>
                </section>

                <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employees.details.recentAttendance', { count: attendanceRecords.length }))}</h3>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employees.details.manageAttendance'))}</a>
                    </div>
                    <div class="mt-4 overflow-x-auto">
                        ${attendanceRecords.length ? `
                            <table class="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                                <thead>
                                    <tr class="text-start text-slate-500 dark:text-slate-400">
                                        <th class="py-2 pe-4 font-medium">${escapeHtml(t('leaves.approval.colDate'))}</th>
                                        <th class="py-2 pe-4 font-medium">${escapeHtml(t('attendance.colCheckIn'))}</th>
                                        <th class="py-2 pe-4 font-medium">${escapeHtml(t('attendance.colCheckOut'))}</th>
                                        <th class="py-2 pe-4 font-medium">${escapeHtml(t('leaves.approval.colHours'))}</th>
                                        <th class="py-2 font-medium">${escapeHtml(t('attendance.colStatus'))}</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                                    ${attendanceRecords.slice(0, 6).map(
                                        /* Construit une ligne avec le bilan des heures d'une présence. */
                                        (rec) => {
                                        const work = getAttendanceWorkSummary(rec);
                                        const balanceLabel = formatWorkBalance(work);
                                        const balanceClass = work.state === 'overtime'
                                            ? 'text-blue-600 dark:text-blue-400'
                                            : work.state === 'remaining'
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : work.state === 'complete'
                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                    : 'text-slate-400';
                                        return `
                                        <tr>
                                            <td class="py-2.5 pe-4 tabular-nums font-medium">${formatDate(rec.date)}</td>
                                            <td class="py-2.5 pe-4 tabular-nums">${escapeHtml(rec.checkIn || '—')}</td>
                                            <td class="py-2.5 pe-4 tabular-nums">${escapeHtml(rec.checkOut || '—')}</td>
                                            <td class="py-2.5 pe-4 tabular-nums">
                                                <div class="font-medium text-slate-900 dark:text-slate-100">${escapeHtml(formatHoursClock(work.workingHours))}</div>
                                                ${balanceLabel ? `<div class="text-[11px] font-medium ${balanceClass}">${escapeHtml(balanceLabel)}</div>` : ''}
                                            </td>
                                            <td class="py-2.5">${renderStatusBadge(rec.status)}</td>
                                        </tr>
                                    `;
                                    }).join('')}
                                </tbody>
                            </table>
                        ` : `<p class="py-6 text-center text-xs text-slate-400">${escapeHtml(t('employees.details.noAttendance'))}</p>`}
                    </div>

                    <div class="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                        <div class="flex items-center justify-between">
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employees.details.leaveHistory', { count: leaveRecords.length }))}</h3>
                            <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employees.details.viewLeaves'))}</a>
                        </div>
                        <div class="mt-3 space-y-2.5">
                            ${leaveRecords.length ? leaveRecords.slice(0, 5).map(
                                /* Affiche le type, les dates et le statut d'un congé récent. */
                                (lv) => `
                                <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                                    <div>
                                        <p class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(translateLeaveType(lv.leaveType))} · ${escapeHtml(t(lv.days > 1 ? 'common.dayMany' : 'common.dayOne', { count: lv.days }))}</p>
                                        <p class="text-slate-500 dark:text-slate-400">${formatDate(lv.startDate)} – ${formatDate(lv.endDate)}</p>
                                    </div>
                                    ${renderStatusBadge(lv.status)}
                                </div>
                            `).join('') : `<p class="py-4 text-center text-xs text-slate-400">${escapeHtml(t('employees.details.noLeaves'))}</p>`}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    `;

    document.getElementById('detail-edit-btn')?.addEventListener('click',
        // Ouvre la fiche en modification et la réaffiche après sauvegarde.
        () => {
        openEmployeeModal({ employee, onSaved:
            // Recharge les informations après la modification du profil.
            () => renderDetails() });
    });

    document.getElementById('link-auth-account-btn')?.addEventListener('click',
        // Crée un compte Laravel pour l'employé puis le lie à sa fiche locale.
        async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        btn.textContent = t('employees.modal.creatingAccount');

        try {
            const account = await createEmployeeAuthAccount({
                firstName: employee.firstName,
                lastName: employee.lastName,
                email: employee.email,
            });
            const linked = linkEmployeeAuthAccount(employee.id, account.authUserId);
            const tempPassword = account.temporaryPassword;
            account.temporaryPassword = '';
            renderDetails();
            openCredentialsModal({
                employee: linked,
                email: account.email,
                authUserId: account.authUserId,
                temporaryPassword: tempPassword,
            });
        } catch (err) {
            toastError(err.message || t('employees.details.linkAuthFailed'));
            btn.disabled = false;
            btn.textContent = t('employees.details.createAndLinkAuth');
        }
    });

    document.getElementById('detail-delete-btn')?.addEventListener('click',
        // Demande confirmation avant de supprimer l'employé et de revenir à l'annuaire.
        async () => {
        const confirmed = await confirmDialog({
            title: t('employees.deleteConfirmTitle'),
            message: t('employees.details.deleteConfirmMsg', { name: employee.fullName, id: employee.id }),
            confirmLabel: t('employees.deleteConfirmTitle'),
            variant: 'danger',
        });
        if (!confirmed) return;

        try {
            deleteEmployee(employee.id);
            toastSuccess(t('employees.removedToast', { name: employee.fullName }));
            window.location.replace('employees.html');
        } catch (err) {
            toastError(err.message || t('employees.details.unableDelete'));
        }
    });
}

initAdminPage({
    activePage: 'employees',
    titleKey: 'nav.employeeProfile',
    skeleton: 'employee-details',
    breadcrumbs: [
        { labelKey: 'nav.employees', href: 'employees.html' },
        { labelKey: 'nav.profile' },
    ],
    renderContent: renderDetails,
});
