import { STORAGE_KEYS } from '../config/config.js';
import { t } from '../i18n/index.js';
import { datesOverlap, getDateRangeInclusive, getDaysBetweenInclusive, getTodayISO, toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';
import { getAllAttendance } from './attendance.service.js';

export const LEAVE_TYPES = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave', 'Other'];
export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected'];

const CONFLICTING_ATTENDANCE_STATUSES = new Set(['Present', 'Late', 'Half-day']);

// Retourne la liste brute de toutes les demandes de congé enregistrées.
export function getAllLeaves() {
    return readCollection(STORAGE_KEYS.LEAVES);
}

// Retourne toutes les demandes de congé triées et enrichies avec les informations de l'employé.
export function getLeavesEnriched() {
    const leaves = getAllLeaves();
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    return leaves
        .map((lv) => {
            const emp = empMap.get(lv.employeeId);
            return {
                ...lv,
                employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : 'Unknown Employee',
                firstName: emp?.firstName || '',
                lastName: emp?.lastName || '',
                employeePhoto: emp?.photo || '',
                departmentId: emp?.departmentId || '',
                departmentName: emp ? (deptMap.get(emp.departmentId) || 'Unassigned') : 'Unassigned',
            };
        })
        .sort((a, b) => String(b.requestDate).localeCompare(String(a.requestDate)) || String(b.id).localeCompare(String(a.id)));
}

// Recherche un congé déjà approuvé qui chevauche une période pour un même employé.
export function hasOverlappingApprovedLeave(employeeId, startDate, endDate, excludeLeaveId = null) {
    return getAllLeaves().find((lv) => (
        lv.id !== excludeLeaveId
        && lv.employeeId === employeeId
        && lv.status === 'Approved'
        && datesOverlap(startDate, endDate, lv.startDate, lv.endDate)
    )) || null;
}

// Valide les champs d'une demande de congé, l'ordre des dates et l'absence de chevauchement.
export function validateLeavePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'employeeId', label: t('leaves.employee'), value: payload.employeeId, checks: [Rules.required] },
        { field: 'leaveType', label: t('leaves.leaveType'), value: payload.leaveType, checks: [Rules.required] },
        { field: 'startDate', label: t('leaves.startDate'), value: payload.startDate, checks: [Rules.required] },
        { field: 'endDate', label: t('leaves.endDate'), value: payload.endDate, checks: [Rules.required] },
        { field: 'reason', label: t('leaves.reason'), value: payload.reason, checks: [Rules.required] },
    ]);

    if (payload.startDate && payload.endDate && payload.endDate < payload.startDate) {
        errors.endDate = t('validation.endDateBeforeStart');
    }

    if (payload.employeeId && payload.startDate && payload.endDate && !errors.endDate) {
        const overlap = hasOverlappingApprovedLeave(payload.employeeId, payload.startDate, payload.endDate, editingId);
        if (overlap) {
            errors.startDate = t('validation.overlapApprovedLeave', { id: overlap.id, startDate: overlap.startDate, endDate: overlap.endDate });
        }
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

// Enregistre une nouvelle demande de congé en statut en attente et journalise sa création.
export function createLeaveRequest(payload) {
    const validation = validateLeavePayload(payload);
    if (!validation.valid) {
        const err = new Error(t('validation.fixLeaveFields'));
        err.errors = validation.errors;
        throw err;
    }

    const leaves = getAllLeaves();
    const days = getDaysBetweenInclusive(payload.startDate, payload.endDate);
    const record = {
        id: generateUniqueId('LVE', leaves, 4),
        employeeId: payload.employeeId,
        leaveType: payload.leaveType,
        startDate: payload.startDate,
        endDate: payload.endDate,
        days,
        reason: String(payload.reason || '').trim(),
        requestDate: payload.requestDate || getTodayISO(),
        status: 'Pending',
        reviewedBy: '',
        reviewedAt: '',
        reviewNote: '',
    };

    writeCollection(STORAGE_KEYS.LEAVES, [record, ...leaves]);

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === record.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : record.employeeId;

    logActivity({
        type: 'info',
        module: 'leaves',
        title: 'Leave request logged',
        description: `Created ${record.leaveType} request (${days} day${days > 1 ? 's' : ''}) for ${empName}.`,
        employeeId: record.employeeId,
    });

    return record;
}

// Détecte les pointages de travail ou autres congés qui entrent en conflit avec un congé.
/**
 * Inspects existing attendance records across a leave's inclusive date range
 * and returns any Present, Late, Half-day, or foreign On Leave conflicts.
 */
export function inspectLeaveAttendanceConflicts(leave) {
    if (!leave || !leave.employeeId || !leave.startDate || !leave.endDate) return [];

    const dates = getDateRangeInclusive(leave.startDate, leave.endDate);
    if (!dates.length) return [];

    const dateSet = new Set(dates);
    const approvedLeaveIds = new Set(
        getAllLeaves().filter((l) => l.status === 'Approved').map((l) => l.id)
    );

    const conflicts = [];
    for (const rec of getAllAttendance()) {
        if (rec.employeeId !== leave.employeeId || !dateSet.has(rec.date)) continue;

        const isActiveWorkConflict = CONFLICTING_ATTENDANCE_STATUSES.has(rec.status);
        const isOtherApprovedLeave = rec.status === 'On Leave'
            && rec.leaveId
            && rec.leaveId !== leave.id
            && approvedLeaveIds.has(rec.leaveId);

        if (isActiveWorkConflict || isOtherApprovedLeave) {
            conflicts.push({
                date: rec.date,
                attendanceId: rec.id,
                status: rec.status,
                checkIn: rec.checkIn || '',
                checkOut: rec.checkOut || '',
                workingHours: Number(rec.workingHours) || 0,
                notes: rec.notes || '',
                leaveId: rec.leaveId || '',
            });
        }
    }

    return conflicts.sort((a, b) => a.date.localeCompare(b.date));
}

// Synchronise tous les jours d'un congé approuvé dans les présences selon la stratégie de conflit choisie.
/**
 * Synchronizes an Approved leave's full inclusive date range with `ems_attendance`.
 * Never silently overwrites Present, Late, or Half-day attendance.
 */
export function syncApprovedLeaveWithAttendance(
    leave,
    { conflictResolution = 'abort', actor = 'Administrator' } = {}
) {
    if (!leave || !leave.id || !leave.employeeId) {
        throw new Error(t('validation.validLeaveRequired'));
    }
    if (leave.status !== 'Approved') {
        throw new Error(t('validation.onlyApprovedCanSync'));
    }

    const dates = getDateRangeInclusive(leave.startDate, leave.endDate);
    if (!dates.length) {
        throw new Error(t('validation.leaveRangeInvalidSync'));
    }

    const conflicts = inspectLeaveAttendanceConflicts(leave);
    if (conflicts.length > 0 && conflictResolution === 'abort') {
        const err = new Error(t('validation.leaveConflictError'));
        err.code = 'LEAVE_ATTENDANCE_CONFLICT';
        err.conflicts = conflicts;
        err.leave = leave;
        throw err;
    }

    const conflictByDate = new Map(conflicts.map((c) => [c.date, c]));
    const records = getAllAttendance();

    // Index existing records by employeeId + date and prepare fast sequential ID allocation.
    const indexByDate = new Map();
    let maxNumericId = 0;
    const idSet = new Set();

    for (let i = 0; i < records.length; i += 1) {
        const rec = records[i];
        if (!rec) continue;
        if (rec.employeeId === leave.employeeId && rec.date && !indexByDate.has(rec.date)) {
            indexByDate.set(rec.date, i);
        }
        if (typeof rec.id === 'string') {
            idSet.add(rec.id);
            const match = rec.id.match(/^ATT-(\d+)$/);
            if (match) {
                const n = Number.parseInt(match[1], 10);
                if (n > maxNumericId) maxNumericId = n;
            }
        }
    }

    const nextRecords = [...records];
    const created = [];
    let nextSeq = maxNumericId + 1;
    let updatedCount = 0;
    let preservedCount = 0;
    let replacedCount = 0;
    const flaggedConflicts = [];
    const replacedAudit = [];
    const defaultNote = `Approved ${leave.leaveType}`;

    for (const date of dates) {
        const existingIdx = indexByDate.get(date);

        if (existingIdx === undefined) {
            let candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
            while (idSet.has(candidateId)) {
                nextSeq += 1;
                candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
            }
            idSet.add(candidateId);
            nextSeq += 1;

            created.push({
                id: candidateId,
                employeeId: leave.employeeId,
                date,
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                status: 'On Leave',
                notes: defaultNote,
                leaveId: leave.id,
                initializedBy: 'leave-sync',
            });
            continue;
        }

        const existing = nextRecords[existingIdx];

        // Case A: Absent -> automatically convert to On Leave
        if (existing.status === 'Absent') {
            updatedCount += 1;
            nextRecords[existingIdx] = {
                ...existing,
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                status: 'On Leave',
                notes: existing.notes && existing.notes !== 'Unplanned absence' ? existing.notes : defaultNote,
                leaveId: leave.id,
                previousStatus: 'Absent',
                initializedBy: 'leave-sync',
            };
            continue;
        }

        // Case B: Already On Leave for the same leave (or unlinked On Leave) -> preserve idempotently
        if (existing.status === 'On Leave' && (!existing.leaveId || existing.leaveId === leave.id)) {
            if (!existing.leaveId) {
                nextRecords[existingIdx] = {
                    ...existing,
                    leaveId: leave.id,
                };
            }
            preservedCount += 1;
            continue;
        }

        // Case C: Conflict (Present / Late / Half-day / another Approved leave)
        const conflict = conflictByDate.get(date);
        if (conflictResolution === 'keep_existing') {
            preservedCount += 1;
            if (conflict) flaggedConflicts.push(conflict);
            continue;
        }

        if (conflictResolution === 'replace_with_leave') {
            replacedCount += 1;
            replacedAudit.push({
                date,
                attendanceId: existing.id,
                previousStatus: existing.status,
                previousCheckIn: existing.checkIn || '',
                previousCheckOut: existing.checkOut || '',
                previousWorkingHours: existing.workingHours || 0,
                previousNotes: existing.notes || '',
            });
            nextRecords[existingIdx] = {
                ...existing,
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                status: 'On Leave',
                notes: defaultNote,
                leaveId: leave.id,
                previousStatus: existing.status,
                initializedBy: 'leave-sync',
            };
        }
    }

    if (created.length > 0 || updatedCount > 0 || replacedCount > 0) {
        writeCollection(STORAGE_KEYS.ATTENDANCE, [...created, ...nextRecords]);
    }

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === leave.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : leave.employeeId;

    if (flaggedConflicts.length > 0) {
        const list = flaggedConflicts.map((c) => `${c.date} (${c.status})`).join(', ');
        logActivity({
            type: 'warning',
            module: 'attendance',
            title: 'Leave-attendance conflict flagged',
            description: `Approved ${leave.id} for ${empName} while keeping existing attendance on: ${list}.`,
            actor,
            employeeId: leave.employeeId,
        });
    }

    if (replacedAudit.length > 0) {
        const list = replacedAudit.map((r) => `${r.date} (was ${r.previousStatus} ${r.previousCheckIn || ''}–${r.previousCheckOut || ''})`).join('; ');
        logActivity({
            type: 'warning',
            module: 'attendance',
            title: 'Conflicting attendance replaced by leave',
            description: `Replaced attendance for ${empName} (${leave.id}) with On Leave. Original: ${list}.`,
            actor,
            employeeId: leave.employeeId,
        });
    }

    return {
        createdCount: created.length,
        updatedCount,
        preservedCount,
        replacedCount,
        flaggedConflicts,
        replacedAudit,
        totalDates: dates.length,
    };
}

// Annule ou restaure les pointages générés par un congé lorsqu'il est rejeté ou modifié.
/**
 * Safely reconciles (reverts or removes) attendance records linked exclusively to `leave.id`.
 * Never removes independently recorded attendance or records belonging to another leave.
 */
export function reconcileLeaveAttendance(leave, { actor = 'Administrator' } = {}) {
    if (!leave || !leave.id || !leave.employeeId) {
        return { revertedCount: 0, removedCount: 0 };
    }

    const dates = new Set(getDateRangeInclusive(leave.startDate, leave.endDate));
    const records = getAllAttendance();
    let revertedCount = 0;
    let removedCount = 0;
    const nextRecords = [];

    for (const rec of records) {
        const belongsToThisLeave = rec
            && rec.employeeId === leave.employeeId
            && rec.leaveId === leave.id
            && rec.status === 'On Leave'
            && dates.has(rec.date);

        if (!belongsToThisLeave) {
            nextRecords.push(rec);
            continue;
        }

        if (rec.previousStatus === 'Absent') {
            revertedCount += 1;
            const reverted = {
                ...rec,
                status: 'Absent',
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                notes: rec.notes === `Approved ${leave.leaveType}` ? '' : rec.notes,
                initializedBy: 'auto',
            };
            delete reverted.leaveId;
            delete reverted.previousStatus;
            nextRecords.push(reverted);
        } else {
            // Record was generated exclusively for this leave -> remove without inventing Present
            removedCount += 1;
        }
    }

    if (revertedCount > 0 || removedCount > 0) {
        writeCollection(STORAGE_KEYS.ATTENDANCE, nextRecords);
        logActivity({
            type: 'info',
            module: 'attendance',
            title: 'Leave attendance reconciled',
            description: `Reconciled attendance for ${leave.id}: ${revertedCount} reverted to Absent, ${removedCount} removed.`,
            actor,
            employeeId: leave.employeeId,
        });
    }

    return { revertedCount, removedCount };
}

// Modifie les dates d'un congé approuvé et réajuste les présences liées avec retour arrière en cas d'erreur.
/**
 * Reconciles attendance when an approved leave's date range is modified.
 */
export function updateApprovedLeaveDates(leaveId, newStartDate, newEndDate, { conflictResolution = 'abort', actor = 'Administrator' } = {}) {
    const leaves = getAllLeaves();
    const index = leaves.findIndex((lv) => lv.id === leaveId);
    if (index === -1) throw new Error(t('validation.leaveNotFound'));

    const current = leaves[index];
    if (!newStartDate || !newEndDate || newEndDate < newStartDate) {
        throw new Error(t('validation.endDateBeforeStart'));
    }

    const overlap = hasOverlappingApprovedLeave(current.employeeId, newStartDate, newEndDate, current.id);
    if (overlap) {
        throw new Error(t('validation.overlapApprovedLeave', { id: overlap.id, startDate: overlap.startDate, endDate: overlap.endDate }));
    }

    const updatedLeave = {
        ...current,
        startDate: newStartDate,
        endDate: newEndDate,
        days: getDaysBetweenInclusive(newStartDate, newEndDate),
    };

    const conflicts = updatedLeave.status === 'Approved' ? inspectLeaveAttendanceConflicts(updatedLeave) : [];
    if (conflicts.length > 0 && conflictResolution === 'abort') {
        const err = new Error(t('validation.leaveUpdatedRangeConflict'));
        err.code = 'LEAVE_ATTENDANCE_CONFLICT';
        err.conflicts = conflicts;
        err.leave = updatedLeave;
        throw err;
    }

    const previousSnapshot = [...leaves];
    const nextLeaves = [...leaves];
    nextLeaves[index] = updatedLeave;
    writeCollection(STORAGE_KEYS.LEAVES, nextLeaves);

    try {
        if (updatedLeave.status === 'Approved') {
            // Reconcile dates removed from the old range
            const newDateSet = new Set(getDateRangeInclusive(newStartDate, newEndDate));
            const oldDatesOutside = getDateRangeInclusive(current.startDate, current.endDate).filter((d) => !newDateSet.has(d));
            if (oldDatesOutside.length > 0) {
                const records = getAllAttendance();
                const outsideSet = new Set(oldDatesOutside);
                const reconciled = [];
                for (const rec of records) {
                    if (rec.employeeId === updatedLeave.employeeId && rec.leaveId === updatedLeave.id && rec.status === 'On Leave' && outsideSet.has(rec.date)) {
                        if (rec.previousStatus === 'Absent') {
                            const rev = { ...rec, status: 'Absent', workingHours: 0, notes: rec.notes === `Approved ${current.leaveType}` ? '' : rec.notes, initializedBy: 'auto' };
                            delete rev.leaveId;
                            delete rev.previousStatus;
                            reconciled.push(rev);
                        }
                        continue;
                    }
                    reconciled.push(rec);
                }
                writeCollection(STORAGE_KEYS.ATTENDANCE, reconciled);
            }
            const sync = syncApprovedLeaveWithAttendance(updatedLeave, { conflictResolution, actor });
            return { leave: updatedLeave, sync };
        }
        return { leave: updatedLeave, sync: null };
    } catch (err) {
        writeCollection(STORAGE_KEYS.LEAVES, previousSnapshot);
        throw err;
    }
}

// Approuve une demande de congé et synchronise les présences avec annulation en cas d'échec.
/**
 * Approves a leave request and synchronizes all covered dates into `ems_attendance`
 * as `On Leave`. Performs conflict detection before committing and rolls back `ems_leaves`
 * if attendance persistence fails.
 */
export function approveLeaveAndSyncAttendance(
    id,
    { reviewNote = '', reviewerName = 'Administrator', conflictResolution = 'abort' } = {}
) {
    const leaves = getAllLeaves();
    const index = leaves.findIndex((lv) => lv.id === id);
    if (index === -1) {
        throw new Error(t('validation.leaveNotFound'));
    }

    const current = leaves[index];
    if (current.endDate < current.startDate) {
        throw new Error(t('validation.cannotApproveInvalidRange'));
    }

    const overlap = hasOverlappingApprovedLeave(current.employeeId, current.startDate, current.endDate, current.id);
    if (overlap) {
        throw new Error(t('validation.cannotApproveOverlap', { id: overlap.id, startDate: overlap.startDate, endDate: overlap.endDate }));
    }

    // Repeated approval: idempotent sync without duplicating leave or attendance records
    if (current.status === 'Approved') {
        const sync = syncApprovedLeaveWithAttendance(current, { conflictResolution, actor: reviewerName });
        return { leave: current, sync, alreadyApproved: true };
    }

    // Check attendance conflicts before mutating ems_leaves
    const conflicts = inspectLeaveAttendanceConflicts(current);
    if (conflicts.length > 0 && conflictResolution === 'abort') {
        const err = new Error(t('validation.leaveConflictError'));
        err.code = 'LEAVE_ATTENDANCE_CONFLICT';
        err.conflicts = conflicts;
        err.leave = current;
        throw err;
    }

    const updated = {
        ...current,
        status: 'Approved',
        reviewedBy: reviewerName,
        reviewedAt: new Date().toISOString(),
        reviewNote: String(reviewNote || '').trim(),
        hasAttendanceConflict: conflictResolution === 'keep_existing' && conflicts.length > 0,
    };

    const previousLeavesSnapshot = [...leaves];
    const nextLeaves = [...leaves];
    nextLeaves[index] = updated;
    writeCollection(STORAGE_KEYS.LEAVES, nextLeaves);

    let sync;
    try {
        sync = syncApprovedLeaveWithAttendance(updated, {
            conflictResolution,
            actor: reviewerName,
        });
    } catch (syncError) {
        // Compensating rollback to keep ems_leaves consistent if ems_attendance write fails
        writeCollection(STORAGE_KEYS.LEAVES, previousLeavesSnapshot);
        throw syncError;
    }

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === updated.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : updated.employeeId;

    logActivity({
        type: 'success',
        module: 'leaves',
        title: 'Leave request approved',
        description: `Approved ${updated.leaveType} (${updated.days} day${updated.days > 1 ? 's' : ''}) for ${empName} (${updated.id}) and synchronized ${sync.totalDates} attendance day(s).`,
        actor: reviewerName,
        employeeId: updated.employeeId,
    });

    return { leave: updated, sync, alreadyApproved: false };
}

// Applique une décision d'approbation ou de rejet sur un congé et met à jour les présences.
export function reviewLeaveRequest(id, status, reviewNote = '', reviewerName = 'Administrator', options = {}) {
    if (status === 'Approved') {
        const result = approveLeaveAndSyncAttendance(id, {
            reviewNote,
            reviewerName,
            conflictResolution: options.conflictResolution || 'abort',
        });
        return result.leave;
    }

    if (status !== 'Rejected') {
        throw new Error(t('validation.invalidLeaveDecision'));
    }

    const leaves = getAllLeaves();
    const index = leaves.findIndex((lv) => lv.id === id);
    if (index === -1) {
        throw new Error(t('validation.leaveNotFound'));
    }

    const current = leaves[index];
    const wasApproved = current.status === 'Approved';

    const updated = {
        ...current,
        status: 'Rejected',
        reviewedBy: reviewerName,
        reviewedAt: new Date().toISOString(),
        reviewNote: String(reviewNote || '').trim(),
        hasAttendanceConflict: false,
    };

    const next = [...leaves];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.LEAVES, next);

    if (wasApproved) {
        reconcileLeaveAttendance(current, { actor: reviewerName });
    }

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === updated.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : updated.employeeId;

    logActivity({
        type: 'error',
        module: 'leaves',
        title: 'Leave request rejected',
        description: `Rejected ${updated.leaveType} (${updated.days} day${updated.days > 1 ? 's' : ''}) for ${empName} (${updated.id}).`,
        actor: reviewerName,
        employeeId: updated.employeeId,
    });

    return updated;
}

// Calcule les statistiques globales des congés par statut, jours approuvés et type.
export function getLeaveStatistics() {
    const leaves = getAllLeaves();
    const stats = {
        total: leaves.length,
        pending: 0,
        approved: 0,
        rejected: 0,
        totalApprovedDays: 0,
        byType: {},
    };

    for (const type of LEAVE_TYPES) {
        stats.byType[type] = 0;
    }

    for (const lv of leaves) {
        if (lv.status === 'Pending') stats.pending += 1;
        if (lv.status === 'Approved') {
            stats.approved += 1;
            stats.totalApprovedDays += Number(lv.days) || 0;
        }
        if (lv.status === 'Rejected') stats.rejected += 1;

        if (stats.byType[lv.leaveType] !== undefined) {
            stats.byType[lv.leaveType] += 1;
        } else {
            stats.byType.Other += 1;
        }
    }

    return stats;
}

// Exporte les demandes de congé fournies au format CSV téléchargeable.
export function exportLeavesToCsv(leaves = getLeavesEnriched()) {
    const headers = [
        'Leave ID',
        'Employee ID',
        'Employee Name',
        'Department',
        'Leave Type',
        'Start Date',
        'End Date',
        'Days',
        'Reason',
        'Request Date',
        'Status',
        'Reviewed By',
        'Review Note',
    ];

    const rows = leaves.map((lv) => [
        lv.id,
        lv.employeeId,
        lv.employeeName,
        lv.departmentName,
        lv.leaveType,
        lv.startDate,
        lv.endDate,
        lv.days,
        lv.reason,
        lv.requestDate,
        lv.status,
        lv.reviewedBy || '',
        lv.reviewNote || '',
    ]);

    toCsvAndDownload(`leaves-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

// Retourne toutes les demandes de congé d'un employé triées par date de demande décroissante.
export function getEmployeeLeaves(employeeId) {
    if (!employeeId) return [];
    return getAllLeaves()
        .filter((lv) => lv.employeeId === employeeId)
        .sort((a, b) => String(b.requestDate).localeCompare(String(a.requestDate)) || String(b.id).localeCompare(String(a.id)));
}

// Calcule les statistiques de congés propres à un employé donné.
export function getEmployeeLeaveStatistics(employeeId, leaves = getEmployeeLeaves(employeeId)) {
    const stats = {
        total: leaves.length,
        pending: 0,
        approved: 0,
        rejected: 0,
        totalApprovedDays: 0,
        byType: {},
    };

    for (const type of LEAVE_TYPES) {
        stats.byType[type] = 0;
    }

    for (const lv of leaves) {
        if (lv.status === 'Pending') stats.pending += 1;
        if (lv.status === 'Approved') {
            stats.approved += 1;
            stats.totalApprovedDays += Number(lv.days) || 0;
        }
        if (lv.status === 'Rejected') stats.rejected += 1;

        if (stats.byType[lv.leaveType] !== undefined) {
            stats.byType[lv.leaveType] += 1;
        } else {
            stats.byType.Other += 1;
        }
    }

    return stats;
}

// Permet à un employé d'annuler sa propre demande de congé encore en attente.
export function cancelPendingLeaveRequest(leaveId, employeeId) {
    const leaves = getAllLeaves();
    const target = leaves.find((lv) => lv.id === leaveId);
    if (!target) {
        throw new Error(t('validation.leaveNotFound'));
    }
    if (target.employeeId !== employeeId) {
        throw new Error(t('validation.unauthorizedCancelLeave'));
    }
    if (target.status !== 'Pending') {
        throw new Error(t('validation.onlyPendingCancel'));
    }

    writeCollection(
        STORAGE_KEYS.LEAVES,
        leaves.filter((lv) => lv.id !== leaveId)
    );

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : employeeId;
    logActivity({
        type: 'warning',
        module: 'leaves',
        title: 'Leave request cancelled',
        description: `${empName} cancelled pending ${target.leaveType} request (${target.id}).`,
        actor: empName || 'Employee',
        employeeId,
    });

    return target;
}

// Exporte les demandes de congé d'un employé au format CSV téléchargeable.
export function exportEmployeeLeavesToCsv(employee, leaves = getEmployeeLeaves(employee?.id)) {
    const headers = ['Leave ID', 'Leave Type', 'Start Date', 'End Date', 'Days', 'Reason', 'Submitted', 'Status', 'Review Note'];
    const rows = leaves.map((lv) => [
        lv.id,
        lv.leaveType,
        lv.startDate,
        lv.endDate,
        lv.days,
        lv.reason,
        lv.requestDate,
        lv.status,
        lv.reviewNote || '',
    ]);
    toCsvAndDownload(`my-leaves-${employee?.id || 'employee'}-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}
