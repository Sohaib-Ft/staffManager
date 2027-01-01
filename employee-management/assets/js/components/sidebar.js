import { ADMIN_NAV_ITEMS, EMPLOYEE_NAV_ITEMS, STORAGE_KEYS } from '../config/config.js';
import { t } from '../i18n/index.js';
import { escapeHtml, getInitials } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { readCollection } from '../utils/storage.js';

// Construit la barre latérale adaptée au rôle, aux préférences et à la page active.
export function renderSidebar({
    activePage = 'dashboard',
    portal = 'admin',
    settings,
    user,
    employee = null,
}) {
    const isEmployeePortal = portal === 'employee';
    const navItems = isEmployeePortal ? EMPLOYEE_NAV_ITEMS : ADMIN_NAV_ITEMS;
    const homeHref = isEmployeePortal ? 'index.html' : 'dashboard.html';
    const profileHref = 'settings.html#profile';
    const sectionTitle = isEmployeePortal ? t('nav.selfService') : t('nav.administration');

    const pendingLeavesCount = isEmployeePortal
        ? (employee
            ? readCollection(STORAGE_KEYS.LEAVES).filter(
                // Compte les demandes en attente appartenant à cet employé.
                (l) => l.employeeId === employee.id && l.status === 'Pending').length
            : 0)
        : readCollection(STORAGE_KEYS.LEAVES).filter(
            // Compte toutes les demandes de congé encore en attente.
            (l) => l.status === 'Pending').length;

    const employeeFullName = employee ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : '';
    const displayName = isEmployeePortal
        ? (employeeFullName || user?.name || t('nav.employee'))
        : (settings?.adminProfile?.displayName || user?.name || t('nav.admin'));
    const secondaryLine = isEmployeePortal
        ? (employee?.jobTitle || user?.email || t('nav.employee'))
        : (user?.email || t('nav.admin'));
    const profilePhoto = isEmployeePortal
        ? (employee?.photo || '')
        : (settings?.adminProfile?.photo || '');

    const appName = settings?.appName || t('app.name');
    const companyName = settings?.companyName || t('app.defaultCompany');
    const logoUrl = settings?.companyLogo || '';

    const brandMark = logoUrl
        ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(appName)}" class="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
           <span style="display:none" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">${icon('brand-logo', 'h-5 w-5')}</span>`
        : `<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">${icon('brand-logo', 'h-5 w-5')}</span>`;

    const avatarMark = profilePhoto
        ? `<img src="${escapeHtml(profilePhoto)}" alt="${escapeHtml(displayName)}" class="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700">`
        : `<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:ring-blue-800/60">${escapeHtml(getInitials(displayName))}</span>`;

    const navLinksHtml = navItems.map(
        // Construit un lien de navigation et son évenxtuel badge de demandes en attente.
        (item) => {
        const isActive = item.id === activePage;
        const label = t(item.labelKey || `nav.${item.id}`, { defaultValue: item.label });
        const badge = item.id === 'leaves' && pendingLeavesCount > 0
            ? `<span class="sidebar-badge ms-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">${pendingLeavesCount}</span>`
            : '';

        const linkClasses = isActive
            ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300'
            : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100';

        return `
            <a href="${escapeHtml(item.href)}"
               title="${escapeHtml(label)}"
               class="sidebar-nav-link group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${linkClasses}"
               ${isActive ? 'aria-current="page"' : ''}>
                <span class="shrink-0 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'}">
                    ${icon(item.icon, 'h-[18px] w-[18px]')}
                </span>
                <span class="sidebar-label truncate">${escapeHtml(label)}</span>
                ${badge}
            </a>
        `;
    }).join('');

    return `
        <div id="sidebar-backdrop" class="fixed inset-0 z-30 hidden bg-slate-950/50 backdrop-blur-[1px] lg:hidden"></div>
        <aside id="admin-sidebar"
               class="admin-sidebar is-mobile-closed fixed inset-y-0 z-40 flex w-[260px] flex-col border-e border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900"
               aria-label="${escapeHtml(t('nav.administration'))}">
            <div class="sidebar-brand-wrap flex h-16 items-center justify-between gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
                <a href="${escapeHtml(homeHref)}" class="flex min-w-0 items-center gap-3">
                    ${brandMark}
                    <div class="sidebar-brand-text min-w-0">
                        <p class="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">${escapeHtml(appName)}</p>
                        <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(companyName)}</p>
                    </div>
                </a>
                <button type="button" id="sidebar-mobile-close" class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label="${escapeHtml(t('navbar.closeNav'))}">
                    ${icon('x', 'h-4 w-4')}
                </button>
            </div>

            <div class="flex-1 overflow-y-auto px-3 py-4">
                <p class="sidebar-section-title mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(sectionTitle)}</p>
                <nav class="space-y-1">
                    ${navLinksHtml}
                </nav>
            </div>

            <div class="border-t border-slate-200 p-3 dark:border-slate-800">
                <a href="${escapeHtml(profileHref)}" class="sidebar-footer-user flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800/60" title="${escapeHtml(isEmployeePortal ? t('nav.employeeProfileTooltip') : t('nav.adminProfileTooltip'))}">
                    ${avatarMark}
                    <div class="sidebar-user-meta min-w-0 flex-1">
                        <p class="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(displayName)}</p>
                        <p class="truncate text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(secondaryLine)}</p>
                    </div>
                </a>
                <button type="button" data-action="logout"
                        title="${escapeHtml(t('nav.logout'))}"
                        class="sidebar-nav-link mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40">
                    ${icon('log-out', 'h-[18px] w-[18px] shrink-0 rtl-flip')}
                    <span class="sidebar-label">${escapeHtml(t('nav.logout'))}</span>
                </button>
            </div>
        </aside>
    `;
}
