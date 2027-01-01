import { STORAGE_KEYS } from '../config/config.js';
import { getLanguage, getLanguageMeta, LANGUAGE_OPTIONS, t } from '../i18n/index.js';
import { getAllActivities, getEmployeeActivities } from '../services/activity.service.js';
import { formatRelativeTime } from '../utils/formatters.js';
import { escapeHtml, getInitials } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { readCollection } from '../utils/storage.js';
import { renderGlobalSearch } from './search.js';

// Construit la barre supérieure et ses contrôles pour l'administration ou l'employé.
export function renderNavbar({
    title = t('nav.dashboard'),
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
    const currentLang = getLanguage();
    const langMeta = getLanguageMeta(currentLang);

    const employeeFullName = employee ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : '';
    const displayName = isEmployeePortal
        ? (employeeFullName || user?.name || t('nav.employee'))
        : (settings?.adminProfile?.displayName || user?.name || t('nav.admin'));
    const profilePhoto = isEmployeePortal
        ? (employee?.photo || '')
        : (settings?.adminProfile?.photo || '');
    const roleLabel = isEmployeePortal
        ? (employee?.jobTitle || t('nav.employee'))
        : (settings?.adminProfile?.title || t('nav.admin'));

    const rootCrumbLabel = isEmployeePortal ? t('nav.employee') : t('nav.admin');
    const rootCrumbHref = isEmployeePortal ? 'index.html' : 'dashboard.html';

    let notifCount = 0;
    let notifHeaderRight = `<span class="text-xs text-slate-400">${escapeHtml(t('navbar.allCaughtUp'))}</span>`;
    let recentActivities = [];

    if (isEmployeePortal) {
        if (employee) {
            const ownLeaves = readCollection(STORAGE_KEYS.LEAVES).filter(
                // Limite la liste des demandes aux congés de l'employé connecté.
                (l) => l.employeeId === employee.id);
            const reviewedCount = ownLeaves.filter(
                // Compte ses demandes déjà approuvées ou refusées.
                (l) => l.status === 'Approved' || l.status === 'Rejected').length;
            const pendingCount = ownLeaves.filter(
                // Compte ses demandes qui attendent encore une décision.
                (l) => l.status === 'Pending').length;
            notifCount = pendingCount;
            if (pendingCount > 0) {
                notifHeaderRight = `<a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('navbar.pendingCount', { count: pendingCount }))}</a>`;
            } else if (reviewedCount > 0) {
                notifHeaderRight = `<a href="leaves.html" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t('navbar.reviewedCount', { count: reviewedCount }))}</a>`;
            }
            recentActivities = getEmployeeActivities(employee).slice(0, 5);
        }
    } else {
        const pendingLeaves = readCollection(STORAGE_KEYS.LEAVES).filter(
            // Récupère les demandes de congé en attente pour le compteur administrateur.
            (l) => l.status === 'Pending');
        notifCount = pendingLeaves.length;
        if (notifCount > 0) {
            const key = notifCount === 1 ? 'navbar.pendingLeaveOne' : 'navbar.pendingLeaveMany';
            notifHeaderRight = `<a href="leaves.html?status=Pending" class="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">${escapeHtml(t(key, { count: notifCount }))}</a>`;
        }
        recentActivities = getAllActivities().slice(0, 5);
    }

    const breadcrumbHtml = breadcrumbs.length
        ? `<nav class="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex dark:text-slate-400" aria-label="Breadcrumb">
            <a href="${escapeHtml(rootCrumbHref)}" class="hover:text-slate-900 dark:hover:text-slate-200">${escapeHtml(rootCrumbLabel)}</a>
            ${breadcrumbs.map(
                // Construit un élément de fil d'Ariane avec lien sauf pour le dernier.
                (crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return `
                    ${icon('chevron-right', 'h-3.5 w-3.5 text-slate-400 rtl-flip')}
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
                        aria-label="${escapeHtml(t('navbar.openNav'))}">
                    ${icon('menu', 'h-4 w-4')}
                </button>
                <button type="button" id="sidebar-collapse-btn"
                        class="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        title="${escapeHtml(isCollapsed ? t('navbar.expandSidebar') : t('navbar.collapseSidebar'))}"
                        aria-label="${escapeHtml(isCollapsed ? t('navbar.expandSidebar') : t('navbar.collapseSidebar'))}">
                    ${icon(isCollapsed ? 'panel-left-open' : 'panel-left-close', 'h-4 w-4 rtl-flip')}
                </button>
                <div class="min-w-0">
                    ${breadcrumbHtml}
                    <h1 class="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">${escapeHtml(title)}</h1>
                </div>
            </div>

            <div class="flex items-center gap-2 sm:gap-2.5">
                ${searchHtml}

                <div class="relative" id="language-dropdown-wrap">
                    <button type="button" id="language-toggle-btn"
                            class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            title="${escapeHtml(t('languages.select'))}"
                            aria-haspopup="true" aria-expanded="false" aria-label="${escapeHtml(t('languages.select'))}">
                        <span class="text-sm leading-none" aria-hidden="true">${langMeta.flag}</span>
                        <span class="hidden sm:inline">${escapeHtml(langMeta.shortCode)}</span>
                        ${icon('chevron-down', 'h-3.5 w-3.5 text-slate-400')}
                    </button>
                    <div id="language-menu" class="hidden absolute end-0 mt-2 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <p class="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(t('languages.label'))}</p>
                        ${LANGUAGE_OPTIONS.map(
                            // Construit une option de langue et indique si elle est active.
                            (opt) => {
                            const selected = opt.code === currentLang;
                            return `
                                <button type="button" data-lang-choice="${escapeHtml(opt.code)}"
                                        class="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs font-medium transition-colors ${selected ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}">
                                    <span class="flex items-center gap-2">
                                        <span class="text-sm leading-none" aria-hidden="true">${opt.flag}</span>
                                        <span>${escapeHtml(opt.nativeLabel)}</span>
                                    </span>
                                    ${selected ? icon('check', 'h-3.5 w-3.5 text-blue-600 dark:text-blue-400') : ''}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <button type="button" id="theme-toggle-btn"
                        class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        title="${escapeHtml(isDark ? t('navbar.switchToLight') : t('navbar.switchToDark'))}"
                        aria-label="${escapeHtml(isDark ? t('navbar.switchToLight') : t('navbar.switchToDark'))}">
                    ${icon(isDark ? 'sun' : 'moon', 'h-4 w-4')}
                </button>

                <div class="relative" id="notifications-dropdown-wrap">
                    <button type="button" id="notifications-toggle-btn"
                            class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-haspopup="true" aria-expanded="false" aria-label="${escapeHtml(t('navbar.notifications'))}">
                        ${icon('bell', 'h-4 w-4')}
                        ${notifCount > 0 ? `<span class="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold tabular-nums text-white">${notifCount}</span>` : ''}
                    </button>
                    <div id="notifications-menu" class="hidden absolute end-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                            <span class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('navbar.notifications'))}</span>
                            ${notifHeaderRight}
                        </div>
                        <div class="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                            ${recentActivities.length ? recentActivities.map(
                                // Présente une notification récente avec sa date relative.
                                (act) => `
                                <div class="px-4 py-3">
                                    <div class="flex items-center justify-between gap-2">
                                        <p class="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">${escapeHtml(act.title)}</p>
                                        <span class="shrink-0 text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(act.timestamp))}</span>
                                    </div>
                                    <p class="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(act.description)}</p>
                                </div>
                            `).join('') : `<p class="px-4 py-6 text-center text-xs text-slate-400">${escapeHtml(t('navbar.noNotifications'))}</p>`}
                        </div>
                    </div>
                </div>

                <div class="relative" id="profile-dropdown-wrap">
                    <button type="button" id="profile-toggle-btn"
                            class="flex items-center gap-2 rounded-xl border border-slate-200 py-1 ps-1 pe-2.5 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                            aria-haspopup="true" aria-expanded="false">
                        ${avatarHtml}
                        <span class="hidden text-start sm:block">
                            <span class="block max-w-[120px] truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(displayName)}</span>
                            <span class="block max-w-[120px] truncate text-[10px] text-slate-500 dark:text-slate-400">${escapeHtml(roleLabel)}</span>
                        </span>
                        ${icon('chevron-down', 'hidden h-3.5 w-3.5 text-slate-400 sm:block')}
                    </button>
                    <div id="profile-menu" class="hidden absolute end-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <div class="border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
                            <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(displayName)}</p>
                            <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(user?.email || '')}</p>
                        </div>
                        <a href="settings.html#profile" class="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                            ${icon('settings', 'h-3.5 w-3.5 text-slate-400')}
                            <span>${escapeHtml(t('navbar.profileAndSettings'))}</span>
                        </a>
                        <button type="button" data-action="logout" class="flex w-full items-center gap-2.5 px-3.5 py-2 text-start text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40">
                            ${icon('log-out', 'h-3.5 w-3.5 rtl-flip')}
                            <span>${escapeHtml(t('nav.logout'))}</span>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    `;
}
