import { logoutAndRedirect, requireRole } from '../middleware/auth-guard.js';
import { applySidebarPreference, applyTheme, getSettings, toggleSidebarCollapsed, toggleTheme } from '../services/settings.service.js';
import { mountGlobalSearch } from './search.js';
import { ensureDemoDataSeeded } from '../utils/seed.js';
import { hideSkeleton, showSkeleton, showSkeletonError, waitForSkeleton } from '../utils/skeleton.js';
import { renderNavbar } from './navbar.js';
import { toastError } from './notification.js';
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

    // Renders shared navigation and wires its controls to the active view.
    const mountShell = (currentSettings = getSettings(), currentUser = null) => {
        const searchValue = new URLSearchParams(window.location.search).get('q')?.trim() || '';
        const shell = document.getElementById('app-shell');
        const sidebarHost = document.getElementById('sidebar-host');
        const navbarHost = document.getElementById('navbar-host');

        if (sidebarHost) {
            sidebarHost.innerHTML = renderSidebar({ activePage, settings: currentSettings, user: currentUser });
        }
        if (navbarHost) {
            navbarHost.innerHTML = renderNavbar({
                title,
                breadcrumbs,
                searchView: activePage,
                searchValue,
                settings: currentSettings,
                user: currentUser,
            });
        }

        if (shell) shell.classList.remove('hidden');

        const onSubmit = typeof onSearch === 'function' ? null : navigateToEmployees;
        mountGlobalSearch({ onSearch, onSubmit });
        bindShellEvents({ refreshShell: () => mountShell(getSettings(), currentUser) });
    };

    mountShell(settings, null);

    // Verifies the session and renders the active view once its skeleton has been shown long enough.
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

// Redirects a submitted global search to the Employees view.
function navigateToEmployees(query) {
    window.location.assign(`employees.html?q=${encodeURIComponent(query)}`);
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

    // Dropdown toggles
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

    // Logout buttons (sidebar + navbar profile menu)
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
