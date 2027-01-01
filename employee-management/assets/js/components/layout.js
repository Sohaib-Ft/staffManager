import { onLanguageChange, setLanguage, t } from '../i18n/index.js';
import { logoutAndRedirect, requireRole } from '../middleware/auth-guard.js';
import { syncAllApprovedLeavesToAttendance } from '../services/attendance.service.js';
import { getEmployeeByAuthUserId } from '../services/employee.service.js';
import { applySidebarPreference, applyTheme, getSettings, toggleSidebarCollapsed, toggleTheme } from '../services/settings.service.js';
import { escapeHtml } from '../utils/helpers.js';
import { ensureDemoDataSeeded } from '../utils/seed.js';
import { hideSkeleton, showSkeleton, showSkeletonError, waitForSkeleton } from '../utils/skeleton.js';
import { renderNavbar } from './navbar.js';
import { toastError } from './notification.js';
import { mountGlobalSearch } from './search.js';
import { renderSidebar } from './sidebar.js';

// Choisit le titre fourni ou traduit sa clé avant l'affichage.
function resolveTitle(title, titleKey) {
    if (titleKey) return t(titleKey);
    return typeof title === 'function' ? title() : title;
}

// Traduit les libellés des éléments du fil d'Ariane.
function resolveBreadcrumbs(breadcrumbs = []) {
    return breadcrumbs.map(
        // Remplace le libellé de chaque élément par sa traduction si une clé existe.
        (b) => ({
        ...b,
        label: b.labelKey ? t(b.labelKey) : (typeof b.label === 'function' ? b.label() : b.label),
    }));
}

// Met à jour le titre de l'onglet avec le nom de l'application.
function updateDocumentTitle(title, settings) {
    const appName = settings?.appName || t('app.name');
    document.title = `${title} | ${appName}`;
}

// Récupère le terme de recherche du champ ou de l'adresse courante.
function getCurrentSearchValue() {
    const input = document.getElementById('global-search-input');
    if (input) return input.value;
    return new URLSearchParams(window.location.search).get('q')?.trim() || '';
}

// Prépare la page d'administration protégée, affiche son cadre puis charge son contenu.
export async function initAdminPage({
    activePage,
    title,
    titleKey = '',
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

    // Affiche la navigation avec les préférences et l'utilisateur courants.
    const mountShell = (currentSettings = getSettings(), currentUser = null) => {
        const searchValue = getCurrentSearchValue();
        const resolvedTitle = resolveTitle(title, titleKey);
        const resolvedCrumbs = resolveBreadcrumbs(breadcrumbs);
        updateDocumentTitle(resolvedTitle, currentSettings);

        const shell = document.getElementById('app-shell');
        const sidebarHost = document.getElementById('sidebar-host');
        const navbarHost = document.getElementById('navbar-host');

        if (sidebarHost) {
            sidebarHost.innerHTML = renderSidebar({ activePage, portal: 'admin', settings: currentSettings, user: currentUser });
        }
        if (navbarHost) {
            navbarHost.innerHTML = renderNavbar({
                title: resolvedTitle,
                breadcrumbs: resolvedCrumbs,
                portal: 'admin',
                searchView: activePage,
                searchValue,
                settings: currentSettings,
                user: currentUser,
            });
        }

        if (shell) shell.classList.remove('hidden');

        const onSubmit = typeof onSearch === 'function' ? null : (
            // Ouvre la page des employés avec le terme recherché.
            (query) => {
            window.location.assign(`employees.html?q=${encodeURIComponent(query)}`);
        });
        mountGlobalSearch({ onSearch, onSubmit });
        bindShellEvents({ refreshShell:
            // Réaffiche le cadre après un changement de préférence.
            () => mountShell(getSettings(), currentUser) });
    };

    mountShell(settings, null);

    let activeContext = null;

    onLanguageChange(
        // Actualise les libellés et le contenu lorsque la langue change.
        () => {
        if (!activeContext) return;
        activeContext.settings = getSettings();
        mountShell(activeContext.settings, activeContext.user);
        if (typeof renderContent === 'function') {
            renderContent(activeContext);
        }
    });

    // Vérifie le rôle, prépare les données et affiche le contenu d'administration.
    const startView = async ({ resetSkeleton = true } = {}) => {
        if (resetSkeleton) showSkeleton(content, skeleton || 'generic');

        try {
            const user = await requireRole('admin');
            if (!user) {
                return null;
            }

            ensureDemoDataSeeded();
            mountShell(getSettings(), user);

            activeContext = {
                user,
                settings: getSettings(),
                refreshShell:
                    // Réaffiche la navigation avec les réglages actuels de l'administrateur.
                    () => mountShell(getSettings(), user),
            };

            await waitForSkeleton(content);
            if (typeof renderContent === 'function') {
                await renderContent(activeContext);
            }
            hideSkeleton(content);

            return activeContext;
        } catch (error) {
            console.error('Unable to load administrator page.', error);
            showSkeletonError(content, {
                message: error.message || t('errors.authReachFailed'),
                onRetry:
                    // Relance le chargement après une erreur.
                    () => startView(),
            });
            return null;
        }
    };

    return startView({ resetSkeleton: false });
}

/**
 * Prépare l'espace personnel protégé en limitant les données au compte employé connecté.
 * N'affiche ni profil tiers ni navigation d'administration.
 */
export async function initEmployeePage({
    activePage,
    title,
    titleKey = '',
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

    // Affiche la navigation employé avec le profil et les préférences courants.
    const mountShell = (currentSettings = getSettings(), currentUser = null, currentEmployee = null) => {
        const searchValue = getCurrentSearchValue();
        const resolvedTitle = resolveTitle(title, titleKey);
        const resolvedCrumbs = resolveBreadcrumbs(breadcrumbs);
        updateDocumentTitle(resolvedTitle, currentSettings);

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
                title: resolvedTitle,
                breadcrumbs: resolvedCrumbs,
                portal: 'employee',
                searchView: `employee-${activePage}`,
                searchValue,
                settings: currentSettings,
                user: currentUser,
                employee: currentEmployee,
            });
        }

        if (shell) shell.classList.remove('hidden');

        const onSubmit = typeof onSearch === 'function' ? null : (
            // Ouvre la page des congés avec le terme recherché.
            (query) => {
            window.location.assign(`leaves.html?q=${encodeURIComponent(query)}`);
        });
        mountGlobalSearch({ onSearch, onSubmit });
        bindShellEvents({ refreshShell:
            // Réaffiche la navigation et recharge le profil employé courant.
            () => mountShell(getSettings(), currentUser, getEmployeeByAuthUserId(currentUser?.id)) });
    };

    mountShell(settings, null, null);

    let activeUser = null;
    let activeEmployee = null;
    let activeContext = null;

    onLanguageChange(
        // Recharge le profil et les libellés après un changement de langue.
        () => {
        if (!activeUser) return;
        const freshEmployee = getEmployeeByAuthUserId(activeUser.id);
        mountShell(getSettings(), activeUser, freshEmployee);
        if (!freshEmployee) {
            renderUnlinkedAccountState(content, activeUser);
            return;
        }
        if (activeContext && typeof renderContent === 'function') {
            activeContext.employee = freshEmployee;
            activeContext.settings = getSettings();
            renderContent(activeContext);
        }
    });

    // Vérifie le rôle employé et charge uniquement son propre dossier.
    const startView = async ({ resetSkeleton = true } = {}) => {
        if (resetSkeleton) showSkeleton(content, skeleton || 'generic');

        try {
            const user = await requireRole('employee');
            if (!user) {
                return null;
            }

            activeUser = user;
            const employee = getEmployeeByAuthUserId(user.id);
            activeEmployee = employee;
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

            activeContext = {
                user,
                employee: activeEmployee,
                getEmployee:
                    // Récupère à nouveau le dossier lié à ce compte authentifié.
                    () => getEmployeeByAuthUserId(user.id),
                settings: getSettings(),
                refreshShell:
                    // Réaffiche la navigation avec les paramètres et le dossier les plus récents.
                    () => mountShell(getSettings(), user, getEmployeeByAuthUserId(user.id)),
            };

            if (typeof renderContent === 'function') {
                await renderContent(activeContext);
            }

            return activeContext;
        } catch (error) {
            console.error('Unable to load employee page.', error);
            showSkeletonError(content, {
                message: error.message || t('errors.authReachFailed'),
                onRetry:
                    // Relance le chargement de l'espace employé après une erreur.
                    () => startView(),
            });
            return null;
        }
    };

    return startView({ resetSkeleton: false });
}

// Affiche un message d'aide lorsqu'aucun dossier employé n'est lié au compte.
function renderUnlinkedAccountState(container, user) {
    if (!container) return;
    const safeEmail = user?.email ? escapeHtml(user.email) : escapeHtml(t('nav.employee'));
    const safeId = Number(user?.id) || t('common.none');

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
                    <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('errors.unlinkedTitle'))}</h2>
                    <p class="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                        ${escapeHtml(t('errors.unlinkedBody', { email: safeEmail, id: safeId }))}
                    </p>
                    <p class="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                        ${escapeHtml(t('errors.unlinkedHint', { id: safeId }))}
                    </p>
                    <button type="button" data-unlinked-logout class="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
                        ${escapeHtml(t('nav.logout'))}
                    </button>
                </div>
            </div>
        </section>
    `;

    container.querySelector('[data-unlinked-logout]')?.addEventListener('click',
        // Déconnecte l'utilisateur qui ne possède pas de dossier employé associé.
        async () => {
        try {
            await logoutAndRedirect();
        } catch (err) {
            toastError(err.message || t('toast.logoutFailed'));
        }
    });
}

let outsideClickBound = false;

// Relie les contrôles de navigation, de thème, de langue, de menus et de déconnexion.
function bindShellEvents({ refreshShell }) {
    const sidebar = document.getElementById('admin-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');

    // Ferme la barre latérale sur les petits écrans.
    const closeMobileSidebar = () => {
        sidebar?.classList.add('is-mobile-closed');
        backdrop?.classList.add('hidden');
    };

    // Ouvre la barre latérale sur les petits écrans.
    const openMobileSidebar = () => {
        sidebar?.classList.remove('is-mobile-closed');
        backdrop?.classList.remove('hidden');
    };

    document.getElementById('sidebar-mobile-open')?.addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-mobile-close')?.addEventListener('click', closeMobileSidebar);
    backdrop?.addEventListener('click', closeMobileSidebar);

    document.getElementById('sidebar-collapse-btn')?.addEventListener('click',
        // Inverse l'état réduit de la barre latérale puis rafraîchit le cadre.
        () => {
        toggleSidebarCollapsed();
        refreshShell();
    });

    document.getElementById('theme-toggle-btn')?.addEventListener('click',
        // Change le thème, actualise le cadre et signale le changement.
        () => {
        toggleTheme();
        refreshShell();
        window.dispatchEvent(new CustomEvent('ems:theme-changed'));
    });

    const langBtn = document.getElementById('language-toggle-btn');
    const langMenu = document.getElementById('language-menu');
    const notifBtn = document.getElementById('notifications-toggle-btn');
    const notifMenu = document.getElementById('notifications-menu');
    const profileBtn = document.getElementById('profile-toggle-btn');
    const profileMenu = document.getElementById('profile-menu');

    // Ferme les menus de langue, de notifications et de profil.
    const closeAllMenus = () => {
        langMenu?.classList.add('hidden');
        langBtn?.setAttribute('aria-expanded', 'false');
        notifMenu?.classList.add('hidden');
        notifBtn?.setAttribute('aria-expanded', 'false');
        profileMenu?.classList.add('hidden');
        profileBtn?.setAttribute('aria-expanded', 'false');
    };

    langBtn?.addEventListener('click',
        // Bascule le menu des langues sans déclencher le clic extérieur.
        (e) => {
        e.stopPropagation();
        const willOpen = langMenu?.classList.contains('hidden');
        closeAllMenus();
        if (willOpen) {
            langMenu?.classList.remove('hidden');
            langBtn.setAttribute('aria-expanded', 'true');
        }
    });

    document.querySelectorAll('[data-lang-choice]').forEach(
        // Relie chaque choix de langue à son changement d'interface.
        (btn) => {
        btn.addEventListener('click',
            // Applique la langue sélectionnée et ferme les menus ouverts.
            async () => {
            const nextLang = btn.getAttribute('data-lang-choice');
            closeAllMenus();
            if (nextLang) {
                await setLanguage(nextLang);
            }
        });
    });

    notifBtn?.addEventListener('click',
        // Bascule le menu des notifications sans déclencher le clic extérieur.
        (e) => {
        e.stopPropagation();
        const willOpen = notifMenu?.classList.contains('hidden');
        closeAllMenus();
        if (willOpen) {
            notifMenu?.classList.remove('hidden');
            notifBtn.setAttribute('aria-expanded', 'true');
        }
    });

    profileBtn?.addEventListener('click',
        // Bascule le menu du profil sans déclencher le clic extérieur.
        (e) => {
        e.stopPropagation();
        const willOpen = profileMenu?.classList.contains('hidden');
        closeAllMenus();
        if (willOpen) {
            profileMenu?.classList.remove('hidden');
            profileBtn.setAttribute('aria-expanded', 'true');
        }
    });

    if (!outsideClickBound) {
        outsideClickBound = true;
        document.addEventListener('click',
            // Ferme les menus lorsqu'un clic survient en dehors de leurs zones.
            (e) => {
            if (
                !e.target.closest('#language-dropdown-wrap')
                && !e.target.closest('#notifications-dropdown-wrap')
                && !e.target.closest('#profile-dropdown-wrap')
            ) {
                document.getElementById('language-menu')?.classList.add('hidden');
                document.getElementById('language-toggle-btn')?.setAttribute('aria-expanded', 'false');
                document.getElementById('notifications-menu')?.classList.add('hidden');
                document.getElementById('notifications-toggle-btn')?.setAttribute('aria-expanded', 'false');
                document.getElementById('profile-menu')?.classList.add('hidden');
                document.getElementById('profile-toggle-btn')?.setAttribute('aria-expanded', 'false');
            }
        });
    }

    document.querySelectorAll('[data-action="logout"]').forEach(
        // Relie chaque bouton de déconnexion à la fermeture de session.
        (btn) => {
        btn.addEventListener('click',
            // Désactive le bouton durant la déconnexion et signale toute erreur.
            async () => {
            btn.disabled = true;
            try {
                await logoutAndRedirect();
            } catch (error) {
                console.error('Logout failed.', error);
                toastError(error.message || t('toast.logoutFailed'));
                btn.disabled = false;
            }
        });
    });
}
