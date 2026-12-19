import { STORAGE_KEYS } from '../config/config.js';
import { calculateWorkingHours, getMonthISO, getTodayISO, toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Half-day'];

export function getAllAttendance() {
    return readCollection(STORAGE_KEYS.ATTENDANCE);
}

export function getAttendanceEnriched() {
    const records = getAllAttendance();
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    return records
        .map((rec) => {
            const emp = empMap.get(rec.employeeId);
            return {
                ...rec,
                employeeName: emp ? `${emp.firstName} ${emp.lastName}` : 'Unknown Employee',
                employeePhoto: emp?.photo || '',
                firstName: emp?.firstName || '',
                lastName: emp?.lastName || '',
                departmentId: emp?.departmentId || '',
                departmentName: emp ? (deptMap.get(emp.departmentId) || 'Unassigned') : 'Unassigned',
            };
        })
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
}

export function validateAttendancePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'employeeId', label: 'Employee', value: payload.employeeId, checks: [Rules.required] },
        { field: 'date', label: 'Date', value: payload.date, checks: [Rules.required] },
        { field: 'status', label: 'Attendance status', value: payload.status, checks: [Rules.required] },
    ]);

    if (payload.status !== 'Absent') {
        if (!payload.checkIn) {
            errors.checkIn = 'Check-in time is required unless status is Absent.';
        }
        if (payload.checkIn && payload.checkOut && calculateWorkingHours(payload.checkIn, payload.checkOut) <= 0) {
            errors.checkOut = 'Check-out time must be later than check-in time.';
        }
    }

    const duplicate = getAllAttendance().find(
        (rec) => rec.id !== editingId && rec.employeeId === payload.employeeId && rec.date === payload.date
    );
    if (duplicate) {
        errors.date = 'An attendance record already exists for this employee on the selected date.';
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

export function createAttendance(payload) {
    const validation = validateAttendancePayload(payload);
    if (!validation.valid) {
        const err = new Error('Please fix the highlighted attendance fields.');
        err.errors = validation.errors;
        throw err;
    }

    const records = getAllAttendance();
    const isAbsent = payload.status === 'Absent';
    const checkIn = isAbsent ? '' : String(payload.checkIn || '');
    const checkOut = isAbsent ? '' : String(payload.checkOut || '');
    const workingHours = isAbsent ? 0 : calculateWorkingHours(checkIn, checkOut);

    const record = {
        id: generateUniqueId('ATT', records, 4),
        employeeId: payload.employeeId,
        date: payload.date,
        checkIn,
        checkOut,
        workingHours,
        status: payload.status,
        notes: String(payload.notes || '').trim(),
    };

    writeCollection(STORAGE_KEYS.ATTENDANCE, [record, ...records]);

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === record.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : record.employeeId;
    logActivity({
        type: 'info',
        module: 'attendance',
        title: 'Attendance recorded',
        description: `Marked ${empName} as ${record.status} on ${record.date}.`,
    });

    return record;
}

export function updateAttendance(id, payload) {
    const records = getAllAttendance();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) {
        throw new Error('Attendance record not found.');
    }

    const validation = validateAttendancePayload(payload, id);
    if (!validation.valid) {
        const err = new Error('Please fix the highlighted attendance fields.');
        err.errors = validation.errors;
        throw err;
    }

    const isAbsent = payload.status === 'Absent';
    const checkIn = isAbsent ? '' : String(payload.checkIn || '');
    const checkOut = isAbsent ? '' : String(payload.checkOut || '');
    const workingHours = isAbsent ? 0 : calculateWorkingHours(checkIn, checkOut);

    const updated = {
        ...records[index],
        employeeId: payload.employeeId,
        date: payload.date,
        checkIn,
        checkOut,
        workingHours,
        status: payload.status,
        notes: String(payload.notes || '').trim(),
    };

    const next = [...records];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.ATTENDANCE, next);

    logActivity({
        type: 'info',
        module: 'attendance',
        title: 'Attendance updated',
        description: `Updated attendance ${updated.id} (${updated.date}) to ${updated.status}.`,
    });

    return updated;
}

export function deleteAttendance(id) {
    const records = getAllAttendance();
    const target = records.find((r) => r.id === id);
    if (!target) {
        throw new Error('Attendance record not found.');
    }

    writeCollection(STORAGE_KEYS.ATTENDANCE, records.filter((r) => r.id !== id));

    logActivity({
        type: 'warning',
        module: 'attendance',
        title: 'Attendance deleted',
        description: `Deleted attendance record ${target.id} (${target.date}).`,
    });
}

export function getDailyAttendanceSummary(date = getTodayISO()) {
    const records = getAllAttendance().filter((r) => r.date === date);
    const activeEmployees = readCollection(STORAGE_KEYS.EMPLOYEES).filter((e) => e.status === 'Active');

    const counts = {
        date,
        totalRecorded: records.length,
        activeWorkforce: activeEmployees.length,
        Present: 0,
        Late: 0,
        'Half-day': 0,
        Absent: 0,
        totalHours: 0,
    };

    for (const r of records) {
        if (counts[r.status] !== undefined) {
            counts[r.status] += 1;
        }
        counts.totalHours += Number(r.workingHours) || 0;
    }

    counts.totalHours = Math.round(counts.totalHours * 100) / 100;
    counts.presentEffective = counts.Present + counts.Late + counts['Half-day'];
    return counts;
}

export function getMonthlyAttendanceSummary(monthISO = getMonthISO()) {
    const records = getAllAttendance().filter((r) => String(r.date || '').startsWith(monthISO));
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const empMap = new Map(employees.map((e) => [e.id, e]));

    const byEmployee = new Map();
    const totals = {
        month: monthISO,
        records: records.length,
        Present: 0,
        Late: 0,
        'Half-day': 0,
        Absent: 0,
        totalHours: 0,
    };

    for (const rec of records) {
        if (totals[rec.status] !== undefined) {
            totals[rec.status] += 1;
        }
        const hrs = Number(rec.workingHours) || 0;
        totals.totalHours += hrs;

        if (!byEmployee.has(rec.employeeId)) {
            const emp = empMap.get(rec.employeeId);
            byEmployee.set(rec.employeeId, {
                employeeId: rec.employeeId,
                employeeName: emp ? `${emp.firstName} ${emp.lastName}` : rec.employeeId,
                Present: 0,
                Late: 0,
                'Half-day': 0,
                Absent: 0,
                totalHours: 0,
                daysLogged: 0,
            });
        }
        const row = byEmployee.get(rec.employeeId);
        if (row[rec.status] !== undefined) row[rec.status] += 1;
        row.totalHours = Math.round((row.totalHours + hrs) * 100) / 100;
        row.daysLogged += 1;
    }

    totals.totalHours = Math.round(totals.totalHours * 100) / 100;

    return {
        totals,
        byEmployee: Array.from(byEmployee.values()).sort((a, b) => b.totalHours - a.totalHours),
    };
}

export function exportAttendanceToCsv(records = getAttendanceEnriched()) {
    const headers = [
        'Attendance ID',
        'Employee ID',
        'Employee Name',
        'Department',
        'Date',
        'Check-in',
        'Check-out',
        'Working Hours',
        'Status',
        'Notes',
    ];

    const rows = records.map((r) => [
        r.id,
        r.employeeId,
        r.employeeName,
        r.departmentName,
        r.date,
        r.checkIn || '',
        r.checkOut || '',
        r.workingHours,
        r.status,
        r.notes || '',
    ]);

    toCsvAndDownload(`attendance-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}
