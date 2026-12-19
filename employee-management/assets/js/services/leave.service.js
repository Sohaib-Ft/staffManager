import { STORAGE_KEYS } from '../config/config.js';
import { datesOverlap, getDaysBetweenInclusive, getTodayISO, toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

export const LEAVE_TYPES = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave', 'Other'];
export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected'];

export function getAllLeaves() {
    return readCollection(STORAGE_KEYS.LEAVES);
}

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
                employeeName: emp ? `${emp.firstName} ${emp.lastName}` : 'Unknown Employee',
                firstName: emp?.firstName || '',
                lastName: emp?.lastName || '',
                employeePhoto: emp?.photo || '',
                departmentId: emp?.departmentId || '',
                departmentName: emp ? (deptMap.get(emp.departmentId) || 'Unassigned') : 'Unassigned',
            };
        })
        .sort((a, b) => String(b.requestDate).localeCompare(String(a.requestDate)) || String(b.id).localeCompare(String(a.id)));
}

export function hasOverlappingApprovedLeave(employeeId, startDate, endDate, excludeLeaveId = null) {
    return getAllLeaves().find((lv) => (
        lv.id !== excludeLeaveId
        && lv.employeeId === employeeId
        && lv.status === 'Approved'
        && datesOverlap(startDate, endDate, lv.startDate, lv.endDate)
    )) || null;
}

export function validateLeavePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'employeeId', label: 'Employee', value: payload.employeeId, checks: [Rules.required] },
        { field: 'leaveType', label: 'Leave type', value: payload.leaveType, checks: [Rules.required] },
        { field: 'startDate', label: 'Start date', value: payload.startDate, checks: [Rules.required] },
        { field: 'endDate', label: 'End date', value: payload.endDate, checks: [Rules.required] },
        { field: 'reason', label: 'Reason', value: payload.reason, checks: [Rules.required] },
    ]);

    if (payload.startDate && payload.endDate && payload.endDate < payload.startDate) {
        errors.endDate = 'End date cannot be earlier than start date.';
    }

    if (payload.employeeId && payload.startDate && payload.endDate && !errors.endDate) {
        const overlap = hasOverlappingApprovedLeave(payload.employeeId, payload.startDate, payload.endDate, editingId);
        if (overlap) {
            errors.startDate = `Overlaps with approved leave ${overlap.id} (${overlap.startDate} to ${overlap.endDate}).`;
        }
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

export function createLeaveRequest(payload) {
    const validation = validateLeavePayload(payload);
    if (!validation.valid) {
        const err = new Error('Please fix the highlighted leave request fields.');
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
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : record.employeeId;

    logActivity({
        type: 'info',
        module: 'leaves',
        title: 'Leave request logged',
        description: `Created ${record.leaveType} request (${days} day${days > 1 ? 's' : ''}) for ${empName}.`,
    });

    return record;
}

export function reviewLeaveRequest(id, status, reviewNote = '', reviewerName = 'Administrator') {
    if (status !== 'Approved' && status !== 'Rejected') {
        throw new Error('Invalid leave decision status.');
    }

    const leaves = getAllLeaves();
    const index = leaves.findIndex((lv) => lv.id === id);
    if (index === -1) {
        throw new Error('Leave request not found.');
    }

    const current = leaves[index];

    if (status === 'Approved') {
        if (current.endDate < current.startDate) {
            throw new Error('Cannot approve leave with an invalid date range.');
        }
        const overlap = hasOverlappingApprovedLeave(current.employeeId, current.startDate, current.endDate, current.id);
        if (overlap) {
            throw new Error(`Cannot approve: overlaps with approved leave ${overlap.id} (${overlap.startDate} to ${overlap.endDate}).`);
        }
    }

    const updated = {
        ...current,
        status,
        reviewedBy: reviewerName,
        reviewedAt: getTodayISO(),
        reviewNote: String(reviewNote || '').trim(),
    };

    const next = [...leaves];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.LEAVES, next);

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === updated.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : updated.employeeId;

    logActivity({
        type: status === 'Approved' ? 'success' : 'error',
        module: 'leaves',
        title: `Leave request ${status.toLowerCase()}`,
        description: `${status} ${updated.leaveType} (${updated.days} day${updated.days > 1 ? 's' : ''}) for ${empName} (${updated.id}).`,
        actor: reviewerName,
    });

    return updated;
}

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
