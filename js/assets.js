// ==========================================
// 💰 1. 예적금 관련 화면 렌더링 및 모달
// ==========================================
window.getDepositCalc = (d) => {
    const start = new Date(d.가입일);
    const end = new Date(d.만기일);
    let months =
        (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (end.getDate() < start.getDate()) months--;
    if (months <= 0) months = 0;

    const principal = Number(d.원금) || 0;
    const rate = Number(d.이율) || 0;
    const preTax = Number(d.세전이자) || 0;
    const postTax = Number(d.세후이자) || 0;

    return { months, preTax, postTax, principal, rate, start, end, year: end.getFullYear() };
};

window.estimateDepositGrossInterest = ({ principal, rate, startDate, endDate }) => {
    const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
    if (!validDate(startDate) || !validDate(endDate)) return 0;
    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    const days = Math.round((end - start) / 86400000);
    const amount = Number(principal) || 0;
    const annualRate = Number(rate) || 0;
    if (days <= 0 || amount <= 0 || annualRate <= 0) return 0;
    return Math.round((amount * annualRate * days) / 36500);
};

window.updateDepositIncomeGuide = () => {
    const guide = document.getElementById('deposit-income-guide');
    if (!guide) return;

    const valueOf = (id) => document.getElementById(id)?.value || '';
    const rawPrincipal = valueOf('dep-input-principal').replace(/,/g, '');
    const preTaxInput = document.getElementById('dep-input-pretax');
    const estimatedInterest = window.estimateDepositGrossInterest({
        principal: rawPrincipal,
        rate: valueOf('dep-input-rate'),
        startDate: valueOf('dep-input-start'),
        endDate: valueOf('dep-input-end'),
    });
    const manuallyEdited = preTaxInput?.dataset.manuallyEdited === 'true';
    if (preTaxInput && !manuallyEdited) {
        preTaxInput.value = estimatedInterest ? estimatedInterest.toLocaleString('ko-KR') : '';
    }

    const enteredInterest = Number((preTaxInput?.value || '').replace(/,/g, '')) || 0;
    const productInterest = manuallyEdited ? enteredInterest : estimatedInterest;
    const owner = valueOf('dep-input-owner');
    const endDate = valueOf('dep-input-end');
    const year = Number(endDate.slice(0, 4));
    const formatKrw = (amount) => `${Math.round(amount).toLocaleString('ko-KR')}원`;

    if (!owner || !year || !productInterest) {
        guide.innerHTML = `
            <p class="text-[11px] font-bold text-indigo-800">명의자·만기일·원금·금리를 입력하면 해당 연도의 금융소득 기준을 함께 보여드려요.</p>
            ${estimatedInterest ? `<p class="mt-1 text-[10px] text-indigo-700">이율과 가입 기간으로 계산한 세전 이자 예상: ${formatKrw(estimatedInterest)}</p>` : ''}
            <p class="mt-1 text-[9px] leading-relaxed text-gray-500">이자는 단리·365일 기준의 간편 예상값입니다. 실제 상품의 계산과 다를 수 있어요.</p>`;
        return;
    }

    const currentId = valueOf('dep-input-id');
    const existingDepositInterest = (window.globalDeposits || [])
        .filter((deposit) =>
            deposit.ID !== currentId &&
            String(deposit.명의자 || '미상') === owner &&
            String(deposit.만기일 || '').slice(0, 4) === String(year)
        )
        .reduce((sum, deposit) => sum + (Number(deposit.세전이자) || 0), 0);
    const existingDividendIncome = (window.globalDividends || [])
        .filter((dividend) =>
            String(dividend.Owner || '미상') === owner &&
            String(dividend.Date || '').slice(0, 4) === String(year)
        )
        .reduce((sum, dividend) => sum + (Number(dividend.Gross) || 0), 0);
    const existingIncome = existingDepositInterest + existingDividendIncome;
    const projectedIncome = existingIncome + productInterest;
    const taxLimit = 20000000;
    const percent = (projectedIncome / taxLimit) * 100;
    const progress = Math.max(0, Math.min(percent, 100));
    const difference = Math.abs(taxLimit - projectedIncome);
    const atOrAboveLimit = projectedIncome >= taxLimit;
    const source = manuallyEdited && enteredInterest > 0
        ? '입력한 세전 이자'
        : '단리 예상 이자';

    guide.innerHTML = `
        <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-black text-indigo-900">${window.escapeHTML(owner)}님 · ${year}년 만기 기준</p>
            <span class="text-[11px] font-black ${atOrAboveLimit ? 'text-red-600' : 'text-indigo-700'}">${percent.toFixed(1)}%</span>
        </div>
        <p class="mt-1 text-[10px] leading-relaxed text-indigo-800">기존 등록액 ${formatKrw(existingIncome)} + 이번 상품 ${formatKrw(productInterest)} (${source}) = <b>${formatKrw(projectedIncome)}</b></p>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80"><div class="h-full rounded-full ${atOrAboveLimit ? 'bg-red-500' : 'bg-indigo-500'}" style="width:${progress}%"></div></div>
        <p class="mt-1 text-[10px] font-bold ${atOrAboveLimit ? 'text-red-600' : 'text-indigo-800'}">${atOrAboveLimit ? `2천만원 기준을 ${formatKrw(difference)} 초과하는 예상입니다.` : `2천만원 기준까지 ${formatKrw(difference)} 남는 예상입니다.`}</p>
        <p class="mt-1 text-[9px] leading-relaxed text-gray-500">은행에서 안내한 세전 이자를 입력하면 단리 예상값 대신 해당 금액을 반영합니다.</p>
        <p class="mt-1 text-[9px] leading-relaxed text-gray-500">등록된 예적금 세전이자와 배당 기준 참고치입니다. 비과세·분리과세 여부와 실제 지급 연도는 금융기관 내역으로 확인해 주세요.</p>`;
};

window.getAssetsTickerInsights = () => {
    const deposits = window.globalDeposits || [];
    const dividends = window.globalDividends || [];
    const currentYear = new Date().getFullYear();
    const money = (value) => `${(Number(value) || 0).toLocaleString('ko-KR')}원`;
    const escape = (value) => window.escapeHTML(value || '미상');
    const dateOrdinal = (value) => {
        const match = String(value || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return NaN;
        return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000;
    };
    const today = new Date();
    const todayOrdinal = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000;
    const activeDeposits = deposits.filter((deposit) => deposit.상태 !== '중도해지' && deposit.상태 !== '만기');
    const nextMaturity = activeDeposits
        .map((deposit) => ({ deposit, daysLeft: dateOrdinal(deposit.만기일) - todayOrdinal }))
        .filter((item) => Number.isFinite(item.daysLeft) && item.daysLeft >= 0)
        .sort((a, b) => a.daysLeft - b.daysLeft)[0];
    const overdueCount = activeDeposits.filter((deposit) => {
        const date = dateOrdinal(deposit.만기일);
        return Number.isFinite(date) && date < todayOrdinal;
    }).length;
    const activePrincipal = activeDeposits.reduce((sum, deposit) => sum + (Number(deposit.원금) || 0), 0);

    const ownerIncome = new Map();
    deposits.forEach((deposit) => {
        if (Number(String(deposit.만기일 || '').slice(0, 4)) !== currentYear) return;
        const owner = String(deposit.명의자 || '미상');
        const value = ownerIncome.get(owner) || { deposit: 0, dividend: 0 };
        value.deposit += Number(deposit.세전이자) || 0;
        ownerIncome.set(owner, value);
    });
    const yearDividends = dividends.filter(
        (dividend) => Number(String(dividend.Date || '').slice(0, 4)) === currentYear
    );
    yearDividends.forEach((dividend) => {
        const owner = String(dividend.Owner || '미상');
        const value = ownerIncome.get(owner) || { deposit: 0, dividend: 0 };
        value.dividend += Number(dividend.Gross) || 0;
        ownerIncome.set(owner, value);
    });

    const ownerTotals = [...ownerIncome.entries()]
        .map(([owner, amounts]) => ({ owner, total: amounts.deposit + amounts.dividend }))
        .sort((a, b) => b.total - a.total);
    const totalFinancialIncome = ownerTotals.reduce((sum, item) => sum + item.total, 0);
    const taxLimit = 20000000;
    const topOwnerPercent = ownerTotals.length
        ? Math.round((ownerTotals[0].total / taxLimit) * 100)
        : 0;

    const latestDividend = [...dividends]
        .filter((dividend) => dateOrdinal(dividend.Date) <= todayOrdinal)
        .sort((a, b) => String(b.Date).localeCompare(String(a.Date)))[0];
    const yearGrossDividends = yearDividends.reduce((sum, dividend) => sum + (Number(dividend.Gross) || 0), 0);
    const yearNetDividends = yearDividends.reduce((sum, dividend) => sum + (Number(dividend.Net) || 0), 0);

    const rotation = (Date.now() + (window.assetsTickerRotationIndex = (window.assetsTickerRotationIndex || 0) + 1)) % 3;
    const maturityMessages = nextMaturity
        ? [
              `🔔 다음 만기는 <b>${escape(nextMaturity.deposit.은행)} ${escape(nextMaturity.deposit.종류)}</b> · ${escape(nextMaturity.deposit.명의자)} 명의 · ${escape(String(nextMaturity.deposit.만기일).slice(0, 10))} (${nextMaturity.daysLeft === 0 ? '오늘' : `${nextMaturity.daysLeft}일 남음`})이에요.`,
              `📅 예적금 만기 예정: ${escape(String(nextMaturity.deposit.만기일).slice(0, 10))} · ${escape(nextMaturity.deposit.은행)} ${escape(nextMaturity.deposit.종류)} (${escape(nextMaturity.deposit.명의자)} 명의, ${nextMaturity.daysLeft === 0 ? '오늘 만기' : `${nextMaturity.daysLeft}일 후`}).`,
              `⏳ 가장 가까운 만기는 ${escape(nextMaturity.deposit.명의자)} 명의 ${escape(nextMaturity.deposit.은행)} ${escape(nextMaturity.deposit.종류)}예요. ${nextMaturity.daysLeft === 0 ? '오늘 만기입니다.' : `${nextMaturity.daysLeft}일 뒤 만기예요.`}`,
          ]
        : overdueCount > 0
          ? [`⚠️ 만기도래 후 확인이 필요한 예적금이 ${overdueCount}건 있어요.`, `🟠 만기일이 지난 예적금 ${overdueCount}건을 확인해 주세요.`, `📌 만기도래 상태인 예적금 ${overdueCount}건이 남아 있어요.`]
          : ['🫧 예정된 예적금 만기가 없습니다.', '🌿 현재 다가오는 예적금 만기는 없어요.', '📅 등록된 예적금 중 예정된 만기가 없습니다.'];
    const financialMessages = totalFinancialIncome > 0
        ? [
              `💹 ${currentYear}년 종합 금융소득 가족 합계는 ${money(totalFinancialIncome)}이에요. 가장 큰 명의자는 ${escape(ownerTotals[0].owner)}님(${money(ownerTotals[0].total)})이며 개인 2천만원 기준 ${topOwnerPercent}%예요.`,
              `📊 올해 예적금 이자·배당 가족 합계는 ${money(totalFinancialIncome)}. 가장 큰 명의자는 ${escape(ownerTotals[0].owner)}님(${money(ownerTotals[0].total)})이며, 개인 2천만원 기준 ${topOwnerPercent}%예요.`,
              `🧾 ${currentYear}년 등록 금융소득 가족 합계 ${money(totalFinancialIncome)} · ${escape(ownerTotals[0].owner)}님 ${money(ownerTotals[0].total)} · 해당 명의자 기준 ${topOwnerPercent}%예요.`,
          ]
        : [`📊 ${currentYear}년 종합 금융소득 내역은 아직 없어요.`, `🧾 올해 등록된 예적금 이자와 배당은 아직 없습니다.`, `💹 ${currentYear}년 금융소득 집계 자료를 기다리는 중이에요.`];

    let dividendMessage;
    if (yearDividends.length > 0) {
        const netDifference = yearGrossDividends - yearNetDividends;
        const dividendMessages = [
            `💸 올해 배당은 ${yearDividends.length}회 수령했어요 · 세전 ${money(yearGrossDividends)} / 세후 ${money(yearNetDividends)}${netDifference > 0 ? ` (세금 등 ${money(netDifference)})` : ''}.`,
            `📥 ${currentYear}년 배당 수령 합계: 세후 ${money(yearNetDividends)} (세전 ${money(yearGrossDividends)}), 총 ${yearDividends.length}회예요.`,
            `🌱 올해 ${yearDividends.length}번 배당을 받았고, 실제 수령액은 ${money(yearNetDividends)}이에요 (세전 ${money(yearGrossDividends)}).`,
        ];
        dividendMessage = dividendMessages[rotation];
    } else if (latestDividend) {
        dividendMessage = `📥 올해 배당 수령은 아직 없고, 최근 기록은 ${escape(String(latestDividend.Date).slice(0, 10))} ${escape(latestDividend.Stock)} · ${escape(latestDividend.Owner)} · 세후 ${money(latestDividend.Net)}예요.`;
    } else {
        dividendMessage = '📥 아직 등록된 배당 수령 기록이 없습니다.';
    }

    const principalMessage = activeDeposits.length > 0
        ? `🏦 운용 중인 예적금 ${activeDeposits.length}건, 원금 합계 ${money(activePrincipal)}예요.`
        : '🏦 현재 운용 중인 예적금이 없습니다.';

    return [maturityMessages[rotation], financialMessages[rotation], dividendMessage, principalMessage].join('　•　');
};

// 목록에서 삭제된 은행·종류 등을 쓰는 기존 기록도 값을 잃지 않도록 선택지를 보충합니다.
const setAssetSelectValue = (elId, value) => {
    const select = document.getElementById(elId);
    const text = String(value ?? '');
    if (text && ![...select.options].some((option) => option.value === text)) {
        select.add(new Option(text, text));
    }
    select.value = text;
};

window.assetSortMode = window.assetSortMode || 'end';
window.expandedAssetYears = window.expandedAssetYears || new Set();
window.assetYearExpansionInitialized = window.assetYearExpansionInitialized || false;
window.setAssetYearExpanded = (year, expanded) => {
    if (expanded) window.expandedAssetYears.add(year);
    else window.expandedAssetYears.delete(year);
};
window.setAssetSort = (mode) => {
    window.assetSortMode = mode;
    const btnEnd = document.getElementById('btn-sort-end');
    const btnStart = document.getElementById('btn-sort-start');
    if (btnEnd && btnStart) {
        if (mode === 'end') {
            btnEnd.className =
                'px-2 py-1 text-[10px] font-bold bg-white text-gray-800 rounded-md shadow-sm transition-all';
            btnStart.className =
                'px-2 py-1 text-[10px] font-bold text-gray-400 rounded-md transition-all';
        } else {
            btnStart.className =
                'px-2 py-1 text-[10px] font-bold bg-white text-gray-800 rounded-md shadow-sm transition-all';
            btnEnd.className =
                'px-2 py-1 text-[10px] font-bold text-gray-400 rounded-md transition-all';
        }
    }
    renderAssetsList();
};

window.renderAssetsList = () => {
    const listContainer = document.getElementById('assets-list-container');
    const alertBox = document.getElementById('maturity-alert-container');
    const totalSummary = document.getElementById('assets-total-summary');

    if (!listContainer) return;

    const deposits = window.globalDeposits || [];
    listContainer.innerHTML = '';
    if (alertBox) alertBox.innerHTML = '';

    if (deposits.length === 0) {
        listContainer.innerHTML =
            '<p class="text-center text-gray-400 py-10 text-sm">등록된 예적금이 없습니다.</p>';
        if (totalSummary) totalSummary.innerHTML = '';
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateOrdinal = (value) => {
        const parts = String(value || '').slice(0, 10).split('-').map(Number);
        if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return NaN;
        return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000;
    };
    const depositIndices = new Map();
    const subscriptionYearIndexCounts = new Map();
    deposits
        .map((deposit, sourceOrder) => ({ deposit, sourceOrder }))
        .sort((a, b) => {
            const aDate = dateOrdinal(a.deposit.가입일);
            const bDate = dateOrdinal(b.deposit.가입일);
            const aHasDate = Number.isFinite(aDate);
            const bHasDate = Number.isFinite(bDate);
            if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
            if (!aHasDate || aDate === bDate) return a.sourceOrder - b.sourceOrder;
            return aDate - bDate;
        })
        .forEach(({ deposit }) => {
            const subscriptionDate = String(deposit.가입일 || '').slice(0, 10);
            const year = subscriptionDate.match(/^(\d{4})-\d{2}-\d{2}$/)?.[1];
            if (!year || !Number.isFinite(dateOrdinal(subscriptionDate))) return;

            const index = (subscriptionYearIndexCounts.get(year) || 0) + 1;
            subscriptionYearIndexCounts.set(year, index);
            depositIndices.set(deposit.ID, `${year}-${String(index).padStart(2, '0')}`);
        });
    const todayOrdinal =
        Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000;
    const nextMaturity = deposits
        .filter((d) => d.상태 !== '중도해지' && d.상태 !== '만기')
        .map((deposit) => ({
            deposit,
            daysLeft: dateOrdinal(deposit.만기일) - todayOrdinal,
        }))
        .filter((item) => Number.isFinite(item.daysLeft) && item.daysLeft >= 0)
        .sort((a, b) => a.daysLeft - b.daysLeft)[0];

    // 총 예치 원금 및 예상 이자 요약
    let totalPrincipal = 0;
    let totalPostTax = 0;
    deposits.forEach((d) => {
        // 💡 수정됨: '중도해지'뿐만 아니라 '만기' 상태인 항목도 제외하고 오직 운용중인 자산만 합산합니다.
        if (d.상태 !== '중도해지' && d.상태 !== '만기') {
            totalPrincipal += Number(d.원금) || 0;
            totalPostTax += Number(d.세후이자) || 0;
        }
    });

    if (totalSummary) {
        const upcomingName = nextMaturity
            ? [nextMaturity.deposit.은행, nextMaturity.deposit.종류, nextMaturity.deposit.명의자]
                  .filter(Boolean)
                  .join(' · ')
            : '';
        const maturityLabel = nextMaturity
            ? nextMaturity.daysLeft === 0
                ? '오늘 만기'
                : `${nextMaturity.daysLeft}일 남음`
            : '예정된 만기 없음';

        totalSummary.innerHTML = `
            <div class="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-3 text-white shadow-md">
                <div class="flex justify-between items-end gap-2">
                    <div class="min-w-0">
                        <p class="text-[11px] font-medium text-emerald-100 mb-0.5">총 예치 원금</p>
                        <p class="text-xl font-black tracking-tight">${totalPrincipal.toLocaleString()}원</p>
                    </div>
                    <div class="shrink-0 text-right">
                        <p class="text-[9px] font-bold text-emerald-100">만기 시 예상 실수령 이자</p>
                        <p class="text-xs font-black">+${totalPostTax.toLocaleString()}원</p>
                    </div>
                </div>
                <div class="flex items-center gap-2 mt-2 pt-2 border-t border-white/20">
                    <span class="material-symbols-outlined text-[18px] text-emerald-100">event_upcoming</span>
                    <div class="min-w-0 flex-1">
                        <p class="text-[9px] font-bold text-emerald-100">가장 가까운 만기</p>
                        <p class="text-[11px] font-bold truncate">${nextMaturity ? `${escapeHTML(upcomingName)} · ${escapeHTML(String(nextMaturity.deposit.만기일).slice(0, 10))}` : '예정된 만기가 없습니다.'}</p>
                    </div>
                    ${nextMaturity ? `<span class="shrink-0 bg-white/20 rounded-full px-2 py-1 text-[10px] font-black">${maturityLabel}</span>` : ''}
                </div>
            </div>
        `;
    }

    // 💡 정렬 적용: 최신 날짜가 위로 오도록(내림차순) 정렬
    const sorted = [...deposits].sort((a, b) => {
        if (window.assetSortMode === 'end') {
            return new Date(b.만기일).getTime() - new Date(a.만기일).getTime();
        }
        return new Date(b.가입일).getTime() - new Date(a.가입일).getTime();
    });

    const currentYear = new Date().getFullYear();
    if (!window.assetYearExpansionInitialized) {
        window.expandedAssetYears.add(currentYear);
        window.assetYearExpansionInitialized = true;
    }

    // 연도별 상태 건수를 접힌 헤더에 표시합니다.
    const yearCounts = {};
    sorted.forEach((d) => {
        const date = window.assetSortMode === 'end' ? d.만기일 : d.가입일;
        const year = new Date(date).getFullYear();
        if (!yearCounts[year]) yearCounts[year] = { matured: 0, due: 0, active: 0, canceled: 0 };

        const end = getDepositCalc(d).end;
        if (d.상태 === '중도해지') yearCounts[year].canceled++;
        else if (d.상태 === '만기') yearCounts[year].matured++;
        else if (end <= today) yearCounts[year].due++;
        else yearCounts[year].active++;
    });

    let currentYearGroup = null;
    let currentYearList = null;

    sorted.forEach((d) => {
        const calc = getDepositCalc(d);
        const isMatured = calc.end <= today && d.상태 !== '중도해지' && d.상태 !== '만기';
        const isCanceled = d.상태 === '중도해지';
        const isReceived = d.상태 === '만기';
        const isClosed = isReceived || isCanceled;
        const isDue = isMatured;

        let statusBadge = '';
        let opacityClass = '';

        if (isCanceled) {
            statusBadge = `<span class="bg-red-100 text-red-600 px-1.5 py-0.5 rounded text-[9px] font-bold border border-red-200">중도해지</span>`;
            opacityClass = 'opacity-60 grayscale-[0.5]';
        } else if (d.상태 === '만기') {
            statusBadge = `<span class="bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded text-[9px] font-bold border border-gray-300">만기수령</span>`;
            opacityClass = 'opacity-70';
        } else if (isMatured) {
            statusBadge = `<span class="bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded text-[9px] font-bold border border-amber-200 animate-pulse">만기 도래!</span>`;
        } else {
            statusBadge = `<span class="bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded text-[9px] font-bold border border-emerald-100">운용중</span>`;
        }

        // 💡 1. 대표 연도 추출 및 구분선 삽입 (정렬 기준에 따라 다름)
        const repDate = window.assetSortMode === 'end' ? d.만기일 : d.가입일;
        const itemYear = new Date(repDate).getFullYear();

        // 새 연도의 목록을 접을 수 있는 그룹으로 엽니다.
        if (currentYearGroup !== itemYear) {
            if (currentYearGroup !== null) listContainer.insertAdjacentHTML('beforeend', '</div></details>');
            const headerText = window.assetSortMode === 'end' ? '만기' : '가입';
            const counts = yearCounts[itemYear];
            const countLabels = [
                ['matured', '만기수령', 'text-gray-500'],
                ['due', '만기도래', 'text-amber-600'],
                ['active', '운용중', 'text-emerald-700'],
                ['canceled', '중도해지', 'text-red-500'],
            ]
                .filter(([key]) => counts[key] > 0)
                .map(
                    ([key, label, color]) =>
                        `<span class="${color} whitespace-nowrap">${label} ${counts[key]}</span>`
                )
                .join('');
            listContainer.insertAdjacentHTML(
                'beforeend',
                `
                <details class="asset-year-group mb-2" ${window.expandedAssetYears.has(itemYear) ? 'open' : ''}
                    ontoggle="setAssetYearExpanded(${itemYear}, this.open)">
                    <summary class="flex items-center justify-between cursor-pointer list-none px-3 py-2.5 rounded-xl bg-gray-100 text-sm font-black text-gray-700 active:bg-gray-200">
                        <span class="shrink-0">${itemYear}년 ${headerText}</span>
                        <span class="flex flex-wrap items-center justify-end gap-x-2 text-[9px] font-bold">
                            ${countLabels}
                            <span class="material-symbols-outlined text-base">expand_more</span>
                        </span>
                    </summary>
                    <div class="asset-year-list space-y-2 pt-2">
            `
            );
            currentYearGroup = itemYear;
            currentYearList = listContainer.lastElementChild.querySelector('.asset-year-list');
        }

        // 모바일에서 한 화면에 더 많은 항목이 보이도록 핵심 정보를 압축해 배치합니다.
        currentYearList.insertAdjacentHTML(
            'beforeend',
            `
            <div class="asset-deposit-card bg-white px-2.5 py-1.5 rounded-xl border border-gray-100 cursor-pointer hover:bg-gray-50 active:bg-gray-100 transition mb-1.5 ${opacityClass}">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-1.5">
                        <span class="shrink-0 inline-flex items-center gap-1 rounded-md ${isClosed ? (isCanceled ? 'bg-red-50 border-red-200 text-red-600' : 'bg-gray-100 border-gray-300 text-gray-500') : isDue ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'} border px-1.5 py-0.5 text-[9px] font-extrabold font-mono tabular-nums shadow-sm ${isDue ? 'ring-1 ring-amber-200' : ''}" ${isClosed ? `title="${isCanceled ? '중도해지' : '만기수령'} 완료"` : isDue ? 'title="만기 도래 · 확인 필요"' : ''}>
                            <span class="${isClosed ? 'line-through decoration-current' : ''}">${depositIndices.get(d.ID) || ''}</span>
                            ${isClosed ? `<span class="text-[10px] leading-none" aria-label="${isCanceled ? '중도해지' : '만기수령'} 완료">${isCanceled ? '×' : '✓'}</span>` : isDue ? '<span class="text-[11px] leading-none">!</span>' : ''}
                        </span>
                        <p class="min-w-0 text-xs font-black text-gray-800 truncate">${escapeHTML(d.은행)} <span class="font-medium text-gray-500">${escapeHTML(d.종류)}</span></p>
                    </div>
                    <span class="shrink-0 text-[10px] font-black text-emerald-700">연 ${Number(d.이율).toFixed(2)}%</span>
                </div>
                <div class="flex items-center gap-1 mt-1 mb-1.5">
                    <span class="text-[8px] font-bold text-blue-600 bg-blue-50 px-1 py-0.5 rounded">${escapeHTML(d.명의자)}</span>
                    ${d.과세여부 ? `<span class="text-[8px] font-bold text-gray-500 bg-gray-50 px-1 py-0.5 rounded">${escapeHTML(d.과세여부)}</span>` : ''}
                    ${statusBadge}
                </div>
                <div class="grid grid-cols-3 gap-1 py-1.5 border-y border-gray-100">
                    <div class="min-w-0">
                        <p class="text-[8px] font-bold text-gray-400">원금</p>
                        <p class="text-[9px] font-black text-gray-800 whitespace-nowrap tracking-tight">${calc.principal.toLocaleString()}원</p>
                    </div>
                    <div class="min-w-0 text-center">
                        <p class="text-[8px] font-bold text-gray-400">세전 이자</p>
                        <p class="text-[9px] font-bold text-gray-700 whitespace-nowrap tracking-tight">+${calc.preTax.toLocaleString()}원</p>
                    </div>
                    <div class="min-w-0 text-right">
                        <p class="text-[8px] font-bold text-gray-400">세후 이자</p>
                        <p class="text-[9px] font-black text-emerald-600 whitespace-nowrap tracking-tight">+${calc.postTax.toLocaleString()}원</p>
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-2 mt-1.5 text-[9px] font-medium text-gray-500">
                    <span class="truncate">가입 ${escapeHTML(d.가입일)}</span>
                    <span class="truncate text-right">만기 ${escapeHTML(d.만기일)}</span>
                </div>
            </div>
        `
        );
        currentYearList.lastElementChild?.addEventListener('click', () => window.openDepositModal(d.ID));
    });
    if (currentYearGroup !== null) listContainer.insertAdjacentHTML('beforeend', '</div></details>');
};

window.openDepositModal = (id = null) => {
    const modal = document.getElementById('deposit-modal');
    const form = document.getElementById('deposit-form');
    if (!modal || !form) return;

    form.reset();
    const preTaxInput = document.getElementById('dep-input-pretax');
    if (preTaxInput) preTaxInput.dataset.manuallyEdited = 'false';
    document.getElementById('dep-input-id').value = '';
    document.getElementById('dep-delete-btn').classList.add('hidden');
    document.getElementById('deposit-modal-title').innerText = '예적금 추가';

    // 💡 수정된 렌더링 함수: window. 제거 및 스마트 명의자 추출 추가
    const safeRenderSelect = (elId, type, placeholder) => {
        const el = document.getElementById(elId);
        if (!el) return;

        const orderKey = 'assetOrder_' + type;
        const savedOrder = window.readStoredArraySetting(orderKey);

        // 1. 설정에서 등록한 카테고리 불러오기
        let baseCategories = [];
        if (typeof globalCategories !== 'undefined') {
            baseCategories = globalCategories.filter((c) => c.Type === type);
        }

        // 2. 명의자 자동 추출 기능 (예적금/배당금 내역에서 이름을 긁어옵니다)
        if (type === 'asset_owner') {
            const existingOwners = new Set();
            if (typeof window.globalDeposits !== 'undefined') {
                window.globalDeposits.forEach((d) => {
                    if (d.명의자) existingOwners.add(d.명의자);
                });
            }
            if (typeof window.globalDividends !== 'undefined') {
                window.globalDividends.forEach((d) => {
                    if (d.Owner) existingOwners.add(d.Owner);
                });
            }
            existingOwners.forEach((owner) => {
                if (!baseCategories.find((c) => c.Label === owner)) {
                    baseCategories.push({ Type: 'asset_owner', Value: owner, Label: owner });
                }
            });
        }

        const options = baseCategories.sort((a, b) => {
            const idxA = savedOrder.indexOf(a.Value);
            const idxB = savedOrder.indexOf(b.Value);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.Label.localeCompare(b.Label);
        });

        el.replaceChildren(new Option(placeholder, ''));
        options.forEach((category) => el.add(new Option(category.Label, category.Label)));
    };

    safeRenderSelect('dep-input-bank', 'asset_bank', '은행 선택');
    safeRenderSelect('dep-input-owner', 'asset_owner', '명의자 선택');
    safeRenderSelect('dep-input-type', 'asset_type', '종류 선택');
    safeRenderSelect('dep-input-tax', 'asset_tax', '과세 기준 선택');

    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    document.getElementById('dep-input-start').value = dateStr;
    const nextYear = new Date(today.setFullYear(today.getFullYear() + 1));
    const nextYearStr = `${nextYear.getFullYear()}-${String(nextYear.getMonth() + 1).padStart(2, '0')}-${String(nextYear.getDate()).padStart(2, '0')}`;
    document.getElementById('dep-input-end').value = nextYearStr;

    if (id) {
        const d = (window.globalDeposits || []).find((item) => item.ID === id);
        if (d) {
            document.getElementById('deposit-modal-title').innerText = '예적금 수정';
            document.getElementById('dep-input-id').value = d.ID;
            setAssetSelectValue('dep-input-bank', d.은행);
            setAssetSelectValue('dep-input-owner', d.명의자);
            document.getElementById('dep-input-start').value = d.가입일;
            document.getElementById('dep-input-end').value = d.만기일;
            setAssetSelectValue('dep-input-type', d.종류);
            document.getElementById('dep-input-rate').value = d.이율;
            setAssetSelectValue('dep-input-tax', d.과세여부);
            document.getElementById('dep-input-principal').value = Number(
                d.원금 || 0
            ).toLocaleString('ko-KR');
            document.getElementById('dep-input-pretax').value = Number(
                d.세전이자 || 0
            ).toLocaleString('ko-KR');
            // Existing records retain their saved value (including 0) until the user edits it.
            if (preTaxInput) preTaxInput.dataset.manuallyEdited = 'true';
            document.getElementById('dep-input-posttax').value = Number(
                d.세후이자 || 0
            ).toLocaleString('ko-KR');
            document.getElementById('dep-input-status').value = d.상태 || '';
            document.getElementById('dep-delete-btn').classList.remove('hidden');
        }
    }

    if (!form.dataset.incomeGuideBound) {
        form.addEventListener('input', (event) => {
            if (event.target?.id === 'dep-input-pretax') {
                event.target.dataset.manuallyEdited = event.target.value.replace(/,/g, '') ? 'true' : 'false';
            }
            window.updateDepositIncomeGuide();
        });
        form.addEventListener('change', window.updateDepositIncomeGuide);
        form.dataset.incomeGuideBound = 'true';
    }
    window.updateDepositIncomeGuide();

    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        const content = document.getElementById('deposit-modal-content');
        if (content) content.classList.remove('translate-y-full');
    }, 50);
};

window.closeDepositModal = () => {
    const modal = document.getElementById('deposit-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    const content = document.getElementById('deposit-modal-content');
    if (content) content.classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 300);
};

// ==========================================
// 🚀 2. 예적금 관련 서버 통신 (보안 토큰 적용)
// ==========================================
window.saveDeposit = async () => {
    const id = document.getElementById('dep-input-id').value;
    const startDate = document.getElementById('dep-input-start').value;
    const endDate = document.getElementById('dep-input-end').value;
    const principal = document.getElementById('dep-input-principal').value.replace(/,/g, '');
    const rate = document.getElementById('dep-input-rate').value;
    const preTaxInput = document.getElementById('dep-input-pretax');
    const typedPreTax = preTaxInput.value.replace(/,/g, '');
    const estimatedPreTax = window.estimateDepositGrossInterest({ principal, rate, startDate, endDate });
    const preTax = preTaxInput.dataset.manuallyEdited === 'true'
        ? typedPreTax
        : String(estimatedPreTax || typedPreTax || '');
    const payload = {
        action: id ? 'update_deposit' : 'create_deposit',
        id: id || 'dep_' + Date.now(),
        startDate,
        endDate,
        depType: document.getElementById('dep-input-type').value,
        principal,
        rate,
        taxType: document.getElementById('dep-input-tax').value,
        preTax,
        postTax: document.getElementById('dep-input-posttax').value.replace(/,/g, ''),
        owner: document.getElementById('dep-input-owner').value,
        bank: document.getElementById('dep-input-bank').value,
        status: document.getElementById('dep-input-status').value,
    };

    if (
        !payload.startDate ||
        !payload.endDate ||
        !payload.principal ||
        !payload.bank ||
        !payload.owner
    ) {
        return window.showToast('필수 항목을 모두 입력해 주세요.');
    }

    if (!(await window.confirmGoogleSession())) return;
    window.setSyncStatus('syncing');
    closeDepositModal();

    const optimisticData = {
        ID: payload.id,
        가입일: payload.startDate,
        만기일: payload.endDate,
        종류: payload.depType,
        원금: payload.principal,
        이율: payload.rate,
        과세여부: payload.taxType,
        세전이자: payload.preTax,
        세후이자: payload.postTax,
        명의자: payload.owner,
        은행: payload.bank,
        상태: payload.status,
    };

    const idx = window.globalDeposits.findIndex((d) => d.ID === payload.id);
    if (idx > -1) window.globalDeposits[idx] = optimisticData;
    else window.globalDeposits.push(optimisticData);

    renderAssetsList();

    window.postToGas(payload)
        .then((res) => res.json())
        .then((data) => {
            if (data.status !== 'success') throw new Error(data.message || '저장에 실패했습니다.');
            if (payload.action === 'create_deposit') optimisticData.ID = data.id;
            window.updateCachedAssetData?.();
            window.setSyncStatus('synced');
            window.showToast('예적금을 저장했습니다.', 'success');
        })
        .catch((error) => {
            console.error('예적금 저장 실패:', error);
            window.setSyncStatus('error');
            window.showToast('저장 결과를 확인할 수 없습니다. 데이터를 다시 동기화합니다.');
            loadDailyRecords(true);
        });
};

window.deleteDeposit = async () => {
    if (!confirm('이 상품을 삭제하시겠습니까?')) return;
    if (!(await window.confirmGoogleSession())) return;
    window.setSyncStatus('syncing');
    const id = document.getElementById('dep-input-id').value;
    const deletedDeposit = window.globalDeposits.find((deposit) => String(deposit.ID) === String(id));
    closeDepositModal();

    window.globalDeposits = window.globalDeposits.filter((d) => d.ID !== id);
    renderAssetsList();

    try {
        const response = await window.postToGas({ action: 'delete_deposit', id });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') {
            throw new Error(result.message || `HTTP ${response.status}`);
        }

        window.updateCachedAssetData?.();
        window.setSyncStatus('synced');
        window.showToast('예적금을 삭제했습니다.', 'success');
    } catch (error) {
        console.error('예적금 삭제 실패:', error);
        const syncSucceeded = await window.loadDailyRecords(true);
        if (syncSucceeded) {
            window.showToast('삭제 요청 후 서버 데이터를 다시 확인했습니다.');
        } else {
            if (deletedDeposit && !window.globalDeposits.some((deposit) => String(deposit.ID) === String(id))) {
                window.globalDeposits.push(deletedDeposit);
            }
            renderAssetsList();
            window.updateCachedAssetData?.();
            window.setSyncStatus('error');
            window.showToast('예적금 삭제에 실패했습니다. 다시 시도해 주세요.');
        }
    }
};

// ==========================================
// 📊 3. 배당금(Dividends) 탭 화면 및 통신
// ==========================================
const dividendStockBrand = (stockName) => {
    const name = String(stockName || '').trim();
    const normalized = name.toLowerCase().replace(/[\s·._-]+/g, '');
    const brands = [
        { match: /삼성전자|samsungelectronics/, mark: 'S', tone: 'samsung' },
        { match: /sk하이닉스|skhynix/, mark: 'SK', tone: 'sk' },
        { match: /현대차|현대자동차|hyundaimotor/, mark: 'H', tone: 'hyundai' },
        { match: /기아|kia/, mark: 'KIA', tone: 'kia' },
        { match: /네이버|naver/, mark: 'N', tone: 'naver' },
        { match: /카카오|kakao/, mark: 'K', tone: 'kakao' },
        { match: /lg전자|lgelectronics|lg에너지솔루션|lg화학/, mark: 'LG', tone: 'lg' },
        { match: /posco|포스코/, mark: 'P', tone: 'posco' },
        { match: /kb금융|kbfinancial/, mark: 'KB', tone: 'kb' },
        { match: /신한지주|신한금융|shinhan/, mark: 'SH', tone: 'shinhan' },
        { match: /하나금융|hanafinancial/, mark: 'H', tone: 'hana' },
        { match: /우리금융|woorifinancial/, mark: 'W', tone: 'woori' },
        { match: /kt&?g/, mark: 'KT&G', tone: 'ktg' },
        { match: /sk텔레콤|skt/, mark: 'SKT', tone: 'sk' },
        { match: /kt(?!&?g)/, mark: 'KT', tone: 'kt' }
    ];
    const brand = brands.find((item) => item.match.test(normalized));
    if (brand) return brand;
    const letters = name.match(/[가-힣A-Za-z0-9]/g) || [];
    return { mark: letters.slice(0, 2).join('').toUpperCase() || '주', tone: 'default' };
};

window.renderDividendsList = () => {
    const summaryContainer = document.getElementById('dividends-summary-container');
    const listContainer = document.getElementById('dividends-list-container');
    const yearSelect = document.getElementById('dividend-year-select');
    if (!summaryContainer || !listContainer || !yearSelect) return;

    const years = [
        ...new Set(window.globalDividends.map((d) => new Date(d.Date).getFullYear())),
    ].sort((a, b) => b - a);
    const currentYear = new Date().getFullYear();
    if (!years.includes(currentYear)) years.unshift(currentYear);
    const selectedYear = parseInt(yearSelect.value) || currentYear;
    yearSelect.innerHTML = years
        .map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}년</option>`)
        .join('');

    const yearData = window.globalDividends.filter(
        (d) => d.Date && new Date(d.Date).getFullYear() === selectedYear
    );

    const ownerTotals = {};
    yearData.forEach((d) => {
        const owner = d.Owner || '미상';
        if (!ownerTotals[owner]) ownerTotals[owner] = { pre: 0, net: 0 };
        ownerTotals[owner].pre += Number(d.Gross) || 0;
        ownerTotals[owner].net += Number(d.Net) || 0;
    });

    summaryContainer.innerHTML = '';
    for (const [owner, totals] of Object.entries(ownerTotals)) {
        summaryContainer.insertAdjacentHTML(
            'beforeend',
            `
            <div class="bg-white p-2.5 rounded-lg shadow-sm border border-gray-100 min-w-0">
                <div class="flex items-center gap-1 min-w-0">
                    <span class="material-symbols-outlined text-[14px] text-gray-400 shrink-0">person</span>
                    <span class="text-xs font-bold text-gray-800 truncate">${escapeHTML(owner)}</span>
                </div>
                <div class="space-y-1 mt-1.5 pt-1.5 border-t border-gray-50">
                    <div class="flex justify-between items-center gap-1 text-[9px]">
                        <span class="text-gray-400 font-medium shrink-0">세전</span>
                        <span class="font-bold text-gray-600 truncate">+${totals.pre.toLocaleString()}원</span>
                    </div>
                    <div class="flex justify-between items-center gap-1 text-[9px]">
                        <span class="text-gray-400 font-medium shrink-0">세후</span>
                        <span class="font-black text-gray-800 truncate">+${totals.net.toLocaleString()}원</span>
                    </div>
                </div>
            </div>
        `
        );
    }

    listContainer.innerHTML = '';
    yearData.sort((a, b) => new Date(b.Date) - new Date(a.Date));
    yearData.forEach((d) => {
        const brand = dividendStockBrand(d.Stock);
        listContainer.insertAdjacentHTML(
            'beforeend',
            `
            <div class="bg-emerald-50 px-2.5 py-1.5 rounded-xl border border-emerald-100 flex justify-between items-center cursor-pointer hover:bg-emerald-100 active:bg-emerald-100 active:scale-[0.99] transition">
                <div class="flex items-center gap-2 flex-1 min-w-0">
                    <span class="dividend-company-mark dividend-company-mark--${brand.tone}" aria-hidden="true">${escapeHTML(brand.mark)}</span>
                    <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5 mb-0.5">
                        <span class="text-sm font-black text-gray-800 truncate">${escapeHTML(d.Stock)}</span>
                        <span class="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">${escapeHTML(d.Owner)}</span>
                    </div>
                    <div class="text-[10px] text-gray-400 font-medium">${escapeHTML(d.Date)} • ${escapeHTML(d.Broker)}</div>
                    </div>
                </div>
                <div class="text-right shrink-0 ml-2">
                    <p class="text-[10px] text-gray-500 font-semibold mb-0.5">세전 +${Number(d.Gross).toLocaleString()}원</p>
                    <p class="text-sm font-black text-emerald-700 leading-none">세후 +${Number(d.Net).toLocaleString()}원</p>
                </div>
            </div>
        `
        );
        listContainer.lastElementChild?.addEventListener('click', () => window.openDividendModal(d.ID));
    });
};

window.openDividendModal = (id = null) => {
    const modal = document.getElementById('dividend-modal');
    const form = document.getElementById('dividend-form');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('div-input-id').value = '';
    document.getElementById('div-delete-btn').classList.add('hidden');
    document.getElementById('dividend-modal-title').innerText = '배당금 추가';

    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    document.getElementById('div-input-date').value = dateStr;

    const safeRenderSelect = (elId, type, placeholder) => {
        const el = document.getElementById(elId);
        if (!el) return;

        const orderKey = 'assetOrder_' + type;
        const savedOrder = window.readStoredArraySetting(orderKey);

        let baseCategories = [];
        if (typeof globalCategories !== 'undefined') {
            baseCategories = globalCategories.filter((c) => c.Type === type);
        }

        // 명의자 자동 추출
        if (type === 'asset_owner') {
            const existingOwners = new Set();
            if (typeof window.globalDeposits !== 'undefined') {
                window.globalDeposits.forEach((d) => {
                    if (d.명의자) existingOwners.add(d.명의자);
                });
            }
            if (typeof window.globalDividends !== 'undefined') {
                window.globalDividends.forEach((d) => {
                    if (d.Owner) existingOwners.add(d.Owner);
                });
            }
            existingOwners.forEach((owner) => {
                if (!baseCategories.find((c) => c.Label === owner)) {
                    baseCategories.push({ Type: 'asset_owner', Value: owner, Label: owner });
                }
            });
        }

        const options = baseCategories.sort((a, b) => {
            const idxA = savedOrder.indexOf(a.Value);
            const idxB = savedOrder.indexOf(b.Value);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.Label.localeCompare(b.Label);
        });

        el.replaceChildren(new Option(placeholder, ''));
        options.forEach((category) => el.add(new Option(category.Label, category.Label)));
    };

    safeRenderSelect('div-input-owner', 'asset_owner', '명의자 선택');
    safeRenderSelect('div-input-broker', 'asset_broker', '증권사 선택 (설정에서 추가)');

    if (id) {
        const d = (window.globalDividends || []).find((item) => item.ID === id);
        if (d) {
            document.getElementById('dividend-modal-title').innerText = '배당금 수정';
            document.getElementById('div-input-id').value = d.ID;
            document.getElementById('div-input-date').value = d.Date;
            document.getElementById('div-input-stock').value = d.Stock;
            if (d.Owner) setAssetSelectValue('div-input-owner', d.Owner);
            if (d.Broker) setAssetSelectValue('div-input-broker', d.Broker);
            document.getElementById('div-input-pretax').value = Number(d.Gross || 0).toLocaleString(
                'ko-KR'
            );
            document.getElementById('div-input-posttax').value = Number(d.Net || 0).toLocaleString(
                'ko-KR'
            );
            document.getElementById('div-delete-btn').classList.remove('hidden');
        }
    }

    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        const content = document.getElementById('dividend-modal-content');
        if (content) content.classList.remove('translate-y-full');
    }, 50);
};

window.closeDividendModal = () => {
    const modal = document.getElementById('dividend-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    const content = document.getElementById('dividend-modal-content');
    if (content) content.classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 300);
};

window.saveDividend = async () => {
    const idInput = document.getElementById('div-input-id').value;
    const payload = {
        action: idInput ? 'update_dividend' : 'create_dividend',
        id: idInput || 'div_' + Date.now(),
        date: document.getElementById('div-input-date').value,
        stock: document.getElementById('div-input-stock').value,
        broker: document.getElementById('div-input-broker').value,
        owner: document.getElementById('div-input-owner').value,
        gross: document.getElementById('div-input-pretax').value.replace(/,/g, ''),
        net: document.getElementById('div-input-posttax').value.replace(/,/g, ''),
    };

    if (!payload.date || !payload.stock || !payload.broker || !payload.owner)
        return window.showToast('모두 입력해 주세요.');

    if (!(await window.confirmGoogleSession())) return;
    window.setSyncStatus('syncing');
    closeDividendModal();

    const optimisticData = {
        ID: payload.id,
        Date: payload.date,
        Stock: payload.stock,
        Broker: payload.broker,
        Owner: payload.owner,
        Gross: payload.gross,
        Net: payload.net,
    };

    const idx = window.globalDividends.findIndex((d) => d.ID === payload.id);
    if (idx > -1) window.globalDividends[idx] = optimisticData;
    else window.globalDividends.push(optimisticData);

    renderDividendsList();

    window.postToGas(payload)
        .then((res) => res.json())
        .then((data) => {
            if (data.status !== 'success') throw new Error(data.message || '저장에 실패했습니다.');
            window.updateCachedAssetData?.();
            window.setSyncStatus('synced');
            window.showToast('배당 기록을 저장했습니다.', 'success');
        })
        .catch((error) => {
            console.error('배당 기록 저장 실패:', error);
            window.setSyncStatus('error');
            window.showToast('저장 결과를 확인할 수 없습니다. 데이터를 다시 동기화합니다.');
            loadDailyRecords(true);
        });
};

window.deleteDividend = async () => {
    if (!confirm('삭제하시겠습니까?')) return;
    if (!(await window.confirmGoogleSession())) return;
    window.setSyncStatus('syncing');
    const id = document.getElementById('div-input-id').value;
    const deletedDividend = window.globalDividends.find((dividend) => String(dividend.ID) === String(id));
    closeDividendModal();

    window.globalDividends = window.globalDividends.filter((d) => d.ID !== id);
    renderDividendsList();

    try {
        const response = await window.postToGas({ action: 'delete_dividend', id });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') {
            throw new Error(result.message || `HTTP ${response.status}`);
        }

        window.updateCachedAssetData?.();
        window.setSyncStatus('synced');
        window.showToast('배당 기록을 삭제했습니다.', 'success');
    } catch (error) {
        console.error('배당 기록 삭제 실패:', error);
        const syncSucceeded = await window.loadDailyRecords(true);
        if (syncSucceeded) {
            window.showToast('삭제 요청 후 서버 데이터를 다시 확인했습니다.');
        } else {
            if (deletedDividend && !window.globalDividends.some((dividend) => String(dividend.ID) === String(id))) {
                window.globalDividends.push(deletedDividend);
            }
            renderDividendsList();
            window.updateCachedAssetData?.();
            window.setSyncStatus('error');
            window.showToast('배당 기록 삭제에 실패했습니다. 다시 시도해 주세요.');
        }
    }
};

// ==========================================
// 📈 4. 통합 금융소득 통계 (2x2 그리드 & 클릭 상세)
// ==========================================
window.renderCombinedAssetsStats = () => {
    const limitContainer = document.getElementById('combined-owner-limit-container');
    const yearSelect = document.getElementById('combined-stats-year-select');
    if (!limitContainer || !yearSelect) return;

    const allYears = new Set();
    (window.globalDeposits || []).forEach((d) => {
        // 💡 수정 1: 연도 목록에 중도해지된 항목의 연도(해지일)도 포함시킵니다.
        if (d.만기일) allYears.add(new Date(d.만기일).getFullYear());
    });
    (window.globalDividends || []).forEach((d) => {
        if (d.Date) allYears.add(new Date(d.Date).getFullYear());
    });

    const years = [...allYears].sort((a, b) => b - a);
    const currentYear = new Date().getFullYear();
    if (!years.includes(currentYear)) years.unshift(currentYear);

    const selectedYear = parseInt(yearSelect.value) || currentYear;
    yearSelect.innerHTML = years
        .map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}년</option>`)
        .join('');

    limitContainer.className = 'grid grid-cols-2 gap-3 mb-6';
    const TAX_LIMIT = 20000000;

    const combinedStats = {};
    (window.globalDeposits || []).forEach((d) => {
        // 💡 수정 2: 'd.상태 !== 중도해지' 조건을 삭제하여 해지 이자도 통계에 합산!
        if (new Date(d.만기일).getFullYear() === selectedYear) {
            const owner = d.명의자 || '미상';
            if (!combinedStats[owner]) combinedStats[owner] = { deposit: 0, dividend: 0 };
            combinedStats[owner].deposit += Number(d.세전이자) || 0;
        }
    });
    (window.globalDividends || []).forEach((d) => {
        if (new Date(d.Date).getFullYear() === selectedYear) {
            const owner = d.Owner || '미상';
            if (!combinedStats[owner]) combinedStats[owner] = { deposit: 0, dividend: 0 };
            combinedStats[owner].dividend += Number(d.Gross) || 0;
        }
    });

    const sortedOwners = Object.keys(combinedStats).sort((a, b) => {
        return (
            combinedStats[b].deposit +
            combinedStats[b].dividend -
            (combinedStats[a].deposit + combinedStats[a].dividend)
        );
    });

    limitContainer.innerHTML = '';

    if (sortedOwners.length === 0) {
        limitContainer.className = 'mb-6';
        limitContainer.innerHTML = `<p class="text-center py-10 text-gray-400 text-sm">해당 연도의 데이터가 없습니다.</p>`;
    } else {
        sortedOwners.forEach((owner) => {
            const stat = combinedStats[owner];
            const total = stat.deposit + stat.dividend;
            const actualPercent = (total / TAX_LIMIT) * 100;
            const progressPercent = Math.min(actualPercent, 100).toFixed(1);
            const isWarning = actualPercent >= 80;
            const reachesLimit = total >= TAX_LIMIT;
            const exceedsLimit = total > TAX_LIMIT;
            const thresholdDifference = Math.abs(TAX_LIMIT - total).toLocaleString('ko-KR');

            limitContainer.insertAdjacentHTML(
                'beforeend',
                `
                <div class="bg-white p-3 rounded-2xl shadow-sm border border-gray-100 relative cursor-pointer active:scale-[0.98] transition hover:bg-gray-50">
                    ${isWarning ? `<div class="absolute top-0 right-0 w-7 h-7 bg-red-50 text-red-500 rounded-bl-xl flex items-center justify-center shadow-sm"><span class="material-symbols-outlined text-[14px] font-black">priority_high</span></div>` : ''}
                    <div class="flex items-center gap-1 mb-1.5">
                        <span class="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                            <span class="material-symbols-outlined text-gray-400 text-[11px]">person</span>
                        </span>
                        <span class="font-black text-gray-800 text-[11px] truncate pr-4">${escapeHTML(owner)}</span>
                    </div>
                    <div class="mb-2">
                        <p class="text-[14px] font-black ${isWarning ? 'text-red-500' : 'text-emerald-500'} tracking-tighter leading-none">
                            ${total.toLocaleString()}<span class="text-[9px] font-bold text-gray-400 ml-0.5">원</span>
                        </p>
                    </div>
                    <div class="w-full bg-gray-100 rounded-full h-1.5 mb-1 overflow-hidden">
                        <div class="${isWarning ? 'bg-red-500' : 'bg-emerald-500'} h-full transition-all duration-700" style="width: ${progressPercent}%"></div>
                    </div>
                    <div class="flex justify-between text-[8.5px] font-bold text-gray-400 mb-2.5">
                        <span class="${reachesLimit ? 'text-red-600' : isWarning ? 'text-amber-600' : ''}">${actualPercent.toFixed(1)}%</span>
                        <span class="text-right ${reachesLimit ? 'text-red-600' : ''}">${exceedsLimit ? `초과 ${thresholdDifference}원` : reachesLimit ? '기준 도달' : `기준까지 ${thresholdDifference}원`}</span>
                    </div>
                    <div class="space-y-1">
                        <div class="flex justify-between items-center bg-gray-50 px-1.5 py-1 rounded-md">
                            <span class="text-[9px] text-gray-500 font-bold">예적금</span>
                            <span class="text-[9px] font-black text-gray-700 tracking-tighter">+${stat.deposit.toLocaleString()}</span>
                        </div>
                        <div class="flex justify-between items-center bg-gray-50 px-1.5 py-1 rounded-md">
                            <span class="text-[9px] text-gray-500 font-bold">배당금</span>
                            <span class="text-[9px] font-black text-indigo-500 tracking-tighter">+${stat.dividend.toLocaleString()}</span>
                        </div>
                    </div>
                </div>
            `
            );
            limitContainer.lastElementChild?.addEventListener('click', () => window.openCombinedOwnerDetail(owner, selectedYear));
        });
    }

    if (typeof updateCombinedAssetChart === 'function') updateCombinedAssetChart();
};

window.openCombinedOwnerDetail = (owner, year) => {
    const modal = document.getElementById('combined-owner-detail-modal');
    const title = document.getElementById('combined-owner-detail-title');
    const subtitle = document.getElementById('combined-owner-detail-subtitle');
    const container = document.getElementById('combined-owner-detail-list-container');
    if (!modal || !container) return;

    // 💡 [버그 픽스 1] HTML을 고치지 않아도 강제로 '어두운 배경' 클릭 시 닫기 연결
    modal.onclick = (e) => {
        if (e.target === modal) closeCombinedOwnerDetail();
    };

    // 💡 [버그 픽스 1] 모달 안의 'close' 글자나 '닫기' 버튼을 전부 찾아서 강제 연결
    const closeBtns = modal.querySelectorAll('button, span');
    closeBtns.forEach((btn) => {
        if (btn.innerText.includes('close') || btn.innerText.includes('닫기')) {
            btn.onclick = closeCombinedOwnerDetail;
        }
    });

    title.textContent = `${owner} 님의 금융소득`;
    subtitle.textContent = `${year}년 상세 내역`;
    container.innerHTML = '';

    const deposits = (window.globalDeposits || [])
        .filter((d) => d.명의자 === owner && new Date(d.만기일).getFullYear() === year)
        .map((d) => ({
            id: d.ID,
            type: 'deposit',
            date: d.만기일,
            title: d.은행,
            subtitle: d.종류,
            amount: Number(d.세전이자) || 0,
            amountNet: Number(d.세후이자) || 0,
            badge: d.상태 === '중도해지' ? '중도해지' : '예적금 이자',
            badgeColor:
                d.상태 === '중도해지'
                    ? 'text-red-500 bg-red-50 border-red-100'
                    : 'text-gray-600 bg-gray-100 border-gray-200',
        }));

    const dividends = (window.globalDividends || [])
        .filter((d) => d.Owner === owner && new Date(d.Date).getFullYear() === year)
        .map((d) => ({
            id: d.ID,
            type: 'dividend',
            date: d.Date,
            title: d.Stock,
            subtitle: d.Broker,
            amount: Number(d.Gross) || 0,
            amountNet: Number(d.Net) || 0,
            badge: '배당금 수익',
            badgeColor: 'text-indigo-600 bg-indigo-50 border-indigo-100',
        }));

    const combinedList = [...deposits, ...dividends].sort(
        (a, b) => new Date(b.date) - new Date(a.date)
    );

    if (combinedList.length === 0) {
        container.innerHTML =
            '<p class="text-center text-gray-400 py-10 text-sm">상세 내역이 없습니다.</p>';
    } else {
        combinedList.forEach((item) => {
            container.insertAdjacentHTML(
                'beforeend',
                `
                <div class="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex flex-col gap-2 transition active:scale-[0.99] cursor-pointer hover:bg-gray-100">
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-sm font-black text-gray-800">${escapeHTML(item.title)}</span>
                        <span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${item.badgeColor}">${item.badge}</span>
                    </div>
                    <div class="flex justify-between items-end">
                        <div class="text-xs text-gray-500">
                            <span class="material-symbols-outlined text-[11px] align-middle mr-0.5">calendar_today</span>${escapeHTML(item.date)}
                            <p class="mt-1 font-medium pl-4">${escapeHTML(item.subtitle)}</p>
                        </div>
                        <div class="text-right shrink-0">
                            <p class="text-[10px] text-gray-500 font-bold">세전 +${item.amount.toLocaleString('ko-KR')}원</p>
                            <p class="text-[14px] font-black ${item.badge === '배당금 수익' ? 'text-indigo-600' : item.badge === '중도해지' ? 'text-red-500' : 'text-emerald-600'} mt-0.5 tracking-tighter">세후 +${item.amountNet.toLocaleString('ko-KR')}원</p>
                        </div>
                    </div>
                </div>
            `
            );
            const detailCard = container.lastElementChild;
            detailCard?.addEventListener('click', () => {
                if (item.type === 'deposit') window.openDepositModal(item.id);
                else window.openDividendModal(item.id);
            });
        });
    }

    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document
            .getElementById('combined-owner-detail-modal-content')
            .classList.remove('translate-y-full');
    }, 10);
};

// 💡 모달창을 부드럽게 닫고, 뒤로가기 꼬리표를 제거하는 함수 (반드시 추가!)
window.closeCombinedOwnerDetail = () => {
    const modal = document.getElementById('combined-owner-detail-modal');
    if (!modal) return;

    // 1. 스르륵 사라지는 애니메이션 적용
    modal.classList.add('opacity-0');
    document
        .getElementById('combined-owner-detail-modal-content')
        .classList.add('translate-y-full');
    setTimeout(() => modal.classList.add('hidden'), 300);

};

// ==========================================
// ⚙️ 자산 설정 목록 (은행·증권사·명의자·종류·과세 기준)
// ==========================================
window.openAssetConfigModal = (type, title) => {
    window.currentAssetConfigType = type;
    document.getElementById('asset-config-title').innerText = title;
    document.getElementById('new-asset-config-label').value = '';

    const container = document.getElementById('asset-config-list-container');
    const orderKey = 'assetOrder_' + type;
    const savedOrder = window.readStoredArraySetting(orderKey);
    const items = globalCategories
        .filter((c) => c.Type === type)
        .sort((a, b) => {
            const idxA = savedOrder.indexOf(a.Value);
            const idxB = savedOrder.indexOf(b.Value);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return String(a.Label).localeCompare(String(b.Label));
        });

    container.innerHTML = items.length
        ? ''
        : '<li class="py-4 text-center text-gray-500 text-sm">등록된 항목이 없습니다.</li>';
    items.forEach((c) => {
        container.insertAdjacentHTML(
            'beforeend',
            `<li class="py-2.5 flex justify-between items-center gap-2 bg-white" data-id="${escapeHTML(c.Value)}">
                <div class="flex items-center gap-2 overflow-hidden flex-1">
                    <span class="material-symbols-outlined text-gray-400 cursor-grab active:cursor-grabbing hover:text-gray-600 drag-handle text-[18px] p-1">menu</span>
                    <span class="text-sm font-medium text-gray-800 truncate">${escapeHTML(c.Label)}</span>
                </div>
                <button type="button" aria-label="삭제" class="text-gray-400 hover:text-red-500 transition p-1 shrink-0">
                    <span class="material-symbols-outlined text-sm">delete</span>
                </button>
            </li>`
        );
        container.lastElementChild
            .querySelector('button')
            .addEventListener('click', () => window.deleteAssetConfig(c.Value));
    });

    const modal = document.getElementById('asset-config-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('asset-config-modal-content').classList.remove('scale-95');
    }, 10);

    window.assetConfigSortable?.destroy();
    window.assetConfigSortable = null;
    if (!items.length) return;
    const initializeSortable = () => {
        // 라이브러리를 기다리는 동안 닫거나 다른 목록을 열었다면 적용하지 않습니다.
        if (
            window.assetConfigSortable ||
            window.currentAssetConfigType !== type ||
            modal.classList.contains('hidden')
        ) return;
        window.assetConfigSortable = new Sortable(container, {
            handle: '.drag-handle',
            animation: 150,
            ghostClass: 'bg-gray-50',
            onEnd: () => {
                const newOrder = [...container.children].map((li) => li.getAttribute('data-id'));
                localStorage.setItem(orderKey, JSON.stringify(newOrder));
            },
        });
    };
    if (typeof Sortable === 'undefined') {
        window.loadExternalScript('https://cdn.jsdelivr.net/npm/sortablejs@latest/Sortable.min.js')
            .then(initializeSortable)
            .catch((error) => console.error('자산 목록 정렬 라이브러리 로드 실패:', error));
    } else {
        initializeSortable();
    }
};

window.closeAssetConfigModal = () => {
    const modal = document.getElementById('asset-config-modal');
    modal.classList.add('hidden', 'opacity-0');
    document.getElementById('asset-config-modal-content').classList.add('scale-95');
};

const changeAssetConfig = async (payload, successMessage) => {
    const type = window.currentAssetConfigType;
    const title = document.getElementById('asset-config-title').innerText;
    window.setSyncStatus('syncing');
    showLoader();
    try {
        await sendCategoryAction(payload);
        const synced = await window.loadDailyRecords(true);
        if (!synced) throw new Error('변경했지만 목록을 새로 불러오지 못했습니다. 다시 동기화해 주세요.');
        window.openAssetConfigModal(type, title);
        window.showToast(successMessage, 'success');
    } catch (error) {
        console.error('자산 설정 변경 실패:', error);
        window.setSyncStatus('error');
        window.showToast(error.message || '자산 설정을 변경하지 못했습니다.');
    } finally {
        hideLoader();
    }
};

window.addAssetConfig = async () => {
    const type = window.currentAssetConfigType;
    const label = document.getElementById('new-asset-config-label').value.trim();
    if (!label) return window.showToast('항목 이름을 입력해 주세요.');
    if (globalCategories.some((c) => c.Type === type && String(c.Label) === label)) {
        return window.showToast('이미 등록된 항목입니다.');
    }
    await changeAssetConfig(
        { action: 'add_category', catType: type, catLabel: label },
        '항목을 추가했습니다.'
    );
};

window.deleteAssetConfig = async (catValue) => {
    if (!confirm('이 항목을 목록에서 삭제할까요? (기존 기록은 유지됩니다)')) return;
    await changeAssetConfig({ action: 'delete_category', catValue }, '항목을 삭제했습니다.');
};

// ==========================================
// 📊 5. 통합 금융소득 차트
// ==========================================
window.combinedChartInstance = null;

window.updateCombinedAssetChart = () => {
    const ctx = document.getElementById('combinedAssetChart');
    if (!ctx) return;

    const summary = {};
    (window.globalDeposits || []).forEach((d) => {
        // 💡 수정 4: 막대그래프(차트)에서도 중도해지 이자를 포함! (if(d.상태 === '중도해지') return; 삭제)
        const year = new Date(d.만기일).getFullYear();
        const owner = d.명의자 || '미상';
        if (!summary[year]) summary[year] = {};
        if (!summary[year][owner]) summary[year][owner] = 0;
        summary[year][owner] += Number(d.세전이자) || 0;
    });

    (window.globalDividends || []).forEach((d) => {
        const year = new Date(d.Date).getFullYear();
        const owner = d.Owner || '미상';
        if (!summary[year]) summary[year] = {};
        if (!summary[year][owner]) summary[year][owner] = 0;
        summary[year][owner] += Number(d.Gross) || 0;
    });

    const years = Object.keys(summary).sort();
    const owners = [...new Set(years.flatMap((y) => Object.keys(summary[y])))].sort();

    const colorPalette = ['#6366f1', '#10b981', '#f43f5e', '#f59e0b'];

    const datasets = owners.map((owner, idx) => ({
        label: owner,
        data: years.map((year) => summary[year][owner] || 0),
        backgroundColor: colorPalette[idx % colorPalette.length],
        borderRadius: 4,
    }));
    datasets.push({
        type: 'line',
        label: '2천만원 기준',
        data: years.map(() => 20000000),
        borderColor: '#ef4444',
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHitRadius: 8,
        fill: false,
        order: -1,
    });

    if (window.combinedChartInstance) window.combinedChartInstance.destroy();

    window.combinedChartInstance = new Chart(ctx, {
        type: 'bar',
        data: { labels: years, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { stacked: false, grid: { display: false } },
                y: {
                    stacked: false,
                    border: { display: false },
                    ticks: { callback: (v) => (v / 10000).toLocaleString() + '만' },
                },
            },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 12,
                        font: { size: 10, family: "'Pretendard', sans-serif" },
                    },
                },
                tooltip: {
                    callbacks: {
                        label: (context) => ` ${context.dataset.label}: ${Number(context.parsed.y).toLocaleString('ko-KR')}원`,
                    },
                },
            },
        },
    });
};
