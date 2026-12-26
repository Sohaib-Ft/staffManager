import { renderBarChart, renderDonutChart } from '../../components/charts.js';
import { initEmployeePage } from '../../components/layout.js';
import { getEmployeeActivities } from '../../services/activity.service.js';
import { getEmployeeAttendance, getEmployeeAttendanceSummary } from '../../services/attendance.service.js';
import { getEmployeeWithDepartment } from '../../services/employee.service.js';
import { getEmployeeLeaves, getEmployeeLeaveStatistics } from '../../services/leave.service.js';
import { formatDate, formatHours, formatRelativeTime, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { animateCounter } from '../../utils/skeleton.js';

let pageContext = null;
let hasAnimated = false;
let searchQuery = new URLSearchParams(window.location.search).get('q')?.trim() || '';

function buildMonthlyAttendanceSeries(records) {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const shortLabel = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(dt);
        const label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(dt);
        const monthHours = records
            .filter((r) => String(r.date || '').startsWith(key))
            .reduce((sum, r) => sum + (Number(r.workingHours) || 0), 0);

        months.push({
            key,
            label,
            shortLabel,
            value: Math.round(monthHours * 100) / 100,
            color: '#2563eb',
        });
    }
    return months;
}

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

function renderDashboard() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const shouldAnimate = !hasAnimated;
    const employee = getEmployeeWithDepartment(pageContext.getEmployee() || pageContext.employee);
    if (!employee) return;

    const ownAttendance = getEmployeeAttendance(employee.id);
    const attSummary = getEmployeeAttendanceSummary(employee.id, ownAttendance);
    const ownLeaves = getEmployeeLeaves(employee.id);
    const leaveStats = getEmployeeLeaveStatistics(employee.id, ownLeaves);
    const ownActivities = getEmployeeActivities(employee);

    const q = normalizeSearchText(searchQuery);
    const visibleLeaves = q
        ? ownLeaves.filter((l) => normalizeSearchText(`${l.id} ${l.leaveType} ${l.status} ${l.startDate} ${l.reason}`).includes(q))
        : ownLeaves;
    const visibleActivities = q
        ? ownActivities.filter((a) => normalizeSearchText(`${a.title} ${a.description} ${a.module}`).includes(q))
        : ownActivities;

    content.innerHTML = `
        <div class="space-y-6">
            <!-- Welcome Header & Quick Actions -->
            <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div class="flex items-center gap-4">
                        ${renderAvatar(employee, 'h-14 w-14 text-base')}
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2.5">
                                <h2 class="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">Welcome back, ${escapeHtml(employee.fullName)}</h2>
                                ${renderStatusBadge(employee.status)}
                            </div>
                            <p class="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                ${escapeHtml(employee.jobTitle)} · ${escapeHtml(employee.departmentName)} · <span class="font-mono text-slate-400">${escapeHtml(employee.id)}</span>
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <a href="attendance.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('clock', 'h-3.5 w-3.5 text-blue-600 dark:text-blue-400')}
                            <span>View Attendance</span>
                        </a>
                        <a href="leaves.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                            ${icon('plus', 'h-3.5 w-3.5')}
                            <span>Submit Leave Request</span>
                        </a>
                        <a href="reports.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('bar-chart-3', 'h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400')}
                            <span>View Reports</span>
                        </a>
                        <a href="settings.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('settings', 'h-3.5 w-3.5 text-slate-500')}
                            <span>Open Settings</span>
                        </a>
                    </div>
                </div>
            </section>

            <!-- 6 Personal KPI Cards -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
                ${renderKpiCard({
                    label: 'Total Present Days',
                    value: attSummary.Present,
                    subtext: `${attSummary['Half-day']} half-day(s)`,
                    iconName: 'check-circle-2',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Total Absent Days',
                    value: attSummary.Absent,
                    subtext: `${attSummary.totalRecords} total logs`,
                    iconName: 'alert-circle',
                    accentClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Late Arrivals',
                    value: attSummary.Late,
                    subtext: 'Recorded late check-ins',
                    iconName: 'clock',
                    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Total Working Hours',
                    value: `${attSummary.totalHours}h`,
                    subtext: formatHours(attSummary.totalHours),
                    iconName: 'activity',
                    accentClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Pending Leave Requests',
                    value: leaveStats.pending,
                    subtext: `${leaveStats.total} total submitted`,
                    iconName: 'calendar-days',
                    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: 'Approved Leave Requests',
                    value: leaveStats.approved,
                    subtext: `${leaveStats.totalApprovedDays} day(s) approved`,
                    iconName: 'user-check',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
            </section>

            <!-- 3 Personal Charts -->
            <section class="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Monthly Attendance Overview</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Your logged hours over the last 6 months</p>
                        </div>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Details</a>
                    </div>
                    <div id="emp-chart-monthly"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Attendance Status</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Breakdown across ${ownAttendance.length} record(s)</p>
                        </div>
                        <a href="reports.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Report</a>
                    </div>
                    <div id="emp-chart-att-status"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Leave Requests by Status</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${leaveStats.approved} approved · ${leaveStats.pending} pending · ${leaveStats.rejected} rejected</p>
                        </div>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Manage</a>
                    </div>
                    <div id="emp-chart-leaves"></div>
                </div>
            </section>

            <!-- Personal Leaves & Recent Activity -->
            <section class="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">My Recent Leave Requests (${visibleLeaves.length})</h3>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">View all</a>
                    </div>
                    ${visibleLeaves.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${visibleLeaves.slice(0, 5).map((lv) => `
                                <div class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div class="min-w-0">
                                        <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(lv.leaveType)} <span class="font-mono text-[11px] font-normal text-slate-400">(${escapeHtml(lv.id)})</span></p>
                                        <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${formatDate(lv.startDate)} – ${formatDate(lv.endDate)} · ${lv.days} day${lv.days > 1 ? 's' : ''}</p>
                                    </div>
                                    ${renderStatusBadge(lv.status)}
                                </div>
                            `).join('')}
                        </div>
                    ` : '<p class="py-8 text-center text-xs text-slate-400">No leave requests match your current view.</p>'}
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">My Recent Activity</h3>
                        <span class="text-[11px] text-slate-400">Personal log</span>
                    </div>
                    ${visibleActivities.length ? `
                        <div class="space-y-3">
                            ${visibleActivities.slice(0, 6).map((act) => `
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
                    ` : '<p class="py-8 text-center text-xs text-slate-400">No personal activity recorded yet.</p>'}
                </div>
            </section>
        </div>
    `;

    if (shouldAnimate) {
        content.querySelectorAll('[data-kpi-counter]').forEach((el) => {
            animateCounter(el, el.getAttribute('data-kpi-counter'), { duration: 900 });
        });
        hasAnimated = true;
    }

    renderBarChart(
        document.getElementById('emp-chart-monthly'),
        buildMonthlyAttendanceSeries(ownAttendance),
        { emptyMessage: 'No attendance hours logged over the past 6 months.', valueSuffix: 'h', animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('emp-chart-att-status'),
        [
            { label: 'Present', value: attSummary.Present, color: '#10b981' },
            { label: 'Late', value: attSummary.Late, color: '#f59e0b' },
            { label: 'Half-day', value: attSummary['Half-day'], color: '#3b82f6' },
            { label: 'On Leave', value: attSummary['On Leave'] || 0, color: '#6366f1' },
            { label: 'Absent', value: attSummary.Absent, color: '#ef4444' },
        ],
        { centerLabel: 'Records', emptyMessage: 'No personal attendance records yet.', animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('emp-chart-leaves'),
        [
            { label: 'Pending', value: leaveStats.pending, color: '#f59e0b' },
            { label: 'Approved', value: leaveStats.approved, color: '#10b981' },
            { label: 'Rejected', value: leaveStats.rejected, color: '#ef4444' },
        ],
        { centerLabel: 'Requests', emptyMessage: 'No leave requests submitted yet.', animate: shouldAnimate }
    );
}

initEmployeePage({
    activePage: 'dashboard',
    title: 'My Dashboard',
    breadcrumbs: [{ label: 'Dashboard' }],
    onSearch: (val) => {
        searchQuery = val;
        renderDashboard();
    },
    renderContent: (ctx) => {
        pageContext = ctx;
        renderDashboard();
    },
});
