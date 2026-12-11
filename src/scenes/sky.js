import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRNG } from '../timeline.js';

/**
 * 背景层：深紫夜空 + 暗紫极光云带 + 闪烁星空 + 持续飘雪与景深花瓣
 */
export function createSkyScene(glowTex) {
  const group = new THREE.Group();
  const rand = createRNG(1001);

  // 1. 暗紫极光背景幕布（Shader）
  const auroraGeo = new THREE.PlaneGeometry(75, 42);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        // 柔和的波浪状暗紫极光带，位于画面中上方
        float wave1 = 0.64 + 0.08 * sin(uv.x * 4.2 + uTime * 0.18) + 0.04 * cos(uv.x * 8.0 - uTime * 0.12);
        float band1 = exp(-pow((uv.y - wave1) * 5.2, 2.0));

        float wave2 = 0.52 + 0.07 * cos(uv.x * 3.1 - uTime * 0.14);
        float band2 = exp(-pow((uv.y - wave2) * 4.5, 2.0));

        float n = fbm(vec2(uv.x * 3.2 + uTime * 0.05, uv.y * 2.6 - uTime * 0.03));
        float n2 = fbm(vec2(uv.x * 5.5 - uTime * 0.04, uv.y * 4.0));

        vec3 colDeep = vec3(0.002, 0.0004, 0.004);
        vec3 colPurple = vec3(0.038, 0.005, 0.032);
        vec3 colMagenta = vec3(0.072, 0.009, 0.048);

        float aurora = (band1 * n * 0.9 + band2 * n2 * 0.5);
        // 地平线以下渐暗至纯黑紫
        float horizonFade = smoothstep(0.32, 0.58, uv.y) * smoothstep(0.98, 0.72, uv.y);
        vec3 col = colDeep + mix(colPurple, colMagenta, n) * aurora * horizonFade * 0.85 * uIntensity;

        // 树底极微弱紫晕
        float groundGlow = exp(-pow((uv.x - 0.5) * 3.4, 2.0)) * exp(-pow((uv.y - 0.16) * 6.5, 2.0));
        col += vec3(0.025, 0.003, 0.018) * groundGlow * 0.6;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(0, 0.5, -24);
  group.add(auroraMesh);

  // 2. 远景星空粒子
  const starCount = Math.floor(650 * CONFIG.particleScale);
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSize = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rand() - 0.5) * 46;
    starPos[i * 3 + 1] = (rand() - 0.5) * 28;
    starPos[i * 3 + 2] = -6 - rand() * 16;
    starPhase[i] = rand() * Math.PI * 2;
    starSize[i] = 1.2 + Math.pow(rand(), 3.0) * 4.0;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.45 + 0.55 * sin(uTime * 1.8 + aPhase);
        vAlpha = twinkle * 0.78;
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mv.z, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = exp(-d * d * 18.0);
        vec3 col = mix(vec3(1.0, 0.78, 0.92), vec3(1.0), core);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // 3. 飘雪与前景景深雪花（确定性位置函数，支持任意 t 跳转）
  const snowCount = Math.floor(420 * CONFIG.particleScale);
  const snowBase = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount * 3);
  const snowSize = new Float32Array(snowCount);
  const snowPos = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowBase[i * 3] = (rand() - 0.5) * 26;
    snowBase[i * 3 + 1] = (rand() - 0.5) * 16;
    snowBase[i * 3 + 2] = -7 + rand() * 14;
    snowVel[i * 3] = (rand() - 0.5) * 0.42; // x drift
    snowVel[i * 3 + 1] = 0.45 + rand() * 0.85; // y fall speed
    snowVel[i * 3 + 2] = rand() * Math.PI * 2; // sway phase
    snowSize[i] = 0.08 + Math.pow(rand(), 2.4) * 0.24;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));

  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: glowTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 0.75 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.2);
        gl_PointSize = clamp(aSize * 210.0 * uPixelRatio / dist, 1.5, 22.0);
        vAlpha = smoothstep(22.0, 4.0, dist) * smoothstep(0.6, 2.5, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.85, 0.94), vec3(1.0), tex.r);
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  group.add(snowPoints);

  function update(t) {
    auroraMat.uniforms.uTime.value = t;
    starMat.uniforms.uTime.value = t;

    // 前 2.2 秒在星门/隧道中，雪花稍弱；树出现后完全显现
    snowMat.uniforms.uOpacity.value = t < 2.5 ? 0.28 : 0.78;

    const attr = snowGeo.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < snowCount; i++) {
      const bx = snowBase[i * 3];
      const by = snowBase[i * 3 + 1];
      const bz = snowBase[i * 3 + 2];
      const vx = snowVel[i * 3];
      const vy = snowVel[i * 3 + 1];
      const ph = snowVel[i * 3 + 2];

      let x = bx + vx * t + Math.sin(t * 0.7 + ph) * 0.45;
      let y = by - vy * t;
      // 环绕边界 [-8, 8] x [-13, 13]
      x = ((((x + 13) % 26) + 26) % 26) - 13;
      y = ((((y + 8) % 16) + 16) % 16) - 8;

      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = bz;
    }
    attr.needsUpdate = true;
  }

  return { group, update };
}
