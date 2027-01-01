import { t } from '../i18n/index.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';

const VARIANT_STYLES = {
    success: {
        wrap: 'border-emerald-200 bg-white text-slate-900 dark:border-emerald-800/60 dark:bg-slate-900 dark:text-slate-100',
        iconWrap: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
        iconName: 'check-circle-2',
    },
    error: {
        wrap: 'border-rose-200 bg-white text-slate-900 dark:border-rose-800/60 dark:bg-slate-900 dark:text-slate-100',
        iconWrap: 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400',
        iconName: 'alert-circle',
    },
    warning: {
        wrap: 'border-amber-200 bg-white text-slate-900 dark:border-amber-800/60 dark:bg-slate-900 dark:text-slate-100',
        iconWrap: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
        iconName: 'alert-triangle',
    },
    info: {
        wrap: 'border-blue-200 bg-white text-slate-900 dark:border-blue-800/60 dark:bg-slate-900 dark:text-slate-100',
        iconWrap: 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400',
        iconName: 'info',
    },
};

// Crée le conteneur partagé des notifications s'il manque, puis le retourne.
function getContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'pointer-events-none fixed bottom-4 end-4 z-[80] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }
    return container;
}

// Affiche une notification temporaire et retourne sa fonction de fermeture.
export function showToast({ type = 'info', title = '', message = '', duration = 4000 } = {}) {
    const style = VARIANT_STYLES[type] || VARIANT_STYLES.info;
    const container = getContainer();

    const toast = document.createElement('div');
    toast.className = `pointer-events-auto animate-panel-enter flex items-start gap-3 rounded-xl border p-3.5 shadow-lg shadow-slate-900/10 dark:shadow-black/40 ${style.wrap}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    toast.innerHTML = `
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.iconWrap}">
            ${icon(style.iconName, 'h-4 w-4')}
        </span>
        <div class="min-w-0 flex-1 pt-0.5">
            ${title ? `<p class="text-sm font-semibold leading-5">${escapeHtml(title)}</p>` : ''}
            ${message ? `<p class="text-xs leading-5 text-slate-600 dark:text-slate-400 ${title ? 'mt-0.5' : ''}">${escapeHtml(message)}</p>` : ''}
        </div>
        <button type="button" class="toast-close rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label="${escapeHtml(t('toast.dismiss'))}">
            ${icon('x', 'h-4 w-4')}
        </button>
    `;

    // Masque la notification et la retire ensuite du document.
    const dismiss = () => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(4px)';
        toast.style.transition = 'opacity 140ms ease, transform 140ms ease';
        setTimeout(
            // Supprime le nœud une fois son animation de fermeture terminée.
            () => toast.remove(), 150);
    };

    toast.querySelector('.toast-close')?.addEventListener('click', dismiss);
    container.appendChild(toast);

    if (duration > 0) {
        setTimeout(dismiss, duration);
    }

    return dismiss;
}

// Affiche un message de réussite avec son titre par défaut.
export const toastSuccess = (message, title = t('toast.success')) => showToast({ type: 'success', title, message });
// Affiche un message d'erreur avec une durée prolongée.
export const toastError = (message, title = t('toast.error')) => showToast({ type: 'error', title, message, duration: 5500 });
// Affiche un message d'avertissement avec son titre par défaut.
export const toastWarning = (message, title = t('toast.warning')) => showToast({ type: 'warning', title, message });
// Affiche un message informatif avec son titre par défaut.
export const toastInfo = (message, title = t('toast.info')) => showToast({ type: 'info', title, message });
