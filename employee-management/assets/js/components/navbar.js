import { STORAGE_KEYS } from '../config/config.js';
import { getAllActivities, getEmployeeActivities } from '../services/activity.service.js';
import { formatRelativeTime } from '../utils/formatters.js';
import { escapeHtml, getInitials } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { readCollection } from '../utils/storage.js';
import { renderGlobalSearch } from './search.js';

// Renders the shared administration or employee topbar and its controls.
export function renderNavbar({
    title = 'Dashboard',
    breadcrumbs = [],
    portal = 'admin',
    searchView = 'dashboard',
    searchValue = '',
    settings,
    user,
    employee = null,
}) {
    const isEmployeePortal = portal === 'employee';
    const isDark = settings?.theme === 'dark';
    const isCollapsed = Boolean(settings?.sidebarCollapsed);

    const employeeFullName = employee ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : '';
    const displayName = isEmployeePortal
        ? (employeeFullName || user?.name || 'Employee')
        : (settings?.adminProfile?.displayName || user?.name || 'Administrator');
    const profilePhoto = isEmployeePortal
        ? (employee?.photo || '')
        : (settings?.adminProfile?.photo || '');
    const roleLabel = isEmployeePortal
        ? (employee?.jobTitle || 'Employee')
        : (settings?.adminProfile?.title || 'Administrator');

    const rootCrumbLabel = isEmployeePortal ? 'Employee' : 'Admin';
    const rootCrumbHref = isEmployeePortal ? 'index.html' : 'dashboard.html';

    let notifCount = 0;
    let notifHeaderRight = '<span class="text-xs text-slate-400">All caught up</span>';
    let recentActivities = [];

    if (isEmployeePortal) {
        if (employee) {
            const ownLeaves = readCollection(STORAGE_KEYS.LEAVES).filter((l) => l.employeeId === employee.id);
            const reviewedCount = ownLeaves.filter((l) => l.status === 'Approved' || l.status === 'Rejected').length;
            const pendingCount = ownLeaves.filter((l) => l.status === 'Pending').length;
            notifCount = pendingCount;
            if (pendingCount > 0) {
                notifHeaderRight = `<a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${pendingCount} pending</a>`;
            } else if (reviewedCount > 0) {
                notifHeaderRight = `<a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${reviewedCount} reviewed</a>`;
            }
            recentActivities = getEmployeeActivities(employee).slice(0, 5);
        }
    } else {
        const pendingLeaves = readCollection(STORAGE_KEYS.LEAVES).filter((l) => l.status === 'Pending');
        notifCount = pendingLeaves.length;
        if (notifCount > 0) {
            notifHeaderRight = `<a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${notifCount} pending leave${notifCount > 1 ? 's' : ''}</a>`;
        }
        recentActivities = getAllActivities().slice(0, 5);
    }

    const breadcrumbHtml = breadcrumbs.length
        ? `<nav class="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex dark:text-slate-400" aria-label="Breadcrumb">
            <a href="${escapeHtml(rootCrumbHref)}" class="hover:text-slate-900 dark:hover:text-slate-200">${escapeHtml(rootCrumbLabel)}</a>
            ${breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return `
                    ${icon('chevron-right', 'h-3.5 w-3.5 text-slate-400')}
                    ${crumb.href && !isLast
                        ? `<a href="${escapeHtml(crumb.href)}" class="hover:text-slate-900 dark:hover:text-slate-200">${escapeHtml(crumb.label)}</a>`
                        : `<span class="font-medium text-slate-700 dark:text-slate-200">${escapeHtml(crumb.label)}</span>`
                    }
                `;
            }).join('')}
        </nav>`
        : '';

    const searchHtml = renderGlobalSearch({ view: searchView, value: searchValue });

    const avatarHtml = profilePhoto
        ? `<img src="${escapeHtml(profilePhoto)}" alt="${escapeHtml(displayName)}" class="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700">`
        : `<span class="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">${escapeHtml(getInitials(displayName))}</span>`;

    return `
        <header class="admin-navbar sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
            <div class="flex min-w-0 items-center gap-3">
                <button type="button" id="sidebar-mobile-open"
                        class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label="Open navigation">
                    ${icon('menu', 'h-4 w-4')}
                </button>
                <button type="button" id="sidebar-collapse-btn"
                        class="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        title="${isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}"
                        aria-label="${isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}">
                    ${icon(isCollapsed ? 'panel-left-open' : 'panel-left-close', 'h-4 w-4')}
                </button>
                <div class="min-w-0">
                    ${breadcrumbHtml}
                    <h1 class="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">${escapeHtml(title)}</h1>
                </div>
            </div>

            <div class="flex items-center gap-2 sm:gap-2.5">
                ${searchHtml}

                <button type="button" id="theme-toggle-btn"
                        class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        title="${isDark ? 'Switch to light mode' : 'Switch to dark mode'}"
                        aria-label="${isDark ? 'Switch to light mode' : 'Switch to dark mode'}">
                    ${icon(isDark ? 'sun' : 'moon', 'h-4 w-4')}
                </button>

                <div class="relative" id="notifications-dropdown-wrap">
                    <button type="button" id="notifications-toggle-btn"
                            class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-haspopup="true" aria-expanded="false" aria-label="Notifications">
                        ${icon('bell', 'h-4 w-4')}
                        ${notifCount > 0 ? `<span class="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold tabular-nums text-white">${notifCount}</span>` : ''}
                    </button>
                    <div id="notifications-menu" class="hidden absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                            <span class="text-xs font-semibold text-slate-900 dark:text-slate-100">Notifications</span>
                            ${notifHeaderRight}
                        </div>
                        <div class="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                            ${recentActivities.length ? recentActivities.map((act) => `
                                <div class="px-4 py-3">
                                    <div class="flex items-center justify-between gap-2">
                                        <p class="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(act.title)}</p>
                                        <span class="shrink-0 text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(act.timestamp))}</span>
                                    </div>
                                    <p class="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(act.description)}</p>
                                </div>
                            `).join('') : '<p class="px-4 py-6 text-center text-xs text-slate-400">No recent notifications.</p>'}
                        </div>
                    </div>
                </div>

                <div class="relative" id="profile-dropdown-wrap">
                    <button type="button" id="profile-toggle-btn"
                            class="flex items-center gap-2 rounded-xl border border-slate-200 py-1 pl-1 pr-2.5 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                            aria-haspopup="true" aria-expanded="false">
                        ${avatarHtml}
                        <span class="hidden text-left sm:block">
                            <span class="block max-w-[120px] truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(displayName)}</span>
                            <span class="block max-w-[120px] truncate text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(roleLabel)}</span>
                        </span>
                        ${icon('chevron-down', 'hidden h-3.5 w-3.5 text-slate-400 sm:block')}
                    </button>
                    <div id="profile-menu" class="hidden absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <div class="border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(displayName)}</p>
                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(user?.email || '')}</p>
                        </div>
                        <a href="settings.html#profile" class="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                            ${icon('settings', 'h-3.5 w-3.5 text-slate-400')}
                            <span>Profile &amp; Settings</span>
                        </a>
                        <button type="button" data-action="logout" class="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40">
                            ${icon('log-out', 'h-3.5 w-3.5')}
                            <span>Log out</span>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    `;
}
