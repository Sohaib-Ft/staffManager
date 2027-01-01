import { initEmployeePage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { getLanguage, LANGUAGE_OPTIONS, setLanguage, t, translateStatus } from '../../i18n/index.js';
import { changePassword } from '../../services/auth.service.js';
import { getEmployeeWithDepartment, updateEmployeeOwnPreferences } from '../../services/employee.service.js';
import { getSettings, updateSettings } from '../../services/settings.service.js';
import { formatDate } from '../../utils/formatters.js';
import { escapeHtml } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

let pageContext = null;

// Retourne les classes CSS communes aux champs modifiables.
function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

// Retourne les classes CSS des champs d'information non modifiables.
function readonlyClass() {
    return 'mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400';
}

// Mémorise les valeurs saisies avant le redessin de la page.
function snapshotFormDrafts() {
    const draft = {};
    for (const formId of ['emp-profile-form', 'emp-password-form']) {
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

// Affiche les informations personnelles, préférences et options de sécurité.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const employee = getEmployeeWithDepartment(pageContext.getEmployee() || pageContext.employee);
    if (!employee) return;

    const existingDraft = snapshotFormDrafts();
    const user = pageContext.user || {};
    const settings = getSettings();
    const currentLang = getLanguage();

    content.innerHTML = `
        <div class="mx-auto max-w-4xl space-y-6">
            <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    ${icon('settings', 'h-5 w-5')}
                </span>
                <span>${escapeHtml(t('employeePortal.settings.heading'))}</span>
            </p>

            <!-- Account Information (Read-only) -->
            <section id="profile" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.settings.identityTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.settings.identitySubtitle'))}</p>

                <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.fullName'))}</label>
                        <input type="text" readonly disabled value="${escapeHtml(employee.fullName)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.email'))}</label>
                        <input type="email" readonly disabled value="${escapeHtml(user.email || employee.email)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.role'))}</label>
                        <input type="text" readonly disabled value="${escapeHtml(t('nav.employee'))}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.employeeId'))}</label>
                        <input type="text" readonly disabled value="${escapeHtml(employee.id)}" class="${readonlyClass()} font-mono">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.deptAndTitle'))}</label>
                        <input type="text" readonly disabled value="${escapeHtml(`${employee.departmentName} · ${employee.jobTitle}`)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.statusAndHire'))}</label>
                        <input type="text" readonly disabled value="${escapeHtml(`${translateStatus(employee.status)} · ${formatDate(employee.hireDate)}`)}" class="${readonlyClass()}">
                    </div>
                </div>
            </section>

            <!-- Permitted Personal Contact Preferences -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.settings.contactTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.settings.contactSubtitle'))}</p>

                <form id="emp-profile-form" novalidate class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.phone'))} <span class="text-rose-500">*</span></label>
                            <input name="phone" type="tel" required value="${escapeHtml(employee.phone || '')}" class="${inputClass()}">
                            <p data-error-for="phone" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.address'))}</label>
                            <input name="address" type="text" value="${escapeHtml(employee.address || '')}" placeholder="${escapeHtml(t('employeePortal.settings.addressPlaceholder'))}" class="${inputClass()}">
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.profilePhoto'))}</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="emp-self-photo-url" type="url" value="${escapeHtml(employee.photo || '')}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                ${escapeHtml(t('employeePortal.settings.uploadPhoto'))}
                                <input id="emp-self-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.emergencyName'))}</label>
                            <input name="emergencyName" type="text" value="${escapeHtml(employee.emergencyContact?.name || '')}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.emergencyPhone'))}</label>
                            <input name="emergencyPhone" type="tel" value="${escapeHtml(employee.emergencyContact?.phone || '')}" class="${inputClass()}">
                            <p data-error-for="emergencyPhone" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.relationship'))}</label>
                            <input name="emergencyRelationship" type="text" value="${escapeHtml(employee.emergencyContact?.relationship || '')}" class="${inputClass()}">
                        </div>
                    </div>

                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">${escapeHtml(t('employeePortal.settings.savePreferences'))}</button>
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

            <!-- Security (Laravel Sanctum Change Password) -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t('employeePortal.settings.securityTitle'))}</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(t('employeePortal.settings.securitySubtitle'))}</p>

                <form id="emp-password-form" novalidate class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.currentPassword'))}</label>
                            <input name="current_password" type="password" autocomplete="current-password" required class="${inputClass()}">
                            <p data-error-for="current_password" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.newPassword'))}</label>
                            <input name="password" type="password" autocomplete="new-password" required minlength="8" class="${inputClass()}">
                            <p data-error-for="password" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employeePortal.settings.confirmNewPassword'))}</label>
                            <input name="password_confirmation" type="password" autocomplete="new-password" required minlength="8" class="${inputClass()}">
                            <p data-error-for="password_confirmation" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" id="emp-change-pwd-btn" class="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700">
                            ${escapeHtml(t('employeePortal.settings.updatePassword'))}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    `;

    restoreFormDrafts(existingDraft);
    bindEvents(employee);
}

// Relie les formulaires de profil, de mot de passe et de préférences.
function bindEvents(employee) {
    document.getElementById('emp-self-photo-file')?.addEventListener('change',
        // Vérifie la taille de la photo et la charge dans le champ associé.
        (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 400 * 1024) {
            toastError(t('validation.imageTooLarge'));
            return;
        }
        const reader = new FileReader();
        // Place la photo chargée dans le champ contenant l'image.
        reader.onload = () => {
            const urlInput = document.getElementById('emp-self-photo-url');
            if (urlInput && typeof reader.result === 'string') {
                urlInput.value = reader.result;
            }
        };
        reader.readAsDataURL(file);
    });

    document.getElementById('emp-profile-form')?.addEventListener('submit',
        // Enregistre les coordonnées et contacts d'urgence modifiables de l'employé.
        (e) => {
        e.preventDefault();
        const form = e.target;
        applyFormErrors(form, {});
        const fd = new FormData(form);

        try {
            updateEmployeeOwnPreferences(employee.id, {
                phone: fd.get('phone'),
                address: fd.get('address'),
                photo: fd.get('photo'),
                emergencyContact: {
                    name: fd.get('emergencyName'),
                    phone: fd.get('emergencyPhone'),
                    relationship: fd.get('emergencyRelationship'),
                },
            });
            pageContext?.refreshShell?.();
            toastSuccess(t('employeePortal.settings.preferencesSaved'));
            renderPage();
        } catch (err) {
            if (err.errors) applyFormErrors(form, err.errors);
            toastError(err.message || t('employeePortal.settings.unableSavePreferences'));
        }
    });

    document.querySelectorAll('[data-theme-choice]').forEach(
        // Relie chaque choix au réglage du thème de l'interface.
        (btn) => {
        btn.addEventListener('click',
            // Enregistre le thème sélectionné puis actualise la page.
            () => {
            const theme = btn.getAttribute('data-theme-choice');
            updateSettings({ theme });
            pageContext?.refreshShell?.();
            toastSuccess(t('settings.switchedTheme', { theme: theme === 'dark' ? t('settings.darkMode') : t('settings.lightMode') }));
            renderPage();
        });
    });

    document.querySelectorAll('[data-sidebar-choice]').forEach(
        // Relie chaque choix à l'affichage réduit ou étendu de la barre latérale.
        (btn) => {
        btn.addEventListener('click',
            // Enregistre la préférence puis actualise la page.
            () => {
            const collapsed = btn.getAttribute('data-sidebar-choice') === 'collapsed';
            updateSettings({ sidebarCollapsed: collapsed });
            pageContext?.refreshShell?.();
            toastSuccess(t('settings.sidebarPrefToast', { mode: collapsed ? t('settings.collapsed') : t('settings.expanded') }));
            renderPage();
        });
    });

    document.querySelectorAll('[data-settings-lang]').forEach(
        // Relie chaque bouton au changement de langue de l'interface.
        (btn) => {
        btn.addEventListener('click',
            // Applique la langue choisie lorsque son code est présent.
            async () => {
            const lang = btn.getAttribute('data-settings-lang');
            if (lang) {
                await setLanguage(lang);
            }
        });
    });

    document.getElementById('emp-password-form')?.addEventListener('submit',
        // Vérifie les mots de passe puis demande leur changement à l'API Laravel.
        async (e) => {
        e.preventDefault();
        const form = e.target;
        const submitBtn = document.getElementById('emp-change-pwd-btn');
        applyFormErrors(form, {});

        const fd = new FormData(form);
        const currentPassword = String(fd.get('current_password') || '');
        const password = String(fd.get('password') || '');
        const passwordConfirmation = String(fd.get('password_confirmation') || '');

        const errors = {};
        if (!currentPassword) errors.current_password = t('employeePortal.settings.currentPwdRequired');
        if (password.length < 8) errors.password = t('employeePortal.settings.newPwdMin8');
        if (password && currentPassword && password === currentPassword) {
            errors.password = t('employeePortal.settings.newPwdMustDiffer');
        }
        if (password !== passwordConfirmation) errors.password_confirmation = t('employeePortal.settings.pwdsDoNotMatch');

        if (Object.keys(errors).length > 0) {
            applyFormErrors(form, errors);
            return;
        }

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = t('employeePortal.settings.updating');
        }

        try {
            await changePassword({ currentPassword, password, passwordConfirmation });
            form.reset();
            toastSuccess(t('employeePortal.settings.passwordUpdated'));
        } catch (err) {
            const apiErrors = err.data?.errors;
            if (apiErrors && typeof apiErrors === 'object') {
                const mapped = {};
                for (const [k, v] of Object.entries(apiErrors)) {
                    mapped[k] = Array.isArray(v) ? v[0] : String(v);
                }
                applyFormErrors(form, mapped);
            }
            toastError(err.message || t('employeePortal.settings.unableUpdatePassword'));
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = t('employeePortal.settings.updatePassword');
            }
        }
    });
}

initEmployeePage({
    activePage: 'settings',
    titleKey: 'nav.mySettings',
    breadcrumbs: [{ labelKey: 'nav.settings' }],
    renderContent:
        // Mémorise le contexte employé puis affiche ses paramètres.
        (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
