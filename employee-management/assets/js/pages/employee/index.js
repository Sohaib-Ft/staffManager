import { renderBarChart, renderDonutChart } from '../../components/charts.js';
import { initEmployeePage } from '../../components/layout.js';
import { getIntlLocale, t, translateLeaveType, translateStatus } from '../../i18n/index.js';
import { getEmployeeActivities } from '../../services/activity.service.js';
import { getEmployeeAttendance, getEmployeeAttendanceSummary } from '../../services/attendance.service.js';
import { getEmployeeWithDepartment } from '../../services/employee.service.js';
import { getEmployeeLeaves, getEmployeeLeaveStatistics } from '../../services/leave.service.js';
import { formatDate, formatHours, formatNumber, formatRelativeTime, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, normalizeSearchText, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { animateCounter } from '../../utils/skeleton.js';

let pageContext = null;
let hasAnimated = false;
let searchQuery = new URLSearchParams(window.location.search).get('q')?.trim() || '';

// Calcule les heures travaillées pour chacun des six derniers mois.
function buildMonthlyAttendanceSeries(records) {
    const now = new Date();
    const locale = getIntlLocale();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const shortLabel = new Intl.DateTimeFormat(locale, { month: 'short' }).format(dt);
        const label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dt);
        const monthHours = records
            .filter(
                /* Garde les pointages enregistrés pendant le mois concerné. */
                (r) => String(r.date || '').startsWith(key))
            .reduce(
                /* Additionne les heures travaillées durant ce mois. */
                (sum, r) => sum + (Number(r.workingHours) || 0), 0);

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

// Construit une carte d'indicateur personnel avec une valeur éventuellement animée.
function renderKpiCard({ label, value, subtext, iconName, accentClass, animate = false }) {
    const displayVal = typeof value === 'number' ? formatNumber(value) : String(value);
    return `
        <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-start justify-between gap-2">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(label)}</p>
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accentClass}">
                    ${icon(iconName, 'h-4 w-4')}
                </span>
            </div>
            <p class="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100" ${animate ? `data-kpi-counter="${escapeHtml(String(value))}"` : ''}>${animate ? '0' : escapeHtml(displayVal)}</p>
            ${subtext ? `<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(subtext)}</p>` : ''}
        </article>
    `;
}

// Affiche les indicateurs, graphiques et activités du tableau de bord employé.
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
        ? ownLeaves.filter(
            /* Garde les congés dont les informations correspondent à la recherche. */
            (l) => normalizeSearchText(`${l.id} ${l.leaveType} ${translateLeaveType(l.leaveType)} ${l.status} ${translateStatus(l.status)} ${l.startDate} ${l.reason}`).includes(q))
        : ownLeaves;
    const visibleActivities = q
        ? ownActivities.filter(
            /* Garde les activités dont le titre, le détail ou le module correspond. */
            (a) => normalizeSearchText(`${a.title} ${a.description} ${a.module}`).includes(q))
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
                                <h2 class="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.welcome', { name: employee.fullName }))}</h2>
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
                            <span>${escapeHtml(t('employeePortal.dashboard.viewAttendance'))}</span>
                        </a>
                        <a href="leaves.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                            ${icon('plus', 'h-3.5 w-3.5')}
                            <span>${escapeHtml(t('employeePortal.dashboard.submitLeave'))}</span>
                        </a>
                        <a href="reports.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('bar-chart-3', 'h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400')}
                            <span>${escapeHtml(t('employeePortal.dashboard.viewReports'))}</span>
                        </a>
                        <a href="settings.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            ${icon('settings', 'h-3.5 w-3.5 text-slate-500')}
                            <span>${escapeHtml(t('employeePortal.dashboard.openSettings'))}</span>
                        </a>
                    </div>
                </div>
            </section>

            <!-- Personal attendance and leave KPIs -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-7">
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.presentDays'),
                    value: attSummary.Present,
                    subtext: t('employeePortal.dashboard.kpis.halfDaySub', { count: attSummary['Half-day'] }),
                    iconName: 'check-circle-2',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.absentDays'),
                    value: attSummary.Absent,
                    subtext: t('employeePortal.dashboard.kpis.totalLogsSub', { count: attSummary.totalRecords }),
                    iconName: 'alert-circle',
                    accentClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.lateArrivals'),
                    value: attSummary.Late,
                    subtext: t('employeePortal.dashboard.kpis.lateSub'),
                    iconName: 'clock',
                    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.workingHours'),
                    value: formatHours(attSummary.totalHours),
                    iconName: 'activity',
                    accentClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.averageHours'),
                    value: formatHours(attSummary.averageHours),
                    iconName: 'clock',
                    accentClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.pendingLeaves'),
                    value: leaveStats.pending,
                    subtext: t('employeePortal.dashboard.kpis.totalSubmittedSub', { count: leaveStats.total }),
                    iconName: 'calendar-days',
                    accentClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('employeePortal.dashboard.kpis.approvedLeaves'),
                    value: leaveStats.approved,
                    subtext: t('employeePortal.dashboard.kpis.approvedDaysSub', { count: leaveStats.totalApprovedDays }),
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
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.charts.monthlyOverview'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.dashboard.charts.monthlyOverviewSub'))}</p>
                        </div>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employeePortal.dashboard.charts.details'))}</a>
                    </div>
                    <div id="emp-chart-monthly"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.charts.attStatus'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.dashboard.charts.attStatusSub', { count: ownAttendance.length }))}</p>
                        </div>
                        <a href="reports.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employeePortal.dashboard.charts.report'))}</a>
                    </div>
                    <div id="emp-chart-att-status"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.charts.leavesByStatus'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.dashboard.charts.leavesByStatusSub', { approved: leaveStats.approved, pending: leaveStats.pending, rejected: leaveStats.rejected }))}</p>
                        </div>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employeePortal.dashboard.charts.manage'))}</a>
                    </div>
                    <div id="emp-chart-leaves"></div>
                </div>
            </section>

            <!-- Personal Leaves & Recent Activity -->
            <section class="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.panels.recentLeaves', { count: visibleLeaves.length }))}</h3>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('employeePortal.dashboard.panels.viewAll'))}</a>
                    </div>
                    ${visibleLeaves.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${visibleLeaves.slice(0, 5).map(
                                /* Affiche une demande récente avec ses dates et son statut. */
                                (lv) => `
                                <div class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div class="min-w-0">
                                        <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(translateLeaveType(lv.leaveType))} <span class="font-mono text-[11px] font-normal text-slate-400">(${escapeHtml(lv.id)})</span></p>
                                        <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${formatDate(lv.startDate)} – ${formatDate(lv.endDate)} · ${escapeHtml(t(lv.days > 1 ? 'common.dayMany' : 'common.dayOne', { count: lv.days }))}</p>
                                    </div>
                                    ${renderStatusBadge(lv.status)}
                                </div>
                            `).join('')}
                        </div>
                    ` : `<p class="py-8 text-center text-xs text-slate-400">${escapeHtml(t('employeePortal.dashboard.panels.noLeaves'))}</p>`}
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.dashboard.panels.recentActivity'))}</h3>
                        <span class="text-[11px] text-slate-400">${escapeHtml(t('employeePortal.dashboard.panels.personalLog'))}</span>
                    </div>
                    ${visibleActivities.length ? `
                        <div class="space-y-3">
                            ${visibleActivities.slice(0, 6).map(
                                /* Affiche une activité récente avec son type et sa date. */
                                (act) => `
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
                    ` : `<p class="py-8 text-center text-xs text-slate-400">${escapeHtml(t('employeePortal.dashboard.panels.noActivity'))}</p>`}
                </div>
            </section>
        </div>
    `;

    if (shouldAnimate) {
        content.querySelectorAll('[data-kpi-counter]').forEach(
            // Anime chaque compteur d'indicateur du tableau de bord.
            (el) => {
            animateCounter(el, el.getAttribute('data-kpi-counter'), { duration: 900 });
        });
        hasAnimated = true;
    }

    renderBarChart(
        document.getElementById('emp-chart-monthly'),
        buildMonthlyAttendanceSeries(ownAttendance),
        { emptyMessage: t('employeePortal.dashboard.charts.emptyMonthly'), valueSuffix: 'h', animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('emp-chart-att-status'),
        [
            { label: translateStatus('Present'), value: attSummary.Present, color: '#10b981' },
            { label: translateStatus('Late'), value: attSummary.Late, color: '#f59e0b' },
            { label: translateStatus('Half-day'), value: attSummary['Half-day'], color: '#3b82f6' },
            { label: translateStatus('On Leave'), value: attSummary['On Leave'] || 0, color: '#6366f1' },
            { label: translateStatus('Absent'), value: attSummary.Absent, color: '#ef4444' },
        ],
        { centerLabel: t('employeePortal.dashboard.charts.recordsCenter'), emptyMessage: t('employeePortal.dashboard.charts.emptyStatus'), animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('emp-chart-leaves'),
        [
            { label: translateStatus('Pending'), value: leaveStats.pending, color: '#f59e0b' },
            { label: translateStatus('Approved'), value: leaveStats.approved, color: '#10b981' },
            { label: translateStatus('Rejected'), value: leaveStats.rejected, color: '#ef4444' },
        ],
        { centerLabel: t('employeePortal.dashboard.charts.requestsCenter'), emptyMessage: t('employeePortal.dashboard.charts.emptyLeaves'), animate: shouldAnimate }
    );
}

initEmployeePage({
    activePage: 'dashboard',
    titleKey: 'nav.myDashboard',
    breadcrumbs: [{ labelKey: 'nav.dashboard' }],
    onSearch:
        // Met à jour la recherche personnelle puis réaffiche le tableau de bord.
        (val) => {
        searchQuery = val;
        renderDashboard();
    },
    renderContent:
        // Mémorise le contexte employé puis affiche son tableau de bord.
        (ctx) => {
        pageContext = ctx;
        renderDashboard();
    },
});
