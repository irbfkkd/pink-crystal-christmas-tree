import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TREE_METRICS } from './tree.js';
import { clamp, createRNG, easeInOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第五幕 V4（1:1 复刻 macro_tree_20.5 左图星河丝带）：
 * 1. 修正螺旋手性：正面（+Z）一律由左下向右上（/）斜掠攀升，共 3 道正面主光弧（约 2.32 圈）
 * 2. 真实 3D 树体遮挡：配合树冠立体松枝深度缓冲 + Shader 背面球面遮光衰减，绕到树背后的光带自然隐没于松枝之后，彻底告别“平面 Z 字交叉折线”！
 * 3. 星沙流苏质感：柔和羽化丝芯 + 5200 颗蓬松璀璨星尘与圆润珍珠微光斑组成的星河花环
 */
export function createRibbonScene(glowTex, flareTex) {
  const group = new THREE.Group();
  const rand = createRNG(5005);

  const { baseY, height, baseRadius } = TREE_METRICS;
  const turns = 2.46;
  const phiStart = -Math.PI * 0.42;
  const curvePts = [];
  const segCount = 280;

  function getConeRadiusAt(u) {
    const undulate = 0.94 + 0.06 * Math.sin(u * Math.PI * 16.0);
    const baseR = baseRadius * Math.pow(1.0 - u, 0.88) * undulate;
    return baseR * (1.0 - Math.pow(u, 7.0) * 0.88);
  }

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const y = baseY + 0.24 + u * (height - 0.10);
    const r = getConeRadiusAt(u);
    // x = sin(phi)*r, z = cos(phi)*r => phi 递增时在正面(z>0) x 从 -r 走向 +r（完美 / 斜率！）
    const phi = phiStart + u * Math.PI * 2 * turns;
    curvePts.push(new THREE.Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r));
  }

  const curve = new THREE.CatmullRomCurve3(curvePts);

  function buildSilkStripGeometry(curveObj, segments, halfWidth, tiltAngle) {
    const frames = curveObj.computeFrenetFrames(segments, false);
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const uvs = new Float32Array((segments + 1) * 2 * 2);
    const coneRs = new Float32Array((segments + 1) * 2);
    const indices = [];

    const cosA = Math.cos(tiltAngle);
    const sinA = Math.sin(tiltAngle);
    const dir = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const pt = curveObj.getPointAt(u);
      const cR = Math.max(getConeRadiusAt(u), 0.12);
      const N = frames.normals[i];
      const B = frames.binormals[i];

      dir.set(
        N.x * cosA + B.x * sinA,
        N.y * cosA + B.y * sinA,
        N.z * cosA + B.z * sinA
      ).normalize();

      const w = halfWidth * (1.12 - u * 0.42);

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

      coneRs[i * 2] = cR;
      coneRs[i * 2 + 1] = cR;

      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aConeR', new THREE.BufferAttribute(coneRs, 1));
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
      uPulse: { value: 0 },
      uBeatPhase: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aConeR;
      varying vec2 vUv;
      varying float vFrontMask;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // 树体背面自然遮挡衰减：z < 0 绕到树背后时柔和隐入松枝阴影中（树顶 u>0.88 渐减遮挡以便流畅接入心冠）
        float zNorm = worldPos.z / max(aConeR, 0.15);
        float occ = smoothstep(-0.35, 0.22, zNorm);
        vFrontMask = mix(occ, 1.0, smoothstep(0.84, 0.98, uv.x));
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      uniform float uPulse;
      uniform float uBeatPhase;
      varying vec2 vUv;
      varying float vFrontMask;

      void main() {
        if (vUv.x > uProgress) discard;

        float d = (vUv.y - 0.5) * 2.0;
        float wave = 0.12 * sin(vUv.x * 38.0 - uTime * 3.8);
        float dw = d - wave;

        float core = exp(-dw * dw * 14.0);
        float silkHalo = exp(-d * d * 2.8);

        float flow = 0.78 + 0.22 * sin(vUv.x * 26.0 - uTime * 4.5);
        float tipGlow = exp(-pow((uProgress - vUv.x) * 18.0, 2.0));
        // 心跳与许愿能量流波：自心冠(vUv.x=1)顺着螺旋光带缓缓流淌而下
        float beatWave = exp(-pow(((1.0 - uBeatPhase) - vUv.x) * 4.2, 2.0)) * uPulse;
        float endTaper = smoothstep(0.0, 0.06, vUv.x);

        vec3 colRose = vec3(1.0, 0.62, 0.84);
        vec3 colWhite = vec3(1.0, 0.98, 1.0);
        vec3 col = mix(colRose, colWhite, clamp(core * 0.88 + tipGlow * 0.5 + beatWave * 0.45, 0.0, 1.0));

        float occMask = 0.08 + 0.92 * vFrontMask;
        float alpha = ((core * 0.52 + silkHalo * 0.30) * (flow + beatWave * 0.35) * endTaper + tipGlow * silkHalo * 0.5) * occMask * uOpacity;
        gl_FragColor = vec4(col * (1.12 + tipGlow * 0.65 + beatWave * 0.35), alpha);
      }
    `,
  });

  const strip1 = new THREE.Mesh(buildSilkStripGeometry(curve, 300, 0.15, 0.25), silkMat);
  const strip2 = new THREE.Mesh(buildSilkStripGeometry(curve, 300, 0.15, 0.25 + Math.PI * 0.5), silkMat);
  group.add(strip1, strip2);

  // ===== 2. 5200 颗蓬松星河粒子带（核心星沙 + 璀璨珍珠大光点，背面同样受树冠遮挡！） =====
  const dustCount = Math.floor(5200 * CONFIG.particleScale);
  const dustPos = new Float32Array(dustCount * 3);
  const dustU = new Float32Array(dustCount);
  const dustConeR = new Float32Array(dustCount);
  const dustSize = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const u = rand();
    const pt = curve.getPointAt(u);
    const isGem = rand() < 0.08;
    const isCore = rand() < 0.68;
    const spread = (isCore ? 0.14 : 0.34) * (1.1 - u * 0.45);
    const drop = isCore ? (rand() - 0.5) * 0.05 : -rand() * 0.18;

    dustPos[i * 3] = pt.x + (rand() - 0.5) * spread * 2.0;
    dustPos[i * 3 + 1] = pt.y + (rand() - 0.5) * spread * 1.2 + drop;
    dustPos[i * 3 + 2] = pt.z + (rand() - 0.5) * spread * 2.0;
    dustU[i] = u;
    dustConeR[i] = Math.max(getConeRadiusAt(u), 0.12);
    dustSize[i] = isGem
      ? 0.16 + rand() * 0.14
      : isCore
        ? 0.042 + Math.pow(rand(), 2.0) * 0.085
        : 0.035 + rand() * 0.075;
    dustPhase[i] = rand() * Math.PI * 2;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aU', new THREE.BufferAttribute(dustU, 1));
  dustGeo.setAttribute('aConeR', new THREE.BufferAttribute(dustConeR, 1));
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
      uPulse: { value: 0 },
      uBeatPhase: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aU;
      attribute float aConeR;
      attribute float aSize;
      attribute float aPhase;

      uniform float uTime;
      uniform float uProgress;
      uniform float uPulse;
      uniform float uBeatPhase;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vHot;

      void main() {
        float visible = smoothstep(aU - 0.01, aU + 0.025, uProgress);
        vec3 p = position;
        p.y += sin(uTime * 1.8 + aPhase) * 0.025;
        vec4 worldPos = modelMatrix * vec4(p, 1.0);

        float zNorm = worldPos.z / aConeR;
        float occ = mix(smoothstep(-0.32, 0.25, zNorm), 1.0, smoothstep(0.84, 0.98, aU));

        vec4 mv = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.50 + 0.50 * pow(0.5 + 0.5 * sin(uTime * 4.0 + aPhase), 1.5);
        float tipBoost = exp(-pow((uProgress - aU) * 16.0, 2.0));
        float beatWave = exp(-pow(((1.0 - uBeatPhase) - aU) * 4.2, 2.0)) * uPulse;
        vHot = clamp(tipBoost + beatWave * 0.65, 0.0, 1.2);
        gl_PointSize = clamp(aSize * (1.0 + tipBoost * 0.75 + beatWave * 0.30) * 230.0 * uPixelRatio / max(-mv.z, 1.0), 1.5, 22.5);
        vAlpha = visible * (twinkle + beatWave * 0.25) * (0.06 + 0.94 * occ);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      varying float vHot;
      void main() {
        if (vAlpha < 0.01) discard;
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 8.0);
        float halo = exp(-r2 * 2.6) * 0.35;
        vec3 col = mix(vec3(1.0, 0.72, 0.90), vec3(1.0, 0.99, 1.0), clamp(core + vHot * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.28, (core + halo) * vAlpha * uOpacity * 0.88);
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
  headSprite.scale.set(1.35, 1.35, 1);
  group.add(headSprite);

  function update(t, wishBurst = 0) {
    const active = t >= 14.65;
    group.visible = active;
    if (!active) return;

    // 精确同步原视频光带爬升时间轴：14.78s 起步 -> 15.4s 刚绕过右下腰（~34%）-> 16.32s 登顶化心！
    const prog = easeInOutCubic(rangeProgress(t, 14.78, 16.32));
    const fadeIn = smoothstep(14.70, 14.95, t);

    const beatPhase = ((Math.max(0, t - 18.6)) % 1.18) / 1.18;
    const pulse = smoothstep(18.6, 19.2, t) * 0.42 + clamp(wishBurst, 0, 1) * 0.95;

    group.rotation.y = Math.sin((t - 14.7) * 0.35) * 0.05;

    silkMat.uniforms.uTime.value = t;
    silkMat.uniforms.uProgress.value = prog;
    silkMat.uniforms.uOpacity.value = fadeIn * 0.92;
    silkMat.uniforms.uPulse.value = pulse;
    silkMat.uniforms.uBeatPhase.value = beatPhase;

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uProgress.value = prog;
    dustMat.uniforms.uOpacity.value = fadeIn * 0.95;
    dustMat.uniforms.uPulse.value = pulse;
    dustMat.uniforms.uBeatPhase.value = beatPhase;

    const headOp = smoothstep(14.75, 14.95, t) * (1.0 - smoothstep(16.18, 16.55, t));
    headSprite.visible = headOp > 0.01;
    if (headSprite.visible) {
      headSprite.position.copy(curve.getPointAt(prog));
      headMat.opacity = headOp * 0.94;
    }
  }

  return { group, update };
}
