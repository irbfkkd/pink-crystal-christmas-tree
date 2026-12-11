import { CONFIG } from '../config.js';
import { CODE_STEPS, clamp } from '../timeline.js';

/**
 * 左上角 noel.js 代码打字机面板
 * 1:1 复刻原视频的 4 行滑动窗口、行号 03~13、顶部计时与进度条
 */
export function createCodePanel() {
  const panelEl = document.getElementById('code-panel');
  const filenameEl = panelEl.querySelector('.code-filename');
  const timerEl = document.getElementById('code-timer');
  const progressFillEl = document.getElementById('code-progress-fill');
  const commentEl = document.getElementById('code-comment');
  const linesEl = document.getElementById('code-lines');

  if (!CONFIG.showCodePanel) {
    panelEl.style.display = 'none';
    return { update() {} };
  }

  filenameEl.textContent = CONFIG.codeFileName;

  let lastKey = '';

  function formatSyntax(kw, v, fn, visibleChars) {
    const full = `${kw} ${v} = ${fn}`;
    const slice = full.slice(0, visibleChars);

    // 按词法区间切片着色，保持打字过程中高亮不跳变
    const parts = [
      { text: kw, cls: 'tok-kw' },
      { text: ' ', cls: '' },
      { text: v, cls: 'tok-var' },
      { text: ' = ', cls: '' },
      { text: fn, cls: 'tok-fn' },
    ];

    let html = '';
    let remain = slice.length;
    for (const part of parts) {
      if (remain <= 0) break;
      const chunk = part.text.slice(0, remain);
      remain -= chunk.length;
      html += part.cls ? `<span class="${part.cls}">${chunk}</span>` : chunk;
    }
    return html;
  }

  function update(t) {
    // 计时器与进度条（超过主时长后定格在 21.5 s）
    const displayT = Math.min(t, CONFIG.duration);
    timerEl.textContent = `${displayT.toFixed(1).padStart(4, '0')} s`;
    const pct = clamp(displayT / CONFIG.duration, 0, 1) * 100;
    progressFillEl.style.width = `${pct.toFixed(2)}%`;

    // 找到当前激活的步骤索引
    let activeIdx = 0;
    for (let i = 0; i < CODE_STEPS.length; i++) {
      if (t >= CODE_STEPS[i].start) {
        activeIdx = i;
      }
    }

    const activeStep = CODE_STEPS[activeIdx];
    const fullText = `${activeStep.kw} ${activeStep.v} = ${activeStep.fn}`;
    const elapsed = Math.max(0, t - activeStep.start);
    const typedCount = Math.min(
      fullText.length,
      Math.floor((elapsed / activeStep.typeDur) * fullText.length)
    );
    const isTyping = typedCount < fullText.length;

    // 仅在文本变化时更新 DOM，零多余重排
    const key = `${activeIdx}:${typedCount}:${isTyping ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    commentEl.textContent = activeStep.comment;

    const startIdx = Math.max(0, activeIdx - 3);
    const rows = [];
    for (let i = startIdx; i <= activeIdx; i++) {
      const step = CODE_STEPS[i];
      const isCurrent = i === activeIdx;
      const len = isCurrent ? typedCount : `${step.kw} ${step.v} = ${step.fn}`.length;
      const codeHtml = formatSyntax(step.kw, step.v, step.fn, len);
      const cursorHtml = isCurrent && isTyping ? '<span class="code-cursor"></span>' : '';

      rows.push(
        `<div class="code-line ${isCurrent ? 'is-active' : 'is-past'}">` +
          `<span class="code-ln">${step.ln}</span>` +
          `<span class="code-text">${codeHtml}${cursorHtml}</span>` +
        `</div>`
      );
    }
    linesEl.innerHTML = rows.join('');
  }

  return { update };
}
