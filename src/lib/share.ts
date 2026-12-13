/** 화면에서 긴 주소를 복사하거나 공유 시트로 넘긴다. */

/** 텍스트를 클립보드에 넣는다. 안 되면 옛 방식(textarea)으로 한 번 더. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 아래 옛 방식 */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export type ShareOutcome = 'copied' | 'shared' | 'failed';

/** 복사를 먼저, 복사가 막힌 곳(일부 브라우저)에서는 공유 시트로. */
export async function shareOrCopy(url: string, title: string): Promise<ShareOutcome> {
  if (await copyText(url)) return 'copied';
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return 'shared';
    }
  } catch {
    /* 사용자가 공유를 취소했을 수 있다 */
  }
  return 'failed';
}
