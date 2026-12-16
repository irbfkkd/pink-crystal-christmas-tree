import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { CONFIG } from './config.js';
import { easeInOutCubic, lerp, rangeProgress, smoothstep } from './timeline.js';
import {
  createBokehPetalTexture,
  createGlowTexture,
  createMistTexture,
  createSparkleTexture,
  createStarFlareTexture,
} from './utils/textures.js';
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
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030106);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);
camera.position.set(0, 0.2, 11.2);

// 高对比灯光：让多面体粉晶切面呈现鲜明的明暗棱面层次（参照原视频 f_10.png 碎晶切面）
const ambientLight = new THREE.AmbientLight(0x360c26, 0.85);
const keyLight = new THREE.DirectionalLight(0xfff0f8, 2.35);
keyLight.position.set(4.5, 7.5, 8.0);
const fillLight = new THREE.DirectionalLight(0xd44a90, 1.15);
fillLight.position.set(-6.0, -2.0, 4.0);
const rimLight = new THREE.DirectionalLight(0xff88c8, 1.35);
rimLight.position.set(0, 5.0, -7.0);
scene.add(ambientLight, keyLight, fillLight, rimLight);

// ===== 后期管线：高对比干净辉光（杜绝泛白雾化，保证深邃纯黑底色） =====
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.50,  // strength：柔和梦幻玫瑰柔光
  0.48,  // radius：温润扩散不发硬
  0.58   // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAberration: { value: 0.0012 },
    uVignette: { value: 0.22 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAberration;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      vec2 offset = centered * r2 * uAberration * 3.0;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset * 0.85).b;
      vec3 col = vec3(r, g, b);

      // 保留午夜紫梅天幕与极光暗部层次（不暴力截断黑位）
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * vec3(1.03, 0.95, 0.99), smoothstep(0.35, 0.95, luma) * 0.50);

      float vig = 1.0 - r2 * uVignette * 1.65;
      col *= clamp(vig, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
const cinemaPass = new ShaderPass(CinemaGradeShader);
composer.addPass(cinemaPass);

// ===== 程序化纹理与子场景 =====
const glowTex = createGlowTexture(128);
const mistTex = createMistTexture(128);
const petalTex = createBokehPetalTexture(128);
const sparkleTex = createSparkleTexture(128);
const flareTex = createStarFlareTexture(256);

const sky = createSkyScene(glowTex, petalTex);
const portal = createPortalScene(flareTex, glowTex);
const vortex = createVortexAndGiftScene(glowTex, flareTex);
const tree = createTreeScene(glowTex, flareTex, mistTex, sparkleTex);
const ribbon = createRibbonScene(glowTex, flareTex);
const heart = createHeartScene(glowTex, flareTex);

scene.add(sky.group, portal.group, vortex.group, tree.group, ribbon.group, heart.group);

// UI 层与收尾微视差交互（仅在 20.5s 定格后平滑响应鼠标/触控，不影响前 20.5s 电影级运镜与 ?t= 截图）
const codePanel = createCodePanel();
const wishText = createWishText();
const replayBtn = document.getElementById('replay-btn');

const pointerTarget = { x: 0, y: 0 };
const pointerSmooth = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  pointerTarget.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  pointerTarget.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
});

// ===== 镜头运镜（严格对齐原视频树高占比、微俯视 3D 透视弧度与偏左构图） =====
function updateCamera(t) {
  const aspect = window.innerWidth / window.innerHeight;
  const isPortrait = aspect < 1.0;

  const baseZ = isPortrait ? 14.8 : 11.25;
  const baseY = isPortrait ? -0.25 : 0.34;

  const wishShift = isPortrait ? 0 : easeInOutCubic(rangeProgress(t, 14.8, 16.6)) * 0.34;

  // 定格在树顶心跳画面后，允许轻盈的鼠标/手指 3D 视差微倾，赋予在线贺卡灵动呼吸感
  const interactiveWeight = CONFIG.fixedTime !== null ? 0 : smoothstep(20.5, 22.0, t);
  pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.05;
  pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.05;
  const parallaxX = pointerSmooth.x * 0.36 * interactiveWeight;
  const parallaxY = -pointerSmooth.y * 0.22 * interactiveWeight;

  const burstPulse = smoothstep(8.75, 9.0, t) * (1.0 - smoothstep(9.0, 11.4, t));
  const shakeAmt = smoothstep(8.8, 8.95, t) * (1.0 - smoothstep(8.95, 9.45, t)) * 0.10;
  const shakeX = Math.sin(t * 62.0) * shakeAmt;
  const shakeY = Math.cos(t * 53.0) * shakeAmt;

  const introZ = lerp(10.2, baseZ, smoothstep(0.0, 2.2, t));
  const camZ = introZ - burstPulse * 0.55;
  const camX = wishShift + Math.sin(t * 0.32) * 0.08 + shakeX + parallaxX;
  const camY = baseY + Math.cos(t * 0.26) * 0.05 + shakeY + parallaxY;

  camera.position.set(camX, camY, camZ);
  camera.lookAt(wishShift * 0.9, isPortrait ? -0.3 : 0.12, 0);

  // 仅在 8.0~8.85s 蓄力峰值增强 Bloom，进入 9.0s 炸裂立即收紧保证冲击波与碎晶锐利清晰！
  const chargeGlow = smoothstep(7.6, 8.78, t) * (1.0 - smoothstep(8.80, 9.02, t));
  const warpSpike = smoothstep(1.3, 2.1, t) * (1.0 - smoothstep(2.3, 3.2, t));
  bloomPass.strength = 0.45 + chargeGlow * 0.55;
  cinemaPass.uniforms.uAberration.value = 0.0012 + (chargeGlow + warpSpike) * 0.0024;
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
