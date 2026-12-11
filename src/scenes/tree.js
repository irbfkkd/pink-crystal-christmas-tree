import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalShardGeometry } from '../utils/textures.js';
import { createCrystalMaterial } from '../utils/crystalMaterial.js';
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
  baseY: -2.85,
  topY: 3.45,
  height: 6.3,
  baseRadius: 2.65,
};

/**
 * 核心主体 V2：分层羽状冰晶松枝圣诞树
 * 1. 构建 13 层约 145 根自然微垂 S 弧度的松枝骨架（Bough Skeleton）
 * 2. 树心暖玫瑰粉体积柔雾层（饱满厚实不透空黑）
 * 3. 沿主枝羽状分叉的 2400 枚六棱 Fresnel 凝霜冰晶松针（尖端泛霜白 + 菲涅尔边缘光 + 光带动态照亮）
 * 4. 沿松枝聚簇的 30000 颗冰晶星尘 + 树底蓬松星尘雪裙
 * 5. 枝尖点缀的 320 颗十字晶芒星灯（Fairy Sparkles）
 * 6. 蓄力汇聚螺旋流线 + 柔边双层椭圆冲击波 + 近景 Fresnel 粉钻大碎晶 + 螺旋龙卷风逆流重组
 */
export function createTreeScene(glowTex, flareTex, mistTex, sparkleTex) {
  const group = new THREE.Group();
  const rand = createRNG(20251225);

  const { baseY, topY, height, baseRadius } = TREE_METRICS;

  // ===== 0. 生成分层轮生松枝骨架 =====
  const boughs = [];
  const tierCount = 14;
  for (let tier = 0; tier < tierCount; tier++) {
    const u = 0.03 + (tier / (tierCount - 1)) * 0.93; // 0.03 ~ 0.96
    const y0 = baseY + u * height;
    const tierMaxR = baseRadius * Math.pow(1.0 - u, 0.95);
    const countInTier = Math.max(5, Math.round(16 * (1.0 - u * 0.68)));
    const goldenOffset = tier * 2.3999632;

    for (let b = 0; b < countInTier; b++) {
      const azimuth = goldenOffset + (b / countInTier) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const len = tierMaxR * (0.88 + rand() * 0.24);
      const droop = (0.28 + rand() * 0.16) * (1.0 - u * 0.55);
      boughs.push({ u, y0, azimuth, len, droop });
    }
  }

  // 采样某根松枝上进度 s (0..1) 处的空间坐标与切向
  function sampleBough(bough, s) {
    const r = bough.len * (0.08 + 0.92 * s);
    // 自然松枝垂弧：中段微垂，末梢微翘凝霜
    const dy = -bough.droop * Math.pow(s, 1.35) + 0.08 * Math.pow(s, 3.2) * bough.droop;
    const x = Math.cos(bough.azimuth) * r;
    const z = Math.sin(bough.azimuth) * r;
    const y = bough.y0 + dy;
    return { x, y, z, r };
  }

  // ===== 1. 树心温暖玫瑰体积光雾（消除树体内部空洞黑底） =====
  const mistCount = Math.floor(1500 * CONFIG.particleScale);
  const mistTreePos = new Float32Array(mistCount * 3);
  const mistScatterPos = new Float32Array(mistCount * 3);
  const mistSize = new Float32Array(mistCount);
  const mistSeed = new Float32Array(mistCount);

  for (let i = 0; i < mistCount; i++) {
    const u = Math.pow(rand(), 0.82);
    const y = baseY + 0.15 + u * (height - 0.3);
    const maxR = baseRadius * Math.pow(1.0 - u, 0.96) * 0.68;
    const r = maxR * Math.pow(rand(), 0.55);
    const a = rand() * Math.PI * 2;

    mistTreePos[i * 3] = Math.cos(a) * r;
    mistTreePos[i * 3 + 1] = y;
    mistTreePos[i * 3 + 2] = Math.sin(a) * r;

    // 炸开时留在中心区域形成柔和玫瑰星云余晖（还原 f_10.png 中心粉紫星云）
    const sPhi = Math.acos(2 * rand() - 1);
    const sTheta = rand() * Math.PI * 2;
    const sRad = 0.6 + Math.pow(rand(), 0.7) * 4.2;
    mistScatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.2;
    mistScatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.95 + 0.25;
    mistScatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad;

    mistSize[i] = (0.45 + rand() * 0.55) * (1.15 - u * 0.55);
    mistSeed[i] = rand();
  }

  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistTreePos, 3));
  mistGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(mistScatterPos, 3));
  mistGeo.setAttribute('aSize', new THREE.BufferAttribute(mistSize, 1));
  mistGeo.setAttribute('aSeed', new THREE.BufferAttribute(mistSeed, 1));

  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: mistTex },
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
      uniform float uPixelRatio;
      uniform float uForm;
      uniform float uScatter;
      varying float vAlpha;
      void main() {
        vec3 p = mix(aScatterPos * 0.8, position, uForm);
        p = mix(p, aScatterPos, uScatter);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.2);
        gl_PointSize = clamp(aSize * 210.0 * uPixelRatio / dist, 4.0, 64.0);
        vAlpha = (0.042 - uScatter * 0.022) * (0.7 + 0.3 * aSeed);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uCharge;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.52, 0.09, 0.32), vec3(1.0, 0.78, 0.90), uCharge * 0.85);
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const coreMistPoints = new THREE.Points(mistGeo, mistMat);
  group.add(coreMistPoints);

  // ===== 2. 沿羽状松枝簇生的冰晶星尘 + 树底蓬松雪雾底座 =====
  const pCount = Math.floor(30000 * CONFIG.particleScale);
  const treePos = new Float32Array(pCount * 3);
  const cloudPos = new Float32Array(pCount * 3);
  const scatterPos = new Float32Array(pCount * 3);
  const pColor = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const pSeed = new Float32Array(pCount);

  const cDeepRose = new THREE.Color(0x7a184b);
  const cSakura = new THREE.Color(0xd9609e);
  const cFrostPink = new THREE.Color(0xf7b2d8);
  const cFrostWhite = new THREE.Color(0xfff7fc);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    let tx, ty, tz, tipFactor = 0;

    const mode = rand();
    if (mode < 0.84) {
      // 84% 严格沿着羽状松枝簇生，形成真实松枝层叠肌理
      const bough = boughs[Math.floor(rand() * boughs.length)];
      const s = Math.pow(rand(), 0.68); // 偏向枝梢更丰满
      const pt = sampleBough(bough, s);

      // 羽状侧分叉宽度：中段较宽，枝尖收拢成锋利霜尖
      const frondSpread = (0.12 + 0.26 * Math.sin(s * Math.PI)) * (1.15 - bough.u * 0.55);
      const perpAngle = bough.azimuth + Math.PI * 0.5;
      const side = (rand() - 0.5) * 2.0 * frondSpread;
      const vert = (rand() - 0.5) * frondSpread * 0.65;
      const along = (rand() - 0.5) * 0.14;

      tx = pt.x + Math.cos(perpAngle) * side + Math.cos(bough.azimuth) * along;
      ty = pt.y + vert;
      tz = pt.z + Math.sin(perpAngle) * side + Math.sin(bough.azimuth) * along;
      tipFactor = smoothstep(0.58, 0.98, s);
    } else if (mode < 0.93) {
      // 9% 树冠外围漂浮的细碎冰晶薄雾
      const u = Math.pow(rand(), 0.85);
      const y = baseY + u * height;
      const r = baseRadius * Math.pow(1.0 - u, 0.95) * (0.95 + rand() * 0.26);
      const a = rand() * Math.PI * 2;
      tx = Math.cos(a) * r;
      ty = y + (rand() - 0.5) * 0.25;
      tz = Math.sin(a) * r;
      tipFactor = 0.7;
    } else {
      // 7% 树脚柔和星尘雪裙底座（还原 f_08.png / f_21.png 树底散落的星尘雾）
      const r = Math.pow(rand(), 0.55) * (baseRadius * 1.12);
      const a = rand() * Math.PI * 2;
      tx = Math.cos(a) * r;
      ty = baseY - 0.05 - Math.pow(rand(), 1.4) * 0.58;
      tz = Math.sin(a) * r;
      tipFactor = 0.35;
    }

    treePos[i * 3] = tx;
    treePos[i * 3 + 1] = ty;
    treePos[i * 3 + 2] = tz;

    // 初始星尘云
    const cPhi = Math.acos(2 * rand() - 1);
    const cTheta = rand() * Math.PI * 2;
    const cRad = 0.8 + Math.pow(rand(), 0.65) * 5.4;
    cloudPos[i * 3] = Math.sin(cPhi) * Math.cos(cTheta) * cRad;
    cloudPos[i * 3 + 1] = Math.cos(cPhi) * cRad * 0.85 + 0.3;
    cloudPos[i * 3 + 2] = Math.sin(cPhi) * Math.sin(cTheta) * cRad;

    // 炸裂扩散位置（中心保留一部分闪烁微尘，外围飞散至全景深）
    const sPhi = Math.acos(2 * rand() - 1);
    const sTheta = rand() * Math.PI * 2;
    const sRad = 0.9 + Math.pow(rand(), 0.72) * 9.6;
    scatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.25;
    scatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.92 + 0.2;
    scatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad * 1.1 + (rand() < 0.22 ? 3.2 : 0);

    // 色彩：枝根深玫瑰 -> 枝中樱花粉 -> 枝尖凝霜白粉 + 璀璨高光点
    const sp = rand();
    if (sp > 0.91 || (tipFactor > 0.75 && sp > 0.55)) {
      tmpCol.copy(cFrostPink).lerp(cFrostWhite, 0.55 + rand() * 0.45);
    } else if (sp > 0.42) {
      tmpCol.copy(cSakura).lerp(cFrostPink, tipFactor * 0.75 + rand() * 0.25);
    } else {
      tmpCol.copy(cDeepRose).lerp(cSakura, rand() * 0.85);
    }
    pColor[i * 3] = tmpCol.r;
    pColor[i * 3 + 1] = tmpCol.g;
    pColor[i * 3 + 2] = tmpCol.b;

    pSize[i] = sp > 0.95 ? 0.17 + rand() * 0.14 : 0.046 + rand() * 0.078;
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
      uVortexGather: { value: 0 }, // 逆流重组时的螺旋龙卷风吸力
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
        // 1. 初始由底至顶螺旋凝结成树
        float heightNorm = clamp((position.y + 3.0) / 6.6, 0.0, 1.0);
        float f = clamp((uForm * 1.28 - heightNorm * 0.18 - aSeed * 0.14), 0.0, 1.0);
        f = f * f * (3.0 - 2.0 * f);
        vec3 pos = mix(aCloudPos, position, f);

        // 2. 炸裂与逆流螺旋重组（带分层延迟，形成粉色星尘龙卷风 t_12.8.png）
        float sc = clamp(uScatter * (0.86 + aSeed * 0.28), 0.0, 1.0);
        vec3 targetScatter = aScatterPos;
        if (uVortexGather > 0.001) {
          // 逆流时先收束到圆锥螺旋柱，再落位至松枝
          float funnelR = mix(length(position.xz) + 0.3, length(aScatterPos.xz) * 0.55, sc);
          float baseAng = atan(position.z, position.x) + uVortexGather * (5.2 + aSeed * 2.5);
          vec3 vortexPos = vec3(
            cos(baseAng) * funnelR,
            mix(position.y, aScatterPos.y * 0.75, sc),
            sin(baseAng) * funnelR
          );
          pos = mix(mix(pos, targetScatter, sc), vortexPos, uVortexGather * 0.72);
        } else {
          pos = mix(pos, targetScatter, sc);
        }

        // 3. 初始凝树旋转
        float angle = uSwirl * (1.0 - f);
        pos.xz = rot2(angle) * pos.xz;

        // 4. 蓄力微震与能量紧缩
        if (uCharge > 0.001) {
          pos *= (1.0 - uCharge * 0.05);
          pos += vec3(
            sin(uTime * 34.0 + aSeed * 60.0),
            cos(uTime * 30.0 + aSeed * 45.0),
            sin(uTime * 28.0 + aSeed * 52.0)
          ) * uCharge * 0.03;
        }

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec4 mv = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.65 + 0.35 * sin(uTime * (2.4 + aSeed * 3.6) + aSeed * 25.0);
        float dist = max(-mv.z, 1.0);

        // 光带经过附近的松枝星尘时局部增亮
        float ribGlow = 0.0;
        if (uRibbonBoost > 0.001) {
          float dy = abs(worldPos.y - uRibbonY);
          ribGlow = exp(-dy * dy * 2.2) * uRibbonBoost * 0.45;
        }

        gl_PointSize = clamp(aSize * (1.0 + uCharge * 0.36 + ribGlow * 0.25) * 165.0 * uPixelRatio / dist, 1.1, 22.0);

        vColor = mix(aColor, vec3(1.0, 0.95, 0.99), clamp(uCharge * 0.78 + ribGlow * 0.6, 0.0, 1.0));
        vAlpha = twinkle * (0.34 + uCharge * 0.32 + ribGlow * 0.24) * smoothstep(28.0, 3.8, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.02) discard;
        gl_FragColor = vec4(vColor * (0.92 + tex.r * 0.38), tex.a * vAlpha * uOpacity);
      }
    `,
  });

  const treeParticles = new THREE.Points(particleGeo, particleMat);
  group.add(treeParticles);

  // ===== 3. 羽状分叉 Fresnel 凝霜冰晶松针（InstancedMesh，2400 枚纤细冰针） =====
  const needleCount = Math.floor(2400 * CONFIG.particleScale);
  const needleGeo = createCrystalShardGeometry(0.016, 0.34, 5);
  needleGeo.translate(0, 0.11, 0);

  const needleMat = createCrystalMaterial({
    deepColor: 0x4f0d31,
    midColor: 0xc94e8d,
    rimColor: 0xffeaf5,
    opacity: 0.84,
    fresnelPower: 2.3,
    fresnelStrength: 1.05,
    specularStrength: 1.55,
    frostTip: 0.52,
    instanced: true,
    depthWrite: false,
  });

  const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);
  const needleData = [];
  const nCol = new THREE.Color();
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  for (let i = 0; i < needleCount; i++) {
    const bough = boughs[i % boughs.length];
    const s = 0.22 + Math.pow(rand(), 0.72) * 0.78;
    const pt = sampleBough(bough, s);
    const ptAhead = sampleBough(bough, Math.min(1.0, s + 0.08));

    // 主枝切线方向
    tmpDir.set(ptAhead.x - pt.x, ptAhead.y - pt.y, ptAhead.z - pt.z).normalize();

    // 两侧羽状展开角（左/右交替分叉，犹如真实冷杉冰晶羽叶）
    const sideSign = i % 2 === 0 ? 1 : -1;
    const fanAngle = sideSign * (0.24 + rand() * 0.46) * (1.08 - s * 0.45);
    const pitchJitter = (rand() - 0.55) * 0.28;

    const perpX = -Math.sin(bough.azimuth);
    const perpZ = Math.cos(bough.azimuth);

    const dirX = tmpDir.x + perpX * Math.sin(fanAngle);
    const dirY = tmpDir.y + pitchJitter;
    const dirZ = tmpDir.z + perpZ * Math.sin(fanAngle);
    tmpDir.set(dirX, dirY, dirZ).normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);
    const euler = new THREE.Euler().setFromQuaternion(tmpQuat);

    const offsetSide = sideSign * (0.02 + rand() * 0.06);
    const tx = pt.x + perpX * offsetSide;
    const ty = pt.y + (rand() - 0.5) * 0.05;
    const tz = pt.z + perpZ * offsetSide;

    const sAng = bough.azimuth + (rand() - 0.5) * 1.5;
    const sRad = 3.0 + rand() * 6.8;
    needleData.push({
      tx, ty, tz,
      sx: Math.cos(sAng) * sRad,
      sy: ty + (rand() - 0.45) * 6.0,
      sz: Math.sin(sAng) * sRad,
      rx: euler.x,
      ry: euler.y,
      rz: euler.z,
      scale: (0.62 + rand() * 0.85) * (1.18 - bough.u * 0.52) * (0.75 + s * 0.4),
      spin: (rand() - 0.5) * 4.2,
      seed: rand(),
    });

    // 越靠近枝尖颜色越偏亮霜粉
    nCol.setHSL(0.91 + (rand() - 0.5) * 0.025, 0.72 - s * 0.22, 0.68 + s * 0.26);
    needles.setColorAt(i, nCol);
  }
  if (needles.instanceColor) needles.instanceColor.needsUpdate = true;
  group.add(needles);

  // ===== 4. 枝尖璀璨十字晶芒星灯（320 颗，还原 f_08.png 闪耀灯珠） =====
  const gemCount = Math.floor(320 * CONFIG.particleScale);
  const gemTreePos = new Float32Array(gemCount * 3);
  const gemScatterPos = new Float32Array(gemCount * 3);
  const gemSize = new Float32Array(gemCount);
  const gemSeed = new Float32Array(gemCount);

  for (let i = 0; i < gemCount; i++) {
    const bough = boughs[Math.floor(rand() * boughs.length)];
    const s = 0.55 + rand() * 0.45;
    const pt = sampleBough(bough, s);
    gemTreePos[i * 3] = pt.x + (rand() - 0.5) * 0.12;
    gemTreePos[i * 3 + 1] = pt.y + (rand() - 0.5) * 0.10;
    gemTreePos[i * 3 + 2] = pt.z + (rand() - 0.5) * 0.12;

    const a = rand() * Math.PI * 2;
    const r = 2.5 + rand() * 7.5;
    gemScatterPos[i * 3] = Math.cos(a) * r;
    gemScatterPos[i * 3 + 1] = (rand() - 0.45) * 7.0;
    gemScatterPos[i * 3 + 2] = Math.sin(a) * r;

    gemSize[i] = 0.22 + Math.pow(rand(), 2.0) * 0.34;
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
      uMap: { value: sparkleTex },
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
        float flash = pow(0.5 + 0.5 * sin(uTime * (2.2 + aSeed * 3.8) + aSeed * 30.0), 2.2);
        gl_PointSize = clamp(aSize * (0.85 + flash * 0.45 + uCharge * 0.4) * 210.0 * uPixelRatio / dist, 2.0, 36.0);
        vAlpha = (0.35 + 0.65 * flash) * (1.0 - uScatter * 0.45);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.80, 0.92), vec3(1.0), tex.r);
        gl_FragColor = vec4(col * 1.15, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const gemPoints = new THREE.Points(gemGeo, gemMat);
  group.add(gemPoints);

  // ===== 5. 碎晶炸开时的近景大块 Fresnel 粉钻碎晶（t = 8.82s ~ 13.7s） =====
  const heroCount = Math.floor(68 * CONFIG.particleScale);
  const heroGeo = createCrystalShardGeometry(0.16, 0.88, 6);
  const heroMat = createCrystalMaterial({
    deepColor: 0x691442,
    midColor: 0xeb84bc,
    rimColor: 0xfff2fa,
    opacity: 0.94,
    fresnelPower: 1.95,
    fresnelStrength: 1.45,
    specularStrength: 1.85,
    frostTip: 0.45,
    instanced: true,
  });
  const heroShards = new THREE.InstancedMesh(heroGeo, heroMat, heroCount);
  const heroData = [];
  for (let i = 0; i < heroCount; i++) {
    const isHeroClose = i < 18;
    const ang = (i / (isHeroClose ? 18 : heroCount)) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const rad = isHeroClose ? 1.45 + rand() * 2.8 : 1.9 + rand() * 5.2;
    const zTarget = isHeroClose ? 3.4 + rand() * 4.1 : (rand() - 0.35) * 5.8;

    heroData.push({
      startX: (rand() - 0.5) * 1.4,
      startY: baseY + rand() * height * 0.9,
      startZ: (rand() - 0.5) * 1.4,
      endX: Math.cos(ang) * rad * 1.25,
      endY: Math.sin(ang) * rad * 0.85 + 0.25,
      endZ: zTarget,
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      rz: rand() * Math.PI * 2,
      vx: (rand() - 0.5) * 1.25,
      vy: (rand() - 0.5) * 1.25,
      vz: (rand() - 0.5) * 1.25,
      scale: isHeroClose ? 0.9 + rand() * 1.05 : 0.42 + rand() * 0.72,
    });
  }
  group.add(heroShards);

  // ===== 6. 树顶八角多切面冰晶星（4.5s ~ 15.9s） =====
  const starGroup = new THREE.Group();
  starGroup.position.set(0, topY + 0.25, 0);

  const starMat = createCrystalMaterial({
    deepColor: 0xa63272,
    midColor: 0xffb8df,
    rimColor: 0xffffff,
    opacity: 0.96,
    fresnelPower: 1.7,
    fresnelStrength: 1.5,
    specularStrength: 2.2,
    frostTip: 0.8,
  });

  const starRayGeo = createCrystalShardGeometry(0.10, 0.82, 6);
  const starRaySmallGeo = createCrystalShardGeometry(0.072, 0.56, 6);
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
    map: flareTex,
    color: 0xffe4f3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starFlare = new THREE.Sprite(starFlareMat);
  starFlare.scale.set(2.0, 1.8, 1);
  starGroup.add(starFlare);
  group.add(starGroup);

  // ===== 7. 蓄力与逆流重组时的柔和弧形螺旋流线（消除生硬直线铁丝感） =====
  const streamCount = 46;
  const segsPerStream = 12;
  const streamPos = new Float32Array(streamCount * segsPerStream * 2 * 3);
  const streamSeeds = [];
  for (let i = 0; i < streamCount; i++) {
    streamSeeds.push({
      baseAngle: rand() * Math.PI * 2,
      yBase: (rand() - 0.45) * 6.4,
      rScale: 0.75 + rand() * 0.65,
      offset: rand(),
    });
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
  const streamMat = new THREE.LineBasicMaterial({
    color: 0xffd6ec,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spiralStreams = new THREE.LineSegments(streamGeo, streamMat);
  group.add(spiralStreams);

  const chargeFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffd9ee,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeFlare = new THREE.Sprite(chargeFlareMat);
  chargeFlare.position.set(0, 0.25, 0.8);
  group.add(chargeFlare);

  // ===== 8. 碎晶炸开时的柔边双层高斯冲击波光环（告别生硬实心圆环） =====
  function createSoftShockRing(innerR, outerR) {
    const geo = new THREE.RingGeometry(innerR, outerR, 128, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uInner: { value: innerR },
        uOuter: { value: outerR },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uInner;
        uniform float uOuter;
        uniform float uOpacity;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float mid = 0.5 * (uInner + uOuter);
          float hw = 0.5 * (uOuter - uInner);
          float d = (r - mid) / hw;
          float core = exp(-d * d * 18.0);
          float halo = exp(-d * d * 3.0);
          vec3 col = mix(vec3(0.96, 0.48, 0.76), vec3(1.0, 0.96, 0.99), core);
          gl_FragColor = vec4(col, (core * 0.9 + halo * 0.38) * uOpacity);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), mat };
  }

  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.32, 0);
  const shock1 = createSoftShockRing(0.88, 1.12);
  const shock2 = createSoftShockRing(0.75, 0.93);
  shock1.mesh.rotation.set(0.34, -0.26, 0.18);
  shock2.mesh.rotation.set(-0.26, 0.35, -0.22);
  shockGroup.add(shock1.mesh, shock2.mesh);
  group.add(shockGroup);

  const dummy = new THREE.Object3D();

  function update(t) {
    const visible = t >= 2.1;
    group.visible = visible;
    if (!visible) return;

    const baseRot = t * 0.18;
    coreMistPoints.rotation.y = baseRot;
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

    // 光带缠绕时的高度联动辉映（14.05s ~ 15.8s 爬升，之后柔和常驻）
    const ribProg = easeInOutCubic(rangeProgress(t, 14.05, 15.78));
    const ribY = baseY + 0.15 + ribProg * (height + 0.12);
    const ribSweepBoost = smoothstep(14.0, 14.25, t) * (1.0 - smoothstep(15.65, 16.4, t));

    const fadeIn = smoothstep(2.2, 3.0, t);

    // 1. 树心体积雾
    mistMat.uniforms.uForm.value = formP;
    mistMat.uniforms.uScatter.value = scatterAmt;
    mistMat.uniforms.uCharge.value = chargeP;
    mistMat.uniforms.uOpacity.value = fadeIn;

    // 2. 主松枝星尘粒子
    particleMat.uniforms.uTime.value = t;
    particleMat.uniforms.uForm.value = formP;
    particleMat.uniforms.uScatter.value = scatterAmt;
    particleMat.uniforms.uSwirl.value = swirlForm;
    particleMat.uniforms.uVortexGather.value = vortexGather;
    particleMat.uniforms.uCharge.value = chargeP;
    particleMat.uniforms.uRibbonY.value = ribY;
    particleMat.uniforms.uRibbonBoost.value = ribSweepBoost;
    particleMat.uniforms.uOpacity.value = fadeIn * (0.96 - scatterAmt * 0.22);

    // 3. 十字晶芒星灯
    const gemOp = smoothstep(3.6, 4.9, t);
    gemPoints.visible = gemOp > 0.01;
    gemMat.uniforms.uTime.value = t;
    gemMat.uniforms.uForm.value = formP;
    gemMat.uniforms.uScatter.value = scatterAmt;
    gemMat.uniforms.uCharge.value = chargeP;
    gemMat.uniforms.uOpacity.value = gemOp * 0.95;

    // 4. 羽状 Fresnel 凝霜松针
    const needleOp = smoothstep(3.2, 4.6, t) * (1.0 - smoothstep(0.05, 0.32, scatterAmt));
    needles.visible = needleOp > 0.01;
    needleMat.uniforms.uOpacity.value = needleOp * 0.86;
    needleMat.uniforms.uCharge.value = chargeP;
    needleMat.uniforms.uRibbonY.value = ribY;
    needleMat.uniforms.uRibbonBoost.value = ribSweepBoost;

    if (needles.visible) {
      for (let i = 0; i < needleCount; i++) {
        const d = needleData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        const x = lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt);
        const y = lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt);
        const z = lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt);

        dummy.position.set(x, y, z);
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(d.rx + tumble, d.ry + tumble * 0.7, d.rz + tumble * 0.5);
        const sc = d.scale * (0.3 + 0.7 * ef) * (1.0 + chargeP * 0.18);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        needles.setMatrixAt(i, dummy.matrix);
      }
      needles.instanceMatrix.needsUpdate = true;
    }

    // 5. 近景大块 Fresnel 粉钻碎晶（8.8s ~ 13.75s，重组时盘旋收拢）
    const heroActive = t >= 8.8 && t <= 13.85;
    heroShards.visible = heroActive;
    if (heroActive) {
      const hOut = easeOutQuart(rangeProgress(t, 8.82, 10.4));
      const hBack = easeInOutCubic(rangeProgress(t, 11.45, 13.6));
      const hProg = clamp(hOut * (1.0 - hBack), 0, 1);
      const hAlpha = smoothstep(8.82, 9.05, t) * (1.0 - smoothstep(13.05, 13.78, t));
      heroMat.uniforms.uOpacity.value = hAlpha * 0.94;

      const dt = t - 8.82;
      const swirlBack = hBack * 3.4;
      const cs = Math.cos(swirlBack);
      const sn = Math.sin(swirlBack);
      for (let i = 0; i < heroCount; i++) {
        const d = heroData[i];
        const floatX = Math.sin(dt * 0.8 + i) * 0.14 * hProg;
        const floatY = Math.cos(dt * 0.7 + i * 1.3) * 0.12 * hProg;
        const px = lerp(d.startX, d.endX, hProg) + floatX;
        const py = lerp(d.startY, d.endY, hProg) + floatY;
        const pz = lerp(d.startZ, d.endZ, hProg);

        dummy.position.set(px * cs - pz * sn, py, px * sn + pz * cs);
        dummy.rotation.set(d.rx + dt * d.vx, d.ry + dt * d.vy, d.rz + dt * d.vz);
        dummy.scale.setScalar(d.scale * (0.15 + 0.85 * hProg));
        dummy.updateMatrix();
        heroShards.setMatrixAt(i, dummy.matrix);
      }
      heroShards.instanceMatrix.needsUpdate = true;
    }

    // 6. 树顶八角冰晶星
    const starIn = smoothstep(4.55, 5.2, t);
    const starDuringScatter = 1.0 - smoothstep(8.8, 9.0, t) + smoothstep(13.2, 13.9, t);
    const starOutForHeart = 1.0 - smoothstep(15.6, 16.05, t);
    const starAlpha = starIn * clamp(starDuringScatter, 0, 1) * starOutForHeart;

    starGroup.visible = starAlpha > 0.01;
    if (starGroup.visible) {
      starGroup.rotation.y = t * 0.9;
      starGroup.rotation.z = Math.sin(t * 1.6) * 0.08;
      const pulse = 1.0 + 0.1 * Math.sin(t * 4.5) + chargeP * 0.4;
      starGroup.scale.setScalar(starAlpha * pulse);
      starMat.uniforms.uOpacity.value = starAlpha * 0.96;
      starFlareMat.opacity = starAlpha * 0.82;
    }

    // 7. 柔和微弧径向牵引流线（蓄力 7.4~8.85s 与 逆流重组 11.4~13.7s）
    const gatherStreamAmt = smoothstep(11.4, 11.95, t) * (1.0 - smoothstep(13.15, 13.8, t));
    const streamAmt = Math.max(chargeP * 0.85, gatherStreamAmt * 0.65);
    spiralStreams.visible = streamAmt > 0.01;
    streamMat.opacity = streamAmt * 0.24;
    if (spiralStreams.visible) {
      const arr = streamGeo.attributes.position.array;
      let ptr = 0;
      for (let i = 0; i < streamCount; i++) {
        const s = streamSeeds[i];
        const phase = 0.16 + ((s.offset + t * 0.95) % 0.78);
        for (let k = 0; k < segsPerStream; k++) {
          const u0 = clamp(phase - k * 0.012, 0, 1);
          const u1 = clamp(phase - (k + 1) * 0.012, 0, 1);
          const r0 = lerp(6.2, 0.45, u0) * s.rScale;
          const r1 = lerp(6.2, 0.45, u1) * s.rScale;
          const a0 = s.baseAngle + u0 * 0.55;
          const a1 = s.baseAngle + u1 * 0.55;
          const y0 = lerp(s.yBase * 1.15, s.yBase * 0.35 + 0.25, u0);
          const y1 = lerp(s.yBase * 1.15, s.yBase * 0.35 + 0.25, u1);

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

    // 蓄力峰值横向炫光（8.05s ~ 9.05s）
    const cfAmt = smoothstep(8.05, 8.78, t) * (1.0 - smoothstep(8.85, 9.12, t));
    chargeFlare.visible = cfAmt > 0.005;
    chargeFlareMat.opacity = cfAmt * 0.92;
    chargeFlare.scale.set(9.2 * (0.4 + cfAmt * 0.8), 2.5 * (0.4 + cfAmt * 0.7), 1);

    // 8. 柔边双层椭圆冲击波光环（8.82s ~ 10.65s）
    const sp = rangeProgress(t, 8.82, 10.65);
    const shockOp = smoothstep(0.0, 0.08, sp) * (1.0 - smoothstep(0.45, 1.0, sp));
    shockGroup.visible = shockOp > 0.005;
    if (shockGroup.visible) {
      const r1Scale = 0.6 + easeOutCubic(sp) * 6.8;
      const r2Scale = 0.42 + easeOutCubic(clamp(sp * 1.15 - 0.06, 0, 1)) * 6.2;
      shock1.mesh.scale.set(r1Scale, r1Scale * 0.84, 1);
      shock2.mesh.scale.set(r2Scale, r2Scale * 0.88, 1);
      shockGroup.rotation.z = sp * 0.35;
      shock1.mat.uniforms.uOpacity.value = shockOp * 0.95;
      shock2.mat.uniforms.uOpacity.value = shockOp * 0.72;
    }
  }

  return { group, update };
}
