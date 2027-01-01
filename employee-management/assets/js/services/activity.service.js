import { STORAGE_KEYS } from '../config/config.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';

const MAX_ACTIVITIES = 100;

// Retourne toutes les activités enregistrées triées de la plus récente à la plus ancienne.
export function getAllActivities() {
    const items = readCollection(STORAGE_KEYS.ACTIVITIES);
    return items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
}

// Filtre les activités qui concernent directement un employé donné.
export function getEmployeeActivities(employee) {
    if (!employee || !employee.id) return [];
    const fullName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();

    return getAllActivities().filter((act) => {
        if (act.employeeId) {
            return act.employeeId === employee.id;
        }
        if (act.module === 'settings' || act.module === 'departments') {
            return false;
        }
        const desc = String(act.description || '');
        if (desc.includes(employee.id)) return true;
        if (fullName && desc.includes(fullName)) return true;
        return false;
    });
}

// Enregistre une nouvelle entrée d'activité horodatée en limitant le journal à cent entrées.
export function logActivity({
    type = 'info',
    module = 'system',
    title,
    description = '',
    actor = 'Administrator',
    employeeId = '',
}) {
    const items = readCollection(STORAGE_KEYS.ACTIVITIES);
    const entry = {
        id: generateUniqueId('ACT', items),
        type,
        module,
        title,
        description,
        actor,
        employeeId: employeeId || '',
        timestamp: new Date().toISOString(),
    };
    const next = [entry, ...items].slice(0, MAX_ACTIVITIES);
    writeCollection(STORAGE_KEYS.ACTIVITIES, next);
    return entry;
}

// Vide complètement l'historique des activités enregistrées.
export function clearActivities() {
    writeCollection(STORAGE_KEYS.ACTIVITIES, []);
}
