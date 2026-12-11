import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalShardGeometry } from '../utils/textures.js';
import {
  clamp,
  createRNG,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  easeOutQuart,
  lerp,
  rangeProgress,
  smoothstep,
} from '../timeline.js';

export const TREE_METRICS = {
  baseY: -2.88,
  topY: 3.32,
  height: 6.20,
  baseRadius: 2.56,
};

/**
 * 核心主体 V3（逐像素对齐 pair_7.4 / pair_9.1 / pair_12.8 / pair_20.5 左图）：
 * 1. 精确树体比例与画面留白：高宽比与底边星尘裙完全对齐原视频，绝不裁切底边
 * 2. 46000 颗绵密蓬松的樱花玫瑰粉微晶星尘云填满整棵松树体积（无生硬断层黑缝）+ 外溢星雾 + 树底星尘底座
 * 3. 内嵌于星尘树冠中的 ~420 枚高亮白粉发光冰晶棱片 + ~520 枚深玫瑰内层晶簇（不再像裸露枯枝）
 * 4. ~280 颗柔和发光圆斑星灯（Fairy Bokeh Lights）错落点缀
 * 5. 炸裂阶段（scatter）：纯黑深邃宇宙底色 + 恒定极细宽度的断续双层粉白椭圆冲击波环 + 切面锐利的哑光玫瑰粉大碎晶
 * 6. 重组阶段（gather）：螺旋星尘龙卷风盘旋聚拢
 */
export function createTreeScene(glowTex, flareTex, mistTex, sparkleTex) {
  const group = new THREE.Group();
  const rand = createRNG(20251225);

  const { baseY, topY, height, baseRadius } = TREE_METRICS;

  // 生成自然起伏的松树簇团锚点（采用圆锥表面积均匀采样 1 - pow(r, 0.56)，彻底消除树顶过亮与树底稀疏！）
  const tufts = [];
  const tuftCount = 240;
  for (let i = 0; i < tuftCount; i++) {
    const frac = (i + 0.5) / tuftCount;
    const u = (1.0 - Math.pow(1.0 - frac, 0.58)) * 0.96 + 0.02;
    const y0 = baseY + u * height;
    // 自然参差的松枝层浪，使外轮廓有真实的松枝分叉起伏而非光滑几何圆锥
    const tierWave = 0.82 + 0.20 * Math.sin(u * Math.PI * 13.0) + 0.08 * Math.cos(u * Math.PI * 27.0 + i);
    const maxR = baseRadius * Math.pow(1.0 - u, 0.88) * tierWave;
    const azimuth = i * 2.3999632 + (rand() - 0.5) * 0.22;
    const len = maxR * (0.82 + rand() * 0.26);
    const droop = (0.20 + rand() * 0.16) * (1.0 - u * 0.55);
    tufts.push({ u, y0, azimuth, len, droop, maxR });
  }

  // ===== 1. 树心柔和深玫瑰体积底光（仅在成树态提供柔和暖玫瑰底色，炸裂时完全归零不泛白雾） =====
  const mistCount = Math.floor(900 * CONFIG.particleScale);
  const mistPos = new Float32Array(mistCount * 3);
  const mistSize = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    const u = Math.pow(rand(), 0.85);
    const y = baseY + 0.2 + u * (height - 0.4);
    const r = baseRadius * Math.pow(1.0 - u, 0.94) * 0.62 * Math.pow(rand(), 0.55);
    const a = rand() * Math.PI * 2;
    mistPos[i * 3] = Math.cos(a) * r;
    mistPos[i * 3 + 1] = y;
    mistPos[i * 3 + 2] = Math.sin(a) * r;
    mistSize[i] = (0.42 + rand() * 0.45) * (1.1 - u * 0.5);
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  mistGeo.setAttribute('aSize', new THREE.BufferAttribute(mistSize, 1));
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: mistTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 0 },
      uCharge: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * 200.0 * uPixelRatio / max(-mv.z, 1.2), 4.0, 56.0);
        vAlpha = 0.055;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uCharge;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.58, 0.11, 0.36), vec3(1.0, 0.78, 0.90), uCharge * 0.8);
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const coreMist = new THREE.Points(mistGeo, mistMat);
  group.add(coreMist);

  // ===== 2. 46000 颗绵密蓬松的樱花玫瑰粉星尘云（圣诞树核心视觉肌理） =====
  const pCount = Math.floor(46000 * CONFIG.particleScale);
  const treePos = new Float32Array(pCount * 3);
  const cloudPos = new Float32Array(pCount * 3);
  const scatterPos = new Float32Array(pCount * 3);
  const pColor = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const pSeed = new Float32Array(pCount);

  const cWine = new THREE.Color(0x7d1c4e);
  const cRose = new THREE.Color(0xd15896);
  const cSakura = new THREE.Color(0xf5a0cc);
  const cFrost = new THREE.Color(0xffe6f4);
  const cWhite = new THREE.Color(0xffffff);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    let tx, ty, tz, surfaceFactor = 0;
    const mode = rand();

    if (mode < 0.82) {
      // 82% 紧密围绕参差松枝团生长（随松枝自然外伸，彻底消除外圈人工几何圆锥壳边界！）
      const tuft = tufts[Math.floor(rand() * tufts.length)];
      const s = Math.pow(rand(), 0.62);
      const r = tuft.len * (0.08 + 0.94 * s);
      const puff = (0.16 + 0.22 * (1.0 - tuft.u * 0.55)) * (0.4 + 0.6 * Math.sin(s * Math.PI));
      const a = tuft.azimuth + (rand() - 0.5) * 0.36;

      tx = Math.cos(a) * r + (rand() - 0.5) * puff;
      ty = tuft.y0 - tuft.droop * Math.pow(s, 1.3) + (rand() - 0.5) * puff * 1.05;
      tz = Math.sin(a) * r + (rand() - 0.5) * puff;
      surfaceFactor = s;
    } else if (mode < 0.91) {
      // 9% 围绕各松枝尖端向外飘散的轻盈飞星（依附于 tuft.len，保留参差松树轮廓）
      const tuft = tufts[Math.floor(rand() * tufts.length)];
      const r = tuft.len * (0.96 + Math.pow(rand(), 1.6) * 0.26);
      const a = tuft.azimuth + (rand() - 0.5) * 0.48;
      tx = Math.cos(a) * r;
      ty = tuft.y0 - tuft.droop + (rand() - 0.5) * 0.34;
      tz = Math.sin(a) * r;
      surfaceFactor = 0.9;
    } else {
      // 9% 树底柔和渐隐的星尘雪裙底座
      const r = Math.pow(rand(), 0.62) * (baseRadius * 0.96);
      const a = rand() * Math.PI * 2;
      const radialFade = 1.0 - r / (baseRadius * 1.02);
      tx = Math.cos(a) * r;
      ty = baseY + 0.06 - Math.pow(rand(), 1.3) * (0.28 + radialFade * 0.44);
      tz = Math.sin(a) * r;
      surfaceFactor = 0.45;
    }

    treePos[i * 3] = tx;
    treePos[i * 3 + 1] = ty;
    treePos[i * 3 + 2] = tz;

    // 初始聚树前星云球
    const cPhi = Math.acos(2 * rand() - 1);
    const cTheta = rand() * Math.PI * 2;
    const cRad = 0.7 + Math.pow(rand(), 0.65) * 4.8;
    cloudPos[i * 3] = Math.sin(cPhi) * Math.cos(cTheta) * cRad;
    cloudPos[i * 3 + 1] = Math.cos(cPhi) * cRad * 0.85 + 0.25;
    cloudPos[i * 3 + 2] = Math.sin(cPhi) * Math.sin(cTheta) * cRad;

    // 炸裂扩散位置（中心保留丰富玫瑰星尘簇，外围扩散至深空）
    const sPhi = Math.acos(2 * rand() - 1);
    const sTheta = rand() * Math.PI * 2;
    const sRad = 0.35 + Math.pow(rand(), 1.25) * 7.2;
    scatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.18;
    scatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.92 + 0.15;
    scatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad * 1.08;

    const sp = rand();
    if (sp > 0.945) {
      tmpCol.copy(cWhite);
    } else if (sp > 0.72) {
      tmpCol.copy(cSakura).lerp(cFrost, surfaceFactor * 0.8 + rand() * 0.2);
    } else if (sp > 0.34) {
      tmpCol.copy(cRose).lerp(cSakura, rand());
    } else {
      tmpCol.copy(cWine).lerp(cRose, rand());
    }
    pColor[i * 3] = tmpCol.r;
    pColor[i * 3 + 1] = tmpCol.g;
    pColor[i * 3 + 2] = tmpCol.b;

    // 饱满蓬松的星尘点径 + 璀璨圆斑星光
    pSize[i] = sp > 0.96 ? 0.22 + rand() * 0.18 : 0.075 + rand() * 0.095;
    pSeed[i] = rand();
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(treePos, 3));
  particleGeo.setAttribute('aCloudPos', new THREE.BufferAttribute(cloudPos, 3));
  particleGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPos, 3));
  particleGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
  particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  const particleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uForm: { value: 0 },
      uScatter: { value: 0 },
      uSwirl: { value: 0 },
      uVortexGather: { value: 0 },
      uCharge: { value: 0 },
      uRibbonY: { value: -99.0 },
      uRibbonBoost: { value: 0.0 },
      uOpacity: { value: 0 },
      uMap: { value: glowTex },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCloudPos;
      attribute vec3 aScatterPos;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uForm;
      uniform float uScatter;
      uniform float uSwirl;
      uniform float uVortexGather;
      uniform float uCharge;
      uniform float uRibbonY;
      uniform float uRibbonBoost;

      varying vec3 vColor;
      varying float vAlpha;

      mat2 rot2(float a) {
        float c = cos(a);
        float s = sin(a);
        return mat2(c, -s, s, c);
      }

      void main() {
        float heightNorm = clamp((position.y + 3.0) / 6.4, 0.0, 1.0);
        float f = clamp((uForm * 1.25 - heightNorm * 0.16 - aSeed * 0.14), 0.0, 1.0);
        f = f * f * (3.0 - 2.0 * f);
        vec3 pos = mix(aCloudPos, position, f);

        float sc = clamp(uScatter * (0.86 + aSeed * 0.28), 0.0, 1.0);
        if (uVortexGather > 0.001) {
          float funnelR = mix(length(position.xz) + 0.25, length(aScatterPos.xz) * 0.52, sc);
          float baseAng = atan(position.z, position.x) + uVortexGather * (4.8 + aSeed * 2.4);
          vec3 vortexPos = vec3(
            cos(baseAng) * funnelR,
            mix(position.y, aScatterPos.y * 0.78, sc),
            sin(baseAng) * funnelR
          );
          pos = mix(mix(pos, aScatterPos, sc), vortexPos, uVortexGather * 0.72);
        } else {
          pos = mix(pos, aScatterPos, sc);
        }

        pos.xz = rot2(uSwirl * (1.0 - f)) * pos.xz;

        if (uCharge > 0.001) {
          pos *= (1.0 - uCharge * 0.045);
          pos += vec3(
            sin(uTime * 34.0 + aSeed * 60.0),
            cos(uTime * 30.0 + aSeed * 45.0),
            sin(uTime * 28.0 + aSeed * 52.0)
          ) * uCharge * 0.025;
        }

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec4 mv = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.62 + 0.38 * sin(uTime * (2.5 + aSeed * 3.8) + aSeed * 25.0);
        float dist = max(-mv.z, 1.0);

        float ribGlow = 0.0;
        if (uRibbonBoost > 0.001) {
          float dy = abs(worldPos.y - uRibbonY);
          ribGlow = exp(-dy * dy * 2.4) * uRibbonBoost * 0.45;
        }

        gl_PointSize = clamp(aSize * (1.0 + uCharge * 0.32 + ribGlow * 0.22) * 340.0 * uPixelRatio / dist, 2.4, 28.0);

        vec3 baseC = mix(aColor, aColor * 0.62, sc * 0.65);
        vColor = mix(baseC, vec3(1.0, 0.95, 0.99), clamp(uCharge * 0.78 + ribGlow * 0.55, 0.0, 1.0));
        vAlpha = twinkle * (0.34 - sc * 0.10 + uCharge * 0.24) * smoothstep(28.0, 3.5, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        // 解析式双层高斯光点：饱满绵密不发虚，彻底解决贴图采样过小导致星尘隐形的问题！
        float body = exp(-r2 * 2.8);
        float core = exp(-r2 * 10.0);
        vec3 col = vColor * (0.88 + core * 0.48);
        gl_FragColor = vec4(col, (body * 0.75 + core * 0.35) * vAlpha * uOpacity);
      }
    `,
  });

  const treeParticles = new THREE.Points(particleGeo, particleMat);
  group.add(treeParticles);

  // ===== 3. 伸至松枝末梢的羽状分叉凝霜冰晶松针（1350 枚，塑造边缘精致松针分叉与树身闪亮霜条） =====
  const needleCount = Math.floor(1350 * CONFIG.particleScale);
  const needleGeo = createCrystalShardGeometry(0.017, 0.33, 5);
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xffd8ec,
    emissive: 0xd4629e,
    emissiveIntensity: 0.58,
    roughness: 0.14,
    metalness: 0.38,
    flatShading: true,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });

  const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);
  const needleData = [];
  const nCol = new THREE.Color();

  for (let i = 0; i < needleCount; i++) {
    const tuft = tufts[i % tufts.length];
    const s = 0.52 + Math.pow(rand(), 0.75) * 0.53; // 延伸至枝尖 (1.05)，勾勒真实松针末梢分叉！
    const r = tuft.len * s;
    const a = tuft.azimuth + (rand() - 0.5) * 0.28;

    const tx = Math.cos(a) * r;
    const ty = tuft.y0 - tuft.droop * s + (rand() - 0.5) * 0.14;
    const tz = Math.sin(a) * r;

    const sAng = a + (rand() - 0.5) * 1.4;
    const sRad = 2.8 + rand() * 6.2;
    const isBrightFrost = rand() < 0.42;

    needleData.push({
      tx, ty, tz,
      sx: Math.cos(sAng) * sRad,
      sy: ty + (rand() - 0.45) * 5.6,
      sz: Math.sin(sAng) * sRad,
      azimuth: a,
      tilt: 0.85 + rand() * 0.45,
      yawJitter: (rand() - 0.5) * 0.7,
      scale: (0.68 + rand() * 0.85) * (1.12 - tuft.u * 0.45),
      spin: (rand() - 0.5) * 4.0,
      seed: rand(),
    });

    if (isBrightFrost) {
      nCol.setRGB(1.32, 1.24, 1.30); // 清透凝霜白粉高光条
    } else {
      nCol.setHSL(0.92 + (rand() - 0.5) * 0.02, 0.52, 0.78 + rand() * 0.16);
    }
    needles.setColorAt(i, nCol);
  }
  if (needles.instanceColor) needles.instanceColor.needsUpdate = true;
  group.add(needles);

  // ===== 4. 柔和圆润星灯与晶芒亮点（290 颗，还原原视频树身散落的暖白圆光斑） =====
  const gemCount = Math.floor(290 * CONFIG.particleScale);
  const gemTreePos = new Float32Array(gemCount * 3);
  const gemScatterPos = new Float32Array(gemCount * 3);
  const gemSize = new Float32Array(gemCount);
  const gemSeed = new Float32Array(gemCount);

  for (let i = 0; i < gemCount; i++) {
    const tuft = tufts[Math.floor(rand() * tufts.length)];
    const s = 0.45 + rand() * 0.52;
    const r = tuft.len * s;
    const a = tuft.azimuth + (rand() - 0.5) * 0.35;
    gemTreePos[i * 3] = Math.cos(a) * r;
    gemTreePos[i * 3 + 1] = tuft.y0 - tuft.droop * s + (rand() - 0.5) * 0.12;
    gemTreePos[i * 3 + 2] = Math.sin(a) * r;

    const sa = rand() * Math.PI * 2;
    const sr = 1.6 + rand() * 6.8;
    gemScatterPos[i * 3] = Math.cos(sa) * sr;
    gemScatterPos[i * 3 + 1] = (rand() - 0.45) * 6.2;
    gemScatterPos[i * 3 + 2] = Math.sin(sa) * sr;

    gemSize[i] = 0.24 + Math.pow(rand(), 1.8) * 0.36;
    gemSeed[i] = rand();
  }

  const gemGeo = new THREE.BufferGeometry();
  gemGeo.setAttribute('position', new THREE.BufferAttribute(gemTreePos, 3));
  gemGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(gemScatterPos, 3));
  gemGeo.setAttribute('aSize', new THREE.BufferAttribute(gemSize, 1));
  gemGeo.setAttribute('aSeed', new THREE.BufferAttribute(gemSeed, 1));

  const gemMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: glowTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uForm: { value: 0 },
      uScatter: { value: 0 },
      uCharge: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aScatterPos;
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uForm;
      uniform float uScatter;
      uniform float uCharge;
      varying float vAlpha;
      void main() {
        vec3 p = mix(aScatterPos * 0.5, position, uForm);
        p = mix(p, aScatterPos, uScatter);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.0);
        float flash = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (2.0 + aSeed * 3.5) + aSeed * 30.0), 1.8);
        gl_PointSize = clamp(aSize * (0.9 + flash * 0.35 + uCharge * 0.35) * 205.0 * uPixelRatio / dist, 2.0, 32.0);
        vAlpha = flash * (1.0 - uScatter * 0.32);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.78, 0.92), vec3(1.0), tex.r);
        gl_FragColor = vec4(col * 1.18, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const gemPoints = new THREE.Points(gemGeo, gemMat);
  group.add(gemPoints);

  // ===== 5. 碎晶炸开时的清透樱花粉切面大碎晶（对齐 pair_9.1 左图柔粉多面体色泽） =====
  const heroCount = Math.floor(58 * CONFIG.particleScale);
  const heroGeo = createCrystalShardGeometry(0.165, 0.90, 5);
  const heroMat = new THREE.MeshStandardMaterial({
    color: 0xf7b8d8,
    emissive: 0x822858,
    emissiveIntensity: 0.58,
    roughness: 0.18,
    metalness: 0.25,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });
  const heroShards = new THREE.InstancedMesh(heroGeo, heroMat, heroCount);
  const heroData = [];
  for (let i = 0; i < heroCount; i++) {
    const isHeroClose = i < 15;
    const ang = (i / (isHeroClose ? 15 : heroCount)) * Math.PI * 2 + (rand() - 0.5) * 0.55;
    const rad = isHeroClose ? 1.35 + rand() * 2.5 : 1.7 + rand() * 4.8;
    const zTarget = isHeroClose ? 3.2 + rand() * 3.8 : (rand() - 0.35) * 5.2;

    heroData.push({
      startX: (rand() - 0.5) * 1.1,
      startY: baseY + rand() * height * 0.85,
      startZ: (rand() - 0.5) * 1.1,
      endX: Math.cos(ang) * rad * 1.18,
      endY: Math.sin(ang) * rad * 0.85 + 0.2,
      endZ: zTarget,
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      rz: rand() * Math.PI * 2,
      vx: (rand() - 0.5) * 1.2,
      vy: (rand() - 0.5) * 1.2,
      vz: (rand() - 0.5) * 1.2,
      scale: isHeroClose ? 0.88 + rand() * 0.95 : 0.38 + rand() * 0.65,
    });
  }
  group.add(heroShards);

  // ===== 6. 树顶精致八角水晶星（对齐 pair_7.4 左图小巧锐利比例） =====
  const starGroup = new THREE.Group();
  starGroup.position.set(0, topY + 0.18, 0);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffeef7,
    emissive: 0xd45a9a,
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.55,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });

  const starRayGeo = createCrystalShardGeometry(0.075, 0.64, 4);
  const starRaySmallGeo = createCrystalShardGeometry(0.055, 0.44, 4);
  const r1 = new THREE.Mesh(starRayGeo, starMat);
  const r2 = new THREE.Mesh(starRayGeo, starMat);
  r2.rotation.z = Math.PI / 2;
  const r3 = new THREE.Mesh(starRaySmallGeo, starMat);
  r3.rotation.z = Math.PI / 4;
  const r4 = new THREE.Mesh(starRaySmallGeo, starMat);
  r4.rotation.z = -Math.PI / 4;
  const r5 = new THREE.Mesh(starRaySmallGeo, starMat);
  r5.rotation.x = Math.PI / 2;
  starGroup.add(r1, r2, r3, r4, r5);

  const starFlareMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffcce8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starFlare = new THREE.Sprite(starFlareMat);
  starFlare.scale.set(1.15, 1.15, 1);
  starGroup.add(starFlare);
  group.add(starGroup);

  // ===== 7. 蓄力与逆流重组时的克制牵引流线 =====
  const streamCount = 42;
  const segsPerStream = 10;
  const streamPos = new Float32Array(streamCount * segsPerStream * 2 * 3);
  const streamSeeds = [];
  for (let i = 0; i < streamCount; i++) {
    streamSeeds.push({
      baseAngle: rand() * Math.PI * 2,
      yBase: (rand() - 0.45) * 6.0,
      rScale: 0.75 + rand() * 0.65,
      offset: rand(),
    });
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
  const streamMat = new THREE.LineBasicMaterial({
    color: 0xffcce6,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spiralStreams = new THREE.LineSegments(streamGeo, streamMat);
  group.add(spiralStreams);

  const chargeFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffd6ec,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeFlare = new THREE.Sprite(chargeFlareMat);
  chargeFlare.position.set(0, 0.2, 0.8);
  group.add(chargeFlare);

  // ===== 8. 恒定纤细宽度的锐利断续双冲击波环（严格对齐 pair_9.1 左图的纤薄粉白椭圆光环！） =====
  function createCrispDynamicRing(segs = 160) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const uv = new Float32Array((segs + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      uv[i * 4] = u;
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 2] = u;
      uv[i * 4 + 3] = 1;
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0 },
        uPhase: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          float d = (vUv.y - 0.5) * 2.0;
          float core = exp(-d * d * 46.0);
          float halo = exp(-d * d * 6.5);
          // 沿圆周带有自然的断续明暗弧段（完全还原 pair_9.1 左图冲击波弧线质感）
          float ang = vUv.x * 6.2831853;
          float arcMask = smoothstep(-0.35, 0.55, sin(ang * 2.0 + uPhase) + 0.45 * cos(ang * 5.0 - uPhase * 1.4));
          vec3 col = mix(vec3(0.92, 0.36, 0.68), vec3(1.0, 0.94, 0.98), core);
          float alpha = (core * 0.95 + halo * 0.34) * (0.28 + 0.72 * arcMask) * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), geo, mat, segs };
  }

  function updateRingVertices(ringObj, radiusX, radiusY, halfWidth) {
    const arr = ringObj.geo.attributes.position.array;
    for (let i = 0; i <= ringObj.segs; i++) {
      const a = (i / ringObj.segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      arr[i * 6] = ca * (radiusX - halfWidth);
      arr[i * 6 + 1] = sa * (radiusY - halfWidth);
      arr[i * 6 + 2] = 0;
      arr[i * 6 + 3] = ca * (radiusX + halfWidth);
      arr[i * 6 + 4] = sa * (radiusY + halfWidth);
      arr[i * 6 + 5] = 0;
    }
    ringObj.geo.attributes.position.needsUpdate = true;
  }

  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.25, 0.5);
  const shockOuter = createCrispDynamicRing(160);
  const shockInner = createCrispDynamicRing(140);
  shockOuter.mesh.rotation.set(0.32, -0.28, -0.35);
  shockInner.mesh.rotation.set(0.28, -0.22, -0.25);
  shockGroup.add(shockOuter.mesh, shockInner.mesh);
  group.add(shockGroup);

  const dummy = new THREE.Object3D();

  function update(t) {
    const visible = t >= 2.1;
    group.visible = visible;
    if (!visible) return;

    const baseRot = t * 0.18;
    coreMist.rotation.y = baseRot;
    treeParticles.rotation.y = baseRot;
    needles.rotation.y = baseRot;
    gemPoints.rotation.y = baseRot;

    const formP = easeOutQuart(rangeProgress(t, 2.55, 5.0));
    const chargeP = easeInCubic(rangeProgress(t, 7.4, 8.82)) * (1.0 - smoothstep(8.82, 9.0, t));
    const scatterOut = easeOutExpo(rangeProgress(t, 8.82, 10.35));
    const gatherRaw = rangeProgress(t, 11.4, 13.85);
    const gatherBack = easeInOutCubic(gatherRaw);
    const scatterAmt = clamp(scatterOut * (1.0 - gatherBack), 0, 1);

    const swirlForm = (1.0 - formP) * 3.8;
    const vortexGather = gatherRaw > 0.001 && gatherRaw < 0.999 ? Math.sin(gatherRaw * Math.PI) : 0;

    const ribProg = easeInOutCubic(rangeProgress(t, 14.05, 15.78));
    const ribY = baseY + 0.14 + ribProg * (height + 0.06);
    const ribSweepBoost = smoothstep(14.0, 14.25, t) * (1.0 - smoothstep(15.65, 16.4, t));

    const fadeIn = smoothstep(2.2, 3.0, t);

    // 1. 树心底雾（炸裂瞬间彻底归零，确保 pair_9.1 纯黑高反差）
    const mistOp = fadeIn * formP * (1.0 - smoothstep(0.01, 0.12, scatterAmt));
    coreMist.visible = mistOp > 0.005;
    mistMat.uniforms.uOpacity.value = mistOp;
    mistMat.uniforms.uCharge.value = chargeP;

    // 2. 主星尘云
    particleMat.uniforms.uTime.value = t;
    particleMat.uniforms.uForm.value = formP;
    particleMat.uniforms.uScatter.value = scatterAmt;
    particleMat.uniforms.uSwirl.value = swirlForm;
    particleMat.uniforms.uVortexGather.value = vortexGather;
    particleMat.uniforms.uCharge.value = chargeP;
    particleMat.uniforms.uRibbonY.value = ribY;
    particleMat.uniforms.uRibbonBoost.value = ribSweepBoost;
    particleMat.uniforms.uOpacity.value = fadeIn * 0.96;

    // 3. 星灯圆斑
    const gemOp = smoothstep(3.5, 4.8, t);
    gemPoints.visible = gemOp > 0.01;
    gemMat.uniforms.uTime.value = t;
    gemMat.uniforms.uForm.value = formP;
    gemMat.uniforms.uScatter.value = scatterAmt;
    gemMat.uniforms.uCharge.value = chargeP;
    gemMat.uniforms.uOpacity.value = gemOp * 0.88;

    // 4. 内嵌高亮冰晶松针
    const needleOp = smoothstep(3.3, 4.6, t) * (1.0 - smoothstep(0.04, 0.32, scatterAmt));
    needles.visible = needleOp > 0.01;
    needleMat.opacity = needleOp * 0.85;
    needleMat.emissiveIntensity = 0.72 + chargeP * 1.45;

    if (needles.visible) {
      for (let i = 0; i < needleCount; i++) {
        const d = needleData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        dummy.position.set(
          lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt),
          lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt),
          lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt)
        );
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(
          d.tilt + tumble,
          -d.azimuth + Math.PI * 0.5 + d.yawJitter + tumble * 0.7,
          0.25 + tumble * 0.5
        );
        const sc = d.scale * (0.3 + 0.7 * ef) * (1.0 + chargeP * 0.2);
        dummy.scale.set(sc, sc * 1.1, sc);
        dummy.updateMatrix();
        needles.setMatrixAt(i, dummy.matrix);
      }
      needles.instanceMatrix.needsUpdate = true;
    }

    // 5. 近景切面大碎晶
    const heroActive = t >= 8.8 && t <= 13.85;
    heroShards.visible = heroActive;
    if (heroActive) {
      const hOut = easeOutQuart(rangeProgress(t, 8.82, 10.4));
      const hBack = easeInOutCubic(rangeProgress(t, 11.35, 13.5));
      const hProg = clamp(hOut * (1.0 - hBack), 0, 1);
      const hAlpha = smoothstep(8.82, 9.02, t) * (1.0 - smoothstep(13.05, 13.78, t));
      heroMat.opacity = hAlpha * 0.96;

      const dt = t - 8.82;
      const swirlBack = hBack * 3.2;
      const cs = Math.cos(swirlBack);
      const sn = Math.sin(swirlBack);
      for (let i = 0; i < heroCount; i++) {
        const d = heroData[i];
        const px = lerp(d.startX, d.endX, hProg) + Math.sin(dt * 0.8 + i) * 0.12 * hProg;
        const py = lerp(d.startY, d.endY, hProg) + Math.cos(dt * 0.7 + i * 1.3) * 0.10 * hProg;
        const pz = lerp(d.startZ, d.endZ, hProg);

        dummy.position.set(px * cs - pz * sn, py, px * sn + pz * cs);
        dummy.rotation.set(d.rx + dt * d.vx, d.ry + dt * d.vy, d.rz + dt * d.vz);
        dummy.scale.setScalar(d.scale * (0.15 + 0.85 * hProg));
        dummy.updateMatrix();
        heroShards.setMatrixAt(i, dummy.matrix);
      }
      heroShards.instanceMatrix.needsUpdate = true;
    }

    // 6. 树顶八角水晶星
    const starIn = smoothstep(4.55, 5.2, t);
    const starDuringScatter = 1.0 - smoothstep(8.8, 9.0, t) + smoothstep(13.2, 13.9, t);
    const starOutForHeart = 1.0 - smoothstep(15.6, 16.05, t);
    const starAlpha = starIn * clamp(starDuringScatter, 0, 1) * starOutForHeart;

    starGroup.visible = starAlpha > 0.01;
    if (starGroup.visible) {
      starGroup.rotation.y = t * 0.85;
      starGroup.rotation.z = Math.sin(t * 1.5) * 0.06;
      const pulse = 1.0 + 0.08 * Math.sin(t * 4.5) + chargeP * 0.35;
      starGroup.scale.setScalar(starAlpha * pulse);
      starMat.opacity = starAlpha * 0.96;
      starFlareMat.opacity = starAlpha * 0.65;
    }

    // 7. 牵引流线
    const gatherStreamAmt = smoothstep(11.4, 11.95, t) * (1.0 - smoothstep(13.15, 13.8, t));
    const streamAmt = Math.max(chargeP * 0.8, gatherStreamAmt * 0.6);
    spiralStreams.visible = streamAmt > 0.01;
    streamMat.opacity = streamAmt * 0.22;
    if (spiralStreams.visible) {
      const arr = streamGeo.attributes.position.array;
      let ptr = 0;
      for (let i = 0; i < streamCount; i++) {
        const s = streamSeeds[i];
        const phase = 0.16 + ((s.offset + t * 0.95) % 0.78);
        for (let k = 0; k < segsPerStream; k++) {
          const u0 = clamp(phase - k * 0.012, 0, 1);
          const u1 = clamp(phase - (k + 1) * 0.012, 0, 1);
          const r0 = lerp(5.8, 0.4, u0) * s.rScale;
          const r1 = lerp(5.8, 0.4, u1) * s.rScale;
          const a0 = s.baseAngle + u0 * 0.5;
          const a1 = s.baseAngle + u1 * 0.5;
          const y0 = lerp(s.yBase * 1.1, s.yBase * 0.35 + 0.2, u0);
          const y1 = lerp(s.yBase * 1.1, s.yBase * 0.35 + 0.2, u1);

          arr[ptr++] = Math.cos(a0) * r0;
          arr[ptr++] = y0;
          arr[ptr++] = Math.sin(a0) * r0;
          arr[ptr++] = Math.cos(a1) * r1;
          arr[ptr++] = y1;
          arr[ptr++] = Math.sin(a1) * r1;
        }
      }
      streamGeo.attributes.position.needsUpdate = true;
    }

    // 蓄力横向炫光
    const cfAmt = smoothstep(8.05, 8.78, t) * (1.0 - smoothstep(8.84, 9.02, t));
    chargeFlare.visible = cfAmt > 0.005;
    chargeFlareMat.opacity = cfAmt * 0.90;
    chargeFlare.scale.set(8.5 * (0.4 + cfAmt * 0.8), 2.2 * (0.4 + cfAmt * 0.7), 1);

    // 8. 恒定纤薄宽度断续双冲击波环（8.78s ~ 10.65s，对齐 t=9.1s 环径大小）
    const sp = rangeProgress(t, 8.76, 10.55);
    const shockOp = smoothstep(0.0, 0.05, sp) * (1.0 - smoothstep(0.45, 1.0, sp));
    shockGroup.visible = shockOp > 0.005;
    if (shockGroup.visible) {
      const rx1 = 1.15 + easeOutQuart(sp) * 5.25;
      const ry1 = rx1 * 0.88;
      const rx2 = 0.72 + easeOutQuart(clamp(sp * 1.05 - 0.03, 0, 1)) * 3.55;
      const ry2 = rx2 * 0.84;

      updateRingVertices(shockOuter, rx1, ry1, 0.19);
      updateRingVertices(shockInner, rx2, ry2, 0.055);

      shockOuter.mat.uniforms.uPhase.value = sp * 2.2;
      shockInner.mat.uniforms.uPhase.value = -sp * 2.8 + 1.4;
      shockOuter.mat.uniforms.uOpacity.value = shockOp * 0.96;
      shockInner.mat.uniforms.uOpacity.value = shockOp * 0.82;
    }
  }

  return { group, update };
}
