import { t, translateGender, translateStatus } from '../i18n/index.js';
import { createEmployeeAuthAccount } from '../services/auth.service.js';
import { getAllDepartments } from '../services/department.service.js';
import {
    createEmployee,
    EMPLOYMENT_STATUSES,
    EMPLOYMENT_TYPES,
    GENDERS,
    updateEmployee,
    validateEmployeePayload,
} from '../services/employee.service.js';
import { escapeHtml, getTodayISO } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { applyFormErrors } from '../utils/validation.js';
import { closeModal, openModal } from './modal.js';
import { toastError, toastSuccess } from './notification.js';

// Retourne les classes CSS utilisées par les champs des formulaires.
function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

// Construit l'élément HTML qui affichera l'erreur d'un champ donné.
function errorTag(name) {
    return `<p data-error-for="${name}" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>`;
}

// Copie un texte dans le presse-papiers et affiche le résultat à l'utilisateur.
async function copyToClipboard(text, label) {
    try {
        await navigator.clipboard.writeText(text);
        toastSuccess(t('toast.copied', { label }));
    } catch {
        toastError(t('toast.copyFailed'));
    }
}

// Affiche les identifiants temporaires une fois et efface le mot de passe à la fermeture.
export function openCredentialsModal({ employee, email, authUserId, temporaryPassword }) {
    let secretPassword = String(temporaryPassword || '');
    const fullName = `${employee.firstName} ${employee.lastName}`.trim();

    const bodyHtml = `
        <div class="space-y-4">
            <div class="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                    ${icon('check-circle-2', 'h-4 w-4')}
                </span>
                <div class="text-xs leading-5">
                    <p class="font-bold tracking-wide uppercase">${escapeHtml(t('employees.modal.accountCreatedHeading'))}</p>
                    <p class="mt-0.5 text-emerald-800 dark:text-emerald-300">${escapeHtml(t('employees.modal.accountCreatedNote'))}</p>
                </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <dl class="space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.employeeLabel'))}</dt>
                        <dd class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(fullName)} <span class="font-mono text-[11px] text-slate-400">(${escapeHtml(employee.id)} · ${escapeHtml(t('employees.modal.authTag', { id: authUserId }))})</span></dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.emailLabel'))}</dt>
                        <dd class="flex items-center gap-2">
                            <code id="cred-email" class="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100"></code>
                            <button type="button" id="copy-email-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                ${escapeHtml(t('common.copyEmail'))}
                            </button>
                        </dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.tempPasswordLabel'))}</dt>
                        <dd class="flex items-center gap-2">
                            <code id="cred-password" class="select-all rounded bg-white px-2 py-1 font-mono text-xs font-bold tracking-wider text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"></code>
                            <button type="button" id="copy-password-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                ${escapeHtml(t('common.copyPassword'))}
                            </button>
                        </dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.statusLabel'))}</dt>
                        <dd class="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60">
                            ${escapeHtml(t('employees.modal.awaitingFirstLogin'))}
                        </dd>
                    </div>
                </dl>
            </div>
        </div>
    `;

    const footerHtml = `
        <button type="button" id="copy-all-creds-btn" class="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            ${escapeHtml(t('common.copyAllCredentials'))}
        </button>
        <button type="button" id="close-creds-btn" class="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            ${escapeHtml(t('common.doneAndClose'))}
        </button>
    `;

    openModal({
        title: t('employees.modal.credentialsTitle'),
        subtitle: t('employees.modal.credentialsSubtitle'),
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount:
            // Remplit les identifiants et relie les boutons de copie et de fermeture.
            (root) => {
            const emailEl = root.querySelector('#cred-email');
            const passEl = root.querySelector('#cred-password');
            if (emailEl) emailEl.textContent = email;
            if (passEl) passEl.textContent = secretPassword;

            // Efface le mot de passe temporaire du document avant de fermer la fenêtre.
            const finalizeClose = () => {
                secretPassword = '';
                if (passEl) passEl.textContent = '';
                closeModal();
            };

            root.querySelector('#copy-email-btn')?.addEventListener('click',
                // Copie l'adresse courriel de l'employé.
                () => {
                copyToClipboard(email, t('employees.modal.emailLabel'));
            });

            root.querySelector('#copy-password-btn')?.addEventListener('click',
                // Copie le mot de passe temporaire affiché.
                () => {
                copyToClipboard(secretPassword, t('employees.modal.tempPasswordLabel'));
            });

            root.querySelector('#copy-all-creds-btn')?.addEventListener('click',
                // Assemble les identifiants et les copie dans un seul texte.
                () => {
                const summary = [
                    t('employees.modal.credSummaryLine1', { name: fullName, id: employee.id }),
                    t('employees.modal.credSummaryLine2', { email }),
                    t('employees.modal.credSummaryLine3', { password: secretPassword }),
                    t('employees.modal.credSummaryLine4'),
                ].join('\n');
                copyToClipboard(summary, t('employees.modal.allCredentialsLabel'));
            });

            root.querySelector('#close-creds-btn')?.addEventListener('click', finalizeClose);
            root.querySelectorAll('[data-modal-close]').forEach(
                // Associe chaque contrôle de fermeture à l'effacement du mot de passe.
                (btn) => {
                btn.addEventListener('click', finalizeClose);
            });
        },
    });
}

// Permet de réessayer l'enregistrement RH si le compte Laravel existe déjà.
function openPartialFailureRecoveryModal({ account, payload, errorMessage, onSaved }) {
    let secretPassword = String(account.temporaryPassword || '');

    const bodyHtml = `
        <div class="space-y-4">
            <div class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                ${icon('alert-triangle', 'mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400')}
                <div>
                    <p class="font-semibold">${escapeHtml(t('employees.modal.partialFailureHeading'))}</p>
                    <p class="mt-1">${escapeHtml(t('employees.modal.partialFailureBody', { id: account.authUserId, email: account.email, error: errorMessage }))}</p>
                    <p class="mt-1">${escapeHtml(t('employees.modal.partialFailureHint'))}</p>
                </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-slate-500 dark:text-slate-400">${escapeHtml(t('employees.modal.oneTimePassword'))}</span>
                    <div class="flex items-center gap-2">
                        <code id="recovery-password" class="select-all rounded bg-white px-2 py-1 font-mono font-bold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"></code>
                        <button type="button" id="recovery-copy-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            ${escapeHtml(t('common.copy'))}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const footerHtml = `
        <button type="button" id="recovery-dismiss-btn" class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            ${escapeHtml(t('employees.modal.closeWithoutSaving'))}
        </button>
        <button type="button" id="recovery-retry-btn" class="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            ${escapeHtml(t('employees.modal.retrySaveAndLink'))}
        </button>
    `;

    openModal({
        title: t('employees.modal.recoveryTitle'),
        subtitle: t('employees.modal.recoverySubtitle', { id: account.authUserId }),
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount:
            // Affiche le secret temporaire et relie les actions de récupération.
            (root) => {
            const passEl = root.querySelector('#recovery-password');
            if (passEl) passEl.textContent = secretPassword;

            // Efface le mot de passe temporaire de la mémoire et de la fenêtre.
            const clearSecret = () => {
                secretPassword = '';
                if (passEl) passEl.textContent = '';
            };

            root.querySelector('#recovery-copy-btn')?.addEventListener('click',
                // Copie le mot de passe temporaire destiné à la récupération.
                () => {
                copyToClipboard(secretPassword, t('employees.modal.tempPasswordLabel'));
            });

            root.querySelector('#recovery-dismiss-btn')?.addEventListener('click',
                // Efface le secret et ferme la fenêtre sans enregistrer le dossier.
                () => {
                clearSecret();
                closeModal();
            });
            root.querySelectorAll('[data-modal-close]').forEach(
                // Relie chaque contrôle de fermeture au nettoyage du secret.
                (btn) => {
                btn.addEventListener('click',
                    // Efface le mot de passe puis ferme la fenêtre de récupération.
                    () => {
                    clearSecret();
                    closeModal();
                });
            });

            root.querySelector('#recovery-retry-btn')?.addEventListener('click',
                // Réessaie d'enregistrer l'employé et ouvre ses identifiants en cas de succès.
                () => {
                try {
                    const saved = createEmployee({
                        ...payload,
                        authUserId: account.authUserId,
                    });
                    const pwd = secretPassword;
                    clearSecret();
                    closeModal();
                    if (typeof onSaved === 'function') onSaved(saved);
                    openCredentialsModal({
                        employee: saved,
                        email: account.email,
                        authUserId: account.authUserId,
                        temporaryPassword: pwd,
                    });
                } catch (err) {
                    toastError(err.message || t('employees.modal.retryFailed'));
                }
            });
        },
    });
}

// Convertit les erreurs de validation de l'API en messages affichables par le formulaire.
function mapApiValidationErrors(apiErrors) {
    if (!apiErrors || typeof apiErrors !== 'object') return {};
    const mapped = {};
    for (const [key, val] of Object.entries(apiErrors)) {
        mapped[key] = Array.isArray(val) ? val[0] : String(val);
    }
    return mapped;
}

// Affiche le formulaire d'ajout ou de modification d'un employé.
export function openEmployeeModal({ employee = null, onSaved = null } = {}) {
    const isEdit = Boolean(employee);
    const departments = getAllDepartments();
    const data = employee || {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        photo: '',
        gender: 'Prefer not to say',
        dateOfBirth: '',
        address: '',
        jobTitle: '',
        departmentId: departments[0]?.id || '',
        employmentType: 'Full-time',
        hireDate: getTodayISO(),
        salary: '',
        status: 'Active',
        emergencyContact: { name: '', phone: '', relationship: '' },
    };

    const bodyHtml = `
        <form id="employee-form" novalidate class="space-y-6">
            ${!isEdit ? `
                <div class="flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-xs leading-5 text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
                    ${icon('shield', 'mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400')}
                    <p>${escapeHtml(t('employees.modal.autoAccountNotice'))}</p>
                </div>
            ` : ''}

            <div>
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(t('employees.modal.personalInfo'))}</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.firstName'))} <span class="text-rose-500">*</span></label>
                        <input name="firstName" type="text" required value="${escapeHtml(data.firstName)}" placeholder="${escapeHtml(t('employees.modal.firstNamePlaceholder'))}" class="${inputClass()}">
                        ${errorTag('firstName')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.lastName'))} <span class="text-rose-500">*</span></label>
                        <input name="lastName" type="text" required value="${escapeHtml(data.lastName)}" placeholder="${escapeHtml(t('employees.modal.lastNamePlaceholder'))}" class="${inputClass()}">
                        ${errorTag('lastName')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.emailAddress'))} <span class="text-rose-500">*</span></label>
                        <input name="email" type="email" required value="${escapeHtml(data.email)}" placeholder="${escapeHtml(t('auth.emailPlaceholder'))}" class="${inputClass()}">
                        ${errorTag('email')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.phoneNumber'))} <span class="text-rose-500">*</span></label>
                        <input name="phone" type="tel" required value="${escapeHtml(data.phone)}" placeholder="+1 (415) 555-0100" class="${inputClass()}">
                        ${errorTag('phone')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.gender'))}</label>
                        <select name="gender" class="${inputClass()}">
                            ${GENDERS.map(
                                // Construit une option de genre et marque la valeur active.
                                (g) => `<option value="${escapeHtml(g)}" ${data.gender === g ? 'selected' : ''}>${escapeHtml(translateGender(g))}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.dateOfBirth'))}</label>
                        <input name="dateOfBirth" type="date" value="${escapeHtml(data.dateOfBirth)}" class="${inputClass()}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.address'))}</label>
                        <input name="address" type="text" value="${escapeHtml(data.address)}" placeholder="${escapeHtml(t('employees.modal.addressPlaceholder'))}" class="${inputClass()}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.profilePhotoLabel'))}</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="emp-photo-url" type="url" value="${escapeHtml(data.photo)}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                ${escapeHtml(t('employees.modal.uploadImage'))}
                                <input id="emp-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                </div>
            </div>

            <div class="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(t('employees.modal.employmentDetails'))}</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.jobTitle'))} <span class="text-rose-500">*</span></label>
                        <input name="jobTitle" type="text" required value="${escapeHtml(data.jobTitle)}" placeholder="${escapeHtml(t('employees.modal.jobTitlePlaceholder'))}" class="${inputClass()}">
                        ${errorTag('jobTitle')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.department'))} <span class="text-rose-500">*</span></label>
                        <select name="departmentId" required class="${inputClass()}">
                            <option value="">${escapeHtml(t('employees.modal.selectDepartment'))}</option>
                            ${departments.map(
                                // Construit une option pour chaque département disponible.
                                (d) => `<option value="${escapeHtml(d.id)}" ${data.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                        </select>
                        ${errorTag('departmentId')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.employmentType'))} <span class="text-rose-500">*</span></label>
                        <select name="employmentType" required class="${inputClass()}">
                            ${EMPLOYMENT_TYPES.map(
                                // Construit une option de type d'emploi et indique celle sélectionnée.
                                (typeOpt) => `<option value="${escapeHtml(typeOpt)}" ${data.employmentType === typeOpt ? 'selected' : ''}>${escapeHtml(translateStatus(typeOpt))}</option>`).join('')}
                        </select>
                        ${errorTag('employmentType')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.employmentStatus'))} <span class="text-rose-500">*</span></label>
                        <select name="status" required class="${inputClass()}">
                            ${EMPLOYMENT_STATUSES.map(
                                // Construit une option de statut et indique le statut actuel.
                                (s) => `<option value="${escapeHtml(s)}" ${data.status === s ? 'selected' : ''}>${escapeHtml(translateStatus(s))}</option>`).join('')}
                        </select>
                        ${errorTag('status')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.hireDate'))} <span class="text-rose-500">*</span></label>
                        <input name="hireDate" type="date" required value="${escapeHtml(data.hireDate)}" class="${inputClass()}">
                        ${errorTag('hireDate')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.annualSalary'))} <span class="text-rose-500">*</span></label>
                        <input name="salary" type="number" min="0" step="100" required value="${escapeHtml(data.salary)}" placeholder="95000" class="${inputClass()}">
                        ${errorTag('salary')}
                    </div>
                </div>
            </div>

            <div class="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">${escapeHtml(t('employees.modal.emergencySection'))}</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.contactName'))}</label>
                        <input name="emergencyName" type="text" value="${escapeHtml(data.emergencyContact?.name || '')}" placeholder="${escapeHtml(t('employees.modal.contactNamePlaceholder'))}" class="${inputClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.contactPhone'))}</label>
                        <input name="emergencyPhone" type="tel" value="${escapeHtml(data.emergencyContact?.phone || '')}" placeholder="+1 (415) 555-0199" class="${inputClass()}">
                        ${errorTag('emergencyPhone')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">${escapeHtml(t('employees.modal.relationship'))}</label>
                        <input name="emergencyRelationship" type="text" value="${escapeHtml(data.emergencyContact?.relationship || '')}" placeholder="${escapeHtml(t('employees.modal.relationshipPlaceholder'))}" class="${inputClass()}">
                    </div>
                </div>
            </div>
        </form>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            ${escapeHtml(t('common.cancel'))}
        </button>
        <button type="submit" id="employee-submit-btn" form="employee-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60">
            ${escapeHtml(isEdit ? t('common.saveChanges') : t('employees.modal.createEmployee'))}
        </button>
    `;

    openModal({
        title: isEdit ? t('employees.modal.editTitle', { id: employee.id }) : t('employees.modal.addTitle'),
        subtitle: isEdit ? t('employees.modal.editSubtitle') : t('employees.modal.addSubtitle'),
        size: 'lg',
        bodyHtml,
        footerHtml,
        onMount:
            // Relie le formulaire, le téléversement de photo et l'envoi des données.
            (root) => {
            const form = root.querySelector('#employee-form');
            const submitBtn = root.querySelector('#employee-submit-btn');
            const fileInput = root.querySelector('#emp-photo-file');
            const urlInput = root.querySelector('#emp-photo-url');
            let isSubmitting = false;

            fileInput?.addEventListener('change',
                // Vérifie la taille de l'image choisie et la charge comme URL de données.
                (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 400 * 1024) {
                    toastError(t('validation.imageTooLarge'));
                    return;
                }
                const reader = new FileReader();
                // Place l'image chargée dans le champ de photo du formulaire.
                reader.onload = () => {
                    if (urlInput && typeof reader.result === 'string') {
                        urlInput.value = reader.result;
                    }
                };
                reader.readAsDataURL(file);
            });

            form?.addEventListener('submit',
                // Valide puis enregistre l'employé et son compte d'authentification.
                async (event) => {
                event.preventDefault();
                if (isSubmitting) return;

                applyFormErrors(form, {});
                const fd = new FormData(form);
                const payload = {
                    firstName: fd.get('firstName'),
                    lastName: fd.get('lastName'),
                    email: fd.get('email'),
                    phone: fd.get('phone'),
                    photo: fd.get('photo'),
                    gender: fd.get('gender'),
                    dateOfBirth: fd.get('dateOfBirth'),
                    address: fd.get('address'),
                    jobTitle: fd.get('jobTitle'),
                    departmentId: fd.get('departmentId'),
                    employmentType: fd.get('employmentType'),
                    hireDate: fd.get('hireDate'),
                    salary: fd.get('salary'),
                    status: fd.get('status'),
                    emergencyContact: {
                        name: fd.get('emergencyName'),
                        phone: fd.get('emergencyPhone'),
                        relationship: fd.get('emergencyRelationship'),
                    },
                };

                if (isEdit) {
                    try {
                        const saved = updateEmployee(employee.id, payload);
                        closeModal();
                        toastSuccess(t('employees.modal.updatedToast', { firstName: saved.firstName, lastName: saved.lastName }));
                        if (typeof onSaved === 'function') onSaved(saved);
                    } catch (err) {
                        if (err.errors) applyFormErrors(form, err.errors);
                        toastError(err.message || t('employees.modal.unableUpdate'));
                    }
                    return;
                }

                // Step 1: Validate locally before calling Laravel
                const validation = validateEmployeePayload(payload);
                if (!validation.valid) {
                    applyFormErrors(form, validation.errors);
                    toastError(t('validation.fixEmployeeFields'));
                    return;
                }

                isSubmitting = true;
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = t('employees.modal.creatingAccount');
                }

                // Step 2: Create Laravel authentication account first
                let account;
                try {
                    account = await createEmployeeAuthAccount({
                        firstName: payload.firstName,
                        lastName: payload.lastName,
                        email: payload.email,
                    });
                } catch (err) {
                    if (err.data?.errors) {
                        applyFormErrors(form, mapApiValidationErrors(err.data.errors));
                    }
                    toastError(err.message || t('employees.modal.failedCreateAuth'));
                    isSubmitting = false;
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = t('employees.modal.createEmployee');
                    }
                    return;
                }

                // Step 3: Save Employee HR record in Local Storage linked via authUserId
                try {
                    const saved = createEmployee({
                        ...payload,
                        authUserId: account.authUserId,
                    });
                    const tempPassword = account.temporaryPassword;
                    account.temporaryPassword = '';

                    closeModal();
                    if (typeof onSaved === 'function') onSaved(saved);

                    openCredentialsModal({
                        employee: saved,
                        email: account.email,
                        authUserId: account.authUserId,
                        temporaryPassword: tempPassword,
                    });
                } catch (err) {
                    isSubmitting = false;
                    closeModal();
                    openPartialFailureRecoveryModal({
                        account,
                        payload,
                        errorMessage: err.message || 'Local Storage write error.',
                        onSaved,
                    });
                    account.temporaryPassword = '';
                }
            });
        },
    });
}
