/**
 * 全局配置（用户只需修改此处即可自定义祝福语、配色与参数）
 * 也支持通过 URL 参数覆盖，例如：
 *   ?title=Merry%20Christmas&msg=第一行|第二行|第三行&en=May%20this%20winter...
 *   ?t=18.5          固定预览某一秒（便于调参/截图）
 *   ?loop=1          播完后自动循环（默认停在爱心跳动画面）
 *   ?quality=low     低配模式（减少粒子数量）
 */

const params = new URLSearchParams(window.location.search);

function parseLines(raw, fallback) {
  if (!raw) return fallback;
  return raw.split('|').map((s) => s.trim()).filter(Boolean);
}

const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const qualityParam = params.get('quality');
const quality = qualityParam || (isMobile ? 'medium' : 'high');

export const CONFIG = {
  // 动画主时长（秒），超过后保持在树顶心跳状态
  duration: 21.5,

  // 是否循环播放（默认 false：停在爱心跳动画面）
  loop: params.get('loop') === '1',

  // 左上角代码面板
  showCodePanel: params.get('code') !== '0',
  codeFileName: params.get('file') || 'noel.js',

  // 右侧祝福语
  wish: {
    title: params.get('title') || 'Merry Christmas',
    lines: parseLines(params.get('msg'), [
      '愿你牵挂的人，这个冬天都好。',
      '替他们许愿的时候，',
      '记得给自己也留一个。',
    ]),
    en: params.get('en') || 'May this winter be kind to you, too.',
  },

  // 配色方案（粉紫水晶风）
  colors: {
    bg: 0x050108,
    crystalDeep: 0x9b2c68,
    crystalMid: 0xe672ad,
    crystalLight: 0xffc6e3,
    crystalHot: 0xfff5fa,
    auroraA: 0x5c1146,
    auroraB: 0x2a0836,
  },

  // 粒子密度档位
  quality,
  particleScale: quality === 'low' ? 0.5 : quality === 'medium' ? 0.72 : 1.0,

  // 调试参数
  fixedTime: params.has('t') ? Math.max(0, parseFloat(params.get('t')) || 0) : null,
  autoRecord: params.get('record') === '1',
};
