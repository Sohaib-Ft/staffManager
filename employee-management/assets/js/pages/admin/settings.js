import { initAdminPage } from '../../components/layout.js';
import { confirmDialog } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../../config/config.js';
import { getLanguage, LANGUAGE_OPTIONS, setLanguage, t } from '../../i18n/index.js';
import { logActivity } from '../../services/activity.service.js';
import { syncAllApprovedLeavesToAttendance } from '../../services/attendance.service.js';
import { getSettings, updateSettings } from '../../services/settings.service.js';
import { formatNumber } from '../../utils/formatters.js';
import { downloadJsonFile, escapeHtml } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { loadDemoDataFresh } from '../../utils/seed.js';
import { readCollection, writeCollection, writeStorage } from '../../utils/storage.js';

let pageContext = null;

// Retourne les classes CSS communes aux champs de paramètres.
function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

// Prépare une copie des données locales à inclure dans la sauvegarde JSON.
function getStorageSnapshot() {
    return {
        exportedAt: new Date().toISOString(),
        version: 1,
        data: {
            employees: readCollection(STORAGE_KEYS.EMPLOYEES),
            departments: readCollection(STORAGE_KEYS.DEPARTMENTS),
            attendance: readCollection(STORAGE_KEYS.ATTENDANCE),
            leaves: readCollection(STORAGE_KEYS.LEAVES),
            activities: readCollection(STORAGE_KEYS.ACTIVITIES),
            settings: getSettings(),
        },
    };
}

// Mémorise les champs modifiables avant le redessin de la page.
function snapshotFormDrafts() {
    const draft = {};
    for (const formId of ['general-settings-form', 'profile-settings-form']) {
        const form = document.getElementById(formId);
        if (!form) continue;
        draft[formId] = {};
        form.querySelectorAll('input[name], textarea[name], select[name]').forEach(
            // Copie la valeur des champs actifs qui ne sont pas des fichiers.
            (el) => {
            if (!el.disabled && !el.readOnly && el.type !== 'file') {
                draft[formId][el.name] = el.value;
            }
        });
    }
    return draft;
}

// Restaure les valeurs de formulaire précédemment mémorisées.
function restoreFormDrafts(draft) {
    for (const [formId, fields] of Object.entries(draft || {})) {
        const form = document.getElementById(formId);
        if (!form) continue;
        for (const [name, value] of Object.entries(fields)) {
            const el = form.elements.namedItem(name);
            if (el && typeof value === 'string') {
                el.value = value;
            }
        }
    }
}

// Affiche les paramètres de l'espace, de l'apparence, du profil et des données.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const existingDraft = snapshotFormDrafts();
    const settings = getSettings();
    const user = pageContext?.user || {};
    const currentLang = getLanguage();
    const employeesCount = readCollection(STORAGE_KEYS.EMPLOYEES).length;
    const departmentsCount = readCollection(STORAGE_KEYS.DEPARTMENTS).length;
    const attendanceCount = readCollection(STORAGE_KEYS.ATTENDANCE).length;
    const leavesCount = readCollection(STORAGE_KEYS.LEAVES).length;

    content.innerHTML = `
        <div class="mx-auto max-w-4xl space-y-6">
            <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                <span class="inline-flex h-9 w-9 shrink-0 cursor-pointer select-none items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-all duration-200 hover:rotate-6 hover:scale-110 hover:bg-blue-100 hover:text-blue-700 hover:shadow-sm active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/70 dark:hover:text-blue-300" tabindex="0">
                    ${icon('settings', 'h-5 w-5')}
                </span>
                <span>${escapeHtml(t('settings.workspaceTitle'))}</span>
            </p>

            <!-- General Settings -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.generalTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.generalSubtitle'))}</p>

                <form id="general-settings-form" class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.appName'))}</label>
                            <input name="appName" type="text" required value="${escapeHtml(settings.appName)}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.companyName'))}</label>
                            <input name="companyName" type="text" required value="${escapeHtml(settings.companyName)}" class="${inputClass()}">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.companyLogo'))}</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="companyLogo" id="company-logo-url" type="url" value="${escapeHtml(settings.companyLogo)}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                ${escapeHtml(t('settings.uploadLogo'))}
                                <input id="company-logo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">${escapeHtml(t('settings.saveGeneral'))}</button>
                    </div>
                </form>
            </section>

            <!-- Appearance & Language -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.appearanceTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.appearanceSubtitle'))}</p>

                <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.themeMode'))}</label>
                        <div class="mt-2 grid grid-cols-2 gap-2.5">
                            <button type="button" data-theme-choice="light" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.theme === 'light' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('sun', 'h-4 w-4')}
                                <span>${escapeHtml(t('settings.lightMode'))}</span>
                            </button>
                            <button type="button" data-theme-choice="dark" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.theme === 'dark' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('moon', 'h-4 w-4')}
                                <span>${escapeHtml(t('settings.darkMode'))}</span>
                            </button>
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.sidebarPref'))}</label>
                        <div class="mt-2 grid grid-cols-2 gap-2.5">
                            <button type="button" data-sidebar-choice="expanded" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${!settings.sidebarCollapsed ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('panel-left-open', 'h-4 w-4 rtl-flip')}
                                <span>${escapeHtml(t('settings.expanded'))}</span>
                            </button>
                            <button type="button" data-sidebar-choice="collapsed" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.sidebarCollapsed ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('panel-left-close', 'h-4 w-4 rtl-flip')}
                                <span>${escapeHtml(t('settings.collapsed'))}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div class="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
                    <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('languages.label'))}</label>
                    <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('languages.description'))}</p>
                    <div class="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        ${LANGUAGE_OPTIONS.map(
                            /* Construit le bouton d'une langue et indique si elle est active. */
                            (opt) => {
                            const active = opt.code === currentLang;
                            return `
                                <button type="button" data-settings-lang="${escapeHtml(opt.code)}" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${active ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                    <span class="text-sm leading-none" aria-hidden="true">${opt.flag}</span>
                                    <span>${escapeHtml(opt.nativeLabel)}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            </section>

            <!-- Administrator Profile -->
            <section id="profile" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.adminProfileTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.adminProfileSubtitle'))}</p>

                <div class="mt-4 flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                    ${icon('shield', 'mt-0.5 h-4 w-4 shrink-0')}
                    <p>${escapeHtml(t('settings.authManagedBanner'))}</p>
                </div>

                <form id="profile-settings-form" class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.authEmailReadonly'))}</label>
                            <input type="email" readonly disabled value="${escapeHtml(user.email || '')}" class="mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.authRoleReadonly'))}</label>
                            <input type="text" readonly disabled value="${escapeHtml(user.role || 'admin')}" class="mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.displayName'))}</label>
                            <input name="displayName" type="text" value="${escapeHtml(settings.adminProfile.displayName || user.name || '')}" placeholder="${escapeHtml(user.name || t('nav.admin'))}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.jobTitleLabel'))}</label>
                            <input name="title" type="text" value="${escapeHtml(settings.adminProfile.title || t('settings.defaultAdminTitle'))}" class="${inputClass()}">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('settings.profilePhoto'))}</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="admin-photo-url" type="url" value="${escapeHtml(settings.adminProfile.photo || '')}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                ${escapeHtml(t('settings.uploadPhoto'))}
                                <input id="admin-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">${escapeHtml(t('settings.saveProfile'))}</button>
                    </div>
                </form>
            </section>

            <!-- Data Management -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.dataMgmtTitle'))}</h2>
                        <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.dataMgmtSubtitle'))}</p>
                    </div>
                    <div class="flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${escapeHtml(t('settings.badgeEmployees', { count: formatNumber(employeesCount) }))}</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${escapeHtml(t('settings.badgeDepartments', { count: formatNumber(departmentsCount) }))}</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${escapeHtml(t('settings.badgeAttendance', { count: formatNumber(attendanceCount) }))}</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${escapeHtml(t('settings.badgeLeaves', { count: formatNumber(leavesCount) }))}</span>
                    </div>
                </div>

                <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button type="button" id="export-json-btn" class="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-start transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.exportJson'))}</p>
                            <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.exportJsonDesc'))}</p>
                        </div>
                        ${icon('download', 'h-4 w-4 text-blue-600 dark:text-blue-400')}
                    </button>

                    <label class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-4 text-start transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('settings.importJson'))}</p>
                            <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(t('settings.importJsonDesc'))}</p>
                        </div>
                        ${icon('upload', 'h-4 w-4 text-emerald-600 dark:text-emerald-400')}
                        <input id="import-json-file" type="file" accept="application/json,.json" class="hidden">
                    </label>

                    <button type="button" id="clear-data-btn" class="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-start transition-colors hover:bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 dark:hover:bg-amber-950/40">
                        <div>
                            <p class="text-xs font-semibold text-amber-800 dark:text-amber-300">${escapeHtml(t('settings.clearData'))}</p>
                            <p class="mt-0.5 text-[11px] text-amber-700/80 dark:text-amber-400/80">${escapeHtml(t('settings.clearDataDesc'))}</p>
                        </div>
                        ${icon('trash-2', 'h-4 w-4 text-amber-600 dark:text-amber-400')}
                    </button>

                    <button type="button" id="reset-app-btn" class="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/40 p-4 text-start transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20 dark:hover:bg-rose-950/40">
                        <div>
                            <p class="text-xs font-semibold text-rose-800 dark:text-rose-300">${escapeHtml(t('settings.resetData'))}</p>
                            <p class="mt-0.5 text-[11px] text-rose-700/80 dark:text-rose-400/80">${escapeHtml(t('settings.resetDataDesc'))}</p>
                        </div>
                        ${icon('refresh-cw', 'h-4 w-4 text-rose-600 dark:text-rose-400')}
                    </button>
                </div>
            </section>
        </div>
    `;

    restoreFormDrafts(existingDraft);
    bindEvents();
}

// Relie un sélecteur de fichier image au champ contenant son URL de données.
function bindImageUpload(fileInputId, urlInputId) {
    document.getElementById(fileInputId)?.addEventListener('change',
        // Vérifie la taille de l'image puis la charge dans le champ associé.
        (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 400 * 1024) {
            toastError(t('validation.imageTooLarge'));
            return;
        }
        const reader = new FileReader();
        // Place l'image chargée dans le champ URL correspondant.
        reader.onload = () => {
            const urlInput = document.getElementById(urlInputId);
            if (urlInput && typeof reader.result === 'string') {
                urlInput.value = reader.result;
            }
        };
        reader.readAsDataURL(file);
    });
}

// Relie les formulaires, sélecteurs de préférences et actions de gestion des données.
function bindEvents() {
    bindImageUpload('company-logo-file', 'company-logo-url');
    bindImageUpload('admin-photo-file', 'admin-photo-url');

    document.getElementById('general-settings-form')?.addEventListener('submit',
        // Valide et enregistre les noms et le logo de l'espace de travail.
        (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const appName = String(fd.get('appName') || '').trim();
        const companyName = String(fd.get('companyName') || '').trim();
        if (!appName || !companyName) {
            toastError(t('settings.appAndCompanyRequired'));
            return;
        }
        updateSettings({
            appName,
            companyName,
            companyLogo: String(fd.get('companyLogo') || '').trim(),
        });
        logActivity({
            type: 'info',
            module: 'settings',
            title: 'General settings updated',
            description: `Updated workspace branding for ${companyName}.`,
        });
        pageContext?.refreshShell?.();
        toastSuccess(t('settings.generalSaved'));
        renderPage();
    });

    document.querySelectorAll('[data-theme-choice]').forEach(
        // Relie chaque choix de thème au réglage de l'apparence.
        (btn) => {
        btn.addEventListener('click',
            // Enregistre le thème sélectionné et actualise la page.
            () => {
            const theme = btn.getAttribute('data-theme-choice');
            updateSettings({ theme });
            pageContext?.refreshShell?.();
            toastSuccess(t('settings.switchedTheme', { theme: theme === 'dark' ? t('settings.darkMode') : t('settings.lightMode') }));
            renderPage();
        });
    });

    document.querySelectorAll('[data-sidebar-choice]').forEach(
        // Relie chaque préférence d'affichage au réglage de la barre latérale.
        (btn) => {
        btn.addEventListener('click',
            // Enregistre l'état réduit ou étendu et actualise la page.
            () => {
            const collapsed = btn.getAttribute('data-sidebar-choice') === 'collapsed';
            updateSettings({ sidebarCollapsed: collapsed });
            pageContext?.refreshShell?.();
            toastSuccess(t('settings.sidebarPrefToast', { mode: collapsed ? t('settings.collapsed') : t('settings.expanded') }));
            renderPage();
        });
    });

    document.querySelectorAll('[data-settings-lang]').forEach(
        // Relie chaque bouton de langue à la traduction de l'interface.
        (btn) => {
        btn.addEventListener('click',
            // Applique la langue choisie si elle possède un code valide.
            async () => {
            const lang = btn.getAttribute('data-settings-lang');
            if (lang) {
                await setLanguage(lang);
            }
        });
    });

    document.getElementById('profile-settings-form')?.addEventListener('submit',
        // Enregistre le nom, le titre et la photo du profil administrateur.
        (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        updateSettings({
            adminProfile: {
                displayName: String(fd.get('displayName') || '').trim(),
                title: String(fd.get('title') || '').trim() || t('settings.defaultAdminTitle'),
                photo: String(fd.get('photo') || '').trim(),
            },
        });
        logActivity({
            type: 'info',
            module: 'settings',
            title: 'Profile preferences updated',
            description: 'Updated administrator display profile in workspace settings.',
        });
        pageContext?.refreshShell?.();
        toastSuccess(t('settings.profileSaved'));
        renderPage();
    });

    document.getElementById('export-json-btn')?.addEventListener('click',
        // Télécharge une sauvegarde JSON des données locales.
        () => {
        downloadJsonFile(`staffmanager-backup-${new Date().toISOString().slice(0, 10)}.json`, getStorageSnapshot());
        toastSuccess(t('settings.exportedJsonToast'));
    });

    document.getElementById('import-json-file')?.addEventListener('change',
        // Valide et importe une sauvegarde JSON après confirmation.
        async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const payload = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;

            if (
                !payload
                || !Array.isArray(payload.employees)
                || !Array.isArray(payload.departments)
                || !Array.isArray(payload.attendance)
                || !Array.isArray(payload.leaves)
            ) {
                throw new Error(t('settings.invalidBackupJson'));
            }

            const confirmed = await confirmDialog({
                title: t('settings.importConfirmTitle'),
                message: t('settings.importConfirmMsg', {
                    employees: payload.employees.length,
                    departments: payload.departments.length,
                    attendance: payload.attendance.length,
                    leaves: payload.leaves.length,
                }),
                confirmLabel: t('settings.importConfirmBtn'),
                variant: 'primary',
            });
            if (!confirmed) {
                e.target.value = '';
                return;
            }

            writeCollection(STORAGE_KEYS.EMPLOYEES, payload.employees);
            writeCollection(STORAGE_KEYS.DEPARTMENTS, payload.departments);
            writeCollection(STORAGE_KEYS.ATTENDANCE, payload.attendance);
            writeCollection(STORAGE_KEYS.LEAVES, payload.leaves);
            writeCollection(STORAGE_KEYS.ACTIVITIES, Array.isArray(payload.activities) ? payload.activities : []);
            syncAllApprovedLeavesToAttendance();
            if (payload.settings && typeof payload.settings === 'object') {
                updateSettings(payload.settings);
            }
            writeStorage(STORAGE_KEYS.SEED_META, { initialized: true, mode: 'imported', updatedAt: new Date().toISOString() });

            pageContext?.refreshShell?.();
            toastSuccess(t('settings.importedJsonToast'));
            renderPage();
        } catch (err) {
            toastError(err.message || t('settings.importFailed'));
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('clear-data-btn')?.addEventListener('click',
        // Demande confirmation puis vide les données métier locales.
        async () => {
        const confirmed = await confirmDialog({
            title: t('settings.clearConfirmTitle'),
            message: t('settings.clearConfirmMsg'),
            confirmLabel: t('settings.clearConfirmBtn'),
            variant: 'danger',
        });
        if (!confirmed) return;

        writeCollection(STORAGE_KEYS.EMPLOYEES, []);
        writeCollection(STORAGE_KEYS.DEPARTMENTS, []);
        writeCollection(STORAGE_KEYS.ATTENDANCE, []);
        writeCollection(STORAGE_KEYS.LEAVES, []);
        writeCollection(STORAGE_KEYS.ACTIVITIES, []);
        writeStorage(STORAGE_KEYS.SEED_META, { initialized: true, mode: 'cleared', updatedAt: new Date().toISOString() });

        pageContext?.refreshShell?.();
        toastSuccess(t('settings.clearedToast'));
        renderPage();
    });

    document.getElementById('reset-app-btn')?.addEventListener('click',
        // Demande de saisir RESET puis restaure les données et réglages de démonstration.
        async () => {
        const confirmed = await confirmDialog({
            title: t('settings.resetConfirmTitle'),
            message: t('settings.resetConfirmMsg'),
            confirmLabel: t('settings.resetConfirmBtn'),
            variant: 'danger',
            requireText: 'RESET',
        });
        if (!confirmed) return;

        writeStorage(STORAGE_KEYS.SETTINGS, structuredClone(DEFAULT_SETTINGS));
        loadDemoDataFresh();
        updateSettings(structuredClone(DEFAULT_SETTINGS));

        pageContext?.refreshShell?.();
        toastSuccess(t('settings.resetToast'));
        renderPage();
    });
}

initAdminPage({
    activePage: 'settings',
    titleKey: 'nav.settings',
    breadcrumbs: [{ labelKey: 'nav.settings' }],
    renderContent:
        // Mémorise le contexte administrateur puis affiche les paramètres.
        (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
