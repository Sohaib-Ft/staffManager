const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+\d\s().-]{7,20}$/;

export function isRequired(value) {
    return value !== null && value !== undefined && String(value).trim().length > 0;
}

export function isValidEmail(value) {
    return EMAIL_REGEX.test(String(value || '').trim());
}

export function isValidPhone(value) {
    return PHONE_REGEX.test(String(value || '').trim());
}

export function isPositiveNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) && num >= 0;
}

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
    required: (value, label) => (!isRequired(value) ? `${label} is required.` : null),
    email: (value, label) => (isRequired(value) && !isValidEmail(value) ? `${label} must be a valid email address.` : null),
    phone: (value, label) => (isRequired(value) && !isValidPhone(value) ? `${label} must be a valid phone number.` : null),
    nonNegativeNumber: (value, label) => (isRequired(value) && !isPositiveNumber(value) ? `${label} must be a valid non-negative number.` : null),
};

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
