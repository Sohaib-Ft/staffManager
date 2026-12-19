import { STORAGE_KEYS } from '../config/config.js';
import { generateUniqueId, readCollection, writeCollection } from '../utils/storage.js';

const MAX_ACTIVITIES = 100;

export function getAllActivities() {
    const items = readCollection(STORAGE_KEYS.ACTIVITIES);
    return items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
}

export function logActivity({ type = 'info', module = 'system', title, description = '', actor = 'Administrator' }) {
    const items = readCollection(STORAGE_KEYS.ACTIVITIES);
    const entry = {
        id: generateUniqueId('ACT', items),
        type,
        module,
        title,
        description,
        actor,
        timestamp: new Date().toISOString(),
    };
    const next = [entry, ...items].slice(0, MAX_ACTIVITIES);
    writeCollection(STORAGE_KEYS.ACTIVITIES, next);
    return entry;
}

export function clearActivities() {
    writeCollection(STORAGE_KEYS.ACTIVITIES, []);
}
