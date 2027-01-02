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
// 이번 달 월말 지출 예상
// 오늘까지 쓴 금액에, 최근 석 달이 같은 날짜 이후에 쓴 금액(중앙값)과 미리 입력한 지출을 더합니다.
// 관리비처럼 특정 날짜에 나가는 돈이 그 날짜에 반영되고, 어쩌다 한 번 큰돈을 쓴 달에 끌려가지 않습니다.
// ==========================================
window.forecastMonthExpense = (today = new Date()) => {
    const year = today.getFullYear();
    const month = today.getMonth();
    const day = today.getDate();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    if (day >= daysInMonth) return null;

    const monthKey = (offset) => {
        const date = new Date(year, month + offset, 1);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    };
    const expenses = (globalData || [])
        .filter((item) => item.Type === 'expense' && item.Date)
        .map((item) => ({
            date: String(item.Date).slice(0, 10),
            day: Number(String(item.Date).slice(8, 10)),
            amount: Number(item.Amount) || 0,
            key: `${item.Category}|${parseMemo(item.Memo).itemName.trim()}`,
        }));
    const sum = (list) => list.reduce((total, item) => total + item.amount, 0);
    const current = expenses.filter((item) => item.date.startsWith(monthKey(0)));
    const spent = sum(current.filter((item) => item.day <= day));
    const planned = current.filter((item) => item.day > day);

    const firstDate = expenses.reduce((first, item) => (item.date < first ? item.date : first), '9999');
    const currentKeys = new Set(current.map((item) => item.key));
    const history = [-1, -2, -3]
        .map(monthKey)
        .filter((key) => firstDate <= `${key}-${String(day).padStart(2, '0')}`)
        .map((key) => expenses.filter((item) => item.date.startsWith(key)))
        .filter((list) => list.length)
        .map((list) =>
            list.filter((item) => {
                if (item.day <= day) return false;
                // 한 달에 한 번 나가는 돈을 이번 달에 이미 냈거나 미리 입력했다면 다시 더하지 않습니다.
                const isMonthly = list.filter((other) => other.key === item.key).length === 1;
                return !(isMonthly && currentKeys.has(item.key));
            })
        );
    if (!history.length && spent <= 0 && !planned.length) return null;

    const daily = new Array(daysInMonth + 1).fill(0);
    if (history.length) {
        const totals = history.map(sum).sort((a, b) => a - b);
        const middle = Math.floor(totals.length / 2);
        const typical = totals.length % 2 ? totals[middle] : (totals[middle - 1] + totals[middle]) / 2;
        const all = history.flat();
        const allTotal = sum(all);
        if (typical > 0 && allTotal > 0) {
            all.forEach((item) => {
                daily[Math.min(item.day, daysInMonth)] += (item.amount * typical) / allTotal;
            });
        }
    } else {
        // 비교할 지난 기록이 없으면 지금까지의 하루 평균을 씁니다.
        for (let date = day + 1; date <= daysInMonth; date++) daily[date] = spent / day;
    }
    planned.forEach((item) => (daily[item.day] += item.amount));

    // cumulative[날짜] = 그날까지의 예상 누적액 (오늘부터 말일까지)
    const cumulative = new Array(daysInMonth + 1).fill(null);
    cumulative[day] = spent;
    for (let date = day + 1; date <= daysInMonth; date++) cumulative[date] = cumulative[date - 1] + daily[date];
    return { total: cumulative[daysInMonth], cumulative, months: history.length };
};

// ==========================================
// 누적추이: 이번 달과 지난달의 날짜별 누적액, 월말 예상
// ==========================================
window.renderCumulativeChart = (canvas, year, month) => {
    const today = new Date();
    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const lastDay = isCurrentMonth ? today.getDate() : daysInMonth;
    const keyOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const previousDate = new Date(year, month - 1, 1);
    const monthName = `${month + 1}월`;
    const previousName = `${previousDate.getMonth() + 1}월`;

    // 지난달이 더 길면 남는 날짜의 금액을 마지막 칸에 더해 총액이 줄지 않게 합니다.
    const accumulate = (type, key, until) => {
        const daily = new Array(daysInMonth).fill(0);
        globalData.forEach((item) => {
            if (item.Type !== type || !item.Date?.startsWith(key)) return;
            const day = Number(item.Date.slice(8, 10));
            if (day <= until) daily[Math.min(day, daysInMonth) - 1] += Number(item.Amount) || 0;
        });
        let total = 0;
        return daily.map((amount, index) => {
            total += amount;
            return index < until ? total : null;
        });
    };
    const current = accumulate('expense', keyOf(new Date(year, month, 1)), lastDay);
    const previous = accumulate('expense', keyOf(previousDate), 31);
    const forecast = isCurrentMonth ? window.forecastMonthExpense(today) : null;

    const spent = current[lastDay - 1];
    const previousTotal = previous[daysInMonth - 1];
    const previousSameDay = previous[lastDay - 1];
    const money = (value) => formatMoney(currentCountry === 'KR' ? Math.round(value) : Math.round(value * 100) / 100);
    const compact = (value) => `${currentCountry === 'CN' ? '¥' : ''}${formatCalendarAmount(value)}`;

    // ----- 위쪽 요약 (선의 범례를 겸합니다) -----
    const difference = (value, base, label) => {
        if (!base) return '';
        const gap = value - base;
        if (Math.round(gap) === 0) return `${label}과 같음`;
        return `${label}보다 <b class="whitespace-nowrap ${gap > 0 ? 'text-red-500' : 'text-emerald-600'}">${gap > 0 ? '+' : '−'}${compact(Math.abs(gap))}</b>`;
    };
    const tile = (line, label, value, detail) => `
        <div class="min-w-0">
            <p class="flex items-center gap-1 text-[10px] font-medium text-gray-500"><span class="cumulative-line cumulative-line--${line}" aria-hidden="true"></span>${label}</p>
            <p class="cumulative-amount font-bold text-gray-800">${money(value)}</p>
            <p class="text-[10px] leading-[14px] text-gray-500">${detail}</p>
        </div>`;
    const summary = document.getElementById('cumulative-summary');
    if (summary) {
        const tiles = [
            tile('current', isCurrentMonth ? `${monthName} 오늘까지` : monthName, spent, difference(spent, isCurrentMonth ? previousSameDay : previousTotal, isCurrentMonth ? '같은 날' : previousName)),
            tile('previous', `${previousName} 전체`, previousTotal, isCurrentMonth ? `${lastDay}일까지 ${compact(previousSameDay)}` : ''),
        ];
        if (forecast) tiles.push(tile('forecast', '월말 예상', forecast.total, difference(forecast.total, previousTotal, previousName)));
        summary.style.gridTemplateColumns = `repeat(${tiles.length}, minmax(0, 1fr))`;
        summary.innerHTML = tiles.join('');
    }

    const line = (label, data, color, options = {}) => ({
        label,
        data,
        borderColor: color,
        backgroundColor: 'transparent',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointBackgroundColor: color,
        // 누적액이 실제보다 아래나 위로 휘어 보이지 않게 합니다.
        cubicInterpolationMode: 'monotone',
        ...options,
    });
    const datasets = [
        line(`${monthName} 지출`, current, '#ef4444', {
            borderWidth: 3,
            fill: true,
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            pointRadius: (context) => (isCurrentMonth && context.dataIndex === lastDay - 1 ? 4 : 0),
        }),
        line(`${previousName} 지출`, previous, '#9ca3af'),
    ];
    if (forecast) {
        datasets.push(line('예상 지출', forecast.cumulative.slice(1), '#f87171', { borderDash: [5, 4] }));
    }
    let incomeNote = '';
    if (window.showCumulativeIncome) {
        const income = accumulate('income', keyOf(new Date(year, month, 1)), lastDay);
        const previousIncome = accumulate('income', keyOf(previousDate), 31);
        datasets.push(line(`${monthName} 수입`, income, '#3b82f6', { borderWidth: 2.5 }));
        datasets.push(line(`${previousName} 수입`, previousIncome, '#93c5fd', { borderWidth: 1.5 }));
        incomeNote = `<p class="flex flex-wrap items-center gap-x-3"><span class="inline-flex items-center gap-1"><span class="cumulative-line cumulative-line--income" aria-hidden="true"></span>${monthName} 수입 ${money(income[lastDay - 1])}</span><span class="inline-flex items-center gap-1"><span class="cumulative-line cumulative-line--previous-income" aria-hidden="true"></span>${previousName} 수입 ${money(previousIncome[daysInMonth - 1])}</span></p>`;
    }
    const note = document.getElementById('cumulative-note');
    if (note) {
        const basis = !forecast
            ? ''
            : forecast.months
              ? `예상은 ${forecast.months === 1 ? '지난달' : `최근 ${forecast.months}개월`}의 ${lastDay + 1}일 이후 지출과 미리 입력한 지출로 계산해요.`
              : '예상은 지금까지의 하루 평균으로 계산해요. 기록이 쌓이면 더 정확해져요.';
        note.innerHTML = `${incomeNote}${basis ? `<p>${basis}</p>` : ''}`;
    }

    // 선 끝의 금액과 오늘 위치를 그래프 위에 직접 적습니다.
    const annotations = {
        id: 'cumulativeAnnotations',
        afterDatasetsDraw: (chart) => {
            const { ctx, chartArea, scales } = chart;
            ctx.save();
            ctx.font = "bold 10px 'Pretendard', sans-serif";
            if (isCurrentMonth) {
                const x = scales.x.getPixelForValue(lastDay - 1);
                ctx.strokeStyle = 'rgba(156, 163, 175, 0.5)';
                ctx.lineWidth = 1;
                ctx.setLineDash([2, 3]);
                ctx.beginPath();
                ctx.moveTo(x, chartArea.top);
                ctx.lineTo(x, chartArea.bottom);
                ctx.stroke();
                ctx.fillStyle = '#9ca3af';
                ctx.textAlign = lastDay < 4 ? 'left' : lastDay > daysInMonth - 3 ? 'right' : 'center';
                ctx.fillText('오늘', x, chartArea.top - 5);
            }
            const ends = [
                { value: previousTotal, text: `${previousName} ${compact(previousTotal)}`, color: '#9ca3af' },
                forecast
                    ? { value: forecast.total, text: `예상 ${compact(forecast.total)}`, color: '#ef4444' }
                    : !isCurrentMonth && { value: spent, text: `${monthName} ${compact(spent)}`, color: '#ef4444' },
            ]
                .filter((end) => end && end.value > 0)
                .sort((a, b) => b.value - a.value)
                .map((end) => ({ ...end, y: scales.y.getPixelForValue(end.value) }));
            // 글자 둘레를 카드 배경색으로 칠해 선과 겹쳐도 읽히게 합니다.
            ctx.textAlign = 'right';
            ctx.setLineDash([]);
            ctx.lineJoin = 'round';
            ctx.lineWidth = 4;
            ctx.strokeStyle = getComputedStyle(document.getElementById('chart-wrapper')).backgroundColor;
            ends.forEach((end, index) => {
                // 높은 선은 위에, 낮은 선은 아래에 적어 두 금액이 겹치지 않게 합니다.
                const y = index === 0 ? end.y - 7 : Math.min(end.y + 15, chartArea.bottom - 4);
                ctx.strokeText(end.text, chartArea.right, y);
                ctx.fillStyle = end.color;
                ctx.fillText(end.text, chartArea.right, y);
            });
            ctx.restore();
        },
    };

    new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: { labels: Array.from({ length: daysInMonth }, (_, index) => index + 1), datasets },
        plugins: [annotations],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 18, right: 4 } },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    titleFont: { size: 11 },
                    bodyFont: { size: 11, weight: 'bold' },
                    padding: 10,
                    // 오늘은 실제 금액이 있으므로 같은 값인 예상은 뺍니다.
                    filter: (item) =>
                        item.parsed.y !== null && !(item.dataset.label === '예상 지출' && item.dataIndex === lastDay - 1),
                    callbacks: {
                        title: (items) => (items.length ? `${items[0].label}일까지 누적` : ''),
                        label: (item) => ` ${item.dataset.label}: ${money(item.parsed.y)}`,
                    },
                },
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        autoSkip: false,
                        maxRotation: 0,
                        font: { size: 10 },
                        color: '#9ca3af',
                        callback: (_, index) =>
                            [1, 5, 10, 15, 20, 25, daysInMonth].includes(index + 1) ? index + 1 : '',
                    },
                },
                y: {
                    min: 0,
                    border: { display: false },
                    grid: { color: 'rgba(156, 163, 175, 0.15)' },
                    ticks: { maxTicksLimit: 5, font: { size: 10 }, color: '#9ca3af', callback: (value) => compact(value) },
                },
            },
        },
    });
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
    document.getElementById('cumulative-summary')?.classList.toggle('hidden', mode !== 'cumulative');
    document.getElementById('cumulative-note')?.classList.toggle('hidden', mode !== 'cumulative');

    if (isAnnual && mode === 'annualTrend') {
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
            totalAmountEl.innerHTML = `<label class="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold ${window.showCumulativeIncome ? 'text-blue-600' : 'text-gray-500'}">
                <input type="checkbox" ${window.showCumulativeIncome ? 'checked' : ''} onchange="window.toggleCumIncome(this.checked)" class="w-3.5 h-3.5 rounded border-gray-300 cursor-pointer">수입 포함
            </label>`;
            totalAmountEl.className = 'flex-1 mb-1 flex justify-end items-center min-w-0 pl-2';
        }
        if (chartWrapper) chartWrapper.style.display = 'flex';
        if (noDataEl) noDataEl.classList.add('hidden');
        window.renderCumulativeChart(chartEl, targetY, targetM);
    } else {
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
