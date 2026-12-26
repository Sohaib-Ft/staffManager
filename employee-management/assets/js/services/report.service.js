import { toCsvAndDownload } from '../utils/helpers.js';
import { getAttendanceEnriched } from './attendance.service.js';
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

function withinDateRange(dateStr, startDate, endDate) {
    if (!dateStr) return true;
    const d = String(dateStr).slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
}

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
            label: status,
            value: filtered.filter((e) => e.status === status).length,
        }));

        const byType = ['Full-time', 'Part-time', 'Contract', 'Intern'].map((type) => ({
            label: type,
            value: filtered.filter((e) => e.employmentType === type).length,
        }));

        return {
            title: 'Employee Report',
            kpis: [
                { label: 'Matching Employees', value: filtered.length },
                { label: 'Active Workforce', value: activeCount },
                { label: 'Annual Payroll', value: totalPayroll, isCurrency: true },
                { label: 'Average Salary', value: avgSalary, isCurrency: true },
            ],
            chartA: { title: 'Employment Status', type: 'donut', data: byStatus },
            chartB: { title: 'Employment Type', type: 'bars', data: byType },
            headers: ['ID', 'Name', 'Job Title', 'Department', 'Type', 'Hire Date', 'Salary', 'Status'],
            rows: filtered.map((e) => [
                e.id,
                e.fullName,
                e.jobTitle,
                e.departmentName,
                e.employmentType,
                e.hireDate,
                e.salary,
                e.status,
            ]),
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
            title: 'Department Report',
            kpis: [
                { label: 'Departments', value: deptRows.length },
                { label: 'Total Assigned Staff', value: totalMembers },
                { label: 'Active Departments', value: deptRows.filter((d) => d.status === 'Active').length },
                { label: 'Combined Payroll', value: totalPayroll, isCurrency: true },
            ],
            chartA: {
                title: 'Headcount by Department',
                type: 'donut',
                data: deptRows.map((d) => ({ label: d.name, value: d.filteredCount })),
            },
            chartB: {
                title: 'Payroll Allocation (USD)',
                type: 'bars',
                data: deptRows.map((d) => ({ label: d.name, value: d.payroll })),
                unit: '',
            },
            headers: ['ID', 'Department', 'Manager', 'Employees', 'Active', 'Payroll (USD)', 'Created', 'Status'],
            rows: deptRows.map((d) => [
                d.id,
                d.name,
                d.managerName,
                d.filteredCount,
                d.activeCount,
                d.payroll,
                d.createdAt,
                d.status,
            ]),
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

        const totalHours = Math.round(filtered.reduce((s, r) => s + (Number(r.workingHours) || 0), 0) * 100) / 100;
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
            title: 'Attendance Report',
            kpis: [
                { label: 'Total Records', value: filtered.length },
                { label: 'Attendance Rate', value: `${attendanceRate}%` },
                { label: 'Total Working Hours', value: `${totalHours}h` },
                { label: 'On Leave / Late & Half-day', value: `${onLeaveCount} / ${lateCount + halfDayCount}` },
            ],
            chartA: {
                title: 'Attendance Status Distribution',
                type: 'donut',
                data: [
                    { label: 'Present', value: presentCount, color: '#10b981' },
                    { label: 'Late', value: lateCount, color: '#f59e0b' },
                    { label: 'Half-day', value: halfDayCount, color: '#3b82f6' },
                    { label: 'On Leave', value: onLeaveCount, color: '#6366f1' },
                    { label: 'Absent', value: absentCount, color: '#ef4444' },
                ],
            },
            chartB: {
                title: 'Records by Department',
                type: 'bars',
                data: departments.map((d) => ({
                    label: d.name,
                    value: filtered.filter((r) => r.departmentId === d.id).length,
                })),
            },
            headers: ['ID', 'Employee', 'Department', 'Date', 'Check-in', 'Check-out', 'Hours', 'Status'],
            rows: filtered.map((r) => [
                r.id,
                r.employeeName,
                r.departmentName,
                r.date,
                r.checkIn || '—',
                r.checkOut || '—',
                r.workingHours,
                r.status,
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
            title: 'Absence & Punctuality Exception Report',
            kpis: [
                { label: 'Total Exceptions', value: filtered.length },
                { label: 'Full Absences', value: absentOnly },
                { label: 'Late Arrivals', value: lateOnly },
                { label: 'Half-days', value: halfDayOnly },
            ],
            chartA: {
                title: 'Exception Breakdown',
                type: 'donut',
                data: [
                    { label: 'Absent', value: absentOnly, color: '#ef4444' },
                    { label: 'Late', value: lateOnly, color: '#f59e0b' },
                    { label: 'Half-day', value: halfDayOnly, color: '#3b82f6' },
                ],
            },
            chartB: {
                title: 'Exceptions by Department',
                type: 'bars',
                data: departments.map((d) => ({
                    label: d.name,
                    value: filtered.filter((r) => r.departmentId === d.id).length,
                })),
            },
            headers: ['ID', 'Employee', 'Department', 'Date', 'Status', 'Check-in', 'Notes'],
            rows: filtered.map((r) => [
                r.id,
                r.employeeName,
                r.departmentName,
                r.date,
                r.status,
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
        title: 'Leave Report',
        kpis: [
            { label: 'Total Requests', value: filteredLeaves.length },
            { label: 'Pending Review', value: filteredLeaves.filter((l) => l.status === 'Pending').length },
            { label: 'Approved Requests', value: filteredLeaves.filter((l) => l.status === 'Approved').length },
            { label: 'Approved Leave Days', value: approvedDays },
        ],
        chartA: {
            title: 'Requests by Status',
            type: 'donut',
            data: [
                { label: 'Pending', value: filteredLeaves.filter((l) => l.status === 'Pending').length, color: '#f59e0b' },
                { label: 'Approved', value: filteredLeaves.filter((l) => l.status === 'Approved').length, color: '#10b981' },
                { label: 'Rejected', value: filteredLeaves.filter((l) => l.status === 'Rejected').length, color: '#ef4444' },
            ],
        },
        chartB: {
            title: 'Requests by Leave Type',
            type: 'bars',
            data: leaveTypes.map((type) => ({
                label: type,
                value: filteredLeaves.filter((l) => l.leaveType === type).length,
            })),
        },
        headers: ['ID', 'Employee', 'Department', 'Type', 'Start Date', 'End Date', 'Days', 'Status'],
        rows: filteredLeaves.map((l) => [
            l.id,
            l.employeeName,
            l.departmentName,
            l.leaveType,
            l.startDate,
            l.endDate,
            l.days,
            l.status,
        ]),
        rawRows: filteredLeaves,
    };
}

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

function matchesPeriod(dateStr, { startDate = '', endDate = '', month = '', year = '' } = {}) {
    if (!dateStr) return false;
    const d = String(dateStr).slice(0, 10);
    if (!withinDateRange(d, startDate, endDate)) return false;
    if (year && !d.startsWith(`${year}-`)) return false;
    if (month && d.slice(5, 7) !== month) return false;
    return true;
}

/**
 * Generates personal HR report data strictly scoped to the authenticated employeeId.
 * Never exposes company-wide payroll, salaries, or other employees' records.
 */
export function generateEmployeeReportData(employeeId, reportType, filters = {}) {
    if (!employeeId) {
        throw new Error('Employee identity is required.');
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
        const totalHours = Math.round(filtered.reduce((s, r) => s + (Number(r.workingHours) || 0), 0) * 100) / 100;

        // Group hours by month for bar chart
        const hoursByMonth = new Map();
        for (const r of filtered) {
            const mKey = String(r.date).slice(0, 7);
            hoursByMonth.set(mKey, Math.round(((hoursByMonth.get(mKey) || 0) + (Number(r.workingHours) || 0)) * 100) / 100);
        }
        const monthSeries = Array.from(hoursByMonth.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([label, value]) => ({ label, value }));

        return {
            title: 'Personal Attendance Report',
            kpis: [
                { label: 'Total Records', value: filtered.length },
                { label: 'Present / Late / Half-day', value: `${present} / ${late} / ${halfDay}` },
                { label: 'On Leave / Absent', value: `${onLeave} / ${absent}` },
                { label: 'Total Working Hours', value: `${totalHours}h` },
            ],
            chartA: {
                title: 'Attendance Status Distribution',
                data: [
                    { label: 'Present', value: present, color: '#10b981' },
                    { label: 'Late', value: late, color: '#f59e0b' },
                    { label: 'Half-day', value: halfDay, color: '#3b82f6' },
                    { label: 'On Leave', value: onLeave, color: '#6366f1' },
                    { label: 'Absent', value: absent, color: '#ef4444' },
                ],
            },
            chartB: {
                title: 'Working Hours by Month',
                data: monthSeries,
                unit: 'h',
            },
            headers: ['ID', 'Date', 'Check-in', 'Check-out', 'Hours', 'Status', 'Notes'],
            rows: filtered.map((r) => [
                r.id,
                r.date,
                r.checkIn || '—',
                r.checkOut || '—',
                r.workingHours,
                r.status,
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
            title: 'Personal Leave Report',
            kpis: [
                { label: 'Total Requests', value: filtered.length },
                { label: 'Pending / Rejected', value: `${pending} / ${rejected}` },
                { label: 'Approved Requests', value: approved },
                { label: 'Approved Leave Days', value: `${approvedDays}d` },
            ],
            chartA: {
                title: 'Leave Requests by Status',
                data: [
                    { label: 'Pending', value: pending, color: '#f59e0b' },
                    { label: 'Approved', value: approved, color: '#10b981' },
                    { label: 'Rejected', value: rejected, color: '#ef4444' },
                ],
            },
            chartB: {
                title: 'Leave Types Distribution',
                data: leaveTypes.map((type) => ({
                    label: type,
                    value: filtered.filter((l) => l.leaveType === type).length,
                })),
            },
            headers: ['ID', 'Type', 'Start Date', 'End Date', 'Days', 'Submitted', 'Status', 'Review Note'],
            rows: filtered.map((l) => [
                l.id,
                l.leaveType,
                l.startDate,
                l.endDate,
                l.days,
                l.requestDate,
                l.status,
                l.reviewNote || '—',
            ]),
        };
    }

    // Monthly Activity Report
    const filteredAtt = ownAttendance.filter((r) => matchesPeriod(r.date, { startDate, endDate, month, year }));
    const filteredLeaves = ownLeaves.filter((l) => matchesPeriod(l.startDate, { startDate, endDate, month, year }));
    const monthBuckets = new Map();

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
        title: 'Monthly Activity Report',
        kpis: [
            { label: 'Active Months', value: monthlyRows.length },
            { label: 'Attendance Records', value: filteredAtt.length },
            { label: 'Total Working Hours', value: `${totalHours}h` },
            { label: 'Leave Requests / Approved Days', value: `${filteredLeaves.length} / ${totalApprovedDays}d` },
        ],
        chartA: {
            title: 'Monthly Attendance Breakdown',
            data: [
                { label: 'Present / Late / Half-day', value: monthlyRows.reduce((s, m) => s + m.presentDays, 0), color: '#10b981' },
                { label: 'On Leave', value: monthlyRows.reduce((s, m) => s + m.onLeaveDays, 0), color: '#6366f1' },
                { label: 'Absent', value: monthlyRows.reduce((s, m) => s + m.absentDays, 0), color: '#ef4444' },
            ],
        },
        chartB: {
            title: 'Working Hours by Month',
            data: [...monthlyRows].reverse().map((m) => ({ label: m.month, value: m.workingHours })),
            unit: 'h',
        },
        headers: ['Month', 'Attendance Logs', 'Present/On-time', 'On Leave', 'Absent', 'Working Hours', 'Leave Requests', 'Approved Leave Days'],
        rows: monthlyRows.map((m) => [
            m.month,
            m.attendanceDays,
            m.presentDays,
            m.onLeaveDays,
            m.absentDays,
            m.workingHours,
            m.leaveRequests,
            m.approvedLeaveDays,
        ]),
    };
}
