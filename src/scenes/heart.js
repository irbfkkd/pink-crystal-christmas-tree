import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { createRNG, easeOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第六幕（15.65s ~ 21.5s+）：
 * - 点亮心冠 lightHeart(t)：树顶星化为立体发光粒子爱心
 * - 树顶的心跳 pulseHeart(t)：18.8s 起持续柔和双搏心跳脉动
 */
export function createHeartScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(6006);

  // 爱心位于树顶正上方
  group.position.set(0, TREE_METRICS.topY + 0.56, 0);

  // 参数心形函数（底部尖端在 y = -0.52，顶部双峰在 y ≈ +0.42）
  function sampleHeart(u) {
    // u in [0, 1] 从底部尖端出发绕一圈
    const s = (u - 0.5) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(s), 3);
    const hy = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s);
    const scale = 0.0315;
    return new THREE.Vector3(hx * scale, (hy + 2.2) * scale, 0);
  }

  // 构建闭合心形曲线
  const curvePts = [];
  const N = 120;
  for (let i = 0; i <= N; i++) {
    curvePts.push(sampleHeart(i / N));
  }
  const heartCurve = new THREE.CatmullRomCurve3(curvePts, true);

  // 1. 发光核心轮廓管
  const coreGeo = new THREE.TubeGeometry(heartCurve, 140, 0.024, 8, true);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff2fa,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  // 外层粉色柔光管
  const haloGeo = new THREE.TubeGeometry(heartCurve, 140, 0.052, 8, true);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xff8ec8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  group.add(haloMesh);

  // 2. 沿心形轮廓与内部弥散的星尘粒子
  const pCount = Math.floor(680 * CONFIG.particleScale);
  const pPos = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const pPhase = new Float32Array(pCount);

  for (let i = 0; i < pCount; i++) {
    const u = rand();
    const pt = sampleHeart(u);
    const isInnerFill = rand() < 0.25;
    if (isInnerFill) {
      const shrink = 0.25 + rand() * 0.72;
      pPos[i * 3] = pt.x * shrink;
      pPos[i * 3 + 1] = pt.y * shrink;
      pPos[i * 3 + 2] = (rand() - 0.5) * 0.22;
      pSize[i] = 0.04 + rand() * 0.08;
    } else {
      const jitter = 0.065;
      pPos[i * 3] = pt.x + (rand() - 0.5) * jitter * 2.0;
      pPos[i * 3 + 1] = pt.y + (rand() - 0.5) * jitter * 2.0;
      pPos[i * 3 + 2] = (rand() - 0.5) * 0.16;
      pSize[i] = 0.055 + Math.pow(rand(), 2.0) * 0.13;
    }
    pPhase[i] = rand() * Math.PI * 2;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));

  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPulse: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uMap: { value: glowTex },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPulse;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 p = position * (1.0 + uPulse * 0.06);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.65 + 0.35 * sin(uTime * 4.5 + aPhase);
        gl_PointSize = clamp(aSize * (1.0 + uPulse * 0.35) * 235.0 * uPixelRatio / max(-mv.z, 1.0), 1.5, 22.0);
        vAlpha = twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.78, 0.92), vec3(1.0), tex.r);
        gl_FragColor = vec4(col * 1.3, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const heartParticles = new THREE.Points(pGeo, pMat);
  group.add(heartParticles);

  // 3. 中心柔光与点亮瞬间闪光
  const centerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb3dc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerGlow = new THREE.Sprite(centerGlowMat);
  centerGlow.scale.set(2.1, 1.9, 1);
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
  igniteFlare.scale.set(2.8, 2.2, 1);
  group.add(igniteFlare);

  // 双搏心跳曲线（lub-dub）
  function heartbeat(t) {
    const period = 1.15;
    const phase = (t % period) / period;
    const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.065, 2));
    const beat2 = 0.62 * Math.exp(-Math.pow((phase - 0.28) / 0.075, 2));
    return beat1 + beat2;
  }

  function update(t) {
    const active = t >= 15.6;
    group.visible = active;
    if (!active) return;

    const appear = easeOutCubic(rangeProgress(t, 15.65, 16.5));
    const beatActive = smoothstep(18.6, 19.2, t);
    const pulse = beatActive * heartbeat(Math.max(0, t - 18.6));

    // 点亮时的绽放与持续心跳缩放
    const s = (0.25 + 0.75 * appear) * (1.0 + pulse * 0.11);
    group.scale.setScalar(s);

    // 轻微呼吸晃动
    group.rotation.y = Math.sin(t * 0.7) * 0.14;

    coreMat.opacity = appear * (0.9 + pulse * 0.1);
    haloMat.opacity = appear * (0.52 + pulse * 0.35);

    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uOpacity.value = appear * 0.96;
    pMat.uniforms.uPulse.value = pulse;

    centerGlowMat.opacity = appear * (0.38 + pulse * 0.32);
    centerGlow.scale.set(2.1 + pulse * 0.7, 1.9 + pulse * 0.65, 1);

    // 点亮瞬间耀斑（15.65s ~ 16.6s）
    const flash = smoothstep(15.65, 15.9, t) * (1.0 - smoothstep(15.95, 16.65, t));
    igniteFlare.visible = flash > 0.01;
    igniteFlareMat.opacity = flash * 0.92;
  }

  return { group, update };
}
