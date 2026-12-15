// 허용된 구글 계정 및 백엔드 주소
const ALLOWED_EMAILS = ['semoking@gmail.com', 'minxuan85@gmail.com'];
const GAS_URL =
    'https://script.google.com/macros/s/AKfycbxbFpQb3KzV2ObfUB22N0BmyVpy8EuxXF3G8BwfT-y5XRDkKZ7Gb0d3LOIE33kkthGhJA/exec';

// 화면을 열 때 필요한 외부 라이브러리만 불러와 첫 화면의 다운로드와 실행 부담을 줄입니다.
const externalScriptPromises = new Map();
window.loadExternalScript = (src) => {
    if (externalScriptPromises.has(src)) return externalScriptPromises.get(src);

    const promise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => {
            externalScriptPromises.delete(src);
            script.remove();
            reject(new Error(`외부 라이브러리를 불러오지 못했습니다: ${src}`));
        };
        document.head.appendChild(script);
    });
    externalScriptPromises.set(src, promise);
    return promise;
};

window.ensureChartLibraries = () => {
    if (typeof Chart === 'function' && typeof ChartDataLabels !== 'undefined') return Promise.resolve();
    if (!window.chartLibrariesPromise) {
        window.chartLibrariesPromise = window.loadExternalScript('https://cdn.jsdelivr.net/npm/chart.js')
            .then(() => window.loadExternalScript('https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2.0.0'))
            .catch((error) => {
                window.chartLibrariesPromise = null;
                throw error;
            });
    }
    return window.chartLibrariesPromise;
};

// 앱 전역 상태 변수
let currentUserEmail = '';
let globalData = [];
let globalCategories = [];
let globalCards = [];
let calendar = null;
let expenseChart = null;
let currentCountry = 'KR';
let currentDisplayDate = new Date();
