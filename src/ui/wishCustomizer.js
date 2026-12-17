import { CONFIG } from '../config.js';

/**
 * 一键定制专属祝福链接面板：
 * 让访客无需懂代码或手拼 URL 参数，即可填写专属祝福语、实时预览并一键复制分享链接
 */
export function createWishCustomizer() {
  const openBtn = document.getElementById('customize-btn');
  const modal = document.getElementById('wish-modal');
  const closeBtn = document.getElementById('modal-close');
  const titleInput = document.getElementById('custom-title');
  const linesInput = document.getElementById('custom-lines');
  const enInput = document.getElementById('custom-en');
  const previewBtn = document.getElementById('custom-preview-btn');
  const copyBtn = document.getElementById('custom-copy-btn');
  const statusEl = document.getElementById('custom-status');

  if (!openBtn || !modal) return;

  function populateCurrent() {
    titleInput.value = CONFIG.wish.title || 'Merry Christmas';
    linesInput.value = (CONFIG.wish.lines || []).join('\n');
    enInput.value = CONFIG.wish.en || '';
    statusEl.textContent = '';
  }

  function buildShareUrl() {
    const url = new URL(window.location.href);
    url.search = '';
    const title = titleInput.value.trim() || 'Merry Christmas';
    const lines = linesInput.value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const en = enInput.value.trim();

    if (title !== 'Merry Christmas') {
      url.searchParams.set('title', title);
    }
    if (lines.length > 0) {
      url.searchParams.set('msg', lines.join('|'));
    }
    if (en && en !== 'May this winter be kind to you, too.') {
      url.searchParams.set('en', en);
    }
    return url.toString();
  }

  function openModal() {
    populateCurrent();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  openBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openModal();
  });

  closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) {
      closeModal();
    }
  });

  previewBtn.addEventListener('click', () => {
    window.location.href = buildShareUrl();
  });

  copyBtn.addEventListener('click', async () => {
    const shareUrl = buildShareUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      statusEl.textContent = '✦ 已复制专属祝福链接，快发送给牵挂的人吧';
    } catch {
      window.prompt('复制下方专属祝福链接即可分享：', shareUrl);
      statusEl.textContent = '✦ 专属链接已生成';
    }
  });
}
