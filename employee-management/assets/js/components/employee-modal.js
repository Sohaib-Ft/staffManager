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

function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

function errorTag(name) {
    return `<p data-error-for="${name}" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>`;
}

async function copyToClipboard(text, label) {
    try {
        await navigator.clipboard.writeText(text);
        toastSuccess(`${label} copied to clipboard.`);
    } catch {
        toastError('Clipboard access failed. Please copy the value manually.');
    }
}

/**
 * Displays the generated temporary credentials exactly once.
 * Clears the in-memory password reference and DOM text upon closing.
 */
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
                    <p class="font-bold tracking-wide uppercase">Employee Account Created Successfully</p>
                    <p class="mt-0.5 text-emerald-800 dark:text-emerald-300">Share these credentials securely with the employee for their first login.</p>
                </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <dl class="space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <dt class="text-slate-500 dark:text-slate-400">Employee</dt>
                        <dd class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(fullName)} <span class="font-mono text-[11px] text-slate-400">(${escapeHtml(employee.id)} · Auth #${escapeHtml(authUserId)})</span></dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">Email</dt>
                        <dd class="flex items-center gap-2">
                            <code id="cred-email" class="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100"></code>
                            <button type="button" id="copy-email-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                Copy Email
                            </button>
                        </dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">Temporary password</dt>
                        <dd class="flex items-center gap-2">
                            <code id="cred-password" class="select-all rounded bg-white px-2 py-1 font-mono text-xs font-bold tracking-wider text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"></code>
                            <button type="button" id="copy-password-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                Copy Password
                            </button>
                        </dd>
                    </div>
                    <div class="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                        <dt class="text-slate-500 dark:text-slate-400">Status</dt>
                        <dd class="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60">
                            Awaiting first login (password change required)
                        </dd>
                    </div>
                </dl>
            </div>
        </div>
    `;

    const footerHtml = `
        <button type="button" id="copy-all-creds-btn" class="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            Copy All Credentials
        </button>
        <button type="button" id="close-creds-btn" class="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            Done & Close
        </button>
    `;

    openModal({
        title: 'Temporary Login Credentials',
        subtitle: 'Communicate these credentials directly to the employee.',
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount: (root) => {
            const emailEl = root.querySelector('#cred-email');
            const passEl = root.querySelector('#cred-password');
            if (emailEl) emailEl.textContent = email;
            if (passEl) passEl.textContent = secretPassword;

            const finalizeClose = () => {
                secretPassword = '';
                if (passEl) passEl.textContent = '';
                closeModal();
            };

            root.querySelector('#copy-email-btn')?.addEventListener('click', () => {
                copyToClipboard(email, 'Email');
            });

            root.querySelector('#copy-password-btn')?.addEventListener('click', () => {
                copyToClipboard(secretPassword, 'Temporary password');
            });

            root.querySelector('#copy-all-creds-btn')?.addEventListener('click', () => {
                const summary = [
                    `Employee: ${fullName} (${employee.id})`,
                    `Email: ${email}`,
                    `Temporary password: ${secretPassword}`,
                    'Note: You will be required to change this password on your first login.',
                ].join('\n');
                copyToClipboard(summary, 'All credentials');
            });

            root.querySelector('#close-creds-btn')?.addEventListener('click', finalizeClose);
            root.querySelectorAll('[data-modal-close]').forEach((btn) => {
                btn.addEventListener('click', finalizeClose);
            });
        },
    });
}

/**
 * Shown only when Laravel created the auth account (`authUserId`) but saving the HR
 * record to browser Local Storage failed. Allows retrying Local Storage without
 * calling the Laravel account-creation endpoint a second time.
 */
function openPartialFailureRecoveryModal({ account, payload, errorMessage, onSaved }) {
    let secretPassword = String(account.temporaryPassword || '');

    const bodyHtml = `
        <div class="space-y-4">
            <div class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                ${icon('alert-triangle', 'mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400')}
                <div>
                    <p class="font-semibold">Partial Failure: Local Storage Save Failed</p>
                    <p class="mt-1">The Laravel authentication account (<strong>#${escapeHtml(account.authUserId)}</strong> for <strong>${escapeHtml(account.email)}</strong>) was created, but saving the employee HR record locally failed: <span class="font-medium">${escapeHtml(errorMessage)}</span></p>
                    <p class="mt-1">Retry saving the HR record below without creating a duplicate authentication account.</p>
                </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-slate-500 dark:text-slate-400">One-time temporary password:</span>
                    <div class="flex items-center gap-2">
                        <code id="recovery-password" class="select-all rounded bg-white px-2 py-1 font-mono font-bold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"></code>
                        <button type="button" id="recovery-copy-btn" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            Copy
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const footerHtml = `
        <button type="button" id="recovery-dismiss-btn" class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Close Without Saving HR Record
        </button>
        <button type="button" id="recovery-retry-btn" class="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            Retry Saving HR Record & Link Account
        </button>
    `;

    openModal({
        title: 'Complete Employee Linking',
        subtitle: `Auth account #${account.authUserId} is ready to link.`,
        size: 'md',
        bodyHtml,
        footerHtml,
        closeOnBackdrop: false,
        onMount: (root) => {
            const passEl = root.querySelector('#recovery-password');
            if (passEl) passEl.textContent = secretPassword;

            const clearSecret = () => {
                secretPassword = '';
                if (passEl) passEl.textContent = '';
            };

            root.querySelector('#recovery-copy-btn')?.addEventListener('click', () => {
                copyToClipboard(secretPassword, 'Temporary password');
            });

            root.querySelector('#recovery-dismiss-btn')?.addEventListener('click', () => {
                clearSecret();
                closeModal();
            });
            root.querySelectorAll('[data-modal-close]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    clearSecret();
                    closeModal();
                });
            });

            root.querySelector('#recovery-retry-btn')?.addEventListener('click', () => {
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
                    toastError(err.message || 'Retry failed. Please free browser storage space and try again.');
                }
            });
        },
    });
}

function mapApiValidationErrors(apiErrors) {
    if (!apiErrors || typeof apiErrors !== 'object') return {};
    const mapped = {};
    for (const [key, val] of Object.entries(apiErrors)) {
        mapped[key] = Array.isArray(val) ? val[0] : String(val);
    }
    return mapped;
}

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
                    <p>An Employee login account (<strong>user</strong> role) will be created automatically in Laravel for this email, with a secure one-time temporary password.</p>
                </div>
            ` : ''}

            <div>
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Personal Information</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">First name <span class="text-rose-500">*</span></label>
                        <input name="firstName" type="text" required value="${escapeHtml(data.firstName)}" placeholder="e.g. Nadia" class="${inputClass()}">
                        ${errorTag('firstName')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Last name <span class="text-rose-500">*</span></label>
                        <input name="lastName" type="text" required value="${escapeHtml(data.lastName)}" placeholder="e.g. Benali" class="${inputClass()}">
                        ${errorTag('lastName')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Email address <span class="text-rose-500">*</span></label>
                        <input name="email" type="email" required value="${escapeHtml(data.email)}" placeholder="name@company.com" class="${inputClass()}">
                        ${errorTag('email')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Phone number <span class="text-rose-500">*</span></label>
                        <input name="phone" type="tel" required value="${escapeHtml(data.phone)}" placeholder="+1 (415) 555-0100" class="${inputClass()}">
                        ${errorTag('phone')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Gender</label>
                        <select name="gender" class="${inputClass()}">
                            ${GENDERS.map((g) => `<option value="${escapeHtml(g)}" ${data.gender === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Date of birth</label>
                        <input name="dateOfBirth" type="date" value="${escapeHtml(data.dateOfBirth)}" class="${inputClass()}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Address</label>
                        <input name="address" type="text" value="${escapeHtml(data.address)}" placeholder="Street, city, state" class="${inputClass()}">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Profile photo (optional URL or upload)</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="emp-photo-url" type="url" value="${escapeHtml(data.photo)}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                Upload image
                                <input id="emp-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                </div>
            </div>

            <div class="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Employment Details</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Job title <span class="text-rose-500">*</span></label>
                        <input name="jobTitle" type="text" required value="${escapeHtml(data.jobTitle)}" placeholder="e.g. Senior Backend Engineer" class="${inputClass()}">
                        ${errorTag('jobTitle')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Department <span class="text-rose-500">*</span></label>
                        <select name="departmentId" required class="${inputClass()}">
                            <option value="">Select department</option>
                            ${departments.map((d) => `<option value="${escapeHtml(d.id)}" ${data.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
                        </select>
                        ${errorTag('departmentId')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Employment type <span class="text-rose-500">*</span></label>
                        <select name="employmentType" required class="${inputClass()}">
                            ${EMPLOYMENT_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${data.employmentType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                        </select>
                        ${errorTag('employmentType')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Employment status <span class="text-rose-500">*</span></label>
                        <select name="status" required class="${inputClass()}">
                            ${EMPLOYMENT_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${data.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                        ${errorTag('status')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Hire date <span class="text-rose-500">*</span></label>
                        <input name="hireDate" type="date" required value="${escapeHtml(data.hireDate)}" class="${inputClass()}">
                        ${errorTag('hireDate')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Annual salary (USD) <span class="text-rose-500">*</span></label>
                        <input name="salary" type="number" min="0" step="100" required value="${escapeHtml(data.salary)}" placeholder="95000" class="${inputClass()}">
                        ${errorTag('salary')}
                    </div>
                </div>
            </div>

            <div class="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Emergency Contact (Optional)</h3>
                <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Contact name</label>
                        <input name="emergencyName" type="text" value="${escapeHtml(data.emergencyContact?.name || '')}" placeholder="Full name" class="${inputClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Contact phone</label>
                        <input name="emergencyPhone" type="tel" value="${escapeHtml(data.emergencyContact?.phone || '')}" placeholder="+1 (415) 555-0199" class="${inputClass()}">
                        ${errorTag('emergencyPhone')}
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Relationship</label>
                        <input name="emergencyRelationship" type="text" value="${escapeHtml(data.emergencyContact?.relationship || '')}" placeholder="e.g. Spouse" class="${inputClass()}">
                    </div>
                </div>
            </div>
        </form>
    `;

    const footerHtml = `
        <button type="button" data-modal-close class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            Cancel
        </button>
        <button type="submit" id="employee-submit-btn" form="employee-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60">
            ${isEdit ? 'Save changes' : 'Create employee'}
        </button>
    `;

    openModal({
        title: isEdit ? `Edit Employee · ${employee.id}` : 'Add New Employee',
        subtitle: isEdit ? 'Update personal, role, and compensation details.' : 'Creates an HR record and linked authentication account.',
        size: 'lg',
        bodyHtml,
        footerHtml,
        onMount: (root) => {
            const form = root.querySelector('#employee-form');
            const submitBtn = root.querySelector('#employee-submit-btn');
            const fileInput = root.querySelector('#emp-photo-file');
            const urlInput = root.querySelector('#emp-photo-url');
            let isSubmitting = false;

            fileInput?.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 400 * 1024) {
                    toastError('Image must be smaller than 400 KB for Local Storage persistence.');
                    return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                    if (urlInput && typeof reader.result === 'string') {
                        urlInput.value = reader.result;
                    }
                };
                reader.readAsDataURL(file);
            });

            form?.addEventListener('submit', async (event) => {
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
                        toastSuccess(`Updated ${saved.firstName} ${saved.lastName}.`);
                        if (typeof onSaved === 'function') onSaved(saved);
                    } catch (err) {
                        if (err.errors) applyFormErrors(form, err.errors);
                        toastError(err.message || 'Unable to update employee.');
                    }
                    return;
                }

                // Step 1: Validate locally before calling Laravel
                const validation = validateEmployeePayload(payload);
                if (!validation.valid) {
                    applyFormErrors(form, validation.errors);
                    toastError('Please fix the highlighted employee fields.');
                    return;
                }

                isSubmitting = true;
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Creating account...';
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
                    toastError(err.message || 'Failed to create authentication account in Laravel.');
                    isSubmitting = false;
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Create employee';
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
                    // Laravel account exists, LocalStorage failed -> offer safe recovery without recreating auth account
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
