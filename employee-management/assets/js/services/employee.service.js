import { STORAGE_KEYS } from '../config/config.js';
import { t } from '../i18n/index.js';
import { toCsvAndDownload } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern'];
export const EMPLOYMENT_STATUSES = ['Active', 'Inactive', 'On Leave', 'Terminated'];
export const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];

// Retourne tous les employés enregistrés dans le stockage local.
export function getAllEmployees() {
    return readCollection(STORAGE_KEYS.EMPLOYEES);
}

// Recherche un employé par son identifiant métier ou renvoie null.
export function getEmployeeById(id) {
    return getAllEmployees().find((emp) => emp.id === id) || null;
}

// Retrouve l'employé lié à un identifiant de compte d'authentification Laravel.
export function getEmployeeByAuthUserId(authUserId) {
    const numericId = Number(authUserId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
        return null;
    }
    return getAllEmployees().find(
        (emp) => emp.authUserId !== null && emp.authUserId !== undefined && Number(emp.authUserId) === numericId
    ) || null;
}

// Enrichit un objet employé avec son nom complet et le nom de son département.
export function getEmployeeWithDepartment(employee) {
    if (!employee) return null;
    const departments = readCollection(STORAGE_KEYS.DEPARTMENTS);
    const deptName = departments.find((d) => d.id === employee.departmentId)?.name || 'Unassigned';
    return {
        ...employee,
        fullName: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
        departmentName: deptName,
    };
}

// Retourne tous les employés enrichis avec leur nom complet et leur département.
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

// Analyse et valide un identifiant utilisateur d'authentification sous forme d'entier positif.
function parseAuthUserId(value) {
    if (value === undefined || value === null || value === '') {
        return null;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        return Number.NaN;
    }
    return parsed;
}

// Valide les données d'un employé ainsi que l'unicité de son e-mail et de son compte lié.
export function validateEmployeePayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'firstName', label: t('employees.modal.firstName'), value: payload.firstName, checks: [Rules.required] },
        { field: 'lastName', label: t('employees.modal.lastName'), value: payload.lastName, checks: [Rules.required] },
        { field: 'email', label: t('employees.modal.emailAddress'), value: payload.email, checks: [Rules.required, Rules.email] },
        { field: 'phone', label: t('employees.modal.phoneNumber'), value: payload.phone, checks: [Rules.required, Rules.phone] },
        { field: 'jobTitle', label: t('employees.modal.jobTitle'), value: payload.jobTitle, checks: [Rules.required] },
        { field: 'departmentId', label: t('employees.modal.department'), value: payload.departmentId, checks: [Rules.required] },
        { field: 'employmentType', label: t('employees.modal.employmentType'), value: payload.employmentType, checks: [Rules.required] },
        { field: 'hireDate', label: t('employees.modal.hireDate'), value: payload.hireDate, checks: [Rules.required] },
        { field: 'salary', label: t('employees.colSalary'), value: payload.salary, checks: [Rules.required, Rules.nonNegativeNumber] },
        { field: 'status', label: t('employees.modal.employmentStatus'), value: payload.status, checks: [Rules.required] },
    ]);

    const normalizedEmail = String(payload.email || '').trim().toLowerCase();
    const duplicate = getAllEmployees().find(
        (emp) => emp.id !== editingId && String(emp.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (duplicate) {
        errors.email = t('validation.duplicateEmployeeEmail');
    }

    const authUserId = parseAuthUserId(payload.authUserId);
    if (Number.isNaN(authUserId)) {
        errors.authUserId = t('validation.invalidAuthUserId');
    } else if (authUserId !== null) {
        const duplicateAuthLink = getAllEmployees().find(
            (emp) => emp.id !== editingId
                && emp.authUserId !== null
                && emp.authUserId !== undefined
                && Number(emp.authUserId) === authUserId
        );
        if (duplicateAuthLink) {
            errors.authUserId = t('validation.duplicateAuthLink', { id: authUserId, employeeId: duplicateAuthLink.id });
        }
    }

    if (payload.emergencyContact?.phone) {
        const phoneErr = Rules.phone(payload.emergencyContact.phone, t('employees.modal.contactPhone'));
        if (phoneErr) {
            errors.emergencyPhone = phoneErr;
        }
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

// Nettoie et normalise les champs d'un employé avant sa sauvegarde.
function normalizeEmployeeFields(payload) {
    const authUserId = parseAuthUserId(payload.authUserId);

    return {
        authUserId: Number.isNaN(authUserId) ? null : authUserId,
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

// Crée un nouvel employé validé, vérifie son écriture et journalise son ajout.
export function createEmployee(payload) {
    const validation = validateEmployeePayload(payload);
    if (!validation.valid) {
        const err = new Error(t('validation.fixEmployeeFields'));
        err.errors = validation.errors;
        throw err;
    }

    const employees = getAllEmployees();
    const employee = {
        id: generateUniqueId('EMP', employees, 4),
        ...normalizeEmployeeFields(payload),
    };

    writeCollection(STORAGE_KEYS.EMPLOYEES, [employee, ...employees]);

    const verified = getEmployeeById(employee.id);
    if (!verified) {
        throw new Error(t('validation.employeeSaveVerifyFailed'));
    }

    logActivity({
        type: 'success',
        module: 'employees',
        title: 'Employee added',
        description: `Added ${employee.firstName} ${employee.lastName} (${employee.id}) as ${employee.jobTitle}.`,
    });

    return verified;
}

// Met à jour la fiche d'un employé existant en conservant son lien d'authentification.
export function updateEmployee(id, payload) {
    const employees = getAllEmployees();
    const index = employees.findIndex((emp) => emp.id === id);
    if (index === -1) {
        throw new Error(t('validation.employeeNotFound'));
    }

    const mergedPayload = {
        ...payload,
        authUserId: payload.authUserId !== undefined ? payload.authUserId : employees[index].authUserId,
    };

    const validation = validateEmployeePayload(mergedPayload, id);
    if (!validation.valid) {
        const err = new Error(t('validation.fixEmployeeFields'));
        err.errors = validation.errors;
        throw err;
    }

    const updated = {
        ...employees[index],
        ...normalizeEmployeeFields(mergedPayload),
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
        employeeId: updated.id,
    });

    return updated;
}

// Met à jour uniquement les coordonnées personnelles modifiables par l'employé lui-même.
/**
 * Updates only explicitly permitted self-service personal contact preferences
 * for the authenticated employee. Restricted HR fields are never modified here.
 */
export function updateEmployeeOwnPreferences(employeeId, payload = {}) {
    const employees = getAllEmployees();
    const index = employees.findIndex((emp) => emp.id === employeeId);
    if (index === -1) {
        throw new Error(t('validation.employeeProfileNotFound'));
    }

    const { valid, errors } = validateFields([
        { field: 'phone', label: t('employees.modal.phoneNumber'), value: payload.phone, checks: [Rules.required, Rules.phone] },
    ]);

    if (payload.emergencyContact?.phone) {
        const errMsg = Rules.phone(payload.emergencyContact.phone, t('employees.modal.contactPhone'));
        if (errMsg) errors.emergencyPhone = errMsg;
    }

    if (!valid || Object.keys(errors).length > 0) {
        const err = new Error(t('validation.fixEmployeeFields'));
        err.errors = errors;
        throw err;
    }

    const current = employees[index];
    const updated = {
        ...current,
        phone: String(payload.phone || '').trim(),
        address: String(payload.address ?? current.address ?? '').trim(),
        photo: String(payload.photo ?? current.photo ?? '').trim(),
        emergencyContact: {
            name: String(payload.emergencyContact?.name ?? current.emergencyContact?.name ?? '').trim(),
            phone: String(payload.emergencyContact?.phone ?? current.emergencyContact?.phone ?? '').trim(),
            relationship: String(payload.emergencyContact?.relationship ?? current.emergencyContact?.relationship ?? '').trim(),
        },
    };

    const next = [...employees];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.EMPLOYEES, next);

    const fullName = `${updated.firstName} ${updated.lastName}`.trim();
    logActivity({
        type: 'info',
        module: 'employees',
        title: 'Profile preferences updated',
        description: `${fullName} (${updated.id}) updated personal contact preferences.`,
        actor: fullName || 'Employee',
        employeeId: updated.id,
    });

    return updated;
}

// Associe un compte d'authentification Laravel à un employé sans doublon de liaison.
export function linkEmployeeAuthAccount(employeeId, authUserId) {
    const employees = getAllEmployees();
    const index = employees.findIndex((emp) => emp.id === employeeId);
    if (index === -1) {
        throw new Error(t('validation.employeeNotFound'));
    }

    const parsedId = parseAuthUserId(authUserId);
    if (parsedId === null || Number.isNaN(parsedId)) {
        throw new Error(t('validation.invalidAuthUserId'));
    }

    const existingOwner = getEmployeeByAuthUserId(parsedId);
    if (existingOwner && existingOwner.id !== employeeId) {
        throw new Error(t('validation.duplicateAuthLink', { id: parsedId, employeeId: existingOwner.id }));
    }

    const next = [...employees];
    next[index] = {
        ...employees[index],
        authUserId: parsedId,
    };
    writeCollection(STORAGE_KEYS.EMPLOYEES, next);

    logActivity({
        type: 'info',
        module: 'employees',
        title: 'Employee account linked',
        description: `Linked ${next[index].firstName} ${next[index].lastName} (${employeeId}) to auth account #${parsedId}.`,
    });

    return next[index];
}

// Supprime un employé ainsi que ses pointages, congés et mandats de responsable associés.
export function deleteEmployee(id) {
    const employees = getAllEmployees();
    const target = employees.find((emp) => emp.id === id);
    if (!target) {
        throw new Error(t('validation.employeeNotFound'));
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

// Exporte la liste des employés fournie au format CSV téléchargeable.
export function exportEmployeesToCsv(employees = getEmployeesEnriched()) {
    const headers = [
        'Employee ID',
        'Auth User ID',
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
        emp.authUserId ?? '',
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
