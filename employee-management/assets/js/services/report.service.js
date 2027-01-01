import { t, translateLeaveType, translateStatus } from '../i18n/index.js';
import { formatDate, formatHours, formatHoursClock } from '../utils/formatters.js';
import { toCsvAndDownload } from '../utils/helpers.js';
import { getAttendanceEnriched, getWorkingHoursMetrics } from './attendance.service.js';
import { getDepartmentsWithCounts } from './department.service.js';
import { getEmployeesEnriched } from './employee.service.js';
import { getLeavesEnriched } from './leave.service.js';

export const REPORT_TYPES = [
    { id: 'employees', label: 'Employee Report', description: 'Workforce directory, employment types, compensation, and status breakdown.' },
    { id: 'departments', label: 'Department Report', description: 'Department headcount, active ratio, payroll allocation, and management.' },
    { id: 'attendance', label: 'Attendance Report', description: 'Daily check-ins, working hours, punctuality, and attendance rate.' },
    { id: 'absences', label: 'Absence Report', description: 'Unplanned absences, late arrivals, and half-day trends across teams.' },
    { id: 'leaves', label: 'Leave Report', description: 'Leave requests by status, type, and approved days taken.' },
];

// Retourne les types de rapports administrateur avec leurs libellés et descriptions traduits.
export function getReportTypes() {
    return REPORT_TYPES.map((type) => ({
        id: type.id,
        label: t(`reports.types.${type.id}.label`),
        description: t(`reports.types.${type.id}.description`),
    }));
}

// Vérifie si une date ISO se situe dans l'intervalle début-fin demandé.
function withinDateRange(dateStr, startDate, endDate) {
    if (!dateStr) return true;
    const d = String(dateStr).slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
}

// Agrège les indicateurs, graphiques et lignes du rapport administrateur sélectionné.
export function generateReportData(reportType, filters = {}) {
    const { startDate = '', endDate = '', departmentId = '', employeeId = '' } = filters;

    const employees = getEmployeesEnriched();
    const departments = getDepartmentsWithCounts();
    const attendance = getAttendanceEnriched();
    const leaves = getLeavesEnriched();

    if (reportType === 'employees') {
        const filtered = employees.filter((e) => {
            if (departmentId && e.departmentId !== departmentId) return false;
            if (employeeId && e.id !== employeeId) return false;
            if ((startDate || endDate) && !withinDateRange(e.hireDate, startDate, endDate)) return false;
            return true;
        });

        const totalPayroll = filtered.reduce((sum, e) => sum + (Number(e.salary) || 0), 0);
        const activeCount = filtered.filter((e) => e.status === 'Active').length;
        const avgSalary = filtered.length ? Math.round(totalPayroll / filtered.length) : 0;

        const byStatus = ['Active', 'Inactive', 'On Leave', 'Terminated'].map((status) => ({
            label: translateStatus(status),
            value: filtered.filter((e) => e.status === status).length,
        }));

        const byType = ['Full-time', 'Part-time', 'Contract', 'Intern'].map((type) => ({
            label: translateStatus(type),
            value: filtered.filter((e) => e.employmentType === type).length,
        }));

        return {
            title: t('reports.employeeReport.title'),
            kpis: [
                { label: t('reports.employeeReport.kpis.matching'), value: filtered.length },
                { label: t('reports.employeeReport.kpis.active'), value: activeCount },
                { label: t('reports.employeeReport.kpis.payroll'), value: totalPayroll, isCurrency: true },
                { label: t('reports.employeeReport.kpis.avgSalary'), value: avgSalary, isCurrency: true },
            ],
            chartA: { title: t('reports.employeeReport.chartA'), type: 'donut', data: byStatus },
            chartB: { title: t('reports.employeeReport.chartB'), type: 'bars', data: byType },
            headers: t('reports.employeeReport.headers'),
            rows: filtered.map((e) => [
                e.id,
                e.fullName,
                e.jobTitle,
                e.departmentName,
                translateStatus(e.employmentType),
                formatDate(e.hireDate),
                e.salary,
                translateStatus(e.status),
            ]),
            currencyColumns: [6],
            rawRows: filtered,
        };
    }

    if (reportType === 'departments') {
        const filteredDepts = departments.filter((d) => !departmentId || d.id === departmentId);
        const deptRows = filteredDepts.map((d) => {
            const members = employees.filter((e) => e.departmentId === d.id && (!employeeId || e.id === employeeId));
            const payroll = members.reduce((sum, e) => sum + (Number(e.salary) || 0), 0);
            return {
                ...d,
                filteredCount: members.length,
                activeCount: members.filter((m) => m.status === 'Active').length,
                payroll,
            };
        });

        const totalMembers = deptRows.reduce((s, d) => s + d.filteredCount, 0);
        const totalPayroll = deptRows.reduce((s, d) => s + d.payroll, 0);

        return {
            title: t('reports.departmentReport.title'),
            kpis: [
                { label: t('reports.departmentReport.kpis.departments'), value: deptRows.length },
                { label: t('reports.departmentReport.kpis.assigned'), value: totalMembers },
                { label: t('reports.departmentReport.kpis.active'), value: deptRows.filter((d) => d.status === 'Active').length },
                { label: t('reports.departmentReport.kpis.payroll'), value: totalPayroll, isCurrency: true },
            ],
            chartA: {
                title: t('reports.departmentReport.chartA'),
                type: 'donut',
                data: deptRows.map((d) => ({ label: d.name, value: d.filteredCount })),
            },
            chartB: {
                title: t('reports.departmentReport.chartB'),
                type: 'bars',
                data: deptRows.map((d) => ({ label: d.name, value: d.payroll })),
                unit: '',
            },
            headers: t('reports.departmentReport.headers'),
            rows: deptRows.map((d) => [
                d.id,
                d.name,
                d.managerName === 'Unassigned' ? t('common.unassigned') : d.managerName,
                d.filteredCount,
                d.activeCount,
                d.payroll,
                formatDate(d.createdAt),
                translateStatus(d.status),
            ]),
            currencyColumns: [5],
            rawRows: deptRows,
        };
    }

    if (reportType === 'attendance') {
        const filtered = attendance.filter((r) => {
            if (departmentId && r.departmentId !== departmentId) return false;
            if (employeeId && r.employeeId !== employeeId) return false;
            if (!withinDateRange(r.date, startDate, endDate)) return false;
            return true;
        });

        const workMetrics = getWorkingHoursMetrics(filtered);
        const totalHours = workMetrics.totalHours;
        const presentCount = filtered.filter((r) => r.status === 'Present').length;
        const lateCount = filtered.filter((r) => r.status === 'Late').length;
        const absentCount = filtered.filter((r) => r.status === 'Absent').length;
        const halfDayCount = filtered.filter((r) => r.status === 'Half-day').length;
        const onLeaveCount = filtered.filter((r) => r.status === 'On Leave').length;
        // On Leave is excused and must not be counted as Absent.
        const workableCount = filtered.length - onLeaveCount;
        const attendanceRate = workableCount > 0
            ? Math.round(((workableCount - absentCount) / workableCount) * 100)
            : (filtered.length ? 100 : 0);

        return {
            title: t('reports.attendanceReport.title'),
            kpis: [
                { label: t('reports.attendanceReport.kpis.totalRecords'), value: filtered.length },
                { label: t('reports.attendanceReport.kpis.rate'), value: `${attendanceRate}%` },
                { label: t('reports.attendanceReport.kpis.hours'), value: formatHours(totalHours) },
                { label: t('reports.attendanceReport.kpis.averageHours'), value: formatHours(workMetrics.averageHours) },
                { label: t('reports.attendanceReport.kpis.onLeaveLateHalf'), value: `${onLeaveCount} / ${lateCount + halfDayCount}` },
            ],
            chartA: {
                title: t('reports.attendanceReport.chartA'),
                type: 'donut',
                data: [
                    { label: translateStatus('Present'), value: presentCount, color: '#10b981' },
                    { label: translateStatus('Late'), value: lateCount, color: '#f59e0b' },
                    { label: translateStatus('Half-day'), value: halfDayCount, color: '#3b82f6' },
                    { label: translateStatus('On Leave'), value: onLeaveCount, color: '#6366f1' },
                    { label: translateStatus('Absent'), value: absentCount, color: '#ef4444' },
                ],
            },
            chartB: {
                title: t('reports.attendanceReport.chartB'),
                type: 'bars',
                data: departments.map((d) => ({
                    label: d.name,
                    value: filtered.filter((r) => r.departmentId === d.id).length,
                })),
            },
            headers: t('reports.attendanceReport.headers'),
            rows: filtered.map((r) => [
                r.id,
                r.employeeName,
                r.departmentName,
                formatDate(r.date),
                r.checkIn || '—',
                r.checkOut || '—',
                formatHoursClock(r.workingHours),
                translateStatus(r.status),
            ]),
            rawRows: filtered,
        };
    }

    if (reportType === 'absences') {
        const filtered = attendance.filter((r) => {
            // Approved leaves (On Leave) and Present records are never absences.
            if (r.status === 'Present' || r.status === 'On Leave') return false;
            if (departmentId && r.departmentId !== departmentId) return false;
            if (employeeId && r.employeeId !== employeeId) return false;
            if (!withinDateRange(r.date, startDate, endDate)) return false;
            return true;
        });

        const absentOnly = filtered.filter((r) => r.status === 'Absent').length;
        const lateOnly = filtered.filter((r) => r.status === 'Late').length;
        const halfDayOnly = filtered.filter((r) => r.status === 'Half-day').length;

        return {
            title: t('reports.absenceReport.title'),
            kpis: [
                { label: t('reports.absenceReport.kpis.exceptions'), value: filtered.length },
                { label: t('reports.absenceReport.kpis.fullAbsences'), value: absentOnly },
                { label: t('reports.absenceReport.kpis.lateArrivals'), value: lateOnly },
                { label: t('reports.absenceReport.kpis.halfDays'), value: halfDayOnly },
            ],
            chartA: {
                title: t('reports.absenceReport.chartA'),
                type: 'donut',
                data: [
                    { label: translateStatus('Absent'), value: absentOnly, color: '#ef4444' },
                    { label: translateStatus('Late'), value: lateOnly, color: '#f59e0b' },
                    { label: translateStatus('Half-day'), value: halfDayOnly, color: '#3b82f6' },
                ],
            },
            chartB: {
                title: t('reports.absenceReport.chartB'),
                type: 'bars',
                data: departments.map((d) => ({
                    label: d.name,
                    value: filtered.filter((r) => r.departmentId === d.id).length,
                })),
            },
            headers: t('reports.absenceReport.headers'),
            rows: filtered.map((r) => [
                r.id,
                r.employeeName,
                r.departmentName,
                formatDate(r.date),
                translateStatus(r.status),
                r.checkIn || '—',
                r.notes || '—',
            ]),
            rawRows: filtered,
        };
    }

    // Leave report
    const filteredLeaves = leaves.filter((lv) => {
        if (departmentId && lv.departmentId !== departmentId) return false;
        if (employeeId && lv.employeeId !== employeeId) return false;
        if ((startDate || endDate) && !withinDateRange(lv.startDate, startDate, endDate)) return false;
        return true;
    });

    const approvedDays = filteredLeaves
        .filter((l) => l.status === 'Approved')
        .reduce((s, l) => s + (Number(l.days) || 0), 0);

    const leaveTypes = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave', 'Other'];

    return {
        title: t('reports.leaveReport.title'),
        kpis: [
            { label: t('reports.leaveReport.kpis.total'), value: filteredLeaves.length },
            { label: t('reports.leaveReport.kpis.pending'), value: filteredLeaves.filter((l) => l.status === 'Pending').length },
            { label: t('reports.leaveReport.kpis.approved'), value: filteredLeaves.filter((l) => l.status === 'Approved').length },
            { label: t('reports.leaveReport.kpis.approvedDays'), value: approvedDays },
        ],
        chartA: {
            title: t('reports.leaveReport.chartA'),
            type: 'donut',
            data: [
                { label: translateStatus('Pending'), value: filteredLeaves.filter((l) => l.status === 'Pending').length, color: '#f59e0b' },
                { label: translateStatus('Approved'), value: filteredLeaves.filter((l) => l.status === 'Approved').length, color: '#10b981' },
                { label: translateStatus('Rejected'), value: filteredLeaves.filter((l) => l.status === 'Rejected').length, color: '#ef4444' },
            ],
        },
        chartB: {
            title: t('reports.leaveReport.chartB'),
            type: 'bars',
            data: leaveTypes.map((type) => ({
                label: translateLeaveType(type),
                value: filteredLeaves.filter((l) => l.leaveType === type).length,
            })),
        },
        headers: t('reports.leaveReport.headers'),
        rows: filteredLeaves.map((l) => [
            l.id,
            l.employeeName,
            l.departmentName,
            translateLeaveType(l.leaveType),
            formatDate(l.startDate),
            formatDate(l.endDate),
            l.days,
            translateStatus(l.status),
        ]),
        rawRows: filteredLeaves,
    };
}

// Exporte les colonnes et lignes d'un rapport généré au format CSV.
export function exportReportToCsv(reportType, reportData) {
    toCsvAndDownload(
        `${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`,
        reportData.headers,
        reportData.rows
    );
}

export const EMPLOYEE_REPORT_TYPES = [
    { id: 'attendance', label: 'Attendance Report', description: 'Your personal attendance records, punctuality, and total working hours.' },
    { id: 'leaves', label: 'Leave Report', description: 'Your leave requests by status, type, and approved leave days.' },
    { id: 'monthly', label: 'Monthly Activity Report', description: 'Combined monthly summary of your working hours and leave requests.' },
];

// Retourne les types de rapports personnels disponibles pour un employé avec textes traduits.
export function getEmployeeReportTypes() {
    return EMPLOYEE_REPORT_TYPES.map((type) => ({
        id: type.id,
        label: t(`employeePortal.reports.types.${type.id}.label`),
        description: t(`employeePortal.reports.types.${type.id}.description`),
    }));
}

// Vérifie si une date correspond aux filtres de plage, de mois et d'année.
function matchesPeriod(dateStr, { startDate = '', endDate = '', month = '', year = '' } = {}) {
    if (!dateStr) return false;
    const d = String(dateStr).slice(0, 10);
    if (!withinDateRange(d, startDate, endDate)) return false;
    if (year && !d.startsWith(`${year}-`)) return false;
    if (month && d.slice(5, 7) !== month) return false;
    return true;
}

// Génère les données d'un rapport personnel limité aux présences et congés d'un seul employé.
/**
 * Generates personal HR report data strictly scoped to the authenticated employeeId.
 * Never exposes company-wide payroll, salaries, or other employees' records.
 */
export function generateEmployeeReportData(employeeId, reportType, filters = {}) {
    if (!employeeId) {
        throw new Error(t('validation.employeeIdentityRequired'));
    }

    const { startDate = '', endDate = '', month = '', year = '' } = filters;
    const ownAttendance = getAttendanceEnriched().filter((r) => r.employeeId === employeeId);
    const ownLeaves = getLeavesEnriched().filter((l) => l.employeeId === employeeId);

    if (reportType === 'attendance') {
        const filtered = ownAttendance.filter((r) => matchesPeriod(r.date, { startDate, endDate, month, year }));
        const present = filtered.filter((r) => r.status === 'Present').length;
        const absent = filtered.filter((r) => r.status === 'Absent').length;
        const late = filtered.filter((r) => r.status === 'Late').length;
        const halfDay = filtered.filter((r) => r.status === 'Half-day').length;
        const onLeave = filtered.filter((r) => r.status === 'On Leave').length;
        const workMetrics = getWorkingHoursMetrics(filtered);
        const totalHours = workMetrics.totalHours;

        const hoursByMonth = new Map();
        for (const r of filtered) {
            const mKey = String(r.date).slice(0, 7);
            hoursByMonth.set(mKey, Math.round(((hoursByMonth.get(mKey) || 0) + (Number(r.workingHours) || 0)) * 100) / 100);
        }
        const monthSeries = Array.from(hoursByMonth.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([label, value]) => ({ label, value }));

        return {
            title: t('employeePortal.reports.attendanceReport.title'),
            kpis: [
                { label: t('employeePortal.reports.attendanceReport.kpis.totalRecords'), value: filtered.length },
                { label: t('employeePortal.reports.attendanceReport.kpis.presentLateHalf'), value: `${present} / ${late} / ${halfDay}` },
                { label: t('employeePortal.reports.attendanceReport.kpis.onLeaveAbsent'), value: `${onLeave} / ${absent}` },
                { label: t('employeePortal.reports.attendanceReport.kpis.totalHours'), value: formatHours(totalHours) },
                { label: t('employeePortal.reports.attendanceReport.kpis.averageHours'), value: formatHours(workMetrics.averageHours) },
            ],
            chartA: {
                title: t('employeePortal.reports.attendanceReport.chartA'),
                data: [
                    { label: translateStatus('Present'), value: present, color: '#10b981' },
                    { label: translateStatus('Late'), value: late, color: '#f59e0b' },
                    { label: translateStatus('Half-day'), value: halfDay, color: '#3b82f6' },
                    { label: translateStatus('On Leave'), value: onLeave, color: '#6366f1' },
                    { label: translateStatus('Absent'), value: absent, color: '#ef4444' },
                ],
            },
            chartB: {
                title: t('employeePortal.reports.attendanceReport.chartB'),
                data: monthSeries,
                unit: 'h',
            },
            headers: t('employeePortal.reports.attendanceReport.headers'),
            rows: filtered.map((r) => [
                r.id,
                formatDate(r.date),
                r.checkIn || '—',
                r.checkOut || '—',
                formatHoursClock(r.workingHours),
                translateStatus(r.status),
                r.notes || '—',
            ]),
        };
    }

    if (reportType === 'leaves') {
        const filtered = ownLeaves.filter((lv) => matchesPeriod(lv.startDate, { startDate, endDate, month, year }));
        const pending = filtered.filter((l) => l.status === 'Pending').length;
        const approved = filtered.filter((l) => l.status === 'Approved').length;
        const rejected = filtered.filter((l) => l.status === 'Rejected').length;
        const approvedDays = filtered
            .filter((l) => l.status === 'Approved')
            .reduce((s, l) => s + (Number(l.days) || 0), 0);
        const leaveTypes = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave', 'Other'];

        return {
            title: t('employeePortal.reports.leaveReport.title'),
            kpis: [
                { label: t('employeePortal.reports.leaveReport.kpis.total'), value: filtered.length },
                { label: t('employeePortal.reports.leaveReport.kpis.pendingRejected'), value: `${pending} / ${rejected}` },
                { label: t('employeePortal.reports.leaveReport.kpis.approved'), value: approved },
                { label: t('employeePortal.reports.leaveReport.kpis.approvedDays'), value: t('common.dayShort', { count: approvedDays }) },
            ],
            chartA: {
                title: t('employeePortal.reports.leaveReport.chartA'),
                data: [
                    { label: translateStatus('Pending'), value: pending, color: '#f59e0b' },
                    { label: translateStatus('Approved'), value: approved, color: '#10b981' },
                    { label: translateStatus('Rejected'), value: rejected, color: '#ef4444' },
                ],
            },
            chartB: {
                title: t('employeePortal.reports.leaveReport.chartB'),
                data: leaveTypes.map((type) => ({
                    label: translateLeaveType(type),
                    value: filtered.filter((l) => l.leaveType === type).length,
                })),
            },
            headers: t('employeePortal.reports.leaveReport.headers'),
            rows: filtered.map((l) => [
                l.id,
                translateLeaveType(l.leaveType),
                formatDate(l.startDate),
                formatDate(l.endDate),
                l.days,
                formatDate(l.requestDate),
                translateStatus(l.status),
                l.reviewNote || '—',
            ]),
        };
    }

    // Monthly Activity Report
    const filteredAtt = ownAttendance.filter((r) => matchesPeriod(r.date, { startDate, endDate, month, year }));
    const filteredLeaves = ownLeaves.filter((l) => matchesPeriod(l.startDate, { startDate, endDate, month, year }));
    const monthBuckets = new Map();

    // Crée au besoin l'objet agrégateur d'un mois pour le rapport d'activité mensuelle.
    const ensureBucket = (mKey) => {
        if (!monthBuckets.has(mKey)) {
            monthBuckets.set(mKey, {
                month: mKey,
                attendanceDays: 0,
                presentDays: 0,
                onLeaveDays: 0,
                absentDays: 0,
                workingHours: 0,
                leaveRequests: 0,
                approvedLeaveDays: 0,
            });
        }
        return monthBuckets.get(mKey);
    };

    for (const r of filteredAtt) {
        const b = ensureBucket(String(r.date).slice(0, 7));
        b.attendanceDays += 1;
        if (r.status === 'Absent') b.absentDays += 1;
        else if (r.status === 'On Leave') b.onLeaveDays += 1;
        else b.presentDays += 1;
        b.workingHours = Math.round((b.workingHours + (Number(r.workingHours) || 0)) * 100) / 100;
    }

    for (const l of filteredLeaves) {
        const b = ensureBucket(String(l.startDate).slice(0, 7));
        b.leaveRequests += 1;
        if (l.status === 'Approved') {
            b.approvedLeaveDays += Number(l.days) || 0;
        }
    }

    const monthlyRows = Array.from(monthBuckets.values()).sort((a, b) => b.month.localeCompare(a.month));
    const totalHours = Math.round(monthlyRows.reduce((s, m) => s + m.workingHours, 0) * 100) / 100;
    const totalApprovedDays = monthlyRows.reduce((s, m) => s + m.approvedLeaveDays, 0);

    return {
        title: t('employeePortal.reports.monthlyReport.title'),
        kpis: [
            { label: t('employeePortal.reports.monthlyReport.kpis.activeMonths'), value: monthlyRows.length },
            { label: t('employeePortal.reports.monthlyReport.kpis.attendanceRecords'), value: filteredAtt.length },
            { label: t('employeePortal.reports.monthlyReport.kpis.totalHours'), value: formatHours(totalHours) },
            { label: t('employeePortal.reports.monthlyReport.kpis.leavesApprovedDays'), value: `${filteredLeaves.length} / ${t('common.dayShort', { count: totalApprovedDays })}` },
        ],
        chartA: {
            title: t('employeePortal.reports.monthlyReport.chartA'),
            data: [
                { label: t('employeePortal.reports.monthlyReport.presentGroupLabel'), value: monthlyRows.reduce((s, m) => s + m.presentDays, 0), color: '#10b981' },
                { label: translateStatus('On Leave'), value: monthlyRows.reduce((s, m) => s + m.onLeaveDays, 0), color: '#6366f1' },
                { label: translateStatus('Absent'), value: monthlyRows.reduce((s, m) => s + m.absentDays, 0), color: '#ef4444' },
            ],
        },
        chartB: {
            title: t('employeePortal.reports.monthlyReport.chartB'),
            data: [...monthlyRows].reverse().map((m) => ({ label: m.month, value: m.workingHours })),
            unit: 'h',
        },
        headers: t('employeePortal.reports.monthlyReport.headers'),
        rows: monthlyRows.map((m) => [
            m.month,
            m.attendanceDays,
            m.presentDays,
            m.onLeaveDays,
            m.absentDays,
            formatHours(m.workingHours),
            m.leaveRequests,
            m.approvedLeaveDays,
        ]),
    };
}
