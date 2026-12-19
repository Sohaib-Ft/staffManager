import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../config/config.js';
import { readStorage, writeStorage } from '../utils/storage.js';

function mergeSettings(raw) {
    const base = structuredClone(DEFAULT_SETTINGS);
    if (!raw || typeof raw !== 'object') return base;
    return {
        ...base,
        ...raw,
        adminProfile: {
            ...base.adminProfile,
            ...(raw.adminProfile && typeof raw.adminProfile === 'object' ? raw.adminProfile : {}),
        },
    };
}

export function getSettings() {
    const raw = readStorage(STORAGE_KEYS.SETTINGS, null);
    return mergeSettings(raw);
}

export function updateSettings(partial) {
    const current = getSettings();
    const next = mergeSettings({
        ...current,
        ...partial,
        adminProfile: {
            ...current.adminProfile,
            ...(partial.adminProfile || {}),
        },
    });
    writeStorage(STORAGE_KEYS.SETTINGS, next);
    applyTheme(next.theme);
    applySidebarPreference(next.sidebarCollapsed);
    return next;
}

export function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
}

export function toggleTheme() {
    const current = getSettings();
    const nextTheme = current.theme === 'dark' ? 'light' : 'dark';
    return updateSettings({ theme: nextTheme });
}

export function applySidebarPreference(collapsed) {
    document.body.classList.toggle('sidebar-collapsed', Boolean(collapsed));
}

export function toggleSidebarCollapsed() {
    const current = getSettings();
    return updateSettings({ sidebarCollapsed: !current.sidebarCollapsed });
}
