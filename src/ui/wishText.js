import { CONFIG } from '../config.js';
import { clamp, rangeProgress } from '../timeline.js';

/**
 * 右侧祝福语面板 V5：
 * - 采用柔和水平羽化 mask-image 替代硬切 clip-path，使手写体在书写行进中（如 15.4s 的 "Merry"）笔锋柔和渐现、绝不硬生生劈半！
 * - 时间轴与原视频 15.4s / 17.5s / 20.5s 逐帧对齐
 */
export function createWishText() {
  const titleEl = document.getElementById('wish-title');
  const bodyEl = document.getElementById('wish-body');
  const enEl = document.getElementById('wish-en');

  titleEl.textContent = CONFIG.wish.title;
  titleEl.style.opacity = '0';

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

  enEl.textContent = CONFIG.wish.en;
  enEl.style.opacity = '0';

  function applySoftReveal(el, p) {
    if (p <= 0) {
      el.style.opacity = '0';
      el.style.webkitMaskImage = 'linear-gradient(90deg, #000 0%, transparent 0%)';
      el.style.maskImage = 'linear-gradient(90deg, #000 0%, transparent 0%)';
    } else if (p >= 1) {
      el.style.opacity = '1';
      el.style.webkitMaskImage = 'none';
      el.style.maskImage = 'none';
    } else {
      el.style.opacity = String(Math.min(1, p * 5));
      const head = p * 108;
      const tail = Math.max(0, head - 10);
      const mask = `linear-gradient(90deg, #000 ${tail.toFixed(1)}%, transparent ${head.toFixed(1)}%)`;
      el.style.webkitMaskImage = mask;
      el.style.maskImage = mask;
    }
  }

  function update(t) {
    // 1. "Merry Christmas" 柔和落笔（14.88s ~ 16.12s，在 15.4s 恰好完整呈现 "Merry"！）
    const titleP = rangeProgress(t, 14.88, 16.12);
    applySoftReveal(titleEl, titleP);

    // 2. 中文祝福三行逐字显现（16.05s ~ 18.35s，在 17.5s 恰好完整呈现前两行！）
    const zhP = rangeProgress(t, 16.05, 18.35);
    const cursor = zhP * (zhChars.length + 1.4);
    for (let i = 0; i < zhChars.length; i++) {
      const op = clamp((cursor - i) / 1.3, 0, 1);
      zhChars[i].style.opacity = op.toFixed(3);
    }

    // 3. 英文斜体落笔（18.50s ~ 19.75s）
    const enP = rangeProgress(t, 18.50, 19.75);
    applySoftReveal(enEl, enP);
  }

  return { update };
}
