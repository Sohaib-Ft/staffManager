import { t } from '../i18n/index.js';
import { formatNumber } from '../utils/formatters.js';
import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';

// Affiche un état vide avec icône, texte et éventuelle action.
export function renderEmptyState({
    iconName = 'database',
    title = t('common.noRecordsFound'),
    description = t('common.noRecordsDesc'),
    actionHtml = '',
} = {}) {
    return `
        <div class="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div class="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500">
                ${icon(iconName, 'h-6 w-6')}
            </div>
            <h3 class="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(title)}</h3>
            <p class="mt-1 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">${escapeHtml(description)}</p>
            ${actionHtml ? `<div class="mt-4">${actionHtml}</div>` : ''}
        </div>
    `;
}

// Affiche un tableau triable et paginé dans le conteneur fourni.
export function renderDataTable(container, {
    columns = [],
    rows = [],
    sortKey = '',
    sortDir = 'asc',
    page = 1,
    pageSize = 10,
    pageSizeOptions = [10, 25, 50, 100],
    totalItems = rows.length,
    onSort = null,
    onPageChange = null,
    onPageSizeChange = null,
    emptyState = {},
} = {}) {
    if (!container) return;

    if (totalItems === 0 || rows.length === 0) {
        container.innerHTML = renderEmptyState(emptyState);
        return;
    }

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startIdx = (currentPage - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, currentPage * pageSize);

    const headerHtml = columns.map(
        // Construit l'en-tête d'une colonne et son indicateur de tri éventuel.
        (col) => {
        const alignClass = col.align === 'right' ? 'text-end' : 'text-start';
        const labelMarkup = typeof col.headerHtml === 'string' ? col.headerHtml : escapeHtml(col.label);
        if (!col.sortable) {
            return `<th scope="col" class="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${alignClass} ${col.headerClass || ''}">${labelMarkup}</th>`;
        }
        const isActive = sortKey === col.key;
        const arrow = isActive
            ? (sortDir === 'asc' ? '↑' : '↓')
            : '';
        return `
            <th scope="col" class="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${alignClass} ${col.headerClass || ''}">
                <button type="button" data-sort-key="${escapeHtml(col.key)}" class="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider transition-colors hover:text-slate-900 dark:hover:text-slate-100 ${isActive ? 'text-blue-600 dark:text-blue-400' : ''}">
                    <span>${escapeHtml(col.label)}</span>
                    <span class="text-[11px] opacity-80">${arrow || icon('arrow-up-down', 'h-3 w-3 opacity-50')}</span>
                </button>
            </th>
        `;
    }).join('');

    const bodyHtml = rows.map(
        // Construit une ligne du tableau à partir des données d'un enregistrement.
        (row) => `
        <tr class="group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
            ${columns.map(
                // Rend la cellule de cette colonne avec son rendu personnalisé ou sa valeur échappée.
                (col) => {
                const alignClass = col.align === 'right' ? 'text-end' : 'text-start';
                const content = typeof col.render === 'function' ? col.render(row) : escapeHtml(row[col.key] ?? '—');
                return `<td class="px-4 py-3.5 text-sm text-slate-700 dark:text-slate-300 ${alignClass} ${col.cellClass || ''}">${content}</td>`;
            }).join('')}
        </tr>
    `).join('');

    container.innerHTML = `
        <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead class="bg-slate-50/80 dark:bg-slate-800/50">
                    <tr>${headerHtml}</tr>
                </thead>
                <tbody class="divide-y divide-slate-100 bg-white dark:divide-slate-800/70 dark:bg-slate-900">
                    ${bodyHtml}
                </tbody>
            </table>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div class="flex items-center gap-3">
                <span class="tabular-nums">${escapeHtml(t('common.showingOfPrefix'))} <strong class="font-semibold text-slate-700 dark:text-slate-200">${formatNumber(startIdx)}–${formatNumber(endIdx)}</strong> ${escapeHtml(t('common.of'))} <strong class="font-semibold text-slate-700 dark:text-slate-200">${formatNumber(totalItems)}</strong></span>
                ${onPageSizeChange ? `
                    <label class="inline-flex items-center gap-1.5">
                        <span>${escapeHtml(t('common.rows'))}</span>
                        <select data-table-pagesize class="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            ${pageSizeOptions.map(
                                // Génère une option de taille de page et sélectionne la valeur active.
                                (size) => `<option value="${size}" ${size === pageSize ? 'selected' : ''}>${formatNumber(size)}</option>`).join('')}
                        </select>
                    </label>
                ` : ''}
            </div>
            <div class="flex items-center gap-1.5">
                <button type="button" data-page-btn="${currentPage - 1}" ${currentPage <= 1 ? 'disabled' : ''} class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                    ${icon('chevron-left', 'h-3.5 w-3.5 rtl-flip')}
                    <span>${escapeHtml(t('common.prev'))}</span>
                </button>
                <span class="px-2 tabular-nums">${escapeHtml(t('common.page'))} <strong class="font-semibold text-slate-700 dark:text-slate-200">${formatNumber(currentPage)}</strong> ${escapeHtml(t('common.of'))} ${formatNumber(totalPages)}</span>
                <button type="button" data-page-btn="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''} class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                    <span>${escapeHtml(t('common.next'))}</span>
                    ${icon('chevron-right', 'h-3.5 w-3.5 rtl-flip')}
                </button>
            </div>
        </div>
    `;

    if (typeof onSort === 'function') {
        container.querySelectorAll('[data-sort-key]').forEach(
            // Relie chaque bouton d'en-tête au tri de sa colonne.
            (btn) => {
            btn.addEventListener('click',
                // Transmet la clé de la colonne sélectionnée au gestionnaire de tri.
                () => onSort(btn.getAttribute('data-sort-key')));
        });
    }

    if (typeof onPageChange === 'function') {
        container.querySelectorAll('[data-page-btn]').forEach(
            // Relie chaque bouton de pagination au changement de page.
            (btn) => {
            btn.addEventListener('click',
                // Demande la page choisie seulement si elle reste dans les limites.
                () => {
                const next = Number.parseInt(btn.getAttribute('data-page-btn'), 10);
                if (next >= 1 && next <= totalPages) onPageChange(next);
            });
        });
    }

    if (typeof onPageSizeChange === 'function') {
        container.querySelector('[data-table-pagesize]')?.addEventListener('change',
            // Transmet au gestionnaire le nombre de lignes sélectionné.
            (e) => {
            onPageSizeChange(Number.parseInt(e.target.value, 10));
        });
    }
}
