import { logoutAndRedirect, requireRole } from '../middleware/auth-guard.js';
import { syncAllApprovedLeavesToAttendance } from '../services/attendance.service.js';
import { getEmployeeByAuthUserId } from '../services/employee.service.js';
import { applySidebarPreference, applyTheme, getSettings, toggleSidebarCollapsed, toggleTheme } from '../services/settings.service.js';
import { ensureDemoDataSeeded } from '../utils/seed.js';
import { hideSkeleton, showSkeleton, showSkeletonError, waitForSkeleton } from '../utils/skeleton.js';
import { renderNavbar } from './navbar.js';
import { toastError } from './notification.js';
import { mountGlobalSearch } from './search.js';
import { renderSidebar } from './sidebar.js';

// Initializes a protected administration page, showing its shell immediately with skeletons.
export async function initAdminPage({
    activePage,
    title,
    breadcrumbs = [],
    onSearch = null,
    renderContent,
    skeleton = activePage,
}) {
    const settings = getSettings();
    applyTheme(settings.theme);
    applySidebarPreference(settings.sidebarCollapsed);

    const content = document.getElementById('page-content');
    showSkeleton(content, skeleton || 'generic');

    const mountShell = (currentSettings = getSettings(), currentUser = null) => {
        const searchValue = new URLSearchParams(window.location.search).get('q')?.trim() || '';
        const shell = document.getElementById('app-shell');
        const sidebarHost = document.getElementById('sidebar-host');
        const navbarHost = document.getElementById('navbar-host');

        if (sidebarHost) {
            sidebarHost.innerHTML = renderSidebar({ activePage, portal: 'admin', settings: currentSettings, user: currentUser });
        }
        if (navbarHost) {
            navbarHost.innerHTML = renderNavbar({
                title,
                breadcrumbs,
                portal: 'admin',
                searchView: activePage,
                searchValue,
                settings: currentSettings,
                user: currentUser,
            });
        }

        if (shell) shell.classList.remove('hidden');

        const onSubmit = typeof onSearch === 'function' ? null : (query) => {
            window.location.assign(`employees.html?q=${encodeURIComponent(query)}`);
        };
        mountGlobalSearch({ onSearch, onSubmit });
        bindShellEvents({ refreshShell: () => mountShell(getSettings(), currentUser) });
    };

    mountShell(settings, null);

    const startView = async ({ resetSkeleton = true } = {}) => {
        if (resetSkeleton) showSkeleton(content, skeleton || 'generic');

        try {
            const user = await requireRole('admin');
            if (!user) {
                return null;
            }

            ensureDemoDataSeeded();
            mountShell(getSettings(), user);

            const context = {
                user,
                settings: getSettings(),
                refreshShell: () => mountShell(getSettings(), user),
            };

            await waitForSkeleton(content);
            if (typeof renderContent === 'function') {
                await renderContent(context);
            }
            hideSkeleton(content);

            return context;
        } catch (error) {
            console.error('Unable to load administrator page.', error);
            showSkeletonError(content, {
                message: error.message || 'Could not reach the Laravel authentication service.',
                onRetry: () => startView(),
            });
            return null;
        }
    };

    return startView({ resetSkeleton: false });
}

/**
 * Initializes a protected Employee Self-Service page with strict authUserId isolation.
 * Never loads another employee's profile or exposes Admin navigation.
 */
export async function initEmployeePage({
    activePage,
    title,
    breadcrumbs = [],
    onSearch = null,
    renderContent,
    skeleton = activePage,
}) {
    const settings = getSettings();
    applyTheme(settings.theme);
    applySidebarPreference(settings.sidebarCollapsed);

    const content = document.getElementById('page-content');
    showSkeleton(content, skeleton || 'generic');

    const mountShell = (currentSettings = getSettings(), currentUser = null, currentEmployee = null) => {
        const searchValue = new URLSearchParams(window.location.search).get('q')?.trim() || '';
        const shell = document.getElementById('app-shell');
        const sidebarHost = document.getElementById('sidebar-host');
        const navbarHost = document.getElementById('navbar-host');

        if (sidebarHost) {
            sidebarHost.innerHTML = renderSidebar({
                activePage,
                portal: 'employee',
                settings: currentSettings,
                user: currentUser,
                employee: currentEmployee,
            });
        }
        if (navbarHost) {
            navbarHost.innerHTML = renderNavbar({
                title,
                breadcrumbs,
                portal: 'employee',
                searchView: `employee-${activePage}`,
                searchValue,
                settings: currentSettings,
                user: currentUser,
                employee: currentEmployee,
            });
        }

        if (shell) shell.classList.remove('hidden');

        const onSubmit = typeof onSearch === 'function' ? null : (query) => {
            window.location.assign(`leaves.html?q=${encodeURIComponent(query)}`);
        };
        mountGlobalSearch({ onSearch, onSubmit });
        bindShellEvents({ refreshShell: () => mountShell(getSettings(), currentUser, getEmployeeByAuthUserId(currentUser?.id)) });
    };

    mountShell(settings, null, null);

    const startView = async ({ resetSkeleton = true } = {}) => {
        if (resetSkeleton) showSkeleton(content, skeleton || 'generic');

        try {
            const user = await requireRole('employee');
            if (!user) {
                return null;
            }

            const employee = getEmployeeByAuthUserId(user.id);
            if (employee) {
                syncAllApprovedLeavesToAttendance({ employeeId: employee.id });
            }
            mountShell(getSettings(), user, employee);

            await waitForSkeleton(content);
            hideSkeleton(content);

            if (!employee) {
                renderUnlinkedAccountState(content, user);
                return null;
            }

            const context = {
                user,
                employee,
                getEmployee: () => getEmployeeByAuthUserId(user.id),
                settings: getSettings(),
                refreshShell: () => mountShell(getSettings(), user, getEmployeeByAuthUserId(user.id)),
            };

            if (typeof renderContent === 'function') {
                await renderContent(context);
            }

            return context;
        } catch (error) {
            console.error('Unable to load employee page.', error);
            showSkeletonError(content, {
                message: error.message || 'Could not reach the Laravel authentication service.',
                onRetry: () => startView(),
            });
            return null;
        }
    };

    return startView({ resetSkeleton: false });
}

function renderUnlinkedAccountState(container, user) {
    if (!container) return;
    container.innerHTML = `
        <section class="mx-auto mt-6 max-w-2xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
            <div class="flex items-start gap-4">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01"/>
                    </svg>
                </span>
                <div>
                    <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">Employee HR Profile Not Linked</h2>
                    <p class="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                        Authenticated as <strong>${user?.email ? String(user.email).replace(/</g, '&lt;') : 'Employee'}</strong> (Auth User #${Number(user?.id) || '—'}), but no HR employee record in this browser's Local Storage matches your account.
                    </p>
                    <p class="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                        Ask your Administrator to create or link your Employee profile to Auth User #${Number(user?.id) || '—'} in the Admin Panel on this browser.
                    </p>
                    <button type="button" data-unlinked-logout class="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
                        Log out
                    </button>
                </div>
            </div>
        </section>
    `;

    container.querySelector('[data-unlinked-logout]')?.addEventListener('click', async () => {
        try {
            await logoutAndRedirect();
        } catch (err) {
            toastError(err.message || 'Logout failed.');
        }
    });
}

// Connects sidebar, theme, dropdown, and logout controls in the shared shell.
function bindShellEvents({ refreshShell }) {
    const sidebar = document.getElementById('admin-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');

    const closeMobileSidebar = () => {
        sidebar?.classList.add('-translate-x-full');
        backdrop?.classList.add('hidden');
    };

    const openMobileSidebar = () => {
        sidebar?.classList.remove('-translate-x-full');
        backdrop?.classList.remove('hidden');
    };

    document.getElementById('sidebar-mobile-open')?.addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-mobile-close')?.addEventListener('click', closeMobileSidebar);
    backdrop?.addEventListener('click', closeMobileSidebar);

    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
        toggleSidebarCollapsed();
        refreshShell();
    });

    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
        toggleTheme();
        refreshShell();
        window.dispatchEvent(new CustomEvent('ems:theme-changed'));
    });

    const notifBtn = document.getElementById('notifications-toggle-btn');
    const notifMenu = document.getElementById('notifications-menu');
    const profileBtn = document.getElementById('profile-toggle-btn');
    const profileMenu = document.getElementById('profile-menu');

    const closeAllMenus = () => {
        notifMenu?.classList.add('hidden');
        notifBtn?.setAttribute('aria-expanded', 'false');
        profileMenu?.classList.add('hidden');
        profileBtn?.setAttribute('aria-expanded', 'false');
    };

    notifBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = notifMenu?.classList.contains('hidden');
        closeAllMenus();
        if (willOpen) {
            notifMenu?.classList.remove('hidden');
            notifBtn.setAttribute('aria-expanded', 'true');
        }
    });

    profileBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = profileMenu?.classList.contains('hidden');
        closeAllMenus();
        if (willOpen) {
            profileMenu?.classList.remove('hidden');
            profileBtn.setAttribute('aria-expanded', 'true');
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('#notifications-dropdown-wrap') && !e.target.closest('#profile-dropdown-wrap')) {
            closeAllMenus();
        }
    });

    document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            btn.disabled = true;
            try {
                await logoutAndRedirect();
            } catch (error) {
                console.error('Logout failed.', error);
                toastError(error.message || 'Unable to log out. Please try again.');
                btn.disabled = false;
            }
        });
    });
}
