import { STORAGE_KEYS } from '../config/config.js';

export const DEFAULT_LANGUAGE = 'en';

export const LANGUAGE_META = {
    en: {
        code: 'en',
        shortCode: 'EN',
        flag: '🇬🇧',
        label: 'English',
        nativeLabel: 'English',
        dir: 'ltr',
        intlLocale: 'en-US',
    },
    fr: {
        code: 'fr',
        shortCode: 'FR',
        flag: '🇫🇷',
        label: 'Français',
        nativeLabel: 'Français',
        dir: 'ltr',
        intlLocale: 'fr-FR',
    },
    ar: {
        code: 'ar',
        shortCode: 'AR',
        flag: '🇲🇦',
        label: 'العربية',
        nativeLabel: 'العربية',
        dir: 'rtl',
        intlLocale: 'ar-MA',
    },
};

export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGE_META);
export const LANGUAGE_OPTIONS = SUPPORTED_LANGUAGES.map((code) => LANGUAGE_META[code]);

const dictionaries = {};
const changeListeners = new Set();
let currentLanguage = DEFAULT_LANGUAGE;
let initPromise = null;

// Vérifie si le code de langue donné fait partie des langues prises en charge.
export function isSupportedLanguage(lang) {
    return typeof lang === 'string' && SUPPORTED_LANGUAGES.includes(lang);
}

// Retourne le code de langue valide ou la langue par défaut s'il est inconnu.
export function normalizeLanguage(lang) {
    return isSupportedLanguage(lang) ? lang : DEFAULT_LANGUAGE;
}

// Lit la langue enregistrée dans le stockage local ou renvoie l'anglais par défaut.
export function readStoredLanguage() {
    try {
        const stored = globalThis.localStorage?.getItem(STORAGE_KEYS.LANGUAGE);
        return normalizeLanguage(stored);
    } catch {
        return DEFAULT_LANGUAGE;
    }
}

// Sauvegarde la langue normalisée dans le stockage local du navigateur.
export function saveStoredLanguage(lang) {
    const normalized = normalizeLanguage(lang);
    try {
        globalThis.localStorage?.setItem(STORAGE_KEYS.LANGUAGE, normalized);
    } catch {
        // Ignore storage quota errors in restricted environments
    }
    return normalized;
}

// Applique l'attribut lang et la direction d'écriture sur la balise racine du document.
export function applyDocumentLanguage(lang = currentLanguage) {
    const meta = LANGUAGE_META[normalizeLanguage(lang)];
    if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.lang = meta.code;
        document.documentElement.dir = meta.dir;
    }
    return meta;
}

// Charge et met en cache le fichier JSON de traduction correspondant à la langue demandée.
async function loadLocaleDictionary(lang) {
    const code = normalizeLanguage(lang);
    if (dictionaries[code]) {
        return dictionaries[code];
    }

    const localeUrl = new URL(`./locales/${code}.json`, import.meta.url);
    let data = {};

    if (localeUrl.protocol === 'file:') {
        const { readFile } = await import('node:fs/promises');
        const { fileURLToPath } = await import('node:url');
        const raw = await readFile(fileURLToPath(localeUrl), 'utf8');
        data = JSON.parse(raw);
    } else {
        const response = await fetch(localeUrl.href, { cache: 'no-cache' });
        if (!response.ok) {
            throw new Error(`Failed to load locale dictionary "${code}" (${response.status}).`);
        }
        data = await response.json();
    }

    dictionaries[code] = data;
    return data;
}

// Parcourt un objet de traduction selon une clé pointée pour trouver sa valeur.
function resolveKey(dict, key) {
    if (!dict || typeof key !== 'string') return undefined;
    const parts = key.split('.');
    let node = dict;
    for (const part of parts) {
        if (node && typeof node === 'object' && Object.prototype.hasOwnProperty.call(node, part)) {
            node = node[part];
        } else {
            return undefined;
        }
    }
    return node;
}

// Remplace les variables entre doubles accolades dans un texte par leurs valeurs.
function interpolate(template, params) {
    if (typeof template !== 'string' || !params) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (_match, token) => (
        Object.prototype.hasOwnProperty.call(params, token) && params[token] !== undefined && params[token] !== null
            ? String(params[token])
            : ''
    ));
}

// Initialise une seule fois le dictionnaire et la langue active au démarrage.
export async function initI18n(preferredLang = null) {
    if (!initPromise) {
        initPromise = (async () => {
            const initial = normalizeLanguage(preferredLang || readStoredLanguage());
            await loadLocaleDictionary(DEFAULT_LANGUAGE);
            if (initial !== DEFAULT_LANGUAGE) {
                try {
                    await loadLocaleDictionary(initial);
                } catch (err) {
                    console.warn('Unable to load preferred locale; falling back to English.', err);
                    currentLanguage = DEFAULT_LANGUAGE;
                    applyDocumentLanguage(DEFAULT_LANGUAGE);
                    return DEFAULT_LANGUAGE;
                }
            }
            currentLanguage = initial;
            applyDocumentLanguage(initial);
            return initial;
        })();
    }
    return initPromise;
}

// Change la langue active, charge son dictionnaire et avertit les composants abonnés.
export async function setLanguage(nextLang) {
    const target = normalizeLanguage(nextLang);
    await loadLocaleDictionary(DEFAULT_LANGUAGE);
    await loadLocaleDictionary(target);

    currentLanguage = target;
    saveStoredLanguage(target);
    const meta = applyDocumentLanguage(target);

    const detail = { lang: target, dir: meta.dir, intlLocale: meta.intlLocale };
    for (const listener of changeListeners) {
        try {
            listener(detail);
        } catch (err) {
            console.error('Language change listener error:', err);
        }
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('ems:language-changed', { detail }));
    }

    return meta;
}

// Retourne le code de la langue actuellement active.
export function getLanguage() {
    return currentLanguage;
}

// Retourne les métadonnées complètes d'une langue donnée.
export function getLanguageMeta(lang = currentLanguage) {
    return LANGUAGE_META[normalizeLanguage(lang)];
}

// Retourne la direction d'écriture ('ltr' ou 'rtl') associée à la langue.
export function getDirection(lang = currentLanguage) {
    return getLanguageMeta(lang).dir;
}

// Indique si la langue donnée s'écrit de droite à gauche.
export function isRTL(lang = currentLanguage) {
    return getDirection(lang) === 'rtl';
}

// Retourne l'identifiant de locale Intl utilisé pour formater dates et nombres.
export function getIntlLocale(lang = currentLanguage) {
    return getLanguageMeta(lang).intlLocale;
}

// Enregistre un écouteur appelé à chaque changement de langue et renvoie sa fonction de désinscription.
export function onLanguageChange(callback) {
    if (typeof callback !== 'function') return () => {};
    changeListeners.add(callback);
    return () => changeListeners.delete(callback);
}

// Traduit une clé pointée dans la langue active avec repli sur l'anglais et interpolation.
/**
 * Translates a dot-separated key in the active language, falling back to English
 * and finally to `params.defaultValue` or the key itself.
 */
export function t(key, params = null) {
    const activeDict = dictionaries[currentLanguage];
    const fallbackDict = dictionaries[DEFAULT_LANGUAGE];
    let raw = resolveKey(activeDict, key);
    if (raw === undefined) {
        raw = resolveKey(fallbackDict, key);
    }
    if (raw === undefined) {
        return params && params.defaultValue !== undefined ? String(params.defaultValue) : String(key);
    }
    if (typeof raw === 'string') {
        return interpolate(raw, params);
    }
    return raw;
}

// Traduit un statut d'employé, de présence ou de congé dans la langue active.
export function translateStatus(status) {
    if (!status) return t('status.Unknown');
    const translated = t(`status.${status}`, { defaultValue: status });
    return typeof translated === 'string' ? translated : String(status);
}

// Traduit un type de congé dans la langue active.
export function translateLeaveType(leaveType) {
    if (!leaveType) return '';
    const translated = t(`leaveTypes.${leaveType}`, { defaultValue: leaveType });
    return typeof translated === 'string' ? translated : String(leaveType);
}

// Traduit une option de genre dans la langue active.
export function translateGender(gender) {
    if (!gender) return '';
    const translated = t(`genders.${gender}`, { defaultValue: gender });
    return typeof translated === 'string' ? translated : String(gender);
}

// Génère la liste des douze mois avec leur numéro et leur nom localisé.
export function getLocalizedMonths(lang = currentLanguage) {
    const locale = getIntlLocale(lang);
    const formatter = new Intl.DateTimeFormat(locale, { month: 'long' });
    return Array.from({ length: 12 }, (_, idx) => {
        const value = String(idx + 1).padStart(2, '0');
        const label = formatter.format(new Date(2026, idx, 1));
        return {
            value,
            label: label.charAt(0).toUpperCase() + label.slice(1),
        };
    });
}

// Applique les traductions aux éléments HTML portant des attributs data-i18n.
/**
 * Translates static HTML elements marked with data-i18n* attributes in place,
 * preserving form input values.
 */
export function applyDomTranslations(root = typeof document !== 'undefined' ? document : null) {
    if (!root) return;

    root.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (key) el.textContent = t(key);
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (key) el.setAttribute('placeholder', t(key));
    });

    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const key = el.getAttribute('data-i18n-title');
        if (key) el.setAttribute('title', t(key));
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
        const key = el.getAttribute('data-i18n-aria-label');
        if (key) el.setAttribute('aria-label', t(key));
    });
}

// Initialize synchronously via top-level await so `t(...)` works immediately on import.
await initI18n();
