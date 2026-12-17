import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalShardGeometry, createPineSprigGeometry } from '../utils/textures.js';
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
  baseY: -2.86,
  topY: 3.34,
  height: 6.20,
  baseRadius: 2.48,
};

/**
 * 核心主体 V4（1:1 放大镜级复刻 macro_tree_7.4 / macro_tree_20.5 左图全部微观结构）：
 * 1. 真实 3D 羽状松枝骨架层（920 簇立体分叉松枝 createPineSprigGeometry，开启 depthWrite 形成真实前后遮挡与树缘分叉松针剪影，完美遮挡绕到树背后的光带！）
 * 2. 细腻碎钻砂砾层（38000 颗高锐度 1.8~4.5px 独立碎钻微粒，颗粒分明、保留深莓红暗部层次，绝不糊成棉花团！）
 * 3. 璀璨冰晶吊坠层（仅精选 ~92 枚饱满发白发光的六棱冰晶棱柱点缀在各层松枝尖，如原视频中清晰可数的发光冰条！）
 * 4. 暖白珍珠灯珠层（~95 颗圆润发光珍珠光球错落嵌于松枝间）
 * 5. 树顶 14 芒立体水晶星簇（紧贴树尖，多层次金属玫瑰粉与白钻光芒）
 */
export function createTreeScene(glowTex, flareTex, mistTex, sparkleTex) {
  const group = new THREE.Group();
  const rand = createRNG(20251225);

  const { baseY, topY, height, baseRadius } = TREE_METRICS;

  // 圆锥表面积均匀分布的 280 个松枝生长节点
  const tufts = [];
  const tuftCount = 280;
  for (let i = 0; i < tuftCount; i++) {
    const frac = (i + 0.5) / tuftCount;
    const u = (1.0 - Math.pow(1.0 - frac, 0.57)) * 0.97 + 0.015;
    const y0 = baseY + u * height;
    const tierWave = 0.84 + 0.18 * Math.sin(u * Math.PI * 13.5) + 0.07 * Math.cos(u * Math.PI * 29.0 + i);
    const maxR = baseRadius * Math.pow(1.0 - u, 0.88) * tierWave;
    const azimuth = i * 2.3999632 + (rand() - 0.5) * 0.22;
    const len = maxR * (0.82 + rand() * 0.24);
    const droop = (0.18 + rand() * 0.15) * (1.0 - u * 0.55);
    tufts.push({ u, y0, azimuth, len, droop, maxR });
  }

  // ===== 1. 真实 3D 羽状松枝层（depthWrite: true，构建扎实立体松树暗部体积、边缘松针分叉与光带真实前后遮挡！） =====
  const sprigCount = Math.floor(920 * CONFIG.particleScale);
  const sprigGeo = createPineSprigGeometry();
  const sprigMat = new THREE.MeshStandardMaterial({
    color: 0xe69ab8,
    emissive: 0x73284a,
    emissiveIntensity: 0.60,
    roughness: 0.32,
    metalness: 0.20,
    flatShading: true,
    transparent: true,
    alphaTest: 0.15,
    depthWrite: true,
    opacity: 0.96,
  });

  const sprigs = new THREE.InstancedMesh(sprigGeo, sprigMat, sprigCount);
  const sprigData = [];
  const sCol = new THREE.Color();

  for (let i = 0; i < sprigCount; i++) {
    const tuft = tufts[i % tufts.length];
    const layerSlot = Math.floor(i / tufts.length);
    const s = clamp(0.24 + layerSlot * 0.26 + rand() * 0.28, 0.18, 0.96);
    const r = tuft.len * s * 0.86;
    const a = tuft.azimuth + (rand() - 0.5) * 0.34;
    const localV = (rand() - 0.5); // >0 位于枝团上表面（覆霜受光），<0 位于枝团下表面（深梅紫背光 AO 阴影）

    // 底层松枝自然圆弧垂裙：前侧微垂、两侧圆润收拢，告别生硬平底水平切线！
    const bottomSkirtArc = (1.0 - smoothstep(0.0, 0.18, tuft.u)) * (0.14 * Math.sin(a) - 0.08 * Math.pow(Math.cos(a), 2.0));
    const tx = Math.cos(a) * r;
    const ty = tuft.y0 - tuft.droop * Math.pow(s, 1.25) + localV * 0.14 + bottomSkirtArc;
    const tz = Math.sin(a) * r;

    const sAng = a + (rand() - 0.5) * 1.4;
    const sRad = 2.8 + rand() * 6.0;

    sprigData.push({
      tx, ty, tz,
      sx: Math.cos(sAng) * sRad,
      sy: ty + (rand() - 0.45) * 5.5,
      sz: Math.sin(sAng) * sRad,
      // PineSprig 沿 +Z 生长：rotation.y = Math.PI/2 - a 使其沿径向朝外伸展！
      rotY: Math.PI * 0.5 - a + (rand() - 0.5) * 0.35,
      pitchX: 0.18 + s * 0.22 + (rand() - 0.5) * 0.2,
      rollZ: (rand() - 0.5) * 0.45,
      scale: (0.72 + rand() * 0.62) * (1.15 - tuft.u * 0.52),
      spin: (rand() - 0.5) * 3.6,
      seed: rand(),
    });

    // 3D 上表面积雪受光 vs 枝底深紫梅 AO 阴影（赋予每一层松枝强烈的立体浮雕明暗！）
    const aoLight = clamp(0.46 + s * 0.34 + localV * 0.24 + rand() * 0.06, 0.22, 0.95);
    sCol.setHSL(0.935 + (rand() - 0.5) * 0.02, 0.42 - aoLight * 0.16, aoLight);
    sprigs.setColorAt(i, sCol);
  }
  if (sprigs.instanceColor) sprigs.instanceColor.needsUpdate = true;
  group.add(sprigs);

  // ===== 1.5 树冠内部丝绒柔粉次表面底晕（280 团柔和玫瑰光雾，消除松针间干瘪黑孔，赋予原视频温润绒感！） =====
  const tuftGlowPos = new Float32Array(tuftCount * 3);
  const tuftGlowSize = new Float32Array(tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const tf = tufts[i];
    const r = tf.len * 0.52;
    tuftGlowPos[i * 3] = Math.cos(tf.azimuth) * r;
    tuftGlowPos[i * 3 + 1] = tf.y0 - tf.droop * 0.45;
    tuftGlowPos[i * 3 + 2] = Math.sin(tf.azimuth) * r;
    tuftGlowSize[i] = (0.62 + rand() * 0.35) * (1.15 - tf.u * 0.52);
  }
  const tuftGlowGeo = new THREE.BufferGeometry();
  tuftGlowGeo.setAttribute('position', new THREE.BufferAttribute(tuftGlowPos, 3));
  tuftGlowGeo.setAttribute('aSize', new THREE.BufferAttribute(tuftGlowSize, 1));
  const tuftGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: mistTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 0 },
      uCharge: { value: 0 },
      uHeartbeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * 215.0 * uPixelRatio / max(-mv.z, 1.2), 6.0, 68.0);
        vAlpha = 0.115;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uCharge;
      uniform float uHeartbeat;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.88, 0.42, 0.66), vec3(1.0, 0.90, 0.96), clamp(uCharge * 0.85 + uHeartbeat * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col, tex.a * vAlpha * (1.28 + uHeartbeat * 0.32) * uOpacity);
      }
    `,
  });
  const tuftGlowPoints = new THREE.Points(tuftGlowGeo, tuftGlowMat);
  group.add(tuftGlowPoints);

  // ===== 2. 44000 颗高锐度独立碎钻微粒 + 6000 颗极细粉末状树底圆弧星雾裙 =====
  const pCount = Math.floor(44000 * CONFIG.particleScale);
  const treePos = new Float32Array(pCount * 3);
  const cloudPos = new Float32Array(pCount * 3);
  const scatterPos = new Float32Array(pCount * 3);
  const pColor = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const pSeed = new Float32Array(pCount);

  const cDeepBerry = new THREE.Color(0xb0427a);
  const cRose = new THREE.Color(0xeb84b8);
  const cSakura = new THREE.Color(0xffcae4);
  const cWhite = new THREE.Color(0xffffff);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    let tx, ty, tz, surfaceFactor = 0;
    const mode = rand();

    if (mode < 0.78) {
      const tuft = tufts[Math.floor(rand() * tufts.length)];
      const s = Math.pow(rand(), 0.62);
      const r = tuft.len * (0.10 + 0.94 * s);
      const puff = (0.14 + 0.20 * (1.0 - tuft.u * 0.55)) * (0.38 + 0.62 * Math.sin(s * Math.PI));
      const a = tuft.azimuth + (rand() - 0.5) * 0.36;

      tx = Math.cos(a) * r + (rand() - 0.5) * puff;
      ty = tuft.y0 - tuft.droop * Math.pow(s, 1.3) + (rand() - 0.5) * puff;
      tz = Math.sin(a) * r + (rand() - 0.5) * puff;
      surfaceFactor = s;
    } else if (mode < 0.90) {
      // 树冠四周轻盈逸散的细碎星尘点（看 macro_tree_7.4 左图边缘细密清晰的独立小亮点！）
      const tuft = tufts[Math.floor(rand() * tufts.length)];
      const r = tuft.len * (0.95 + Math.pow(rand(), 1.5) * 0.28);
      const a = tuft.azimuth + (rand() - 0.5) * 0.52;
      tx = Math.cos(a) * r;
      ty = tuft.y0 - tuft.droop + (rand() - 0.5) * 0.36;
      tz = Math.sin(a) * r;
      surfaceFactor = 0.92;
    } else {
      // 树底细腻粉末状圆弧星尘底座（微细 1.4~3.2px 粉雾自然渐隐，彻底告别大颗粒圆点底边！）
      const r = Math.pow(rand(), 0.58) * (baseRadius * 0.98);
      const a = rand() * Math.PI * 2;
      const radialFade = 1.0 - r / (baseRadius * 1.02);
      tx = Math.cos(a) * r;
      ty = baseY + 0.10 - Math.pow(rand(), 1.15) * (0.24 + radialFade * 0.56);
      tz = Math.sin(a) * r;
      surfaceFactor = -1.0; // 标记为细腻底雾
    }

    treePos[i * 3] = tx;
    treePos[i * 3 + 1] = ty;
    treePos[i * 3 + 2] = tz;

    const cPhi = Math.acos(2 * rand() - 1);
    const cTheta = rand() * Math.PI * 2;
    const cRad = 0.7 + Math.pow(rand(), 0.65) * 4.8;
    cloudPos[i * 3] = Math.sin(cPhi) * Math.cos(cTheta) * cRad;
    cloudPos[i * 3 + 1] = Math.cos(cPhi) * cRad * 0.85 + 0.25;
    cloudPos[i * 3 + 2] = Math.sin(cPhi) * Math.sin(cTheta) * cRad;

    const sPhi = Math.acos(2 * rand() - 1);
    const sTheta = rand() * Math.PI * 2;
    const sRad = 1.05 + Math.pow(rand(), 0.74) * 8.4;
    scatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.22;
    scatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.92 + 0.15;
    scatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad * 1.08;

    const isBaseMist = surfaceFactor < -0.5;
    const sf = isBaseMist ? 0.45 : surfaceFactor;
    const sp = rand();
    if (!isBaseMist && sp > 0.88) {
      tmpCol.copy(cWhite);
    } else if (sp > 0.48) {
      tmpCol.copy(cRose).lerp(cSakura, sf * 0.75 + rand() * 0.25);
    } else {
      tmpCol.copy(cDeepBerry).lerp(cRose, rand());
    }
    pColor[i * 3] = tmpCol.r;
    pColor[i * 3 + 1] = tmpCol.g;
    pColor[i * 3 + 2] = tmpCol.b;

    pSize[i] = isBaseMist
      ? 0.024 + rand() * 0.032
      : sp > 0.92
        ? 0.125 + rand() * 0.095
        : 0.046 + rand() * 0.056;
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
      uHeartbeat: { value: 0.0 },
      uOpacity: { value: 0 },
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
      uniform float uHeartbeat;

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

        float twinkle = 0.55 + 0.45 * sin(uTime * (2.6 + aSeed * 4.0) + aSeed * 25.0);
        float dist = max(-mv.z, 1.0);

        float ribGlow = 0.0;
        if (uRibbonBoost > 0.001) {
          float dy = abs(worldPos.y - uRibbonY);
          ribGlow = exp(-dy * dy * 2.4) * uRibbonBoost * 0.45;
        }

        // 心跳与许愿共鸣波：自树顶心冠向下温柔漫溢的暖香槟粉呼吸光波
        float crownWave = uHeartbeat * (0.35 + 0.65 * heightNorm);

        gl_PointSize = clamp(aSize * (1.0 + uCharge * 0.30 + ribGlow * 0.2 + crownWave * 0.16) * 305.0 * uPixelRatio / dist, 2.0, 17.5);

        vec3 baseC = mix(aColor, aColor * 0.62, sc * 0.55);

        // 高定珠宝级微弱钻石光谱火彩（仅顶尖 11% 碎钻随旋转折射极淡香槟金与冰欧泊蓝火彩）
        if (aSeed > 0.89) {
          float firePhase = uTime * 2.8 + aSeed * 57.0;
          float fireFlash = pow(0.5 + 0.5 * sin(firePhase), 5.0);
          vec3 champagneGold = vec3(1.0, 0.94, 0.82);
          vec3 iceOpal = vec3(0.86, 0.95, 1.0);
          vec3 fireTint = mix(champagneGold, iceOpal, 0.5 + 0.5 * cos(firePhase * 0.7));
          baseC = mix(baseC, fireTint, fireFlash * 0.58);
        }

        vColor = mix(baseC, vec3(1.0, 0.95, 0.98), clamp(uCharge * 0.78 + ribGlow * 0.55 + crownWave * 0.36, 0.0, 1.0));
        vAlpha = twinkle * (0.72 - sc * 0.20 + uCharge * 0.25 + crownWave * 0.14) * smoothstep(28.0, 3.5, dist);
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
        float core = exp(-r2 * 6.0);
        float rim = exp(-r2 * 2.2) * 0.36;
        gl_FragColor = vec4(vColor * (1.02 + core * 0.55), (core + rim) * vAlpha * uOpacity);
      }
    `,
  });

  const treeParticles = new THREE.Points(particleGeo, particleMat);
  group.add(treeParticles);

  // ===== 3. 顺着松枝向外斜垂伸展的 ~125 枚凝霜发光冰晶枝尖（严格沿松枝生长方向用四元数对齐，不再竖立如杏仁！） =====
  const icicleCount = Math.floor(126 * CONFIG.particleScale);
  const icicleGeo = createCrystalShardGeometry(0.036, 0.38, 5);
  const icicleMat = new THREE.MeshStandardMaterial({
    color: 0xfff6fb,
    emissive: 0xf7a4d0,
    emissiveIntensity: 1.18,
    roughness: 0.10,
    metalness: 0.25,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });

  const icicles = new THREE.InstancedMesh(icicleGeo, icicleMat, icicleCount);
  const icicleData = [];
  const yAxis = new THREE.Vector3(0, 1, 0);
  const branchDir = new THREE.Vector3();
  const qAlign = new THREE.Quaternion();

  for (let i = 0; i < icicleCount; i++) {
    const tuft = tufts[(i * 2 + 1) % tufts.length];
    const s = 0.56 + rand() * 0.38;
    const r = tuft.len * s * 0.94;
    const a = tuft.azimuth + (rand() - 0.5) * 0.26;

    const tx = Math.cos(a) * r;
    const ty = tuft.y0 - tuft.droop * s + (rand() - 0.5) * 0.08;
    const tz = Math.sin(a) * r;

    // 严格沿该松枝向外微垂方向（径向朝外 + 向下垂 0.42）对齐冰晶长轴！
    branchDir.set(
      Math.cos(a) + (rand() - 0.5) * 0.25,
      -0.38 - rand() * 0.28,
      Math.sin(a) + (rand() - 0.5) * 0.25
    ).normalize();
    qAlign.setFromUnitVectors(yAxis, branchDir);
    const eul = new THREE.Euler().setFromQuaternion(qAlign);

    const sAng = a + (rand() - 0.5) * 1.2;
    const sRad = 3.0 + rand() * 5.8;

    icicleData.push({
      tx, ty, tz,
      sx: Math.cos(sAng) * sRad,
      sy: ty + (rand() - 0.45) * 5.2,
      sz: Math.sin(sAng) * sRad,
      rx: eul.x,
      ry: eul.y,
      rz: eul.z,
      scale: (0.72 + rand() * 0.58) * (1.12 - tuft.u * 0.42),
      spin: (rand() - 0.5) * 3.8,
      seed: rand(),
    });
  }
  group.add(icicles);

  // ===== 4. 树冠圆润发光珍珠灯珠（~96 颗，还原 macro_tree_20.5 左图树身错落的圆润白粉珍珠光点！） =====
  const pearlCount = Math.floor(96 * CONFIG.particleScale);
  const pearlTreePos = new Float32Array(pearlCount * 3);
  const pearlScatterPos = new Float32Array(pearlCount * 3);
  const pearlSize = new Float32Array(pearlCount);
  const pearlSeed = new Float32Array(pearlCount);

  for (let i = 0; i < pearlCount; i++) {
    const tuft = tufts[(i * 5 + 2) % tufts.length];
    const s = 0.48 + rand() * 0.46;
    const r = tuft.len * s * 0.92;
    const a = tuft.azimuth + (rand() - 0.5) * 0.3;
    pearlTreePos[i * 3] = Math.cos(a) * r;
    pearlTreePos[i * 3 + 1] = tuft.y0 - tuft.droop * s;
    pearlTreePos[i * 3 + 2] = Math.sin(a) * r;

    const sa = rand() * Math.PI * 2;
    const sr = 1.6 + rand() * 6.4;
    pearlScatterPos[i * 3] = Math.cos(sa) * sr;
    pearlScatterPos[i * 3 + 1] = (rand() - 0.45) * 5.8;
    pearlScatterPos[i * 3 + 2] = Math.sin(sa) * sr;

    pearlSize[i] = 0.24 + Math.pow(rand(), 1.6) * 0.26;
    pearlSeed[i] = rand();
  }

  const pearlGeo = new THREE.BufferGeometry();
  pearlGeo.setAttribute('position', new THREE.BufferAttribute(pearlTreePos, 3));
  pearlGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(pearlScatterPos, 3));
  pearlGeo.setAttribute('aSize', new THREE.BufferAttribute(pearlSize, 1));
  pearlGeo.setAttribute('aSeed', new THREE.BufferAttribute(pearlSeed, 1));

  const pearlMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uForm: { value: 0 },
      uScatter: { value: 0 },
      uCharge: { value: 0 },
      uHeartbeat: { value: 0 },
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
      uniform float uHeartbeat;
      varying float vAlpha;
      void main() {
        vec3 p = mix(aScatterPos * 0.5, position, uForm);
        p = mix(p, aScatterPos, uScatter);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.0);
        float flash = 0.62 + 0.38 * sin(uTime * (2.0 + aSeed * 3.2) + aSeed * 30.0);
        gl_PointSize = clamp(aSize * (0.95 + flash * 0.25 + uCharge * 0.3 + uHeartbeat * 0.22 + uScatter * 0.45) * 235.0 * uPixelRatio / dist, 4.0, 34.0);
        vAlpha = (flash + uHeartbeat * 0.25) * (1.0 - uScatter * 0.15);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        // 饱满明亮的珍珠白芯 + 柔和樱花粉外晕
        float whiteCore = exp(-r2 * 9.5);
        float pinkHalo = exp(-r2 * 2.6);
        vec3 col = mix(vec3(1.0, 0.65, 0.86), vec3(1.0, 0.99, 1.0), whiteCore);
        gl_FragColor = vec4(col * 1.35, (whiteCore * 0.9 + pinkHalo * 0.42) * vAlpha * uOpacity);
      }
    `,
  });
  const pearlPoints = new THREE.Points(pearlGeo, pearlMat);
  group.add(pearlPoints);

  // ===== 4.5 高定珠宝级四芒十字钻闪层（58 颗枝尖切面钻石星芒，随树体旋转折射出清脆灵动的十字星闪！） =====
  const sparkleCount = Math.floor(58 * CONFIG.particleScale);
  const spkTreePos = new Float32Array(sparkleCount * 3);
  const spkScatterPos = new Float32Array(sparkleCount * 3);
  const spkSize = new Float32Array(sparkleCount);
  const spkSeed = new Float32Array(sparkleCount);
  for (let i = 0; i < sparkleCount; i++) {
    const tuft = tufts[(i * 7 + 3) % tufts.length];
    const r = tuft.len * (0.82 + rand() * 0.18);
    const a = tuft.azimuth + (rand() - 0.5) * 0.22;
    spkTreePos[i * 3] = Math.cos(a) * r;
    spkTreePos[i * 3 + 1] = tuft.y0 - tuft.droop * 0.85;
    spkTreePos[i * 3 + 2] = Math.sin(a) * r;

    const sa = rand() * Math.PI * 2;
    const sr = 2.0 + rand() * 5.8;
    spkScatterPos[i * 3] = Math.cos(sa) * sr;
    spkScatterPos[i * 3 + 1] = (rand() - 0.45) * 5.2;
    spkScatterPos[i * 3 + 2] = Math.sin(sa) * sr;

    spkSize[i] = 0.26 + rand() * 0.24;
    spkSeed[i] = rand();
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(spkTreePos, 3));
  sparkleGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(spkScatterPos, 3));
  sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(spkSize, 1));
  sparkleGeo.setAttribute('aSeed', new THREE.BufferAttribute(spkSeed, 1));

  const sparkleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: sparkleTex },
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uForm: { value: 0 },
      uScatter: { value: 0 },
      uHeartbeat: { value: 0 },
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
      uniform float uHeartbeat;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 p = mix(aScatterPos * 0.45, position, uForm);
        p = mix(p, aScatterPos, uScatter);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.0);
        // 间歇清脆闪烁：同一时刻仅部分枝尖折射出十字钻芒，优雅灵动不杂乱
        float glint = pow(0.5 + 0.5 * sin(uTime * (1.7 + aSeed * 2.4) + aSeed * 37.0), 5.5);
        float boost = clamp(glint + uHeartbeat * 0.42, 0.0, 1.25);
        gl_PointSize = clamp(aSize * (0.75 + boost * 0.65) * 240.0 * uPixelRatio / dist, 5.0, 32.0);
        vAlpha = boost * (1.0 - uScatter * 0.45);
        vTint = aSeed;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vTint;
      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 warmChampagne = vec3(1.0, 0.95, 0.88);
        vec3 sakuraWhite = vec3(1.0, 0.90, 0.97);
        vec3 col = mix(sakuraWhite, warmChampagne, step(0.55, vTint));
        gl_FragColor = vec4(col * 1.25, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
  group.add(sparklePoints);

  // ===== 5. 碎晶炸开时的半透明 Fresnel + 尖端凝光玫瑰石英大碎晶（彻底告别哑光平板多边形，对齐 audit_10.0 左图透亮晶尖！） =====
  const heroCount = Math.floor(64 * CONFIG.particleScale);
  const heroGeo = createCrystalShardGeometry(0.16, 0.92, 6);
  const heroMat = createCrystalMaterial({
    deepColor: 0x5c1238,
    midColor: 0xeb88bc,
    rimColor: 0xfff5fb,
    opacity: 0.92,
    fresnelPower: 1.85,
    fresnelStrength: 1.38,
    specularStrength: 2.2,
    frostTip: 0.72,
    instanced: true,
  });
  const heroShards = new THREE.InstancedMesh(heroGeo, heroMat, heroCount);
  const heroData = [];
  const hCol = new THREE.Color();
  for (let i = 0; i < heroCount; i++) {
    const isHeroClose = i < 16;
    const ang = (i / (isHeroClose ? 16 : heroCount)) * Math.PI * 2 + (rand() - 0.5) * 0.55;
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
    if (i === 2 || i === 7 || i === 13 || i === 22) {
      hCol.setRGB(1.45, 1.32, 1.40);
    } else {
      hCol.setHSL(0.92 + (rand() - 0.5) * 0.03, 0.55, 0.72 + rand() * 0.22);
    }
    heroShards.setColorAt(i, hCol);
  }
  if (heroShards.instanceColor) heroShards.instanceColor.needsUpdate = true;
  group.add(heroShards);

  // ===== 6. 树顶 14 芒立体多切面冰晶星簇（还原 macro_tree_7.4 左图紧贴树尖的精致立体多刺冰晶星！） =====
  const starGroup = new THREE.Group();
  // 紧坐于树尖正上方，与树尖松针自然衔接无断层！
  starGroup.position.set(0, topY + 0.02, 0);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd8ec,
    emissive: 0x9e326c,
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.62,
    flatShading: true,
    transparent: true,
    opacity: 0,
  });

  // 主垂直高尖 + 横向与斜向 14 根长短错落的纤细冰晶芒刺
  const spikeDefs = [
    { len: 0.72, rad: 0.058, rx: 0, ry: 0, rz: 0 },
    { len: 0.58, rad: 0.052, rx: 0, ry: 0, rz: Math.PI / 2 },
    { len: 0.50, rad: 0.046, rx: 0, ry: 0, rz: Math.PI / 4 },
    { len: 0.50, rad: 0.046, rx: 0, ry: 0, rz: -Math.PI / 4 },
    { len: 0.44, rad: 0.042, rx: Math.PI / 3, ry: 0.4, rz: 0.35 },
    { len: 0.44, rad: 0.042, rx: -Math.PI / 3, ry: -0.4, rz: -0.35 },
    { len: 0.40, rad: 0.038, rx: 0.5, ry: 0.8, rz: 1.1 },
    { len: 0.40, rad: 0.038, rx: -0.5, ry: -0.8, rz: -1.1 },
  ];
  spikeDefs.forEach((sd) => {
    const m = new THREE.Mesh(createCrystalShardGeometry(sd.rad, sd.len, 4), starMat);
    m.rotation.set(sd.rx, sd.ry, sd.rz);
    starGroup.add(m);
  });

  const starFlareMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffe4f3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starFlare = new THREE.Sprite(starFlareMat);
  starFlare.scale.set(0.85, 0.85, 1);
  starGroup.add(starFlare);
  group.add(starGroup);

  // ===== 7. 蓄力与逆流重组牵引流线 =====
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

  // 蓄力爆裂前树心浮现的能量光弧泡（对齐 audit_8.6.png 左图树心圆形能量波纹！）
  const chargeBubbleMat = new THREE.MeshBasicMaterial({
    color: 0xffe2f2,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeBubble = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.024, 8, 96, Math.PI * 1.45), chargeBubbleMat);
  chargeBubble.position.set(0, 0.15, 0.95);
  group.add(chargeBubble);

  // ===== 8. 恒定纤薄宽度断续双冲击波环 =====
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

  function heartbeat(dt) {
    const period = 1.18;
    const phase = (dt % period) / period;
    const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.06, 2));
    const beat2 = 0.60 * Math.exp(-Math.pow((phase - 0.28) / 0.072, 2));
    return beat1 + beat2;
  }

  function update(t, wishBurst = 0) {
    const visible = t >= 2.1;
    group.visible = visible;
    if (!visible) return;

    const baseRot = t * 0.16;
    sprigs.rotation.y = baseRot;
    tuftGlowPoints.rotation.y = baseRot;
    treeParticles.rotation.y = baseRot;
    icicles.rotation.y = baseRot;
    pearlPoints.rotation.y = baseRot;
    sparklePoints.rotation.y = baseRot;

    const beatWeight = smoothstep(18.6, 19.2, t);
    const hb = clamp(beatWeight * heartbeat(Math.max(0, t - 18.6)) * 0.55 + wishBurst * 0.95, 0, 1.35);

    const formP = easeInOutCubic(rangeProgress(t, 2.95, 5.05));
    const chargeP = easeInCubic(rangeProgress(t, 7.4, 8.78)) * (1.0 - smoothstep(8.78, 8.87, t));
    const scatterOut = easeOutExpo(rangeProgress(t, 8.82, 10.35));
    const gatherRaw = rangeProgress(t, 11.4, 13.85);
    const gatherBack = easeInOutCubic(gatherRaw);
    const scatterAmt = clamp(scatterOut * (1.0 - gatherBack), 0, 1);

    const swirlForm = (1.0 - formP) * 3.8;
    const vortexGather = gatherRaw > 0.001 && gatherRaw < 0.999 ? Math.sin(gatherRaw * Math.PI) : 0;

    const ribProg = easeInOutCubic(rangeProgress(t, 14.78, 16.32));
    const ribY = baseY + 0.24 + ribProg * (height - 0.10);
    const ribSweepBoost = smoothstep(14.72, 14.95, t) * (1.0 - smoothstep(16.15, 16.85, t));

    const fadeIn = smoothstep(2.2, 3.0, t);

    // 1.5 丝绒柔粉内衬底晕
    const tgOp = fadeIn * formP * (1.0 - smoothstep(0.02, 0.18, scatterAmt));
    tuftGlowPoints.visible = tgOp > 0.005;
    tuftGlowMat.uniforms.uOpacity.value = tgOp;
    tuftGlowMat.uniforms.uCharge.value = chargeP;
    tuftGlowMat.uniforms.uHeartbeat.value = hb;

    // 1. 立体 3D 羽状松枝层（炸裂期保留 36% 深酒红 3D 碎枝蕾丝纹理飞散，1:1 还原 orig_8.9 / orig_11.8 深色立体碎枝质感！）
    const isGathering = gatherRaw > 0.08 && gatherRaw < 0.995;
    const sprigVis = isGathering
      ? lerp(0.36, 1.0, smoothstep(0.08, 0.58, gatherRaw))
      : lerp(1.0, 0.36, smoothstep(0.02, 0.28, scatterAmt));
    const sprigOp = smoothstep(3.1, 4.5, t) * sprigVis;
    sprigs.visible = sprigOp > 0.04;
    sprigMat.opacity = sprigOp * 0.96;
    sprigMat.emissiveIntensity = (0.60 + chargeP * 1.45 + hb * 0.28) * (1.0 - scatterAmt * 0.45);
    if (sprigs.visible) {
      for (let i = 0; i < sprigCount; i++) {
        const d = sprigData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        let px = lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt);
        let py = lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt);
        let pz = lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt);

        if (vortexGather > 0.001) {
          const funnelR = lerp(Math.hypot(d.tx, d.tz) + 0.2, Math.hypot(d.sx, d.sz) * 0.42, scatterAmt);
          const ang = Math.atan2(d.tz, d.tx) + vortexGather * (4.2 + d.seed * 2.0);
          px = lerp(px, Math.cos(ang) * funnelR, vortexGather * 0.82);
          py = lerp(py, lerp(d.ty, d.sy * 0.65, scatterAmt), vortexGather * 0.82);
          pz = lerp(pz, Math.sin(ang) * funnelR, vortexGather * 0.82);
        }

        dummy.position.set(px, py, pz);
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(d.pitchX + tumble, d.rotY + tumble * 0.7, d.rollZ + tumble * 0.5);
        dummy.scale.setScalar(d.scale * (0.25 + 0.75 * ef) * (1.0 - scatterAmt * 0.25));
        dummy.updateMatrix();
        sprigs.setMatrixAt(i, dummy.matrix);
      }
      sprigs.instanceMatrix.needsUpdate = true;
    }

    // 2. 碎钻星尘云
    particleMat.uniforms.uTime.value = t;
    particleMat.uniforms.uForm.value = formP;
    particleMat.uniforms.uScatter.value = scatterAmt;
    particleMat.uniforms.uSwirl.value = swirlForm;
    particleMat.uniforms.uVortexGather.value = vortexGather;
    particleMat.uniforms.uCharge.value = chargeP;
    particleMat.uniforms.uRibbonY.value = ribY;
    particleMat.uniforms.uRibbonBoost.value = ribSweepBoost;
    particleMat.uniforms.uHeartbeat.value = hb;
    particleMat.uniforms.uOpacity.value = fadeIn * 0.96;

    // 3. 珍珠光球
    const pearlOp = smoothstep(3.5, 4.8, t);
    pearlPoints.visible = pearlOp > 0.01;
    pearlMat.uniforms.uTime.value = t;
    pearlMat.uniforms.uForm.value = formP;
    pearlMat.uniforms.uScatter.value = scatterAmt;
    pearlMat.uniforms.uCharge.value = chargeP;
    pearlMat.uniforms.uHeartbeat.value = hb;
    pearlMat.uniforms.uOpacity.value = pearlOp * 0.92;

    // 3.5 四芒十字钻闪层
    const spkOp = smoothstep(3.8, 5.0, t);
    sparklePoints.visible = spkOp > 0.01;
    sparkleMat.uniforms.uTime.value = t;
    sparkleMat.uniforms.uForm.value = formP;
    sparkleMat.uniforms.uScatter.value = scatterAmt;
    sparkleMat.uniforms.uHeartbeat.value = hb;
    sparkleMat.uniforms.uOpacity.value = spkOp * 0.88;

    // 4. 顺枝凝霜冰晶枝尖（重组期同步旋风回归）
    const icicleVis = isGathering
      ? smoothstep(0.12, 0.58, gatherRaw)
      : 1.0 - smoothstep(0.04, 0.30, scatterAmt);
    const icicleOp = smoothstep(3.2, 4.5, t) * icicleVis;
    icicles.visible = icicleOp > 0.01;
    icicleMat.opacity = icicleOp * 0.94;
    icicleMat.emissiveIntensity = 1.18 + chargeP * 1.4 + hb * 0.35;
    if (icicles.visible) {
      for (let i = 0; i < icicleCount; i++) {
        const d = icicleData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        let px = lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt);
        let py = lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt);
        let pz = lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt);

        if (vortexGather > 0.001) {
          const funnelR = lerp(Math.hypot(d.tx, d.tz) + 0.2, Math.hypot(d.sx, d.sz) * 0.42, scatterAmt);
          const ang = Math.atan2(d.tz, d.tx) + vortexGather * (4.2 + d.seed * 2.0);
          px = lerp(px, Math.cos(ang) * funnelR, vortexGather * 0.82);
          py = lerp(py, lerp(d.ty, d.sy * 0.65, scatterAmt), vortexGather * 0.82);
          pz = lerp(pz, Math.sin(ang) * funnelR, vortexGather * 0.82);
        }

        dummy.position.set(px, py, pz);
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(d.rx + tumble, d.ry + tumble * 0.6, d.rz + tumble * 0.5);
        const sc = d.scale * (0.3 + 0.7 * ef) * (1.0 + chargeP * 0.22);
        dummy.scale.set(sc, sc * 1.05, sc);
        dummy.updateMatrix();
        icicles.setMatrixAt(i, dummy.matrix);
      }
      icicles.instanceMatrix.needsUpdate = true;
    }

    // 5. 近景切面大碎晶
    const heroActive = t >= 8.8 && t <= 13.85;
    heroShards.visible = heroActive;
    if (heroActive) {
      const hOut = easeOutQuart(rangeProgress(t, 8.82, 10.4));
      const hBack = easeInOutCubic(rangeProgress(t, 11.35, 13.5));
      const hProg = clamp(hOut * (1.0 - hBack), 0, 1);
      const hAlpha = smoothstep(8.82, 9.02, t) * (1.0 - smoothstep(13.05, 13.78, t));
      heroMat.uniforms.uOpacity.value = hAlpha * 0.94;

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

    // 6. 树顶 14 芒立体水晶星簇
    const starIn = smoothstep(4.55, 5.2, t);
    const starDuringScatter = 1.0 - smoothstep(8.8, 9.0, t) + smoothstep(13.2, 13.9, t);
    const starOutForHeart = 1.0 - smoothstep(16.05, 16.48, t);
    const starAlpha = starIn * clamp(starDuringScatter, 0, 1) * starOutForHeart;

    starGroup.visible = starAlpha > 0.01;
    if (starGroup.visible) {
      starGroup.rotation.y = t * 0.75;
      const pulse = 1.28 * (1.0 + 0.07 * Math.sin(t * 4.2) + chargeP * 0.32);
      starGroup.scale.setScalar(starAlpha * pulse);
      starMat.opacity = starAlpha * 0.98;
      starFlareMat.opacity = starAlpha * 0.42;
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

    const cfAmt = smoothstep(8.05, 8.76, t) * (1.0 - smoothstep(8.79, 8.88, t));
    chargeFlare.visible = cfAmt > 0.005;
    chargeFlareMat.opacity = cfAmt * 0.90;
    chargeFlare.scale.set(8.5 * (0.4 + cfAmt * 0.8), 2.2 * (0.4 + cfAmt * 0.7), 1);

    chargeBubble.visible = cfAmt > 0.01;
    if (chargeBubble.visible) {
      chargeBubble.rotation.z = t * 1.8;
      chargeBubble.scale.setScalar(0.65 + cfAmt * 0.55);
      chargeBubbleMat.opacity = cfAmt * 0.52;
    }

    // 8. 双冲击波环（8.78s 爆发 -> 9.88s 扩散出画消散，确保 9.1s 清晰醒目且 10.0s 纯净无残圈！）
    const sp = rangeProgress(t, 8.78, 9.88);
    const shockOp = smoothstep(0.0, 0.06, sp) * (1.0 - smoothstep(0.55, 1.0, sp));
    shockGroup.visible = shockOp > 0.005;
    if (shockGroup.visible) {
      const rx1 = 1.05 + easeOutCubic(sp) * 6.4;
      const ry1 = rx1 * 0.88;
      const rx2 = 0.65 + easeOutCubic(clamp(sp * 1.05 - 0.03, 0, 1)) * 4.4;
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
