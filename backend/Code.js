const GOOGLE_OAUTH_CLIENT_ID = '423926198751-jor3vh0h0rn1d4l8jg2astfp253ktfqu.apps.googleusercontent.com';

// 접속을 허용할 이메일은 공개 코드 대신 스크립트 속성 ALLOWED_EMAILS에 쉼표로 구분해 저장합니다.
function getAllowedEmails() {
    const emails = String(PropertiesService.getScriptProperties().getProperty('ALLOWED_EMAILS') || '')
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean);
    if (!emails.length) throw new Error('스크립트 속성 ALLOWED_EMAILS를 설정해 주세요.');
    return emails;
}

// Google에서 ID 토큰을 검증한 뒤, 허용 계정의 이메일만 반환합니다.
function verifyGoogleToken(token) {
    if (typeof token !== 'string' || !token || token.length > 10000) return false;

    const allowedEmails = getAllowedEmails();
    const cache = CacheService.getScriptCache();
    const cacheKey = `google_id_${Utilities.base64EncodeWebSafe(
        Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)
    ).replace(/=+$/, '')}`;
    const cachedEmail = cache.get(cacheKey);
    if (cachedEmail) return allowedEmails.includes(cachedEmail) ? cachedEmail : false;

    try {
        const response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', {
            method: 'post',
            payload: { id_token: token },
            muteHttpExceptions: true,
        });
        if (response.getResponseCode() !== 200) return false;

        const claims = JSON.parse(response.getContentText());
        const now = Math.floor(Date.now() / 1000);
        const expiresAt = Number(claims.exp);
        const issuedAt = Number(claims.iat);
        const email = String(claims.email || '').trim().toLowerCase();
        const isVerifiedEmail = claims.email_verified === true || claims.email_verified === 'true';
        const validIssuer = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss);

        if (
            claims.aud !== GOOGLE_OAUTH_CLIENT_ID ||
            !validIssuer ||
            !Number.isFinite(expiresAt) || expiresAt <= now ||
            !Number.isFinite(issuedAt) || issuedAt > now + 300 ||
            !isVerifiedEmail ||
            !allowedEmails.includes(email)
        ) return false;

        cache.put(cacheKey, email, Math.min(3600, expiresAt - now));
        return email;
    } catch (e) {
        return false;
    }
}

// Apps Script 편집기에서 한 번 실행해 외부 요청 권한을 승인합니다.
function authorizeGoogleTokenVerification() {
    const response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', {
        method: 'post',
        payload: { id_token: 'scope-authorization-check' },
        muteHttpExceptions: true,
    });
    Logger.log(`외부 요청 권한 확인 완료 (HTTP ${response.getResponseCode()}; 예시 토큰은 의도적으로 거부됩니다).`);
}

function readLifeSheet(sheet) {
    if (!sheet || sheet.getLastRow() < 2) return [];

    const values = sheet.getDataRange().getValues();
    const headers = values[0].map((header) => String(header).trim());
    return values.slice(1).map((row) => {
        const record = {};
        headers.forEach((header, index) => {
            const value = row[index];
            if (value instanceof Date) {
                const format = header === 'UpdatedAt' ? "yyyy-MM-dd'T'HH:mm:ss" : 'yyyy-MM-dd';
                record[header] = Utilities.formatDate(value, Session.getScriptTimeZone(), format);
            } else {
                record[header] = value;
            }
        });
        return record;
    });
}

function getLifeSheetWithHeaders(ss, name, requiredHeaders) {
    const sheet = ss.getSheetByName(name);
    if (!sheet) throw new Error(`생활기록 시트 '${name}'을(를) 찾을 수 없습니다.`);

    const headers = sheet.getLastColumn() > 0
        ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim())
        : [];
    const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
    if (missingHeaders.length) {
        throw new Error(`${name} 시트의 헤더를 확인해 주세요: ${missingHeaders.join(', ')}`);
    }

    return { sheet, headers, columns: Object.fromEntries(headers.map((header, i) => [header, i])) };
}

// 전체 시트 내용을 메모리로 읽지 않고 지정 열에서 값이 있는 행을 찾습니다.
function findSheetRowByValue(sheet, column, value) {
    const lastRow = sheet.getLastRow();
    if (lastRow < 2 || value === null || value === undefined || value === '') return -1;
    const match = sheet
        .getRange(2, column, lastRow - 1, 1)
        .createTextFinder(String(value))
        .matchEntireCell(true)
        .matchCase(true)
        .findNext();
    return match ? match.getRow() : -1;
}

function getLifeTypeById(ss, typeId) {
    const typeSheet = ss.getSheetByName('LifeTypes');
    if (!typeSheet) throw new Error("생활기록 시트 'LifeTypes'을(를) 찾을 수 없습니다.");
    const types = readLifeSheet(typeSheet);
    return types.find((type) => String(type.ID) === String(typeId));
}

function handleLifeTypeAction(ss, action, payload) {
    const schema = getLifeSheetWithHeaders(ss, 'LifeTypes', ['ID', 'Name', 'Kind', 'Unit', 'Active']);
    const { sheet, columns } = schema;

    if (action === 'create_life_type') {
        const name = String(payload.name || '').trim();
        const kind = String(payload.kind || '').trim().toLowerCase();
        const unit = String(payload.unit || '').trim();
        if (!name || !unit) throw new Error('기록 종류 이름과 단위를 입력해 주세요.');
        if (!['measurement', 'counter'].includes(kind)) {
            throw new Error('기록 종류는 measurement 또는 counter여야 합니다.');
        }
        const duplicateName = readLifeSheet(sheet).some(
            (type) => String(type.Name).trim().toLowerCase() === name.toLowerCase()
        );
        if (duplicateName) throw new Error('이미 같은 이름의 기록 종류가 있습니다.');

        const id = Utilities.getUuid();
        const row = new Array(sheet.getLastColumn()).fill('');
        row[columns.ID] = id;
        row[columns.Name] = name;
        row[columns.Kind] = kind;
        row[columns.Unit] = unit;
        row[columns.Active] = true;
        sheet.appendRow(row);
        return { status: 'success', id };
    }

    const id = String(payload.id || '');
    const rowIndex = findSheetRowByValue(sheet, columns.ID + 1, id);
    if (rowIndex < 2) throw new Error('변경할 기록 종류를 찾을 수 없습니다.');

    if (action === 'update_life_type') {
        const row = sheet.getRange(rowIndex, 1, 1, sheet.getLastColumn()).getValues()[0];
        row[columns.Active] = payload.active === true || String(payload.active).toUpperCase() === 'TRUE';
        sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
        return { status: 'success', id };
    }

    throw new Error('지원하지 않는 기록 종류 요청입니다.');
}

function handleLifeRecordAction(ss, action, payload) {
    const schema = getLifeSheetWithHeaders(ss, 'LifeRecords', [
        'ID', 'TypeID', 'Date', 'Person', 'Value', 'Memo', 'UpdatedAt',
    ]);
    const { sheet, columns } = schema;

    if (action === 'create_life_record' || action === 'update_life_record') {
        const typeId = String(payload.typeId || '').trim();
        const date = String(payload.date || '').trim();
        const person = String(payload.person || '').trim();
        const value = Number(payload.value);
        const memo = String(payload.memo || '').trim();
        const type = typeId ? getLifeTypeById(ss, typeId) : null;

        if (!type) throw new Error('기록 종류를 확인할 수 없습니다.');
        if (!['measurement', 'counter'].includes(String(type.Kind).toLowerCase())) {
            throw new Error('기록 종류의 Kind는 measurement 또는 counter여야 합니다.');
        }
        const dateParts = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const parsedDate = dateParts
            ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3])))
            : null;
        if (
            !parsedDate ||
            parsedDate.getUTCFullYear() !== Number(dateParts[1]) ||
            parsedDate.getUTCMonth() !== Number(dateParts[2]) - 1 ||
            parsedDate.getUTCDate() !== Number(dateParts[3])
        ) {
            throw new Error('날짜를 확인해 주세요.');
        }
        if (payload.value === '' || payload.value === null || payload.value === undefined || !Number.isFinite(value)) {
            throw new Error('기록값을 확인해 주세요.');
        }
        if (
            String(type.Kind).toLowerCase() === 'counter' &&
            (!Number.isInteger(value) || value === 0)
        ) {
            throw new Error('횟수·수량 기록은 0이 아닌 정수로 입력해 주세요.');
        }
        if (
            action === 'create_life_record' &&
            !(type.Active === true || String(type.Active).toUpperCase() === 'TRUE' || type.Active === 1)
        ) {
            throw new Error('비활성화된 기록 종류입니다.');
        }

        if (action === 'create_life_record') {
            const id = Utilities.getUuid();
            const row = new Array(sheet.getLastColumn()).fill('');
            row[columns.ID] = id;
            row[columns.TypeID] = typeId;
            row[columns.Date] = date;
            row[columns.Person] = person;
            row[columns.Value] = value;
            row[columns.Memo] = memo;
            row[columns.UpdatedAt] = new Date();
            sheet.appendRow(row);
            return { status: 'success', id };
        }

        const id = String(payload.id || '');
        const rowIndex = findSheetRowByValue(sheet, columns.ID + 1, id);
        if (rowIndex < 2) throw new Error('수정할 생활기록을 찾을 수 없습니다.');

        const row = sheet.getRange(rowIndex, 1, 1, sheet.getLastColumn()).getValues()[0];
        row[columns.TypeID] = typeId;
        row[columns.Date] = date;
        row[columns.Person] = person;
        row[columns.Value] = value;
        row[columns.Memo] = memo;
        row[columns.UpdatedAt] = new Date();
        sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
        return { status: 'success', id };
    }

    if (action === 'delete_life_record') {
        const id = String(payload.id || '');
        const rowIndex = findSheetRowByValue(sheet, columns.ID + 1, id);
        if (rowIndex < 2) throw new Error('삭제할 생활기록을 찾을 수 없습니다.');
        sheet.deleteRow(rowIndex);
        return { status: 'success', id };
    }

    throw new Error('지원하지 않는 생활기록 요청입니다.');
}

const CATEGORY_TYPES = [
    'income', 'expense', 'card', 'card_KR', 'card_CN',
    'asset_bank', 'asset_broker', 'asset_owner', 'asset_type', 'asset_tax',
];

function readCategoryInput(payload) {
    const catType = String(payload.catType || '').trim();
    const catLabel = String(payload.catLabel || '').trim();
    if (!CATEGORY_TYPES.includes(catType) || !catLabel || catLabel.length > 100) {
        throw new Error('카테고리 정보를 확인해 주세요.');
    }
    return { catType, catLabel };
}

// 거래 메모의 결제수단 줄(PAY:카드명)만 새 카드 이름으로 바꿉니다.
function renameCardInMemo(memo, oldName, newName) {
    return String(memo)
        .split('\n')
        .map((line, index) => {
            if (index === 0 || !line.startsWith('PAY:')) return line;
            const parts = line.substring(4).split('|');
            if (parts[0] !== oldName) return line;
            parts[0] = newName;
            return 'PAY:' + parts.join('|');
        })
        .join('\n');
}

function renameCardInLedger(ss, country, oldName, newName) {
    const sheet = ss.getSheetByName('Data_' + country);
    if (!sheet || sheet.getLastRow() < 2) return;

    const memoColumn = 7;
    const memos = sheet.getRange(2, memoColumn, sheet.getLastRow() - 1, 1).getValues();
    let run = [];
    // 바뀐 행만 연속 구간으로 묶어 저장해 다른 행은 건드리지 않습니다.
    const writeRun = (endIndex) => {
        if (run.length) sheet.getRange(endIndex - run.length + 2, memoColumn, run.length, 1).setValues(run);
        run = [];
    };
    memos.forEach(([memo], index) => {
        const renamed = renameCardInMemo(memo, oldName, newName);
        if (renamed !== String(memo)) run.push([renamed]);
        else writeRun(index);
    });
    writeRun(memos.length);
}

// 거래가 참조하는 Value(ID)는 유지하고 종류와 이름만 수정합니다.
function updateCategory(ss, payload) {
    const sheet = ss.getSheetByName('Category');
    const { catType, catLabel } = readCategoryInput(payload);
    const rowIndex = findSheetRowByValue(sheet, 2, payload.catValue);
    if (rowIndex < 2) throw new Error('수정할 항목을 찾을 수 없습니다.');

    const [oldType, , oldLabel] = sheet.getRange(rowIndex, 1, 1, 3).getValues()[0];
    const isCard = (type) => String(type).startsWith('card');
    if (isCard(oldType) !== isCard(catType)) throw new Error('카드와 카테고리는 서로 바꿀 수 없습니다.');

    if (isCard(catType)) {
        const cardCountry = (type) => (type === 'card_CN' ? 'CN' : 'KR');
        const country = cardCountry(catType);
        if (cardCountry(oldType) !== country) throw new Error('카드의 국가는 바꿀 수 없습니다.');

        const oldName = String(oldLabel).split('|')[0];
        const newName = catLabel.split('|')[0];
        if (oldName !== newName) {
            const duplicate = sheet.getDataRange().getValues().slice(1).some(
                ([type, value, label]) =>
                    String(value) !== String(payload.catValue) &&
                    isCard(type) &&
                    cardCountry(type) === country &&
                    String(label).split('|')[0] === newName
            );
            if (duplicate) throw new Error('이미 같은 이름의 카드가 있습니다.');
            // 중간에 실패해도 다시 시도할 수 있도록 카드 이름은 마지막에 바꿉니다.
            renameCardInLedger(ss, country, oldName, newName);
        }
    }

    sheet.getRange(rowIndex, 1).setValue(catType);
    sheet.getRange(rowIndex, 3).setValue(catLabel);
}

function readCountryLedgerData(ss, country) {
    const dataSheet = ss.getSheetByName('Data_' + country);
    if (!dataSheet) return [];

    const dataValues = dataSheet.getDataRange().getValues();
    if (dataValues.length <= 1) return [];

    const headers = dataValues[0];
    const jsonData = dataValues.slice(1).map((row) => {
        const record = {};
        headers.forEach((header, index) => {
            if (row[index] instanceof Date) {
                record[header] = Utilities.formatDate(
                    row[index],
                    Session.getScriptTimeZone(),
                    'yyyy-MM-dd'
                );
            } else {
                record[header] = row[index];
            }
        });
        return record;
    });
    jsonData.sort((a, b) => new Date(b.Date) - new Date(a.Date));
    return jsonData;
}

function doGet(e) {
    try {
        // 🛡️ 보안 검문소: 토큰이 없거나 가짜면 즉시 쫓아냄
        const token = e.parameter.token;
        const verifiedEmail = verifyGoogleToken(token);
        if (!verifiedEmail) {
            throw new Error('Unauthorized Access: 유효하지 않은 접근입니다.');
        }

        const country = e.parameter.country || 'KR';
        if (!['KR', 'CN', 'ALL'].includes(country)) {
            throw new Error('지원하지 않는 가계부 국가입니다.');
        }
        const ss = SpreadsheetApp.getActiveSpreadsheet();

        // 초기 동기화에서는 한국·중국 내역을 함께 읽고, 기존 호출은 요청 국가만 읽습니다.
        const countries = country === 'ALL' ? ['KR', 'CN'] : [country];
        const dataByCountry = {};
        countries.forEach((dataCountry) => {
            dataByCountry[dataCountry] = readCountryLedgerData(ss, dataCountry);
        });
        const jsonData = dataByCountry[country] || [];

        // 2. 카테고리는 항상 공통 Category 시트에서 가져오기
        const catSheet = ss.getSheetByName('Category');
        let catData = [];
        if (catSheet) {
            const catValues = catSheet.getDataRange().getValues();
            if (catValues.length > 1) {
                const catHeaders = catValues[0];
                catData = catValues.slice(1).map((row) => {
                    let obj = {};
                    catHeaders.forEach((h, i) => (obj[h] = row[i]));
                    return obj;
                });
            }
        }

        // 💡 3. [신규] 예적금(Deposits) 데이터 가져오기 (기존 로직과 완전히 분리)
        const depositSheet = ss.getSheetByName('Deposits');
        let depositData = [];
        if (depositSheet) {
            const depValues = depositSheet.getDataRange().getValues();
            if (depValues.length > 1) {
                const headers = depValues[0];
                const rows = depValues.slice(1);
                depositData = rows.map((row) => {
                    let obj = {};
                    headers.forEach((header, index) => {
                        if (row[index] instanceof Date)
                            obj[header] = Utilities.formatDate(
                                row[index],
                                Session.getScriptTimeZone(),
                                'yyyy-MM-dd'
                            );
                        else obj[header] = row[index];
                    });
                    return obj;
                });
                // 예적금은 가입일 최신순으로 기본 정렬하여 내려보냅니다.
                depositData.sort((a, b) => new Date(b.가입일) - new Date(a.가입일));
            }
        }

        // 👇 4. [신규] 배당금(Dividends) 데이터 가져오기
        const divSheet = ss.getSheetByName('Dividends');
        let divData = [];
        if (divSheet) {
            const divValues = divSheet.getDataRange().getValues();
            if (divValues.length > 1) {
                const headers = divValues[0];
                const rows = divValues.slice(1);
                divData = rows.map((row) => {
                    let obj = {};
                    headers.forEach((header, index) => {
                        if (row[index] instanceof Date)
                            obj[header] = Utilities.formatDate(
                                row[index],
                                Session.getScriptTimeZone(),
                                'yyyy-MM-dd'
                            );
                        else obj[header] = row[index];
                    });
                    return obj;
                });
                // 최신 날짜순 정렬
                divData.sort((a, b) => new Date(b.Date) - new Date(a.Date));
            }
        }

        // 5. 생활기록 데이터는 전용 시트에서 가져옵니다. 시트가 아직 없으면 빈 목록으로 응답합니다.
        const lifeTypes = readLifeSheet(ss.getSheetByName('LifeTypes'));
        const lifeRecords = readLifeSheet(ss.getSheetByName('LifeRecords'));
        lifeRecords.sort((a, b) => String(b.Date || '').localeCompare(String(a.Date || '')));

        // 응답 JSON에 deposits 항목을 추가해서 리턴합니다.
        const response = {
            status: 'success',
            data: jsonData,
            categories: catData,
            deposits: depositData,
            dividends: divData,
            lifeTypes: lifeTypes,
            lifeRecords: lifeRecords,
        };
        if (country === 'ALL') response.dataByCountry = dataByCountry;

        return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(
            ContentService.MimeType.JSON
        );
    } catch (error) {
        return ContentService.createTextOutput(
            JSON.stringify({ status: 'error', message: error.message })
        ).setMimeType(ContentService.MimeType.JSON);
    }
}

function doPost(e) {
    let writeLock = null;
    try {
        const payload = JSON.parse(e.postData.contents);

        // 🛡️ 보안 검문소: 토큰이 없거나 가짜면 즉시 쫓아냄
        const token = payload.token;
        const verifiedEmail = verifyGoogleToken(token);
        if (!verifiedEmail) {
            throw new Error('Unauthorized Access: 유효하지 않은 접근입니다.');
        }

        const action = payload.action || 'create';
        // 로그인 화면에서 허용된 계정인지 확인할 때 사용합니다. 시트는 읽지 않습니다.
        if (action === 'verify') {
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }
        const country = payload.country || 'KR';
        const ss = SpreadsheetApp.getActiveSpreadsheet();

        // 행을 찾은 뒤 쓰는 사이에 다른 요청이 행을 옮기지 못하도록 쓰기 요청은 한 번에 하나씩 처리합니다.
        if (action !== 'sync') {
            const lock = LockService.getScriptLock();
            if (!lock.tryLock(20000)) {
                throw new Error('다른 저장 작업이 진행 중입니다. 잠시 후 다시 시도해 주세요.');
            }
            writeLock = lock;
        }

        // 생활기록 CRUD는 가계부 국가별 데이터와 분리된 전용 시트에서 처리합니다.
        if (action === 'create_life_type' || action === 'update_life_type') {
            const result = handleLifeTypeAction(ss, action, payload);
            return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
                ContentService.MimeType.JSON
            );
        }

        if (
            action === 'create_life_record' ||
            action === 'update_life_record' ||
            action === 'delete_life_record'
        ) {
            const result = handleLifeRecordAction(ss, action, payload);
            return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
                ContentService.MimeType.JSON
            );
        }

        // 새 클라이언트는 토큰을 URL에 노출하지 않도록 POST 본문으로 전체 데이터를 요청합니다.
        if (action === 'sync') {
            return doGet({ parameter: { token, country: country || 'ALL' } });
        }

        // 1. 카테고리 추가/삭제 (항상 공통 Category 시트)
        if (
            action === 'add_category' ||
            action === 'update_category' ||
            action === 'delete_category'
        ) {
            const catSheet = ss.getSheetByName('Category');
            if (action === 'update_category') {
                updateCategory(ss, payload);
            } else if (action === 'add_category') {
                const { catType, catLabel } = readCategoryInput(payload);
                const value = 'cat_' + new Date().getTime();
                catSheet.appendRow([catType, value, catLabel]);
            } else {
                const rowIndex = findSheetRowByValue(catSheet, 2, payload.catValue);
                if (rowIndex >= 2) catSheet.deleteRow(rowIndex);
            }
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }

        // 💡 2. [신규] 예적금(Deposits) 전용 CRUD 로직
        if (
            action === 'create_deposit' ||
            action === 'update_deposit' ||
            action === 'delete_deposit'
        ) {
            const depSheet = ss.getSheetByName('Deposits');

            if (action === 'create_deposit') {
                const id = Utilities.getUuid();
                depSheet.appendRow([
                    id,
                    payload.startDate, // B: 가입일
                    payload.endDate, // C: 만기일
                    payload.depType, // D: 종류
                    payload.principal, // E: 원금
                    payload.rate, // F: 이율
                    payload.taxType, // G: 과세여부 (복구됨!)
                    payload.preTax, // H: 세전이자
                    payload.postTax, // I: 세후이자
                    payload.owner, // J: 명의자
                    payload.bank, // K: 은행
                    payload.status || '', // L: 상태
                ]);
                return ContentService.createTextOutput(
                    JSON.stringify({ status: 'success', id })
                ).setMimeType(ContentService.MimeType.JSON);
            }

            const rowIndex = findSheetRowByValue(depSheet, 1, payload.id);
            if (rowIndex < 2) throw new Error('대상 예적금을 찾을 수 없습니다.');

            if (rowIndex > -1) {
                if (action === 'delete_deposit') {
                    depSheet.deleteRow(rowIndex);
                    return ContentService.createTextOutput(
                        JSON.stringify({ status: 'success' })
                    ).setMimeType(ContentService.MimeType.JSON);
                }

                if (action === 'update_deposit') {
                    var rowValues = depSheet
                        .getRange(rowIndex, 1, 1, depSheet.getLastColumn())
                        .getValues()[0];

                    rowValues[1] = payload.startDate;
                    rowValues[2] = payload.endDate;
                    rowValues[3] = payload.depType;
                    rowValues[4] = payload.principal;
                    rowValues[5] = payload.rate;
                    rowValues[6] = payload.taxType; // G: 과세여부 추가
                    rowValues[7] = payload.preTax; // H: 세전이자
                    rowValues[8] = payload.postTax; // I: 세후이자
                    rowValues[9] = payload.owner;
                    rowValues[10] = payload.bank;
                    rowValues[11] = payload.status;

                    depSheet.getRange(rowIndex, 1, 1, rowValues.length).setValues([rowValues]);
                }
            }
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }

        // 👇 여기서부터 복사해서 붙여넣으세요!
        // 💡 3. [신규] 배당금(Dividends) 전용 CRUD 로직
        if (
            action === 'create_dividend' ||
            action === 'update_dividend' ||
            action === 'delete_dividend'
        ) {
            const divSheet = ss.getSheetByName('Dividends');

            if (action === 'create_dividend') {
                const id = payload.id || Utilities.getUuid();
                divSheet.appendRow([
                    id, // A: ID
                    payload.date, // B: Date
                    payload.stock, // C: Stock
                    payload.broker, // D: Broker
                    payload.owner, // E: Owner
                    payload.gross, // F: Gross (세전)
                    payload.net, // G: Net (세후)
                ]);
                return ContentService.createTextOutput(
                    JSON.stringify({ status: 'success' })
                ).setMimeType(ContentService.MimeType.JSON);
            }

            const rowIndex = findSheetRowByValue(divSheet, 1, payload.id);
            if (rowIndex < 2) throw new Error('대상 배당 기록을 찾을 수 없습니다.');

            if (rowIndex > -1) {
                if (action === 'delete_dividend') {
                    divSheet.deleteRow(rowIndex);
                    return ContentService.createTextOutput(
                        JSON.stringify({ status: 'success' })
                    ).setMimeType(ContentService.MimeType.JSON);
                }

                if (action === 'update_dividend') {
                    var rowValues = divSheet
                        .getRange(rowIndex, 1, 1, divSheet.getLastColumn())
                        .getValues()[0];

                    rowValues[1] = payload.date;
                    rowValues[2] = payload.stock;
                    rowValues[3] = payload.broker;
                    rowValues[4] = payload.owner;
                    rowValues[5] = payload.gross;
                    rowValues[6] = payload.net;

                    divSheet.getRange(rowIndex, 1, 1, rowValues.length).setValues([rowValues]);
                }
            }
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }

        // 3. 기존 가계부 내역 CRUD (국가별 시트 타겟팅) - 절대 건드리지 않음
        if (!['KR', 'CN'].includes(country)) {
            throw new Error('가계부 국가 또는 시트를 확인해 주세요.');
        }
        const sheet = ss.getSheetByName('Data_' + country);
        if (!sheet) throw new Error('가계부 시트를 찾을 수 없습니다.');

        if (action === 'create') {
            const id = Utilities.getUuid();
            sheet.appendRow([
                id,
                payload.date,
                payload.userEmail,
                payload.type,
                payload.category,
                payload.amount,
                payload.memo,
                new Date(),
            ]);
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success', id })
            ).setMimeType(ContentService.MimeType.JSON);
        }

        const rowIndex = action === 'create' ? -1 : findSheetRowByValue(sheet, 1, payload.id);

        if (action === 'delete') {
            if (rowIndex < 1) throw new Error('삭제할 내역을 찾을 수 없습니다.');
            sheet.deleteRow(rowIndex);
            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }

        if (action === 'update') {
            if (rowIndex < 1) throw new Error('수정할 내역을 찾을 수 없습니다.');
            var rowValues = sheet.getRange(rowIndex, 1, 1, sheet.getLastColumn()).getValues()[0];
            rowValues[1] = payload.date;
            rowValues[3] = payload.type;
            rowValues[4] = payload.category;
            rowValues[5] = payload.amount;
            rowValues[6] = payload.memo;
            rowValues[7] = new Date();

            sheet.getRange(rowIndex, 1, 1, rowValues.length).setValues([rowValues]);

            return ContentService.createTextOutput(
                JSON.stringify({ status: 'success' })
            ).setMimeType(ContentService.MimeType.JSON);
        }
    } catch (error) {
        return ContentService.createTextOutput(
            JSON.stringify({ status: 'error', message: error.message })
        ).setMimeType(ContentService.MimeType.JSON);
    } finally {
        if (writeLock) {
            // 다음 요청이 최신 시트를 읽도록 변경을 반영한 뒤 잠금을 풉니다.
            try {
                SpreadsheetApp.flush();
            } finally {
                writeLock.releaseLock();
            }
        }
    }
}
