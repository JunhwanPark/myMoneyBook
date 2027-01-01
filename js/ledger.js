// ==========================================
// 📅 가계부 메인 내역 및 달력 렌더링 전용 (ledger.js)
// ==========================================

window.getMonthlyDailyLeaders = (data, monthPrefix) => {
    const totalsByDate = new Map();
    (data || []).forEach((item) => {
        const date = String(item.Date || '').slice(0, 10);
        if (!date.startsWith(monthPrefix)) return;
        const amount = Number(item.Amount) || 0;
        const totals = totalsByDate.get(date) || { income: 0, expense: 0 };
        if (item.Type === 'income') totals.income += amount;
        else if (item.Type === 'expense') totals.expense += amount;
        totalsByDate.set(date, totals);
    });

    const datesForTop = (type) => {
        const maxAmount = Math.max(0, ...[...totalsByDate.values()].map((totals) => totals[type]));
        if (maxAmount <= 0) return new Set();
        return new Set(
            [...totalsByDate.entries()]
                .filter(([, totals]) => totals[type] === maxAmount)
                .map(([date]) => date)
        );
    };

    return { expense: datesForTop('expense'), income: datesForTop('income') };
};

// 💡 월별 타이틀 갱신
window.updateMonthTitles = function () {
    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth() + 1;
    const titleStr = `${year}년 ${month}월`;

    if (document.getElementById('daily-month-title'))
        document.getElementById('daily-month-title').innerText = titleStr;
    if (document.getElementById('stats-month-title'))
        document.getElementById('stats-month-title').innerText = titleStr;
    if (document.getElementById('monthly-month-title'))
        document.getElementById('monthly-month-title').innerText = titleStr;
};

// 💡 월 이동 (이전달/다음달 화살표)
window.changeGlobalMonth = (offset) => {
    currentDisplayDate = new Date(
        currentDisplayDate.getFullYear(),
        currentDisplayDate.getMonth() + offset,
        1
    );
    if (typeof updateMonthTitles === 'function') updateMonthTitles();
    if (typeof updateMonthlyTotals === 'function') updateMonthlyTotals();

    if (typeof renderDailyList === 'function' && typeof globalData !== 'undefined') {
        const searchInput = document.getElementById('search-input');
        const keyword = searchInput ? searchInput.value : '';
        renderDailyList(globalData, keyword);
    }

    if (
        document.getElementById('view-stats')?.classList.contains('active') &&
        typeof renderChart === 'function'
    ) {
        renderChart();
    }

    // 💡 window. 제거
    if (typeof calendar !== 'undefined' && calendar) {
        calendar.gotoDate(currentDisplayDate);
    }
};

// 💡 이번 달로 순간이동(복귀)
window.goToCurrentMonth = () => {
    currentDisplayDate = new Date();
    if (typeof updateMonthTitles === 'function') updateMonthTitles();

    if (typeof renderDailyList === 'function' && typeof globalData !== 'undefined') {
        const searchInput = document.getElementById('search-input');
        const keyword = searchInput ? searchInput.value : '';
        renderDailyList(globalData, keyword);
    }

    // 💡 window. 제거
    if (typeof calendar !== 'undefined' && calendar) {
        calendar.gotoDate(currentDisplayDate);
        if (typeof renderCalendarEvents === 'function') renderCalendarEvents();
    }

    if (typeof updateMonthlyTotals === 'function') updateMonthlyTotals();

    const statsTab = document.getElementById('view-stats');
    if (statsTab && statsTab.classList.contains('active') && typeof renderChart === 'function') {
        renderChart();
    }
};

// 💡 검색창 제어 함수
window.handleSearch = () => {
    const input = document.getElementById('search-input');
    const clearBtn = document.getElementById('search-clear-btn');
    const keyword = input.value;
    document.querySelector('.search-field-shell')?.classList.toggle('has-search-value', keyword.length > 0);

    if (keyword.length > 0) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');

    renderDailyList(globalData, keyword);
};

window.clearSearch = () => {
    const input = document.getElementById('search-input');
    input.value = '';
    document.querySelector('.search-field-shell')?.classList.remove('has-search-value');
    document.getElementById('search-clear-btn').classList.add('hidden');
    renderDailyList(globalData);
};

// 💡 리스트 정렬 순서 전역 상태 및 토글
window.listSortOrder = localStorage.getItem('listSortOrder') || 'asc';
window.collapsedDailyDates = new Set();

window.toggleDailyDateGroup = (button) => {
    const dateStr = button?.dataset.date;
    const contentId = button?.getAttribute('aria-controls');
    const content = contentId ? document.getElementById(contentId) : null;
    const summary = button?.querySelector('[data-daily-summary]');
    const arrow = button?.querySelector('[data-daily-arrow]');
    if (!dateStr || !content || !summary || !arrow) return;

    const isCollapsed = window.collapsedDailyDates.has(dateStr);
    if (isCollapsed) window.collapsedDailyDates.delete(dateStr);
    else window.collapsedDailyDates.add(dateStr);

    const shouldCollapse = !isCollapsed;
    button.setAttribute('aria-expanded', String(!shouldCollapse));
    content.classList.toggle('hidden', shouldCollapse);
    summary.classList.toggle('hidden', !shouldCollapse);
    arrow.textContent = shouldCollapse ? 'expand_more' : 'expand_less';
};

window.toggleListSortOrder = () => {
    window.listSortOrder = window.listSortOrder === 'asc' ? 'desc' : 'asc';
    localStorage.setItem('listSortOrder', window.listSortOrder);

    const searchInput = document.getElementById('search-input');
    const keyword = searchInput ? searchInput.value : '';
    if (typeof renderDailyList === 'function' && typeof globalData !== 'undefined') {
        renderDailyList(globalData, keyword);
    }
};

// 💡 가계부 메인 내역 리스트 렌더링
window.renderDailyList = (data, searchKeyword = '') => {
    const container = document.getElementById('daily-list-container');
    if (!container) return;

    if (typeof updateMonthTitles === 'function') updateMonthTitles();
    const prefix = `${currentDisplayDate.getFullYear()}-${String(currentDisplayDate.getMonth() + 1).padStart(2, '0')}`;
    const monthlyLeaders = window.getMonthlyDailyLeaders(data, prefix);

    let filtered = [];
    const isSearching = searchKeyword.trim().length > 0;

    // 👇 1. 추가: 체크박스가 켜져 있는지 확인합니다.
    const isCurrentMonthOnly = document.getElementById('search-current-month-only')?.checked;

    if (isSearching) {
        const kw = searchKeyword.trim().toLowerCase();
        filtered = data.filter((d) => {
            // 👇 2. 추가: '이번 달만 검색'이 켜져 있는데, 날짜가 이번 달(prefix)이 아니면 무조건 제외!
            if (isCurrentMonthOnly && !d.Date?.startsWith(prefix)) {
                return false;
            }

            const catLabel = globalCategories.find((c) => c.Value === d.Category)?.Label || '';
            // 저장용 표시(PAY:, DISC:)는 제외하고 화면에 보이는 내용만 검색합니다.
            const { itemName, payMethod, detailMemo } = parseMemo(d.Memo);
            const searchableText = [itemName, payMethod, detailMemo, catLabel].join(' ').toLowerCase();
            return searchableText.includes(kw);
        });
        const navEl = document.getElementById('daily-month-navigation');
        if (navEl) navEl.classList.add('hidden');
    } else {
        filtered = data.filter((d) => d.Date?.startsWith(prefix));
        const navEl = document.getElementById('daily-month-navigation');
        if (navEl) navEl.classList.remove('hidden');
    }

    container.innerHTML = filtered.length
        ? ''
        : isSearching
          ? '<p class="text-center text-gray-500 py-10">검색 결과가 없습니다.</p>'
          : '<p class="text-center text-gray-500 py-10">내역이 없습니다.</p>';

    if (filtered.length === 0) {
        document.getElementById('daily-total-expense').innerText = '0';
        return;
    }

    if (typeof applyTransactionBadges === 'function') applyTransactionBadges(filtered);

    let total = 0;
    const groupedByDate = {};

    filtered.forEach((item) => {
        if (item.Type === 'expense') total += Number(item.Amount);
        const dateStr = item.Date.substring(0, 10);
        if (!groupedByDate[dateStr]) groupedByDate[dateStr] = [];
        groupedByDate[dateStr].push(item);
    });

    document.getElementById('daily-total-expense').innerText = isSearching
        ? `검색 합계: ${formatMoney(total)}`
        : formatMoney(total);

    const sortedDates = Object.keys(groupedByDate).sort((a, b) => {
        return window.listSortOrder === 'asc'
            ? new Date(a) - new Date(b)
            : new Date(b) - new Date(a);
    });

    const sortText = window.listSortOrder === 'asc' ? '과거순 (1일 ➔ 말일)' : '최신순 (말일 ➔ 1일)';
    container.insertAdjacentHTML(
        'beforeend',
        `
        <div class="flex justify-end mb-2 px-1">
            <button onclick="toggleListSortOrder()" class="flex items-center gap-1 text-[10px] text-gray-500 hover:text-gray-700 font-bold bg-white border border-gray-200 px-2 py-1.5 rounded-lg shadow-sm transition-all active:scale-95">
                <span class="material-symbols-outlined text-[14px]">swap_vert</span>
                ${sortText}
            </button>
        </div>
    `
    );

    sortedDates.forEach((dateStr) => {
        const d = new Date(dateStr);
        const displayDate =
            typeof window.formatDateStr === 'function' ? window.formatDateStr(d) : dateStr;
        const itemsForDate = groupedByDate[dateStr];
        const dailyIncome = itemsForDate
            .filter((item) => item.Type === 'income')
            .reduce((sum, item) => sum + (Number(item.Amount) || 0), 0);
        const dailyExpense = itemsForDate
            .filter((item) => item.Type === 'expense')
            .reduce((sum, item) => sum + (Number(item.Amount) || 0), 0);
        const leaderBadges = [
            monthlyLeaders.expense.has(dateStr) ? '<span class="daily-leader-badge daily-leader-expense">🔥 지출 1위</span>' : '',
            monthlyLeaders.income.has(dateStr) ? '<span class="daily-leader-badge daily-leader-income">📈 수입 1위</span>' : '',
        ].join('');
        const isCollapsed = window.collapsedDailyDates.has(dateStr);
        const contentId = `daily-date-content-${dateStr.replace(/[^0-9-]/g, '')}`;

        container.insertAdjacentHTML(
            'beforeend',
            `<div class="mt-5 mb-2 border-b border-gray-100 px-1 pb-1">
                <button type="button" data-date="${dateStr}" aria-controls="${contentId}" aria-expanded="${!isCollapsed}" onclick="toggleDailyDateGroup(this)" class="w-full py-2 -my-2 text-xs font-bold text-gray-500 flex items-center gap-1 text-left">
                    <span class="material-symbols-outlined text-[14px]">calendar_today</span>
                    <span class="flex-1">${displayDate}</span>
                    ${leaderBadges}
                    <span data-daily-summary class="${isCollapsed ? 'flex' : 'hidden'} items-center gap-2 text-[10px] font-semibold">
                        ${dailyIncome !== 0 ? `<span class="text-blue-500">수입 ${formatMoney(dailyIncome)}</span>` : ''}
                        ${dailyExpense !== 0 ? `<span class="text-red-500">지출 ${formatMoney(dailyExpense)}</span>` : ''}
                    </span>
                    <span data-daily-arrow class="material-symbols-outlined text-[16px]">${isCollapsed ? 'expand_more' : 'expand_less'}</span>
                </button>
            </div>
            <div id="${contentId}" class="${isCollapsed ? 'hidden' : ''}"></div>`
        );

        const dateContent = document.getElementById(contentId);
        let orderedItemsForDate = itemsForDate;
        if (window.listSortOrder === 'desc') {
            orderedItemsForDate = [...itemsForDate].reverse();
        }

        orderedItemsForDate.forEach((item) => window.renderTransactionRow(dateContent, item));
    });
};

// 이번 달 현재까지와 전월 같은 날짜 구간의 지출 및 카테고리 변화를 전광판에 표시합니다.
window.updateSpendingTicker = () => {
    const ticker = document.getElementById('spending-ticker');
    const messageEl = document.getElementById('spending-ticker-message');
    const copyEl = document.getElementById('spending-ticker-copy');
    if (!ticker || !messageEl || !copyEl) return;

    const mainApp = document.getElementById('main-app');
    const activeView = document.querySelector('.tab-content.active');
    const labelEl = document.getElementById('spending-ticker-label');
    const setTickerLabel = (label) => {
        const textEl = labelEl?.querySelector('[data-ticker-label-text]');
        if (textEl) textEl.textContent = label;
        else if (labelEl) labelEl.textContent = label;
    };
    const exchangeRate = document.getElementById('ticker-exchange-rate');
    const isSettingsView = ['view-settings', 'view-assets-settings'].includes(activeView?.id);
    const tickerTrack = ticker.querySelector('.spending-ticker-track');
    const updateTickerSpeed = (isAssetReference = false) => {
        if (!tickerTrack) return;
        if (isAssetReference) tickerTrack.style.animationDuration = '36s';

        const messageWidth = messageEl.getBoundingClientRect().width;
        if (!messageWidth) return;

        let referenceSpeed = 40;
        try {
            if (isAssetReference) {
                referenceSpeed = messageWidth / 36;
                localStorage.setItem('myMoneyBookAssetTickerSpeed', String(referenceSpeed));
            } else {
                referenceSpeed = Number(localStorage.getItem('myMoneyBookAssetTickerSpeed')) || referenceSpeed;
            }
        } catch (error) {
            if (!isAssetReference) referenceSpeed = 40;
        }

        if (!isAssetReference && referenceSpeed > 0) {
            tickerTrack.style.animationDuration = `${Math.max(1, messageWidth / referenceSpeed)}s`;
        }
    };

    if (isSettingsView) {
        ticker.dataset.context = 'account';
        ticker.dataset.trend = 'same';
        setTickerLabel('월간 리포트');
        exchangeRate?.classList.add('hidden');
        messageEl.textContent = currentUserEmail || '계정 정보 없음';
        copyEl.textContent = currentUserEmail || '계정 정보 없음';
        ticker.classList.remove('hidden');
        mainApp?.classList.add('spending-ticker-visible');
        return;
    }

    if (window.currentAppMode === 'LIFE') {
        ticker.dataset.context = 'life';
        ticker.dataset.trend = 'same';
        setTickerLabel('월간 리포트');
        exchangeRate?.classList.add('hidden');
        const lifeMessage = typeof window.getLifeTickerInsights === 'function'
            ? window.getLifeTickerInsights()
            : '생활 기록을 불러오는 중입니다.';
        messageEl.innerHTML = lifeMessage;
        copyEl.innerHTML = lifeMessage;
        ticker.classList.remove('hidden');
        mainApp?.classList.add('spending-ticker-visible');
        updateTickerSpeed();
        return;
    }

    if (window.currentAppMode === 'ASSETS') {
        ticker.dataset.context = 'assets';
        ticker.dataset.trend = 'same';
        setTickerLabel('월간 리포트');
        exchangeRate?.classList.add('hidden');
        const assetMessage = typeof window.getAssetsTickerInsights === 'function'
            ? window.getAssetsTickerInsights()
            : '자산 정보를 불러오는 중입니다.';
        messageEl.innerHTML = assetMessage;
        copyEl.innerHTML = assetMessage;
        ticker.classList.remove('hidden');
        mainApp?.classList.add('spending-ticker-visible');
        updateTickerSpeed(true);
        return;
    }

    ticker.dataset.context = 'spending';
    setTickerLabel('월간 리포트');
    exchangeRate?.classList.toggle(
        'hidden',
        !(currentCountry === 'CN' && window.currentAppMode === 'LEDGER')
    );

    const isLedgerViewActive =
        window.currentAppMode !== 'ASSETS' &&
        ['view-daily', 'view-monthly', 'view-stats'].includes(activeView?.id);
    if (!isLedgerViewActive) {
        ticker.classList.add('hidden');
        mainApp?.classList.remove('spending-ticker-visible');
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateKey = (date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const currentStart = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const previousStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const previousEndDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    const previousCutoff = dateKey(
        new Date(
            today.getFullYear(),
            today.getMonth() - 1,
            Math.min(today.getDate(), previousEndDay)
        )
    );
    const previousPrefix = dateKey(previousStartDate).slice(0, 7);
    let currentExpense = 0;
    let previousExpense = 0;
    let currentIncome = 0;
    let previousIncome = 0;
    let previousFullMonthExpense = 0;
    const currentByCategory = new Map();
    const previousByCategory = new Map();
    const dailyExpenseTotals = new Map();
    const expenseRecords = [];
    let weekendExpense = 0;
    let weekdayExpense = 0;

    (globalData || []).forEach((item) => {
        if (!item.Date) return;
        const date = String(item.Date).slice(0, 10);
        const amount = Number(item.Amount) || 0;
        const isCurrentPeriod = date >= currentStart && date <= dateKey(today);
        const isPreviousPeriod = date.startsWith(previousPrefix) && date <= previousCutoff;

        if (item.Type === 'income') {
            if (isCurrentPeriod) currentIncome += amount;
            else if (isPreviousPeriod) previousIncome += amount;
            return;
        }
        if (item.Type !== 'expense') return;
        if (date.startsWith(previousPrefix)) previousFullMonthExpense += amount;

        const categoryKey = item.Category || '__uncategorized__';
        const categoryLabel =
            globalCategories.find((category) => category.Value === item.Category)?.Label ||
            item.Category ||
            '미분류';

        if (isCurrentPeriod) {
            currentExpense += amount;
            dailyExpenseTotals.set(date, (dailyExpenseTotals.get(date) || 0) + amount);
            expenseRecords.push({ date, amount, label: categoryLabel });
            const dayOfWeek = new Date(`${date}T00:00:00`).getDay();
            if (dayOfWeek === 0 || dayOfWeek === 6) weekendExpense += amount;
            else weekdayExpense += amount;
            const entry = currentByCategory.get(categoryKey) || { label: categoryLabel, amount: 0 };
            entry.amount += amount;
            currentByCategory.set(categoryKey, entry);
        } else if (isPreviousPeriod) {
            previousExpense += amount;
            const entry = previousByCategory.get(categoryKey) || { label: categoryLabel, amount: 0 };
            entry.amount += amount;
            previousByCategory.set(categoryKey, entry);
        }
    });

    const difference = currentExpense - previousExpense;
    window.spendingTickerRotationIndex = (window.spendingTickerRotationIndex || 0) + 1;
    const rotationSeed = Date.now() + window.spendingTickerRotationIndex + (currentCountry === 'CN' ? 2 : 0);
    const phraseVariant = Math.floor(Math.random() * 3);
    const formattedDifference = escapeHTML(formatMoney(Math.abs(difference)));
    let headline;
    if (difference < 0) {
        ticker.dataset.trend = 'less';
        const phrases = [
            `🎉 소비 페이스가 좋아요! 전월보다 <span class="spending-ticker-delta spending-ticker-delta--less">${formattedDifference}</span> 덜 썼어요.`,
            `🌿 지갑이 한결 가벼워요. 같은 기간보다 <span class="spending-ticker-delta spending-ticker-delta--less">${formattedDifference}</span> 아꼈어요.`,
            `👏 이번 달은 절약 흐름! 전월 동기간보다 <span class="spending-ticker-delta spending-ticker-delta--less">${formattedDifference}</span> 적게 썼어요.`,
        ];
        headline = phrases[phraseVariant];
    } else if (difference > 0) {
        ticker.dataset.trend = 'more';
        const phrases = [
            `⚠️ 지출 페이스가 빨라요! 전월보다 <span class="spending-ticker-delta spending-ticker-delta--more">${formattedDifference}</span> 더 썼어요.`,
            `🚦잠깐 점검! 같은 기간보다 지출이 <span class="spending-ticker-delta spending-ticker-delta--more">${formattedDifference}</span> 늘었어요.`,
            `🧐 소비가 한발 앞서가요. 전월 동기간보다 <span class="spending-ticker-delta spending-ticker-delta--more">${formattedDifference}</span> 더 썼어요.`,
        ];
        headline = phrases[phraseVariant];
    } else {
        ticker.dataset.trend = 'same';
        const phrases = currentExpense === 0
            ? ['😌 이번 달은 아직 지출이 없어요.', '🫧 조용한 소비 흐름, 아직 지출이 없어요.', '🌱 이번 달 지출은 출발 전이에요.']
            : ['😌 전월 같은 기간과 지출이 같아요.', '⚖️ 이번 달과 전월의 소비가 나란해요.', '🎯 지출이 전월 동기간과 딱 맞아요.'];
        headline = phrases[phraseVariant];
    }

    const categoryChanges = new Map();
    [...currentByCategory.keys(), ...previousByCategory.keys()].forEach((key) => {
        if (categoryChanges.has(key)) return;
        const current = currentByCategory.get(key);
        const previous = previousByCategory.get(key);
        const label = current?.label || previous?.label || '미분류';
        const amount = (current?.amount || 0) - (previous?.amount || 0);
        if (amount !== 0) categoryChanges.set(key, { label, amount });
    });
    const categorySummary = [...categoryChanges.values()]
        .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
        .slice(0, 2)
        .map(
            ({ label, amount }) =>
                `${escapeHTML(label)} <span class="spending-ticker-delta ${amount > 0 ? 'spending-ticker-delta--more' : 'spending-ticker-delta--less'}">${amount > 0 ? '+' : '−'}${escapeHTML(formatMoney(Math.abs(amount)))}</span>`
        )
        .join(' · ');
    const comparisonPhrases = [
        `전월 같은 기간 ${escapeHTML(formatMoney(previousExpense))} → 이번 달 ${escapeHTML(formatMoney(currentExpense))}.`,
        `지금까지 전월 ${escapeHTML(formatMoney(previousExpense))}, 이번 달 ${escapeHTML(formatMoney(currentExpense))}을 썼어요.`,
        `전월 동기간과 비교하면 ${escapeHTML(formatMoney(previousExpense))}에서 ${escapeHTML(formatMoney(currentExpense))}으로 바뀌었어요.`,
    ];

    const insights = [];
    const highestDay = [...dailyExpenseTotals.entries()]
        .filter(([, amount]) => amount > 0)
        .sort((a, b) => b[1] - a[1])[0];
    if (highestDay) {
        const [date, amount] = highestDay;
        const [, month, day] = date.split('-').map(Number);
        const dayPhrases = [
            `🗓️ 이번 달 지출 1위는 ${month}/${day} · ${escapeHTML(formatMoney(amount))}예요.`,
            `💸 가장 많이 쓴 날은 ${month}월 ${day}일(${escapeHTML(formatMoney(amount))})이에요.`,
            `📍 ${month}/${day}에 ${escapeHTML(formatMoney(amount))}을 써서 이번 달 최고 지출일로 기록됐어요.`,
        ];
        insights.push(dayPhrases[phraseVariant]);
    }

    const topCategory = [...currentByCategory.values()]
        .filter((entry) => entry.amount > 0)
        .sort((a, b) => b.amount - a.amount)[0];
    const positiveCategoryTotal = [...currentByCategory.values()]
        .reduce((sum, entry) => sum + Math.max(0, entry.amount), 0);
    if (topCategory && positiveCategoryTotal > 0) {
        const categoryShare = Math.round((topCategory.amount / positiveCategoryTotal) * 100);
        const categoryPhrases = [
            `🏷️ 이번 달 지출의 ${categoryShare}%는 ${escapeHTML(topCategory.label)}에서 나왔어요.`,
            `🔖 지출 1위 카테고리는 ${escapeHTML(topCategory.label)}(${categoryShare}%)예요.`,
            `📦 ${escapeHTML(topCategory.label)} 항목이 ${categoryShare}%로 가장 큰 비중을 차지해요.`,
        ];
        insights.push(categoryPhrases[phraseVariant]);
    }

    const activeSpendDays = [...dailyExpenseTotals.values()].filter((amount) => amount > 0).length;
    const noSpendDays = Math.max(0, today.getDate() - activeSpendDays);
    if (noSpendDays > 0) {
        const noSpendPhrases = [
            `🌼 오늘까지 ${noSpendDays}일은 지출 없이 보냈어요${noSpendDays >= 10 ? ' — 훌륭한 방어력!' : '.'}`,
            `🛡️ 이번 달은 ${noSpendDays}일 동안 지갑을 잘 지켰어요.`,
            `☘️ 지출이 없었던 날이 ${noSpendDays}일이에요. 작은 절약이 모이고 있네요.`,
        ];
        insights.push(noSpendPhrases[phraseVariant]);
    }

    const previousDaysElapsed = Math.min(today.getDate(), previousEndDay);
    const currentDailyAverage = currentExpense / today.getDate();
    const previousDailyAverage = previousExpense / previousDaysElapsed;
    if (currentExpense > 0 || previousExpense > 0) {
        const averageDifference = currentDailyAverage - previousDailyAverage;
        const averageComparison = averageDifference < 0
            ? '전월보다 낮아요'
            : averageDifference > 0
              ? '전월보다 높아요'
              : '전월과 같아요';
        const averagePhrases = [
            `📊 하루 평균 지출은 ${escapeHTML(formatMoney(currentDailyAverage))}으로 ${averageComparison}.`,
            `🧮 날짜를 모두 포함한 일평균 지출은 ${escapeHTML(formatMoney(currentDailyAverage))}이에요. (${averageComparison})`,
            `📈 하루 기준으로 보면 ${escapeHTML(formatMoney(currentDailyAverage))}을 썼어요. ${averageComparison}.`,
        ];
        insights.push(averagePhrases[phraseVariant]);
    }

    if (activeSpendDays > 0) {
        const averageActiveDay = currentExpense / activeSpendDays;
        const activeDayPhrases = [
            `🧾 지출이 있었던 ${activeSpendDays}일의 하루 평균은 ${escapeHTML(formatMoney(averageActiveDay))}이에요.`,
            `💳 쓴 날만 세면 하루 평균 ${escapeHTML(formatMoney(averageActiveDay))}이에요 (${activeSpendDays}일).`,
            `📅 지출한 날은 ${activeSpendDays}일, 그날들의 평균 지출은 ${escapeHTML(formatMoney(averageActiveDay))}예요.`,
        ];
        insights.push(activeDayPhrases[phraseVariant]);
    }

    const largestExpense = expenseRecords
        .filter((record) => record.amount > 0)
        .sort((a, b) => b.amount - a.amount)[0];
    if (largestExpense) {
        const largestExpensePhrases = [
            `🛍️ 이번 달 가장 큰 단건 지출은 ${escapeHTML(largestExpense.label)} ${escapeHTML(formatMoney(largestExpense.amount))}이에요.`,
            `🔍 한 번에 가장 많이 쓴 항목은 ${escapeHTML(largestExpense.label)}(${escapeHTML(formatMoney(largestExpense.amount))})예요.`,
            `💸 최대 단건 지출: ${escapeHTML(largestExpense.label)} · ${escapeHTML(formatMoney(largestExpense.amount))}.`,
        ];
        insights.push(largestExpensePhrases[phraseVariant]);
    }

    if (weekendExpense > 0) {
        const weekendShare = currentExpense > 0 ? Math.round((weekendExpense / currentExpense) * 100) : 0;
        const weekendPhrases = [
            `🌤️ 주말 지출은 ${escapeHTML(formatMoney(weekendExpense))}으로 이번 달의 ${weekendShare}%예요.`,
            `🧺 이번 달 주말에 ${escapeHTML(formatMoney(weekendExpense))}을 썼어요 (${weekendShare}%).`,
            `🎈 주말 소비 합계는 ${escapeHTML(formatMoney(weekendExpense))}, 평일은 ${escapeHTML(formatMoney(weekdayExpense))}이에요.`,
        ];
        insights.push(weekendPhrases[phraseVariant]);
    }

    const daysInCurrentMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    if (currentExpense > 0 && today.getDate() < daysInCurrentMonth && previousFullMonthExpense > 0) {
        const monthEndEstimate = Math.round((currentExpense / today.getDate()) * daysInCurrentMonth);
        const estimateDifference = monthEndEstimate - previousFullMonthExpense;
        const estimateRelation = estimateDifference > 0
            ? `지난달 전체보다 약 ${escapeHTML(formatMoney(estimateDifference))} 많아요`
            : estimateDifference < 0
              ? `지난달 전체보다 약 ${escapeHTML(formatMoney(Math.abs(estimateDifference)))} 적어요`
              : '지난달 전체와 비슷해요';
        const estimatePhrases = [
            `🔮 지금 속도라면 월말 지출은 약 ${escapeHTML(formatMoney(monthEndEstimate))}으로 예상돼요. ${estimateRelation}.`,
            `🧭 현재 일평균을 유지하면 이번 달 총지출은 약 ${escapeHTML(formatMoney(monthEndEstimate))} — ${estimateRelation}.`,
            `📆 단순 페이스 예상: 월말 약 ${escapeHTML(formatMoney(monthEndEstimate))}. ${estimateRelation}.`,
        ];
        insights.push(estimatePhrases[phraseVariant]);
    }

    if (currentIncome > 0) {
        const netAmount = currentIncome - currentExpense;
        const savingsRate = Math.round((netAmount / currentIncome) * 100);
        insights.push(
            netAmount >= 0
                ? `💵 이번 달 수입 ${escapeHTML(formatMoney(currentIncome))}, 지출 후 ${escapeHTML(formatMoney(netAmount))}이 남았어요 (수입의 ${savingsRate}%).`
                : `💵 이번 달 지출이 수입보다 ${escapeHTML(formatMoney(Math.abs(netAmount)))} 많아요.`
        );
    }

    if (currentIncome > 0 || previousIncome > 0) {
        const incomeDifference = currentIncome - previousIncome;
        const incomePhrases = incomeDifference > 0
            ? [
                  `📥 이번 달 수입이 전월 동기간보다 ${escapeHTML(formatMoney(incomeDifference))} 많아요.`,
                  `💰 수입이 전월 같은 기간보다 ${escapeHTML(formatMoney(incomeDifference))} 늘었어요.`,
                  `📈 반가운 소식! 동기간 수입이 ${escapeHTML(formatMoney(incomeDifference))} 증가했어요.`,
              ]
            : incomeDifference < 0
              ? [
                    `📥 이번 달 수입은 전월 동기간보다 ${escapeHTML(formatMoney(Math.abs(incomeDifference)))} 적어요.`,
                    `💰 동기간 수입이 전월보다 ${escapeHTML(formatMoney(Math.abs(incomeDifference)))} 줄었어요.`,
                    `📉 이번 달 수입 흐름은 전월 동기간보다 ${escapeHTML(formatMoney(Math.abs(incomeDifference)))} 낮아요.`,
                ]
              : [
                    `📥 이번 달 수입이 전월 동기간과 같아요: ${escapeHTML(formatMoney(currentIncome))}.`,
                    `💰 수입은 전월 같은 기간과 나란해요 (${escapeHTML(formatMoney(currentIncome))}).`,
                    `🎯 동기간 수입 변화 없이 ${escapeHTML(formatMoney(currentIncome))}이에요.`,
                ];
        insights.push(incomePhrases[phraseVariant]);
    }

    if (categorySummary) {
        const categoryChangePhrases = [
            `🔎 카테고리 증감: ${categorySummary}.`,
            `🧩 카테고리별로 보면 ${categorySummary} 변화가 있었어요.`,
            `🏷️ 눈에 띄는 카테고리 변화는 ${categorySummary}예요.`,
        ];
        insights.push(categoryChangePhrases[phraseVariant]);
    }
    else if (currentExpense > 0) insights.push('🔎 카테고리별 큰 증감은 아직 없어요.');

    const shuffledInsights = [...insights];
    for (let index = shuffledInsights.length - 1; index > 0; index--) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffledInsights[index], shuffledInsights[randomIndex]] = [
            shuffledInsights[randomIndex],
            shuffledInsights[index],
        ];
    }
    const selectedInsights = shuffledInsights.slice(0, Math.min(2, shuffledInsights.length));
    let message = [headline, comparisonPhrases[phraseVariant], ...selectedInsights].join(' ');
    if (message === window.lastSpendingTickerMessage && insights.length > 2) {
        const alternateInsight = shuffledInsights[2];
        if (alternateInsight && !selectedInsights.includes(alternateInsight)) {
            selectedInsights[selectedInsights.length - 1] = alternateInsight;
            message = [headline, comparisonPhrases[phraseVariant], ...selectedInsights].join(' ');
        }
    }
    window.lastSpendingTickerMessage = message;

    messageEl.innerHTML = message;
    copyEl.innerHTML = message;
    ticker.classList.remove('hidden');
    mainApp?.classList.add('spending-ticker-visible');
    updateTickerSpeed();
};

// 💡 이번 달 총 수입/지출 및 증감 계산
window.updateMonthlyTotals = function () {
    if (typeof globalData === 'undefined' || !globalData) return;

    const targetY = currentDisplayDate.getFullYear();
    const targetM = currentDisplayDate.getMonth();

    const currentPrefix = `${targetY}-${String(targetM + 1).padStart(2, '0')}`;
    let prevY = targetY;
    let prevM = targetM - 1;
    if (prevM < 0) {
        prevM = 11;
        prevY--;
    }
    const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, '0')}`;

    let currentIncome = 0,
        currentExpense = 0,
        prevIncome = 0,
        prevExpense = 0;

    globalData.forEach((item) => {
        if (!item.Date) return;
        if (item.Date.startsWith(currentPrefix)) {
            if (item.Type === 'income') currentIncome += Number(item.Amount);
            if (item.Type === 'expense') currentExpense += Number(item.Amount);
        } else if (item.Date.startsWith(prevPrefix)) {
            if (item.Type === 'income') prevIncome += Number(item.Amount);
            if (item.Type === 'expense') prevExpense += Number(item.Amount);
        }
    });

    const elIncome = document.getElementById('monthly-income-total');
    const elExpense = document.getElementById('monthly-expense-total');
    if (elIncome)
        elIncome.innerText =
            typeof formatMoney === 'function'
                ? formatMoney(currentIncome)
                : currentIncome.toLocaleString();
    if (elExpense)
        elExpense.innerText =
            typeof formatMoney === 'function'
                ? formatMoney(currentExpense)
                : currentExpense.toLocaleString();

    const momIncomeEl = document.getElementById('mom-income');
    const momExpenseEl = document.getElementById('mom-expense');

    if (momIncomeEl) {
        const diff = currentIncome - prevIncome;
        if (prevIncome === 0 && currentIncome === 0) {
            momIncomeEl.innerHTML = `<span class="text-gray-300">내역 없음</span>`;
        } else if (diff > 0) {
            momIncomeEl.innerHTML = `<span class="text-blue-500 font-bold flex items-center justify-center gap-0.5"><span class="material-symbols-outlined text-[12px]">arrow_upward</span>${typeof formatMoney === 'function' ? formatMoney(diff) : diff.toLocaleString()}</span>`;
        } else if (diff < 0) {
            momIncomeEl.innerHTML = `<span class="text-red-400 font-bold flex items-center justify-center gap-0.5"><span class="material-symbols-outlined text-[12px]">arrow_downward</span>${typeof formatMoney === 'function' ? formatMoney(Math.abs(diff)) : Math.abs(diff).toLocaleString()}</span>`;
        } else {
            momIncomeEl.innerHTML = `<span class="text-gray-400">지난달과 동일</span>`;
        }
    }

    if (momExpenseEl) {
        const diff = currentExpense - prevExpense;
        if (prevExpense === 0 && currentExpense === 0) {
            momExpenseEl.innerHTML = `<span class="text-gray-300">내역 없음</span>`;
        } else if (diff > 0) {
            momExpenseEl.innerHTML = `<span class="text-red-500 font-bold flex items-center justify-center gap-0.5"><span class="material-symbols-outlined text-[12px]">arrow_upward</span>${typeof formatMoney === 'function' ? formatMoney(diff) : diff.toLocaleString()}</span>`;
        } else if (diff < 0) {
            momExpenseEl.innerHTML = `<span class="text-blue-500 font-bold flex items-center justify-center gap-0.5"><span class="material-symbols-outlined text-[12px]">arrow_downward</span>${typeof formatMoney === 'function' ? formatMoney(Math.abs(diff)) : Math.abs(diff).toLocaleString()}</span>`;
        } else {
            momExpenseEl.innerHTML = `<span class="text-gray-400">지난달과 동일</span>`;
        }
    }

    if (typeof window.updateSpendingTicker === 'function') window.updateSpendingTicker();
};

// 날짜별 수입·지출 합계가 그달의 1~3위인 날에 표시할 배지입니다. (날짜 -> HTML)
let calendarRankBadges = new Map();
// 그달에 지출한 날들을 금액 순으로 3등분한 단계입니다. 3이 가장 많이 쓴 날입니다. (날짜 -> 1~3)
let calendarSpendLevels = new Map();

// 좁은 날짜 칸에서 잘리지 않도록 1만 이상은 줄여 씁니다. 정확한 금액은 날짜를 누르면 나옵니다.
window.formatCalendarAmount = (amount) => {
    const sign = amount < 0 ? '-' : '';
    const value = Math.abs(amount);
    const short = (number, digits) =>
        number.toLocaleString('en-US', { maximumFractionDigits: digits });
    // 반올림하면 다음 단위가 되는 금액은 그 단위로 표시합니다. (예: 9,999.9 -> 1만)
    if (Math.round(value / 10000) >= 10000) return `${sign}${short(value / 100000000, 1)}억`;
    if (Math.round(value) >= 10000) {
        return `${sign}${short(value / 10000, value >= 1000000 ? 0 : 1)}만`;
    }
    return sign + short(value, value >= 100 ? 0 : value >= 10 ? 1 : 2);
};

const updateCalendarRanks = (totals) => {
    calendarRankBadges = new Map();
    calendarSpendLevels = new Map();
    const months = new Set(Object.keys(totals).map((date) => date.slice(0, 7)));
    months.forEach((month) => {
        const spendDates = Object.keys(totals).filter(
            (date) => date.startsWith(month) && totals[date].ex > 0
        );
        spendDates.forEach((date) => {
            const position = spendDates.filter((other) => totals[other].ex <= totals[date].ex).length;
            calendarSpendLevels.set(date, Math.ceil((position / spendDates.length) * 3));
        });

        [
            ['in', 'income', '수입'],
            ['ex', 'expense', '지출'],
        ].forEach(([key, type, label]) => {
            Object.keys(totals)
                .filter((date) => date.startsWith(month) && totals[date][key] > 0)
                .sort((a, b) => totals[b][key] - totals[a][key] || a.localeCompare(b))
                .slice(0, 3)
                .forEach((date, index) => {
                    const title = `${label} ${index + 1}위`;
                    calendarRankBadges.set(
                        date,
                        `${calendarRankBadges.get(date) || ''}<span class="calendar-rank calendar-rank-${type}" role="img" aria-label="${title}" title="${title}">${index + 1}</span>`
                    );
                });
        });
    });

    // 이미 그려진 날짜 칸은 바로 갱신합니다. 달을 옮기면 dayCellContent가 새로 그립니다.
    document.querySelectorAll('#calendar [data-rank-date]').forEach((slot) => {
        slot.innerHTML = calendarRankBadges.get(slot.dataset.rankDate) || '';
        slot.dataset.spendLevel = calendarSpendLevels.get(slot.dataset.rankDate) || 0;
    });
};

// 💡 달력(FullCalendar) 초기화 (유령 렌더링 문제 완벽 해결!)
window.initCalendar = () => {
    const calendarEl = document.getElementById('calendar');
    if (!calendarEl) return;

    // 💡 window.calendar가 아닌, 원본에서 쓰던 진짜 calendar 변수 사용!
    calendar = new FullCalendar.Calendar(calendarEl, {
        initialView: 'dayGridMonth',
        locale: 'ko',
        headerToolbar: false,
        height: 'auto',
        fixedWeekCount: false,
        dayCellContent: (info) => {
            const dayNumber = info.dayNumberText.replace('일', '');
            // 앞뒤 달의 날짜에는 순위를 표시하지 않습니다.
            if (info.isOther) return { html: dayNumber };

            const { date } = info;
            const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            return {
                html: `${dayNumber}<span class="calendar-ranks" data-rank-date="${dateKey}" data-spend-level="${calendarSpendLevels.get(dateKey) || 0}">${calendarRankBadges.get(dateKey) || ''}</span>`,
            };
        },
        dateClick: (info) => {
            if (typeof openWeeklyModal === 'function') openWeeklyModal(info.dateStr);
        },
        datesSet: (info) => {
            // 💡 여기도 window.currentDisplayDate 대신 원본 변수 사용!
            currentDisplayDate = new Date(info.view.currentStart);

            if (typeof updateMonthTitles === 'function') updateMonthTitles();
            if (typeof updateMonthlyTotals === 'function') updateMonthlyTotals();
            if (typeof renderDailyList === 'function' && typeof globalData !== 'undefined') {
                renderDailyList(globalData);
            }
            const statsTab = document.getElementById('view-stats');
            if (
                statsTab &&
                statsTab.classList.contains('active') &&
                typeof renderChart === 'function'
            ) {
                renderChart();
            }
        },
    });

    calendar.render();
    if (typeof renderCalendarEvents === 'function') renderCalendarEvents();
};

window.renderCalendarEvents = () => {
    // 💡 window. 제거
    if (typeof calendar === 'undefined' || !calendar) return;

    calendar.setOption('eventOrder', 'order');
    calendar.removeAllEvents();

    const totals = {};
    if (typeof globalData !== 'undefined') {
        globalData.forEach((item) => {
            const date = item.Date.substring(0, 10);
            if (!totals[date]) totals[date] = { in: 0, ex: 0 };
            item.Type === 'expense'
                ? (totals[date].ex += Number(item.Amount))
                : (totals[date].in += Number(item.Amount));
        });
    }

    updateCalendarRanks(totals);

    const events = [];
    for (const [d, t] of Object.entries(totals)) {
        if (t.in === 0 && t.ex === 0) continue;

        events.push({
            title:
                t.ex !== 0
                    ? formatCalendarAmount(t.ex)
                    : '\u00A0',
            start: d,
            allDay: true,
            textColor: t.ex !== 0 ? '#ef4444' : 'transparent',
            classNames: [t.ex !== 0 ? 'calendar-expense-event' : 'calendar-empty-event'],
            order: 1,
        });

        events.push({
            title:
                t.in !== 0
                    ? formatCalendarAmount(t.in)
                    : '\u00A0',
            start: d,
            allDay: true,
            textColor: t.in !== 0 ? '#3b82f6' : 'transparent',
            classNames: [t.in !== 0 ? 'calendar-income-event' : 'calendar-empty-event'],
            order: 2,
        });
    }
    calendar.addEventSource(events);
};

// 💡 항목명 자동완성(Auto-complete) 기능
window.showSuggestions = (text) => {
    const box = document.getElementById('suggestion-box');
    if (!box) return;

    const keyword = text.trim().toLowerCase();
    if (keyword.length === 0) {
        box.innerHTML = '';
        box.classList.add('hidden');
        return;
    }

    const nameCategories = new Map();
    const latestDates = new Map();
    if (typeof globalData !== 'undefined') {
        globalData.forEach((item) => {
            if (!item.Memo) return;
            const parsed =
                typeof parseMemo === 'function' ? parseMemo(item.Memo) : { itemName: item.Memo };
            const name = parsed.itemName.trim();

            if (!name) return;
            // 목록 순서와 관계없이 날짜가 가장 최근인 내역의 카테고리를 타입별로 사용합니다.
            const existing = nameCategories.get(name) || {};
            const dateKey = `${item.Type}:${name}`;
            const date = String(item.Date || '').slice(0, 10);
            if (date >= (latestDates.get(dateKey) || '')) {
                existing[item.Type] = item.Category;
                latestDates.set(dateKey, date);
            }
            nameCategories.set(name, existing);
        });
    }

    const matched = [...nameCategories.entries()]
        .map((entry, order) => ({
            entry,
            order,
            name: entry[0].toLowerCase(),
        }))
        .filter(({ name }) => name.includes(keyword))
        .sort((a, b) => {
            const aStartsWith = a.name.startsWith(keyword);
            const bStartsWith = b.name.startsWith(keyword);
            return Number(bStartsWith) - Number(aStartsWith) || a.order - b.order;
        })
        .slice(0, 5)
        .map(({ entry }) => entry);

    if (matched.length === 0) {
        box.innerHTML = '';
        box.classList.add('hidden');
        return;
    }

    window.currentSuggestions = matched;
    box.innerHTML = matched
        .map(
            ([name], index) =>
                `<div onclick="selectSuggestion(${index})" class="px-4 py-2.5 border-b border-gray-50 text-sm font-medium text-gray-700 hover:bg-gray-100 cursor-pointer active:bg-gray-200 transition">
            <span class="material-symbols-outlined text-[14px] text-gray-400 align-middle mr-1">history</span>
            ${typeof escapeHTML === 'function' ? escapeHTML(name) : name}
        </div>`
        )
        .join('');

    box.classList.remove('hidden');
};

window.selectSuggestion = (index) => {
    const suggestion = window.currentSuggestions?.[index];
    if (!suggestion) return;
    const [name, categories] = suggestion;
    const input = document.getElementById('input-item-name');
    if (input) input.value = name;
    const type = document.querySelector('input[name="type"]:checked')?.value;
    const previousCategory = categories[type];
    const categorySelect = document.getElementById('input-category');
    if (categorySelect && previousCategory && [...categorySelect.options].some((option) => option.value === previousCategory)) {
        categorySelect.value = previousCategory;
    }
    const box = document.getElementById('suggestion-box');
    if (box) {
        box.innerHTML = '';
        box.classList.add('hidden');
    }
};

document.addEventListener('click', (e) => {
    const box = document.getElementById('suggestion-box');
    const input = document.getElementById('input-item-name');
    if (box && input && e.target !== input && !box.contains(e.target)) {
        box.classList.add('hidden');
    }
});

// 💡 금액창 마이너스 토글 기능
window.toggleMinusSign = () => {
    const input = document.getElementById('input-amount');
    if (!input) return;
    let val = input.value.trim();
    if (val.startsWith('-')) input.value = val.substring(1);
    else input.value = '-' + val;
};

document.addEventListener('change', (e) => {
    if (e.target.name === 'type' && e.target.value === 'income') {
        const amountInput = document.getElementById('input-amount');
        if (amountInput && amountInput.value.startsWith('-')) {
            amountInput.value = amountInput.value.substring(1);
        }
    }
});
