import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { createRNG, easeInOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第五幕（14.0s ~ 21.5s+）：光带绕枝 windRibbon(t)
 * - 沿圣诞树外轮廓由底至顶螺旋缠绕 3.6 圈的发光白色/粉光带
 * - 伴随光带流淌的璀璨星尘粒子尾迹
 */
export function createRibbonScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(5005);

  const { baseY, height, baseRadius } = TREE_METRICS;
  const turns = 3.55;
  const curvePts = [];
  const segCount = 220;

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount; // 0=底, 1=顶
    const y = baseY + 0.15 + u * (height + 0.12);
    const r = (baseRadius * Math.pow(1.0 - u, 1.02) + 0.08) * (1.0 - Math.pow(u, 8.0) * 0.85);
    const angle = u * Math.PI * 2 * turns - 1.1;
    curvePts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(curvePts);

  // 1. 发光能量光带主干（Shader 渐进绘制 + 能量流光）
  const tubeGeo = new THREE.TubeGeometry(curve, 260, 0.044, 8, false);
  const tubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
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
      uniform float uProgress;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        float head = uProgress;
        if (vUv.x > head) discard;

        // 末端柔滑淡入 + 头部高亮
        float tipGlow = exp(-pow((head - vUv.x) * 18.0, 2.0));
        float tailFade = smoothstep(0.0, 0.08, vUv.x);
        float flow = 0.78 + 0.22 * sin(vUv.x * 32.0 - uTime * 5.2);

        // 径向中心最亮
        float core = sin(vUv.y * 3.1415926);
        vec3 colPink = vec3(1.0, 0.68, 0.88);
        vec3 colWhite = vec3(1.0, 0.97, 1.0);
        vec3 col = mix(colPink, colWhite, clamp(core * 0.85 + tipGlow * 0.6, 0.0, 1.0));

        float alpha = (0.76 * flow + tipGlow * 0.85) * tailFade * uOpacity;
        gl_FragColor = vec4(col * (1.42 + tipGlow * 0.9), alpha);
      }
    `,
  });
  const ribbonMesh = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(ribbonMesh);

  // 2. 光带周围漂浮的细碎星尘尾迹
  const dustCount = Math.floor(2400 * CONFIG.particleScale);
  const dustPos = new Float32Array(dustCount * 3);
  const dustU = new Float32Array(dustCount);
  const dustSize = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const u = rand();
    const pt = curve.getPoint(u);
    const spread = 0.22 * (1.0 - u * 0.45);
    dustPos[i * 3] = pt.x + (rand() - 0.5) * spread * 2.0;
    dustPos[i * 3 + 1] = pt.y + (rand() - 0.5) * spread * 1.4;
    dustPos[i * 3 + 2] = pt.z + (rand() - 0.5) * spread * 2.0;
    dustU[i] = u;
    dustSize[i] = 0.05 + Math.pow(rand(), 2.2) * 0.14;
    dustPhase[i] = rand() * Math.PI * 2;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aU', new THREE.BufferAttribute(dustU, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uMap: { value: glowTex },
    },
    vertexShader: /* glsl */ `
      attribute float aU;
      attribute float aSize;
      attribute float aPhase;

      uniform float uTime;
      uniform float uProgress;
      uniform float uPixelRatio;

      varying float vAlpha;

      void main() {
        float visible = smoothstep(aU - 0.015, aU + 0.025, uProgress);
        vec3 p = position;
        p.y += sin(uTime * 1.8 + aPhase) * 0.035;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.55 + 0.45 * sin(uTime * 3.8 + aPhase);
        float tipBoost = 1.0 + 0.8 * exp(-pow((uProgress - aU) * 14.0, 2.0));
        gl_PointSize = clamp(aSize * tipBoost * 240.0 * uPixelRatio / max(-mv.z, 1.0), 1.0, 22.0);
        vAlpha = visible * twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.76, 0.92), vec3(1.0), tex.r);
        gl_FragColor = vec4(col * 1.2, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const ribbonDust = new THREE.Points(dustGeo, dustMat);
  group.add(ribbonDust);

  // 3. 光带行进前端的璀璨流星光头
  const headMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xfff0fa,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headSprite = new THREE.Sprite(headMat);
  headSprite.scale.set(1.5, 1.5, 1);
  group.add(headSprite);

  function update(t) {
    const active = t >= 13.95;
    group.visible = active;
    if (!active) return;

    // 14.0s ~ 15.75s 从底部螺旋缠绕至树顶
    const prog = easeInOutCubic(rangeProgress(t, 14.05, 15.78));
    const fadeIn = smoothstep(14.0, 14.25, t);

    // 与树体保持轻微同步旋转
    group.rotation.y = (t - 14.0) * 0.06;

    tubeMat.uniforms.uTime.value = t;
    tubeMat.uniforms.uProgress.value = prog;
    tubeMat.uniforms.uOpacity.value = fadeIn * 0.92;

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uProgress.value = prog;
    dustMat.uniforms.uOpacity.value = fadeIn * 0.88;

    // 领航光头在缠绕期最亮，到达顶端点燃爱心后柔和淡出
    const headOp = smoothstep(14.05, 14.25, t) * (1.0 - smoothstep(15.65, 16.2, t));
    headSprite.visible = headOp > 0.01;
    if (headSprite.visible) {
      const pt = curve.getPoint(prog);
      headSprite.position.copy(pt);
      headMat.opacity = headOp * 0.95;
    }
  }

  return { group, update };
}
