/**
 * Centralized Local Storage layer with safe JSON parsing, corruption recovery,
 * and unique ID generation. Business data only — never stores credentials or roles.
 */

export function readStorage(key, fallback = null) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) {
            return fallback;
        }
        const parsed = JSON.parse(raw);
        return parsed === null ? fallback : parsed;
    } catch (error) {
        console.warn(`Corrupted Local Storage value for "${key}", recovering with fallback.`, error);
        return fallback;
    }
}

export function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error(`Failed to write Local Storage key "${key}".`, error);
        throw new Error('Unable to save changes to browser storage. Storage quota may be full.');
    }
}

export function removeStorage(key) {
    try {
        localStorage.removeItem(key);
    } catch (error) {
        console.warn(`Failed to remove Local Storage key "${key}".`, error);
    }
}

export function hasStorageKey(key) {
    try {
        return localStorage.getItem(key) !== null;
    } catch {
        return false;
    }
}

export function readCollection(key) {
    const data = readStorage(key, []);
    if (!Array.isArray(data)) {
        console.warn(`Expected array for "${key}", resetting to empty array.`);
        writeStorage(key, []);
        return [];
    }
    return data;
}

export function writeCollection(key, items) {
    if (!Array.isArray(items)) {
        throw new Error(`Invalid collection payload for "${key}".`);
    }
    return writeStorage(key, items);
}

/**
 * Generates sequential human-friendly IDs like EMP-0001 while guaranteeing uniqueness
 * even after deletions.
 */
export function generateUniqueId(prefix, existingItems = [], padLength = 4) {
    const pattern = new RegExp(`^${prefix}-(\\d+)$`);
    let maxNumeric = 0;

    for (const item of existingItems) {
        if (!item || typeof item.id !== 'string') continue;
        const match = item.id.match(pattern);
        if (match) {
            const num = Number.parseInt(match[1], 10);
            if (num > maxNumeric) maxNumeric = num;
        }
    }

    let candidateNumber = maxNumeric + 1;
    const existingSet = new Set(existingItems.map((item) => item?.id));

    let candidate = `${prefix}-${String(candidateNumber).padStart(padLength, '0')}`;
    while (existingSet.has(candidate)) {
        candidateNumber += 1;
        candidate = `${prefix}-${String(candidateNumber).padStart(padLength, '0')}`;
    }

    return candidate;
}
