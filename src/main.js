import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { CONFIG } from './config.js';
import { easeInOutCubic, lerp, rangeProgress, smoothstep } from './timeline.js';
import { createGlowTexture, createStarFlareTexture } from './utils/textures.js';
import { createSkyScene } from './scenes/sky.js';
import { createPortalScene } from './scenes/portal.js';
import { createVortexAndGiftScene } from './scenes/vortex.js';
import { createTreeScene } from './scenes/tree.js';
import { createRibbonScene } from './scenes/ribbon.js';
import { createHeartScene } from './scenes/heart.js';
import { createCodePanel } from './ui/codePanel.js';
import { createWishText } from './ui/wishText.js';

// ===== 渲染器与场景初始化 =====
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.colors.bg);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);
camera.position.set(0, 0.35, 10.6);

// 灯光：保证水晶切面（星门、礼盒、针叶、大碎晶）呈现细腻粉白高光与明暗层次
const ambientLight = new THREE.AmbientLight(0x3a0f2a, 0.9);
const keyLight = new THREE.DirectionalLight(0xffeaf6, 1.85);
keyLight.position.set(5, 8, 7);
const rimLight = new THREE.DirectionalLight(0xe85aa8, 1.35);
rimLight.position.set(-6, 2, -6);
const bottomLight = new THREE.PointLight(0xd968a8, 0.9, 16);
bottomLight.position.set(0, -2.5, 4);
scene.add(ambientLight, keyLight, rimLight, bottomLight);

// 后期：UnrealBloom 辉光（高阈值，仅让高光、光带、爱心、冲击波泛光，保留树体水晶质感）
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.54,  // strength
  0.52,  // radius
  0.50   // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ===== 程序化纹理与子场景 =====
const glowTex = createGlowTexture(128);
const flareTex = createStarFlareTexture(256);

const sky = createSkyScene(glowTex);
const portal = createPortalScene(flareTex, glowTex);
const vortex = createVortexAndGiftScene(glowTex, flareTex);
const tree = createTreeScene(glowTex, flareTex);
const ribbon = createRibbonScene(glowTex, flareTex);
const heart = createHeartScene(glowTex, flareTex);

scene.add(sky.group, portal.group, vortex.group, tree.group, ribbon.group, heart.group);

// UI 层
const codePanel = createCodePanel();
const wishText = createWishText();
const replayBtn = document.getElementById('replay-btn');

// ===== 镜头运镜 =====
function updateCamera(t) {
  const aspect = window.innerWidth / window.innerHeight;
  const isPortrait = aspect < 1.0;

  // 竖屏适当拉远相机，让树和底部祝福语都能完整展示
  const baseZ = isPortrait ? 14.5 : 10.6;
  const baseY = isPortrait ? -0.45 : 0.42;

  // 14.8s 后镜头微微右移目标（仅横屏），让树微偏中左，给右侧祝福语留出呼吸感
  const wishShift = isPortrait ? 0 : easeInOutCubic(rangeProgress(t, 14.6, 16.5)) * 0.55;

  // 炸裂瞬间轻微镜头推进与微震
  const burstPulse = smoothstep(8.75, 9.0, t) * (1.0 - smoothstep(9.0, 11.4, t));
  const shakeAmt = smoothstep(8.8, 8.95, t) * (1.0 - smoothstep(8.95, 9.5, t)) * 0.14;
  const shakeX = Math.sin(t * 62.0) * shakeAmt;
  const shakeY = Math.cos(t * 53.0) * shakeAmt;

  // 开场 0~2s 位于星门中心，稍微贴近
  const introZ = lerp(10.0, baseZ, smoothstep(0.0, 2.2, t));
  const camZ = introZ - burstPulse * 0.75;
  const camX = wishShift + Math.sin(t * 0.35) * 0.12 + shakeX;
  const camY = baseY + Math.cos(t * 0.28) * 0.08 + shakeY;

  camera.position.set(camX, camY, camZ);
  camera.lookAt(wishShift * 0.85, isPortrait ? -0.35 : 0.32, 0);

  // 动态 Bloom：蓄力与炸裂瞬间增强辉光，其余保持通透细腻
  const chargeGlow = smoothstep(7.6, 8.8, t) * (1.0 - smoothstep(8.85, 9.4, t));
  bloomPass.strength = 0.54 + chargeGlow * 0.52;
}

// ===== 主循环 =====
let startMs = performance.now();

function renderAt(t) {
  updateCamera(t);
  sky.update(t);
  portal.update(t);
  vortex.update(t);
  tree.update(t);
  ribbon.update(t);
  heart.update(t);
  codePanel.update(t);
  wishText.update(t);

  composer.render();

  if (t >= CONFIG.duration && !CONFIG.loop && CONFIG.fixedTime === null) {
    replayBtn.classList.add('is-visible');
  } else {
    replayBtn.classList.remove('is-visible');
  }
}

function animate(now) {
  requestAnimationFrame(animate);

  let t;
  if (CONFIG.fixedTime !== null) {
    t = CONFIG.fixedTime;
  } else {
    t = (now - startMs) / 1000;
    if (CONFIG.loop && t > CONFIG.duration + 1.5) {
      startMs = now;
      t = 0;
    }
  }
  renderAt(t);
}

// 暴露给调试/自动化截图使用
window.__NOEL_RENDER_AT__ = (t) => {
  CONFIG.fixedTime = t;
  renderAt(t);
};

replayBtn.addEventListener('click', () => {
  CONFIG.fixedTime = null;
  startMs = performance.now();
  replayBtn.classList.remove('is-visible');
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// 可选：?record=1 自动录制 22 秒 WebM 视频
if (CONFIG.autoRecord && typeof MediaRecorder !== 'undefined') {
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pink-crystal-christmas-tree.webm';
    a.click();
  };
  recorder.start();
  setTimeout(() => recorder.stop(), (CONFIG.duration + 0.8) * 1000);
}

requestAnimationFrame(animate);
