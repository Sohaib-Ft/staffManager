import { t, translateLeaveType } from '../i18n/index.js';
import { getAttendanceWorkSummary } from '../services/attendance.service.js';
import { approveLeaveAndSyncAttendance } from '../services/leave.service.js';
import { formatDate, formatHoursClock, formatWorkBalance, renderStatusBadge } from '../utils/formatters.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { closeModal, openModal } from './modal.js';
import { toastError, toastSuccess, toastWarning } from './notification.js';

// Approuve un congé, synchronise les présences ou demande comment résoudre un conflit.
export function approveLeaveWithConflictPrompt({
    leave,
    reviewNote = '',
    reviewerName = 'Administrator',
    onSuccess = null,
}) {
    try {
        const result = approveLeaveAndSyncAttendance(leave.id, {
            reviewNote,
            reviewerName,
            conflictResolution: 'abort',
        });

        const syncedDays = result.sync?.totalDates || leave.days;
        toastSuccess(t('leaves.approval.syncedToast', { id: leave.id, days: syncedDays }));
        if (typeof onSuccess === 'function') onSuccess(result);
        return;
    } catch (err) {
        if (err.code !== 'LEAVE_ATTENDANCE_CONFLICT') {
            toastError(err.message || t('leaves.approval.unableApprove'));
            return;
        }

        openLeaveConflictModal({
            leave,
            conflicts: err.conflicts || [],
            reviewNote,
            reviewerName,
            onSuccess,
        });
    }
}

// Affiche les pointages conflictuels et permet de choisir comment poursuivre l'approbation.
function openLeaveConflictModal({ leave, conflicts, reviewNote, reviewerName, onSuccess }) {
    const employeeName = leave.employeeName || leave.employeeId;

    const bodyHtml = `
        <div class="space-y-4">
            <div class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                ${icon('alert-triangle', 'mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400')}
                <div>
                    <p class="font-semibold">${escapeHtml(t('leaves.approval.conflictHeading'))}</p>
                    <p class="mt-1">
                        ${escapeHtml(t('leaves.approval.conflictBody', {
                            name: employeeName,
                            count: conflicts.length,
                            leaveType: translateLeaveType(leave.leaveType),
                            start: formatDate(leave.startDate),
                            end: formatDate(leave.endDate),
                        }))}
                    </p>
                </div>
            </div>

            <div class="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table class="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                    <thead class="bg-slate-50 dark:bg-slate-800/60">
                        <tr class="text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th class="px-3 py-2">${escapeHtml(t('leaves.approval.colDate'))}</th>
                            <th class="px-3 py-2">${escapeHtml(t('leaves.approval.colCurrentStatus'))}</th>
                            <th class="px-3 py-2">${escapeHtml(t('leaves.approval.colCheckInOut'))}</th>
                            <th class="px-3 py-2">${escapeHtml(t('leaves.approval.colHours'))}</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                        ${conflicts.map(
                            // Présente la date, le statut et les heures de chaque pointage en conflit.
                            (c) => {
                            const hours = getAttendanceWorkSummary(c);
                            return `
                                <tr>
                                    <td class="px-3 py-2 font-medium tabular-nums">${formatDate(c.date)}</td>
                                    <td class="px-3 py-2">${renderStatusBadge(c.status)}</td>
                                    <td class="px-3 py-2 tabular-nums text-slate-600 dark:text-slate-300">${escapeHtml(c.checkIn || '—')} – ${escapeHtml(c.checkOut || '—')}</td>
                                    <td class="px-3 py-2 tabular-nums">${formatHoursClock(hours.workingHours)} <span class="text-slate-500">${escapeHtml(formatWorkBalance(hours))}</span></td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>

            <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                ${escapeHtml(t('leaves.approval.conflictChoice'))}
            </p>
        </div>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            ${escapeHtml(t('common.cancel'))}
        </button>
        <button type="button" id="conflict-keep-btn" class="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300">
            ${escapeHtml(t('leaves.approval.keepBtn'))}
        </button>
        <button type="button" id="conflict-replace-btn" class="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700">
            ${escapeHtml(t('leaves.approval.replaceBtn'))}
        </button>
    `;

    openModal({
        title: t('leaves.approval.conflictTitle', { id: leave.id }),
        subtitle: t('leaves.approval.conflictSubtitle', { name: employeeName }),
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount:
            // Relie les boutons de résolution aux actions sur les présences conflictuelles.
            (root) => {
            // Applique le choix de résolution puis affiche le résultat à l'utilisateur.
            const applyResolution = (conflictResolution) => {
                try {
                    const result = approveLeaveAndSyncAttendance(leave.id, {
                        reviewNote,
                        reviewerName,
                        conflictResolution,
                    });
                    closeModal();
                    if (conflictResolution === 'keep_existing') {
                        toastWarning(t('leaves.approval.keepToast', { id: leave.id }));
                    } else {
                        toastSuccess(t('leaves.approval.replaceToast', { id: leave.id }));
                    }
                    if (typeof onSuccess === 'function') onSuccess(result);
                } catch (err) {
                    toastError(err.message || t('leaves.approval.resolveFailed'));
                }
            };

            root.querySelector('#conflict-keep-btn')?.addEventListener('click',
                // Conserve les pointages existants lors de l'approbation du congé.
                () => applyResolution('keep_existing'));
            root.querySelector('#conflict-replace-btn')?.addEventListener('click',
                // Remplace les pointages existants par ceux du congé approuvé.
                () => applyResolution('replace_with_leave'));
        },
    });
}
