// 브라우저 안에서 실행되는 시나리오. 가짜 Google 로그인과 가짜 서버를 사용합니다.
(() => {
    const ME = 'me@example.com';
    const OTHER = 'other@example.com';
    const TRICKY = `O'Bank "A" <b>\\`;
    const results = [];
    const check = (name, passed, detail = '') => results.push({ name, passed: Boolean(passed), detail: String(detail) });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const el = (id) => document.getElementById(id);
    const isHidden = (id) => el(id).classList.contains('hidden');
    const ids = (records) => records.map((record) => record.ID).join();
    const memo = (name, pay = '현금', detail = '') => `${name}\nPAY:${pay}\nDISC:0\n${detail}`;
    const expense = (ID, Date, Category, Memo) => ({ ID, Date, Type: 'expense', Category, Amount: 1000, Memo });

    // ---------- 가짜 로그인 ----------
    let autoLogin = true;
    let promptCount = 0;
    const credential = (email = ME) => {
        const encode = (value) =>
            btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
        const now = Math.floor(Date.now() / 1000);
        return `${encode({ alg: 'none' })}.${encode({ email, iat: now, exp: now + 3600, nonce: Math.random() })}.x`;
    };
    const login = (email) => window.handleCredentialResponse({ credential: credential(email) });
    const expireToken = () => (window.googleAuthTokenExpiresAt = 0);
    window.google = {
        accounts: {
            id: {
                renderButton() {},
                cancel() {},
                prompt() {
                    promptCount++;
                    if (autoLogin) setTimeout(() => login(), 20);
                },
            },
        },
    };

    // ---------- 가짜 서버 ----------
    const db = {
        KR: [expense('k1', '2026-12-30', 'a', memo('커피'))],
        CN: [expense('c1', '2026-12-29', 'a', memo('면'))],
    };
    let categories = [
        { Type: 'expense', Value: 'a', Label: '카페' },
        { Type: 'asset_bank', Value: 'b1', Label: TRICKY },
    ];
    const deposits = [
        {
            ID: 'd1', 가입일: '2026-01-01', 만기일: '2027-06-01', 종류: '적금', 원금: 1, 이율: 1,
            과세여부: '일반', 세전이자: 1, 세후이자: 1, 명의자: '가', 은행: '없어진은행', 상태: '',
        },
    ];
    let sent = [];
    let serverDown = false;
    let rejectNext = 0;
    let hold = null;
    let nextId = 1;
    const sentActions = () => sent.filter((request) => request.action !== 'sync');
    const realFetch = window.fetch.bind(window);
    const reply = (body) => new Response(JSON.stringify(body));
    window.fetch = async (url, options) => {
        if (url !== GAS_URL) return reply({});
        const request = JSON.parse(options.body);
        sent.push(request);
        if (serverDown) throw new TypeError('network');
        if (rejectNext > 0 || jwt_decode(request.token).email === OTHER) {
            rejectNext--;
            return reply({ status: 'error', message: 'Unauthorized Access: 테스트' });
        }
        if (request.action === 'sync') {
            return reply({
                status: 'success', dataByCountry: db, categories, deposits, dividends: [], lifeRecords: [],
                lifeTypes: [{ ID: 't', Name: '몸무게', Kind: 'measurement', Unit: 'kg', Active: true }],
            });
        }
        if (hold) await hold;
        const id = `srv${nextId++}`;
        if (request.action === 'create') db[request.country].push(expense(id, request.date, request.category, request.memo));
        if (request.action === 'add_category') {
            categories = [...categories, { Type: request.catType, Value: id, Label: request.catLabel }];
        }
        if (request.action === 'delete_category') {
            categories = categories.filter((category) => category.Value !== request.catValue);
        }
        return reply({ status: 'success', id });
    };
    window.confirm = () => true;

    // ---------- 시나리오 ----------
    const scenarios = {
        async 정적검사() {
            const names = new Set();
            for (const source of document.querySelectorAll('*')) {
                for (const attribute of source.attributes) {
                    if (!/^on[a-z]+$/.test(attribute.name)) continue;
                    for (const [, name] of attribute.value.matchAll(/(?<![.\w\\])([A-Za-z_]\w*)\(/g)) names.add(name);
                }
            }
            names.delete('if');
            const missing = [...names].filter((name) => typeof window[name] !== 'function');
            check('화면의 모든 버튼이 실제 함수에 연결된다', names.size > 20 && !missing.length, missing);
            check(
                '외부 라이브러리가 고정 버전과 해시로 로드된다',
                window.FullCalendar && window.Chart && window.jwt_decode &&
                    [...document.querySelectorAll('script[src*="jsdelivr"]')].every(
                        (script) => script.integrity && /@\d+\.\d+\.\d+\//.test(script.src)
                    )
            );
        },

        async 로그인() {
            localStorage.setItem('ledgerCache_ALL', JSON.stringify({ dataByCountry: db, categories }));
            await login(OTHER);
            check(
                '다른 계정에는 저장된 가계부를 보여주지 않는다',
                isHidden('main-app') && el('login-error').textContent.includes('등록되지') && !globalData.length
            );
            serverDown = true;
            await login();
            check('서버 연결 실패를 안내한다', isHidden('main-app') && el('login-error').textContent.includes('연결'));
            serverDown = false;
            await login();
            await wait(50);
            check('허용된 계정은 데이터를 불러온다', !isHidden('main-app') && ids(globalData) === 'k1');
            switchAppMode('KR');
        },

        async 로그인갱신() {
            const fillForm = (name) => {
                openAddModal();
                el('input-date').value = '2026-12-31';
                el('input-amount').value = '3,000';
                el('input-item-name').value = name;
            };
            fillForm('점심');
            await wait(30);
            autoLogin = false;
            expireToken();
            sent = [];
            const saving = saveRecord();
            await wait(50);
            check('만료되면 입력창을 둔 채 로그인을 요청한다', !isHidden('reauth-modal') && !sent.length);
            cancelGoogleReauth();
            await saving;
            await wait(400);
            check(
                '갱신을 취소해도 입력 내용이 남는다',
                !isHidden('add-modal') && el('input-item-name').value === '점심' && !el('save-btn').disabled
            );

            const pending = postToGas({ action: 'noop' });
            await login(OTHER);
            check('다른 계정으로는 갱신할 수 없다', !isHidden('reauth-modal') && !isHidden('reauth-error'));
            await login();
            await pending;
            check('같은 계정으로 갱신된다', isHidden('reauth-modal'));
            await wait(200);

            autoLogin = true;
            expireToken();
            const promptsBefore = promptCount;
            await Promise.all([postToGas({ action: 'noop' }), postToGas({ action: 'noop' })]);
            check('동시 요청은 로그인을 한 번만 갱신한다', promptCount === promptsBefore + 1);
            await wait(200);

            sent = [];
            rejectNext = 1;
            const response = await postToGas({ action: 'noop' });
            check(
                '서버가 거부하면 새 토큰으로 한 번 재시도한다',
                (await response.json()).status === 'success' && sent.length === 2 && sent[0].token !== sent[1].token
            );
            await wait(200);
        },

        async 저장중국가전환() {
            let release;
            hold = new Promise((resolve) => (release = resolve));
            sent = [];
            const saving = saveRecord(); // 앞 시나리오에서 남은 입력을 저장합니다.
            await wait(50);
            switchCountry('CN');
            release();
            await saving;
            hold = null;
            const cached = JSON.parse(localStorage.getItem('ledgerCache_ALL')).dataByCountry;
            check('저장 요청은 한 번만 보낸다', sentActions().length === 1);
            check(
                '저장 중 국가를 바꿔도 내역이 섞이지 않는다',
                allCountryData.KR.length === 2 && ids(globalData) === 'c1' && cached.KR.length === 2 && ids(cached.CN) === 'c1'
            );
            check('국가별 중복 캐시를 만들지 않는다', !localStorage.getItem('ledgerCache_KR'));
            switchCountry('KR');
            check('돌아오면 저장한 내역이 보인다', globalData.length === 2);
            await wait(400);
        },

        async 이름변경() {
            switchCountry('KR');
            sent = [];
            openCategoryModal();
            prepareEditCategory('a', '카페', 'expense');
            el('new-cat-label').value = '커피';
            await submitEditCategory('a');
            check(
                '카테고리는 ID를 유지하고 이름만 바꾼다',
                sentActions().length === 1 && sent[0].action === 'update_category' && sent[0].catValue === 'a'
            );
            closeCategoryModal();
            await wait(200);
        },

        async 특수문자이름() {
            globalCards = [{ Type: 'card_KR', Value: 'card1', Label: `${TRICKY}|15` }];
            globalCategories = [{ Type: 'expense', Value: 'q', Label: TRICKY }, ...globalCategories];
            currentDisplayDate = new Date(2026, 11, 1);
            globalData = [expense('q1', '2026-12-30', 'q', memo('따옴표', TRICKY))];

            openCardModal();
            el('card-list-container').querySelector('button').click();
            check('카드 수정 버튼이 이름을 그대로 전달한다', el('new-card-label').value === TRICKY);
            closeCardModal();
            await wait(400);

            openCategoryModal();
            [...el('category-list-container').children]
                .find((item) => item.dataset.id === 'q')
                .querySelector('button')
                .click();
            check('카테고리 수정 버튼이 이름을 그대로 전달한다', el('new-cat-label').value === TRICKY);
            check(
                '카테고리 관리에 자산 항목이 나오지 않는다',
                [...el('category-list-container').children].every((item) => item.dataset.id !== 'b1')
            );
            closeCategoryModal();
            await wait(200);

            renderCategoryDropdown('expense');
            check('카테고리 선택지에 이름이 그대로 보인다', [...el('input-category').options].some((o) => o.text === TRICKY));

            switchTab('stats', '통계', el('nav-btn-stats'));
            setChartMode('cards');
            el('card-stats-container').querySelector('[onclick*="openCardDetailModal"]').click();
            check(
                '카드 통계에서 상세 내역이 열린다',
                !isHidden('card-detail-modal') && el('card-detail-title').textContent.startsWith(TRICKY)
            );
            const orderBefore = listSortOrder;
            el('card-detail-list-container').querySelector('button').click();
            check('카드 상세의 정렬 버튼이 동작한다', listSortOrder !== orderBefore);
            closeCardDetailModal();
            openCategoryDetailModal(TRICKY, 'expense', '2026-12');
            el('weekly-list-container').querySelector('button').click();
            check('카테고리 상세의 정렬 버튼이 동작한다', listSortOrder === orderBefore);
            closeWeeklyModal();
            await wait(400);
            await loadDailyRecords(true);
        },

        async 자산() {
            switchCountry('ASSETS');
            switchTab('assets-settings', '자산설정', el('nav-btn-settings'));
            document.querySelector('[onclick*="asset_bank"]').click();
            const list = el('asset-config-list-container');
            check('자산 설정이 열린다', !isHidden('asset-config-modal') && list.textContent.includes(TRICKY));
            el('new-asset-config-label').value = '새은행';
            await addAssetConfig();
            check('자산 항목을 추가한다', list.children.length === 2);
            for (let i = 0; i < 50 && !window.assetConfigSortable; i++) await wait(100);
            check('순서 변경 라이브러리가 해시 검사를 통과한다', window.assetConfigSortable);
            list.querySelector('[data-id="b1"] button').click();
            await wait(150);
            check('자산 항목을 삭제한다', list.children.length === 1);
            closeAssetConfigModal();
            await wait(200);

            openDepositModal('d1');
            sent = [];
            await saveDeposit();
            await wait(400);
            check('목록에서 지운 은행도 기존 예적금에 유지된다', sentActions()[0]?.bank === '없어진은행');
        },

        async 배당아이콘() {
            const saved = window.globalDividends;
            const names = ['삼성전자', '삼성전자우', 'SK 하이닉스', 'CJ대한통운', '카카오뱅크', '금호석유화학우', '퀄컴', '한진칼우', '신세계', '호텔신라', '카카오', 'SK텔레콤', TRICKY];
            window.globalDividends = names.map((Stock, i) => ({ ID: 'v' + i, Date: '2027-05-' + (28 - i), Owner: '가', Broker: '증권', Stock, Gross: 1, Net: 1 }));
            el('dividend-year-select').innerHTML = '<option value="2027" selected></option>';
            renderDividendsList();
            const marks = [...el('dividends-list-container').querySelectorAll('.dividend-company-mark')];
            const files = marks.map((mark) => (mark.getAttribute('src') || '').split('/').pop());
            check('주요 종목은 회사 로고를 쓴다', files.join() === 'samsung.svg,samsung.svg,skhynix.svg,cj.svg,kakaobank.svg,kumho.svg,qualcomm.svg,hanjinkal.svg,shinsegae.svg,shilla.svg,,,', files);
            for (let i = 0; i < 50 && !marks.slice(0, 10).every((mark) => mark.complete); i++) await wait(50);
            check('로고 파일이 모두 열린다', marks.slice(0, 10).every((mark) => mark.naturalWidth > 0));
            check('로고가 없는 종목은 글자로 표시한다', marks[10].textContent === 'K' && marks[11].textContent === 'SKT' && marks[12].textContent.length > 0);

            const received = (Date, Owner, Net) => ({ ID: Date, Date, Owner, Broker: '증권', Stock: '주식', Gross: Net * 2, Net });
            window.globalDividends = [received('2023-04-01', '가', 100), received('2026-05-01', '나', 2000), received('2026-12-31', '가', 3000), received('2027-01-01', '가', 50)];
            const list = el('dividends-list-container');
            const headings = () => [...list.querySelectorAll('.dividend-year-heading')].map((item) => item.textContent.replace(/\s+/g, ' ').trim());
            const rows = () => list.querySelectorAll('.dividend-company-mark').length;
            const pick = (year) => {
                el('dividend-year-select').value = String(year);
                renderDividendsList();
            };
            renderDividendsList();
            pick(2026);
            check('수령 내역은 모든 연도를 최신순으로 나눠 보여준다', rows() === 4 && headings().join('|') === '2027년 1건 세전 100원 세후 50원|2026년 2건 세전 10,000원 세후 5,000원|2023년 1건 세전 200원 세후 100원', headings());
            const summary = () => el('dividends-summary-container').textContent.replace(/\s+/g, ' ');
            check('위의 합계는 고른 연도만 더한다', summary().includes('세후 3,000원') && summary().includes('세후 2,000원') && !summary().includes('세후 50원'), summary());
            const amounts = [...list.querySelector('.text-right').children];
            check('항목의 세전과 세후는 같은 글자 모양이다', amounts.length === 2 && ['fontSize', 'fontWeight', 'color'].every((key) => getComputedStyle(amounts[0])[key] === getComputedStyle(amounts[1])[key]) && amounts[0].textContent === '세전100원' && amounts[1].textContent === '세후50원', amounts.map((item) => item.textContent));
            pick(2023);
            check('연도를 바꿔도 수령 내역은 그대로다', rows() === 4 && summary().includes('세후 100원') && !summary().includes('나'), summary());
            window.globalDividends = [];
            renderDividendsList();
            check('고른 연도의 기록이 모두 없어지면 올해로 돌아온다', el('dividend-year-select').value === String(new Date().getFullYear()));
            check('배당 기록이 없으면 안내를 표시한다', summary().includes('배당금이 없어요') && list.textContent.includes('내역이 없습니다'));
            window.globalDividends = saved;
            renderDividendsList();
        },

        async 금융소득통계() {
            const saved = [window.globalDeposits, window.globalDividends];
            const deposit = (명의자, 만기일, 세전이자, 상태 = '') => ({ ID: 명의자 + 만기일, 명의자, 만기일, 세전이자, 세후이자: 1, 은행: TRICKY, 종류: '예금', 상태 });
            const today = new Date(2027, 5, 20);
            window.globalDeposits = [
                deposit('가', '2027-03-10', 4000000), deposit('가', '2027-06-20', 1000000, '중도해지'), deposit('가', '2027-09-15', 9250000), deposit('가', '2028-06-01', 20000001), deposit('가', '2026-12-31', 3000000),
                deposit('나', '2027-04-01', 20000000), deposit('다', '2027-12-31', 21000000), deposit('', '2027-01-01', 5000),
            ];
            window.globalDividends = [{ ID: 'v1', Date: '2027-01-01', Owner: '가', Stock: '주식', Gross: 1000000, Net: 1 }];
            const select = el('combined-stats-year-select');
            const show = (year) => {
                select.innerHTML = `<option value="${year}" selected></option>`;
                renderCombinedAssetsStats(today);
            };
            const card = (owner) => [...document.querySelectorAll('.asset-income-card')].find((item) => item.querySelector('.truncate').textContent === owner);
            const text = (owner) => card(owner)?.textContent.replace(/\s+/g, ' ') || '';
            show(2027);
            check('2천만원까지 남은 금액을 보여준다', text('가').includes('475만원 더 받을 수 있어요') && text('가').includes('76%') && text('가').includes('여유 있음'), text('가'));
            check('받은 금액과 만기 예정을 나눈다', text('가').includes('받음 600만원') && text('가').includes('만기 예정 925만원') && text('가').includes('예적금 1,425만원 · 배당 100만원'), text('가'));
            const widths = [...card('가').querySelectorAll('[data-income]')].slice(0, 2).map((bar) => Math.round(parseFloat(bar.style.width)));
            check('막대 길이가 금액과 맞는다', widths.join() === '27,42', widths);
            check('다음 만기를 특수문자까지 그대로 보여준다', text('가').includes('다음 9/15') && text('가').includes(TRICKY), text('가'));
            check('정확히 2천만원이면 초과가 아니다', text('나').includes('기준에 가까움') && text('나').includes('0만원 더 받을') && text('나').includes('100%'), text('나'));
            check('예정 이자로 기준을 넘으면 미리 알린다', text('다').includes('기준 초과') && text('다').includes('100만원 초과할 예정이에요'), text('다'));
            const rows = (owner) => [...card(owner).querySelectorAll('[data-income-year]')].map((row) => row.textContent.replace(/\s+/g, ' ').trim());
            check('아래에는 바로 전 해만 보여준다', rows('가').length === 1 && rows('가')[0].startsWith('2026') && rows('가')[0].includes('합계 300만원'), rows('가'));
            check('전 해 기록이 없으면 줄을 만들지 않는다', rows('나').length === 0);
            check('명의자가 없는 기록도 집계한다', text('미상').includes('1% 미만') && text('미상').includes('5,000원'), text('미상'));
            card('미상').click();
            check('카드를 누르면 상세 내역이 열린다', !isHidden('combined-owner-detail-modal') && el('combined-owner-detail-list-container').children.length === 1);
            closeCombinedOwnerDetail();
            show(2026);
            check('지난 연도에는 그 뒤의 연도와 사람이 나오지 않는다', text('가').includes('1,700만원 남기고 마쳤어요') && rows('가').length === 0 && !card('나'), text('가'));
            show(2028);
            check('전 해가 기준에 가까우면 합계를 보여준다', rows('나').join().includes('합계 2,000만원') && rows('다').join().includes('초과 100만원'), rows('나'));
            window.globalDeposits = [];
            window.globalDividends = [];
            show(2027);
            check('금융소득이 없으면 안내를 표시한다', el('combined-owner-limit-container').textContent.includes('데이터가 없습니다'));
            [window.globalDeposits, window.globalDividends] = saved;
            await wait(350);
        },

        async 생활기록() {
            switchAppMode('LIFE');
            let release;
            hold = new Promise((resolve) => (release = resolve));
            openLifeRecordModal();
            el('life-record-value').value = '71';
            await saveLifeRecord();
            await wait(300);
            el('life-record-list').querySelector('button').click();
            check('저장 중인 기록은 열리지 않는다', isHidden('life-record-modal'));
            release();
            hold = null;
            await wait(100);
            el('life-record-list').querySelector('button').click();
            check('저장된 기록은 바로 열린다', !isHidden('life-record-modal') && el('life-record-value').value === '71');
            closeLifeRecordModal();
            await wait(300);
        },

        async 생활추이() {
            const weight = (ID, Person, Date, Value) => ({ ID, TypeID: 't', Person, Date, Value });
            window.lifeRecords = [
                weight('w1', '남편', '2026-06-01', 75),
                weight('w2', '남편', '2026-09-01', 74),
                weight('w3', '아내', '2026-12-01', 55),
                weight('w4', '남편', '2026-12-10', 73),
                weight('w5', '아내', '2026-12-20', 54),
            ];
            switchTab('life-trends', '추이', el('nav-btn-sub'));
            const today = new Date(2026, 11, 31);
            const cards = () => [...el('life-trend-charts').querySelectorAll('.life-trend-card')].map((card) => card.textContent.replace(/\s+/g, ' '));
            const show = (kind, months) => {
                window.lifeTrendMonths[kind] = months;
                renderLifeTrend(today);
            };
            show('measurement', 0);
            check('추이는 사람마다 그래프를 따로 그린다', lifeTrendCharts.length === 2 && cards().length === 2, cards());
            const [husband, wife] = lifeTrendCharts;
            check(
                '각자의 추이는 본인의 첫 기록부터 시작한다',
                husband.scales.x.min === tickerDayNumber('2026-06-01') && wife.scales.x.min === tickerDayNumber('2026-12-01') &&
                    JSON.stringify(wife.data.datasets[1].data.map(({ y }) => y)) === '[55,54]'
            );
            check('추이의 눈금은 사람마다 다르고 기록을 모두 담는다', husband.scales.y.min >= 70 && husband.scales.y.min <= 73 && wife.scales.y.max <= 57 && wife.scales.y.max >= 55, [husband.scales.y.min, wife.scales.y.max]);
            check('추이 위에 현재 값과 변화를 적는다', cards()[0].includes('73kg') && cards()[0].includes('6/1보다 −2kg') && cards()[0].includes('최고 75'), cards()[0]);
            show('measurement', 1);
            check('기간을 고르면 그 기간의 기록만 쓴다', lifeTrendCharts[0].data.datasets[1].data.length === 1 && lifeTrendCharts[1].data.datasets[1].data.length === 2);
            window.lifeRecords = window.lifeRecords.filter((record) => record.ID !== 'w4');
            show('measurement', 1);
            check('기간에 기록이 없는 사람은 마지막 기록을 알려준다', lifeTrendCharts.length === 1 && cards()[0].includes('아내') && cards()[1].includes('74kg') && cards()[1].includes('2026/9/1 이후 기록이 없어요'), cards());
            el('life-trend-periods').querySelectorAll('button')[2].click();
            check('기간 버튼을 누르면 기간이 바뀐다', window.lifeTrendMonths.measurement === 6 && el('life-trend-periods').querySelector('[aria-pressed="true"]').textContent === '6개월');

            window.lifeTypes = [{ ID: 'g', Name: '골프 이용권', Kind: 'counter', Unit: '회', Active: true }];
            const use = (Date, Value, Person) => ({ ID: 'g' + Date, TypeID: 'g', Person, Date, Value });
            window.lifeRecords = [use('2026-06-01', 20, ''), use('2026-07-01', -1, '아내'), use('2026-11-10', -2, '남편'), use('2026-12-01', -1, '아내'), use('2026-12-20', -3, '남편')];
            show('counter', 3);
            const usage = () => JSON.stringify(lifeTrendCharts[0].data.datasets.map(({ label, data }) => [label, data]));
            check('이용권은 사람별 월 사용량을 표시한다', usage() === JSON.stringify([['아내', [0, 0, 1]], ['남편', [0, 2, 3]]]), usage());
            check('이용권의 남은 횟수와 남은 기간을 표시한다', cards()[0].includes('13회') && cards()[0].includes('약 28주'), cards()[0]);
            show('counter', 0);
            check('이용권 전체 기간은 첫 사용한 달부터 표시한다', lifeTrendCharts[0].data.labels.join() === '26/7,26/8,26/9,26/10,26/11,26/12', lifeTrendCharts[0].data.labels);
            window.lifeRecords = [];
            renderLifeTrend(today);
            check('기록이 없으면 안내를 표시한다', !lifeTrendCharts.length && cards()[0].includes('아직 없습니다') && isHidden('life-trend-periods'));
            window.lifeTrendMonths = { measurement: 6, counter: 6 };
        },

        async 검색과자동완성() {
            switchCountry('KR');
            globalCategories.push({ Type: 'expense', Value: 'old', Label: '간식' });
            globalData = [
                expense('1', '2026-12-30', 'a', memo('커피', '신한', '회사 앞')),
                expense('2', '2026-01-05', 'old', memo('커피')),
            ];
            const count = (keyword) => {
                renderDailyList(globalData, keyword);
                return el('daily-list-container').querySelectorAll('.transaction-type-icon').length;
            };
            check('저장용 표시는 검색되지 않는다', ['0', 'pay', 'disc'].every((keyword) => count(keyword) === 0));
            check(
                '이름·카드·메모·카테고리로 검색한다',
                count('커피') === 2 && count('신한') === 1 && count('회사') === 1 && count('간식') === 1
            );
            const suggested = () => {
                showSuggestions('커피');
                return currentSuggestions[0][1].expense;
            };
            const newestFirst = suggested();
            globalData.reverse();
            check('자동완성은 최근 카테고리를 추천한다', newestFirst === 'a' && suggested() === 'a');
        },

        async 화면() {
            // ---------- 월간 리포트 색 ----------
            const reportColors = (mode, dark) => {
                document.documentElement.classList.toggle('dark-mode', dark);
                switchAppMode(mode);
                openMonthlyFamilyReport();
                const colors = [el('spending-ticker-label'), ...el('monthly-family-report').querySelectorAll('*')].map((node) => {
                    const style = getComputedStyle(node);
                    return [style.color, style.backgroundColor, style.borderTopColor].join();
                });
                closeMonthlyFamilyReport();
                return JSON.stringify(colors);
            };
            const wasDark = document.documentElement.classList.contains('dark-mode');
            for (const dark of [false, true]) {
                const expected = reportColors('KR', dark);
                const different = ['CN', 'LIFE', 'ASSETS'].filter((mode) => reportColors(mode, dark) !== expected);
                check(`월간 리포트 색이 모드와 관계없이 같다 (${dark ? '어두운' : '밝은'} 화면)`, expected.length > 1000 && !different.length, different);
            }
            // 전환 버튼의 글자와 바탕의 명암비 (4.5 이상이면 잘 읽힙니다)
            const luminance = (color) => {
                const [r, g, b] = color.match(/[\d.]+/g).map((value) => {
                    const channel = Number(value) / 255;
                    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
                });
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const toggleContrast = () => {
                const style = getComputedStyle(document.querySelector('.report-currency-toggle'));
                const [low, high] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
                return (high + 0.05) / (low + 0.05);
            };
            const savedRate = localStorage.getItem('cachedCnyRate');
            localStorage.setItem('cachedCnyRate', '190');
            openMonthlyFamilyReport();
            const contrasts = [toggleContrast()];
            toggleFamilyReportCnCurrency();
            contrasts.push(toggleContrast());
            toggleFamilyReportCnCurrency();
            closeMonthlyFamilyReport();
            if (savedRate === null) localStorage.removeItem('cachedCnyRate');
            else localStorage.setItem('cachedCnyRate', savedRate);
            check('어두운 화면에서 ¥/₩ 전환 버튼이 잘 보인다', contrasts.every((value) => value >= 4.5), contrasts);
            document.documentElement.classList.toggle('dark-mode', wasDark);
            switchAppMode('KR');

            // ---------- 전광판 ----------
            const has = (insights, part) => [...insights.pinned, ...insights.items].some((text) => text.includes(part));
            const show = (insights) => [...insights.pinned, ...insights.items].join(' | ');
            const entry = (Date, Amount, name, Type = 'expense', pay = '현금') => ({
                ID: Date + name, Date, Type, Category: 'a', Amount, Memo: memo(name, pay),
            });
            const savedLedger = globalData;
            currentCountry = 'KR';
            globalData = [
                entry('2026-10-12', 50000, '관리비'),
                entry('2026-11-03', 40000, '장보기'),
                entry('2026-11-13', 52000, '관리비'),
                entry('2026-11-20', 30000, TRICKY),
                entry('2026-12-02', 10000, TRICKY),
                entry('2026-12-10', 15000, '외식', 'expense', '카드'),
                entry('2026-12-01', 100000, '월급', 'income'),
                entry('2026-12-20', 99999, '미래 지출'),
            ];
            const ledger = getLedgerTickerInsights(new Date(2026, 11, 10));
            check('전광판: 같은 기간끼리 지출을 비교한다', ledger.trend === 'less' && has(ledger, '이번 달 지출 25,000원') && has(ledger, '15,000원</span> 덜 썼어요'), show(ledger));
            check('전광판: 매달 나가는 지출을 미리 알린다', has(ledger, '관리비 52,000원(12/13쯤)') && !has(ledger, '미래 지출'), show(ledger));
            check('전광판: 월말 예상에 지난달 남은 기간과 예정 지출을 쓴다', has(ledger, '지난달처럼 쓰면 이번 달은 약 176,999원') && has(ledger, '하루 4,619원까지'), show(ledger));
            check('전광판: 수입에서 남은 금액을 보여준다', has(ledger, '75,000원(75%)'), show(ledger));
            globalData = [entry('2026-12-10', 15000, '외식')];
            check('전광판: 비교할 지난달 지출이 없으면 경고색을 쓰지 않는다', getLedgerTickerInsights(new Date(2026, 11, 10)).trend === 'same');
            globalData = [];
            check('전광판: 내역이 없어도 안내가 나온다', show(getLedgerTickerInsights()).includes('아직 지출이 없어요'));
            globalData = savedLedger;

            const savedAssets = [globalDeposits, globalDividends];
            const deposit = (은행, 명의자, 원금, 이율, 만기일, 상태 = '') => ({ 은행, 명의자, 원금, 이율, 만기일, 상태, 종류: '예금', 세전이자: 1000, 세후이자: 846 });
            globalDeposits = [
                deposit('가은행', '나', 90000000, 2, '2026-12-20'),
                deposit('가은행', '나', 30000000, 4, '2027-05-01'),
                deposit('나은행', '너', 1000000, 3, '2026-12-01'),
                deposit('나은행', '너', 1000000, 9, '2026-12-25', '중도해지'),
            ];
            globalDividends = [
                { Date: '2025-11-01', Stock: '주식', Owner: '나', Gross: 1000, Net: 800 },
                { Date: '2026-11-01', Stock: '주식', Owner: '나', Gross: 2000, Net: 1600 },
            ];
            const assets = getAssetsTickerInsights(new Date(2026, 11, 10));
            check('전광판: 지난 만기와 다음 만기를 먼저 알린다', assets.pinned[0].includes('1건') && assets.pinned[1].includes('10일 남음'), show(assets));
            check('전광판: 만기 수령액과 평균 이율을 계산한다', has(assets, '90,000,846원') && has(assets, '연 2.50%'), show(assets));
            check('전광판: 예금자보호 한도를 넘으면 알린다', has(assets, '120,000,000원으로 예금자보호'), show(assets));
            check('전광판: 배당을 작년 같은 기간과 비교한다', has(assets, '800원 많아요'), show(assets));
            [globalDeposits, globalDividends] = savedAssets;

            const savedLife = [window.lifeTypes, window.lifeRecords];
            window.lifeTypes = [
                { ID: 'w', Name: '몸무게', Kind: 'measurement', Unit: 'kg', Active: true },
                { ID: 'g', Name: '골프', Kind: 'counter', Unit: '회', Active: true },
            ];
            const life = (TypeID, Date, Value, Person = '나') => ({ ID: TypeID + Date, TypeID, Date, Value, Person });
            window.lifeRecords = [
                life('w', '2026-08-01', 72), life('w', '2026-11-05', 70.5), life('w', '2026-12-09', 70),
                life('g', '2026-11-01', 10), life('g', '2026-11-10', -2), life('g', '2026-11-20', -2), life('g', '2026-12-08', -2),
            ];
            const lifeInsights = getLifeTickerInsights(new Date(2026, 11, 10));
            check('전광판: 몸무게의 최근·한 달·전체 변화를 보여준다', has(lifeInsights, '70kg (−0.5kg)') && has(lifeInsights, '35일 전보다 −0.5kg') && has(lifeInsights, '−2kg'), show(lifeInsights));
            check('전광판: 이용권 잔여와 마지막 사용을 보여준다', has(lifeInsights, '잔여 4회') && has(lifeInsights, '2일 전') && has(lifeInsights, '약 4주 뒤'), show(lifeInsights));
            [window.lifeTypes, window.lifeRecords] = savedLife;

            globalData = Array.from({ length: 5 }, (_, index) => entry(tickerDateKey(new Date()), 1000 + index, TRICKY));
            switchTab('daily', '내역', el('nav-btn-main'));
            updateSpendingTicker();
            const ticking = tickerAnimation;
            const first = el('spending-ticker-message').textContent;
            const second = el('spending-ticker-copy').textContent;
            updateSpendingTicker();
            check('전광판: 내용이 같으면 흐르던 위치를 유지한다', ticking && ticking === tickerAnimation);
            tickerAnimation.finish();
            await wait(100);
            check('전광판: 한 바퀴 돌면 다음 내용으로 넘어간다', first !== second && el('spending-ticker-message').textContent === second, first);
            check('전광판: 특수문자가 든 항목명을 글자 그대로 보여준다', tickerMessages.some((text) => text.includes('&lt;b&gt;')));
            globalData = savedLedger;

            switchTab('monthly', '달력', el('nav-btn-sub'));
            await wait(400);
            check('달력이 표시된다', document.querySelectorAll('.fc-daygrid-day').length >= 28);
            const record = (ID, Date, Type, Amount) => ({ ID, Date, Type, Category: 'a', Amount, Memo: memo(ID) });
            globalData = [
                record('e1', '2026-12-03', 'expense', 600),
                record('e2', '2026-12-03', 'expense', 600),
                record('e3', '2026-12-05', 'expense', 1000),
                record('e4', '2026-12-07', 'expense', 500),
                record('e5', '2026-12-09', 'expense', 300),
                record('e6', '2026-11-30', 'expense', 9999),
                record('i1', '2026-12-05', 'income', 5000),
            ];
            const ranks = () =>
                [...document.querySelectorAll('#calendar .calendar-rank')]
                    .map((badge) => `${Number(badge.parentElement.dataset.rankDate.slice(8))}일 ${badge.title}`)
                    .join();
            calendar.gotoDate(new Date(2026, 11, 1));
            renderCalendarEvents();
            await wait(200);
            const december = '3일 지출 1위,5일 수입 1위,5일 지출 2위,7일 지출 3위';
            check('달력에 날짜별 합계 순위를 표시한다', ranks() === december, ranks());
            const levels = () =>
                [...document.querySelectorAll('#calendar [data-spend-level]')]
                    .filter((slot) => slot.dataset.spendLevel !== '0')
                    .map((slot) => `${Number(slot.dataset.rankDate.slice(8))}:${slot.dataset.spendLevel}`)
                    .join();
            check('지출이 많은 날일수록 농도 단계가 높다', levels() === '3:3,5:3,7:2,9:1', levels());
            const amounts = [0.55, 45.38, 187.55, 9999, 9999.9, 187000, 999999, 1250000, 99999999, 123456789, -15000];
            const shortAmounts = amounts.map(formatCalendarAmount).join();
            check(
                '달력 금액을 짧게 표시한다',
                shortAmounts === '0.55,45.4,188,9,999,1만,18.7만,100만,125만,1억,1.2억,-1.5만',
                shortAmounts
            );
            check('달력에 월급날 표시가 없다', !el('calendar').textContent.includes('💵'));
            const today = document.querySelector('#calendar .fc-daygrid-day[data-date="2026-12-05"]');
            today.classList.add('fc-day-today');
            const todayNumber = today.querySelector('.fc-daygrid-day-number').getBoundingClientRect();
            const todayRanks = today.querySelector('.calendar-ranks').getBoundingClientRect();
            const todayCell = today.querySelector('.fc-daygrid-day-frame').getBoundingClientRect();
            check(
                '오늘 날짜의 순위가 날짜와 떨어져 칸 오른쪽에 표시된다',
                todayRanks.width > 0 &&
                    todayRanks.left >= todayNumber.right &&
                    todayCell.right - todayRanks.right >= 0 &&
                    todayCell.right - todayRanks.right <= 5,
                `${todayNumber.right} / ${todayRanks.left}-${todayRanks.right} / ${todayCell.right}`
            );
            globalData = globalData.filter((item) => item.ID !== 'e3');
            renderCalendarEvents();
            await wait(200);
            check('내역이 바뀌면 달력 순위도 바뀐다', ranks() === '3일 지출 1위,5일 수입 1위,7일 지출 2위,9일 지출 3위', ranks());
            calendar.gotoDate(new Date(2026, 10, 1));
            await wait(200);
            check('달을 옮기면 그달의 순위를 표시한다', ranks() === '30일 지출 1위' && levels() === '30:3', ranks());
            for (const mode of ['expense', 'income', 'cumulative']) setChartMode(mode);
            switchTab('stats', '통계', el('nav-btn-stats'));
            check('통계 차트가 표시된다', Chart.getChart(el('mainChart')) && isHidden('category-stats-list'));

            // ---------- 누적추이와 월말 예상 ----------
            const beforeForecast = globalData;
            const paid = (Date, Amount, name) => ({ ID: Date + name, Date, Type: 'expense', Category: 'a', Amount, Memo: memo(name) });
            globalData = [
                // 석 달 모두 3일 관리비, 25일 학원비. 10월에만 큰 지출이 한 번 있음
                ...['2026-09', '2026-10', '2026-11'].flatMap((month) => [paid(`${month}-03`, 300000, '관리비'), paid(`${month}-25`, 200000, '학원'), paid(`${month}-15`, 10000, '장보기'), paid(`${month}-16`, 10000, '장보기')]),
                paid('2026-10-20', 5000000, '냉장고'),
                paid('2026-12-03', 300000, '관리비'),
            ];
            const forecastAt = (day) => forecastMonthExpense(new Date(2026, 11, day));
            check('월말 예상: 월초 관리비를 매일 쓰는 것으로 계산하지 않는다', Math.round(forecastAt(5).total) === 520000, forecastAt(5).total);
            check('월말 예상: 특정 날짜의 지출이 그 날짜에 반영된다', forecastAt(5).cumulative[31] - forecastAt(5).cumulative[14] > 219999 && forecastAt(5).cumulative[14] === 300000);
            globalData.push(paid('2026-12-28', 210000, '학원'));
            check('월말 예상: 미리 입력한 지출을 두 번 더하지 않는다', Math.round(forecastAt(5).total) === 530000, forecastAt(5).total);
            globalData = [paid('2026-12-02', 10000, '커피')];
            check('월말 예상: 지난 기록이 없으면 하루 평균을 쓴다', Math.round(forecastAt(10).total) === 31000 && forecastAt(10).months === 0);
            check('월말 예상: 말일에는 예상하지 않는다', forecastAt(31) === null);
            globalData = [paid('2026-01-10', 1000, '가'), paid('2026-01-31', 5000, '나'), paid('2026-02-01', 2000, '다')];
            currentDisplayDate = new Date(2026, 1, 1);
            setChartMode('cumulative');
            check('누적추이: 짧은 달에서도 지난달 총액이 줄지 않는다', Chart.getChart(el('mainChart')).data.datasets[1].data.at(-1) === 6000 && el('cumulative-summary').textContent.includes('6,000원'));
            toggleCumIncome(true);
            check('누적추이: 수입을 함께 표시한다', Chart.getChart(el('mainChart')).data.datasets.length === 4 && el('cumulative-note').textContent.includes('수입'));
            toggleCumIncome(false);
            globalData = beforeForecast;

            // ---------- 카드별 결제액 ----------
            const beforeCards = [globalData, globalCards];
            globalCards = [{ Label: '가카드|15' }, { Label: '나카드|말일' }, { Label: '안쓴카드|10' }];
            const payment = (Date, Amount, card, discount = 0) => ({ ID: Date + card, Date, Type: 'expense', Category: 'a', Amount, Memo: `결제\nPAY:${card}\nDISC:${discount}\n` });
            globalData = [
                payment('2026-11-15', 1, '가카드'), payment('2026-11-16', 1000, '가카드'), payment('2026-12-15', 2000, '가카드', 300),
                payment('2026-12-16', 40000, '가카드'), payment('2026-12-31', 5000, '나카드'), payment('2026-12-31', 700, '현금'),
            ];
            currentDisplayDate = new Date(2026, 11, 1);
            setCardStatMode('calendar');
            setChartMode('cards');
            const cardRows = () => [...el('card-stats-container').querySelectorAll('.category-stats-row')].map((row) => row.textContent.replace(/\s+/g, ' '));
            check('카드 탭: 1일~말일 합계와 할인을 표시한다', cardRows().length === 2 && cardRows()[0].includes('42,000원') && cardRows()[0].includes('할인 300원') && el('chart-total-amount').textContent.includes('47,000원'), cardRows());
            setCardStatMode('billing');
            check('카드 탭: 기준일로 기간을 나눈다', cardRows()[0].includes('나카드') && cardRows()[1].includes('3,000원') && cardRows()[1].includes('11/16~12/15'), cardRows());
            setCardStatMode('calendar');
            setChartMode('expense');
            check('카드 목록은 카드 탭에서만 보인다', isHidden('card-stats-container') && !isHidden('category-stats-list'));
            setChartMode('cards');
            setStatsPeriod('year');
            check('연간에는 카드 탭이 없다', isHidden('btn-tab-cards') && isHidden('card-stats-container'));
            setStatsPeriod('month');
            check('월별로 돌아오면 카드 탭이 다시 열린다', !isHidden('card-stats-container'));
            [globalData, globalCards] = beforeCards;

            // ---------- 카테고리별 통계 목록 ----------
            const savedCategories = globalCategories;
            globalCategories = [...Array(11)].map((_, index) => ({ Type: 'expense', Value: `v${index}`, Label: index === 1 ? TRICKY : `분류${index}` }));
            const spend = (index, Amount, Date = '2026-12-03') => ({ ID: `v${index}${Date}`, Date, Type: 'expense', Category: `v${index}`, Amount, Memo: memo(`항목${index}`) });
            globalData = [spend(0, 90000), spend(1, 500), ...[2, 3, 4, 5, 6, 7, 8, 9].map((index) => spend(index, 1000 * index)), spend(10, -2000), spend(0, 7000, '2026-02-03')];
            currentDisplayDate = new Date(2026, 11, 1);
            setChartMode('expense');
            const statRows = () => [...el('category-stats-list').querySelectorAll('.category-stats-row')];
            check('통계의 지출은 원형 그래프 대신 목록으로 표시한다', !Chart.getChart(el('mainChart')) && statRows().length === 8 && statRows()[0].textContent.includes('90,000원'), statRows().length);
            toggleCategoryList();
            const small = statRows().find((row) => row.textContent.includes(TRICKY));
            check('더 보기를 누르면 모든 카테고리가 나온다', statRows().length === 11 && small && small.textContent.includes('1% 미만'), statRows().length);
            globalData.push(spend(0, 9000000, '2026-10-03'), spend(1, 100, '2026-10-03'));
            currentDisplayDate = new Date(2026, 9, 1);
            renderChart();
            check('거의 전부를 차지해도 다른 항목이 있으면 99%로 표시한다', statRows()[0].textContent.includes('99%') && statRows().length === 2);
            globalData.splice(-2);
            currentDisplayDate = new Date(2026, 11, 1);
            renderChart();
            check('환불이 더 많은 카테고리도 금액이 나온다', statRows()[10].textContent.includes('-2,000원') && !statRows()[10].textContent.includes('%'));
            check('비중이 작은 줄도 높이가 같다', statRows().every((row) => row.offsetHeight >= 38 && row.offsetHeight === statRows()[0].offsetHeight), statRows().map((row) => row.offsetHeight));
            statRows().find((row) => row.textContent.includes(TRICKY)).click();
            check('작은 카테고리를 누르면 상세 내역이 열린다', !isHidden('weekly-modal') && el('weekly-list-container').textContent.includes('항목1') && el('weekly-modal').querySelector('h3').textContent.includes(TRICKY));
            closeWeeklyModal();
            toggleCategoryList();
            check('지난달 내역이 없으면 지난달 표시는 0원이고 눈금이 없다', statRows()[0].textContent.includes('11월 0원') && !statRows()[0].querySelector('.category-stats-marker'));
            globalData.push(spend(0, 45000, '2026-11-20'), spend(2, 180000, '2026-11-21'));
            const withPrevious = globalData;
            globalData = globalData.filter((item) => !(item.Category === 'v2' && item.Date.startsWith('2026-12')));
            renderChart();
            const marker = (row) => row.querySelector('.category-stats-marker')?.style.getPropertyValue('--position');
            check('지난달 금액과 위치를 함께 표시한다', statRows()[0].textContent.includes('11월 45,000원') && marker(statRows()[0]) === '25%' && statRows()[0].querySelector('.category-stats-fill').style.width === '50%', marker(statRows()[0]));
            check('지난달 총액을 표시한다', el('category-stats-list').textContent.includes('11월 총 225,000원'));
            if (!categoryListExpanded) toggleCategoryList();
            const onlyBefore = statRows().find((row) => row.textContent.includes('분류2'));
            check('지난달에만 있던 카테고리도 표시한다', onlyBefore?.textContent.includes('11월 180,000원') && marker(onlyBefore) === '100%');
            onlyBefore.click();
            check('지난달에만 있던 카테고리는 지난달 내역을 연다', el('weekly-date-range').innerText.includes('11월') && el('weekly-list-container').textContent.includes('항목2'), el('weekly-date-range').innerText);
            closeWeeklyModal();
            toggleCategoryList();
            globalData = withPrevious.slice(0, -2);
            window.statsYear = 2026;
            setStatsPeriod('year');
            window.statsYear = 2026;
            renderChart();
            check('연간 통계도 목록으로 합산한다', statRows()[0].textContent.includes('97,000원') && !el('category-stats-list').querySelector('.category-stats-marker'), statRows()[0].textContent);
            setStatsPeriod('month');
            globalCategories = savedCategories;
            openMonthlyFamilyReport();
            check('월간 리포트가 표시된다', el('family-report-content').children.length > 2);
            closeMonthlyFamilyReport();
        },
    };

    window.addEventListener('load', async () => {
        localStorage.clear();
        currentCountry = 'KR';
        for (const [name, run] of Object.entries(scenarios)) {
            try {
                await run();
            } catch (error) {
                check(`${name} 시나리오 실행`, false, error.stack);
            }
        }
        await realFetch('/result', { method: 'POST', body: JSON.stringify(results) });
    });
})();
