import { approveLeaveAndSyncAttendance } from '../services/leave.service.js';
import { formatDate, formatHours, renderStatusBadge } from '../utils/formatters.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { closeModal, openModal } from './modal.js';
import { toastError, toastSuccess, toastWarning } from './notification.js';

/**
 * Attempts to approve a leave request and synchronize attendance.
 * If existing Present/Late/Half-day attendance conflicts are detected, opens
 * an explicit resolution dialog so nothing is overwritten silently.
 */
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
        toastSuccess(
            `Leave ${leave.id} approved and synchronized ${syncedDays} attendance day(s) as On Leave.`
        );
        if (typeof onSuccess === 'function') onSuccess(result);
        return;
    } catch (err) {
        if (err.code !== 'LEAVE_ATTENDANCE_CONFLICT') {
            toastError(err.message || 'Unable to approve leave request.');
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

function openLeaveConflictModal({ leave, conflicts, reviewNote, reviewerName, onSuccess }) {
    const employeeName = leave.employeeName || leave.employeeId;

    const bodyHtml = `
        <div class="space-y-4">
            <div class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                ${icon('alert-triangle', 'mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400')}
                <div>
                    <p class="font-semibold">Attendance Conflict Detected</p>
                    <p class="mt-1">
                        <strong>${escapeHtml(employeeName)}</strong> already has recorded attendance on
                        <strong>${conflicts.length}</strong> date(s) covered by this <strong>${escapeHtml(leave.leaveType)}</strong>
                        (${formatDate(leave.startDate)} – ${formatDate(leave.endDate)}).
                        Approving this leave may conflict with existing attendance information.
                    </p>
                </div>
            </div>

            <div class="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table class="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                    <thead class="bg-slate-50 dark:bg-slate-800/60">
                        <tr class="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th class="px-3 py-2">Date</th>
                            <th class="px-3 py-2">Current Status</th>
                            <th class="px-3 py-2">Check-in / Out</th>
                            <th class="px-3 py-2">Hours</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                        ${conflicts.map((c) => `
                            <tr>
                                <td class="px-3 py-2 font-medium tabular-nums">${formatDate(c.date)}</td>
                                <td class="px-3 py-2">${renderStatusBadge(c.status)}</td>
                                <td class="px-3 py-2 tabular-nums text-slate-600 dark:text-slate-300">${escapeHtml(c.checkIn || '—')} – ${escapeHtml(c.checkOut || '—')}</td>
                                <td class="px-3 py-2 tabular-nums">${formatHours(c.workingHours)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <p class="text-xs leading-5 text-slate-600 dark:text-slate-300">
                Choose how to handle the conflicting date(s). Non-conflicting dates in the leave period will be marked <strong>On Leave</strong>.
            </p>
        </div>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Cancel
        </button>
        <button type="button" id="conflict-keep-btn" class="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300">
            Keep Existing Attendance &amp; Flag Conflict
        </button>
        <button type="button" id="conflict-replace-btn" class="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700">
            Replace with "On Leave" &amp; Approve
        </button>
    `;

    openModal({
        title: `Resolve Attendance Conflict · ${leave.id}`,
        subtitle: `Review existing records for ${employeeName} before approving.`,
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount: (root) => {
            const applyResolution = (conflictResolution) => {
                try {
                    const result = approveLeaveAndSyncAttendance(leave.id, {
                        reviewNote,
                        reviewerName,
                        conflictResolution,
                    });
                    closeModal();
                    if (conflictResolution === 'keep_existing') {
                        toastWarning(
                            `Leave ${leave.id} approved. Existing attendance preserved and conflict flagged in activity log.`
                        );
                    } else {
                        toastSuccess(
                            `Leave ${leave.id} approved and conflicting attendance replaced with On Leave (original values logged).`
                        );
                    }
                    if (typeof onSuccess === 'function') onSuccess(result);
                } catch (err) {
                    toastError(err.message || 'Failed to resolve conflict.');
                }
            };

            root.querySelector('#conflict-keep-btn')?.addEventListener('click', () => applyResolution('keep_existing'));
            root.querySelector('#conflict-replace-btn')?.addEventListener('click', () => applyResolution('replace_with_leave'));
        },
    });
}
