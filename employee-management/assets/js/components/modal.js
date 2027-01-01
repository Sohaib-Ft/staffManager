import { t } from '../i18n/index.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';

const SIZE_CLASSES = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
};

let activeCleanup = null;

// Crée la racine des fenêtres modales si elle manque, puis la retourne.
function getModalRoot() {
    let root = document.getElementById('modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'modal-root';
        document.body.appendChild(root);
    }
    return root;
}

// Ferme la fenêtre modale, nettoie ses écouteurs et restaure le défilement.
export function closeModal() {
    if (activeCleanup) {
        activeCleanup();
        activeCleanup = null;
    }
    const root = document.getElementById('modal-root');
    if (root) {
        root.innerHTML = '';
    }
    document.body.classList.remove('overflow-hidden');
}

// Affiche une fenêtre modale et configure son contenu, sa fermeture et son focus.
export function openModal({
    title = '',
    subtitle = '',
    bodyHtml = '',
    footerHtml = '',
    size = 'lg',
    onMount = null,
    closeOnBackdrop = true,
} = {}) {
    closeModal();

    const root = getModalRoot();
    const widthClass = SIZE_CLASSES[size] || SIZE_CLASSES.lg;
    const previousFocus = document.activeElement;

    root.innerHTML = `
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div data-modal-backdrop class="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity"></div>
            <div class="animate-panel-enter relative z-10 flex max-h-[90vh] w-full ${widthClass} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
                <header class="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                    <div class="min-w-0">
                        <h2 id="modal-title" class="text-base font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(title)}</h2>
                        ${subtitle ? `<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(subtitle)}</p>` : ''}
                    </div>
                    <button type="button" data-modal-close class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label="${escapeHtml(t('modal.close'))}">
                        ${icon('x', 'h-4 w-4')}
                    </button>
                </header>
                <div id="modal-body" class="flex-1 overflow-y-auto px-6 py-5">
                    ${bodyHtml}
                </div>
                ${footerHtml ? `<footer id="modal-footer" class="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">${footerHtml}</footer>` : ''}
            </div>
        </div>
    `;

    document.body.classList.add('overflow-hidden');

    // Ferme la fenêtre lorsque l'utilisateur appuie sur Échap.
    const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
            closeModal();
        }
    };
    document.addEventListener('keydown', handleKeyDown);

    root.querySelectorAll('[data-modal-close]').forEach(
        // Relie chaque bouton de fermeture à la fermeture de la fenêtre.
        (btn) => {
        btn.addEventListener('click', closeModal);
    });

    if (closeOnBackdrop) {
        root.querySelector('[data-modal-backdrop]')?.addEventListener('click', closeModal);
    }

    // Retire l'écouteur clavier et restitue le focus à l'élément précédent.
    activeCleanup = () => {
        document.removeEventListener('keydown', handleKeyDown);
        if (previousFocus && typeof previousFocus.focus === 'function') {
            previousFocus.focus();
        }
    };

    if (typeof onMount === 'function') {
        onMount(root);
    }

    return root;
}

// Affiche une confirmation asynchrone et peut exiger la saisie d'un texte précis.
export function confirmDialog({
    title = t('modal.confirmAction'),
    message = t('modal.areYouSure'),
    confirmLabel = t('common.confirm'),
    cancelLabel = t('common.cancel'),
    variant = 'danger',
    requireText = '',
} = {}) {
    return new Promise(
        // Résout la promesse selon le choix fait dans la fenêtre de confirmation.
        (resolve) => {
        let settled = false;
        // Ferme la fenêtre et résout la promesse une seule fois.
        const finish = (result) => {
            if (settled) return;
            settled = true;
            closeModal();
            resolve(result);
        };

        const confirmBtnStyle = variant === 'danger'
            ? 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500/30'
            : 'bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500/30';

        const iconStyle = variant === 'danger'
            ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
            : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400';

        const bodyHtml = `
            <div class="flex items-start gap-4">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}">
                    ${icon(variant === 'danger' ? 'alert-triangle' : 'info', 'h-5 w-5')}
                </span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm leading-6 text-slate-600 dark:text-slate-300">${escapeHtml(message)}</p>
                    ${requireText ? `
                        <div class="mt-4">
                            <label for="confirm-phrase-input" class="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                ${escapeHtml(t('modal.typeToConfirmPrefix'))} <span class="font-mono font-semibold text-rose-600 dark:text-rose-400">${escapeHtml(requireText)}</span> ${escapeHtml(t('modal.typeToConfirmSuffix'))}
                            </label>
                            <input id="confirm-phrase-input" type="text" autocomplete="off" placeholder="${escapeHtml(requireText)}" class="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        </div>
                    ` : ''}
                </div>
            </div>
        `;

        const footerHtml = `
            <button type="button" id="confirm-cancel-btn" class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                ${escapeHtml(cancelLabel)}
            </button>
            <button type="button" id="confirm-ok-btn" ${requireText ? 'disabled' : ''} class="rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50 ${confirmBtnStyle}">
                ${escapeHtml(confirmLabel)}
            </button>
        `;

        openModal({
            title,
            size: 'sm',
            bodyHtml,
            footerHtml,
            closeOnBackdrop: false,
            onMount:
                // Relie les contrôles de confirmation et de fermeture de la fenêtre.
                (root) => {
                const okBtn = root.querySelector('#confirm-ok-btn');
                const cancelBtn = root.querySelector('#confirm-cancel-btn');
                const phraseInput = root.querySelector('#confirm-phrase-input');

                if (phraseInput && okBtn) {
                    phraseInput.addEventListener('input',
                        // Active le bouton seulement lorsque la phrase correspond.
                        () => {
                        okBtn.disabled = phraseInput.value.trim() !== requireText;
                    });
                    phraseInput.focus();
                } else {
                    okBtn?.focus();
                }

                okBtn?.addEventListener('click',
                    // Confirme l'action et termine la promesse avec vrai.
                    () => finish(true));
                cancelBtn?.addEventListener('click',
                    // Annule l'action et termine la promesse avec faux.
                    () => finish(false));
                root.querySelectorAll('[data-modal-close]').forEach(
                    // Relie chaque bouton de fermeture à l'annulation.
                    (btn) => {
                    btn.addEventListener('click',
                        // Termine la promesse sans confirmer l'action.
                        () => finish(false));
                });
            },
        });
    });
}
