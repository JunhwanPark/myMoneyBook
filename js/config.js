// 백엔드 주소 (접속을 허용할 계정은 Apps Script의 스크립트 속성에서 관리합니다)
const GAS_URL =
    'https://script.google.com/macros/s/AKfycbxbFpQb3KzV2ObfUB22N0BmyVpy8EuxXF3G8BwfT-y5XRDkKZ7Gb0d3LOIE33kkthGhJA/exec';

// 화면을 열 때 필요한 외부 라이브러리만 불러와 첫 화면의 다운로드와 실행 부담을 줄입니다.
const externalScriptPromises = new Map();
window.loadExternalScript = (src, integrity) => {
    if (externalScriptPromises.has(src)) return externalScriptPromises.get(src);

    const promise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        if (integrity) {
            script.integrity = integrity;
            script.crossOrigin = 'anonymous';
        }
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

// 목록 순서 변경 라이브러리: 버전을 올릴 때는 해시도 함께 바꿔야 합니다.
window.loadSortable = () =>
    window.loadExternalScript(
        'https://cdn.jsdelivr.net/npm/sortablejs@1.15.7/Sortable.min.js',
        'sha384-DgmC6Xe2bSN2WjTDXzWYbUbxyhNP+NNkGDR/g78pCXV7E7rcVTGxVg0uIVCUUcBc'
    );

// 앱 전역 상태 변수
let currentUserEmail = '';
let globalData = [];
let globalCategories = [];
let globalCards = [];
let calendar = null;
let expenseChart = null;
let currentCountry = 'KR';
let currentDisplayDate = new Date();
