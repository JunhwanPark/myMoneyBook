// ==========================================
// 📈 통계 및 차트 전용 로직 (chart.js)
// ==========================================

// 💡 지출/수입 차트 토글 함수
window.setChartMode = (mode) => {
    window.chartStatMode = mode;
    if (window.statsPeriod === 'year' && ['expense', 'income'].includes(mode)) {
        window.statsMonthlyChartMode = mode;
    }
    if (typeof renderChart === 'function') renderChart();
};

window.setStatsPeriod = (period) => {
    const nextPeriod = period === 'year' ? 'year' : 'month';
    if (window.statsPeriod === nextPeriod) return;
    if (nextPeriod === 'year') {
        window.statsMonthlyChartMode = window.chartStatMode || 'expense';
        window.statsYear = currentDisplayDate.getFullYear();
        if (!['expense', 'income'].includes(window.chartStatMode)) window.chartStatMode = 'expense';
    } else if (window.statsMonthlyChartMode) {
        window.chartStatMode = window.statsMonthlyChartMode;
    }
    window.statsPeriod = nextPeriod;
    if (typeof renderChart === 'function') renderChart();
};

window.changeStatsYear = (offset) => {
    window.statsYear = (window.statsYear || currentDisplayDate.getFullYear()) + offset;
    if (typeof renderChart === 'function') renderChart();
};

window.goToCurrentStatsYear = () => {
    window.statsYear = new Date().getFullYear();
    if (typeof renderChart === 'function') renderChart();
};

// 💡 카드 통계 기준 토글 함수 (기준일 <-> 달력월)
window.setCardStatMode = (mode) => {
    window.cardStatMode = mode;
    if (typeof renderChart === 'function') renderChart();
};

// 📈 누적추이 차트 수입 포함 여부 상태 관리
window.showCumulativeIncome = false;

window.toggleCumIncome = (checked) => {
    window.showCumulativeIncome = checked;
    if (typeof renderChart === 'function') renderChart();
};

// ==========================================
// 카테고리별 지출·수입 목록: 줄을 누르면 해당 카테고리의 상세 내역이 열립니다.
// ==========================================
const CATEGORY_LIST_LIMIT = 8;
window.categoryListExpanded = false;

window.toggleCategoryList = () => {
    window.categoryListExpanded = !window.categoryListExpanded;
    window.renderChart();
};

window.renderCategoryList = (totals, type, prefix, previous = null) => {
    const list = document.getElementById('category-stats-list');
    if (!list) return;

    const previousTotals = previous?.totals || {};
    const categories = [...new Set([...Object.keys(totals), ...Object.keys(previousTotals)])]
        .map((label) => ({ label, amount: totals[label] || 0, before: previousTotals[label] || 0 }))
        .filter(({ amount, before }) => amount !== 0 || before !== 0)
        .sort((a, b) => b.amount - a.amount || b.before - a.before);
    // 비중은 합계가 플러스인 카테고리끼리 계산합니다. 환불이 더 많은 카테고리는 금액만 표시합니다.
    const positive = categories.filter(({ amount }) => amount > 0);
    const positiveTotal = positive.reduce((sum, { amount }) => sum + amount, 0);
    // 막대 길이와 지난달 위치는 두 달을 통틀어 가장 큰 금액을 기준으로 합니다.
    const maxAmount = Math.max(1, ...categories.flatMap(({ amount, before }) => [amount, before]));
    const shareText = (amount) => {
        if (amount <= 0) return '';
        const share = (amount / positiveTotal) * 100;
        if (share < 1) return '1% 미만';
        // 다른 카테고리가 있으면 반올림으로 100%가 되지 않게 합니다.
        return `${positive.length > 1 ? Math.min(99, Math.round(share)) : 100}%`;
    };

    // 하나만 남을 때는 접지 않고 모두 보여줍니다.
    const canCollapse = categories.length > CATEGORY_LIST_LIMIT + 1;
    const visible =
        canCollapse && !window.categoryListExpanded ? categories.slice(0, CATEGORY_LIST_LIMIT) : categories;

    const rows = visible
        .map(({ label, amount, before }) => {
            const share = shareText(amount);
            // 이번 달 내역이 없는 카테고리는 지난달 상세 내역을 엽니다.
            const detailPrefix = previous && !(label in totals) ? previous.prefix : prefix;
            return `<button type="button" onclick="openCategoryDetailModal(${inlineArg(label)}, ${inlineArg(type)}, ${inlineArg(detailPrefix)})" class="category-stats-row category-stats-row--${type}">
                ${share ? `<span class="category-stats-fill" style="width:${(amount / maxAmount) * 100}%" aria-hidden="true"></span>` : ''}
                ${before > 0 ? `<span class="category-stats-marker" style="--position:${(before / maxAmount) * 100}%" aria-hidden="true"></span>` : ''}
                <span class="transaction-type-icon transaction-type-icon--${type} w-7 h-7 rounded-full flex items-center justify-center shrink-0"><span class="transaction-category-emoji" aria-hidden="true">${getCategoryIcon(label)}</span></span>
                <span class="flex-1 min-w-0 flex items-baseline gap-1.5">
                    <span class="text-sm font-bold text-gray-800 truncate">${escapeHTML(label)}</span>
                    <span class="text-[10px] font-medium text-gray-500 shrink-0">${share}</span>
                </span>
                <span class="shrink-0 text-right">
                    <span class="block text-sm leading-[18px] font-bold text-gray-800">${formatMoney(amount)}</span>
                    ${previous ? `<span class="block text-[10px] leading-3 font-medium text-gray-500">${previous.label} ${formatMoney(before)}</span>` : ''}
                </span>
                <span class="material-symbols-outlined text-[18px] text-gray-400 shrink-0" aria-hidden="true">chevron_right</span>
            </button>`;
        })
        .join('');
    const toggle = canCollapse
        ? `<button type="button" onclick="toggleCategoryList()" aria-expanded="${window.categoryListExpanded}" class="w-full pt-2 flex items-center justify-center gap-0.5 text-xs font-bold text-gray-500">
                ${window.categoryListExpanded ? '접기' : `${categories.length - CATEGORY_LIST_LIMIT}개 더 보기`}
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">${window.categoryListExpanded ? 'expand_less' : 'expand_more'}</span>
            </button>`
        : '';

    const previousSum = Object.values(previousTotals).reduce((sum, amount) => sum + amount, 0);
    const summary = previous
        ? `<div class="flex items-center justify-between gap-2 px-1.5 pb-2 text-[10px] font-medium text-gray-500">
                <span>${previous.label} 총 ${formatMoney(previousSum)}</span>
                <span class="flex items-center gap-1.5 shrink-0"><span class="category-stats-marker category-stats-marker--legend" aria-hidden="true"></span>${previous.label} 금액 위치</span>
            </div>`
        : '';

    list.innerHTML = `${summary}${rows}${toggle}`;
};

// ==========================================
// 1. 통계 화면 메인 렌더링 (카테고리 목록 / 누적 선형 차트 / 카드 정산)
// ==========================================
window.renderChart = function () {
    if (typeof updateMonthTitles === 'function') updateMonthTitles();
    window.statsPeriod = window.statsPeriod || 'month';
    const isAnnual = window.statsPeriod === 'year';
    if (isAnnual && !['expense', 'income', 'annualTrend'].includes(window.chartStatMode)) {
        window.chartStatMode = 'expense';
    }
    const targetY = isAnnual
        ? (window.statsYear || currentDisplayDate.getFullYear())
        : currentDisplayDate.getFullYear();
    window.statsYear = targetY;
    const targetM = currentDisplayDate.getMonth();
    const prefix = `${targetY}-${String(targetM + 1).padStart(2, '0')}`;
    const statsMonthNav = document.getElementById('stats-month-nav');
    const statsYearNav = document.getElementById('stats-year-nav');
    const statsYearTitle = document.getElementById('stats-year-title');
    const monthPeriodButton = document.getElementById('stats-period-month');
    const yearPeriodButton = document.getElementById('stats-period-year');
    statsMonthNav?.classList.toggle('hidden', isAnnual);
    statsYearNav?.classList.toggle('hidden', !isAnnual);
    if (statsYearTitle) statsYearTitle.textContent = `${targetY}년`;
    if (monthPeriodButton) monthPeriodButton.className = isAnnual
        ? 'rounded-md px-3 py-1 text-gray-400'
        : 'rounded-md bg-white px-3 py-1 text-gray-800 shadow-sm';
    if (yearPeriodButton) yearPeriodButton.className = isAnnual
        ? 'rounded-md bg-white px-3 py-1 text-gray-800 shadow-sm'
        : 'rounded-md px-3 py-1 text-gray-400';

    window.chartStatMode = window.chartStatMode || 'expense';
    const mode = window.chartStatMode;

    const btnExp = document.getElementById('btn-tab-expense');
    const btnInc = document.getElementById('btn-tab-income');
    const btnAnnualTrend = document.getElementById('btn-tab-annual-trend');
    const btnCum = document.getElementById('btn-tab-cum');

    const btnClassOn = 'bg-white text-gray-800 shadow-sm rounded-md px-3 py-1 transition-all';
    const btnClassOff = 'text-gray-400 hover:text-gray-600 px-3 py-1 transition-all';

    if (btnExp && btnInc && btnCum) {
        btnExp.className = mode === 'expense' ? btnClassOn : btnClassOff;
        btnInc.className = mode === 'income' ? btnClassOn : btnClassOff;
        if (btnAnnualTrend) {
            btnAnnualTrend.className = mode === 'annualTrend' ? btnClassOn : btnClassOff;
            btnAnnualTrend.classList.toggle('hidden', !isAnnual);
        }
        btnCum.className = mode === 'cumulative' ? btnClassOn : btnClassOff;
        btnCum.classList.toggle('hidden', isAnnual);
    }

    const chartEl = document.getElementById('mainChart');
    const noDataEl = document.getElementById('no-chart-data');
    const totalAmountEl = document.getElementById('chart-total-amount');
    const chartWrapper = document.getElementById('chart-wrapper');

    const existingChart = Chart.getChart(chartEl);
    if (existingChart) existingChart.destroy();

    // 지출·수입은 카테고리 목록으로, 나머지는 그래프로 표시합니다.
    const isCategoryList = mode === 'expense' || mode === 'income';
    document.getElementById('category-stats-list')?.classList.toggle('hidden', !isCategoryList);
    chartEl.parentElement.classList.toggle('hidden', isCategoryList);

    if (isAnnual && mode === 'annualTrend') {
        const oldToggle = document.getElementById('chart-income-toggle');
        if (oldToggle) oldToggle.remove();
        if (totalAmountEl) {
            totalAmountEl.innerHTML = `<span class="text-sm font-bold text-gray-600 truncate">${targetY}년 월별 수입·지출</span>`;
            totalAmountEl.className = 'flex-1 mb-1 flex justify-end items-center min-w-0 pl-2';
        }

        const monthlyIncome = Array(12).fill(0);
        const monthlyExpense = Array(12).fill(0);
        globalData.forEach((item) => {
            if (!item.Date?.startsWith(`${targetY}-`)) return;
            const monthIndex = Number(item.Date.substring(5, 7)) - 1;
            if (monthIndex < 0 || monthIndex > 11) return;
            const amount = Number(item.Amount) || 0;
            if (item.Type === 'income') monthlyIncome[monthIndex] += amount;
            else if (item.Type === 'expense') monthlyExpense[monthIndex] += amount;
        });

        if (chartWrapper) chartWrapper.style.display = 'flex';
        if (noDataEl) {
            const hasData = monthlyIncome.some((amount) => amount > 0) || monthlyExpense.some((amount) => amount > 0);
            noDataEl.classList.toggle('hidden', hasData);
            if (!hasData) noDataEl.innerText = '해당 연도에 수입·지출 내역이 없습니다.';
            if (chartWrapper && !hasData) chartWrapper.style.display = 'none';
        }
        new Chart(chartEl.getContext('2d'), {
            type: 'line',
            data: {
                labels: Array.from({ length: 12 }, (_, index) => `${index + 1}월`),
                datasets: [
                    {
                        label: '수입',
                        data: monthlyIncome,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        borderWidth: 2.5,
                        pointRadius: 3,
                        pointHoverRadius: 5,
                        tension: 0.3,
                        fill: true,
                    },
                    {
                        label: '지출',
                        data: monthlyExpense,
                        borderColor: '#ef4444',
                        backgroundColor: 'rgba(239, 68, 68, 0.08)',
                        borderWidth: 2.5,
                        pointRadius: 3,
                        pointHoverRadius: 5,
                        tension: 0.3,
                        fill: true,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'end',
                        labels: { boxWidth: 8, usePointStyle: true, font: { size: 9 } },
                    },
                    tooltip: {
                        callbacks: {
                            label: (context) => ` ${context.dataset.label}: ${typeof formatMoney === 'function' ? formatMoney(context.parsed.y) : context.parsed.y.toLocaleString()}`,
                        },
                    },
                },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 9 }, color: '#9ca3af' } },
                    y: { beginAtZero: true, ticks: { font: { size: 9 }, callback: (value) => typeof formatMoney === 'function' ? formatMoney(value) : value.toLocaleString() } },
                },
            },
        });
    } else if (mode === 'cumulative') {
        if (totalAmountEl) {
            const titleText = '지난달 vs 이번달';
            const titleColor = window.showCumulativeIncome ? 'text-gray-600' : 'text-red-500';
            totalAmountEl.innerHTML = `<span class="text-sm font-bold ${titleColor} truncate">${titleText}</span>`;
            totalAmountEl.className = 'flex-1 mb-1 flex justify-end items-center min-w-0 pl-2';
        }

        if (chartWrapper) {
            chartWrapper.classList.add('relative');
            const oldToggle = document.getElementById('chart-income-toggle');
            if (oldToggle) oldToggle.remove();

            const isChecked = window.showCumulativeIncome ? 'checked' : '';
            chartWrapper.insertAdjacentHTML(
                'beforeend',
                `
                <label id="chart-income-toggle" class="absolute top-2 left-2 z-10 flex items-center gap-1.5 cursor-pointer bg-white/80 backdrop-blur-sm px-2.5 py-1.5 rounded-md border border-gray-200 shadow-sm transition active:scale-95">
                    <input type="checkbox" ${isChecked} onchange="window.toggleCumIncome(this.checked)" class="w-3.5 h-3.5 text-blue-500 rounded border-gray-300 focus:ring-blue-500 cursor-pointer">
                    <span class="text-[10px] ${window.showCumulativeIncome ? 'text-blue-600 font-bold' : 'text-gray-500 font-medium'} leading-none mt-px whitespace-nowrap">수입 포함</span>
                </label>
            `
            );
        }

        let prevY = targetY;
        let prevM = targetM - 1;
        if (prevM < 0) {
            prevM = 11;
            prevY--;
        }
        const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, '0')}`;

        const daysInMonth = new Date(targetY, targetM + 1, 0).getDate();
        const labels = Array.from({ length: daysInMonth }, (_, i) => i + 1);

        const currentExpenses = globalData.filter(
            (d) => d.Type === 'expense' && d.Date?.startsWith(prefix)
        );
        const prevExpenses = globalData.filter(
            (d) => d.Type === 'expense' && d.Date?.startsWith(prevPrefix)
        );
        const currentIncomes = globalData.filter(
            (d) => d.Type === 'income' && d.Date?.startsWith(prefix)
        );
        const prevIncomes = globalData.filter(
            (d) => d.Type === 'income' && d.Date?.startsWith(prevPrefix)
        );

        const currentCum = new Array(daysInMonth).fill(null);
        const prevCum = new Array(daysInMonth).fill(null);
        const currentIncCum = new Array(daysInMonth).fill(null);
        const prevIncCum = new Array(daysInMonth).fill(null);

        let currentSum = 0,
            prevSum = 0,
            currentIncSum = 0,
            prevIncSum = 0;
        const today = new Date();
        const isActualCurrentMonth =
            targetY === today.getFullYear() && targetM === today.getMonth();
        const todayDate = today.getDate();
        const daysInPrevMonth = new Date(prevY, prevM + 1, 0).getDate();

        for (let i = 1; i <= daysInMonth; i++) {
            if (i <= daysInPrevMonth) {
                const pDayStr = String(i).padStart(2, '0');
                prevSum += prevExpenses
                    .filter((d) => d.Date.substring(8, 10) === pDayStr)
                    .reduce((a, b) => a + Number(b.Amount), 0);
                prevIncSum += prevIncomes
                    .filter((d) => d.Date.substring(8, 10) === pDayStr)
                    .reduce((a, b) => a + Number(b.Amount), 0);
            }
            prevCum[i - 1] = prevSum;
            prevIncCum[i - 1] = prevIncSum;

            if (!(isActualCurrentMonth && i > todayDate)) {
                const cDayStr = String(i).padStart(2, '0');
                currentSum += currentExpenses
                    .filter((d) => d.Date.substring(8, 10) === cDayStr)
                    .reduce((a, b) => a + Number(b.Amount), 0);
                currentIncSum += currentIncomes
                    .filter((d) => d.Date.substring(8, 10) === cDayStr)
                    .reduce((a, b) => a + Number(b.Amount), 0);
                currentCum[i - 1] = currentSum;
                currentIncCum[i - 1] = currentIncSum;
            }
        }

        // 오늘 이후 미리 입력한 지출은 예정 지출로 예측선에 반영합니다.
        // 예상선은 오늘까지의 실제 누적액에 남은 기간의 일평균과 예정 지출을 더합니다.
        const plannedExpensesByDay = new Map();
        if (isActualCurrentMonth) {
            currentExpenses.forEach((item) => {
                const day = Number(String(item.Date || '').slice(8, 10));
                if (day > todayDate && day <= daysInMonth) {
                    plannedExpensesByDay.set(
                        day,
                        (plannedExpensesByDay.get(day) || 0) + (Number(item.Amount) || 0)
                    );
                }
            });
        }
        const plannedExpenseTotal = [...plannedExpensesByDay.values()].reduce((sum, amount) => sum + amount, 0);
        const hasMonthEndForecast =
            isActualCurrentMonth &&
            todayDate < daysInMonth &&
            (currentSum > 0 || plannedExpenseTotal > 0);
        const forecastCum = hasMonthEndForecast ? new Array(daysInMonth).fill(null) : null;
        if (forecastCum) {
            const averageDailyExpense = currentSum / todayDate;
            let plannedExpenseToDate = 0;
            for (let day = todayDate; day <= daysInMonth; day++) {
                plannedExpenseToDate += plannedExpensesByDay.get(day) || 0;
                forecastCum[day - 1] =
                    currentSum + averageDailyExpense * (day - todayDate) + plannedExpenseToDate;
            }
        }

        if (chartWrapper) chartWrapper.style.display = 'flex';
        if (noDataEl) noDataEl.classList.add('hidden');

        const chartDatasets = [];

        if (window.showCumulativeIncome) {
            chartDatasets.push({
                label: '지난달 수입',
                data: prevIncCum,
                borderColor: '#93c5fd',
                backgroundColor: 'transparent',
                borderWidth: 1.5,
                borderDash: [3, 3],
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
                hidden: true,
            });
            chartDatasets.push({
                label: '이번달 수입',
                data: currentIncCum,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.08)',
                borderWidth: 2.5,
                pointRadius: (context) =>
                    isActualCurrentMonth && context.dataIndex === todayDate - 1 ? 2.5 : 0,
                pointHoverRadius: 5,
                fill: true,
                tension: 0.3,
            });
        }

        chartDatasets.push({
            label: '지난달 지출',
            data: prevCum,
            borderColor: '#d1d5db',
            backgroundColor: 'transparent',
            borderWidth: 1.5,
            borderDash: [3, 3],
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.3,
        });
        chartDatasets.push({
            label: '이번달 지출',
            data: currentCum,
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            borderWidth: 2.5,
            pointRadius: (context) =>
                isActualCurrentMonth && context.dataIndex === todayDate - 1 ? 2.5 : 0,
            pointHoverRadius: 5,
            fill: true,
            tension: 0.3,
        });
        if (forecastCum) {
            chartDatasets.push({
                label: '월말 예상 지출',
                data: forecastCum,
                borderColor: '#f97316',
                backgroundColor: 'transparent',
                borderWidth: 2,
                borderDash: [6, 4],
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
                fill: false,
            });
        }

        new Chart(chartEl.getContext('2d'), {
            type: 'line',
            data: { labels: labels, datasets: chartDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 20, bottom: 0, left: 10, right: 10 } },
                interaction: { mode: 'index', intersect: false },
                elements: { point: { radius: 0, hitRadius: 10, hoverRadius: 5 } },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'end',
                        labels: {
                            boxWidth: 8,
                            usePointStyle: true,
                            font: { size: 9, family: "'Pretendard', sans-serif" },
                        },
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleFont: { size: 11 },
                        bodyFont: { size: 11, weight: 'bold' },
                        padding: 10,
                        callbacks: {
                            title: (items) => `${items[0].label}일 누적액`,
                            label: (context) => {
                                if (context.parsed.y !== null && context.parsed.y > 0) {
                                    return ` ${context.dataset.label}: ${typeof formatMoney === 'function' ? formatMoney(context.parsed.y) : context.parsed.y.toLocaleString()}`;
                                }
                            },
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { maxTicksLimit: 7, font: { size: 9 }, color: '#9ca3af' },
                    },
                    y: {
                        display: true,
                        min: 0,
                        grid: { color: 'rgba(156, 163, 175, 0.15)' },
                        ticks: {
                            maxTicksLimit: 5,
                            font: { size: 8 },
                            color: '#9ca3af',
                            callback: (value) => {
                                const amount = Number(value) || 0;
                                if (currentCountry === 'KR' && Math.abs(amount) >= 10000) {
                                    const compact = amount / 10000;
                                    return `${compact.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`;
                                }
                                if (currentCountry === 'CN' && Math.abs(amount) >= 10000) {
                                    const compact = amount / 10000;
                                    return `¥${compact.toLocaleString('en-US', { maximumFractionDigits: 1 })}万`;
                                }
                                return currentCountry === 'CN'
                                    ? `¥${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                                    : amount.toLocaleString('ko-KR');
                            },
                        },
                    },
                },
            },
        });
    } else {
        const oldToggle = document.getElementById('chart-income-toggle');
        if (oldToggle) oldToggle.remove();

        const isExpense = mode === 'expense';
        const periodPrefix = isAnnual ? `${targetY}-` : prefix;
        const sumByCategory = (period) => {
            const totals = {};
            globalData.forEach((item) => {
                if (item.Type !== mode || !item.Date?.startsWith(period)) return;
                const label = globalCategories.find((c) => c.Value === item.Category)?.Label || '미분류';
                totals[label] = (totals[label] || 0) + Number(item.Amount);
            });
            return totals;
        };
        const totals = sumByCategory(periodPrefix);
        const sum = Object.values(totals).reduce((a, b) => a + b, 0);
        // 월별 화면에서는 지난달 한 달 전체의 금액을 함께 보여줍니다.
        const previousMonth = new Date(targetY, targetM - 1, 1);
        const previousPrefix = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, '0')}`;
        const previous = isAnnual
            ? null
            : { totals: sumByCategory(previousPrefix), prefix: previousPrefix, label: `${previousMonth.getMonth() + 1}월` };

        if (totalAmountEl) {
            const textColor = isExpense ? 'text-red-500' : 'text-blue-500';
            const periodLabel = isAnnual ? `${targetY}년 연간 합계` : '총';
            totalAmountEl.innerHTML = `<span class="text-sm font-bold ${textColor} truncate">${periodLabel} ${typeof formatMoney === 'function' ? formatMoney(sum) : sum.toLocaleString()}</span>`;
            totalAmountEl.className = 'flex-1 mb-1 flex justify-end items-center min-w-0 pl-2';
        }

        if (!Object.keys(totals).length && !Object.keys(previous?.totals || {}).length) {
            if (chartWrapper) chartWrapper.style.display = 'none';
            if (noDataEl) {
                noDataEl.innerText = isExpense ? '지출 내역이 없습니다.' : '수입 내역이 없습니다.';
                noDataEl.classList.remove('hidden');
            }
        } else {
            if (chartWrapper) chartWrapper.style.display = 'flex';
            if (noDataEl) noDataEl.classList.add('hidden');

            window.renderCategoryList(totals, mode, periodPrefix, previous);
        }
    }

    // ==========================================
    // 💳 하단 카드별 정산 리스트 렌더링
    // ==========================================
    try {
        const container = document.getElementById('card-stats-container');
        if (!container) return;
        if (isAnnual) {
            container.innerHTML = '';
            container.classList.add('hidden');
            return;
        }
        container.classList.remove('hidden');

        window.cardStatMode = window.cardStatMode || 'calendar';
        const isBilling = window.cardStatMode === 'billing';

        const btnClassOn = 'bg-white text-gray-800 shadow-sm rounded-md px-2 py-1 transition-all';
        const btnClassOff = 'text-gray-400 hover:text-gray-600 px-2 py-1 transition-all';

        container.innerHTML = `
            <div class="flex justify-between items-end mb-3 mt-6">
                <h3 class="text-xs font-bold text-gray-500">카드별 결제액</h3>
                <div class="flex bg-gray-100 p-0.5 rounded-lg text-[10px] font-bold">
                    <button onclick="setCardStatMode('calendar')" class="${!isBilling ? btnClassOn : btnClassOff}">1일~말일</button>
                    <button onclick="setCardStatMode('billing')" class="${isBilling ? btnClassOn : btnClassOff}">기준일</button>
                </div>
            </div>`;

        const cardSums = {};
        const cardDiscounts = {};

        globalData.forEach((item) => {
            if (item.Type !== 'expense') return;
            const parsed =
                typeof parseMemo === 'function'
                    ? parseMemo(item.Memo)
                    : { payMethod: item.Memo, discount: 0 };
            const cardDef = globalCards.find((c) => c.Label.split('|')[0] === parsed.payMethod);
            if (!cardDef) return;

            const dayStr = cardDef.Label.split('|')[1] || '31';
            const isEnd = dayStr === '말' || dayStr === '말일' || dayStr === '31';
            let isTargetMonth = false;

            if (isBilling) {
                const d = new Date(item.Date);
                let y = d.getFullYear(),
                    m = d.getMonth();
                if (!isEnd && d.getDate() > parseInt(dayStr)) {
                    m++;
                    if (m > 11) {
                        m = 0;
                        y++;
                    }
                }
                if (`${y}-${String(m + 1).padStart(2, '0')}` === prefix) {
                    isTargetMonth = true;
                }
            } else {
                if (item.Date.startsWith(prefix)) {
                    isTargetMonth = true;
                }
            }

            if (isTargetMonth) {
                cardSums[parsed.payMethod] =
                    (cardSums[parsed.payMethod] || 0) + Number(item.Amount);
                cardDiscounts[parsed.payMethod] =
                    (cardDiscounts[parsed.payMethod] || 0) + (parsed.discount || 0);
            }
        });

        const cardStatsList = [];

        globalCards.forEach((card) => {
            const [name, dayStr] = card.Label.split('|');
            const isEnd = dayStr === '말' || dayStr === '말일' || dayStr === '31';

            let start, end;
            if (isBilling) {
                if (isEnd) {
                    start = new Date(targetY, targetM, 1);
                    end = new Date(targetY, targetM + 1, 0);
                } else {
                    const closingDay = parseInt(dayStr);
                    end = new Date(targetY, targetM, closingDay);
                    start = new Date(targetY, targetM - 1, closingDay + 1);
                }
            } else {
                start = new Date(targetY, targetM, 1);
                end = new Date(targetY, targetM + 1, 0);
            }

            const displayDay = isBilling ? (isEnd ? '말일' : `${dayStr}일`) : '1일~말일';
            const amount = cardSums[name] || 0;
            const discount = cardDiscounts[name] || 0;

            if (amount > 0) {
                cardStatsList.push({ name, displayDay, start, end, amount, discount });
            }
        });

        cardStatsList.sort((a, b) => {
            if (b.amount !== a.amount) return b.amount - a.amount;
            return a.name.localeCompare(b.name);
        });

        cardStatsList.forEach((stat) => {
            container.insertAdjacentHTML(
                'beforeend',
                `<div onclick="if(typeof openCardDetailModal === 'function') openCardDetailModal(${inlineArg(stat.name)}, ${inlineArg(prefix)}, ${inlineArg(window.cardStatMode)})" class="bg-gray-50 px-3 py-2 rounded-xl border border-gray-100 mb-2 shadow-sm cursor-pointer hover:bg-gray-200 active:scale-[0.99] transition flex justify-between items-center">
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center mb-1">
                            <span class="text-sm font-extrabold text-gray-800 leading-none truncate">${escapeHTML(stat.name)}</span>
                            <span class="text-[10px] text-indigo-500 font-bold ml-1 shrink-0">기준: ${escapeHTML(stat.displayDay)}</span>
                        </div>
                        <div class="text-[10px] text-gray-400 flex items-center gap-1">
                            <span class="material-symbols-outlined text-[12px]">calendar_today</span>
                            ${stat.start.toLocaleDateString()} ~ ${stat.end.toLocaleDateString()}
                        </div>
                    </div>
                    <div class="text-right shrink-0 ml-3">
                        <p class="text-sm font-black text-gray-900 leading-none">${typeof formatMoney === 'function' ? formatMoney(stat.amount) : stat.amount.toLocaleString()}</p>
                        ${stat.discount > 0 ? `<p class="text-[10px] text-blue-500 mt-1 font-bold tracking-tight">할인 ${typeof formatMoney === 'function' ? formatMoney(stat.discount) : stat.discount.toLocaleString()}</p>` : ''}
                    </div>
                </div>`
            );
        });

        if (cardStatsList.length === 0) {
            container.insertAdjacentHTML(
                'beforeend',
                '<p class="text-center text-gray-400 text-sm py-4 font-medium">이번달 정산될 카드 내역이 없습니다.</p>'
            );
        }
    } catch (e) {
        console.error('카드 리스트 렌더링 중 에러 발생:', e);
    }
};
