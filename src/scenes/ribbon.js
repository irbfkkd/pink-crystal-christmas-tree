import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { createRNG, easeInOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第五幕 V2（14.0s ~ 21.5s+）：光带绕枝 windRibbon(t)
 * - 摒弃生硬塑料圆管，改用“双交叉柔边高斯羽化丝绸光带 + 4200 颗流沙星尘粒子带”
 * - 半径随高度做微幅起伏，自然穿插于前排松枝之间，营造真实前后景深穿插感
 * - 首尾两端柔滑收细，避免树顶与爱心衔接处过曝结块
 */
export function createRibbonScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(5005);

  const { baseY, height, baseRadius } = TREE_METRICS;
  // 2.65 圈从树底左下侧横掠而起，至树顶自然汇入心冠（1:1 对齐 pair_20.5 左图光带轨迹）
  const turns = 2.65;
  const curvePts = [];
  const segCount = 260;

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const y = baseY + 0.18 + u * (height - 0.08);
    const undulate = 0.92 + 0.07 * Math.sin(u * Math.PI * 18.0);
    const baseR = baseRadius * Math.pow(1.0 - u, 0.88) * undulate;
    const r = baseR * (1.0 - Math.pow(u, 6.5) * 0.86);
    const angle = u * Math.PI * 2 * turns - 3.15;
    curvePts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(curvePts);

  // 构建正交双交叉柔边丝带网格（任意视角都呈柔和羽化丝带，无硬边圆管感）
  function buildSilkStripGeometry(curveObj, segments, halfWidth, tiltAngle) {
    const frames = curveObj.computeFrenetFrames(segments, false);
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const uvs = new Float32Array((segments + 1) * 2 * 2);
    const indices = [];

    const cosA = Math.cos(tiltAngle);
    const sinA = Math.sin(tiltAngle);
    const dir = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const pt = curveObj.getPointAt(u);
      const N = frames.normals[i];
      const B = frames.binormals[i];

      dir.set(
        N.x * cosA + B.x * sinA,
        N.y * cosA + B.y * sinA,
        N.z * cosA + B.z * sinA
      ).normalize();

      // 越往树顶丝带越纤巧
      const w = halfWidth * (1.1 - u * 0.52);

      positions[i * 6] = pt.x - dir.x * w;
      positions[i * 6 + 1] = pt.y - dir.y * w;
      positions[i * 6 + 2] = pt.z - dir.z * w;
      positions[i * 6 + 3] = pt.x + dir.x * w;
      positions[i * 6 + 4] = pt.y + dir.y * w;
      positions[i * 6 + 5] = pt.z + dir.z * w;

      uvs[i * 4] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;

      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  const silkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
        if (vUv.x > uProgress) discard;

        // 横截面柔和双高斯：纤细亮白丝芯 + 宽幅樱花粉光雾羽化边缘
        float d = (vUv.y - 0.5) * 2.0;
        // 丝绸微幅扭动流波
        float wave = 0.14 * sin(vUv.x * 42.0 - uTime * 4.2);
        float dw = d - wave;

        float core = exp(-dw * dw * 22.0);
        float silkHalo = exp(-d * d * 3.4);

        // 流动能量明暗纹理
        float flow = 0.72 + 0.28 * sin(vUv.x * 28.0 - uTime * 4.8) * cos(vUv.x * 64.0 - uTime * 2.5);
        float tipGlow = exp(-pow((uProgress - vUv.x) * 20.0, 2.0));

        // 首尾柔滑渐隐（顶部与心冠柔顺过渡，不结白块）
        float endTaper = smoothstep(0.0, 0.07, vUv.x) * (1.0 - 0.35 * smoothstep(0.92, 1.0, vUv.x));

        vec3 colRose = vec3(0.98, 0.56, 0.80);
        vec3 colWhite = vec3(1.0, 0.97, 1.0);
        vec3 col = mix(colRose, colWhite, clamp(core * 0.9 + tipGlow * 0.5, 0.0, 1.0));

        float alpha = (core * 0.62 + silkHalo * 0.26) * flow * endTaper * uOpacity + tipGlow * silkHalo * 0.55 * uOpacity;
        gl_FragColor = vec4(col * (1.05 + tipGlow * 0.7), alpha);
      }
    `,
  });

  const strip1 = new THREE.Mesh(buildSilkStripGeometry(curve, 300, 0.16, 0.25), silkMat);
  const strip2 = new THREE.Mesh(buildSilkStripGeometry(curve, 300, 0.16, 0.25 + Math.PI * 0.5), silkMat);
  group.add(strip1, strip2);

  // ===== 2. 高密度星河细沙尾迹粒子（4200 颗，带微垂星尘流苏感） =====
  const dustCount = Math.floor(4200 * CONFIG.particleScale);
  const dustPos = new Float32Array(dustCount * 3);
  const dustU = new Float32Array(dustCount);
  const dustSize = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const u = rand();
    const pt = curve.getPointAt(u);
    // 高斯聚拢在丝带附近，少量向下微垂散落如星沙
    const isCoreDust = rand() < 0.68;
    const spread = (isCoreDust ? 0.11 : 0.30) * (1.08 - u * 0.48);
    const drop = isCoreDust ? 0 : -rand() * 0.16;

    dustPos[i * 3] = pt.x + (rand() - 0.5) * spread * 2.0;
    dustPos[i * 3 + 1] = pt.y + (rand() - 0.5) * spread * 1.3 + drop;
    dustPos[i * 3 + 2] = pt.z + (rand() - 0.5) * spread * 2.0;
    dustU[i] = u;
    dustSize[i] = isCoreDust ? 0.036 + Math.pow(rand(), 2.2) * 0.095 : 0.05 + Math.pow(rand(), 2.4) * 0.14;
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
      varying float vHot;

      void main() {
        float visible = smoothstep(aU - 0.01, aU + 0.025, uProgress);
        vec3 p = position;
        p.y += sin(uTime * 1.9 + aPhase) * 0.028;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * 4.2 + aPhase), 1.6);
        float tipBoost = exp(-pow((uProgress - aU) * 16.0, 2.0));
        vHot = tipBoost;
        gl_PointSize = clamp(aSize * (1.0 + tipBoost * 0.85) * 215.0 * uPixelRatio / max(-mv.z, 1.0), 1.0, 20.0);
        vAlpha = visible * twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vHot;
      void main() {
        if (vAlpha < 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.72, 0.90), vec3(1.0, 0.98, 1.0), clamp(tex.r + vHot * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.15, tex.a * vAlpha * uOpacity * 0.78);
      }
    `,
  });
  group.add(new THREE.Points(dustGeo, dustMat));

  // ===== 3. 领航流星光头 =====
  const headMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xfff0fa,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headSprite = new THREE.Sprite(headMat);
  headSprite.scale.set(1.4, 1.4, 1);
  group.add(headSprite);

  function update(t) {
    const active = t >= 13.95;
    group.visible = active;
    if (!active) return;

    const prog = easeInOutCubic(rangeProgress(t, 14.05, 15.78));
    const fadeIn = smoothstep(14.0, 14.25, t);

    // 与圣诞树自转柔和协同
    group.rotation.y = (t - 14.0) * 0.10;

    silkMat.uniforms.uTime.value = t;
    silkMat.uniforms.uProgress.value = prog;
    silkMat.uniforms.uOpacity.value = fadeIn * 0.88;

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uProgress.value = prog;
    dustMat.uniforms.uOpacity.value = fadeIn * 0.92;

    const headOp = smoothstep(14.05, 14.25, t) * (1.0 - smoothstep(15.65, 16.15, t));
    headSprite.visible = headOp > 0.01;
    if (headSprite.visible) {
      headSprite.position.copy(curve.getPointAt(prog));
      headMat.opacity = headOp * 0.92;
    }
  }

  return { group, update };
}
