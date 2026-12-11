import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { clamp, createRNG, easeOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第六幕 V2（15.65s ~ 21.5s+）：
 * - 点亮心冠 lightHeart(t)：由两侧对称向上渐进绘出纤巧晶丝与 1600 颗编织星尘心冠
 * - 树顶的心跳 pulseHeart(t)：18.8s 起持续双搏心跳，并伴随向外荡开的极淡心形星尘涟漪
 */
export function createHeartScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(6006);

  group.position.set(0, TREE_METRICS.topY + 0.54, 0);

  // 参数心形函数：u=0 与 u=1 位于底部尖端，u=0.5 位于顶部心凹
  function sampleHeart(u) {
    const s = (u - 0.5) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(s), 3);
    const hy = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s);
    const scale = 0.0305;
    return new THREE.Vector3(hx * scale, (hy + 2.2) * scale, 0);
  }

  const curvePts = [];
  const N = 140;
  for (let i = 0; i <= N; i++) {
    curvePts.push(sampleHeart(i / N));
  }
  const heartCurve = new THREE.CatmullRomCurve3(curvePts, true);

  // 1. 纤巧冰丝核心管 + 柔光外晕管（支持由底部尖端向两侧渐进点亮）
  function createHeartTube(radius, colHex, maxAlpha) {
    const geo = new THREE.TubeGeometry(heartCurve, 160, radius, 8, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colHex) },
        uDraw: { value: 0 },
        uOpacity: { value: 0 },
        uMaxAlpha: { value: maxAlpha },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDraw;
        uniform float uOpacity;
        uniform float uMaxAlpha;
        varying vec2 vUv;
        void main() {
          // 从底部尖端（u=0 与 u=1）对称向顶部心凹（u=0.5）攀升点亮
          float distFromBottom = min(vUv.x, 1.0 - vUv.x) * 2.0; // 0=底尖, 1=顶凹
          if (distFromBottom > uDraw) discard;
          float tipBright = 1.25 + 0.65 * exp(-pow((uDraw - distFromBottom) * 12.0, 2.0));
          float radial = sin(vUv.y * 3.1415926);
          gl_FragColor = vec4(uColor * tipBright, pow(radial, 1.25) * uMaxAlpha * uOpacity);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), mat };
  }

  const coreTube = createHeartTube(0.020, 0xfff5fb, 0.96);
  const haloTube = createHeartTube(0.052, 0xff8ec8, 0.48);
  group.add(coreTube.mesh, haloTube.mesh);

  // 2. 1600 颗编织星尘心冠粒子（紧贴轮廓闪烁 + 内部薄纱微尘）
  const pCount = Math.floor(1600 * CONFIG.particleScale);
  const pPos = new Float32Array(pCount * 3);
  const pDist = new Float32Array(pCount); // 0=底尖, 1=顶凹
  const pSize = new Float32Array(pCount);
  const pPhase = new Float32Array(pCount);

  for (let i = 0; i < pCount; i++) {
    const u = rand();
    const pt = sampleHeart(u);
    const distFromBottom = Math.min(u, 1.0 - u) * 2.0;

    const mode = rand();
    if (mode < 0.72) {
      // 轮廓紧密编织冰晶星尘
      const jitter = 0.045;
      pPos[i * 3] = pt.x + (rand() - 0.5) * jitter * 2.0;
      pPos[i * 3 + 1] = pt.y + (rand() - 0.5) * jitter * 2.0;
      pPos[i * 3 + 2] = (rand() - 0.5) * 0.11;
      pSize[i] = 0.038 + Math.pow(rand(), 2.2) * 0.095;
    } else if (mode < 0.90) {
      // 外圈柔和粉雾星晕
      const expand = 1.04 + rand() * 0.18;
      pPos[i * 3] = pt.x * expand + (rand() - 0.5) * 0.06;
      pPos[i * 3 + 1] = pt.y * expand + (rand() - 0.5) * 0.06;
      pPos[i * 3 + 2] = (rand() - 0.5) * 0.18;
      pSize[i] = 0.05 + rand() * 0.09;
    } else {
      // 心腔内极淡微尘，保持中心通透暗空对比
      const shrink = 0.35 + rand() * 0.55;
      pPos[i * 3] = pt.x * shrink;
      pPos[i * 3 + 1] = pt.y * shrink;
      pPos[i * 3 + 2] = (rand() - 0.5) * 0.14;
      pSize[i] = 0.028 + rand() * 0.05;
    }
    pDist[i] = distFromBottom;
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
      uMap: { value: glowTex },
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
        vec3 p = position * (1.0 + uPulse * 0.065);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.55 + 0.45 * sin(uTime * 4.5 + aPhase);
        gl_PointSize = clamp(aSize * (1.0 + uPulse * 0.32) * 215.0 * uPixelRatio / max(-mv.z, 1.0), 1.2, 20.0);
        vAlpha = vis * twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.76, 0.92), vec3(1.0, 0.98, 1.0), tex.r);
        gl_FragColor = vec4(col * 1.38, tex.a * vAlpha * uOpacity * 0.95);
      }
    `,
  });
  group.add(new THREE.Points(pGeo, pMat));

  // 3. 心跳向外荡开的轻盈心形星尘涟漪圈（pulseHeart 专属细节）
  const rippleTube = createHeartTube(0.012, 0xffb8e0, 0.45);
  rippleTube.mat.uniforms.uDraw.value = 1.0;
  group.add(rippleTube.mesh);

  // 4. 柔和背景粉晕与点亮瞬间星芒
  const centerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xff9ad0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerGlow = new THREE.Sprite(centerGlowMat);
  centerGlow.scale.set(1.85, 1.65, 1);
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
  igniteFlare.scale.set(2.4, 1.8, 1);
  group.add(igniteFlare);

  const BEAT_PERIOD = 1.18;
  function heartbeat(dt) {
    const phase = (dt % BEAT_PERIOD) / BEAT_PERIOD;
    const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.06, 2));
    const beat2 = 0.60 * Math.exp(-Math.pow((phase - 0.28) / 0.072, 2));
    return { pulse: beat1 + beat2, phase };
  }

  function update(t) {
    const active = t >= 15.6;
    group.visible = active;
    if (!active) return;

    const drawProg = easeOutCubic(rangeProgress(t, 15.65, 16.48));
    const beatWeight = smoothstep(18.6, 19.2, t);
    const { pulse, phase } = heartbeat(Math.max(0, t - 18.6));
    const p = beatWeight * pulse;

    const s = (0.55 + 0.45 * drawProg) * (1.0 + p * 0.095);
    group.scale.setScalar(s);
    group.rotation.y = Math.sin(t * 0.65) * 0.12;

    coreTube.mat.uniforms.uDraw.value = drawProg;
    coreTube.mat.uniforms.uOpacity.value = 0.85 + p * 0.15;

    haloTube.mat.uniforms.uDraw.value = drawProg;
    haloTube.mat.uniforms.uOpacity.value = 0.72 + p * 0.45;

    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uDraw.value = drawProg;
    pMat.uniforms.uOpacity.value = 0.95;
    pMat.uniforms.uPulse.value = p;

    // 每次心跳向外荡开一圈渐隐的心形微光涟漪
    const rippleP = clamp((phase - 0.10) / 0.68, 0, 1);
    rippleTube.mesh.visible = beatWeight > 0.02 && rippleP > 0 && rippleP < 1;
    if (rippleTube.mesh.visible) {
      const rs = 1.0 + easeOutCubic(rippleP) * 0.42;
      rippleTube.mesh.scale.setScalar(rs);
      rippleTube.mat.uniforms.uOpacity.value = beatWeight * (1.0 - rippleP) * smoothstep(0.0, 0.12, rippleP) * 0.75;
    }

    centerGlowMat.opacity = drawProg * (0.28 + p * 0.26);
    centerGlow.scale.set(1.85 + p * 0.55, 1.65 + p * 0.5, 1);

    const flash = smoothstep(15.65, 15.88, t) * (1.0 - smoothstep(15.92, 16.6, t));
    igniteFlare.visible = flash > 0.01;
    igniteFlareMat.opacity = flash * 0.85;
  }

  return { group, update };
}
