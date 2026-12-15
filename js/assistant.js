// 브라우저에 이미 동기화된 자료만 이용하는 간단한 가족 데이터 도우미입니다.
const assistantMoney = (amount, country = 'KR') => {
    const value = Math.round(Number(amount) || 0);
    return country === 'CN'
        ? `¥${value.toLocaleString('zh-CN')}`
        : `${value.toLocaleString('ko-KR')}원`;
};

const assistantMonthKey = (date) => String(date || '').slice(0, 7);

const assistantGetLedger = (question) => {
    const country = /중국|위안|\bcn\b/i.test(question)
        ? 'CN'
        : /한국|원화|\bkr\b/i.test(question)
          ? 'KR'
          : (typeof currentCountry === 'string' ? currentCountry : 'KR');
    const records = country === currentCountry
        ? (typeof globalData !== 'undefined' ? globalData : [])
        : (window.allCountryData?.[country] || []);
    const now = new Date();
    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonth = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;
    const isYearly = /올해|금년|연간|연도별/.test(question);
    const period = isYearly ? String(now.getFullYear()) : /지난달|전월/.test(question) ? lastMonth : thisMonth;
    const periodRecords = records.filter((record) => String(record.Date || '').startsWith(period));
    const expenses = periodRecords.filter((record) => record.Type === 'expense');
    const incomes = periodRecords.filter((record) => record.Type === 'income');
    const sum = (items) => items.reduce((total, item) => total + (Number(item.Amount) || 0), 0);
    const monthLabel = isYearly ? `${now.getFullYear()}년` : `${Number(period.slice(5, 7))}월`;

    if (/전월|지난달.*비교|비교.*지난달/.test(question)) {
        const currentExpenses = records.filter((record) =>
            record.Type === 'expense' && String(record.Date || '').startsWith(thisMonth));
        const previousExpenses = records.filter((record) =>
            record.Type === 'expense' && String(record.Date || '').startsWith(lastMonth));
        const difference = sum(currentExpenses) - sum(previousExpenses);
        return `이번 달 지출은 ${assistantMoney(sum(currentExpenses), country)}, 지난달은 ${assistantMoney(sum(previousExpenses), country)}입니다. ${difference > 0 ? `지난달보다 ${assistantMoney(difference, country)} 늘었어요.` : difference < 0 ? `지난달보다 ${assistantMoney(Math.abs(difference), country)} 줄었어요.` : '두 달의 지출이 같아요.'}`;
    }

    if (/가장 많이 쓴|많이 쓴 항목|지출.*항목|소비.*항목/.test(question)) {
        const itemTotals = new Map();
        expenses.forEach((record) => {
            const parsed = window.parseMemo ? window.parseMemo(record.Memo) : null;
            const name = String(parsed?.itemName || record.Memo || '이름 없는 항목').trim();
            itemTotals.set(name, (itemTotals.get(name) || 0) + (Number(record.Amount) || 0));
        });
        const top = [...itemTotals.entries()].sort((a, b) => b[1] - a[1])[0];
        if (!top) return `${monthLabel} 지출 기록이 아직 없습니다.`;
        return `${monthLabel}에 가장 많이 쓴 항목은 “${top[0]}”으로, 합계 ${assistantMoney(top[1], country)}입니다.`;
    }

    if (/카테고리|분류/.test(question) && /지출|소비|많이|1위|큰/.test(question)) {
        const totals = new Map();
        expenses.forEach((record) => {
            const category = record.Category || '미분류';
            totals.set(category, (totals.get(category) || 0) + (Number(record.Amount) || 0));
        });
        const top = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
        if (!top) return `${monthLabel} 지출 기록이 아직 없습니다.`;
        const label = window.allCategories?.find((category) => category.Value === top[0])?.Label || top[0];
        return `${monthLabel} 지출이 가장 큰 카테고리는 “${label}”이며 ${assistantMoney(top[1], country)}입니다.`;
    }

    if (/수입|수익/.test(question) && !/배당|금융소득/.test(question)) {
        return `${monthLabel} 수입 합계는 ${assistantMoney(sum(incomes), country)}입니다. (${incomes.length}건)`;
    }
    if (/지출|소비|얼마 썼|얼마나 썼/.test(question)) {
        return `${monthLabel} 지출 합계는 ${assistantMoney(sum(expenses), country)}입니다. (${expenses.length}건)`;
    }
    return null;
};

const assistantGetAssetAnswer = (question) => {
    const now = new Date();
    const year = now.getFullYear();
    const deposits = window.globalDeposits || [];
    const dividends = window.globalDividends || [];

    if (/배당/.test(question)) {
        const yearDividends = dividends.filter((item) => String(item.Date || '').startsWith(String(year)));
        const gross = yearDividends.reduce((sum, item) => sum + (Number(item.Gross) || 0), 0);
        const net = yearDividends.reduce((sum, item) => sum + (Number(item.Net) || 0), 0);
        return `${year}년 등록된 배당은 세전 ${assistantMoney(gross)}, 세후 ${assistantMoney(net)}입니다. (${yearDividends.length}건)`;
    }

    if (/금융소득|종합과세|2천만원/.test(question)) {
        const totals = new Map();
        deposits.filter((item) => String(item.만기일 || '').startsWith(String(year))).forEach((item) => {
            const owner = item.명의자 || '미상';
            totals.set(owner, (totals.get(owner) || 0) + (Number(item.세전이자) || 0));
        });
        dividends.filter((item) => String(item.Date || '').startsWith(String(year))).forEach((item) => {
            const owner = item.Owner || '미상';
            totals.set(owner, (totals.get(owner) || 0) + (Number(item.Gross) || 0));
        });
        if (!totals.size) return `${year}년 금융소득으로 집계할 등록 자료가 없습니다.`;
        const lines = [...totals.entries()].sort((a, b) => b[1] - a[1])
            .map(([owner, amount]) => `${owner} ${assistantMoney(amount)} (${(amount / 20000000 * 100).toFixed(1)}%)`);
        return `${year}년 등록 금융소득 참고치입니다: ${lines.join(' · ')}. 비과세·분리과세와 실제 귀속연도는 별도로 확인해 주세요.`;
    }

    if (/만기|예적금|예금|적금/.test(question)) {
        const upcoming = deposits
            .filter((item) => item.상태 !== '만기' && item.상태 !== '중도해지' && String(item.만기일 || '').slice(0, 10) >= assistantToday())
            .sort((a, b) => String(a.만기일).localeCompare(String(b.만기일)))[0];
        if (!upcoming) return '예정된 예적금 만기가 없습니다.';
        return `가장 가까운 만기는 ${String(upcoming.만기일).slice(0, 10)}입니다. ${upcoming.은행 || ''} ${upcoming.종류 || ''} · ${upcoming.명의자 || ''} 명의, 원금 ${assistantMoney(upcoming.원금)}입니다.`;
    }
    return null;
};

const assistantToday = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const assistantGetLifeAnswer = (question) => {
    const types = window.lifeTypes || [];
    const records = window.lifeRecords || [];
    if (!types.length) return /몸무게|체중|골프|생활기록|이용권/.test(question) ? '생활기록 데이터가 아직 준비되지 않았어요. 동기화가 끝난 뒤 다시 물어봐 주세요.' : null;

    const type = types.find((item) =>
        question.toLowerCase().includes(String(item.Name || '').toLowerCase()) ||
        (/몸무게|체중|weight/i.test(question) && (/몸무게|체중|weight/i.test(item.Name) || String(item.Unit).toLowerCase() === 'kg')) ||
        (/골프|이용권|잔여/.test(question) && /counter/i.test(String(item.Kind)) && /회|골프|이용권/.test(`${item.Name} ${item.Unit}`))
    );
    if (!type) return null;
    const matches = records.filter((record) => String(record.TypeID) === String(type.ID));
    if (!matches.length) return `${type.Name} 기록이 아직 없습니다.`;
    const kind = String(type.Kind || '').toLowerCase();
    if (kind === 'counter') {
        const balance = matches.reduce((total, record) => total + (Number(record.Value) || 0), 0);
        const ownerBalances = new Map();
        matches.forEach((record) => {
            const person = String(record.Person || '').trim() || '가족 공용';
            ownerBalances.set(person, (ownerBalances.get(person) || 0) + (Number(record.Value) || 0));
        });
        const owners = [...ownerBalances.entries()].map(([person, value]) => `${person} ${value}${type.Unit || ''}`).join(' · ');
        return `${type.Name} 전체 잔여는 ${balance}${type.Unit || ''}입니다. ${owners}`;
    }
    const latestByPerson = new Map();
    matches.sort((a, b) => String(b.Date || '').localeCompare(String(a.Date || ''))).forEach((record) => {
        const person = String(record.Person || '').trim() || '가족 공용';
        if (!latestByPerson.has(person)) latestByPerson.set(person, record);
    });
    return [...latestByPerson.entries()].map(([person, record]) =>
        `${person}: ${record.Value}${type.Unit || ''} (${String(record.Date || '').slice(0, 10)})`
    ).join(' · ');
};

const assistantAddMessage = (text, from = 'bot') => {
    const list = document.getElementById('local-assistant-messages');
    if (!list) return;
    const message = document.createElement('div');
    message.className = `assistant-message assistant-message--${from}`;
    message.textContent = text;
    list.appendChild(message);
    list.scrollTop = list.scrollHeight;
};

window.answerLocalQuestion = (question) => {
    const cleaned = String(question || '').trim();
    if (!cleaned) return '궁금한 내용을 입력해 주세요.';
    const lifeAnswer = assistantGetLifeAnswer(cleaned);
    if (lifeAnswer) return lifeAnswer;
    const assetAnswer = assistantGetAssetAnswer(cleaned);
    if (assetAnswer) return assetAnswer;
    const ledgerAnswer = assistantGetLedger(cleaned);
    if (ledgerAnswer) return ledgerAnswer;
    return '아직 그 질문은 답할 수 없어요. “이번 달 지출 합계”, “지출 1위 카테고리”, “올해 배당금”, “가장 가까운 예적금 만기”, “몸무게 최근 기록”처럼 물어봐 주세요.';
};

window.askLocalAssistant = (question) => {
    const input = document.getElementById('local-assistant-input');
    if (!input) return;
    input.value = question;
    document.getElementById('local-assistant-form')?.requestSubmit();
};

window.toggleLocalAssistant = (forceOpen) => {
    const panel = document.getElementById('local-assistant-panel');
    const launcher = document.getElementById('local-assistant-launcher');
    if (!panel || !launcher) return;
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !shouldOpen);
    launcher.setAttribute('aria-expanded', String(shouldOpen));
    const input = document.getElementById('local-assistant-input');
    if (shouldOpen && window.matchMedia('(min-width: 1024px)').matches) input?.focus();
    if (!shouldOpen) {
        input?.blur();
        panel.classList.remove('assistant-keyboard-open');
        panel.style.removeProperty('--assistant-visual-height');
        panel.style.removeProperty('--assistant-keyboard-inset');
    }
};

let assistantViewportBaseHeight = 0;
const updateAssistantKeyboardLayout = () => {
    const panel = document.getElementById('local-assistant-panel');
    const input = document.getElementById('local-assistant-input');
    const viewport = window.visualViewport;
    if (!panel || !input || !viewport || window.matchMedia('(min-width: 1024px)').matches) return;

    const keyboardOpen =
        document.activeElement === input && assistantViewportBaseHeight - viewport.height > 100;
    panel.classList.toggle('assistant-keyboard-open', keyboardOpen);
    panel.style.setProperty('--assistant-visual-height', `${viewport.height}px`);
    panel.style.setProperty(
        '--assistant-keyboard-inset',
        `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`
    );
};

document.getElementById('local-assistant-input')?.addEventListener('focus', () => {
    assistantViewportBaseHeight = window.visualViewport?.height || window.innerHeight;
    requestAnimationFrame(updateAssistantKeyboardLayout);
});
document.getElementById('local-assistant-input')?.addEventListener('blur', () => {
    setTimeout(updateAssistantKeyboardLayout, 100);
});
window.visualViewport?.addEventListener('resize', updateAssistantKeyboardLayout);
window.visualViewport?.addEventListener('scroll', updateAssistantKeyboardLayout);

document.getElementById('local-assistant-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = document.getElementById('local-assistant-input');
    const question = input?.value.trim();
    if (!question) return;
    assistantAddMessage(question, 'user');
    if (input) input.value = '';
    assistantAddMessage(window.answerLocalQuestion(question));
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') window.toggleLocalAssistant(false);
});
