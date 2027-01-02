// 가족 생활기록: 측정값과 누적형 횟수 기록
window.lifeTypes = window.lifeTypes || [];
window.lifeRecords = window.lifeRecords || [];

const lifeEscape = (value) =>
    typeof window.escapeHTML === 'function' ? window.escapeHTML(value) : String(value ?? '');

const lifeIsActive = (type) =>
    type.Active === true || String(type.Active).toUpperCase() === 'TRUE' || type.Active === 1;

const lifeToday = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

const lifeTypeById = (id) => window.lifeTypes.find((type) => String(type.ID) === String(id));

const lifePersonKey = (record) => String(record.Person || '').trim() || '가족 공용';

const lifeTypeIcon = (type) => {
    const name = String(type?.Name || '');
    if (/몸무게|체중|weight/i.test(name)) return { name: '⚖️', tone: 'weight' };
    if (/골프|golf/i.test(name)) return { name: '⛳', tone: 'golf' };
    if (/미용실|헤어|미용|salon|hair/i.test(name)) return { name: '💇', tone: 'salon' };
    if (/\bmap\b|수학|math|점수|test/i.test(name)) return { name: '📊', tone: 'map' };
    return String(type?.Kind || '').toLowerCase() === 'counter'
        ? { name: '🎟️', tone: 'counter' }
        : { name: '📏', tone: 'measure' };
};

const lifeSortAscending = (records) =>
    [...records].sort((a, b) => {
        const dateOrder = String(a.Date || '').localeCompare(String(b.Date || ''));
        if (dateOrder) return dateOrder;
        return String(a.UpdatedAt || '').localeCompare(String(b.UpdatedAt || ''));
    });

const lifeBalances = (records) => {
    const balancesByType = new Map();
    const balanceAtRecord = new Map();

    lifeSortAscending(records).forEach((record) => {
        const type = lifeTypeById(record.TypeID);
        if (!type || String(type.Kind).toLowerCase() !== 'counter') return;
        const key = String(record.TypeID);
        const nextBalance = (balancesByType.get(key) || 0) + (Number(record.Value) || 0);
        balancesByType.set(key, nextBalance);
        balanceAtRecord.set(String(record.ID), nextBalance);
    });

    return { balancesByType, balanceAtRecord };
};

const lifeFormatValue = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value ?? '0');
    return number.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
};

const lifeFormatDate = (dateString) => {
    const [year, month, day] = String(dateString || '').split('-').map(Number);
    if (!year || !month || !day) return String(dateString || '날짜 미정');
    const date = new Date(year, month - 1, day);
    return typeof window.formatDateStr === 'function'
        ? window.formatDateStr(date)
        : `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

window.renderLifeRecords = () => {
    const list = document.getElementById('life-record-list');
    const filter = document.getElementById('life-record-type-filter');
    const balanceSummary = document.getElementById('life-balance-summary');
    if (!list || !filter || !balanceSummary) return;

    const activeTypes = window.lifeTypes.filter(lifeIsActive);
    const previousFilter = filter.value || 'all';
    filter.innerHTML = '<option value="all">모든 기록</option>';
    activeTypes.forEach((type) => {
        filter.insertAdjacentHTML(
            'beforeend',
            `<option value="${lifeEscape(type.ID)}">${lifeEscape(type.Name)}</option>`
        );
    });
    filter.value = previousFilter === 'all' || activeTypes.some((type) => String(type.ID) === previousFilter)
        ? previousFilter
        : 'all';

    const { balancesByType } = lifeBalances(window.lifeRecords);
    const counterTypes = activeTypes.filter((type) => String(type.Kind).toLowerCase() === 'counter');
    const balanceCards = [];
    counterTypes.forEach((type) => {
        const typeIcon = lifeTypeIcon(type);
        const typeRecords = window.lifeRecords.filter((record) => String(record.TypeID) === String(type.ID));
        if (!typeRecords.length) return;
        const total = balancesByType.get(String(type.ID)) || 0;
        const usageByPerson = new Map();
        typeRecords.forEach((record) => {
            const value = Number(record.Value) || 0;
            if (value >= 0) return;
            const person = lifePersonKey(record);
            usageByPerson.set(person, (usageByPerson.get(person) || 0) + Math.abs(value));
        });
        const usageSummary = [...usageByPerson.entries()]
            .map(([person, value]) => `${lifeEscape(person)} 사용 ${lifeFormatValue(value)}${lifeEscape(type.Unit)}`)
            .join(' · ');
        balanceCards.push(`
            <div class="bg-teal-50 border border-teal-100 rounded-xl px-3 py-2 min-w-0">
                <p class="flex items-center gap-1.5 text-[9px] font-bold text-teal-700 truncate"><span class="life-record-type-icon life-record-type-icon--${typeIcon.tone} w-6 h-6 rounded-full flex items-center justify-center shrink-0"><span class="life-record-type-emoji text-[13px]">${typeIcon.name}</span></span><span class="truncate">${lifeEscape(type.Name)} 잔여</span></p>
                <p class="text-sm font-black text-teal-800 truncate">${lifeFormatValue(total)}${lifeEscape(type.Unit)}</p>
                <p class="text-[8px] text-teal-700/70 truncate">${usageSummary || '아직 사용 기록이 없습니다.'}</p>
            </div>
        `);
    });
    balanceSummary.innerHTML = balanceCards.slice(0, 4).join('');
    balanceSummary.classList.toggle('hidden', balanceCards.length === 0);

    const selectedType = filter.value;
    const records = window.lifeRecords
        .filter((record) => selectedType === 'all' || String(record.TypeID) === selectedType)
        .filter((record) => lifeTypeById(record.TypeID))
        .sort((a, b) => String(b.Date || '').localeCompare(String(a.Date || '')) || String(b.UpdatedAt || '').localeCompare(String(a.UpdatedAt || '')));

    if (!records.length) {
        list.innerHTML = `
            <div class="bg-white border border-gray-100 rounded-2xl p-6 text-center shadow-sm">
                <span class="material-symbols-outlined text-3xl text-teal-300">edit_note</span>
                <p class="text-sm font-bold text-gray-600 mt-2">${activeTypes.length ? '아직 기록이 없습니다.' : '기록 종류를 먼저 추가해 주세요.'}</p>
                <p class="text-xs text-gray-400 mt-1">가운데 + 버튼으로 날짜별 기록을 남길 수 있어요.</p>
                ${activeTypes.length ? '' : '<button type="button" onclick="openLifeTypeModal()" class="mt-3 bg-teal-700 text-white px-4 py-2 rounded-lg text-xs font-bold">기록 종류 추가</button>'}
            </div>`;
        return;
    }

    const { balanceAtRecord } = lifeBalances(window.lifeRecords);
    list.innerHTML = '';
    let previousDate = '';
    let dateGroup = null;
    records.forEach((record) => {
        const date = String(record.Date || '').slice(0, 10);
        if (date !== previousDate) {
            list.insertAdjacentHTML('beforeend', '<div class="life-record-date-group"></div>');
            dateGroup = list.lastElementChild;
            dateGroup.insertAdjacentHTML(
                'beforeend',
                `<div class="mb-2 border-b border-gray-100 px-1 pb-1 text-xs font-bold text-gray-500 flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">calendar_today</span>${lifeEscape(lifeFormatDate(date))}</div>`
            );
            previousDate = date;
        }

        const type = lifeTypeById(record.TypeID);
        const isCounter = String(type.Kind).toLowerCase() === 'counter';
        const typeIcon = lifeTypeIcon(type);
        const value = Number(record.Value) || 0;
        const valueLabel = isCounter
            ? `${value < 0 ? '사용' : '충전'} ${value > 0 ? '+' : ''}${lifeFormatValue(value)}${lifeEscape(type.Unit)}`
            : `${lifeFormatValue(value)}${lifeEscape(type.Unit)}`;
        const balance = balanceAtRecord.get(String(record.ID));
        const person = String(record.Person || '').trim();
        const memo = String(record.Memo || '').trim();

        dateGroup.insertAdjacentHTML(
            'beforeend',
            `<button type="button" onclick="openLifeRecordModal(${inlineArg(record.ID)})" class="w-full min-h-[52px] text-left bg-white px-2.5 py-1.5 rounded-xl mb-2 flex justify-between items-center gap-2 border border-gray-100 shadow-sm active:bg-gray-50 transition">
                <span class="flex-1 min-w-0">
                    <span class="flex items-center gap-1.5 min-w-0">
                        <span class="life-record-type-icon life-record-type-icon--${typeIcon.tone} w-7 h-7 rounded-full flex items-center justify-center shrink-0"><span class="life-record-type-emoji text-sm">${typeIcon.name}</span></span>
                        <span class="life-record-type-name text-sm font-bold text-gray-800 truncate min-w-0">${lifeEscape(type.Name)}</span>
                        ${person ? `<span class="life-record-person-tag shrink-0">${lifeEscape(person)}</span>` : ''}
                        <span class="life-record-kind-tag shrink-0">${isCounter ? value < 0 ? '이용 기록' : '추가 기록' : '측정 기록'}</span>
                    </span>
                    ${memo ? `<span class="block text-[10px] text-gray-400 mt-0.5 truncate">${lifeEscape(memo)}</span>` : ''}
                </span>
                <span class="text-right shrink-0 flex flex-col justify-center">
                    <span class="block ${isCounter ? 'text-teal-700' : 'text-gray-800'} text-sm font-black">${valueLabel}</span>
                    ${isCounter ? `<span class="block text-[9px] text-gray-400 mt-0.5">잔여 ${lifeFormatValue(balance ?? 0)}${lifeEscape(type.Unit)}</span>` : ''}
                </span>
            </button>`
        );
    });
};

window.renderLifeTypes = () => {
    const list = document.getElementById('life-types-list');
    if (!list) return;
    if (!window.lifeTypes.length) {
        list.innerHTML = '<p class="bg-white rounded-xl border border-gray-100 p-5 text-center text-xs text-gray-400">등록된 기록 종류가 없습니다.</p>';
        return;
    }

    list.innerHTML = [...window.lifeTypes]
        .sort((a, b) => Number(lifeIsActive(b)) - Number(lifeIsActive(a)) || String(a.Name).localeCompare(String(b.Name)))
        .map((type) => {
            const active = lifeIsActive(type);
            const isCounter = String(type.Kind).toLowerCase() === 'counter';
            const typeIcon = lifeTypeIcon(type);
            return `<div class="bg-white border border-gray-100 rounded-xl px-3 py-2.5 flex items-center gap-3 shadow-sm ${active ? '' : 'opacity-60'}">
                <span class="life-record-type-icon life-record-type-icon--${typeIcon.tone} w-9 h-9 rounded-full flex items-center justify-center shrink-0"><span class="life-record-type-emoji text-[19px]">${typeIcon.name}</span></span>
                <span class="flex-1 min-w-0"><span class="block text-sm font-bold text-gray-800 truncate">${lifeEscape(type.Name)}</span><span class="block text-[10px] text-gray-400 mt-0.5">${isCounter ? '횟수·잔여량 누적' : '날짜별 측정값'} · ${lifeEscape(type.Unit)}</span></span>
                <button type="button" onclick="setLifeTypeActive(${inlineArg(type.ID)}, ${!active})" class="shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${active ? 'bg-gray-100 text-gray-500' : 'bg-teal-50 text-teal-700'}">${active ? '보관' : '다시 사용'}</button>
            </div>`;
        })
        .join('');
};

window.renderLifeMode = () => {
    if (window.currentAppMode !== 'LIFE') return;
    const activeViewId = document.querySelector('.tab-content.active')?.id;
    if (activeViewId === 'view-life-records') window.renderLifeRecords();
    else if (activeViewId === 'view-life-trends') window.renderLifeTrend();
    else if (activeViewId === 'view-life-types') window.renderLifeTypes();
};

// ---------- 기록 추이 ----------
const LIFE_TREND_COLORS = ['#d97706', '#0d9488', '#e11d48', '#7c3aed', '#2563eb'];
const LIFE_TREND_GRID = 'rgba(156, 163, 175, 0.15)';
const LIFE_TREND_TEXT = '#9ca3af';
// 이용권은 월별 막대라서 1개월 대신 12개월을 고를 수 있습니다. 0은 전체입니다.
const LIFE_TREND_PERIODS = { measurement: [1, 3, 6, 0], counter: [3, 6, 12, 0] };
window.lifeTrendMonths = { measurement: 6, counter: 6 };
window.lifeTrendCharts = [];

window.setLifeTrendMonths = (kind, months) => {
    window.lifeTrendMonths[kind] = months;
    window.renderLifeTrend();
};

// 최근 90일의 사용 속도로 이용권이 몇 주 남았는지 어림합니다. 기록이 적으면 null입니다.
const lifeCounterWeeksLeft = (records, todayNumber) => {
    const daysAgo = (record) => todayNumber - tickerDayNumber(record.Date);
    const past = lifeSortAscending(records).filter((record) => daysAgo(record) >= 0);
    const remaining = tickerSum(past, (record) => record.Value);
    const recent = past.filter((record) => Number(record.Value) < 0 && daysAgo(record) < 90);
    const span = past.length ? Math.min(90, daysAgo(past[0]) + 1) : 0;
    if (remaining <= 2 || recent.length < 3 || span < 14) return null;
    const perDay = -tickerSum(recent, (record) => record.Value) / span;
    return Math.round(remaining / perDay / 7) || null;
};

// 기록의 최고·최저를 감싸는 보기 좋은 눈금을 만듭니다.
// 작은 변화가 지나치게 커 보이지 않도록 범위는 값의 3%보다 좁아지지 않습니다.
const lifeTrendScale = (values) => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    const span = Math.max(high - low, Math.abs(high) * 0.03, 0.1);
    const middle = (low + high) / 2;
    const rough = span / 3;
    const unit = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((size) => size * unit).find((size) => size >= rough * 0.999);
    return {
        min: Math.floor((middle - span / 2) / step + 1e-9) * step,
        max: Math.ceil((middle + span / 2) / step - 1e-9) * step,
        step,
    };
};

const lifeTrendDate = (dayNumber, withYear = false) => {
    const date = new Date(dayNumber * 86400000);
    const day = `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
    return withYear ? `${date.getUTCFullYear()}/${day}` : day;
};

const addLifeTrendCard = (container, header, chartHeight) => {
    container.insertAdjacentHTML(
        'beforeend',
        `<div class="life-trend-card bg-white p-3 rounded-2xl shadow-sm border border-gray-100">${header}${
            chartHeight ? `<div class="relative w-full" style="height:${chartHeight}px"><canvas></canvas></div>` : ''
        }</div>`
    );
    return container.lastElementChild.querySelector('canvas');
};

// 측정 기록: 사람마다 자기 눈금과 첫 기록에서 시작하는 그래프를 하나씩 그립니다.
const renderLifeMeasurementTrend = (container, type, records, months, todayNumber) => {
    const unit = lifeEscape(type.Unit || '');
    const from = months ? todayNumber - Math.round(months * 30.4) : -Infinity;
    // 사람의 색은 기간을 바꿔도 그대로 두고, 이 기간에 기록이 없는 사람은 아래로 보냅니다.
    const hasRecent = ({ list }) => list.some((record) => tickerDayNumber(record.Date) >= from);
    const people = [...tickerGroup(records, lifePersonKey)]
        .map(([person, list], index) => ({ person, list, color: LIFE_TREND_COLORS[index % LIFE_TREND_COLORS.length] }))
        .sort((a, b) => hasRecent(b) - hasRecent(a));
    let hasSmoothed = false;

    people.forEach(({ person, list: personRecords, color }) => {
        // 같은 날 여러 번 기록했으면 마지막 값을 씁니다.
        const byDay = new Map();
        personRecords.forEach((record) => {
            const x = tickerDayNumber(record.Date);
            const y = Number(record.Value);
            if (Number.isFinite(x) && Number.isFinite(y)) byDay.set(x, y);
        });
        const all = [...byDay].map(([x, y]) => ({ x, y }));
        if (!all.length) return;
        const points = all.filter(({ x }) => x >= from);
        const last = all[all.length - 1];
        const name = `<p class="flex items-center gap-1.5 text-xs font-bold text-gray-500"><span class="w-2 h-2 rounded-full shrink-0" style="background:${color}"></span><span class="truncate">${lifeEscape(person)}</span></p>`;
        const value = `<span class="text-lg font-black text-gray-800">${lifeFormatValue(last.y)}${unit}</span>`;

        if (!points.length) {
            addLifeTrendCard(
                container,
                `${name}<p class="leading-6">${value} <span class="text-[11px] font-medium text-gray-500">${lifeTrendDate(last.x, true)} 이후 기록이 없어요</span></p>`
            );
            return;
        }

        const first = points[0];
        const values = points.map(({ y }) => y);
        const isLong = last.x - first.x > 300;
        const change = last.y - first.y;
        const sign = change > 0 ? '+' : change < 0 ? '−' : '±';
        const changeText = points.length > 1
            ? `${lifeTrendDate(first.x, isLong)}보다 ${sign}${lifeFormatValue(Math.abs(change))}${unit}`
            : `${lifeTrendDate(first.x)} 첫 기록`;
        const range = points.length > 1
            ? `<p class="shrink-0 text-right text-[10px] leading-4 text-gray-500">최고 ${lifeFormatValue(Math.max(...values))}<br>최저 ${lifeFormatValue(Math.min(...values))}</p>`
            : '';
        // 기록이 적으면 평균을 내지 않고 실제 값을 그대로 잇습니다.
        const isSmoothed = points.length >= 5;
        hasSmoothed ||= isSmoothed;
        const flow = points.map(({ x, y }) => {
            if (!isSmoothed) return { x, y };
            const near = points.filter((point) => Math.abs(point.x - x) <= 10);
            return { x, y: tickerSum(near, (point) => point.y) / near.length };
        });

        const canvas = addLifeTrendCard(
            container,
            `<div class="flex items-end justify-between gap-2 mb-2"><div class="min-w-0">${name}<p class="leading-6">${value} <span class="text-[11px] font-bold text-gray-500">${changeText}</span></p></div>${range}</div>`,
            130
        );
        const scale = lifeTrendScale(values);
        const end = Math.max(todayNumber, last.x, first.x + 6);
        window.lifeTrendCharts.push(
            new Chart(canvas, {
                type: 'line',
                data: {
                    datasets: [
                        { label: '평균', data: flow, borderColor: color, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 0, cubicInterpolationMode: 'monotone' },
                        { label: '기록', data: points, showLine: false, pointRadius: isSmoothed ? 2.5 : 4, pointHoverRadius: 5, borderWidth: 0, backgroundColor: isSmoothed ? `${color}99` : color, clip: false },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            displayColors: false,
                            filter: (item) => isSmoothed || item.datasetIndex === 1,
                            callbacks: {
                                title: (items) => (items.length ? lifeTrendDate(items[0].parsed.x, true) : ''),
                                label: (item) => `${item.dataset.label} ${lifeFormatValue(item.parsed.y)}${type.Unit || ''}`,
                            },
                        },
                    },
                    scales: {
                        x: {
                            type: 'linear',
                            min: first.x,
                            max: end,
                            grid: { display: false },
                            // 시작과 끝을 포함해 같은 간격으로 날짜를 적습니다.
                            afterBuildTicks: (axis) => {
                                axis.ticks = [0, 1, 2, 3].map((part) => ({ value: Math.round(first.x + ((end - first.x) * part) / 3) }));
                            },
                            ticks: {
                                autoSkip: false,
                                align: 'inner',
                                maxRotation: 0,
                                font: { size: 10 },
                                color: LIFE_TREND_TEXT,
                                callback: (day) => lifeTrendDate(day, end - first.x > 300).slice(end - first.x > 300 ? 2 : 0),
                            },
                        },
                        y: {
                            min: scale.min,
                            max: scale.max,
                            border: { display: false },
                            grid: { color: LIFE_TREND_GRID },
                            ticks: { stepSize: scale.step, font: { size: 10 }, color: LIFE_TREND_TEXT, callback: (tick) => lifeFormatValue(tick) },
                        },
                    },
                },
            })
        );
    });
    if (hasSmoothed) {
        container.insertAdjacentHTML(
            'beforeend',
            '<p class="px-1 pb-2 text-[10px] text-gray-500">점은 실제 기록, 선은 앞뒤 10일 기록의 평균이에요. 눈금은 사람마다 달라요.</p>'
        );
    }
};

// 이용권: 남은 횟수와 사람별 월 사용량
const renderLifeCounterTrend = (container, type, records, months, today) => {
    const unit = lifeEscape(type.Unit || '');
    const todayNumber = tickerDayNumber(tickerDateKey(today));
    const remaining = tickerSum(records, (record) => record.Value);
    const used = records.filter((record) => Number(record.Value) < 0);
    const weeks = lifeCounterWeeksLeft(records, todayNumber);
    const last = used[used.length - 1];

    const monthKeys = [];
    const firstMonth = String(used[0]?.Date || '').slice(0, 7);
    for (let offset = 0; used.length; offset--) {
        const key = tickerDateKey(new Date(today.getFullYear(), today.getMonth() + offset, 1)).slice(0, 7);
        if (months ? -offset >= months : key < firstMonth) break;
        monthKeys.unshift(key);
    }
    // 사람의 색은 기간을 바꿔도 그대로입니다.
    const people = [...new Set(used.map(lifePersonKey))].map((person, index) => ({
        person,
        color: LIFE_TREND_COLORS[index % LIFE_TREND_COLORS.length],
        amounts: monthKeys.map((key) =>
            -tickerSum(
                used.filter((record) => lifePersonKey(record) === person && String(record.Date).startsWith(key)),
                (record) => record.Value
            )
        ),
    }));
    const hasUsage = people.some(({ amounts }) => amounts.some((amount) => amount > 0));

    const canvas = addLifeTrendCard(
        container,
        `<div class="flex items-end justify-between gap-2">
            <div class="min-w-0">
                <p class="text-xs font-bold text-gray-500">남은 횟수</p>
                <p class="leading-6"><span class="text-lg font-black text-gray-800">${lifeFormatValue(remaining)}${unit}</span>${weeks ? ` <span class="text-[11px] font-bold text-gray-500">지금처럼 쓰면 약 ${weeks}주</span>` : ''}</p>
            </div>
            ${last ? `<p class="shrink-0 text-right text-[10px] leading-4 text-gray-500">마지막 사용<br>${lifeTrendDate(tickerDayNumber(last.Date))} ${lifeEscape(lifePersonKey(last))}</p>` : ''}
        </div>
        ${
            hasUsage
                ? `<div class="flex items-center justify-between gap-2 mt-3 mb-1 text-[10px] text-gray-500"><span class="font-bold shrink-0">월별 사용</span><span class="flex flex-wrap justify-end gap-x-2">${people
                      .map(({ person, color }) => `<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm" style="background:${color}"></span>${lifeEscape(person)}</span>`)
                      .join('')}</span></div>`
                : `<p class="py-6 text-center text-xs text-gray-400">${used.length ? '이 기간에는 사용 기록이 없어요.' : '아직 사용 기록이 없어요.'}</p>`
        }`,
        hasUsage ? 160 : 0
    );
    if (!canvas) return;
    window.lifeTrendCharts.push(
        new Chart(canvas, {
            type: 'bar',
            data: {
                labels: monthKeys.map((key) => (months ? `${Number(key.slice(5))}월` : `${key.slice(2, 4)}/${Number(key.slice(5))}`)),
                datasets: people.map(({ person, color, amounts }) => ({ label: person, data: amounts, backgroundColor: color, borderRadius: 4, maxBarThickness: 26 })),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        filter: (item) => item.parsed.y > 0,
                        callbacks: { label: (item) => ` ${item.dataset.label} ${lifeFormatValue(item.parsed.y)}${type.Unit || ''}` },
                    },
                },
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, font: { size: 10 }, color: LIFE_TREND_TEXT } },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        border: { display: false },
                        grid: { color: LIFE_TREND_GRID },
                        ticks: { maxTicksLimit: 5, precision: 0, font: { size: 10 }, color: LIFE_TREND_TEXT },
                    },
                },
            },
        })
    );
};

window.renderLifeTrend = (today = new Date()) => {
    const typeSelect = document.getElementById('life-trend-type-select');
    const periods = document.getElementById('life-trend-periods');
    const container = document.getElementById('life-trend-charts');
    if (!typeSelect || !periods || !container) return;

    const activeTypes = window.lifeTypes.filter(lifeIsActive);
    const selectedTypeId = typeSelect.value;
    typeSelect.innerHTML = activeTypes
        .map((type) => `<option value="${lifeEscape(type.ID)}">${lifeEscape(type.Name)}</option>`)
        .join('');
    if (activeTypes.some((type) => String(type.ID) === selectedTypeId)) typeSelect.value = selectedTypeId;
    const type = activeTypes.find((item) => String(item.ID) === typeSelect.value) || activeTypes[0];

    window.lifeTrendCharts.forEach((chart) => chart.destroy());
    window.lifeTrendCharts = [];
    container.innerHTML = '';
    periods.innerHTML = '';

    const records = type
        ? lifeSortAscending(window.lifeRecords.filter((record) => String(record.TypeID) === String(type.ID)))
        : [];
    const message = !type
        ? '먼저 기록 종류를 추가해 주세요.'
        : !records.length
          ? '표시할 기록이 아직 없습니다.'
          : typeof Chart !== 'function'
            ? '그래프를 불러올 수 없습니다.'
            : '';
    periods.classList.toggle('hidden', Boolean(message));
    if (message) {
        addLifeTrendCard(container, `<p class="text-center text-gray-400 text-xs py-12">${message}</p>`);
        return;
    }

    const kind = String(type.Kind).toLowerCase() === 'counter' ? 'counter' : 'measurement';
    const months = window.lifeTrendMonths[kind];
    periods.innerHTML = LIFE_TREND_PERIODS[kind]
        .map(
            (period) =>
                `<button type="button" onclick="setLifeTrendMonths('${kind}', ${period})" aria-pressed="${period === months}" class="flex-1 rounded-md py-1.5 ${period === months ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-400'}">${period ? `${period}개월` : '전체'}</button>`
        )
        .join('');
    if (kind === 'counter') renderLifeCounterTrend(container, type, records, months, today);
    else renderLifeMeasurementTrend(container, type, records, months, tickerDayNumber(tickerDateKey(today)));
};

window.openLifeRecordModal = (id = null) => {
    const form = document.getElementById('life-record-form');
    const modal = document.getElementById('life-record-modal');
    if (!form || !modal) return;
    form.reset();
    const saveButton = document.getElementById('life-record-save');
    saveButton.disabled = false;
    saveButton.textContent = '저장하기';
    document.getElementById('life-record-id').value = '';
    document.getElementById('life-record-date').value = lifeToday();
    document.getElementById('life-record-modal-title').textContent = id ? '생활기록 수정' : '생활기록 추가';
    document.getElementById('life-record-delete').classList.toggle('hidden', !id);

    const typeSelect = document.getElementById('life-record-type');
    const existingRecord = id
        ? window.lifeRecords.find((item) => String(item.ID) === String(id))
        : null;
    if (id && !existingRecord) {
        window.showToast('생활기록을 찾을 수 없습니다.');
        return;
    }
    if (existingRecord?._pendingSaveId) {
        window.showToast('아직 저장 중인 기록입니다. 잠시 후 다시 눌러 주세요.');
        return;
    }
    const availableTypes = window.lifeTypes.filter(
        (type) => lifeIsActive(type) || String(type.ID) === String(existingRecord?.TypeID)
    );
    typeSelect.innerHTML = availableTypes
        .map((type) => `<option value="${lifeEscape(type.ID)}">${lifeEscape(type.Name)}</option>`)
        .join('');
    if (!availableTypes.length) {
        modal.classList.add('hidden');
        window.showToast('먼저 기록 종류를 추가해 주세요.');
        window.switchTab('life-types', '기록 종류', document.getElementById('nav-btn-stats'));
        return;
    }

    const people = new Set();
    (globalCategories || []).filter((item) => item.Type === 'asset_owner').forEach((item) => people.add(item.Label));
    window.lifeRecords.forEach((record) => { if (record.Person) people.add(record.Person); });
    document.getElementById('life-person-options').innerHTML = [...people]
        .map((person) => `<option value="${lifeEscape(person)}"></option>`)
        .join('');

    if (existingRecord) {
        const record = existingRecord;
        document.getElementById('life-record-id').value = record.ID;
        document.getElementById('life-record-type').value = record.TypeID;
        document.getElementById('life-record-date').value = String(record.Date).slice(0, 10);
        document.getElementById('life-record-person').value = record.Person || '';
        document.getElementById('life-record-memo').value = record.Memo || '';
        const type = lifeTypeById(record.TypeID);
        if (type && String(type.Kind).toLowerCase() === 'counter') {
            document.getElementById('life-record-counter-action').value = Number(record.Value) < 0 ? 'decrease' : 'increase';
            document.getElementById('life-record-value').value = Math.abs(Number(record.Value));
        } else {
            document.getElementById('life-record-value').value = record.Value;
        }
    }
    window.updateLifeRecordForm();
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('life-record-modal-content').classList.remove('translate-y-full');
    }, 10);
};

window.updateLifeRecordForm = () => {
    const type = lifeTypeById(document.getElementById('life-record-type')?.value);
    if (!type) return;
    const isCounter = String(type.Kind).toLowerCase() === 'counter';
    document.getElementById('life-record-counter-action-wrap').classList.toggle('hidden', !isCounter);
    document.getElementById('life-record-unit').textContent = type.Unit || '';
    document.getElementById('life-record-value-label').textContent = isCounter ? '횟수 / 수량' : '측정값';
    document.getElementById('life-record-value').step = isCounter ? '1' : 'any';
    document.getElementById('life-record-value').min = isCounter ? '1' : '';
    document.getElementById('life-record-value').placeholder = isCounter ? '변화량 입력' : '측정값 입력';
    document.getElementById('life-record-modal-subtitle').textContent = isCounter
        ? '충전은 증가, 방문이나 사용은 감소로 기록합니다.'
        : `날짜와 사람별 ${type.Unit || '측정값'}을 남깁니다.`;
};

window.closeLifeRecordModal = () => {
    const modal = document.getElementById('life-record-modal');
    const content = document.getElementById('life-record-modal-content');
    modal.classList.add('opacity-0');
    content.classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 250);
};

window.saveLifeRecord = async () => {
    const saveButton = document.getElementById('life-record-save');
    if (saveButton.disabled) return;
    const type = lifeTypeById(document.getElementById('life-record-type').value);
    const rawValue = document.getElementById('life-record-value').value;
    const date = document.getElementById('life-record-date').value;
    if (
        !type ||
        !date ||
        rawValue === '' ||
        !Number.isFinite(Number(rawValue)) ||
        (String(type.Kind).toLowerCase() === 'counter' && Number(rawValue) <= 0)
    ) {
        return window.showToast('날짜와 올바른 기록값을 입력해 주세요.');
    }

    const isCounter = String(type.Kind).toLowerCase() === 'counter';
    const action = document.getElementById('life-record-id').value ? 'update_life_record' : 'create_life_record';
    const direction = document.getElementById('life-record-counter-action').value;
    const value = Number(rawValue) * (isCounter && direction === 'decrease' ? -1 : 1);
    const payload = {
        action,
        id: document.getElementById('life-record-id').value,
        typeId: type.ID,
        date,
        person: document.getElementById('life-record-person').value.trim(),
        value,
        memo: document.getElementById('life-record-memo').value.trim(),
    };

    saveButton.disabled = true;
    if (!(await window.confirmGoogleSession())) {
        saveButton.disabled = false;
        return;
    }
    const previousRecord = payload.id
        ? window.lifeRecords.find((record) => String(record.ID) === String(payload.id))
        : null;
    const pendingId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    window.markLifeDataChanged?.();
    const optimisticRecord = {
        ID: payload.id || pendingId,
        TypeID: payload.typeId,
        Date: payload.date,
        Person: payload.person,
        Value: payload.value,
        Memo: payload.memo,
        UpdatedAt: new Date().toISOString(),
        _pendingSaveId: pendingId,
    };

    if (payload.id) {
        const recordIndex = window.lifeRecords.findIndex((record) => String(record.ID) === String(payload.id));
        if (recordIndex >= 0) window.lifeRecords[recordIndex] = optimisticRecord;
    } else {
        window.lifeRecords.push(optimisticRecord);
    }

    window.setSyncStatus('syncing');
    window.closeLifeRecordModal();
    window.renderLifeMode();

    // 화면은 먼저 갱신하고 저장 요청과 최신 데이터 동기화는 백그라운드에서 처리합니다.
    void (async () => {
        try {
            const response = await window.postToGas(payload);
            const result = await response.json();
            if (!response.ok || result.status !== 'success') {
                throw new Error(result.message || '저장에 실패했습니다.');
            }
            if (result.id) optimisticRecord.ID = result.id;
            delete optimisticRecord._pendingSaveId;
            window.updateCachedLifeRecords?.();
            // 목록의 임시 ID를 서버가 발급한 ID로 바꿉니다.
            window.renderLifeMode();
            window.setSyncStatus('synced');
            window.showToast('생활기록을 저장했습니다.', 'success');
        } catch (error) {
            console.error('생활기록 저장 실패:', error);
            const currentIndex = window.lifeRecords.findIndex(
                (record) => String(record.ID) === String(optimisticRecord.ID) && record._pendingSaveId === pendingId
            );
            if (currentIndex >= 0) {
                if (previousRecord) window.lifeRecords[currentIndex] = previousRecord;
                else window.lifeRecords.splice(currentIndex, 1);
                window.renderLifeMode();
            }
            window.setSyncStatus('error');
            window.showToast('저장 결과를 확인할 수 없습니다. 서버 기록을 다시 확인해 주세요.');
            await window.loadDailyRecords(true);
        }
    })();
};

window.deleteLifeRecord = async () => {
    const id = document.getElementById('life-record-id').value;
    if (!id || !confirm('이 생활기록을 삭제할까요?')) return;
    const button = document.getElementById('life-record-delete');
    button.disabled = true;
    window.markLifeDataChanged?.();
    window.setSyncStatus('syncing');
    try {
        const response = await window.postToGas({ action: 'delete_life_record', id });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || '삭제에 실패했습니다.');
        window.closeLifeRecordModal();
        const synced = await window.loadDailyRecords(true);
        if (!synced) throw new Error('삭제 후 최신 내용을 불러오지 못했습니다.');
        window.showToast('생활기록을 삭제했습니다.', 'success');
    } catch (error) {
        console.error('생활기록 삭제 실패:', error);
        window.setSyncStatus('error');
        window.showToast(error.message || '생활기록 삭제에 실패했습니다.');
    } finally {
        button.disabled = false;
    }
};

window.openLifeTypeModal = () => {
    const modal = document.getElementById('life-type-modal');
    document.getElementById('life-type-form').reset();
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('life-type-modal-content').classList.remove('translate-y-full');
    }, 10);
};

window.closeLifeTypeModal = () => {
    const modal = document.getElementById('life-type-modal');
    const content = document.getElementById('life-type-modal-content');
    modal.classList.add('opacity-0');
    content.classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 250);
};

window.saveLifeType = async () => {
    const name = document.getElementById('life-type-name').value.trim();
    const kind = document.getElementById('life-type-kind').value;
    const unit = document.getElementById('life-type-unit').value.trim();
    if (!name || !unit) return window.showToast('이름과 단위를 입력해 주세요.');
    if (window.lifeTypes.some((type) => String(type.Name).trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
        return window.showToast('이미 같은 이름의 기록 종류가 있습니다.');
    }

    window.markLifeDataChanged?.();
    window.setSyncStatus('syncing');
    try {
        const response = await window.postToGas({ action: 'create_life_type', name, kind, unit });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || '기록 종류 저장에 실패했습니다.');
        window.closeLifeTypeModal();
        const synced = await window.loadDailyRecords(true);
        if (!synced) throw new Error('저장 후 데이터를 불러오지 못했습니다.');
        window.showToast('기록 종류를 추가했습니다.', 'success');
    } catch (error) {
        console.error('기록 종류 저장 실패:', error);
        window.setSyncStatus('error');
        window.showToast(error.message || '기록 종류 저장에 실패했습니다.');
    }
};

window.setLifeTypeActive = async (id, active) => {
    window.markLifeDataChanged?.();
    window.setSyncStatus('syncing');
    try {
        const response = await window.postToGas({ action: 'update_life_type', id, active });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || '변경에 실패했습니다.');
        const synced = await window.loadDailyRecords(true);
        if (!synced) throw new Error('변경 후 최신 목록을 불러오지 못했습니다.');
        window.showToast(active ? '기록 종류를 다시 사용합니다.' : '기록 종류를 보관했습니다.', 'success');
    } catch (error) {
        console.error('기록 종류 변경 실패:', error);
        window.setSyncStatus('error');
        window.showToast(error.message || '기록 종류 변경에 실패했습니다.');
    }
};
