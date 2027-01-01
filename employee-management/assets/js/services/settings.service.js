import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../config/config.js';
import { readStorage, writeStorage } from '../utils/storage.js';

// Fusionne les paramètres enregistrés avec les valeurs par défaut de l'application.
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

// Lit les paramètres de l'application depuis le stockage local avec valeurs par défaut.
export function getSettings() {
    const raw = readStorage(STORAGE_KEYS.SETTINGS, null);
    return mergeSettings(raw);
}

// Met à jour les paramètres sauvegardés puis applique immédiatement le thème et la barre latérale.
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

// Active ou désactive la classe CSS sombre sur la balise racine du document.
export function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
}

// Inverse le thème actuel entre clair et sombre et enregistre le choix.
export function toggleTheme() {
    const current = getSettings();
    const nextTheme = current.theme === 'dark' ? 'light' : 'dark';
    return updateSettings({ theme: nextTheme });
}

// Applique ou retire la classe CSS qui replie la barre latérale sur le corps de page.
export function applySidebarPreference(collapsed) {
    document.body.classList.toggle('sidebar-collapsed', Boolean(collapsed));
}

// Inverse l'état replié de la barre latérale et sauvegarde la préférence.
export function toggleSidebarCollapsed() {
    const current = getSettings();
    return updateSettings({ sidebarCollapsed: !current.sidebarCollapsed });
}
