/**
 * 팝업·시트(aria-modal="true")가 하나라도 열려 있으면 바깥 화면 스크롤을 잠근다.
 *
 * iOS 사파리는 body 에 overflow:hidden 만 걸어서는 터치 스크롤이 뒤 화면으로
 * 새어 나간다. 그래서 body 를 position:fixed 로 고정하고, 닫힐 때 원래
 * 스크롤 위치로 되돌린다. 팝업이 겹쳐 열려도 마지막 팝업이 닫힐 때만 푼다.
 * 새 팝업을 만들 때 aria-modal="true" 만 붙이면 자동으로 잠긴다.
 */
export function watchModalScrollLock() {
  let locked = false;
  let savedScrollY = 0;
  let savedPaddingRight = '';

  const lock = () => {
    if (locked) return;
    locked = true;
    savedScrollY = window.scrollY;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    savedPaddingRight = document.body.style.paddingRight;
    document.body.classList.add('is-locked');
    document.body.style.position = 'fixed';
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
  };

  const unlock = () => {
    if (!locked) return;
    locked = false;
    document.body.classList.remove('is-locked');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    document.body.style.paddingRight = savedPaddingRight;
    window.scrollTo(0, savedScrollY);
  };

  const sync = () => {
    if (document.querySelector('[aria-modal="true"]')) lock();
    else unlock();
  };

  new MutationObserver(sync).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-modal'],
  });
  sync();
}
