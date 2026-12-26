import { initEmployeePage } from '../../components/layout.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { changePassword } from '../../services/auth.service.js';
import { getEmployeeWithDepartment, updateEmployeeOwnPreferences } from '../../services/employee.service.js';
import { getSettings, updateSettings } from '../../services/settings.service.js';
import { formatDate } from '../../utils/formatters.js';
import { escapeHtml } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { applyFormErrors } from '../../utils/validation.js';

let pageContext = null;

function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

function readonlyClass() {
    return 'mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400';
}

function renderPage() {
    const content = document.getElementById('page-content');
    if (!content || !pageContext) return;

    const employee = getEmployeeWithDepartment(pageContext.getEmployee() || pageContext.employee);
    if (!employee) return;

    const user = pageContext.user || {};
    const settings = getSettings();

    content.innerHTML = `
        <div class="mx-auto max-w-4xl space-y-6">
            <p class="inline-flex items-center gap-3 px-2.5 py-2 text-xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    ${icon('settings', 'h-5 w-5')}
                </span>
                <span>My Settings</span>
            </p>

            <!-- Account Information (Read-only) -->
            <section id="profile" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Account &amp; Employment Identity</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Verified account and HR assignment details (managed by HR &amp; Authentication).</p>

                <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Full Name</label>
                        <input type="text" readonly disabled value="${escapeHtml(employee.fullName)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Email</label>
                        <input type="email" readonly disabled value="${escapeHtml(user.email || employee.email)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Role</label>
                        <input type="text" readonly disabled value="Employee" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Employee ID</label>
                        <input type="text" readonly disabled value="${escapeHtml(employee.id)}" class="${readonlyClass()} font-mono">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Department &amp; Job Title</label>
                        <input type="text" readonly disabled value="${escapeHtml(`${employee.departmentName} · ${employee.jobTitle}`)}" class="${readonlyClass()}">
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Status &amp; Hire Date</label>
                        <input type="text" readonly disabled value="${escapeHtml(`${employee.status} · ${formatDate(employee.hireDate)}`)}" class="${readonlyClass()}">
                    </div>
                </div>
            </section>

            <!-- Permitted Personal Contact Preferences -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Personal Contact Preferences</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Update your personal contact details, avatar, and emergency contact.</p>

                <form id="emp-profile-form" novalidate class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Phone number <span class="text-rose-500">*</span></label>
                            <input name="phone" type="tel" required value="${escapeHtml(employee.phone || '')}" class="${inputClass()}">
                            <p data-error-for="phone" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Address</label>
                            <input name="address" type="text" value="${escapeHtml(employee.address || '')}" placeholder="Street, city, state" class="${inputClass()}">
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Profile photo (URL or upload)</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="emp-self-photo-url" type="url" value="${escapeHtml(employee.photo || '')}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                Upload Photo
                                <input id="emp-self-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Emergency Contact Name</label>
                            <input name="emergencyName" type="text" value="${escapeHtml(employee.emergencyContact?.name || '')}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Emergency Phone</label>
                            <input name="emergencyPhone" type="tel" value="${escapeHtml(employee.emergencyContact?.phone || '')}" class="${inputClass()}">
                            <p data-error-for="emergencyPhone" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Relationship</label>
                            <input name="emergencyRelationship" type="text" value="${escapeHtml(employee.emergencyContact?.relationship || '')}" class="${inputClass()}">
                        </div>
                    </div>

                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Save Preferences</button>
                    </div>
                </form>
            </section>

            <!-- Appearance -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance &amp; Layout</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Choose your color theme and default desktop sidebar state.</p>

                <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Theme mode</label>
                        <div class="mt-2 grid grid-cols-2 gap-2.5">
                            <button type="button" data-theme-choice="light" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.theme === 'light' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('sun', 'h-4 w-4')}
                                <span>Light Mode</span>
                            </button>
                            <button type="button" data-theme-choice="dark" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.theme === 'dark' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('moon', 'h-4 w-4')}
                                <span>Dark Mode</span>
                            </button>
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Sidebar preference</label>
                        <div class="mt-2 grid grid-cols-2 gap-2.5">
                            <button type="button" data-sidebar-choice="expanded" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${!settings.sidebarCollapsed ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('panel-left-open', 'h-4 w-4')}
                                <span>Expanded</span>
                            </button>
                            <button type="button" data-sidebar-choice="collapsed" class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${settings.sidebarCollapsed ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}">
                                ${icon('panel-left-close', 'h-4 w-4')}
                                <span>Collapsed</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Security (Laravel Sanctum Change Password) -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Security &amp; Password</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Password changes are verified and stored directly by the Laravel Authentication Microservice.</p>

                <form id="emp-password-form" novalidate class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Current password</label>
                            <input name="current_password" type="password" autocomplete="current-password" required class="${inputClass()}">
                            <p data-error-for="current_password" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">New password</label>
                            <input name="password" type="password" autocomplete="new-password" required minlength="8" class="${inputClass()}">
                            <p data-error-for="password" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Confirm new password</label>
                            <input name="password_confirmation" type="password" autocomplete="new-password" required minlength="8" class="${inputClass()}">
                            <p data-error-for="password_confirmation" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" id="emp-change-pwd-btn" class="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700">
                            Update Password
                        </button>
                    </div>
                </form>
            </section>
        </div>
    `;

    bindEvents(employee);
}

function bindEvents(employee) {
    document.getElementById('emp-self-photo-file')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 400 * 1024) {
            toastError('Image must be smaller than 400 KB for Local Storage persistence.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const urlInput = document.getElementById('emp-self-photo-url');
            if (urlInput && typeof reader.result === 'string') {
                urlInput.value = reader.result;
            }
        };
        reader.readAsDataURL(file);
    });

    document.getElementById('emp-profile-form')?.addEventListener('submit', (e) => {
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
            toastSuccess('Personal contact preferences saved.');
            renderPage();
        } catch (err) {
            if (err.errors) applyFormErrors(form, err.errors);
            toastError(err.message || 'Unable to save preferences.');
        }
    });

    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const theme = btn.getAttribute('data-theme-choice');
            updateSettings({ theme });
            pageContext?.refreshShell?.();
            toastSuccess(`Switched to ${theme} mode.`);
            renderPage();
        });
    });

    document.querySelectorAll('[data-sidebar-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const collapsed = btn.getAttribute('data-sidebar-choice') === 'collapsed';
            updateSettings({ sidebarCollapsed: collapsed });
            pageContext?.refreshShell?.();
            toastSuccess(`Sidebar default set to ${collapsed ? 'collapsed' : 'expanded'}.`);
            renderPage();
        });
    });

    document.getElementById('emp-password-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const submitBtn = document.getElementById('emp-change-pwd-btn');
        applyFormErrors(form, {});

        const fd = new FormData(form);
        const currentPassword = String(fd.get('current_password') || '');
        const password = String(fd.get('password') || '');
        const passwordConfirmation = String(fd.get('password_confirmation') || '');

        const errors = {};
        if (!currentPassword) errors.current_password = 'Current password is required.';
        if (password.length < 8) errors.password = 'New password must be at least 8 characters.';
        if (password && currentPassword && password === currentPassword) {
            errors.password = 'New password must differ from your current password.';
        }
        if (password !== passwordConfirmation) errors.password_confirmation = 'Passwords do not match.';

        if (Object.keys(errors).length > 0) {
            applyFormErrors(form, errors);
            return;
        }

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Updating...';
        }

        try {
            await changePassword({ currentPassword, password, passwordConfirmation });
            form.reset();
            toastSuccess('Password updated via Laravel Authentication.');
        } catch (err) {
            const apiErrors = err.data?.errors;
            if (apiErrors && typeof apiErrors === 'object') {
                const mapped = {};
                for (const [k, v] of Object.entries(apiErrors)) {
                    mapped[k] = Array.isArray(v) ? v[0] : String(v);
                }
                applyFormErrors(form, mapped);
            }
            toastError(err.message || 'Unable to update password.');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Update Password';
            }
        }
    });
}

initEmployeePage({
    activePage: 'settings',
    title: 'Settings',
    breadcrumbs: [{ label: 'Settings' }],
    renderContent: (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
