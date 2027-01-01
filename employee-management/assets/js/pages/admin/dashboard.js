import { renderBarChart, renderDonutChart, renderHorizontalBars } from '../../components/charts.js';
import { initAdminPage } from '../../components/layout.js';
import { approveLeaveWithConflictPrompt } from '../../components/leave-approval.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { getIntlLocale, t, translateLeaveType, translateStatus } from '../../i18n/index.js';
import { getAllActivities } from '../../services/activity.service.js';
import { getAllAttendance, getDailyAttendanceSummary } from '../../services/attendance.service.js';
import { getDepartmentsWithCounts } from '../../services/department.service.js';
import { getEmployeesEnriched } from '../../services/employee.service.js';
import { getLeavesEnriched, getLeaveStatistics, reviewLeaveRequest } from '../../services/leave.service.js';
import { formatDate, formatNumber, formatRelativeTime, renderStatusBadge } from '../../utils/formatters.js';
import { escapeHtml, getTodayISO, renderAvatar } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { animateCounter } from '../../utils/skeleton.js';

let pageContext = null;
let hasAnimatedDashboard = false;

// Prépare le nombre de recrutements par mois sur les six derniers mois.
function buildMonthlyRecruitmentSeries(employees) {
    const now = new Date();
    const locale = getIntlLocale();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const shortLabel = new Intl.DateTimeFormat(locale, { month: 'short' }).format(dt);
        const label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dt);
        months.push({
            key,
            label,
            shortLabel,
            value: employees.filter(
                /* Compte les employés embauchés pendant le mois concerné. */
                (e) => String(e.hireDate || '').startsWith(key)).length,
            color: '#2563eb',
        });
    }
    return months;
}

// Construit une carte d'indicateur avec une valeur éventuellement animée.
function renderKpiCard({ label, value, subtext, iconName, accentClass, animate = false }) {
    const displayValue = typeof value === 'number' ? formatNumber(value) : String(value);
    return `
        <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-start justify-between gap-2">
                <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(label)}</p>
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accentClass}">
                    ${icon(iconName, 'h-4 w-4')}
                </span>
            </div>
            <p class="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100" ${animate ? `data-kpi-counter="${escapeHtml(String(value))}"` : ''}>${animate ? '0' : escapeHtml(displayValue)}</p>
            ${subtext ? `<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(subtext)}</p>` : ''}
        </article>
    `;
}

// Affiche l'accueil, les indicateurs, les graphiques et les activités du tableau de bord.
function renderDashboard() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const shouldAnimate = !hasAnimatedDashboard;
    const today = getTodayISO();
    const employees = getEmployeesEnriched();
    const departments = getDepartmentsWithCounts();
    const allAttendance = getAllAttendance();
    const todaySummary = getDailyAttendanceSummary(today);
    const leaves = getLeavesEnriched();
    const leaveStats = getLeaveStatistics();
    const activities = getAllActivities();

    const activeEmployees = employees.filter(
        /* Compte les employés actuellement actifs. */
        (e) => e.status === 'Active').length;
    const inactiveEmployees = employees.filter(
        /* Compte les employés inactifs ou dont le contrat est terminé. */
        (e) => e.status === 'Inactive' || e.status === 'Terminated').length;
    const presentToday = todaySummary.Present + todaySummary.Late + todaySummary['Half-day'];
    const absentToday = todaySummary.Absent;
    const pendingLeaves = leaves.filter(
        /* Garde les demandes de congé qui attendent une décision. */
        (l) => l.status === 'Pending');
    const recentEmployees = [...employees]
        .sort(
            /* Classe les employés du plus récent au plus ancien recrutement. */
            (a, b) => String(b.hireDate || '').localeCompare(String(a.hireDate || '')))
        .slice(0, 5);

    const displayName = pageContext?.settings?.adminProfile?.displayName || pageContext?.user?.name || t('nav.admin');

    content.innerHTML = `
        <div class="space-y-6">
            <!-- Header & Quick Actions -->
            <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">👋 ${escapeHtml(t('adminDashboard.welcome', { name: displayName }))}</h2>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <a href="employees.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">
                        ${icon('user-plus', 'h-3.5 w-3.5')}
                        <span>${escapeHtml(t('adminDashboard.addEmployee'))}</span>
                    </a>
                    <a href="attendance.html?action=new" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('clock', 'h-3.5 w-3.5 text-blue-600 dark:text-blue-400')}
                        <span>${escapeHtml(t('adminDashboard.recordAttendance'))}</span>
                    </a>
                    <a href="leaves.html?status=Pending" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('calendar-days', 'h-3.5 w-3.5 text-amber-600 dark:text-amber-400')}
                        <span>${escapeHtml(t('adminDashboard.reviewLeaves'))}</span>
                    </a>
                    <a href="reports.html" class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        ${icon('bar-chart-3', 'h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400')}
                        <span>${escapeHtml(t('adminDashboard.viewReports'))}</span>
                    </a>
                </div>
            </div>

            <!-- 7 Required KPI Cards -->
            <section class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.totalEmployees'),
                    value: employees.length,
                    subtext: t('adminDashboard.kpis.allPersonnel'),
                    iconName: 'users',
                    accentClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.activeEmployees'),
                    value: activeEmployees,
                    subtext: employees.length
                        ? t('adminDashboard.kpis.percentOfTotal', { pct: Math.round((activeEmployees / employees.length) * 100) })
                        : t('adminDashboard.kpis.noData'),
                    iconName: 'user-check',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.inactiveEmployees'),
                    value: inactiveEmployees,
                    subtext: t('adminDashboard.kpis.inactiveOrExited'),
                    iconName: 'user-x',
                    accentClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.totalDepartments'),
                    value: departments.length,
                    subtext: t('adminDashboard.kpis.activeCount', { count: departments.filter(
                        /* Compte les départements au statut actif. */
                        (d) => d.status === 'Active').length }),
                    iconName: 'building-2',
                    accentClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.presentToday'),
                    value: presentToday,
                    subtext: t('adminDashboard.kpis.lateHalfDaySub', { late: todaySummary.Late, halfDay: todaySummary['Half-day'] }),
                    iconName: 'check-circle-2',
                    accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.absentToday'),
                    value: absentToday,
                    subtext: t('adminDashboard.kpis.checkedToday', { count: todaySummary.totalRecorded }),
                    iconName: 'alert-circle',
                    accentClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                    animate: shouldAnimate,
                })}
                ${renderKpiCard({
                    label: t('adminDashboard.kpis.pendingLeaves'),
                    value: leaveStats.pending,
                    subtext: t('adminDashboard.kpis.approvedTotalSub', { days: leaveStats.totalApprovedDays }),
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
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.charts.employeesByDept'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('adminDashboard.charts.employeesByDeptSub'))}</p>
                        </div>
                        <a href="departments.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.charts.manage'))}</a>
                    </div>
                    <div id="chart-dept-dist"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.charts.attendanceStats'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('adminDashboard.charts.attendanceStatsSub', { count: allAttendance.length }))}</p>
                        </div>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.charts.viewLog'))}</a>
                    </div>
                    <div id="chart-attendance-stats"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.charts.monthlyRecruitment'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('adminDashboard.charts.monthlyRecruitmentSub'))}</p>
                        </div>
                        <a href="employees.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.charts.directory'))}</a>
                    </div>
                    <div id="chart-recruitment"></div>
                </div>

                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.charts.leaveStats'))}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('adminDashboard.charts.leaveStatsSub', { approved: leaveStats.approved, pending: leaveStats.pending, rejected: leaveStats.rejected }))}</p>
                        </div>
                        <a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.charts.allLeaves'))}</a>
                    </div>
                    <div id="chart-leave-stats"></div>
                </div>
            </section>

            <!-- Operational Panels -->
            <section class="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <!-- Pending Leave Requests -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.panels.pendingLeaveRequests', { count: pendingLeaves.length }))}</h3>
                        <a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.panels.reviewAll'))}</a>
                    </div>
                    ${pendingLeaves.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${pendingLeaves.slice(0, 4).map(
                                /* Affiche un congé en attente avec ses boutons d'action. */
                                (lv) => `
                                <div class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div class="flex min-w-0 items-center gap-3">
                                        ${renderAvatar({ firstName: lv.firstName, lastName: lv.lastName, photo: lv.employeePhoto }, 'h-9 w-9 text-xs')}
                                        <div class="min-w-0">
                                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(lv.employeeName)}</p>
                                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(translateLeaveType(lv.leaveType))} · ${formatDate(lv.startDate)} – ${formatDate(lv.endDate)} (${escapeHtml(t('common.dayShort', { count: lv.days }))})</p>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" data-dash-approve="${escapeHtml(lv.id)}" class="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300">${escapeHtml(t('adminDashboard.panels.approve'))}</button>
                                        <button type="button" data-dash-reject="${escapeHtml(lv.id)}" class="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300">${escapeHtml(t('adminDashboard.panels.reject'))}</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : `<p class="py-8 text-center text-xs text-slate-400">${escapeHtml(t('adminDashboard.panels.noPendingLeaves'))}</p>`}
                </div>

                <!-- Today's Attendance Overview -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.panels.todaysOverview'))}</h3>
                        <a href="attendance.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.panels.openLog'))}</a>
                    </div>
                    <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <div class="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                            <p class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">${escapeHtml(translateStatus('Present'))}</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-200">${formatNumber(todaySummary.Present)}</p>
                        </div>
                        <div class="rounded-xl bg-amber-50/70 p-3 dark:bg-amber-950/30">
                            <p class="text-[11px] font-medium text-amber-700 dark:text-amber-300">${escapeHtml(translateStatus('Late'))}</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-amber-800 dark:text-amber-200">${formatNumber(todaySummary.Late)}</p>
                        </div>
                        <div class="rounded-xl bg-blue-50/70 p-3 dark:bg-blue-950/30">
                            <p class="text-[11px] font-medium text-blue-700 dark:text-blue-300">${escapeHtml(translateStatus('Half-day'))}</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-blue-800 dark:text-blue-200">${formatNumber(todaySummary['Half-day'])}</p>
                        </div>
                        <div class="rounded-xl bg-indigo-50/70 p-3 dark:bg-indigo-950/30">
                            <p class="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">${escapeHtml(translateStatus('On Leave'))}</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-indigo-800 dark:text-indigo-200">${formatNumber(todaySummary['On Leave'])}</p>
                        </div>
                        <div class="col-span-2 rounded-xl bg-rose-50/70 p-3 sm:col-span-1 dark:bg-rose-950/30">
                            <p class="text-[11px] font-medium text-rose-700 dark:text-rose-300">${escapeHtml(translateStatus('Absent'))}</p>
                            <p class="mt-1 text-lg font-bold tabular-nums text-rose-800 dark:text-rose-200">${formatNumber(todaySummary.Absent)}</p>
                        </div>
                    </div>
                    <div class="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                        ${todaySummary.totalRecorded > 0
                            ? `<div class="flex items-center justify-between"><span>${escapeHtml(t('adminDashboard.panels.coverageToday', { recorded: todaySummary.totalRecorded, active: activeEmployees }))}</span><strong class="tabular-nums">${activeEmployees ? Math.round((todaySummary.totalRecorded / activeEmployees) * 100) : 0}%</strong></div>`
                            : `<p class="text-center text-slate-400">${escapeHtml(t('adminDashboard.panels.noAttToday'))}</p>`}
                    </div>
                </div>

                <!-- Recent Employees -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.panels.recentEmployees'))}</h3>
                        <a href="employees.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('adminDashboard.panels.allEmployees'))}</a>
                    </div>
                    ${recentEmployees.length ? `
                        <div class="divide-y divide-slate-100 dark:divide-slate-800">
                            ${recentEmployees.map(
                                /* Affiche un employé récemment recruté et son profil. */
                                (emp) => `
                                <a href="employee-details.html?id=${encodeURIComponent(emp.id)}" class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:opacity-85">
                                    <div class="flex min-w-0 items-center gap-3">
                                        ${renderAvatar(emp, 'h-8 w-8 text-xs')}
                                        <div class="min-w-0">
                                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(emp.fullName)}</p>
                                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(emp.jobTitle)} · ${escapeHtml(emp.departmentName)}</p>
                                        </div>
                                    </div>
                                    <div class="text-end">
                                        ${renderStatusBadge(emp.status)}
                                        <p class="mt-0.5 tabular-nums text-[10px] text-slate-400">${formatDate(emp.hireDate)}</p>
                                    </div>
                                </a>
                            `).join('')}
                        </div>
                    ` : `<p class="py-8 text-center text-xs text-slate-400">${escapeHtml(t('adminDashboard.panels.noEmployeesLocal'))}</p>`}
                </div>

                <!-- Recent Activities -->
                <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div class="mb-4 flex items-center justify-between">
                        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('adminDashboard.panels.recentActivities'))}</h3>
                        <span class="text-[11px] text-slate-400">${escapeHtml(t('adminDashboard.panels.activityLog'))}</span>
                    </div>
                    ${activities.length ? `
                        <div class="space-y-3">
                            ${activities.slice(0, 6).map(
                                /* Affiche une activité récente avec sa date et son type. */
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
                    ` : `<p class="py-8 text-center text-xs text-slate-400">${escapeHtml(t('adminDashboard.panels.noActivitiesYet'))}</p>`}
                </div>
            </section>
        </div>
    `;

    // Animate KPI counters once when the dashboard loads for the first time.
    if (shouldAnimate) {
        content.querySelectorAll('[data-kpi-counter]').forEach(
            // Anime chaque compteur d'indicateur du tableau de bord.
            (el) => {
            animateCounter(el, el.getAttribute('data-kpi-counter'), { duration: 1000 });
        });
        hasAnimatedDashboard = true;
    }

    // Render all 4 charts dynamically.
    renderDonutChart(
        document.getElementById('chart-dept-dist'),
        departments.map(
            /* Convertit un département au format attendu par le graphique. */
            (d) => ({ label: d.name, value: d.employeeCount })),
        { centerLabel: t('adminDashboard.charts.employeesCenter'), emptyMessage: t('adminDashboard.charts.emptyDept'), animate: shouldAnimate }
    );

    renderDonutChart(
        document.getElementById('chart-attendance-stats'),
        [
            { label: translateStatus('Present'), value: allAttendance.filter(
                /* Compte les pointages avec le statut présent. */
                (r) => r.status === 'Present').length, color: '#10b981' },
            { label: translateStatus('Late'), value: allAttendance.filter(
                /* Compte les pointages avec le statut en retard. */
                (r) => r.status === 'Late').length, color: '#f59e0b' },
            { label: translateStatus('Half-day'), value: allAttendance.filter(
                /* Compte les pointages correspondant à une demi-journée. */
                (r) => r.status === 'Half-day').length, color: '#3b82f6' },
            { label: translateStatus('On Leave'), value: allAttendance.filter(
                /* Compte les pointages indiquant un congé. */
                (r) => r.status === 'On Leave').length, color: '#6366f1' },
            { label: translateStatus('Absent'), value: allAttendance.filter(
                /* Compte les pointages indiquant une absence. */
                (r) => r.status === 'Absent').length, color: '#ef4444' },
        ],
        { centerLabel: t('adminDashboard.charts.recordsCenter'), emptyMessage: t('adminDashboard.charts.emptyAtt'), animate: shouldAnimate }
    );

    renderBarChart(
        document.getElementById('chart-recruitment'),
        buildMonthlyRecruitmentSeries(employees),
        { emptyMessage: t('adminDashboard.charts.emptyRecruitment'), valueSuffix: t('adminDashboard.charts.hireSuffix'), animate: shouldAnimate }
    );

    renderHorizontalBars(
        document.getElementById('chart-leave-stats'),
        Object.entries(leaveStats.byType).map(
            /* Traduit chaque type de congé pour l'afficher dans le graphique. */
            ([type, value]) => ({ label: translateLeaveType(type), value })),
        { emptyMessage: t('adminDashboard.charts.emptyLeaves'), animate: shouldAnimate }
    );

    // Quick approve/reject actions on dashboard
    const reviewer = pageContext?.settings?.adminProfile?.displayName || pageContext?.user?.name || 'Administrator';
    const pendingLeaveMap = new Map(pendingLeaves.map(
        /* Associe chaque identifiant de congé à sa demande. */
        (l) => [l.id, l]));

    content.querySelectorAll('[data-dash-approve]').forEach(
        // Relie chaque bouton d'approbation à la demande correspondante.
        (btn) => {
        btn.addEventListener('click',
            // Ouvre la résolution de conflit puis actualise le tableau de bord.
            () => {
            const lv = pendingLeaveMap.get(btn.getAttribute('data-dash-approve'));
            if (!lv) return;
            approveLeaveWithConflictPrompt({
                leave: lv,
                reviewerName: reviewer,
                onSuccess:
                    // Rafraîchit la navigation et les indicateurs après l'approbation.
                    () => {
                    pageContext?.refreshShell?.();
                    renderDashboard();
                },
            });
        });
    });

    content.querySelectorAll('[data-dash-reject]').forEach(
        // Relie chaque bouton de refus à la demande correspondante.
        (btn) => {
        btn.addEventListener('click',
            // Refuse le congé puis actualise les indicateurs affichés.
            () => {
            try {
                const id = btn.getAttribute('data-dash-reject');
                reviewLeaveRequest(id, 'Rejected', '', reviewer);
                toastSuccess(t('adminDashboard.panels.leaveRejected', { id }));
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
    titleKey: 'nav.dashboard',
    breadcrumbs: [{ labelKey: 'nav.dashboard' }],
    renderContent:
        // Mémorise le contexte de page et affiche le tableau de bord.
        (ctx) => {
        pageContext = ctx;
        renderDashboard();
    },
});
