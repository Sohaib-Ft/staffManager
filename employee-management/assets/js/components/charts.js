import { t } from '../i18n/index.js';
import { formatNumber } from '../utils/formatters.js';
import { escapeHtml } from '../utils/helpers.js';
import { animateCounter, easeOutCubic, prefersReducedMotion } from '../utils/skeleton.js';

const PALETTE = [
    '#2563eb', // blue-600
    '#10b981', // emerald-500
    '#f59e0b', // amber-500
    '#6366f1', // indigo-500
    '#06b6d4', // cyan-500
    '#ec4899', // pink-500
    '#8b5cf6', // violet-500
    '#64748b', // slate-500
];

function getTooltip() {
    let tip = document.getElementById('ems-chart-tooltip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'ems-chart-tooltip';
        tip.className = 'chart-tooltip hidden border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
        document.body.appendChild(tip);
    }
    return tip;
}

function attachTooltipEvents(container) {
    const tip = getTooltip();
    container.querySelectorAll('[data-tip]').forEach((el) => {
        el.addEventListener('mouseenter', (e) => {
            tip.innerHTML = el.getAttribute('data-tip');
            tip.classList.remove('hidden');
            tip.style.left = `${e.clientX + 12}px`;
            tip.style.top = `${e.clientY - 12}px`;
        });
        el.addEventListener('mousemove', (e) => {
            tip.style.left = `${e.clientX + 12}px`;
            tip.style.top = `${e.clientY - 12}px`;
        });
        el.addEventListener('mouseleave', () => {
            tip.classList.add('hidden');
        });
    });
}

function emptyChartHtml(message) {
    return `<div class="flex h-52 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">${escapeHtml(message)}</div>`;
}

// Animates donut chart segments so they fill progressively from zero.
function animateDonutSegments(container, duration = 1000) {
    const circles = Array.from(container.querySelectorAll('[data-donut-dash]'));
    if (!circles.length) return;

    const startTime = performance.now();

    // Updates the visible arc of every donut segment on each frame.
    const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(progress);

        circles.forEach((circle) => {
            const dash = Number(circle.getAttribute('data-donut-dash')) || 0;
            const circumference = Number(circle.getAttribute('data-donut-circumference')) || 0;
            const current = progress >= 1 ? dash : dash * eased;
            circle.setAttribute('stroke-dasharray', `${current.toFixed(2)} ${circumference.toFixed(2)}`);
        });

        if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
}

// Animates vertical bar chart bars so they grow upward from the baseline.
function animateBarRects(container, duration = 1000) {
    const bars = Array.from(container.querySelectorAll('[data-bar-y]'));
    if (!bars.length) return;

    const startTime = performance.now();

    // Updates each bar height and top position on every frame.
    const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(progress);

        bars.forEach((bar) => {
            const targetY = Number(bar.getAttribute('data-bar-y')) || 0;
            const targetHeight = Number(bar.getAttribute('data-bar-height')) || 0;
            const currentHeight = progress >= 1 ? targetHeight : targetHeight * eased;
            const currentY = targetY + targetHeight - currentHeight;
            bar.setAttribute('height', currentHeight.toFixed(1));
            bar.setAttribute('y', currentY.toFixed(1));
        });

        if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
}

// Animates horizontal progress bars so they extend from zero to their target width.
function animateHorizontalBarFills(container, duration = 1000) {
    const fills = Array.from(container.querySelectorAll('[data-hbar-width]'));
    if (!fills.length) return;

    const startTime = performance.now();

    // Updates each horizontal bar width on every frame.
    const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(progress);

        fills.forEach((fill) => {
            const targetWidth = Number(fill.getAttribute('data-hbar-width')) || 0;
            const currentWidth = progress >= 1 ? targetWidth : targetWidth * eased;
            fill.style.width = `${currentWidth}%`;
        });

        if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
}

/**
 * Renders a responsive SVG donut chart with legend.
 */
export function renderDonutChart(container, items = [], { centerLabel = t('common.total'), emptyMessage = t('common.noDataAvailable'), animate = false } = {}) {
    if (!container) return;
    const total = items.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
    if (total === 0) {
        container.innerHTML = emptyChartHtml(emptyMessage);
        return;
    }

    const shouldAnimate = animate && !prefersReducedMotion();
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments = items
        .filter((item) => Number(item.value) > 0)
        .map((item, idx) => {
            const val = Number(item.value);
            const pct = (val / total) * 100;
            const dash = (val / total) * circumference;
            const color = item.color || PALETTE[idx % PALETTE.length];
            const tip = `<strong>${escapeHtml(item.label)}</strong><br>${formatNumber(val)} (${pct.toFixed(1)}%)`;
            const circle = `
                <circle
                    cx="75" cy="75" r="${radius}"
                    fill="transparent"
                    stroke="${color}"
                    stroke-width="20"
                    stroke-dasharray="${shouldAnimate ? `0 ${circumference.toFixed(2)}` : `${dash.toFixed(2)} ${circumference.toFixed(2)}`}"
                    stroke-dashoffset="-${offset.toFixed(2)}"
                    data-donut-dash="${dash.toFixed(2)}"
                    data-donut-circumference="${circumference.toFixed(2)}"
                    class="cursor-pointer transition-opacity hover:opacity-80"
                    data-tip="${escapeHtml(tip)}"
                />
            `;
            offset += dash;
            return { circle, color, label: item.label, val, pct };
        });

    container.innerHTML = `
        <div class="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div class="relative h-40 w-40 shrink-0">
                <svg viewBox="0 0 150 150" class="h-full w-full -rotate-90">
                    <circle cx="75" cy="75" r="${radius}" fill="transparent" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="20" />
                    ${segments.map((s) => s.circle).join('')}
                </svg>
                <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span class="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100" data-donut-total="${total}">${shouldAnimate ? '0' : formatNumber(total)}</span>
                    <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">${escapeHtml(centerLabel)}</span>
                </div>
            </div>
            <ul class="w-full flex-1 space-y-2.5">
                ${segments.map((s) => `
                    <li class="flex items-center justify-between gap-3 text-xs">
                        <span class="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
                            <span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background-color:${s.color}"></span>
                            <span class="truncate font-medium">${escapeHtml(s.label)}</span>
                        </span>
                        <span class="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                            <strong class="font-semibold text-slate-900 dark:text-slate-100">${formatNumber(s.val)}</strong> (${s.pct.toFixed(0)}%)
                        </span>
                    </li>
                `).join('')}
            </ul>
        </div>
    `;

    attachTooltipEvents(container);

    if (shouldAnimate) {
        animateCounter(container.querySelector('[data-donut-total]'), total, { duration: 1000 });
        animateDonutSegments(container, 1000);
    }
}

/**
 * Renders a crisp vertical bar chart with gridlines and hover tooltips.
 */
export function renderBarChart(container, items = [], { emptyMessage = t('common.noDataAvailable'), valueSuffix = '', animate = false } = {}) {
    if (!container) return;
    if (!items.length || items.every((i) => !i.value)) {
        container.innerHTML = emptyChartHtml(emptyMessage);
        return;
    }

    const shouldAnimate = animate && !prefersReducedMotion();
    const maxVal = Math.max(...items.map((i) => Number(i.value) || 0), 1);
    const chartHeight = 160;
    const barAreaWidth = Math.max(items.length * 52, 260);
    const barWidth = Math.min(28, Math.floor((barAreaWidth / items.length) * 0.55));
    const step = barAreaWidth / items.length;

    const bars = items.map((item, idx) => {
        const val = Number(item.value) || 0;
        const barH = Math.max((val / maxVal) * (chartHeight - 24), val > 0 ? 4 : 0);
        const x = idx * step + (step - barWidth) / 2;
        const y = chartHeight - barH;
        const color = item.color || '#2563eb';
        const tip = `<strong>${escapeHtml(item.label)}</strong><br>${val}${escapeHtml(valueSuffix)}`;

        return `
            <g data-tip="${escapeHtml(tip)}" class="cursor-pointer group">
                <rect x="${x.toFixed(1)}" y="0" width="${barWidth}" height="${chartHeight}" rx="6" class="fill-slate-100/70 dark:fill-slate-800/50" />
                <rect x="${x.toFixed(1)}" y="${shouldAnimate ? chartHeight : y.toFixed(1)}" width="${barWidth}" height="${shouldAnimate ? 0 : barH.toFixed(1)}" rx="6" fill="${color}" data-bar-y="${y.toFixed(1)}" data-bar-height="${barH.toFixed(1)}" class="transition-opacity group-hover:opacity-80" />
                <text x="${(x + barWidth / 2).toFixed(1)}" y="${chartHeight + 16}" text-anchor="middle" class="fill-slate-500 text-[10px] font-medium dark:fill-slate-400">${escapeHtml(item.shortLabel || item.label)}</text>
            </g>
        `;
    }).join('');

    container.innerHTML = `
        <div class="w-full overflow-x-auto">
            <svg viewBox="0 0 ${barAreaWidth} ${chartHeight + 24}" class="h-52 w-full min-w-[260px]">
                ${bars}
            </svg>
        </div>
    `;

    attachTooltipEvents(container);

    if (shouldAnimate) {
        animateBarRects(container, 1000);
    }
}

/**
 * Renders a smooth horizontal segmented progress bar list (great for leave / dept breakdowns).
 */
export function renderHorizontalBars(container, items = [], { emptyMessage = t('common.noDataAvailable'), unit = '', animate = false } = {}) {
    if (!container) return;
    const maxVal = Math.max(...items.map((i) => Number(i.value) || 0), 0);
    if (!items.length || maxVal === 0) {
        container.innerHTML = emptyChartHtml(emptyMessage);
        return;
    }

    const shouldAnimate = animate && !prefersReducedMotion();

    container.innerHTML = `
        <div class="space-y-3.5">
            ${items.map((item, idx) => {
                const val = Number(item.value) || 0;
                const widthPct = Math.round((val / maxVal) * 100);
                const color = item.color || PALETTE[idx % PALETTE.length];
                return `
                    <div>
                        <div class="mb-1 flex items-center justify-between text-xs">
                            <span class="font-medium text-slate-700 dark:text-slate-300">${escapeHtml(item.label)}</span>
                            <span class="tabular-nums font-semibold text-slate-900 dark:text-slate-100">${formatNumber(val)}${escapeHtml(unit)}</span>
                        </div>
                        <div class="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div class="h-full rounded-full" data-hbar-width="${widthPct}" style="width:${shouldAnimate ? 0 : widthPct}%; background-color:${color}"></div>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    if (shouldAnimate) {
        animateHorizontalBarFills(container, 1000);
    }
}
