import { STORAGE_KEYS } from '../config/config.js';
import { t } from '../i18n/index.js';
import { getTodayISO } from '../utils/helpers.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';
import { Rules, validateFields } from '../utils/validation.js';
import { logActivity } from './activity.service.js';

// Retourne la liste brute de tous les départements enregistrés.
export function getAllDepartments() {
    return readCollection(STORAGE_KEYS.DEPARTMENTS);
}

// Recherche et retourne un département par son identifiant ou null s'il n'existe pas.
export function getDepartmentById(id) {
    return getAllDepartments().find((dept) => dept.id === id) || null;
}

// Enrichit chaque département avec le nom du responsable et le nombre de membres actifs ou totaux.
export function getDepartmentsWithCounts() {
    const departments = getAllDepartments();
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const counts = new Map();
    const activeCounts = new Map();

    for (const emp of employees) {
        if (!emp.departmentId) continue;
        counts.set(emp.departmentId, (counts.get(emp.departmentId) || 0) + 1);
        if (emp.status === 'Active') {
            activeCounts.set(emp.departmentId, (activeCounts.get(emp.departmentId) || 0) + 1);
        }
    }

    const empMap = new Map(employees.map((e) => [e.id, e]));

    return departments.map((dept) => {
        const manager = dept.managerId ? empMap.get(dept.managerId) || null : null;
        return {
            ...dept,
            employeeCount: counts.get(dept.id) || 0,
            activeEmployeeCount: activeCounts.get(dept.id) || 0,
            managerName: manager ? `${manager.firstName} ${manager.lastName}` : 'Unassigned',
        };
    });
}

// Valide les champs obligatoires d'un département et vérifie l'unicité de son nom.
export function validateDepartmentPayload(payload, editingId = null) {
    const { valid, errors } = validateFields([
        { field: 'name', label: t('departments.deptName'), value: payload.name, checks: [Rules.required] },
        { field: 'status', label: t('departments.colStatus'), value: payload.status, checks: [Rules.required] },
    ]);

    const normalizedName = String(payload.name || '').trim().toLowerCase();
    const duplicate = getAllDepartments().find(
        (d) => d.id !== editingId && String(d.name || '').trim().toLowerCase() === normalizedName
    );
    if (duplicate) {
        errors.name = t('validation.duplicateDepartmentName');
    }

    return {
        valid: valid && Object.keys(errors).length === 0,
        errors,
    };
}

// Crée un nouveau département validé et journalise l'opération.
export function createDepartment(payload) {
    const validation = validateDepartmentPayload(payload);
    if (!validation.valid) {
        const err = new Error(t('validation.fixDepartmentFields'));
        err.errors = validation.errors;
        throw err;
    }

    const departments = getAllDepartments();
    const department = {
        id: generateUniqueId('DEP', departments, 3),
        name: String(payload.name).trim(),
        description: String(payload.description || '').trim(),
        managerId: payload.managerId || '',
        createdAt: payload.createdAt || getTodayISO(),
        status: payload.status || 'Active',
    };

    writeCollection(STORAGE_KEYS.DEPARTMENTS, [...departments, department]);
    logActivity({
        type: 'info',
        module: 'departments',
        title: 'Department created',
        description: `Created department "${department.name}" (${department.id}).`,
    });

    return department;
}

// Met à jour un département existant après validation et enregistre l'activité.
export function updateDepartment(id, payload) {
    const departments = getAllDepartments();
    const index = departments.findIndex((d) => d.id === id);
    if (index === -1) {
        throw new Error(t('validation.departmentNotFound'));
    }

    const validation = validateDepartmentPayload(payload, id);
    if (!validation.valid) {
        const err = new Error(t('validation.fixDepartmentFields'));
        err.errors = validation.errors;
        throw err;
    }

    const updated = {
        ...departments[index],
        name: String(payload.name).trim(),
        description: String(payload.description || '').trim(),
        managerId: payload.managerId || '',
        createdAt: payload.createdAt || departments[index].createdAt,
        status: payload.status || departments[index].status,
    };

    const next = [...departments];
    next[index] = updated;
    writeCollection(STORAGE_KEYS.DEPARTMENTS, next);

    logActivity({
        type: 'info',
        module: 'departments',
        title: 'Department updated',
        description: `Updated department "${updated.name}" (${updated.id}).`,
    });

    return updated;
}

// Rattache une liste d'employés à un département cible et retourne le nombre de changements.
export function assignEmployeesToDepartment(departmentId, employeeIds = []) {
    const dept = getDepartmentById(departmentId);
    if (!dept) throw new Error(t('validation.targetDepartmentNotFound'));

    const idSet = new Set(employeeIds);
    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    let updatedCount = 0;

    const nextEmployees = employees.map((emp) => {
        if (idSet.has(emp.id) && emp.departmentId !== departmentId) {
            updatedCount += 1;
            return { ...emp, departmentId };
        }
        return emp;
    });

    writeCollection(STORAGE_KEYS.EMPLOYEES, nextEmployees);

    if (updatedCount > 0) {
        logActivity({
            type: 'info',
            module: 'departments',
            title: 'Employees assigned',
            description: `Assigned ${updatedCount} employee(s) to ${dept.name}.`,
        });
    }

    return updatedCount;
}

// Supprime un département en exigeant la réaffectation préalable de ses éventuels membres.
/**
 * Deletes a department safely. If employees still belong to it, requires a valid
 * `reassignToDepartmentId` (or throws a structured error).
 */
export function deleteDepartment(id, reassignToDepartmentId = null) {
    const departments = getAllDepartments();
    const target = departments.find((d) => d.id === id);
    if (!target) {
        throw new Error(t('validation.departmentNotFound'));
    }

    const employees = readCollection(STORAGE_KEYS.EMPLOYEES);
    const members = employees.filter((e) => e.departmentId === id);

    if (members.length > 0) {
        if (!reassignToDepartmentId || reassignToDepartmentId === id) {
            const err = new Error(t('validation.departmentHasEmployees', { name: target.name, count: members.length }));
            err.code = 'DEPARTMENT_HAS_EMPLOYEES';
            err.memberCount = members.length;
            throw err;
        }

        const replacementDept = departments.find((d) => d.id === reassignToDepartmentId);
        if (!replacementDept) {
            throw new Error(t('validation.invalidReassignDepartment'));
        }

        const nextEmployees = employees.map((e) => (
            e.departmentId === id ? { ...e, departmentId: replacementDept.id } : e
        ));
        writeCollection(STORAGE_KEYS.EMPLOYEES, nextEmployees);

        logActivity({
            type: 'warning',
            module: 'departments',
            title: 'Employees reassigned',
            description: `Reassigned ${members.length} employee(s) from ${target.name} to ${replacementDept.name}.`,
        });
    }

    writeCollection(
        STORAGE_KEYS.DEPARTMENTS,
        departments.filter((d) => d.id !== id)
    );

    logActivity({
        type: 'warning',
        module: 'departments',
        title: 'Department deleted',
        description: `Deleted department "${target.name}" (${target.id}).`,
    });
}
