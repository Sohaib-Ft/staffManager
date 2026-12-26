import { initAdminPage } from '../../components/layout.js';
import { confirmDialog } from '../../components/modal.js';
import { toastError, toastSuccess } from '../../components/notification.js';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../../config/config.js';
import { logActivity } from '../../services/activity.service.js';
import { syncAllApprovedLeavesToAttendance } from '../../services/attendance.service.js';
import { getSettings, updateSettings } from '../../services/settings.service.js';
import { downloadJsonFile, escapeHtml } from '../../utils/helpers.js';
import { icon } from '../../utils/icons.js';
import { loadDemoDataFresh } from '../../utils/seed.js';
import { readCollection, writeCollection, writeStorage } from '../../utils/storage.js';

let pageContext = null;

function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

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

// Renders the settings page with workspace, appearance, profile, and data sections.
function renderPage() {
    const content = document.getElementById('page-content');
    if (!content) return;

    const settings = getSettings();
    const user = pageContext?.user || {};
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
                <span>Workspace settings</span>
            </p>

            <!-- General Settings -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">General Settings</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Customize the application title, organization name, and brand mark.</p>

                <form id="general-settings-form" class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Application name</label>
                            <input name="appName" type="text" required value="${escapeHtml(settings.appName)}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Company name</label>
                            <input name="companyName" type="text" required value="${escapeHtml(settings.companyName)}" class="${inputClass()}">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Company logo (URL or upload)</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="companyLogo" id="company-logo-url" type="url" value="${escapeHtml(settings.companyLogo)}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                Upload Logo
                                <input id="company-logo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Save General Settings</button>
                    </div>
                </form>
            </section>

            <!-- Appearance -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance & Layout</h2>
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

            <!-- Administrator Profile -->
            <section id="profile" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Administrator Profile</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Display preferences for your workspace UI.</p>

                <div class="mt-4 flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                    ${icon('shield', 'mt-0.5 h-4 w-4 shrink-0')}
                    <p>Authentication credentials, passwords, and role authorization are managed exclusively by the <strong>Laravel Authentication Microservice</strong> and cannot be modified here.</p>
                </div>

                <form id="profile-settings-form" class="mt-5 space-y-4">
                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Authenticated email (read-only)</label>
                            <input type="email" readonly disabled value="${escapeHtml(user.email || '')}" class="mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Authenticated role (read-only)</label>
                            <input type="text" readonly disabled value="${escapeHtml(user.role || 'admin')}" class="mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Display name</label>
                            <input name="displayName" type="text" value="${escapeHtml(settings.adminProfile.displayName || user.name || '')}" placeholder="${escapeHtml(user.name || 'Administrator')}" class="${inputClass()}">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Job title / label</label>
                            <input name="title" type="text" value="${escapeHtml(settings.adminProfile.title || 'HR Administrator')}" class="${inputClass()}">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">Profile photo (URL or upload)</label>
                        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
                            <input name="photo" id="admin-photo-url" type="url" value="${escapeHtml(settings.adminProfile.photo || '')}" placeholder="https://..." class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            <label class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                Upload Photo
                                <input id="admin-photo-file" type="file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                    <div class="flex justify-end pt-1">
                        <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Save Profile</button>
                    </div>
                </form>
            </section>

            <!-- Data Management -->
            <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Data Management (Local Storage)</h2>
                        <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Business records are stored locally in this browser and are not synchronized across devices.</p>
                    </div>
                    <div class="flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${employeesCount} employees</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${departmentsCount} departments</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${attendanceCount} attendance</span>
                        <span class="rounded-md bg-slate-100 px-2 py-1 tabular-nums dark:bg-slate-800">${leavesCount} leaves</span>
                    </div>
                </div>

                <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button type="button" id="export-json-btn" class="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">Export Application Data</p>
                            <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Download all HR records and settings as JSON.</p>
                        </div>
                        ${icon('download', 'h-4 w-4 text-blue-600 dark:text-blue-400')}
                    </button>

                    <label class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                        <div>
                            <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">Import Application Data</p>
                            <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Restore employees, departments, attendance, and leaves from JSON.</p>
                        </div>
                        ${icon('upload', 'h-4 w-4 text-emerald-600 dark:text-emerald-400')}
                        <input id="import-json-file" type="file" accept="application/json,.json" class="hidden">
                    </label>

                    <button type="button" id="clear-data-btn" class="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-left transition-colors hover:bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 dark:hover:bg-amber-950/40">
                        <div>
                            <p class="text-xs font-semibold text-amber-800 dark:text-amber-300">Clear Business Data</p>
                            <p class="mt-0.5 text-[11px] text-amber-700/80 dark:text-amber-400/80">Remove all demo/business records to start with empty tables.</p>
                        </div>
                        ${icon('trash-2', 'h-4 w-4 text-amber-600 dark:text-amber-400')}
                    </button>

                    <button type="button" id="reset-app-btn" class="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/40 p-4 text-left transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20 dark:hover:bg-rose-950/40">
                        <div>
                            <p class="text-xs font-semibold text-rose-800 dark:text-rose-300">Reset Application Data</p>
                            <p class="mt-0.5 text-[11px] text-rose-700/80 dark:text-rose-400/80">Restore default settings and fresh demo dataset.</p>
                        </div>
                        ${icon('refresh-cw', 'h-4 w-4 text-rose-600 dark:text-rose-400')}
                    </button>
                </div>
            </section>
        </div>
    `;

    bindEvents();
}

function bindImageUpload(fileInputId, urlInputId) {
    document.getElementById(fileInputId)?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 400 * 1024) {
            toastError('Image must be smaller than 400 KB for Local Storage persistence.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const urlInput = document.getElementById(urlInputId);
            if (urlInput && typeof reader.result === 'string') {
                urlInput.value = reader.result;
            }
        };
        reader.readAsDataURL(file);
    });
}

function bindEvents() {
    bindImageUpload('company-logo-file', 'company-logo-url');
    bindImageUpload('admin-photo-file', 'admin-photo-url');

    document.getElementById('general-settings-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const appName = String(fd.get('appName') || '').trim();
        const companyName = String(fd.get('companyName') || '').trim();
        if (!appName || !companyName) {
            toastError('Application name and Company name are required.');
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
        toastSuccess('General settings saved.');
        renderPage();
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

    document.getElementById('profile-settings-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        updateSettings({
            adminProfile: {
                displayName: String(fd.get('displayName') || '').trim(),
                title: String(fd.get('title') || '').trim() || 'HR Administrator',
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
        toastSuccess('Administrator profile updated.');
        renderPage();
    });

    document.getElementById('export-json-btn')?.addEventListener('click', () => {
        downloadJsonFile(`staffmanager-backup-${new Date().toISOString().slice(0, 10)}.json`, getStorageSnapshot());
        toastSuccess('Application data exported as JSON.');
    });

    document.getElementById('import-json-file')?.addEventListener('change', async (e) => {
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
                throw new Error('Invalid backup JSON structure. Expected employees, departments, attendance, and leaves arrays.');
            }

            const confirmed = await confirmDialog({
                title: 'Import Application Data',
                message: `Import ${payload.employees.length} employee(s), ${payload.departments.length} department(s), ${payload.attendance.length} attendance record(s), and ${payload.leaves.length} leave request(s)? Existing Local Storage business data will be replaced.`,
                confirmLabel: 'Import & Replace',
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
            toastSuccess('Application data imported successfully.');
            renderPage();
        } catch (err) {
            toastError(err.message || 'Failed to import JSON file.');
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('clear-data-btn')?.addEventListener('click', async () => {
        const confirmed = await confirmDialog({
            title: 'Clear All Business Data',
            message: 'This will remove all employees, departments, attendance records, leave requests, and activity logs from Local Storage. Your settings will be preserved.',
            confirmLabel: 'Clear Data',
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
        toastSuccess('All business data cleared.');
        renderPage();
    });

    document.getElementById('reset-app-btn')?.addEventListener('click', async () => {
        const confirmed = await confirmDialog({
            title: 'Reset Application Data',
            message: 'This permanently erases your current Local Storage data and restores the fresh demo dataset and default settings.',
            confirmLabel: 'Reset Application',
            variant: 'danger',
            requireText: 'RESET',
        });
        if (!confirmed) return;

        writeStorage(STORAGE_KEYS.SETTINGS, structuredClone(DEFAULT_SETTINGS));
        loadDemoDataFresh();
        updateSettings(structuredClone(DEFAULT_SETTINGS));

        pageContext?.refreshShell?.();
        toastSuccess('Application reset to fresh demo dataset.');
        renderPage();
    });
}

initAdminPage({
    activePage: 'settings',
    title: 'Settings',
    breadcrumbs: [{ label: 'Settings' }],
    renderContent: (ctx) => {
        pageContext = ctx;
        renderPage();
    },
});
