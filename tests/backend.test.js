// Apps Script 백엔드 테스트: 가짜 시트를 메모리에 만들어 backend/Code.js를 그대로 실행합니다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.js'), 'utf8');
const LEDGER_HEADER = ['ID', 'Date', 'UserEmail', 'Type', 'Category', 'Amount', 'Memo', 'UpdatedAt'];
const ledgerRow = (id, memo) => [id, '2026-12-30', 'me@example.com', 'expense', 'cat_1', 1000, memo, ''];

function createBackend() {
    const sheets = {
        Category: [
            ['Type', 'Value', 'Label'],
            ['expense', 'cat_1', '카페'],
            ['card_KR', 'c1', '신한|15'],
            ['card_KR', 'c2', '국민|말'],
            ['card_CN', 'c3', '신한|10'],
        ],
        Data_KR: [
            LEDGER_HEADER,
            ledgerRow('1', 'PAY:신한\nPAY:신한\nDISC:0\n'),
            ledgerRow('2', '밥\nPAY:신한카드\nDISC:0\n'),
            ledgerRow('3', '빵\nPAY:신한|x\nDISC:5\n메모'),
        ],
        Data_CN: [LEDGER_HEADER, ledgerRow('9', '면\nPAY:신한\nDISC:0\n')],
        Deposits: [Array(12).fill('h'), ['d1', ...Array(11).fill('')]],
        Dividends: [Array(7).fill('h'), ['v1', ...Array(6).fill('')]],
    };
    const state = { allowed: 'Me@example.com, wife@example.com', lockFree: true, lockLog: [] };
    const cache = {};

    const sheetApi = (rows) => ({
        getLastRow: () => rows.length,
        getLastColumn: () => rows[0].length,
        getDataRange: () => ({ getValues: () => rows.map((row) => [...row]) }),
        appendRow: (row) => rows.push(row),
        deleteRow: (index) => rows.splice(index - 1, 1),
        getRange: (row, column, height = 1, width = 1) => ({
            getValues: () =>
                rows.slice(row - 1, row - 1 + height).map((r) => r.slice(column - 1, column - 1 + width)),
            setValues: (values) =>
                values.forEach((r, i) => r.forEach((v, j) => (rows[row - 1 + i][column - 1 + j] = v))),
            setValue: (value) => (rows[row - 1][column - 1] = value),
            createTextFinder: (text) => {
                const finder = {
                    matchEntireCell: () => finder,
                    matchCase: () => finder,
                    findNext: () => {
                        for (let i = row - 1; i < row - 1 + height; i++) {
                            if (String(rows[i][column - 1]) === text) return { getRow: () => i + 1 };
                        }
                        return null;
                    },
                };
                return finder;
            },
        }),
    });

    const context = vm.createContext({
        SpreadsheetApp: {
            getActiveSpreadsheet: () => ({
                getSheetByName: (name) => (sheets[name] ? sheetApi(sheets[name]) : null),
            }),
            flush: () => state.lockLog.push('flush'),
        },
        LockService: {
            getScriptLock: () => ({
                tryLock: () => {
                    state.lockLog.push('lock');
                    return state.lockFree;
                },
                releaseLock: () => state.lockLog.push('release'),
            }),
        },
        ContentService: {
            MimeType: { JSON: 'json' },
            createTextOutput: (text) => ({ setMimeType: () => text }),
        },
        PropertiesService: {
            getScriptProperties: () => ({
                getProperty: (key) => (key === 'ALLOWED_EMAILS' ? state.allowed : null),
            }),
        },
        CacheService: {
            getScriptCache: () => ({
                get: (key) => cache[key] || null,
                put: (key, value) => (cache[key] = value),
            }),
        },
        Session: { getScriptTimeZone: () => 'Asia/Seoul' },
        Utilities: {
            getUuid: () => 'new-uuid',
            DigestAlgorithm: { SHA_256: 1 },
            computeDigest: (_, text) => text,
            base64EncodeWebSafe: (text) => text,
        },
        // 테스트에서는 토큰 자리에 이메일을 그대로 넣습니다. 'bad'는 위조된 토큰입니다.
        UrlFetchApp: {
            fetch: (_, options) => {
                const token = options.payload.id_token;
                const now = Math.floor(Date.now() / 1000);
                return {
                    getResponseCode: () => (token === 'bad' ? 400 : 200),
                    getContentText: () =>
                        JSON.stringify({
                            aud: vm.runInContext('GOOGLE_OAUTH_CLIENT_ID', context),
                            iss: 'accounts.google.com',
                            exp: now + 3000,
                            iat: now,
                            email: token,
                            email_verified: 'true',
                        }),
                };
            },
        },
    });
    vm.runInContext(SOURCE, context);

    const call = (payload) => {
        state.lockLog.length = 0;
        const body = JSON.stringify({ token: 'me@example.com', ...payload });
        return JSON.parse(context.doPost({ postData: { contents: body } }));
    };
    return { sheets, state, call };
}

test('허용된 계정만 접속할 수 있다', () => {
    const { state, call } = createBackend();
    assert.equal(call({ action: 'verify' }).status, 'success');
    assert.equal(call({ action: 'verify', token: 'WIFE@example.com' }).status, 'success');
    assert.match(call({ action: 'verify', token: 'other@example.com' }).message, /^Unauthorized/);
    assert.match(call({ action: 'sync', country: 'ALL', token: 'bad' }).message, /^Unauthorized/);

    state.allowed = 'wife@example.com';
    assert.match(call({ action: 'verify' }).message, /^Unauthorized/, '캐시된 계정도 즉시 차단');
    state.allowed = null;
    assert.match(call({ action: 'verify' }).message, /ALLOWED_EMAILS/, '설정이 없으면 모두 차단');
});

test('카테고리 이름을 바꿔도 ID가 유지된다', () => {
    const { sheets, call } = createBackend();
    const result = call({ action: 'update_category', catValue: 'cat_1', catType: 'expense', catLabel: '커피' });
    assert.equal(result.status, 'success');
    assert.deepEqual(sheets.Category[1], ['expense', 'cat_1', '커피']);
});

test('카드 이름을 바꾸면 같은 국가의 과거 내역만 함께 바뀐다', () => {
    const { sheets, call } = createBackend();
    call({ action: 'update_category', catValue: 'c1', catType: 'card_KR', catLabel: '신한플래티넘|20' });
    assert.equal(sheets.Category[2][2], '신한플래티넘|20');
    assert.deepEqual(
        sheets.Data_KR.slice(1).map((row) => row[6]),
        [
            'PAY:신한\nPAY:신한플래티넘\nDISC:0\n',
            '밥\nPAY:신한카드\nDISC:0\n',
            '빵\nPAY:신한플래티넘|x\nDISC:5\n메모',
        ]
    );
    assert.equal(sheets.Data_CN[1][6], '면\nPAY:신한\nDISC:0\n');
});

test('잘못된 카테고리 요청을 거부한다', () => {
    const { call } = createBackend();
    const isError = (payload) => assert.equal(call(payload).status, 'error');
    isError({ action: 'update_category', catValue: 'c1', catType: 'card_KR', catLabel: '국민|1' });
    isError({ action: 'update_category', catValue: 'none', catType: 'expense', catLabel: 'x' });
    isError({ action: 'add_category', catType: 'unknown', catLabel: 'x' });
});

test('자산 설정 항목을 추가할 수 있다', () => {
    const { call } = createBackend();
    for (const catType of ['asset_bank', 'asset_broker', 'asset_owner', 'asset_type', 'asset_tax']) {
        assert.equal(call({ action: 'add_category', catType, catLabel: '항목' }).status, 'success', catType);
    }
});

test('쓰기 요청은 잠금을 사용하고 오류가 나도 해제한다', () => {
    const { sheets, state, call } = createBackend();
    call({ action: 'create', country: 'KR' });
    assert.deepEqual(state.lockLog, ['lock', 'flush', 'release']);
    call({ action: 'delete', country: 'KR', id: 'none' });
    assert.deepEqual(state.lockLog, ['lock', 'flush', 'release']);
    call({ action: 'sync', country: 'ALL' });
    assert.deepEqual(state.lockLog, [], '읽기는 잠그지 않음');

    state.lockFree = false;
    const before = sheets.Data_KR.length;
    assert.equal(call({ action: 'create', country: 'KR' }).status, 'error');
    assert.equal(sheets.Data_KR.length, before, '잠금을 얻지 못하면 쓰지 않음');
});

test('내역을 추가·수정·삭제한다', () => {
    const { sheets, call } = createBackend();
    assert.equal(call({ action: 'create', country: 'KR', memo: '새 내역' }).id, 'new-uuid');
    call({ action: 'update', country: 'KR', id: 'new-uuid', memo: '수정' });
    assert.equal(sheets.Data_KR.at(-1)[6], '수정');
    call({ action: 'delete', country: 'KR', id: 'new-uuid' });
    assert.ok(!sheets.Data_KR.some((row) => row[0] === 'new-uuid'));
});

test('없는 예적금·배당은 수정·삭제할 수 없다', () => {
    const { call } = createBackend();
    for (const [kind, id] of [['deposit', 'd1'], ['dividend', 'v1']]) {
        assert.equal(call({ action: `update_${kind}`, id: 'none' }).status, 'error');
        assert.equal(call({ action: `delete_${kind}`, id: 'none' }).status, 'error');
        assert.equal(call({ action: `update_${kind}`, id }).status, 'success');
        assert.equal(call({ action: `delete_${kind}`, id }).status, 'success');
    }
});
