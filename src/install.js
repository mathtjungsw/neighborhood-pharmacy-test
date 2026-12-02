const button = document.querySelector('#install');
const dialog = document.querySelector('#install-dialog');
const confirm = document.querySelector('#install-confirm');
const help = document.querySelector('#install-help');
const standalone = matchMedia('(display-mode: standalone)');
let deferredPrompt;
let installed = false;

function menuInstructions() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return '공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요.';
  }
  if (/Android/.test(ua)) {
    return 'Chrome의 ⋮ 메뉴에서 ‘앱 설치’ 또는 ‘설치 및 바로가기 만들기 → 설치’를 선택하세요. 일부 버전에서는 ‘홈 화면에 추가’로 표시돼요.';
  }
  return 'Chrome 주소창 오른쪽의 설치 아이콘을 누르세요. ⋮ 메뉴의 ‘전송, 저장 및 공유 → 페이지를 앱으로 설치’에서도 설치할 수 있어요.';
}

function refresh() {
  button.hidden = installed || standalone.matches || navigator.standalone === true;
  confirm.hidden = !deferredPrompt;
  help.textContent = deferredPrompt ? '설치하면 동네약국 아이콘으로 테스트 서버를 바로 열 수 있어요.' : menuInstructions();
  if (button.hidden && dialog.open) dialog.close();
}

async function install() {
  const prompt = deferredPrompt;
  if (!prompt) {
    refresh();
    if (!button.hidden && !dialog.open) dialog.showModal();
    return;
  }
  deferredPrompt = undefined;
  if (dialog.open) dialog.close();
  button.disabled = true;
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    if (!button.hidden) dialog.showModal();
  } finally {
    button.disabled = false;
    refresh();
  }
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredPrompt = event;
  installed = false;
  refresh();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  deferredPrompt = undefined;
  refresh();
});
standalone.addEventListener('change', refresh);
button.addEventListener('click', install);
confirm.addEventListener('click', install);
refresh();
