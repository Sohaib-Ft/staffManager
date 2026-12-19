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
        const attendanceRate = filtered.length
            ? Math.round(((filtered.length - absentCount) / filtered.length) * 100)
            : 0;

        return {
            title: 'Attendance Report',
            kpis: [
                { label: 'Total Records', value: filtered.length },
                { label: 'Attendance Rate', value: `${attendanceRate}%` },
                { label: 'Total Working Hours', value: `${totalHours}h` },
                { label: 'Late / Half-day', value: lateCount + halfDayCount },
            ],
            chartA: {
                title: 'Attendance Status Distribution',
                type: 'donut',
                data: [
                    { label: 'Present', value: presentCount, color: '#10b981' },
                    { label: 'Late', value: lateCount, color: '#f59e0b' },
                    { label: 'Half-day', value: halfDayCount, color: '#3b82f6' },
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
            if (r.status === 'Present') return false;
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
