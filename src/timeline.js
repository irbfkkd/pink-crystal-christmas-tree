/**
 * 确定性时间轴与缓动工具
 * 所有场景状态都由当前时间 t（秒）确定性计算，无不可逆状态漂移
 */

export function clamp(x, min = 0, max = 1) {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeOutCubic(t) {
  t = clamp(t);
  return 1 - Math.pow(1 - t, 3);
}

export function easeInCubic(t) {
  t = clamp(t);
  return t * t * t;
}

export function easeInOutCubic(t) {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutQuart(t) {
  t = clamp(t);
  return 1 - Math.pow(1 - t, 4);
}

export function easeOutExpo(t) {
  t = clamp(t);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function easeInOutSine(t) {
  t = clamp(t);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function rangeProgress(t, start, end) {
  return clamp((t - start) / (end - start), 0, 1);
}

// 确定性伪随机数生成器（Mulberry32），确保每次刷新构图一致
export function createRNG(seed = 20251225) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 与原视频 1:1 对应的 11 个代码阶段（行号 03 ~ 13）
 */
export const CODE_STEPS = [
  { ln: '03', start: 0.0,  typeDur: 1.0, comment: '// 穿越星门',     kw: 'const', v: 'portal', fn: 'crossGate(t);' },
  { ln: '04', start: 2.3,  typeDur: 0.9, comment: '// 礼盒开启',     kw: 'const', v: 'lid',    fn: 'openGift(t);' },
  { ln: '05', start: 3.6,  typeDur: 0.9, comment: '// 枝梢凝霜',     kw: 'const', v: 'pine',   fn: 'formTree(t);' },
  { ln: '06', start: 5.3,  typeDur: 0.9, comment: '// 礼盒化作星尘', kw: 'const', v: 'flecks', fn: 'unwrapGift(t);' },
  { ln: '07', start: 7.4,  typeDur: 0.8, comment: '// 冰晶蓄力',     kw: 'const', v: 'charge', fn: 'chargeIce(t);' },
  { ln: '08', start: 8.5,  typeDur: 0.7, comment: '// 碎晶炸开',     kw: 'const', v: 'dust',   fn: 'scatter(t);' },
  { ln: '09', start: 11.4, typeDur: 0.9, comment: '// 逆流重组',     kw: 'const', v: 'snow',   fn: 'gather(t);' },
  { ln: '10', start: 14.0, typeDur: 0.9, comment: '// 光带绕枝',     kw: 'const', v: 'silk',   fn: 'windRibbon(t);' },
  { ln: '11', start: 15.65,typeDur: 0.65,comment: '// 点亮心冠',     kw: 'const', v: 'heart',  fn: 'lightHeart(t);' },
  { ln: '12', start: 16.3, typeDur: 0.8, comment: '// 落笔成句',     kw: 'const', v: 'ink',    fn: 'writeWish(t);' },
  { ln: '13', start: 18.8, typeDur: 0.9, comment: '// 树顶的心跳',   kw: 'const', v: 'beat',   fn: 'pulseHeart(t);' },
];
