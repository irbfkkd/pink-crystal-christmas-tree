import { CONFIG } from '../config.js';
import { clamp, rangeProgress } from '../timeline.js';

/**
 * 右侧祝福语面板
 * - 14.95s ~ 16.15s：手写体 "Merry Christmas" 从左至右落笔显现
 * - 16.25s ~ 18.75s：三行中文祝福语逐字淡入
 * - 18.85s ~ 19.95s：英文斜体副标题逐字显现
 */
export function createWishText() {
  const titleEl = document.getElementById('wish-title');
  const bodyEl = document.getElementById('wish-body');
  const enEl = document.getElementById('wish-en');

  // 标题文本
  titleEl.textContent = CONFIG.wish.title;
  titleEl.style.clipPath = 'inset(0 100% 0 0)';
  titleEl.style.opacity = '0';

  // 中文祝福逐字拆分为 span
  const zhChars = [];
  bodyEl.innerHTML = '';
  CONFIG.wish.lines.forEach((line) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'wish-line';
    for (const ch of Array.from(line)) {
      const span = document.createElement('span');
      span.className = 'wish-char';
      span.textContent = ch;
      lineEl.appendChild(span);
      zhChars.push(span);
    }
    bodyEl.appendChild(lineEl);
  });

  // 英文副标题
  enEl.textContent = CONFIG.wish.en;
  enEl.style.clipPath = 'inset(0 100% 0 0)';
  enEl.style.opacity = '0';

  let lastZhShown = -1;

  function update(t) {
    // 1. "Merry Christmas" 手写揭晓（14.95s ~ 16.15s）
    const titleP = rangeProgress(t, 14.95, 16.15);
    if (titleP <= 0) {
      titleEl.style.opacity = '0';
      titleEl.style.clipPath = 'inset(0 100% 0 0)';
    } else {
      titleEl.style.opacity = String(Math.min(1, titleP * 5));
      const rightInset = (1 - titleP) * 100;
      titleEl.style.clipPath = `inset(0 ${rightInset.toFixed(2)}% 0 0)`;
    }

    // 2. 中文祝福逐字落笔（16.25s ~ 18.75s）
    const zhP = rangeProgress(t, 16.25, 18.75);
    const zhShown = Math.floor(zhP * zhChars.length + 0.001);
    if (zhShown !== lastZhShown) {
      for (let i = 0; i < zhChars.length; i++) {
        zhChars[i].classList.toggle('is-shown', i < zhShown);
      }
      lastZhShown = zhShown;
    }

    // 3. 英文斜体落笔（18.85s ~ 20.0s）
    const enP = rangeProgress(t, 18.85, 20.0);
    if (enP <= 0) {
      enEl.style.opacity = '0';
      enEl.style.clipPath = 'inset(0 100% 0 0)';
    } else {
      enEl.style.opacity = String(clamp(enP * 4, 0, 1));
      const rightInset = (1 - enP) * 100;
      enEl.style.clipPath = `inset(0 ${rightInset.toFixed(2)}% 0 0)`;
    }
  }

  return { update };
}
