import { t } from '../i18n/index.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+\d\s().-]{7,20}$/;

// Vérifie qu'une valeur n'est ni nulle ni composée uniquement d'espaces.
export function isRequired(value) {
    return value !== null && value !== undefined && String(value).trim().length > 0;
}

// Vérifie que la chaîne correspond au format d'une adresse e-mail valide.
export function isValidEmail(value) {
    return EMAIL_REGEX.test(String(value || '').trim());
}

// Vérifie que la chaîne correspond à un numéro de téléphone valide.
export function isValidPhone(value) {
    return PHONE_REGEX.test(String(value || '').trim());
}

// Vérifie que la valeur est un nombre fini supérieur ou égal à zéro.
export function isPositiveNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) && num >= 0;
}

// Exécute une liste de règles de validation sur des champs et retourne les erreurs trouvées.
export function validateFields(rules) {
    const errors = {};
    for (const { field, label, value, checks } of rules) {
        for (const check of checks) {
            const message = check(value, label);
            if (message) {
                errors[field] = message;
                break;
            }
        }
    }
    return {
        valid: Object.keys(errors).length === 0,
        errors,
    };
}

export const Rules = {
    // Retourne une erreur si un champ obligatoire est vide.
    required: (value, label) => (!isRequired(value) ? t('validation.required', { label }) : null),
    // Retourne une erreur si la valeur non vide n'est pas un e-mail valide.
    email: (value, label) => (isRequired(value) && !isValidEmail(value) ? t('validation.email', { label }) : null),
    // Retourne une erreur si la valeur non vide n'est pas un numéro de téléphone valide.
    phone: (value, label) => (isRequired(value) && !isValidPhone(value) ? t('validation.phone', { label }) : null),
    // Retourne une erreur si la valeur non vide n'est pas un nombre positif ou nul.
    nonNegativeNumber: (value, label) => (isRequired(value) && !isPositiveNumber(value) ? t('validation.nonNegativeNumber', { label }) : null),
};

// Affiche les messages d'erreur sous les champs d'un formulaire et marque les entrées invalides.
export function applyFormErrors(formElement, errors = {}) {
    if (!formElement) return;
    formElement.querySelectorAll('[data-error-for]').forEach((el) => {
        const key = el.getAttribute('data-error-for');
        const msg = errors[key] || '';
        el.textContent = msg;
        el.classList.toggle('hidden', !msg);
    });

    formElement.querySelectorAll('input, select, textarea').forEach((input) => {
        const key = input.getAttribute('name');
        if (!key) return;
        const hasErr = Boolean(errors[key]);
        input.setAttribute('aria-invalid', String(hasErr));
        input.classList.toggle('border-rose-500', hasErr);
        input.classList.toggle('focus:border-rose-500', hasErr);
        input.classList.toggle('focus:ring-rose-500/20', hasErr);
    });
}
