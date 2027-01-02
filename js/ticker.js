// 하단 전광판: 모드별로 알려줄 내용을 모아 한 바퀴 돌 때마다 다음 내용으로 넘어갑니다.
// 각 get...TickerInsights는 { pinned, items }를 돌려줍니다.
// pinned는 가장 먼저 보여줄 내용이고, items는 순서를 섞어 차례로 보여줍니다.

const TICKER_BATCH_SIZE = 3;
const TICKER_SPEED = 40; // 초당 이동 거리(px)
const TICKER_GAP = 36; // style.css의 .spending-ticker-track gap과 같아야 합니다.
const TICKER_SEPARATOR = '　•　';

const tickerDateKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// 날짜 문자열을 날짜 차이 계산용 숫자로 바꿉니다. 잘못된 날짜는 NaN입니다.
const tickerDayNumber = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000 : NaN;
};

const tickerShortDate = (value) => {
    const [, month, day] = String(value).slice(0, 10).split('-').map(Number);
    return `${month}/${day}`;
};

const tickerSum = (list, pick) => list.reduce((sum, item) => sum + (Number(pick(item)) || 0), 0);

const tickerGroup = (list, keyOf) => {
    const groups = new Map();
    list.forEach((item) => {
        const key = keyOf(item);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    });
    return groups;
};

const tickerDelta = (text, isMore) =>
    `<span class="spending-ticker-delta spending-ticker-delta--${isMore ? 'more' : 'less'}">${text}</span>`;

// ---------- 한국·중국 가계부 ----------
window.getLedgerTickerInsights = (today = new Date()) => {
    const pinned = [];
    const items = [];
    const money = (value) =>
        escapeHTML(formatMoney(currentCountry === 'KR' ? Math.round(value) : Math.round(value * 100) / 100));
    const year = today.getFullYear();
    const month = today.getMonth();
    const day = today.getDate();
    const todayKey = tickerDateKey(today);
    const todayNumber = tickerDayNumber(todayKey);
    const monthKey = (offset) => tickerDateKey(new Date(year, month + offset, 1)).slice(0, 7);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const thisMonth = monthKey(0);
    const lastMonth = monthKey(-1);

    const records = (globalData || [])
        .filter((item) => item.Date)
        .map((item) => ({
            type: item.Type,
            date: String(item.Date).slice(0, 10),
            amount: Number(item.Amount) || 0,
            category: item.Category || '',
            ...parseMemo(item.Memo),
        }))
        .filter((item) => item.date <= todayKey);
    const expenses = records.filter((item) => item.type === 'expense');
    const incomes = records.filter((item) => item.type === 'income');
    const inMonth = (list, key) => list.filter((item) => item.date.startsWith(key));
    const total = (list) => tickerSum(list, (item) => item.amount);
    const categoryLabel = (value) =>
        escapeHTML(globalCategories.find((category) => category.Value === value)?.Label || value || '미분류');

    const current = inMonth(expenses, thisMonth);
    const previous = inMonth(expenses, lastMonth);
    const previousSoFar = previous.filter((item) => Number(item.date.slice(8)) <= day);
    const currentTotal = total(current);
    const previousTotal = total(previous);
    const previousSoFarTotal = total(previousSoFar);
    const difference = currentTotal - previousSoFarTotal;

    // 1. 이번 달 지출 흐름
    if (currentTotal === 0) pinned.push('😌 이번 달은 아직 지출이 없어요.');
    else if (previousSoFarTotal === 0) pinned.push(`💳 이번 달 지출은 지금까지 ${money(currentTotal)}이에요.`);
    else if (difference === 0) pinned.push(`⚖️ 이번 달 지출 ${money(currentTotal)}, 지난달 같은 기간과 같아요.`);
    else {
        pinned.push(
            `${difference > 0 ? '⚠️' : '🎉'} 이번 달 지출 ${money(currentTotal)} · 지난달 같은 기간보다 ${tickerDelta(money(Math.abs(difference)), difference > 0)} ${difference > 0 ? '더 썼어요' : '덜 썼어요'}.`
        );
    }

    // 2. 곧 나갈 지출: 지난 두 달 모두 비슷한 날짜와 금액으로 한 번씩 있었던 항목
    const recurringKey = (item) => `${item.category}|${item.itemName.trim()}`;
    const beforeLast = tickerGroup(inMonth(expenses, monthKey(-2)), recurringKey);
    const currentKeys = new Set(current.map(recurringKey));
    const upcoming = [...tickerGroup(previous, recurringKey)]
        .map(([key, list]) => ({ key, list, older: beforeLast.get(key) || [] }))
        .filter(({ key, list, older }) => list.length === 1 && older.length === 1 && !currentKeys.has(key))
        .map(({ list: [last], older: [older] }) => ({
            last,
            older,
            dueDay: Math.min(Number(last.date.slice(8)), daysInMonth),
        }))
        .filter(
            ({ last, older, dueDay }) =>
                last.amount > 0 &&
                Math.abs(last.amount - older.amount) <= last.amount * 0.3 &&
                Math.abs(Number(last.date.slice(8)) - Number(older.date.slice(8))) <= 4 &&
                dueDay >= day &&
                dueDay <= day + 7
        )
        .sort((a, b) => b.last.amount - a.last.amount)
        .slice(0, 2)
        .sort((a, b) => a.dueDay - b.dueDay);
    if (upcoming.length) {
        pinned.push(
            `🔔 곧 나갈 수 있는 지출: ${upcoming
                .map(({ last, dueDay }) => `${escapeHTML(last.itemName)} ${money(last.amount)}(${month + 1}/${dueDay}쯤)`)
                .join(', ')}`
        );
    }

    // 3. 오늘과 최근 7일
    const todayExpenses = expenses.filter((item) => item.date === todayKey);
    if (todayExpenses.length) items.push(`🧾 오늘은 ${todayExpenses.length}건, ${money(total(todayExpenses))} 썼어요.`);
    const daysAgo = (item) => todayNumber - tickerDayNumber(item.date);
    const week = total(expenses.filter((item) => daysAgo(item) < 7));
    const weekBefore = total(expenses.filter((item) => daysAgo(item) >= 7 && daysAgo(item) < 14));
    if (week > 0 && weekBefore > 0 && week !== weekBefore) {
        items.push(
            `📆 최근 7일 지출 ${money(week)} · 그 전 7일보다 ${tickerDelta(money(Math.abs(week - weekBefore)), week > weekBefore)} ${week > weekBefore ? '많아요' : '적어요'}.`
        );
    }

    // 4. 남은 기간 예상 (누적추이 그래프와 같은 계산)
    const daysLeft = daysInMonth - day;
    if (previousTotal > 0 && currentTotal > 0 && daysLeft > 0) {
        const forecast = forecastMonthExpense(today);
        const basis = forecast.months > 1 ? `남은 기간을 최근 ${forecast.months}개월처럼 쓰면` : forecast.months ? '남은 기간을 지난달처럼 쓰면' : '지금 속도라면';
        items.push(`🔮 ${basis} 이번 달은 약 ${money(forecast.total)}이 돼요 (지난달 ${money(previousTotal)}).`);
        const room = previousTotal - currentTotal;
        items.push(
            room > 0
                ? `🎯 지난달보다 덜 쓰려면 남은 ${daysLeft}일 동안 하루 ${money(room / daysLeft)}까지 쓸 수 있어요.`
                : `🚦 이번 달 지출이 벌써 지난달 전체보다 ${money(Math.abs(room))} 많아요.`
        );
    }

    // 5. 지난달 정리 (월초에만)
    if (day <= 7 && previousTotal > 0) {
        const [topKey, topList] = [...tickerGroup(previous, (item) => item.category)].sort(
            (a, b) => total(b[1]) - total(a[1])
        )[0];
        items.push(
            `📒 지난달 총지출은 ${money(previousTotal)}, 가장 많이 쓴 곳은 ${categoryLabel(topKey)}(${money(total(topList))})였어요.`
        );
    }

    // 6. 더 긴 기간과 비교
    const pastMonths = [-1, -2, -3].map((offset) => total(inMonth(expenses, monthKey(offset))));
    if (pastMonths.every((amount) => amount > 0)) {
        items.push(`📊 최근 3개월은 한 달 평균 ${money(pastMonths.reduce((a, b) => a + b) / 3)}을 썼어요.`);
    }
    const lastYearTotal = total(inMonth(expenses, monthKey(-12)));
    if (lastYearTotal > 0) items.push(`🕰️ 작년 ${month + 1}월에는 한 달 동안 ${money(lastYearTotal)}을 썼어요.`);
    if (month > 0) {
        const yearExpense = total(inMonth(expenses, `${year}-`));
        const yearIncome = total(inMonth(incomes, `${year}-`));
        if (yearExpense > 0) {
            items.push(
                `🗂️ 올해 누적 지출 ${money(yearExpense)}${yearIncome > 0 ? ` · 수입 ${money(yearIncome)}` : ''}이에요.`
            );
        }
    }

    // 7. 카테고리
    const categoryTotals = [...tickerGroup(current, (item) => item.category)]
        .map(([key, list]) => ({ key, amount: total(list) }))
        .filter(({ amount }) => amount > 0)
        .sort((a, b) => b.amount - a.amount);
    if (categoryTotals.length > 1) {
        const positiveTotal = tickerSum(categoryTotals, (item) => item.amount);
        items.push(
            `🏷️ 이번 달 많이 쓴 곳: ${categoryTotals
                .slice(0, 3)
                .map(({ key, amount }) => `${categoryLabel(key)} ${Math.round((amount / positiveTotal) * 100)}%`)
                .join(', ')}`
        );
    }
    if (currentTotal > 0 && previousSoFarTotal > 0) {
        const changes = [...new Set([...current, ...previousSoFar].map((item) => item.category))]
            .map((key) => ({
                key,
                change: total(current.filter((item) => item.category === key)) - total(previousSoFar.filter((item) => item.category === key)),
            }))
            .sort((a, b) => b.change - a.change);
        const most = changes[0];
        const least = changes[changes.length - 1];
        const parts = [];
        if (most.change > 0) parts.push(`${categoryLabel(most.key)} ${tickerDelta(`+${money(most.change)}`, true)}`);
        if (least.change < 0) parts.push(`${categoryLabel(least.key)} ${tickerDelta(`−${money(-least.change)}`, false)}`);
        if (parts.length) items.push(`🔎 지난달 같은 기간보다 크게 변한 곳: ${parts.join(', ')}`);
    }

    // 8. 지출 습관
    const byDate = [...tickerGroup(current, (item) => item.date)]
        .map(([date, list]) => ({ date, amount: total(list) }))
        .filter(({ amount }) => amount > 0)
        .sort((a, b) => b.amount - a.amount);
    if (byDate.length > 1) {
        items.push(`🗓️ 이번 달 가장 많이 쓴 날은 ${tickerShortDate(byDate[0].date)}, ${money(byDate[0].amount)}이에요.`);
        items.push(`💳 돈을 쓴 ${byDate.length}일은 하루 평균 ${money(tickerSum(byDate, (item) => item.amount) / byDate.length)}을 썼어요.`);
    }
    const noSpendDays = day - byDate.length;
    if (day >= 3 && noSpendDays > 0) items.push(`🌼 이번 달 지출 없이 보낸 날이 ${noSpendDays}일이에요.`);

    const largest = [...current].sort((a, b) => b.amount - a.amount)[0];
    if (current.length > 1 && largest.amount > 0) {
        items.push(
            `🛍️ 이번 달 가장 큰 지출은 ${escapeHTML(largest.itemName)} ${money(largest.amount)}(${tickerShortDate(largest.date)})이에요.`
        );
    }
    const frequent = [...tickerGroup(current, (item) => item.itemName.trim())]
        .filter(([name, list]) => name && list.length >= 3)
        .sort((a, b) => b[1].length - a[1].length)[0];
    if (frequent) {
        items.push(`🔁 이번 달 가장 자주 쓴 항목은 ${escapeHTML(frequent[0])}, ${frequent[1].length}번에 ${money(total(frequent[1]))}이에요.`);
    }
    const weekend = total(current.filter((item) => [0, 6].includes(new Date(`${item.date}T00:00:00`).getDay())));
    if (weekend > 0 && weekend < currentTotal) {
        items.push(`🌤️ 주말 지출은 ${money(weekend)}으로 이번 달의 ${Math.round((weekend / currentTotal) * 100)}%예요.`);
    }

    // 9. 결제수단과 할인
    const topPayment = [...tickerGroup(current, (item) => item.payMethod)]
        .map(([name, list]) => ({ name, count: list.length, amount: total(list) }))
        .sort((a, b) => b.amount - a.amount);
    if (topPayment.length > 1 && topPayment[0].amount > 0) {
        items.push(`💳 이번 달 가장 많이 쓴 결제수단은 ${escapeHTML(topPayment[0].name)}, ${topPayment[0].count}건에 ${money(topPayment[0].amount)}이에요.`);
    }
    const discount = tickerSum(current, (item) => item.discount);
    if (discount > 0) items.push(`🎁 이번 달 할인으로 ${money(discount)}을 아꼈어요.`);

    // 10. 수입
    const currentIncome = total(inMonth(incomes, thisMonth));
    if (currentIncome > 0) {
        const net = currentIncome - currentTotal;
        items.push(
            net >= 0
                ? `💵 이번 달 수입 ${money(currentIncome)} 중 ${money(net)}(${Math.round((net / currentIncome) * 100)}%)이 남아 있어요.`
                : `💵 이번 달 지출이 수입보다 ${money(-net)} 많아요.`
        );
    }
    const lastIncome = total(inMonth(incomes, lastMonth));
    if (day <= 7 && lastIncome > 0) {
        const net = lastIncome - previousTotal;
        items.push(
            net >= 0
                ? `🐷 지난달에는 수입 ${money(lastIncome)} 중 ${money(net)}을 남겼어요.`
                : `🐷 지난달에는 수입보다 ${money(-net)} 더 썼어요.`
        );
    }

    // 11. 위안화 지출을 원화로
    if (currentCountry === 'CN' && currentTotal > 0) {
        const rate = typeof reportCnyKrwRate === 'function' ? reportCnyKrwRate() : null;
        if (rate) {
            items.push(`💱 이번 달 지출 ${money(currentTotal)}은 최근 환율로 약 ${Math.round(currentTotal * rate).toLocaleString('ko-KR')}원이에요.`);
        }
    }

    const isComparable = currentTotal !== 0 && previousSoFarTotal !== 0 && difference !== 0;
    return { pinned, items, trend: !isComparable ? 'same' : difference > 0 ? 'more' : 'less' };
};

// ---------- 자산 ----------
window.getAssetsTickerInsights = (today = new Date()) => {
    const pinned = [];
    const items = [];
    const deposits = window.globalDeposits || [];
    const dividends = window.globalDividends || [];
    const money = (value) => `${Math.round(Number(value) || 0).toLocaleString('ko-KR')}원`;
    const text = (value) => escapeHTML(String(value || '미상'));
    const todayKey = tickerDateKey(today);
    const todayNumber = tickerDayNumber(todayKey);
    const year = String(today.getFullYear());
    const lastYear = String(today.getFullYear() - 1);

    const active = deposits
        .filter((item) => item.상태 !== '중도해지' && item.상태 !== '만기')
        .map((item) => ({ ...item, daysLeft: tickerDayNumber(item.만기일) - todayNumber }));
    const upcoming = active.filter((item) => item.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft);
    const overdue = active.filter((item) => item.daysLeft < 0);
    const principal = (list) => tickerSum(list, (item) => item.원금);
    const name = (item) => `${text(item.은행)} ${text(item.종류)}`;

    // 1. 만기
    if (overdue.length) pinned.push(`⚠️ 만기일이 지난 예적금이 ${overdue.length}건 있어요. 수령했는지 확인해 주세요.`);
    if (upcoming.length) {
        const next = upcoming[0];
        pinned.push(
            `🔔 다음 만기: <b>${name(next)}</b> · ${text(next.명의자)} 명의 · ${text(String(next.만기일).slice(0, 10))}(${next.daysLeft === 0 ? '오늘' : `${next.daysLeft}일 남음`})`
        );
        if (Number(next.원금) > 0) {
            items.push(
                `💰 ${name(next)} 만기 때 받을 돈은 세후 이자 ${money(next.세후이자)}을 더해 ${money((Number(next.원금) || 0) + (Number(next.세후이자) || 0))}이에요.`
            );
        }
        const soon = upcoming.filter((item) => item.daysLeft <= 90);
        if (soon.length > 1) items.push(`📅 앞으로 90일 안에 만기가 ${soon.length}건, 원금은 모두 ${money(principal(soon))}이에요.`);
        const thisYear = upcoming.filter((item) => String(item.만기일).startsWith(year));
        const interest = tickerSum(thisYear, (item) => item.세후이자);
        if (interest > 0) items.push(`🌱 올해 남은 만기 ${thisYear.length}건에서 받을 세후 이자는 ${money(interest)}이에요.`);
    }

    // 2. 운용 현황
    if (active.length) {
        const total = principal(active);
        items.push(`🏦 운용 중인 예적금은 ${active.length}건, 원금 합계 ${money(total)}이에요.`);
        const rated = active.filter((item) => Number(item.이율) > 0 && Number(item.원금) > 0);
        if (rated.length > 1) {
            const average = tickerSum(rated, (item) => item.이율 * item.원금) / principal(rated);
            const best = [...rated].sort((a, b) => b.이율 - a.이율)[0];
            items.push(`📈 예적금 평균 이율은 연 ${average.toFixed(2)}%예요 (원금이 클수록 크게 반영).`);
            items.push(`🏅 이율이 가장 높은 상품은 ${text(best.명의자)} 명의 ${name(best)}, 연 ${Number(best.이율)}%예요.`);
        }
        const owners = [...tickerGroup(active, (item) => String(item.명의자 || '미상'))].sort(
            (a, b) => principal(b[1]) - principal(a[1])
        );
        if (owners.length > 1) {
            items.push(`👨‍👩‍👧 명의별 원금: ${owners.map(([owner, list]) => `${text(owner)} ${money(principal(list))}`).join(', ')}`);
        }
        // 예금자보호는 2025년 9월부터 한 사람이 한 금융회사에 맡긴 원금과 이자를 합쳐 1억원까지입니다.
        [...tickerGroup(active, (item) => JSON.stringify([item.명의자 || '미상', item.은행 || '미상'])).values()]
            .filter((list) => principal(list) > 100000000)
            .forEach((list) =>
                items.push(
                    `🛡️ ${text(list[0].명의자)} 명의 ${text(list[0].은행)} 원금이 ${money(principal(list))}으로 예금자보호 한도 1억원을 넘어요.`
                )
            );
    } else {
        pinned.push('🏦 현재 운용 중인 예적금이 없어요.');
    }

    // 3. 올해 금융소득 (개인별 2천만원 기준, 통계 화면과 같은 계산)
    const income = [
        ...deposits
            .filter((item) => String(item.만기일 || '').startsWith(year))
            .map((item) => ({ owner: String(item.명의자 || '미상'), amount: item.세전이자 })),
        ...dividends
            .filter((item) => String(item.Date || '').startsWith(year))
            .map((item) => ({ owner: String(item.Owner || '미상'), amount: item.Gross })),
    ];
    const ownerIncome = [...tickerGroup(income, (item) => item.owner)]
        .map(([owner, list]) => ({ owner, amount: tickerSum(list, (item) => item.amount) }))
        .filter(({ amount }) => amount > 0)
        .sort((a, b) => b.amount - a.amount);
    if (ownerIncome.length) {
        const message = `📊 ${year}년 금융소득(세전, 만기 예정 포함): ${ownerIncome
            .map(({ owner, amount }) => `${text(owner)} ${money(amount)}(2천만원의 ${Math.round(amount / 200000)}%)`)
            .join(', ')}`;
        (ownerIncome[0].amount >= 16000000 ? pinned : items).push(message);
    }

    // 4. 배당
    const received = dividends.filter((item) => String(item.Date || '').slice(0, 10) <= todayKey && item.Date);
    const net = (list) => tickerSum(list, (item) => item.Net);
    const yearDividends = received.filter((item) => String(item.Date).startsWith(year));
    const lastYearDividends = received.filter((item) => String(item.Date).startsWith(lastYear));
    if (yearDividends.length) {
        const gross = tickerSum(yearDividends, (item) => item.Gross);
        items.push(`💸 올해 배당은 ${yearDividends.length}번, 세후 ${money(net(yearDividends))}을 받았어요 (세전 ${money(gross)}).`);
        const samePeriod = net(
            lastYearDividends.filter((item) => String(item.Date).slice(5, 10) <= todayKey.slice(5))
        );
        const change = net(yearDividends) - samePeriod;
        if (samePeriod > 0 && change !== 0) {
            items.push(`🔁 올해 배당은 작년 같은 기간보다 ${money(Math.abs(change))} ${change > 0 ? '많아요' : '적어요'}.`);
        }
    } else if (lastYearDividends.length) {
        items.push(`💸 작년에는 배당을 ${lastYearDividends.length}번, 세후 ${money(net(lastYearDividends))} 받았어요.`);
    }
    const rankedDividends = yearDividends.length ? yearDividends : lastYearDividends;
    const stocks = [...tickerGroup(rankedDividends, (item) => String(item.Stock || '미상'))].sort((a, b) => net(b[1]) - net(a[1]));
    if (stocks.length > 1) {
        items.push(
            `🏆 ${yearDividends.length ? '올해' : '작년'} 배당을 가장 많이 준 종목은 ${text(stocks[0][0])}, 세후 ${money(net(stocks[0][1]))}이에요.`
        );
    }
    const latest = [...received].sort((a, b) => String(b.Date).localeCompare(String(a.Date)))[0];
    if (latest) {
        items.push(`📥 최근 배당: ${text(String(latest.Date).slice(0, 10))} ${text(latest.Stock)} · ${text(latest.Owner)} · 세후 ${money(latest.Net)}`);
    }

    return { pinned, items };
};

// ---------- 생활 ----------
window.getLifeTickerInsights = (today = new Date()) => {
    const pinned = [];
    const items = [];
    const todayKey = tickerDateKey(today);
    const todayNumber = tickerDayNumber(todayKey);
    const daysAgo = (record) => todayNumber - tickerDayNumber(record.Date);
    const agoText = (days) => (days === 0 ? '오늘' : days === 1 ? '어제' : `${days}일 전`);
    const signed = (value, unit) => `${value > 0 ? '+' : value < 0 ? '−' : '±'}${lifeFormatValue(Math.abs(value))}${unit}`;
    const records = lifeSortAscending(window.lifeRecords || []).filter((record) => daysAgo(record) >= 0);

    (window.lifeTypes || []).filter(lifeIsActive).forEach((type) => {
        const own = records.filter((record) => String(record.TypeID) === String(type.ID));
        if (!own.length) return;
        const icon = lifeTypeIcon(type).name;
        const title = lifeEscape(type.Name);
        const unit = lifeEscape(type.Unit || '');

        if (String(type.Kind).toLowerCase() === 'counter') {
            const remaining = tickerSum(own, (record) => record.Value);
            const used = own.filter((record) => Number(record.Value) < 0);
            const hasCharge = own.some((record) => Number(record.Value) > 0);
            const usedAmount = (list) => -tickerSum(list, (record) => record.Value);
            if (hasCharge) {
                const isLow = remaining <= 2;
                (isLow ? pinned : items).push(
                    `${icon} ${title} 잔여 ${lifeFormatValue(remaining)}${unit}${isLow ? ' · 충전할 때가 됐어요.' : ''}`
                );
            }
            if (!used.length) return;

            const last = used[used.length - 1];
            items.push(
                `${icon} ${title} 마지막 사용: ${agoText(daysAgo(last))} · ${lifeEscape(lifePersonKey(last))} ${lifeFormatValue(Math.abs(last.Value))}${unit}`
            );
            const monthUsed = used.filter((record) => String(record.Date).startsWith(todayKey.slice(0, 7)));
            if (monthUsed.length) {
                const people = [...tickerGroup(monthUsed, lifePersonKey)]
                    .map(([person, list]) => `${lifeEscape(person)} ${lifeFormatValue(usedAmount(list))}${unit}`)
                    .join(', ');
                items.push(`${icon} 이번 달 ${title} 사용: ${people}`);
            }
            // 최근 90일의 사용 속도로 남은 기간을 어림합니다. 기록이 적으면 표시하지 않습니다.
            const recent = used.filter((record) => daysAgo(record) < 90);
            const span = Math.min(90, daysAgo(own[0]) + 1);
            if (hasCharge && remaining > 2 && recent.length >= 3 && span >= 14) {
                const weeks = Math.round(remaining / (usedAmount(recent) / span) / 7);
                if (weeks >= 1) items.push(`⏳ ${title}: 지금처럼 쓰면 약 ${weeks}주 뒤에 다 써요.`);
            }
            return;
        }

        const people = [...tickerGroup(own, lifePersonKey)].map(([person, list]) => ({
            person: lifeEscape(person),
            list,
            last: list[list.length - 1],
        }));
        const latest = people.map(({ person, list, last }) => {
            const before = list[list.length - 2];
            const change = before ? ` (${signed(Number(last.Value) - Number(before.Value), unit)})` : '';
            return `${person} ${lifeFormatValue(last.Value)}${unit}${change}`;
        });
        pinned.push(`${icon} 최근 ${title}: ${latest.join(' / ')}`);

        people.forEach(({ person, list, last }) => {
            const value = Number(last.Value);
            // 한 달 전과 비교: 30일 이상 지난 기록 중 가장 가까운 것 (60일 이내)
            const monthAgo = list.filter((record) => daysAgo(record) >= 30 && daysAgo(record) <= 60).pop();
            if (monthAgo && daysAgo(last) < 30) {
                items.push(
                    `${icon} ${person} ${title}: ${agoText(daysAgo(monthAgo))}보다 ${signed(value - Number(monthAgo.Value), unit)}`
                );
            }
            const first = list[0];
            if (list.length >= 3 && daysAgo(first) - daysAgo(last) > 60) {
                items.push(
                    `🧭 ${person} ${title}: 첫 기록(${lifeEscape(String(first.Date).slice(0, 10))})부터 ${signed(value - Number(first.Value), unit)}`
                );
            }
            const recent = list.filter((record) => daysAgo(record) < 90).map((record) => Number(record.Value));
            if (recent.length >= 4) {
                items.push(
                    `↕️ ${person} ${title} 최근 90일 범위: ${lifeFormatValue(Math.min(...recent))}~${lifeFormatValue(Math.max(...recent))}${unit}`
                );
            }
            // 평소 2주 이내로 기록하던 사람이 2주 넘게 쉬었을 때만 알립니다.
            const averageGap = list.length >= 4 ? (daysAgo(list[list.length - 4]) - daysAgo(last)) / 3 : Infinity;
            if (averageGap <= 14 && daysAgo(last) > 14) {
                items.push(`✏️ ${person} ${title} 마지막 기록이 ${daysAgo(last)}일 전이에요.`);
            }
        });
    });

    const monthCount = records.filter((record) => String(record.Date).startsWith(todayKey.slice(0, 7))).length;
    if (monthCount) items.push(`📝 이번 달 생활기록을 ${monthCount}건 남겼어요.`);
    if (!pinned.length && !items.length) pinned.push('📝 생활기록을 추가하면 가족의 최근 변화를 여기에 표시해요.');
    return { pinned, items };
};

// ---------- 화면 표시 ----------
let tickerKey = '';
let tickerMessages = [];
let tickerBatchIndex = 0;
let tickerAnimation = null;

const stopTicker = () => {
    tickerAnimation?.cancel();
    tickerAnimation = null;
};

const tickerBatch = (index) => {
    const count = Math.ceil(tickerMessages.length / TICKER_BATCH_SIZE);
    const start = (index % count) * TICKER_BATCH_SIZE;
    return tickerMessages.slice(start, start + TICKER_BATCH_SIZE).join(TICKER_SEPARATOR);
};

// 지금 묶음 뒤에 다음 묶음을 이어 붙여 흘려보내고, 다 지나가면 다음 묶음에서 다시 시작합니다.
const playTicker = () => {
    stopTicker();
    const messageEl = document.getElementById('spending-ticker-message');
    const copyEl = document.getElementById('spending-ticker-copy');
    const track = messageEl?.parentElement;
    if (!track || !copyEl || !tickerMessages.length) return;

    // 움직임을 줄이도록 설정한 기기에서는 전체 내용을 손으로 밀어서 봅니다.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        messageEl.innerHTML = tickerMessages.join(TICKER_SEPARATOR);
        copyEl.textContent = '';
        return;
    }

    messageEl.innerHTML = tickerBatch(tickerBatchIndex);
    copyEl.innerHTML = tickerBatch(tickerBatchIndex + 1);
    const width = messageEl.getBoundingClientRect().width;
    if (!width) return; // 아직 화면에 보이지 않으면 다음 갱신 때 시작합니다.

    const distance = width + TICKER_GAP;
    tickerAnimation = track.animate(
        [{ transform: 'translateX(0)' }, { transform: `translateX(-${distance}px)` }],
        { duration: (distance / TICKER_SPEED) * 1000, easing: 'linear' }
    );
    tickerAnimation.onfinish = () => {
        tickerBatchIndex++;
        playTicker();
    };
};

window.updateSpendingTicker = () => {
    const ticker = document.getElementById('spending-ticker');
    const messageEl = document.getElementById('spending-ticker-message');
    const copyEl = document.getElementById('spending-ticker-copy');
    if (!ticker || !messageEl || !copyEl) return;

    const activeViewId = document.querySelector('.tab-content.active')?.id;
    const isLedger = !['LIFE', 'ASSETS'].includes(window.currentAppMode);
    const isSettings = ['view-settings', 'view-assets-settings'].includes(activeViewId);
    const isVisible =
        isSettings || !isLedger || ['view-daily', 'view-monthly', 'view-stats'].includes(activeViewId);

    document
        .getElementById('ticker-exchange-rate')
        ?.classList.toggle('hidden', isSettings || !(currentCountry === 'CN' && window.currentAppMode === 'LEDGER'));
    ticker.classList.toggle('hidden', !isVisible);
    document.getElementById('main-app')?.classList.toggle('spending-ticker-visible', isVisible);

    if (isSettings || !isVisible) {
        stopTicker();
        tickerKey = '';
        ticker.dataset.context = 'account';
        ticker.dataset.trend = 'same';
        messageEl.textContent = copyEl.textContent = currentUserEmail || '계정 정보 없음';
        return;
    }

    const context = isLedger ? 'spending' : window.currentAppMode.toLowerCase();
    const { pinned, items, trend = 'same' } = isLedger
        ? window.getLedgerTickerInsights()
        : window.currentAppMode === 'LIFE'
          ? window.getLifeTickerInsights()
          : window.getAssetsTickerInsights();
    ticker.dataset.context = context;
    ticker.dataset.trend = trend;

    // 내용이 그대로면 흐르던 위치를 유지하고, 바뀌었을 때만 처음부터 다시 보여줍니다.
    const key = JSON.stringify([context, currentCountry, pinned, items]);
    if (key === tickerKey && tickerAnimation) return;
    if (key !== tickerKey) {
        const shuffled = [...items];
        for (let index = shuffled.length - 1; index > 0; index--) {
            const other = Math.floor(Math.random() * (index + 1));
            [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
        }
        tickerKey = key;
        tickerMessages = [...pinned, ...shuffled];
        tickerBatchIndex = 0;
    }
    playTicker();
};
