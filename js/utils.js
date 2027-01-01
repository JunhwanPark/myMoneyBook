window.showLoader = () => document.getElementById('global-loader')?.classList.remove('hidden');
window.hideLoader = () => document.getElementById('global-loader')?.classList.add('hidden');

// onclick="함수(...)" 안에 값을 문자열 인수로 넣습니다. 이름에 따옴표가 있어도 버튼이 깨지지 않습니다.
window.inlineArg = (value) => escapeHTML(JSON.stringify(String(value ?? '')));

window.readStoredArraySetting = (key) => {
    try {
        const value = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value : [];
    } catch (error) {
        console.warn(`저장된 설정(${key})을 읽지 못해 기본값을 사용합니다.`, error);
        return [];
    }
};

// 화폐 단위 포맷팅
window.formatMoney = (amount) => {
    const num = Number(amount);
    if (isNaN(num)) return currentCountry === 'KR' ? '0원' : '¥0';
    return currentCountry === 'KR'
        ? num.toLocaleString('ko-KR') + '원'
        : '¥' + num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

// 메모 및 결제수단 파싱
window.parseMemo = (rawMemo) => {
    const lines = (rawMemo || '').split('\n');
    let itemName = lines[0] || '내역 없음';
    let payMethod = '현금';
    let discount = 0;
    let detailLines = [];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.startsWith('PAY:')) payMethod = line.substring(4).split('|')[0];
        else if (line.startsWith('DISC:')) discount = Number(line.substring(5)) || 0;
        else detailLines.push(line);
    }
    return { itemName, payMethod, discount, detailMemo: detailLines.join('\n') };
};

// 내역을 날짜별로 묶고 현재 목록 정렬 설정을 적용합니다.
window.groupTransactionsByDate = (items, sortOrder = window.listSortOrder) => {
    const grouped = new Map();
    items.forEach((item) => {
        const date = String(item.Date || '').slice(0, 10);
        if (!grouped.has(date)) grouped.set(date, []);
        grouped.get(date).push(item);
    });

    return [...grouped.entries()]
        .sort(([dateA], [dateB]) =>
            sortOrder === 'asc' ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA)
        )
        .map(([date, dateItems]) => ({
            date,
            items: sortOrder === 'desc' ? [...dateItems].reverse() : dateItems,
        }));
};

// 상세 내역 모달에서 공통 날짜 헤더를 출력합니다.
window.renderTransactionDateHeader = (container, date) => {
    const parsedDate = new Date(`${date}T00:00:00`);
    const displayDate =
        typeof window.formatDateStr === 'function' ? window.formatDateStr(parsedDate) : date;
    container.insertAdjacentHTML(
        'beforeend',
        `<div class="mt-5 mb-2 px-1 text-xs font-bold text-gray-500 flex items-center gap-1 border-b border-gray-100 pb-1">
            <span class="material-symbols-outlined text-[14px]">calendar_today</span>
            ${displayDate}
        </div>`
    );
};

// 상세 내역 모달에서 공통 거래 항목을 출력합니다.
window.renderTransactionRow = (container, item, options = {}) => {
    const parsed = window.parseMemo(item.Memo);
    const categoryLabel =
        options.categoryLabel ??
        (globalCategories.find((category) => category.Value === item.Category)?.Label ||
            item.Category ||
            '미분류');
    const isExpense = item.Type === 'expense';
    const amount = Number(item.Amount);
    const displaySign = amount < 0 ? '-' : '';
    const displayColor = isExpense ? 'text-red-500' : 'text-blue-500';
    const iconTypeClass = isExpense ? 'transaction-type-icon--expense' : 'transaction-type-icon--income';
    const iconName = window.getCategoryIcon(categoryLabel);
    const krwValue = window.getKrwEquivalent?.(Math.abs(amount)) || '';
    const detailLabel = options.showPayMethod === false
        ? escapeHTML(categoryLabel)
        : `${escapeHTML(categoryLabel)} • ${escapeHTML(parsed.payMethod)}`;
    const shadowClass = options.shadow === false ? '' : ' shadow-sm';
    const formattedAmount = window.formatMoney(Math.abs(amount));
    const formattedDiscount = window.formatMoney(parsed.discount);

    container.insertAdjacentHTML(
        'beforeend',
        `<div class="bg-gray-50 px-2.5 py-1.5 rounded-xl mb-1.5 flex justify-between items-center border border-gray-100 cursor-pointer hover:bg-gray-100 transition${shadowClass}">
            <div class="flex items-center gap-2 flex-1 min-w-0">
                <div class="transaction-type-icon ${iconTypeClass} w-7 h-7 rounded-full flex items-center justify-center shrink-0">
                    <span class="transaction-category-emoji" aria-hidden="true">${iconName}</span>
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center">
                        <p class="text-sm font-bold text-gray-800 truncate">${escapeHTML(parsed.itemName)}</p>
                        ${item.rankBadge || ''}
                        ${item.unusualExpenseBadge || ''}
                    </div>
                    <p class="text-[10px] text-gray-400 mt-0.5 truncate">${detailLabel}</p>
                </div>
            </div>
            <div class="text-right shrink-0 ml-2">
                <p class="${displayColor} font-bold text-sm leading-none">${displaySign}${formattedAmount}</p>
                ${krwValue ? `<p class="text-[9px] text-gray-400 mt-0.5 font-medium">(약 ${krwValue})</p>` : ''}
                ${parsed.discount > 0 ? `<p class="text-[9px] text-blue-500 mt-1 font-semibold">할인 ${formattedDiscount}</p>` : ''}
            </div>
        </div>`
    );
    container.lastElementChild?.addEventListener('click', () => window.openEditModal(item.ID));
};

// 카테고리별 이모지 아이콘
window.getCategoryIcon = (label) => {
    const text = (label || '').replace(/\s+/g, '');
    const iconRules = [
        [/외식|식당|음식점|배달/, '🍜'],
        [/식재료|채소|과일|정육/, '🥬'],
        [/마트|장보기|편의점/, '🛒'],
        [/식비|음식/, '🍚'],
        [/디저트|케이크|빵집/, '🍰'],
        [/간식/, '🍪'],
        [/카페/, '☕'],
        [/커피|음료/, '🥤'],
        [/교통|지하철|대중교통/, '🚘'],
        [/주유|기름값/, '⛽'],
        [/택시/, '🚕'],
        [/버스/, '🚌'],
        [/자동차|차량|정비/, '🚗'],
        [/의류|옷|패션/, '👕'],
        [/미용실|미용|헤어|화장품/, '💄'],
        [/쇼핑/, '🛍️'],
        [/생활용품|생필품|생활비/, '🧺'],
        [/물건|택배|배송/, '📦'],
        [/관리비/, '🧾'],
        [/공과금|전기|가스|수도/, '⚡'],
        [/인터넷/, '📶'],
        [/통신|휴대폰|전화/, '📱'],
        [/주거|월세|집/, '🏠'],
        [/병원|의료|진료/, '🏥'],
        [/약국|약값|약품/, '💊'],
        [/운동|헬스|체육/, '🏃'],
        [/건강/, '🩺'],
        [/학원|수업|교육비/, '🏫'],
        [/책|도서|독서/, '📚'],
        [/학교/, '🎒'],
        [/교육/, '🎓'],
        [/여행|항공|숙박/, '✈️'],
        [/영화/, '🎬'],
        [/취미|공예/, '🎨'],
        [/여가|놀이공원/, '🎡'],
        [/문화|공연|전시/, '🎭'],
        [/경조사|행사/, '🎉'],
        [/선물/, '🎁'],
        [/용돈|생활지원/, '💸'],
        [/세금|세무|납세/, '🏛️'],
        [/기타지출|기타비용/, '🧩'],
        [/육아|아기|유아/, '🍼'],
        [/아이|장난감|완구/, '🧸'],
        [/월급|급여|salary/i, '💵'],
        [/상여|보너스|성과급/, '🏆'],
        [/기타수입|기타소득/, '💰'],
        [/부수입|부업|sideincome/i, '🪙'],
        [/수입|수익|환급|이자|배당/, '💸'],
        [/저축|적금|예금/, '🐷'],
        [/투자|주식|펀드/, '📈'],
    ];
    for (const [pattern, icon] of iconRules) {
        if (pattern.test(text)) return icon;
    }
    return '💳';
};
