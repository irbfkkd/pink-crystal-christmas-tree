import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { createRNG, easeOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第六幕 V5（1:1 对齐 v4_macro_comparison 左图单层柔绒星尘心冠）：
 * - 彻底消除内外双层镂空夹缝！采用单条柔和羽化光丝 + 2600 颗正态高斯聚簇星尘笔刷绘出浑然一体的毛绒发光心冠
 * - 还原原视频心凹下方两瓣内卷交汇处的柔和粉白竖向心蕊光晕
 * - 时间轴严格同步于 16.12s（光带抵达树尖瞬间对称向上点亮）
 */
export function createHeartScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(6006);

  // 高斯随机数（Box-Muller），使星尘围绕心形曲线呈中心最密、向外柔滑渐隐的自然毛绒过渡（零夹缝！）
  function randGaussian() {
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  group.position.set(0, TREE_METRICS.topY + 0.30, 0);

  function sampleHeart(u) {
    const s = (u - 0.5) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(s), 3);
    const hy = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s);
    const scaleX = 0.0325;
    const scaleY = 0.0285;
    return new THREE.Vector3(hx * scaleX, (hy + 2.2) * scaleY, 0);
  }

  const curvePts = [];
  const N = 160;
  for (let i = 0; i <= N; i++) {
    curvePts.push(sampleHeart(i / N));
  }
  const heartCurve = new THREE.CatmullRomCurve3(curvePts, true);

  // 1. 单层柔雾丝芯（高斯径向衰减，不产生生硬管壁边缘）
  const softTubeGeo = new THREE.TubeGeometry(heartCurve, 160, 0.048, 10, true);
  const softTubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uDraw: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDraw;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        float distFromBottom = min(vUv.x, 1.0 - vUv.x) * 2.0;
        if (distFromBottom > uDraw) discard;
        // 越靠近管中心（法线正对相机 vNormalV.z -> 1）越柔和明亮，边缘平方平滑归零
        float centerFactor = pow(abs(vNormalV.z), 2.4);
        float tipBoost = 1.0 + 0.65 * exp(-pow((uDraw - distFromBottom) * 10.0, 2.0));
        vec3 col = mix(vec3(1.0, 0.68, 0.88), vec3(1.0, 0.97, 1.0), centerFactor);
        gl_FragColor = vec4(col * tipBoost, centerFactor * 0.58 * uOpacity);
      }
    `,
  });
  group.add(new THREE.Mesh(softTubeGeo, softTubeMat));

  // 2. 2600 颗高斯聚簇柔绒星尘心冠（中心白粉密集，外围柔和粉雾散开，与原视频毛绒光圈质感一致！）
  const pCount = Math.floor(2600 * CONFIG.particleScale);
  const pPos = new Float32Array(pCount * 3);
  const pDist = new Float32Array(pCount);
  const pSize = new Float32Array(pCount);
  const pPhase = new Float32Array(pCount);

  for (let i = 0; i < pCount; i++) {
    const isCleftBud = i < Math.floor(pCount * 0.14);
    if (isCleftBud) {
      // 还原原视频心凹与底尖之间的竖向柔和星尘心蕊（连接心凹与底部树尖！）
      const v = rand();
      pPos[i * 3] = randGaussian() * 0.045;
      pPos[i * 3 + 1] = -0.26 + v * 0.44 + randGaussian() * 0.03;
      pPos[i * 3 + 2] = randGaussian() * 0.045;
      pDist[i] = 0.25 + v * 0.75;
      pSize[i] = 0.045 + rand() * 0.085;
    } else {
      const u = rand();
      const pt = sampleHeart(u);
      const sigma = 0.034;
      pPos[i * 3] = pt.x + randGaussian() * sigma;
      pPos[i * 3 + 1] = pt.y + randGaussian() * sigma;
      pPos[i * 3 + 2] = randGaussian() * 0.045;
      pDist[i] = Math.min(u, 1.0 - u) * 2.0;
      pSize[i] = 0.038 + Math.pow(rand(), 2.0) * 0.095;
    }
    pPhase[i] = rand() * Math.PI * 2;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aDist', new THREE.BufferAttribute(pDist, 1));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));

  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDraw: { value: 0 },
      uOpacity: { value: 0 },
      uPulse: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aDist;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uDraw;
      uniform float uPulse;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        float vis = smoothstep(aDist - 0.03, aDist + 0.05, uDraw);
        vec3 p = position * (1.0 + uPulse * 0.075);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.55 + 0.45 * sin(uTime * 4.2 + aPhase);
        gl_PointSize = clamp(aSize * (1.0 + uPulse * 0.30) * 230.0 * uPixelRatio / max(-mv.z, 1.0), 1.4, 20.0);
        vAlpha = vis * twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 6.5);
        float halo = exp(-r2 * 2.2) * 0.38;
        vec3 col = mix(vec3(1.0, 0.74, 0.91), vec3(1.0, 0.99, 1.0), core);
        gl_FragColor = vec4(col * 1.35, (core + halo) * vAlpha * uOpacity * 0.72);
      }
    `,
  });
  group.add(new THREE.Points(pGeo, pMat));

  // 3. 心腔柔和玫瑰光晕与点燃闪光
  const centerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb8e0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerGlow = new THREE.Sprite(centerGlowMat);
  centerGlow.position.set(0, -0.02, 0);
  centerGlow.scale.set(1.35, 1.25, 1);
  group.add(centerGlow);

  const igniteFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffeef8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const igniteFlare = new THREE.Sprite(igniteFlareMat);
  igniteFlare.scale.set(2.2, 1.6, 1);
  group.add(igniteFlare);

  const BEAT_PERIOD = 1.18;
  function heartbeat(dt) {
    const phase = (dt % BEAT_PERIOD) / BEAT_PERIOD;
    const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.06, 2));
    const beat2 = 0.60 * Math.exp(-Math.pow((phase - 0.28) / 0.072, 2));
    return beat1 + beat2;
  }

  function update(t) {
    const active = t >= 16.05;
    group.visible = active;
    if (!active) return;

    const drawProg = easeOutCubic(rangeProgress(t, 16.10, 16.88));
    const beatWeight = smoothstep(18.6, 19.2, t);
    const p = beatWeight * heartbeat(Math.max(0, t - 18.6));

    const s = (0.62 + 0.38 * drawProg) * (1.0 + p * 0.09);
    group.scale.setScalar(s);
    group.rotation.y = Math.sin(t * 0.65) * 0.10;

    softTubeMat.uniforms.uDraw.value = drawProg;
    softTubeMat.uniforms.uOpacity.value = 0.88 + p * 0.22;

    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uDraw.value = drawProg;
    pMat.uniforms.uOpacity.value = 0.95 + p * 0.15;
    pMat.uniforms.uPulse.value = p;

    centerGlowMat.opacity = drawProg * (0.42 + p * 0.28);
    centerGlow.scale.set(1.35 + p * 0.36, 1.25 + p * 0.34, 1);

    const flash = smoothstep(16.08, 16.28, t) * (1.0 - smoothstep(16.32, 16.95, t));
    igniteFlare.visible = flash > 0.01;
    igniteFlareMat.opacity = flash * 0.82;
  }

  return { group, update };
}
