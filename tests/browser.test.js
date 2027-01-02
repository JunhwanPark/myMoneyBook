// 실제 브라우저에서 앱을 열어 browser-scenarios.js를 실행하고 결과를 받아옵니다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LOGIN_SCRIPT = '<script async src="https://accounts.google.com/gsi/client"></script>';
const SCENARIO_SCRIPT = '<script src="tests/browser-scenarios.js"></script>';
const CONTENT_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const BROWSERS = [
    process.env.BROWSER_PATH,
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

function runScenarios(browserPath) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'money-book-test-'));
    const isWindows = process.platform === 'win32';
    let browser;
    let timer;
    let server;

    return new Promise((resolve, reject) => {
        server = http.createServer((request, response) => {
            if (request.method === 'POST') {
                let body = '';
                request.on('data', (chunk) => (body += chunk));
                request.on('end', () => {
                    response.end();
                    resolve(JSON.parse(body));
                });
                return;
            }
            const name = request.url.split('?')[0];
            const file = path.join(ROOT, name === '/' ? 'index.html' : name);
            if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) {
                response.statusCode = 404;
                response.end();
                return;
            }
            let content = fs.readFileSync(file);
            if (name === '/') {
                // 실제 Google 로그인 대신 가짜 로그인·서버가 담긴 시나리오를 넣습니다.
                const html = content.toString();
                if (!html.includes(LOGIN_SCRIPT)) return reject(new Error('로그인 스크립트를 찾지 못했습니다.'));
                content = html.replace(LOGIN_SCRIPT, SCENARIO_SCRIPT);
            }
            response.setHeader('content-type', CONTENT_TYPES[path.extname(file)] || 'application/octet-stream');
            response.end(content);
        });
        server.listen(0, '127.0.0.1', () => {
            const args = ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`];
            if (process.env.CI) args.push('--no-sandbox');
            browser = spawn(browserPath, [...args, `http://127.0.0.1:${server.address().port}/`], {
                stdio: 'ignore',
                detached: !isWindows,
            });
            browser.on('error', reject);
        });
        timer = setTimeout(() => reject(new Error('60초 안에 브라우저 결과를 받지 못했습니다.')), 60000);
    }).finally(() => {
        clearTimeout(timer);
        server.close();
        server.closeAllConnections();
        if (browser?.pid) {
            if (isWindows) {
                // Edge는 새 프로세스로 다시 실행될 수 있어, 이 테스트의 임시 프로필을 쓰는 것만 골라 종료합니다.
                const filter = `Name='${path.basename(browserPath)}'`;
                const command =
                    `Get-CimInstance Win32_Process -Filter "${filter}" | ` +
                    `Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' } | ` +
                    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }';
                spawnSync('powershell', ['-NoProfile', '-Command', command]);
            } else {
                try {
                    process.kill(-browser.pid, 'SIGKILL');
                } catch (error) {
                    /* 이미 종료됨 */
                }
            }
        }
        try {
            fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        } catch (error) {
            console.warn('임시 브라우저 프로필을 지우지 못했습니다:', profile);
        }
    });
}

test('브라우저 시나리오', async (t) => {
    const browserPath = BROWSERS.find((candidate) => candidate && fs.existsSync(candidate));
    assert.ok(browserPath, 'Chrome 또는 Edge가 필요합니다. BROWSER_PATH로 경로를 지정할 수 있습니다.');
    const results = await runScenarios(browserPath);
    assert.ok(results.length > 0);
    for (const { name, passed, detail } of results) {
        await t.test(name, () => assert.ok(passed, detail));
    }
});
