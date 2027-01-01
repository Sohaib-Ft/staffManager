import { STORAGE_KEYS } from '../config/config.js';
import { t, translateStatus } from '../i18n/index.js';
import { formatHoursClock } from '../utils/formatters.js';
import { calculateWorkingHours, calculateWorkingMinutes, getDateRangeInclusive, getMonthISO, getTodayISO, toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Half-day', 'On Leave'];
export const DAILY_WORKING_HOURS = 8;

// Indique si un statut de présence correspond à une journée non travaillée.
function isNonWorkingStatus(status) {
    return status === 'Absent' || status === 'On Leave';
}

// Calcule les heures travaillées et l'écart par rapport à la journée standard pour un pointage.
export function getAttendanceWorkSummary(record) {
    if (!record || isNonWorkingStatus(record.status)) {
        return { state: 'not-working', workingHours: null, difference: null };
    }

    const minutes = calculateWorkingMinutes(record.checkIn, record.checkOut);
    if (minutes === null) {
        return { state: 'incomplete', workingHours: null, difference: null };
    }

    const workingHours = Math.round((minutes / 60) * 10000) / 10000;
    const difference = Math.round((workingHours - DAILY_WORKING_HOURS) * 10000) / 10000;
    return {
        state: difference > 0 ? 'overtime' : difference < 0 ? 'remaining' : 'complete',
        workingHours,
        difference,
    };
}

// Additionne le total et la moyenne d'heures travaillées sur une liste de pointages.
export function getWorkingHoursMetrics(records = []) {
    let totalHours = 0;
    let completedDays = 0;

    for (const record of records) {
        const summary = getAttendanceWorkSummary(record);
        if (summary.workingHours === null) continue;
        totalHours += summary.workingHours;
        completedDays += 1;
    }

    totalHours = Math.round(totalHours * 100) / 100;
    return {
        totalHours,
        completedDays,
        averageHours: completedDays ? Math.round((totalHours / completedDays) * 100) / 100 : 0,
    };
}

// Retourne les congés approuvés qui couvrent une date donnée.
export function getApprovedLeavesForDate(date) {
    if (!isValidISODate(date)) return [];
    return readCollection(STORAGE_KEYS.LEAVES).filter((lv) => (
        lv && lv.status === 'Approved' && lv.startDate <= date && date <= lv.endDate
    ));
}

// Indexe les congés approuvés par identifiant d'employé pour une date donnée.
export function getApprovedLeaveMapForDate(date) {
    const map = new Map();
    for (const lv of getApprovedLeavesForDate(date)) {
        if (lv.employeeId && !map.has(lv.employeeId)) {
            map.set(lv.employeeId, lv);
        }
    }
    return map;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Vérifie qu'une chaîne représente une date calendaire réelle au format AAAA-MM-JJ.
export function isValidISODate(dateStr) {
    if (typeof dateStr !== 'string' || !ISO_DATE_REGEX.test(dateStr)) return false;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
        dt.getUTCFullYear() === y
        && dt.getUTCMonth() === m - 1
        && dt.getUTCDate() === d
    );
}

// Vérifie qu'une chaîne représente une heure valide sur 24 heures au format HH:MM.
export function isValidTimeHHMM(timeStr) {
    return typeof timeStr === 'string' && TIME_HHMM_REGEX.test(timeStr.trim());
}

// Extrait la date d'embauche valide d'un employé au format ISO ou renvoie vide.
export function getEmployeeHireDate(employee) {
    const value = employee?.hireDate;
    return isValidISODate(value) ? String(value).slice(0, 10) : '';
}

// Extrait la date de fin de contrat valide d'un employé si elle existe.
function getEmployeeEndDate(employee) {
    // Support optional end-date fields defensively; current data model has no end date.
    const value = employee?.endDate ?? employee?.employmentEndDate ?? employee?.terminationDate ?? '';
    return isValidISODate(value) ? String(value).slice(0, 10) : '';
}

// Indique si un employé a le statut actif requis pour le suivi des présences.
function isEmployeeActiveForAttendance(employee) {
    return employee?.status === 'Active';
}

// Vérifie si un employé actif était bien en poste à une date donnée.
function isEmployeeEligibleOnDate(employee, date) {
    if (!employee || !isValidISODate(date)) return false;
    if (!isEmployeeActiveForAttendance(employee)) return false;
    const hireDate = getEmployeeHireDate(employee);
    if (hireDate && date < hireDate) {
        return false;
    }
    const endDate = getEmployeeEndDate(employee);
    if (endDate && date > endDate) {
        return false;
    }
    return true;
}

// Vérifie que la date d'un pointage appartient à la période d'emploi de l'employé.
function isAttendanceRecordEligible(record, employee) {
    if (!record || !employee || !isValidISODate(record.date)) return false;
    const hireDate = getEmployeeHireDate(employee);
    if (hireDate && record.date < hireDate) return false;
    const endDate = getEmployeeEndDate(employee);
    if (endDate && record.date > endDate) return false;
    return true;
}

// Retourne tous les employés actifs éligibles au pointage pour une date donnée.
export function getEligibleEmployeesForDate(date) {
    if (!isValidISODate(date)) return [];
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    return employees.filter((emp) => isEmployeeEligibleOnDate(emp, date));
}

// Retourne la liste brute de tous les enregistrements de présence stockés.
export function getAllAttendance() {
    return readCollection(STORAGE_KEYS.ATTENDANCE);
}

// Retourne les pointages dédupliqués par employé et date, enrichis avec le nom et le département.
export function getAttendanceEnriched() {
    const records = getAllAttendance();
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    const sorted = [...records].sort(
        (a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id))
    );

    const seenKeys = new Set();
    const enriched = [];

    for (const rec of sorted) {
        if (!rec || !rec.employeeId || !rec.date) continue;
        const key = `${rec.employeeId}::${rec.date}`;
        if (seenKeys.has(key)) continue;
        const emp = empMap.get(rec.employeeId);
        if (!emp) continue;

        seenKeys.add(key);
        const hours = getAttendanceWorkSummary(rec).workingHours;
        enriched.push({
            ...rec,
            workingHours: hours,
            employeeName: `${emp.firstName} ${emp.lastName}`.trim() || 'Unknown Employee',
            employeePhoto: emp.photo || '',
            firstName: emp.firstName || '',
            lastName: emp.lastName || '',
            jobTitle: emp.jobTitle || '—',
            departmentId: emp.departmentId || '',
            departmentName: deptMap.get(emp.departmentId) || 'Unassigned',
        });
    }

    return enriched;
}

// Crée sans doublon les présences manquantes du jour (En congé ou Absent par défaut).
/**
 * Idempotently initializes missing daily attendance records for `date`.
 * Priority: Approved Leave (`On Leave`) > Default `Absent`.
 * Existing manually recorded attendance is never overwritten.
 */
export function initializeDailyAttendance(date = getTodayISO()) {
    if (!isValidISODate(date)) {
        throw new Error(t('validation.validAttendanceDate'));
    }

    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const eligible = employees.filter((emp) => isEmployeeEligibleOnDate(emp, date));
    const eligibleIds = new Set(eligible.map((emp) => emp.id));
    const approvedLeaveMap = getApprovedLeaveMapForDate(date);
    const records = getAllAttendance();

    const existingKeys = new Set();
    let maxNumericId = 0;
    const idSet = new Set();

    for (const rec of records) {
        if (rec && rec.employeeId && rec.date) {
            existingKeys.add(`${rec.employeeId}::${rec.date}`);
        }
        if (rec && typeof rec.id === 'string') {
            idSet.add(rec.id);
            const match = rec.id.match(/^ATT-(\d+)$/);
            if (match) {
                const n = Number.parseInt(match[1], 10);
                if (n > maxNumericId) maxNumericId = n;
            }
        }
    }

    let upgradedCount = 0;
    const nextRecords = records.map((rec) => {
        if (!rec || rec.date !== date || !eligibleIds.has(rec.employeeId)) {
            return rec;
        }
        const approvedLeave = approvedLeaveMap.get(rec.employeeId);
        const isUpgradableAbsent = rec.status === 'Absent'
            && !rec.checkIn
            && !rec.checkOut
            && rec.initializedBy !== 'admin';

        if (approvedLeave && isUpgradableAbsent) {
            upgradedCount += 1;
            return {
                ...rec,
                status: 'On Leave',
                workingHours: 0,
                notes: rec.notes && rec.notes !== 'Unplanned absence' ? rec.notes : `Approved ${approvedLeave.leaveType}`,
                leaveId: approvedLeave.id,
                previousStatus: 'Absent',
                initializedBy: 'leave-sync',
            };
        }
        return rec;
    });

    const created = [];
    let nextSeq = maxNumericId + 1;

    for (const emp of eligible) {
        const key = `${emp.id}::${date}`;
        if (existingKeys.has(key)) continue;

        let candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
        while (idSet.has(candidateId)) {
            nextSeq += 1;
            candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
        }
        idSet.add(candidateId);
        nextSeq += 1;

        existingKeys.add(key);
        const approvedLeave = approvedLeaveMap.get(emp.id);

        if (approvedLeave) {
            created.push({
                id: candidateId,
                employeeId: emp.id,
                date,
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                status: 'On Leave',
                notes: `Approved ${approvedLeave.leaveType}`,
                leaveId: approvedLeave.id,
                initializedBy: 'leave-sync',
            });
        } else {
            created.push({
                id: candidateId,
                employeeId: emp.id,
                date,
                checkIn: '',
                checkOut: '',
                workingHours: 0,
                status: 'Absent',
                notes: '',
                initializedBy: 'auto',
            });
        }
    }

    const onLeaveCreatedCount = created.filter((r) => r.status === 'On Leave').length;
    const absentCreatedCount = created.length - onLeaveCreatedCount;

    if (created.length > 0 || upgradedCount > 0) {
        writeCollection(STORAGE_KEYS.ATTENDANCE, [...created, ...nextRecords]);
        if (created.length > 0) {
            logActivity({
                type: 'info',
                module: 'attendance',
                title: 'Daily attendance initialized',
                description: `Initialized ${created.length} record(s) for ${date} (${absentCreatedCount} Absent, ${onLeaveCreatedCount} On Leave).`,
            });
        }
    }

    return {
        date,
        eligibleCount: eligible.length,
        createdCount: created.length,
        absentCreatedCount,
        onLeaveCreatedCount,
        upgradedCount,
        existingCount: eligible.length - created.length,
    };
}

// Reporte tous les congés approuvés dans les présences sans écraser les pointages existants.
/**
 * Ensures all Approved leaves in `ems_leaves` are reflected as `On Leave` in `ems_attendance`
 * for every covered date without ever overwriting Present, Late, Half-day, or conflicting records.
 */
export function syncAllApprovedLeavesToAttendance({ employeeId = null } = {}) {
    const approvedLeaves = readCollection(STORAGE_KEYS.LEAVES).filter((lv) => (
        lv
        && lv.status === 'Approved'
        && (!employeeId || lv.employeeId === employeeId)
        && isValidISODate(lv.startDate)
        && isValidISODate(lv.endDate)
        && lv.startDate <= lv.endDate
    ));

    if (!approvedLeaves.length) {
        return { createdCount: 0, upgradedCount: 0 };
    }

    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const records = getAllAttendance();

    const indexByKey = new Map();
    let maxNumericId = 0;
    const idSet = new Set();

    for (let i = 0; i < records.length; i += 1) {
        const rec = records[i];
        if (!rec) continue;
        if (rec.employeeId && rec.date) {
            const key = `${rec.employeeId}::${rec.date}`;
            if (!indexByKey.has(key)) indexByKey.set(key, i);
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
    let upgradedCount = 0;
    let nextSeq = maxNumericId + 1;

    for (const lv of approvedLeaves) {
        const emp = empMap.get(lv.employeeId);
        if (!emp) continue;

        const dates = getDateRangeInclusive(lv.startDate, lv.endDate);
        const defaultNote = `Approved ${lv.leaveType}`;

        for (const date of dates) {
            if (emp.hireDate && isValidISODate(emp.hireDate) && date < emp.hireDate) continue;

            const key = `${lv.employeeId}::${date}`;
            const existingIdx = indexByKey.get(key);

            if (existingIdx === undefined) {
                let candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
                while (idSet.has(candidateId)) {
                    nextSeq += 1;
                    candidateId = `ATT-${String(nextSeq).padStart(4, '0')}`;
                }
                idSet.add(candidateId);
                nextSeq += 1;

                indexByKey.set(key, -1);
                created.push({
                    id: candidateId,
                    employeeId: lv.employeeId,
                    date,
                    checkIn: '',
                    checkOut: '',
                    workingHours: 0,
                    status: 'On Leave',
                    notes: defaultNote,
                    leaveId: lv.id,
                    initializedBy: 'leave-sync',
                });
                continue;
            }

            if (existingIdx < 0) continue;

            const existing = nextRecords[existingIdx];
            const isUpgradableAbsent = existing.status === 'Absent'
                && !existing.checkIn
                && !existing.checkOut
                && existing.initializedBy !== 'admin';

            if (isUpgradableAbsent) {
                upgradedCount += 1;
                nextRecords[existingIdx] = {
                    ...existing,
                    checkIn: '',
                    checkOut: '',
                    workingHours: 0,
                    status: 'On Leave',
                    notes: existing.notes && existing.notes !== 'Unplanned absence' ? existing.notes : defaultNote,
                    leaveId: lv.id,
                    previousStatus: 'Absent',
                    initializedBy: 'leave-sync',
                };
            }
        }
    }

    if (created.length > 0 || upgradedCount > 0) {
        writeCollection(STORAGE_KEYS.ATTENDANCE, [...created, ...nextRecords]);
    }

    return { createdCount: created.length, upgradedCount };
}

// Retourne les pointages enrichis et triés pour une date précise.
/**
 * Returns enriched daily attendance rows for `date`, filtered to eligible employees
 * (plus any historical record on `date` for employees that still exist in ems_employees).
 */
export function getDailyAttendanceRecords(date = getTodayISO()) {
    if (!isValidISODate(date)) return [];

    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    const seenEmployees = new Set();
    const rows = [];

    for (const rec of getAllAttendance()) {
        if (rec.date !== date) continue;
        if (seenEmployees.has(rec.employeeId)) continue;
        const emp = empMap.get(rec.employeeId);
        if (!emp || !isAttendanceRecordEligible(rec, emp)) continue;

        seenEmployees.add(rec.employeeId);
        const hours = getAttendanceWorkSummary(rec).workingHours;
        rows.push({
            ...rec,
            workingHours: hours,
            employeeName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Unknown Employee',
            employeePhoto: emp.photo || '',
            firstName: emp.firstName || '',
            lastName: emp.lastName || '',
            jobTitle: emp.jobTitle || '—',
            departmentId: emp.departmentId || '',
            departmentName: deptMap.get(emp.departmentId) || 'Unassigned',
            employeeStatus: emp.status,
        });
    }

    return rows.sort((a, b) => String(a.employeeId).localeCompare(String(b.employeeId), undefined, { numeric: true }));
}

// Filtre les pointages dont la date reste comprise dans la période d'emploi de chaque salarié.
/**
 * Returns attendance records that are within the employee's employment period.
 * Records before hire date (or after end date, if present) are excluded from
 * reports/statistics without being silently deleted from storage.
 */
export function getEligibleAttendanceRecords(records = getAllAttendance(), employees = readCollection(STORAGE_KEYS.EMPLOYEES)) {
    const empMap = new Map((Array.isArray(employees) ? employees : []).map((e) => [e.id, e]));
    return (Array.isArray(records) ? records : []).filter((rec) => {
        if (!rec || !isValidISODate(rec.date) || !rec.employeeId) return false;
        const emp = empMap.get(rec.employeeId);
        if (!emp) return false;
        return isAttendanceRecordEligible(rec, emp);
    });
}

// Retourne les pointages dont la date se situe en dehors de la période d'emploi.
export function getIneligibleAttendanceRecords(records = getAllAttendance(), employees = readCollection(STORAGE_KEYS.EMPLOYEES)) {
    const empMap = new Map((Array.isArray(employees) ? employees : []).map((e) => [e.id, e]));
    return (Array.isArray(records) ? records : []).filter((rec) => {
        if (!rec || !isValidISODate(rec.date) || !rec.employeeId) return false;
        const emp = empMap.get(rec.employeeId);
        if (!emp) return false;
        return !isAttendanceRecordEligible(rec, emp);
    });
}

// Archive dans une clé de sauvegarde les pointages hors période d'emploi avant de les retirer.
/**
 * Safely archives attendance records that fall outside an employee's employment period.
 * Does NOT silently discard data: invalid records are moved to a backup key in LocalStorage
 * (ems_attendance_invalid_backup) with a timestamp, and can be restored manually.
 */
export function cleanupIneligibleAttendanceRecords() {
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const records = getAllAttendance();
    const invalid = [];
    const valid = [];

    for (const rec of records) {
        const emp = (Array.isArray(employees) ? employees : []).find((e) => e.id === rec?.employeeId) || null;
        if (emp && rec && isValidISODate(rec.date) && !isAttendanceRecordEligible(rec, emp)) {
            const hire = getEmployeeHireDate(emp) || 'n/a';
            const end = getEmployeeEndDate(emp);
            invalid.push({
                ...rec,
                _invalidReason: 'Attendance date ' + rec.date + ' is outside employment period (hireDate: ' + hire + (end ? ', endDate: ' + end : '') + ')',
                _archivedAt: new Date().toISOString(),
            });
        } else {
            valid.push(rec);
        }
    }

    if (invalid.length === 0) {
        return { archivedCount: 0, backupKey: 'ems_attendance_invalid_backup', archived: [] };
    }

    const backupKey = 'ems_attendance_invalid_backup';
    let backup = [];
    try {
        const raw = localStorage.getItem(backupKey);
        backup = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(backup)) backup = [];
    } catch {
        backup = [];
    }
    backup.push({ archivedAt: new Date().toISOString(), records: invalid });
    localStorage.setItem(backupKey, JSON.stringify(backup));
    writeCollection(STORAGE_KEYS.ATTENDANCE, valid);

    logActivity({
        type: 'warning',
        module: 'attendance',
        title: 'Invalid attendance records archived',
        description: 'Archived ' + invalid.length + ' attendance record(s) that fell outside employee employment dates. Backup key: ' + backupKey + '.',
    });

    return { archivedCount: invalid.length, backupKey, archived: invalid };
}

// Valide les champs, les horaires, la date d'embauche et l'absence de doublon d'un pointage.
export function validateAttendancePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'employeeId', label: t('attendance.colEmployee'), value: payload.employeeId, checks: [Rules.required] },
        { field: 'date', label: t('leaves.approval.colDate'), value: payload.date, checks: [Rules.required] },
        { field: 'status', label: t('attendance.attendanceStatus'), value: payload.status, checks: [Rules.required] },
    ]);

    if (payload.date && !isValidISODate(payload.date)) {
        errors.date = t('validation.validAttendanceDate');
    }

    if (payload.status && !ATTENDANCE_STATUSES.includes(payload.status)) {
        errors.status = t('validation.invalidAttendanceStatus');
    }

    const employee = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === payload.employeeId);
    if (payload.employeeId && !employee) {
        errors.employeeId = t('validation.selectedEmployeeMissing');
    } else if (employee && payload.date && isValidISODate(payload.date) && employee.hireDate && payload.date < employee.hireDate) {
        errors.date = t('validation.dateBeforeHireDate', { hireDate: employee.hireDate });
    }

    const checkIn = String(payload.checkIn || '').trim();
    const checkOut = String(payload.checkOut || '').trim();

    if (checkIn && !isValidTimeHHMM(checkIn)) {
        errors.checkIn = t('validation.invalidCheckIn');
    }
    if (checkOut && !isValidTimeHHMM(checkOut)) {
        errors.checkOut = t('validation.invalidCheckOut');
    }

    if (!isNonWorkingStatus(payload.status)) {
        if (checkOut && !checkIn) {
            errors.checkIn = t('validation.checkInRequiredForCheckOut');
        }
        if (checkIn && checkOut && !errors.checkIn && !errors.checkOut && calculateWorkingMinutes(checkIn, checkOut) === null) {
            errors.checkOut = t('validation.checkOutAfterCheckIn');
        }
    }

    const duplicate = getAllAttendance().find(
        (rec) => rec.id !== editingId && rec.employeeId === payload.employeeId && rec.date === payload.date
    );
    if (duplicate) {
        errors.date = t('validation.duplicateAttendance');
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

// Enregistre un nouveau pointage validé, calcule ses heures et journalise l'action.
export function createAttendance(payload) {
    const validation = validateAttendancePayload(payload);
    if (!validation.valid) {
        const err = new Error(t('validation.fixAttendanceFields'));
        err.errors = validation.errors;
        throw err;
    }

    const records = getAllAttendance();
    const nonWorking = isNonWorkingStatus(payload.status);
    const checkIn = nonWorking ? '' : String(payload.checkIn || '').trim();
    const checkOut = nonWorking ? '' : String(payload.checkOut || '').trim();
    const workingHours = nonWorking ? 0 : Math.max(0, calculateWorkingHours(checkIn, checkOut));

    const record = {
        id: generateUniqueId('ATT', records, 4),
        employeeId: payload.employeeId,
        date: payload.date,
        checkIn,
        checkOut,
        workingHours,
        status: payload.status,
        notes: String(payload.notes || '').trim(),
        ...(payload.leaveId ? { leaveId: payload.leaveId } : {}),
        initializedBy: 'admin',
    };

    writeCollection(STORAGE_KEYS.ATTENDANCE, [record, ...records]);

    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === record.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : record.employeeId;
    logActivity({
        type: 'info',
        module: 'attendance',
        title: 'Attendance recorded',
        description: `Marked ${empName} as ${record.status} on ${record.date}.`,
        employeeId: record.employeeId,
    });

    return record;
}

// Met à jour un pointage existant après validation et recalcule les heures travaillées.
export function updateAttendance(id, payload) {
    const records = getAllAttendance();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) {
        throw new Error(t('validation.attendanceNotFound'));
    }

    const validation = validateAttendancePayload(payload, id);
    if (!validation.valid) {
        const err = new Error(t('validation.fixAttendanceFields'));
        err.errors = validation.errors;
        throw err;
    }

    const nonWorking = isNonWorkingStatus(payload.status);
    const preserveTimes = Boolean(payload.preserveTimes);
    const checkIn = nonWorking && !preserveTimes ? '' : String(payload.checkIn || '').trim();
    const checkOut = nonWorking && !preserveTimes ? '' : String(payload.checkOut || '').trim();
    const workingHours = nonWorking ? 0 : Math.max(0, calculateWorkingHours(checkIn, checkOut));

    const updated = {
        ...records[index],
        employeeId: payload.employeeId,
        date: payload.date,
        checkIn,
        checkOut,
        workingHours,
        status: payload.status,
        notes: String(payload.notes || '').trim(),
        initializedBy: 'admin',
    };
    if (payload.status !== 'On Leave') {
        delete updated.leaveId;
    }

    const next = [...records];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.ATTENDANCE, next);

    logActivity({
        type: 'info',
        module: 'attendance',
        title: 'Attendance updated',
        description: `Updated attendance ${updated.id} (${updated.date}) to ${updated.status}.`,
        employeeId: updated.employeeId,
    });

    return updated;
}

// Applique en masse un statut de présence pour plusieurs employés à une date tout en protégeant les congés.
/**
 * Applies a bulk status update for the given eligible employee IDs on `date`.
 * Preserves existing check-in, check-out, and notes unless `clearTimes: true`.
 * Preserves approved `On Leave` records unless `preserveOnLeave: false`.
 */
export function bulkUpdateDailyAttendance(date, employeeIds, targetStatus, { clearTimes = false, preserveOnLeave = true } = {}) {
    if (!isValidISODate(date)) {
        throw new Error(t('validation.validDate'));
    }
    if (!ATTENDANCE_STATUSES.includes(targetStatus)) {
        throw new Error(t('validation.invalidTargetStatus'));
    }
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
        throw new Error(t('validation.selectOneEmployee'));
    }

    // Ensure every eligible employee has a record on `date` first.
    initializeDailyAttendance(date);

    const eligibleSet = new Set(getEligibleEmployeesForDate(date).map((e) => e.id));
    const targetSet = new Set(employeeIds.filter((id) => eligibleSet.has(id)));
    if (targetSet.size === 0) {
        throw new Error(t('validation.noEligibleEmployees'));
    }

    const approvedLeaveMap = getApprovedLeaveMapForDate(date);
    const records = getAllAttendance();
    let updatedCount = 0;
    let skippedOnLeaveCount = 0;

    const nextRecords = records.map((rec) => {
        if (rec.date !== date || !targetSet.has(rec.employeeId)) {
            return rec;
        }
        const isProtectedOnLeave = preserveOnLeave
            && targetStatus !== 'On Leave'
            && (rec.status === 'On Leave' || (approvedLeaveMap.has(rec.employeeId) && targetStatus === 'Absent'));
        if (isProtectedOnLeave) {
            skippedOnLeaveCount += 1;
            return rec;
        }

        updatedCount += 1;
        const nextCheckIn = clearTimes ? '' : (rec.checkIn || '');
        const nextCheckOut = clearTimes ? '' : (rec.checkOut || '');
        const nextHours = isNonWorkingStatus(targetStatus) || clearTimes
            ? 0
            : Math.max(0, calculateWorkingHours(nextCheckIn, nextCheckOut));

        const updatedRec = {
            ...rec,
            status: targetStatus,
            checkIn: nextCheckIn,
            checkOut: nextCheckOut,
            workingHours: nextHours,
            initializedBy: 'admin',
        };
        if (targetStatus !== 'On Leave') {
            delete updatedRec.leaveId;
        }
        return updatedRec;
    });

    writeCollection(STORAGE_KEYS.ATTENDANCE, nextRecords);

    logActivity({
        type: targetStatus === 'Absent' ? 'warning' : 'success',
        module: 'attendance',
        title: `Bulk attendance: ${targetStatus}`,
        description: `Marked ${updatedCount} employee(s) as ${targetStatus} for ${date}${skippedOnLeaveCount ? ` (${skippedOnLeaveCount} On Leave preserved)` : ''}.`,
    });

    return {
        date,
        status: targetStatus,
        updatedCount,
        skippedOnLeaveCount,
    };
}

// Supprime un enregistrement de présence par son identifiant et journalise la suppression.
export function deleteAttendance(id) {
    const records = getAllAttendance();
    const target = records.find((r) => r.id === id);
    if (!target) {
        throw new Error(t('validation.attendanceNotFound'));
    }

    writeCollection(STORAGE_KEYS.ATTENDANCE, records.filter((r) => r.id !== id));

    logActivity({
        type: 'warning',
        module: 'attendance',
        title: 'Attendance deleted',
        description: `Deleted attendance record ${target.id} (${target.date}).`,
        employeeId: target.employeeId,
    });
}

// Calcule les compteurs quotidiens et les heures de présence pour une date donnée.
export function getDailyAttendanceSummary(date = getTodayISO()) {
    const records = getDailyAttendanceRecords(date);
    const eligibleEmployees = getEligibleEmployeesForDate(date);
    const recordEmpIds = new Set(records.map((r) => r.employeeId));

    const counts = {
        date,
        totalEmployees: records.length,
        totalRecorded: records.length,
        activeWorkforce: eligibleEmployees.length,
        notMarked: eligibleEmployees.filter((e) => !recordEmpIds.has(e.id)).length,
        Present: 0,
        Late: 0,
        'Half-day': 0,
        Absent: 0,
        'On Leave': 0,
        totalHours: 0,
    };

    for (const r of records) {
        if (counts[r.status] !== undefined) {
            counts[r.status] += 1;
        }
    }

    const hoursMetrics = getWorkingHoursMetrics(records);
    counts.totalHours = hoursMetrics.totalHours;
    counts.averageHours = hoursMetrics.averageHours;
    counts.completedHoursDays = hoursMetrics.completedDays;
    counts.presentEffective = counts.Present + counts.Late + counts['Half-day'];
    return counts;
}

// Agrège les statistiques mensuelles globales et par employé pour un mois ISO donné.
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
        'On Leave': 0,
        totalHours: 0,
    };

    for (const rec of records) {
        if (totals[rec.status] !== undefined) {
            totals[rec.status] += 1;
        }
        const hrs = getAttendanceWorkSummary(rec).workingHours || 0;
        totals.totalHours += hrs;

        if (!byEmployee.has(rec.employeeId)) {
            const emp = empMap.get(rec.employeeId);
            byEmployee.set(rec.employeeId, {
                employeeId: rec.employeeId,
                employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : rec.employeeId,
                Present: 0,
                Late: 0,
                'Half-day': 0,
                Absent: 0,
                'On Leave': 0,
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
    totals.averageHours = getWorkingHoursMetrics(records).averageHours;

    return {
        totals,
        byEmployee: Array.from(byEmployee.values()).sort((a, b) => b.totalHours - a.totalHours),
    };
}

// Exporte les pointages filtrés dans un fichier CSV téléchargeable.
export function exportAttendanceToCsv(records = getAttendanceEnriched()) {
    const headers = [
        'Attendance ID',
        'Employee ID',
        'Employee Name',
        'Department',
        'Job Title',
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
        r.jobTitle || '',
        r.date,
        r.checkIn || '',
        r.checkOut || '',
        formatHoursClock(getAttendanceWorkSummary(r).workingHours),
        r.status,
        r.notes || '',
    ]);

    toCsvAndDownload(`attendance-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

// Retourne l'heure locale actuelle formatée en HH:MM.
function getCurrentTimeHHMM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

// Retourne l'historique trié des présences d'un employé avec les heures calculées.
export function getEmployeeAttendance(employeeId) {
    if (!employeeId) return [];
    return getAllAttendance()
        .filter((rec) => rec.employeeId === employeeId)
        .map((rec) => ({ ...rec, workingHours: getAttendanceWorkSummary(rec).workingHours }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
}

// Calcule les totaux de statuts et d'heures travaillées pour un employé.
export function getEmployeeAttendanceSummary(employeeId, records = getEmployeeAttendance(employeeId)) {
    const summary = {
        totalRecords: records.length,
        Present: 0,
        Absent: 0,
        Late: 0,
        'Half-day': 0,
        'On Leave': 0,
        totalHours: 0,
    };

    for (const r of records) {
        if (summary[r.status] !== undefined) {
            summary[r.status] += 1;
        }
    }

    const hoursMetrics = getWorkingHoursMetrics(records);
    summary.totalHours = hoursMetrics.totalHours;
    summary.averageHours = hoursMetrics.averageHours;
    summary.completedHoursDays = hoursMetrics.completedDays;
    return summary;
}

// Retourne le pointage du jour d'un employé s'il existe.
export function getTodayEmployeeAttendance(employeeId, date = getTodayISO()) {
    if (!employeeId) return null;
    return getAllAttendance().find((rec) => rec.employeeId === employeeId && rec.date === date) || null;
}

// Enregistre l'heure d'arrivée d'un employé pour aujourd'hui ou remplace un absent automatique.
export function clockInEmployee(employeeId, checkInTime = getCurrentTimeHHMM()) {
    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === employeeId);
    if (!emp) {
        throw new Error(t('validation.employeeProfileNotFound'));
    }

    const today = getTodayISO();
    const records = getAllAttendance();
    const existingIndex = records.findIndex((rec) => rec.employeeId === employeeId && rec.date === today);
    const timeStr = String(checkInTime || getCurrentTimeHHMM()).trim();

    if (!isValidTimeHHMM(timeStr)) {
        throw new Error(t('validation.invalidCheckInTime'));
    }

    const empName = `${emp.firstName} ${emp.lastName}`.trim();

    if (existingIndex !== -1) {
        const existing = records[existingIndex];
        // Allow self clock-in only if today's record is an untouched auto-initialized Absent placeholder.
        const isAutoPlaceholder = existing.initializedBy === 'auto'
            && existing.status === 'Absent'
            && !existing.checkIn
            && !existing.checkOut;

        if (!isAutoPlaceholder) {
            throw new Error(t('validation.attendanceAlreadyToday', { date: today }));
        }

        const updated = {
            ...existing,
            checkIn: timeStr,
            checkOut: '',
            workingHours: 0,
            status: 'Present',
            notes: existing.notes || 'Self-service clock-in',
            source: 'self',
            initializedBy: 'self',
        };
        const next = [...records];
        next[existingIndex] = updated;
        writeCollection(STORAGE_KEYS.ATTENDANCE, next);

        logActivity({
            type: 'success',
            module: 'attendance',
            title: 'Clocked in',
            description: `${empName} (${emp.id}) clocked in at ${updated.checkIn} on ${today}.`,
            actor: empName || 'Employee',
            employeeId,
        });

        return updated;
    }

    const record = {
        id: generateUniqueId('ATT', records, 4),
        employeeId,
        date: today,
        checkIn: timeStr,
        checkOut: '',
        workingHours: 0,
        status: 'Present',
        notes: 'Self-service clock-in',
        source: 'self',
        initializedBy: 'self',
    };

    writeCollection(STORAGE_KEYS.ATTENDANCE, [record, ...records]);

    logActivity({
        type: 'success',
        module: 'attendance',
        title: 'Clocked in',
        description: `${empName} (${emp.id}) clocked in at ${record.checkIn} on ${today}.`,
        actor: empName || 'Employee',
        employeeId,
    });

    return record;
}

// Enregistre l'heure de départ d'un employé aujourd'hui et calcule sa durée de travail.
export function clockOutEmployee(employeeId, checkOutTime = getCurrentTimeHHMM()) {
    const emp = readCollection(STORAGE_KEYS.EMPLOYEES).find((e) => e.id === employeeId);
    if (!emp) {
        throw new Error(t('validation.employeeProfileNotFound'));
    }

    const today = getTodayISO();
    const records = getAllAttendance();
    const index = records.findIndex((rec) => rec.employeeId === employeeId && rec.date === today);
    if (index === -1) {
        throw new Error(t('validation.noClockInToday'));
    }

    const current = records[index];
    if (isNonWorkingStatus(current.status)) {
        throw new Error(t('validation.cannotClockOutStatus', { status: translateStatus(current.status) }));
    }
    if (!current.checkIn) {
        throw new Error(t('validation.cannotClockOutNoCheckIn'));
    }
    if (current.checkOut) {
        throw new Error(t('validation.alreadyClockedOut', { time: current.checkOut }));
    }

    const outTime = String(checkOutTime || getCurrentTimeHHMM()).trim();
    if (!isValidTimeHHMM(outTime)) {
        throw new Error(t('validation.invalidCheckOutTime'));
    }

    const minutes = calculateWorkingMinutes(current.checkIn, outTime);
    if (minutes === null) {
        throw new Error(t('validation.checkOutAfterCheckIn'));
    }
    const workingHours = calculateWorkingHours(current.checkIn, outTime);

    const updated = {
        ...current,
        checkOut: outTime,
        workingHours,
    };

    const next = [...records];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.ATTENDANCE, next);

    const empName = `${emp.firstName} ${emp.lastName}`.trim();
    logActivity({
        type: 'info',
        module: 'attendance',
        title: 'Clocked out',
        description: `${empName} (${emp.id}) clocked out at ${outTime} (${workingHours}h) on ${today}.`,
        actor: empName || 'Employee',
        employeeId,
    });

    return updated;
}

// Exporte l'historique personnel des présences d'un employé au format CSV.
export function exportEmployeeAttendanceToCsv(employee, records = getEmployeeAttendance(employee?.id)) {
    const empName = `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim();
    const headers = ['Attendance ID', 'Date', 'Check-in', 'Check-out', 'Working Hours', 'Status', 'Notes'];
    const rows = records.map((r) => [
        r.id,
        r.date,
        r.checkIn || '',
        r.checkOut || '',
        formatHoursClock(getAttendanceWorkSummary(r).workingHours),
        r.status,
        r.notes || '',
    ]);
    toCsvAndDownload(`my-attendance-${employee?.id || 'employee'}-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    return empName;
}
