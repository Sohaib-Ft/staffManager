import { getAllDepartments } from '../services/department.service.js';
import {
    createEmployee,
    EMPLOYMENT_STATUSES,
    EMPLOYMENT_TYPES,
    GENDERS,
    updateEmployee,
} from '../services/employee.service.js';
import { escapeHtml, getTodayISO } from '../utils/helpers.js';
import { applyFormErrors } from '../utils/validation.js';
import { closeModal, openModal } from './modal.js';
import { toastError, toastSuccess } from './notification.js';

function inputClass() {
    return 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
}

function errorTag(name) {
    return `<p data-error-for="${name}" class="mt-1 hidden text-xs text-rose-600 dark:text-rose-400"></p>`;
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
        <button type="submit" form="employee-form" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30">
            ${isEdit ? 'Save changes' : 'Create employee'}
        </button>
    `;

    openModal({
        title: isEdit ? `Edit Employee · ${employee.id}` : 'Add New Employee',
        subtitle: isEdit ? 'Update personal, role, and compensation details.' : 'A unique employee ID will be assigned automatically.',
        size: 'lg',
        bodyHtml,
        footerHtml,
        onMount: (root) => {
            const form = root.querySelector('#employee-form');
            const fileInput = root.querySelector('#emp-photo-file');
            const urlInput = root.querySelector('#emp-photo-url');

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

            form?.addEventListener('submit', (event) => {
                event.preventDefault();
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

                try {
                    const saved = isEdit
                        ? updateEmployee(employee.id, payload)
                        : createEmployee(payload);
                    closeModal();
                    toastSuccess(
                        isEdit
                            ? `Updated ${saved.firstName} ${saved.lastName}.`
                            : `Added ${saved.firstName} ${saved.lastName} (${saved.id}).`
                    );
                    if (typeof onSaved === 'function') onSaved(saved);
                } catch (err) {
                    if (err.errors) {
                        applyFormErrors(form, err.errors);
                    }
                    toastError(err.message || 'Unable to save employee.');
                }
            });
        },
    });
}
