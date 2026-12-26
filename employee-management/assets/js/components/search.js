import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';

const SEARCH_PLACEHOLDERS = {
    dashboard: 'Rechercher un employé...',
    employees: 'Rechercher un employé...',
    departments: 'Rechercher un département...',
    attendance: 'Rechercher un employé ou un statut...',
    leaves: 'Rechercher une demande de congé...',
    reports: 'Rechercher un rapport...',
    settings: 'Rechercher un employé...',
    'employee-dashboard': 'Rechercher mes congés ou présences...',
    'employee-attendance': 'Rechercher par date, statut ou note...',
    'employee-leaves': 'Rechercher par type ou statut de congé...',
    'employee-reports': 'Rechercher un rapport personnel...',
    'employee-settings': 'Rechercher dans mon espace...',
};

let activeSearchController = null;

// Returns the search placeholder associated with the active administration view.
export function getSearchPlaceholder(view) {
    return SEARCH_PLACEHOLDERS[view] || SEARCH_PLACEHOLDERS.employees;
}

// Renders the shared topbar search field for the current view.
export function renderGlobalSearch({ view, value = '' }) {
    const placeholder = getSearchPlaceholder(view);

    return `
        <div id="global-search" class="global-search" role="search">
            <button type="button" id="global-search-toggle" class="global-search-toggle" aria-label="Ouvrir la recherche" aria-expanded="false">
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
                <button type="button" id="global-search-clear" class="global-search-clear" aria-label="Effacer la recherche" title="Effacer" hidden>×</button>
            </div>
        </div>
    `;
}

// Updates the current URL query without discarding unrelated parameters.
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

// Mounts search input, keyboard, clear-button, and mobile-toggle behavior.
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

    // Updates whether the clear button is visible.
    function syncClearButton() {
        clearButton.hidden = input.value.length === 0;
    }

    // Applies a value immediately and optionally notifies the active view.
    function setValue(value, { notify = true } = {}) {
        input.value = value;
        syncClearButton();
        updateSearchUrl(value);
        window.clearTimeout(searchTimer);

        if (notify && typeof onSearch === 'function') {
            onSearch(value.trim());
        }
    }

    // Delays view filtering until typing has paused.
    function runDebouncedSearch() {
        if (typeof onSearch === 'function') {
            onSearch(input.value.trim());
        }
    }

    // Synchronizes the URL and schedules live filtering for the current term.
    function handleInput() {
        syncClearButton();
        updateSearchUrl(input.value);
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(runDebouncedSearch, 250);
    }

    // Focuses the input and opens its mobile presentation.
    function focusSearch() {
        wrapper.classList.add('is-open');
        toggleButton.setAttribute('aria-expanded', 'true');
        input.focus();
    }

    // Closes the mobile presentation and returns focus to the page.
    function closeSearch() {
        wrapper.classList.remove('is-open');
        toggleButton.setAttribute('aria-expanded', 'false');
        input.blur();
    }

    // Clears the search term and immediately refreshes the current view.
    function handleClear() {
        setValue('');
        closeSearch();
    }

    // Toggles the expanded search field on small screens.
    function handleToggle() {
        if (wrapper.classList.contains('is-open')) {
            closeSearch();
            return;
        }

        focusSearch();
    }

    // Submits global searches when the current view does not filter locally.
    function handleSubmit(event) {
        if (event.key !== 'Enter' || typeof onSubmit !== 'function') return;

        const query = input.value.trim();
        if (!query) return;

        event.preventDefault();
        onSubmit(query);
    }

    // Handles search shortcuts and Escape without interrupting other text inputs.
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

    // Removes listeners and pending work before the shared shell is redrawn.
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

// Replaces the shared search value from a page-level reset control.
export function setGlobalSearchValue(value, options) {
    activeSearchController?.setValue(value, options);
}
