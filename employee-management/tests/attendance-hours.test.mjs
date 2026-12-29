import assert from 'node:assert/strict';
import { test } from 'node:test';

const storage = new Map();
globalThis.localStorage = {
    getItem: (key) => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
};

const { STORAGE_KEYS } = await import('../assets/js/config/config.js');
const {
    getAttendanceWorkSummary,
    getAttendanceEnriched,
    getWorkingHoursMetrics,
    getEmployeeAttendanceSummary,
    createAttendance,
    updateAttendance,
    clockInEmployee,
    clockOutEmployee,
    exportAttendanceToCsv,
} = await import('../assets/js/services/attendance.service.js');
const { generateReportData, generateEmployeeReportData } = await import('../assets/js/services/report.service.js');
const { calculateWorkingHours, calculateWorkingMinutes, getTodayISO } = await import('../assets/js/utils/helpers.js');
const { formatHoursClock, formatWorkBalance } = await import('../assets/js/utils/formatters.js');

function resetData(attendance = []) {
    storage.clear();
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify([{
        id: 'EMP-0001',
        firstName: 'Alex',
        lastName: 'Worker',
        jobTitle: 'Coordinator',
        departmentId: 'DEP-001',
        hireDate: '2020-01-01',
        status: 'Active',
    }]));
    localStorage.setItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify([{
        id: 'DEP-001',
        name: 'Operations',
        status: 'Active',
    }]));
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));
    localStorage.setItem(STORAGE_KEYS.LEAVES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify([]));
}

test('calculates actual hours, rejects invalid/reversed times, and separates incomplete attendance', () => {
    assert.equal(calculateWorkingHours('08:00', '16:00'), 8);
    assert.equal(calculateWorkingHours('08:30', '17:00'), 8.5);
    assert.equal(calculateWorkingHours('09:00', '15:30'), 6.5);
    assert.equal(calculateWorkingHours('09:00', '09:00'), 0);
    assert.equal(calculateWorkingMinutes('09:00', ''), null);
    assert.equal(calculateWorkingMinutes('16:00', '08:00'), null);
    assert.equal(calculateWorkingMinutes('25:00', '26:00'), null);

    const incomplete = getAttendanceWorkSummary({ status: 'Present', checkIn: '08:00', checkOut: '' });
    assert.equal(incomplete.state, 'incomplete');
    assert.equal(incomplete.workingHours, null);
    assert.equal(formatHoursClock(incomplete.workingHours), '—');

    assert.equal(formatHoursClock(8), '08:00');
    assert.equal(formatHoursClock(7.5), '07:30');
    assert.equal(formatWorkBalance(getAttendanceWorkSummary({ status: 'Present', checkIn: '08:00', checkOut: '16:00' })), 'Completed');
    assert.equal(getAttendanceWorkSummary({ status: 'Present', checkIn: '09:00', checkOut: '15:00' }).difference, -2);
    assert.equal(getAttendanceWorkSummary({ status: 'Present', checkIn: '08:00', checkOut: '18:00' }).difference, 2);
});

test('recalculates CRUD values and uses recalculated history in dashboards and reports', () => {
    const date = getTodayISO();
    resetData();

    const created = createAttendance({
        employeeId: 'EMP-0001',
        date,
        checkIn: '08:00',
        checkOut: '16:00',
        status: 'Present',
    });
    assert.equal(created.workingHours, 8);

    const updated = updateAttendance(created.id, {
        employeeId: 'EMP-0001',
        date,
        checkIn: '08:30',
        checkOut: '17:00',
        status: 'Present',
    });
    assert.equal(updated.workingHours, 8.5);

    const sameTime = updateAttendance(created.id, {
        employeeId: 'EMP-0001',
        date,
        checkIn: '09:00',
        checkOut: '09:00',
        status: 'Present',
    });
    assert.equal(sameTime.workingHours, 0);

    const historical = [{
        id: 'ATT-0099',
        employeeId: 'EMP-0001',
        date,
        checkIn: '08:30',
        checkOut: '17:00',
        workingHours: 99,
        status: 'Present',
    }];
    resetData(historical);

    const enriched = getAttendanceEnriched();
    assert.equal(enriched[0].workingHours, 8.5);
    assert.deepEqual(getWorkingHoursMetrics(enriched), {
        totalHours: 8.5,
        completedDays: 1,
        averageHours: 8.5,
    });

    const adminReport = generateReportData('attendance', { startDate: date, endDate: date });
    assert.equal(adminReport.rows[0][6], '08:30');
    assert.equal(adminReport.kpis.find((item) => item.label === 'Total Working Hours').value, '8h 30m');

    const employeeReport = generateEmployeeReportData('EMP-0001', 'attendance', { startDate: date, endDate: date });
    assert.equal(employeeReport.rows[0][4], '08:30');
    assert.equal(employeeReport.kpis.find((item) => item.label === 'Total Working Hours').value, '8h 30m');

    const absent = { ...historical[0], status: 'Absent', workingHours: 8.5 };
    assert.equal(getWorkingHoursMetrics([absent]).totalHours, 0);
});

test('clock actions update one record and attendance CSV contains calculated HH:MM', async () => {
    resetData();
    const clockedIn = clockInEmployee('EMP-0001', '08:00');
    assert.equal(getAttendanceWorkSummary(clockedIn).state, 'incomplete');
    assert.throws(() => clockInEmployee('EMP-0001', '08:05'));

    const clockedOut = clockOutEmployee('EMP-0001', '16:00');
    assert.equal(clockedOut.workingHours, 8);
    assert.equal(getEmployeeAttendanceSummary('EMP-0001').totalHours, 8);
    assert.throws(() => clockOutEmployee('EMP-0001', '16:05'));
    assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE)).length, 1);

    let csvBlob;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const originalDocument = globalThis.document;
    URL.createObjectURL = (blob) => {
        csvBlob = blob;
        return 'blob:attendance-test';
    };
    URL.revokeObjectURL = () => {};
    globalThis.document = {
        body: { appendChild() {}, removeChild() {} },
        createElement: () => ({ click() {} }),
    };

    try {
        exportAttendanceToCsv(getAttendanceEnriched());
        assert.match(await csvBlob.text(), /08:00,16:00,08:00,Present/);
    } finally {
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
        globalThis.document = originalDocument;
    }
});
