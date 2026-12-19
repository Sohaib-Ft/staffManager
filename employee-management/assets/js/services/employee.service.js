import { STORAGE_KEYS } from '../config/config.js';
import { toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern'];
export const EMPLOYMENT_STATUSES = ['Active', 'Inactive', 'On Leave', 'Terminated'];
export const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];

export function getAllEmployees() {
    return readCollection(STORAGE_KEYS.EMPLOYEES);
}

export function getEmployeeById(id) {
    return getAllEmployees().find((emp) => emp.id === id) || null;
}

export function getEmployeesEnriched() {
    const employees = getAllEmployees();
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    return employees.map((emp) => ({
        ...emp,
        fullName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
        departmentName: deptMap.get(emp.departmentId) || 'Unassigned',
    }));
}

export function validateEmployeePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'firstName', label: 'First name', value: payload.firstName, checks: [Rules.required] },
        { field: 'lastName', label: 'Last name', value: payload.lastName, checks: [Rules.required] },
        { field: 'email', label: 'Email', value: payload.email, checks: [Rules.required, Rules.email] },
        { field: 'phone', label: 'Phone number', value: payload.phone, checks: [Rules.required, Rules.phone] },
        { field: 'jobTitle', label: 'Job title', value: payload.jobTitle, checks: [Rules.required] },
        { field: 'departmentId', label: 'Department', value: payload.departmentId, checks: [Rules.required] },
        { field: 'employmentType', label: 'Employment type', value: payload.employmentType, checks: [Rules.required] },
        { field: 'hireDate', label: 'Hire date', value: payload.hireDate, checks: [Rules.required] },
        { field: 'salary', label: 'Salary', value: payload.salary, checks: [Rules.required, Rules.nonNegativeNumber] },
        { field: 'status', label: 'Employment status', value: payload.status, checks: [Rules.required] },
    ]);

    const normalizedEmail = String(payload.email || '').trim().toLowerCase();
    const duplicate = getAllEmployees().find(
        (emp) => emp.id !== editingId && String(emp.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (duplicate) {
        errors.email = 'An employee with this email address already exists.';
    }

    if (payload.emergencyContact?.phone && !Rules.phone(payload.emergencyContact.phone, 'Emergency phone')) {
        // valid optional emergency phone
    } else if (payload.emergencyContact?.phone) {
        errors.emergencyPhone = Rules.phone(payload.emergencyContact.phone, 'Emergency phone');
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

function normalizeEmployeeFields(payload) {
    return {
        firstName: String(payload.firstName || '').trim(),
        lastName: String(payload.lastName || '').trim(),
        email: String(payload.email || '').trim().toLowerCase(),
        phone: String(payload.phone || '').trim(),
        photo: String(payload.photo || '').trim(),
        gender: String(payload.gender || 'Prefer not to say').trim(),
        dateOfBirth: String(payload.dateOfBirth || '').trim(),
        address: String(payload.address || '').trim(),
        jobTitle: String(payload.jobTitle || '').trim(),
        departmentId: String(payload.departmentId || '').trim(),
        employmentType: String(payload.employmentType || 'Full-time').trim(),
        hireDate: String(payload.hireDate || '').trim(),
        salary: Number(payload.salary) || 0,
        status: String(payload.status || 'Active').trim(),
        emergencyContact: {
            name: String(payload.emergencyContact?.name || '').trim(),
            phone: String(payload.emergencyContact?.phone || '').trim(),
            relationship: String(payload.emergencyContact?.relationship || '').trim(),
        },
    };
}

export function createEmployee(payload) {
    const validation = validateEmployeePayload(payload);
    if (!validation.valid) {
        const err = new Error('Please fix the highlighted employee fields.');
        err.errors = validation.errors;
        throw err;
    }

    const employees = getAllEmployees();
    const employee = {
        id: generateUniqueId('EMP', employees, 4),
        ...normalizeEmployeeFields(payload),
    };

    writeCollection(STORAGE_KEYS.EMPLOYEES, [employee, ...employees]);

    logActivity({
        type: 'success',
        module: 'employees',
        title: 'Employee added',
        description: `Added ${employee.firstName} ${employee.lastName} (${employee.id}) as ${employee.jobTitle}.`,
    });

    return employee;
}

export function updateEmployee(id, payload) {
    const employees = getAllEmployees();
    const index = employees.findIndex((emp) => emp.id === id);
    if (index === -1) {
        throw new Error('Employee not found.');
    }

    const validation = validateEmployeePayload(payload, id);
    if (!validation.valid) {
        const err = new Error('Please fix the highlighted employee fields.');
        err.errors = validation.errors;
        throw err;
    }

    const updated = {
        ...employees[index],
        ...normalizeEmployeeFields(payload),
        id,
    };

    const next = [...employees];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.EMPLOYEES, next);

    logActivity({
        type: 'info',
        module: 'employees',
        title: 'Employee updated',
        description: `Updated profile for ${updated.firstName} ${updated.lastName} (${updated.id}).`,
    });

    return updated;
}

export function deleteEmployee(id) {
    const employees = getAllEmployees();
    const target = employees.find((emp) => emp.id === id);
    if (!target) {
        throw new Error('Employee not found.');
    }

    writeCollection(STORAGE_KEYS.EMPLOYEES, employees.filter((emp) => emp.id !== id));

    // Clean up orphaned attendance, leaves, and department manager references
    const attendance = readCollection(STORAGE_KEYS.ATTENDANCE).filter((a) => a.employeeId !== id);
    writeCollection(STORAGE_KEYS.ATTENDANCE, attendance);

    const leaves = readCollection(STORAGE_KEYS.LEAVES).filter((l) => l.employeeId !== id);
    writeCollection(STORAGE_KEYS.LEAVES, leaves);

    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS).map((d) => (
        d.managerId === id ? { ...d, managerId: '' } : d
    ));
    writeCollection(STORAGE_KEYS.DEPARTMENTS, departments);

    logActivity({
        type: 'warning',
        module: 'employees',
        title: 'Employee removed',
        description: `Deleted employee ${target.firstName} ${target.lastName} (${target.id}).`,
    });
}

export function exportEmployeesToCsv(employees = getEmployeesEnriched()) {
    const headers = [
        'Employee ID',
        'First Name',
        'Last Name',
        'Email',
        'Phone',
        'Gender',
        'Date of Birth',
        'Address',
        'Job Title',
        'Department',
        'Employment Type',
        'Hire Date',
        'Salary (USD)',
        'Status',
        'Emergency Contact',
        'Emergency Phone',
    ];

    const rows = employees.map((emp) => [
        emp.id,
        emp.firstName,
        emp.lastName,
        emp.email,
        emp.phone,
        emp.gender,
        emp.dateOfBirth,
        emp.address,
        emp.jobTitle,
        emp.departmentName || emp.departmentId,
        emp.employmentType,
        emp.hireDate,
        emp.salary,
        emp.status,
        emp.emergencyContact?.name || '',
        emp.emergencyContact?.phone || '',
    ]);

    toCsvAndDownload(`employees-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}
