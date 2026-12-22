// 브라우저에 이미 동기화된 자료만 이용하는 간단한 가족 데이터 도우미입니다.
const assistantMoney = (amount, country = 'KR') => {
    const value = Math.round(Number(amount) || 0);
    return country === 'CN'
        ? `¥${value.toLocaleString('zh-CN')}`
        : `${value.toLocaleString('ko-KR')}원`;
};

const assistantMonthKey = (date) => String(date || '').slice(0, 7);

const assistantGetLedger = (question) => {
    const country = typeof currentCountry === 'string' ? currentCountry : 'KR';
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
        const types = /수입/.test(question) && !/지출|소비/.test(question) ? ['income'] :
            /지출|소비/.test(question) && !/수입/.test(question) ? ['expense'] : ['income', 'expense'];
        return types.map((type) => {
            const current = sum(records.filter((record) => record.Type === type && assistantMonthKey(record.Date) === thisMonth));
            const previous = sum(records.filter((record) => record.Type === type && assistantMonthKey(record.Date) === lastMonth));
            const difference = current - previous;
            const label = type === 'income' ? '수입' : '지출';
            const change = difference > 0 ? `${assistantMoney(difference, country)} 늘었어요.` :
                difference < 0 ? `${assistantMoney(Math.abs(difference), country)} 줄었어요.` : '두 달이 같아요.';
            return `이번 달 ${label} ${assistantMoney(current, country)} · 지난달 ${assistantMoney(previous, country)} (${change})`;
        }).join('\n');
    }

    if (!/카테고리|분류/.test(question) && /수입.*(날|날짜|하루|1위|1등)|(?:가장|제일) .*수입.*많|수입.*(?:가장|제일) 많/.test(question)) {
        const dailyTotals = new Map();
        incomes.forEach((record) => dailyTotals.set(assistantMonthKey(record.Date) + '-' + String(record.Date).slice(8, 10),
            (dailyTotals.get(assistantMonthKey(record.Date) + '-' + String(record.Date).slice(8, 10)) || 0) + (Number(record.Amount) || 0)));
        const top = [...dailyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
        return top ? `${monthLabel} 수입이 가장 많았던 날은 ${Number(top[0].slice(-2))}일, ${assistantMoney(top[1], country)}입니다.` : `${monthLabel} 수입 기록이 아직 없습니다.`;
    }

    if (!/카테고리|분류/.test(question) && /지출.*(날|날짜|하루|1위|1등)|소비.*(날|날짜|1위|1등)|(?:가장|제일) .*많이 쓴 날/.test(question)) {
        const dailyTotals = new Map();
        expenses.forEach((record) => {
            const date = String(record.Date || '').slice(0, 10);
            dailyTotals.set(date, (dailyTotals.get(date) || 0) + (Number(record.Amount) || 0));
        });
        const top = [...dailyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
        return top ? `${monthLabel} 지출이 가장 많았던 날은 ${Number(top[0].slice(-2))}일, ${assistantMoney(top[1], country)}입니다.` : `${monthLabel} 지출 기록이 아직 없습니다.`;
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

    if (/카테고리|분류/.test(question) && /지출|소비|수입|많이|1위|큰/.test(question)) {
        const targetItems = /수입/.test(question) && !/지출|소비/.test(question) ? incomes : expenses;
        const totals = new Map();
        targetItems.forEach((record) => {
            const category = record.Category || '미분류';
            totals.set(category, (totals.get(category) || 0) + (Number(record.Amount) || 0));
        });
        const top = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
        if (!top) return `${monthLabel} ${targetItems === incomes ? '수입' : '지출'} 기록이 아직 없습니다.`;
        const label = window.allCategories?.find((category) => category.Value === top[0])?.Label || top[0];
        return `${monthLabel} ${targetItems === incomes ? '수입' : '지출'}이 가장 큰 카테고리는 “${label}”이며 ${assistantMoney(top[1], country)}입니다.`;
    }

    if (/가장 많이|최고|1위|제일 많이/.test(question) && /카테고리/.test(question)) {
        const totals = new Map();
        periodRecords.forEach((record) => {
            const category = record.Category || '미분류';
            totals.set(category, (totals.get(category) || 0) + (Number(record.Amount) || 0));
        });
        const top = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
        if (top) return `${monthLabel} 전체에서 기록액이 가장 큰 카테고리는 “${window.allCategories?.find((category) => category.Value === top[0])?.Label || top[0]}” (${assistantMoney(top[1], country)})입니다.`;
    }

    if (/남았|차액|순수입|수입에서 지출|수입.*빼|수입.*지출.*차이/.test(question)) {
        return `${monthLabel} 수입에서 지출을 뺀 금액은 ${assistantMoney(sum(incomes) - sum(expenses), country)}입니다.`;
    }

    if (/몇 건|건수|기록.*몇/.test(question)) {
        return `${monthLabel} 기록은 수입 ${incomes.length}건, 지출 ${expenses.length}건입니다.`;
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
    const year = Number(question.match(/20\d{2}/)?.[0]) || now.getFullYear();
    const deposits = window.globalDeposits || [];
    const dividends = window.globalDividends || [];

    if (/종목|주식/.test(question) && /배당.*(많|1위|최고)|가장.*배당|배당.*종목/.test(question)) {
        const totals = new Map();
        dividends.filter((item) => String(item.Date || '').startsWith(String(year))).forEach((item) => {
            const stock = String(item.Stock || '종목 미상');
            totals.set(stock, (totals.get(stock) || 0) + (Number(item.Gross) || 0));
        });
        const top = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
        return top ? `${year}년 배당이 가장 많은 종목은 ${top[0]}이며 세전 합계 ${assistantMoney(top[1])}입니다.` : `${year}년 배당 기록이 없습니다.`;
    }

    if (/배당/.test(question)) {
        const yearDividends = dividends.filter((item) => String(item.Date || '').startsWith(String(year)));
        const gross = yearDividends.reduce((sum, item) => sum + (Number(item.Gross) || 0), 0);
        const net = yearDividends.reduce((sum, item) => sum + (Number(item.Net) || 0), 0);
        return `${year}년 등록된 배당은 세전 ${assistantMoney(gross)}, 세후 ${assistantMoney(net)}입니다. (${yearDividends.length}건)`;
    }

    if (/예적금.*(원금|총액)|원금.*합계|예치.*얼마/.test(question)) {
        const active = deposits.filter((item) => !['만기', '중도해지'].includes(item.상태));
        const principal = active.reduce((sum, item) => sum + (Number(item.원금) || 0), 0);
        return `현재 운용 중인 예적금 ${active.length}건의 원금 합계는 ${assistantMoney(principal)}입니다.`;
    }

    if (/배당.*(몇 번|몇회|횟수)|배당.*건수/.test(question)) {
        const yearDividends = dividends.filter((item) => String(item.Date || '').startsWith(String(year)));
        return `${year}년 배당은 ${yearDividends.length}회 기록되어 있습니다.`;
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
        if (/사용|이용|쓴/.test(question) && /이번 달|이번달|올해|금년/.test(question)) {
            const prefix = /올해|금년/.test(question)
                ? String(new Date().getFullYear())
                : assistantMonthKey(assistantToday());
            const usage = matches
                .filter((record) => String(record.Date || '').startsWith(prefix) && Number(record.Value) < 0)
                .reduce((sum, record) => sum + Math.abs(Number(record.Value) || 0), 0);
            return `${type.Name} ${/올해|금년/.test(question) ? '올해' : '이번 달'} 사용량은 ${usage}${type.Unit || ''}입니다.`;
        }
        const balance = matches.reduce((total, record) => total + (Number(record.Value) || 0), 0);
        const ownerBalances = new Map();
        matches.forEach((record) => {
            const person = String(record.Person || '').trim() || '가족 공용';
            ownerBalances.set(person, (ownerBalances.get(person) || 0) + (Number(record.Value) || 0));
        });
        const owners = [...ownerBalances.entries()].map(([person, value]) => `${person} ${value}${type.Unit || ''}`).join(' · ');
        return `${type.Name} 전체 잔여는 ${balance}${type.Unit || ''}입니다. ${owners}`;
    }
    const sortedMatches = [...matches].sort((a, b) => String(b.Date || '').localeCompare(String(a.Date || '')));
    if (/변화|추이|얼마나 바뀌|이전 기록/.test(question)) {
        const recentByPerson = new Map();
        sortedMatches.forEach((record) => {
            const person = String(record.Person || '').trim() || '가족 공용';
            if (!recentByPerson.has(person)) recentByPerson.set(person, []);
            if (recentByPerson.get(person).length < 2) recentByPerson.get(person).push(record);
        });
        return [...recentByPerson.entries()].map(([person, recent]) => {
            const latest = recent[0];
            const previous = recent[1];
            if (!previous) return `${person}: 최근 ${latest.Value}${type.Unit || ''} (${String(latest.Date || '').slice(0, 10)}, 비교 기록 없음)`;
            const delta = (Number(latest.Value) || 0) - (Number(previous.Value) || 0);
            return `${person}: ${delta > 0 ? '+' : ''}${delta}${type.Unit || ''} 변화 (${String(previous.Date || '').slice(0, 10)} → ${String(latest.Date || '').slice(0, 10)})`;
        }).join(' · ');
    }
    const latestByPerson = new Map();
    sortedMatches.forEach((record) => {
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
    const mode = window.currentAppMode === 'LIFE' ? 'LIFE' : window.currentAppMode === 'ASSETS' ? 'ASSETS' : (typeof currentCountry === 'string' ? currentCountry : 'KR');
    const answer = mode === 'LIFE'
        ? assistantGetLifeAnswer(cleaned)
        : mode === 'ASSETS'
          ? assistantGetAssetAnswer(cleaned)
          : assistantGetLedger(cleaned);
    if (answer) return answer;
    const hints = {
        KR: '이번 달 지출 합계, 지출이 가장 많았던 날, 지출 1위 카테고리처럼 물어봐 주세요.',
        CN: '이번 달 지출 합계, 지출이 가장 많았던 날, 수입과 지출 비교처럼 물어봐 주세요.',
        LIFE: '가족의 최근 몸무게와 변화, 골프 이용권 잔여 횟수와 사용량을 물어봐 주세요.',
        ASSETS: '가장 가까운 예적금 만기, 운용 중인 원금, 올해 배당금이나 금융소득을 물어봐 주세요.'
    };
    return `현재 모드의 자료에서 답을 찾지 못했어요. ${hints[mode] || hints.KR}`;
};

const assistantQuestionPools = {
    KR: [
        '이번 달 지출 합계가 얼마야?', '이번 달 지출 1위 카테고리는?', '이번 달 가장 많이 쓴 항목은?',
        '이번 달 지출이 가장 많았던 날은?', '이번 달 수입이 가장 많았던 날은?', '지난달보다 지출이 늘었어?',
        '이번 달 수입에서 지출을 빼면 얼마 남아?', '이번 달 기록은 몇 건이야?', '올해 수입 합계는 얼마야?'
    ],
    CN: [
        '이번 달 지출 합계가 얼마야?', '이번 달 지출 1위 카테고리는?', '이번 달 가장 많이 쓴 항목은?',
        '이번 달 지출이 가장 많았던 날은?', '이번 달 수입이 가장 많았던 날은?', '지난달보다 지출이 늘었어?',
        '이번 달 수입에서 지출을 빼면 얼마 남아?', '이번 달 기록은 몇 건이야?', '올해 지출 합계는 얼마야?'
    ],
    LIFE: [
        '가족의 최근 몸무게를 알려줘', '몸무게가 이전 기록에서 얼마나 변했어?', '최근 체중 기록을 보여줘',
        '골프 이용권 잔여 횟수는?', '이번 달 골프 이용권을 몇 회 사용했어?',
        '올해 골프 이용권을 몇 회 사용했어?', '생활기록 몸무게 변화 추이를 알려줘'
    ],
    ASSETS: [
        '가장 가까운 예적금 만기는 언제야?', '운용 중인 예적금 원금 합계는?', '올해 배당금은 얼마야?',
        '올해 배당이 가장 많은 종목은?', '올해 배당 기록은 몇 회야?', '올해 금융소득 참고치를 알려줘',
        '올해 누가 금융소득이 가장 많아?', '올해 만기되는 예적금이 있어?'
    ]
};

const assistantCurrentMode = () => window.currentAppMode === 'LIFE'
    ? 'LIFE'
    : window.currentAppMode === 'ASSETS'
      ? 'ASSETS'
      : (typeof currentCountry === 'string' && currentCountry === 'CN' ? 'CN' : 'KR');

window.refreshLocalAssistantMode = () => {
    const mode = assistantCurrentMode();
    const descriptions = {
        KR: '한국 가계부를 함께 살펴봐요',
        CN: '중국 가계부를 함께 살펴봐요',
        LIFE: '가족 생활기록을 살펴봐요',
        ASSETS: '예적금과 배당 내역을 살펴봐요'
    };
    const greetings = {
        KR: '한국 가계부 기록을 물어보세요. 수입·지출 흐름을 찾아볼게요.',
        CN: '중국 가계부 기록을 물어보세요. 위안화 수입·지출을 찾아볼게요.',
        LIFE: '가족 생활기록의 최근 값과 변화를 찾아볼게요.',
        ASSETS: '예적금 만기와 배당·금융소득 기록을 찾아볼게요.'
    };
    const description = document.getElementById('local-assistant-mode-description');
    const welcome = document.getElementById('local-assistant-welcome');
    const suggestions = document.getElementById('local-assistant-suggestions');
    const panel = document.getElementById('local-assistant-panel');
    if (description) description.textContent = descriptions[mode];
    if (welcome) welcome.textContent = greetings[mode];
    if (panel) panel.dataset.mode = mode.toLowerCase();
    if (!suggestions) return;
    const pool = [...assistantQuestionPools[mode]];
    for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    suggestions.replaceChildren(...pool.slice(0, 4).map((question) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = question;
        button.addEventListener('click', () => window.askLocalAssistant(question));
        return button;
    }));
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
    if (shouldOpen) window.refreshLocalAssistantMode();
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

const assistantLauncher = document.getElementById('local-assistant-launcher');
const assistantPositionKey = 'localAssistantLauncherPosition_v1';
let assistantDrag = null;
let assistantSuppressClick = false;

const clampAssistantLauncher = (left, top) => {
    const launcher = document.getElementById('local-assistant-launcher');
    if (!launcher) return null;
    const rect = launcher.getBoundingClientRect();
    const margin = 8;
    return {
        left: Math.max(margin, Math.min(Number(left) || margin, window.innerWidth - rect.width - margin)),
        top: Math.max(margin, Math.min(Number(top) || margin, window.innerHeight - rect.height - margin))
    };
};

const setAssistantLauncherPosition = (left, top, persist = false) => {
    const launcher = document.getElementById('local-assistant-launcher');
    if (!launcher) return;
    const position = clampAssistantLauncher(left, top);
    if (!position) return;
    launcher.style.left = `${position.left}px`;
    launcher.style.top = `${position.top}px`;
    launcher.style.right = 'auto';
    launcher.style.bottom = 'auto';
    if (persist) {
        try { localStorage.setItem(assistantPositionKey, JSON.stringify(position)); } catch (_) { /* 저장소 제한 환경은 기본 위치 사용 */ }
    }
};

try {
    const savedPosition = JSON.parse(localStorage.getItem(assistantPositionKey) || 'null');
    if (Number.isFinite(savedPosition?.left) && Number.isFinite(savedPosition?.top)) {
        requestAnimationFrame(() => setAssistantLauncherPosition(savedPosition.left, savedPosition.top));
    }
} catch (_) { /* 손상된 위치 값은 무시 */ }

assistantLauncher?.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = assistantLauncher.getBoundingClientRect();
    assistantDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top, moved: false };
    assistantLauncher.setPointerCapture?.(event.pointerId);
});
assistantLauncher?.addEventListener('pointermove', (event) => {
    if (!assistantDrag || event.pointerId !== assistantDrag.pointerId) return;
    const dx = event.clientX - assistantDrag.startX;
    const dy = event.clientY - assistantDrag.startY;
    if (!assistantDrag.moved && Math.hypot(dx, dy) < 6) return;
    assistantDrag.moved = true;
    event.preventDefault();
    assistantLauncher.classList.add('is-dragging');
    setAssistantLauncherPosition(assistantDrag.left + dx, assistantDrag.top + dy);
});
const finishAssistantDrag = (event) => {
    if (!assistantDrag || (event.pointerId !== undefined && event.pointerId !== assistantDrag.pointerId)) return;
    if (assistantDrag.moved) {
        const rect = assistantLauncher.getBoundingClientRect();
        setAssistantLauncherPosition(rect.left, rect.top, true);
        assistantSuppressClick = true;
        setTimeout(() => { assistantSuppressClick = false; }, 0);
    }
    assistantLauncher.classList.remove('is-dragging');
    assistantDrag = null;
};
assistantLauncher?.addEventListener('pointerup', finishAssistantDrag);
assistantLauncher?.addEventListener('pointercancel', finishAssistantDrag);
assistantLauncher?.addEventListener('click', (event) => {
    if (assistantSuppressClick) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
    }
    window.toggleLocalAssistant();
});
window.addEventListener('resize', () => {
    if (assistantLauncher?.style.left) {
        const rect = assistantLauncher.getBoundingClientRect();
        setAssistantLauncherPosition(rect.left, rect.top, true);
    }
});

document.getElementById('local-assistant-suggestions')?.addEventListener('click', (event) => {
    if (event.target.closest('button')) document.getElementById('local-assistant-input')?.blur();
});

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
