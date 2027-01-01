import { t } from '../i18n/index.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';

let activeSearchController = null;

// Retourne l'invite de recherche traduite pour la page active.
export function getSearchPlaceholder(view) {
    return t(`navbar.search.${view}`, { defaultValue: t('navbar.search.employees') });
}

// Construit le champ de recherche partagé de la barre supérieure.
export function renderGlobalSearch({ view, value = '' }) {
    const placeholder = getSearchPlaceholder(view);

    return `
        <div id="global-search" class="global-search" role="search">
            <button type="button" id="global-search-toggle" class="global-search-toggle" aria-label="${escapeHtml(t('navbar.openSearch'))}" aria-expanded="false">
                ${icon('search', 'h-4 w-4')}
            </button>
            <div class="global-search-field">
                <span class="global-search-icon" aria-hidden="true">${icon('search', 'h-4 w-4')}</span>
                <input id="global-search-input"
                       class="global-search-input"
                       type="search"
                       value="${escapeHtml(value)}"
                       placeholder="${escapeHtml(placeholder)}"
                       aria-label="${escapeHtml(placeholder)}"
                       aria-keyshortcuts="/ Control+K"
                       autocomplete="off">
                <button type="button" id="global-search-clear" class="global-search-clear" aria-label="${escapeHtml(t('navbar.clearSearch'))}" title="${escapeHtml(t('navbar.clear'))}" hidden>×</button>
            </div>
        </div>
    `;
}

// Met à jour le paramètre de recherche de l'adresse sans supprimer les autres paramètres.
function updateSearchUrl(value) {
    const url = new URL(window.location.href);
    const query = value.trim();

    if (query) {
        url.searchParams.set('q', query);
    } else {
        url.searchParams.delete('q');
    }

    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

// Relie le champ de recherche aux événements de saisie, de clavier et d'affichage mobile.
export function mountGlobalSearch({ onSearch, onSubmit } = {}) {
    activeSearchController?.cleanup();

    const wrapper = document.getElementById('global-search');
    const input = document.getElementById('global-search-input');
    const clearButton = document.getElementById('global-search-clear');
    const toggleButton = document.getElementById('global-search-toggle');

    if (!wrapper || !input || !clearButton || !toggleButton) {
        activeSearchController = null;
        return;
    }

    let searchTimer = null;

    // Affiche le bouton d'effacement uniquement si le champ contient du texte.
    function syncClearButton() {
        clearButton.hidden = input.value.length === 0;
    }

    // Définit immédiatement le terme, met à jour l'adresse et notifie éventuellement la page.
    function setValue(value, { notify = true } = {}) {
        input.value = value;
        syncClearButton();
        updateSearchUrl(value);
        window.clearTimeout(searchTimer);

        if (notify && typeof onSearch === 'function') {
            onSearch(value.trim());
        }
    }

    // Transmet le terme courant à la page après la temporisation.
    function runDebouncedSearch() {
        if (typeof onSearch === 'function') {
            onSearch(input.value.trim());
        }
    }

    // Synchronise l'adresse et programme le filtrage après la saisie.
    function handleInput() {
        syncClearButton();
        updateSearchUrl(input.value);
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(runDebouncedSearch, 250);
    }

    // Ouvre le champ mobile et lui donne le focus.
    function focusSearch() {
        wrapper.classList.add('is-open');
        toggleButton.setAttribute('aria-expanded', 'true');
        input.focus();
    }

    // Ferme le champ mobile et retire le focus du champ.
    function closeSearch() {
        wrapper.classList.remove('is-open');
        toggleButton.setAttribute('aria-expanded', 'false');
        input.blur();
    }

    // Efface le terme puis actualise immédiatement la page courante.
    function handleClear() {
        setValue('');
        closeSearch();
    }

    // Ouvre ou ferme le champ de recherche sur petit écran.
    function handleToggle() {
        if (wrapper.classList.contains('is-open')) {
            closeSearch();
            return;
        }

        focusSearch();
    }

    // Envoie la recherche globale si la page ne filtre pas elle-même les résultats.
    function handleSubmit(event) {
        if (event.key !== 'Enter' || typeof onSubmit !== 'function') return;

        const query = input.value.trim();
        if (!query) return;

        event.preventDefault();
        onSubmit(query);
    }

    // Gère les raccourcis de recherche et Échap sans perturber les autres champs texte.
    function handleGlobalKeydown(event) {
        const target = event.target;
        const isEditable = target instanceof HTMLElement
            && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            focusSearch();
            return;
        }

        if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey && !isEditable) {
            event.preventDefault();
            focusSearch();
            return;
        }

        if (event.key === 'Escape' && (document.activeElement === input || wrapper.classList.contains('is-open'))) {
            event.preventDefault();
            setValue('');
            closeSearch();
        }
    }

    // Retire les écouteurs et annule le délai avant de redessiner le cadre partagé.
    function cleanup() {
        window.clearTimeout(searchTimer);
        input.removeEventListener('input', handleInput);
        input.removeEventListener('keydown', handleSubmit);
        clearButton.removeEventListener('click', handleClear);
        toggleButton.removeEventListener('click', handleToggle);
        document.removeEventListener('keydown', handleGlobalKeydown);
    }

    syncClearButton();
    input.addEventListener('input', handleInput);
    input.addEventListener('keydown', handleSubmit);
    clearButton.addEventListener('click', handleClear);
    toggleButton.addEventListener('click', handleToggle);
    document.addEventListener('keydown', handleGlobalKeydown);

    activeSearchController = { cleanup, setValue };
}

// Remplace le terme partagé depuis le contrôle de réinitialisation d'une page.
export function setGlobalSearchValue(value, options) {
    activeSearchController?.setValue(value, options);
}
