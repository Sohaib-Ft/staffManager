import { renderBarChart, renderDonutChart, renderHorizontalBars } from '../../components/charts.js';
import { initAdminPage } from '../../components/layout.js';
import { approveLeaveWithConflictPrompt } from '../../components/leave-approval.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { getAllActivities } from '../../services/activity.service.js';
import { getAllAttendance, getDailyAttendanceSummary, getEligibleAttendanceRecords } from '../../services/attendance.service.js';
import { getDepartmentsWithCounts } from '../../services/department.service.js';
import { getEmployeesEnriched } from '../../services/employee.service.js';
import { getLeavesEnriched, getLeaveStatistics, reviewLeaveRequest } from '../../services/leave.service.js';
import { formatDate, formatRelativeTime, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { animateCounter } from '../../utils/skeleton.js';

let pageContext = null;
let hasAnimatedDashboard = false;

function buildMonthlyRecruitmentSeries(employees) {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const shortLabel = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(dt);
        const label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(dt);
        months.push({
            key,
            label,
            shortLabel,
            value: employees.filter((e) => String(e.hireDate || '').startsWith(key)).length,
            color: '#2563eb',
        });
    }
    return months;
}

// Renders a single dashboard KPI card with an optional animated value.
function renderKpiCard({ label, value, subtext, iconName, accentClass, animate = false }) {
    return `
        <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-start justify-between gap-2">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(label)}</p>
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accentClass}">
                    ${icon(iconName, 'h-4 w-4')}
                </span>
            </div>
            <p class="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100" data-kpi-counter="${escapeHtml(String(value))}">${animate ? '0' : escapeHtml(String(value))}</p>
            ${subtext ? `<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(subtext)}</p>` : ''}
        </article>
    `;
}

// Renders the dashboard welcome header, KPIs, charts, and activity panels.
function renderDashboard() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const shouldAnimate = !hasAnimatedDashboard;
    const today = getTodayISO();
    const employees = getEmployeesEnriched();
    const departments = getDepartmentsWithCounts();
    const allAttendance = getEligibleAttendanceRecords(getAllAttendance(), employees);
    const todaySummary = getDailyAttendanceSummary(today);
    const leaves = getLeavesEnriched();
    const leaveStats = getLeaveStatistics();
    const activities = getAllActivities();

    const activeEmployees = employees.filter((e) => e.status === 'Active').length;
    const inactiveEmployees = employees.filter((e) => e.status === 'Inactive' || e.status === 'Terminated').length;
    const presentToday = todaySummary.Present + todaySummary.Late + todaySummary['Half-day'];
    const absentToday = todaySummary.Absent;
    const pendingLeaves = leaves.filter((l) => l.status === 'Pending');
    const recentEmployees = [...employees]
        .sort((a, b) => String(b.hireDate || '').localeCompare(String(a.hireDate || '')))
        .slice(0, 5);

    const displayName = pageContext?.settings?.adminProfile?.displayName || pageContext?.user?.name || 'Administrator';

    content.innerHTML = `
        <div class="space-y-6">
            <!-- Header & Quick Actions -->
            <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">👋 Welcome back, ${escapeHtml(displayName)}</h2>

                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <a href="employees.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('user-plus', 'h-3.5 w-3.5')}
                        <span>Add Employee</span>
                    </a>
                    <a href="attendance.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('clock', 'h-3.5 w-3.5 text-blue-600 dark:text-blue-400')}
                        <span>Record Attendance</span>
                    </a>
                    <a href="leaves.html?status=Pending" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('calendar-days', 'h-3.5 w-3.5 text-amber-600 dark:text-amber-400')}
                        <span>Review Leaves</span>
                    </a>
                    <a href="reports.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('bar-chart-3', 'h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400')}
                        <span>View Reports</span>
                    </a>
                </div>
            </div>

            <!-- 7 Required KPI Cards -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                ${renderKpiCard({
                    label: 'Total Employees',
                    value: employees.length,
                    subtext: 'All personnel',
                    iconName: 'users',
                    accentClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Active Employees',
                    value: activeEmployees,
                    subtext: employees.length ? `${Math.round((activeEmployees / employees.length) * 100)}% of total` : 'No data',
                    iconName: 'user-check',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Inactive Employees',
                    value: inactiveEmployees,
                    subtext: 'Inactive or exited',
                    iconName: 'user-x',
                    accentClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Total Departments',
                    value: departments.length,
                    subtext: `${departments.filter((d) => d.status === 'Active').length} active`,
                    iconName: 'building-2',
                    accentClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Present Today',
                    value: presentToday,
                    subtext: `${todaySummary.Late} late · ${todaySummary['Half-day']} half-day`,
                    iconName: 'check-circle-2',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Absent Today',
                    value: absentToday,
                    subtext: `${todaySummary.totalRecorded} checked today`,
                    iconName: 'alert-circle',
                    accentClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Pending Leaves',
                    value: leaveStats.pending,
                    subtext: `${leaveStats.totalApprovedDays}d approved total`,
                    iconName: 'calendar-days',
                    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    animate: shouldAnimate,
                })}
            </section>

            <!-- 4 Analytics Charts -->
            <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Employees by Department</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Dynamic headcount distribution across teams</p>
                        </div>
                        <a href="departments.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Manage</a>
                    </div>
                    <div id="chart-dept-dist"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Attendance Statistics</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Breakdown across ${allAttendance.length} logged attendance record(s)</p>
                        </div>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">View log</a>
                    </div>
                    <div id="chart-attendance-stats"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Monthly Recruitment</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">New hires over the past 6 months</p>
                        </div>
                        <a href="employees.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Directory</a>
                    </div>
                    <div id="chart-recruitment"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Leave Request Statistics</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${leaveStats.approved} approved · ${leaveStats.pending} pending · ${leaveStats.rejected} rejected</p>
                        </div>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">All leaves</a>
                    </div>
                    <div id="chart-leave-stats"></div>
                </div>
            </section>

            <!-- Operational Panels -->
            <section class="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <!-- Pending Leave Requests -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Pending Leave Requests (${pendingLeaves.length})</h3>
                        <a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Review all</a>
                    </div>
                    ${pendingLeaves.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${pendingLeaves.slice(0, 4).map((lv) => `
                                <div class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div class="flex min-w-0 items-center gap-3">
                                        ${renderAvatar({ firstName: lv.firstName, lastName: lv.lastName, photo: lv.employeePhoto }, 'h-9 w-9 text-xs')}
                                        <div class="min-w-0">
                                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(lv.employeeName)}</p>
                                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(lv.leaveType)} · ${formatDate(lv.startDate)} – ${formatDate(lv.endDate)} (${lv.days}d)</p>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" data-dash-approve="${escapeHtml(lv.id)}" class="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300">Approve</button>
                                        <button type="button" data-dash-reject="${escapeHtml(lv.id)}" class="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300">Reject</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : '<p class="py-8 text-center text-xs text-slate-400">No pending leave requests awaiting review.</p>'}
                </div>

                <!-- Today's Attendance Overview -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Today's Attendance Overview</h3>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Open log</a>
                    </div>
                    <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <div class="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                            <p class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Present</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-200">${todaySummary.Present}</p>
                        </div>
                        <div class="rounded-xl bg-amber-50/70 p-3 dark:bg-amber-950/30">
                            <p class="text-[11px] font-medium text-amber-700 dark:text-amber-300">Late</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-amber-800 dark:text-amber-200">${todaySummary.Late}</p>
                        </div>
                        <div class="rounded-xl bg-blue-50/70 p-3 dark:bg-blue-950/30">
                            <p class="text-[11px] font-medium text-blue-700 dark:text-blue-300">Half-day</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-blue-800 dark:text-blue-200">${todaySummary['Half-day']}</p>
                        </div>
                        <div class="rounded-xl bg-indigo-50/70 p-3 dark:bg-indigo-950/30">
                            <p class="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">On Leave</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-indigo-800 dark:text-indigo-200">${todaySummary['On Leave']}</p>
                        </div>
                        <div class="col-span-2 rounded-xl bg-rose-50/70 p-3 sm:col-span-1 dark:bg-rose-950/30">
                            <p class="text-[11px] font-medium text-rose-700 dark:text-rose-300">Absent</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-rose-800 dark:text-rose-200">${todaySummary.Absent}</p>
                        </div>
                    </div>
                    <div class="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                        ${todaySummary.totalRecorded > 0
                            ? `<div class="flex items-center justify-between"><span>Coverage today (${todaySummary.totalRecorded} of ${activeEmployees} active staff)</span><strong class="tabular-nums">${activeEmployees ? Math.round((todaySummary.totalRecorded / activeEmployees) * 100) : 0}%</strong></div>`
                            : '<p class="text-center text-slate-400">No attendance logged for today yet.</p>'}
                    </div>
                </div>

                <!-- Recent Employees -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Employees</h3>
                        <a href="employees.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">All employees</a>
                    </div>
                    ${recentEmployees.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${recentEmployees.map((emp) => `
                                <a href="employee-details.html?id=${encodeURIComponent(emp.id)}" class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:opacity-85">
                                    <div class="flex min-w-0 items-center gap-3">
                                        ${renderAvatar(emp, 'h-8 w-8 text-xs')}
                                        <div class="min-w-0">
                                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(emp.fullName)}</p>
                                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(emp.jobTitle)} · ${escapeHtml(emp.departmentName)}</p>
                                        </div>
                                    </div>
                                    <div class="text-right">
                                        ${renderStatusBadge(emp.status)}
                                        <p class="mt-0.5 tabular-nums text-[10px] text-slate-400">${formatDate(emp.hireDate)}</p>
                                    </div>
                                </a>
                            `).join('')}
                        </div>
                    ` : '<p class="py-8 text-center text-xs text-slate-400">No employees found in Local Storage.</p>'}
                </div>

                <!-- Recent Activities -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Activities</h3>
                        <span class="text-[11px] text-slate-400">Activity log</span>
                    </div>
                    ${activities.length ? `
                        <div class="space-y-3">
                            ${activities.slice(0, 6).map((act) => `
                                <div class="flex items-start gap-3 text-xs">
                                    <span class="mt-1 h-2 w-2 shrink-0 rounded-full ${
                                        act.type === 'success' ? 'bg-emerald-500'
                                        : act.type === 'error' ? 'bg-rose-500'
                                        : act.type === 'warning' ? 'bg-amber-500'
                                        : 'bg-blue-500'
                                    }"></span>
                                    <div class="min-w-0 flex-1">
                                        <div class="flex items-center justify-between gap-2">
                                            <p class="truncate font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(act.title)}</p>
                                            <span class="shrink-0 text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(act.timestamp))}</span>
                                        </div>
                                        <p class="mt-0.5 text-slate-500 dark:text-slate-400">${escapeHtml(act.description)}</p>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : '<p class="py-8 text-center text-xs text-slate-400">No recorded activities yet.</p>'}
                </div>
            </section>
        </div>
    `;

    // Animate KPI counters once when the dashboard loads for the first time.
    if (shouldAnimate) {
        content.querySelectorAll('[data-kpi-counter]').forEach((el) => {
            animateCounter(el, el.getAttribute('data-kpi-counter'), { duration: 1000 });
        });
        hasAnimatedDashboard = true;
    }

    // Render all 4 charts dynamically.
    renderDonutChart(
        document.getElementById('chart-dept-dist'),
        departments.map((d) => ({ label: d.name, value: d.employeeCount })),
        { centerLabel: 'Employees', emptyMessage: 'Add departments and employees to view distribution.', animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('chart-attendance-stats'),
        [
            { label: 'Present', value: allAttendance.filter((r) => r.status === 'Present').length, color: '#10b981' },
            { label: 'Late', value: allAttendance.filter((r) => r.status === 'Late').length, color: '#f59e0b' },
            { label: 'Half-day', value: allAttendance.filter((r) => r.status === 'Half-day').length, color: '#3b82f6' },
            { label: 'On Leave', value: allAttendance.filter((r) => r.status === 'On Leave').length, color: '#6366f1' },
            { label: 'Absent', value: allAttendance.filter((r) => r.status === 'Absent').length, color: '#ef4444' },
        ],
        { centerLabel: 'Records', emptyMessage: 'Record attendance to view statistics.', animate: shouldAnimate }
    );

    renderBarChart(
        document.getElementById('chart-recruitment'),
        buildMonthlyRecruitmentSeries(employees),
        { emptyMessage: 'No hires recorded in the last 6 months.', valueSuffix: ' hire(s)', animate: shouldAnimate }
    );

    renderHorizontalBars(
        document.getElementById('chart-leave-stats'),
        Object.entries(leaveStats.byType).map(([label, value]) => ({ label, value })),
        { emptyMessage: 'No leave requests recorded yet.', animate: shouldAnimate }
    );

    // Quick approve/reject actions on dashboard
    const reviewer = pageContext?.settings?.adminProfile?.displayName || pageContext?.user?.name || 'Administrator';
    const pendingLeaveMap = new Map(pendingLeaves.map((l) => [l.id, l]));

    content.querySelectorAll('[data-dash-approve]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const lv = pendingLeaveMap.get(btn.getAttribute('data-dash-approve'));
            if (!lv) return;
            approveLeaveWithConflictPrompt({
                leave: lv,
                reviewerName: reviewer,
                onSuccess: () => {
                    pageContext?.refreshShell?.();
                    renderDashboard();
                },
            });
        });
    });

    content.querySelectorAll('[data-dash-reject]').forEach((btn) => {
        btn.addEventListener('click', () => {
            try {
                const id = btn.getAttribute('data-dash-reject');
                reviewLeaveRequest(id, 'Rejected', '', reviewer);
                toastSuccess(`Leave request ${id} rejected.`);
                pageContext?.refreshShell?.();
                renderDashboard();
            } catch (err) {
                toastError(err.message);
            }
        });
    });
}

initAdminPage({
    activePage: 'dashboard',
    title: 'Dashboard',
    breadcrumbs: [{ label: 'Dashboard' }],
    renderContent: (ctx) => {
        pageContext = ctx;
        renderDashboard();
    },
});
