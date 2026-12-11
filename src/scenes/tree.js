import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalShardGeometry, createPineSprigGeometry } from '../utils/textures.js';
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
    // 从内层树干一直铺到最外层枝梢，形成厚实不透穿的 3D 树冠体积
    const layerSlot = Math.floor(i / tufts.length); // 0, 1, 2...
    const s = clamp(0.24 + layerSlot * 0.26 + rand() * 0.28, 0.18, 0.96);
    const r = tuft.len * s * 0.86;
    const a = tuft.azimuth + (rand() - 0.5) * 0.34;

    const tx = Math.cos(a) * r;
    const ty = tuft.y0 - tuft.droop * Math.pow(s, 1.25) + (rand() - 0.5) * 0.12;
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

    // 内层柔和烟熏玫瑰粉，外层枝尖温暖凝霜樱花粉（降低荧光紫饱和度，1:1 匹配原视频高级玫瑰色调！）
    sCol.setHSL(0.935 + (rand() - 0.5) * 0.02, 0.38 - s * 0.12, 0.50 + s * 0.38 + rand() * 0.08);
    sprigs.setColorAt(i, sCol);
  }
  if (sprigs.instanceColor) sprigs.instanceColor.needsUpdate = true;
  group.add(sprigs);

  // ===== 2. 38000 颗高锐度独立碎钻微粒（颗粒清脆分明，绝不糊成白雾棉花！） =====
  const pCount = Math.floor(38000 * CONFIG.particleScale);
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
      // 树底细腻砂砾星尘雪雾底座
      const r = Math.pow(rand(), 0.62) * (baseRadius * 0.96);
      const a = rand() * Math.PI * 2;
      const radialFade = 1.0 - r / (baseRadius * 1.02);
      tx = Math.cos(a) * r;
      ty = baseY + 0.05 - Math.pow(rand(), 1.3) * (0.28 + radialFade * 0.48);
      tz = Math.sin(a) * r;
      surfaceFactor = 0.5;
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
    const sRad = 0.35 + Math.pow(rand(), 1.25) * 7.2;
    scatterPos[i * 3] = Math.sin(sPhi) * Math.cos(sTheta) * sRad * 1.18;
    scatterPos[i * 3 + 1] = Math.cos(sPhi) * sRad * 0.92 + 0.15;
    scatterPos[i * 3 + 2] = Math.sin(sPhi) * Math.sin(sTheta) * sRad * 1.08;

    const sp = rand();
    if (sp > 0.88) {
      tmpCol.copy(cWhite);
    } else if (sp > 0.52) {
      tmpCol.copy(cRose).lerp(cSakura, surfaceFactor * 0.75 + rand() * 0.25);
    } else {
      tmpCol.copy(cDeepBerry).lerp(cRose, rand());
    }
    pColor[i * 3] = tmpCol.r;
    pColor[i * 3 + 1] = tmpCol.g;
    pColor[i * 3 + 2] = tmpCol.b;

    // 饱满清脆的碎钻与凝霜微粒尺寸（2.4px ~ 7.5px，既有砂砾锐度又有丰盈覆雪感！）
    pSize[i] = sp > 0.92 ? 0.125 + rand() * 0.095 : 0.048 + rand() * 0.058;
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

        float twinkle = 0.55 + 0.45 * sin(uTime * (2.6 + aSeed * 4.0) + aSeed * 25.0);
        float dist = max(-mv.z, 1.0);

        float ribGlow = 0.0;
        if (uRibbonBoost > 0.001) {
          float dy = abs(worldPos.y - uRibbonY);
          ribGlow = exp(-dy * dy * 2.4) * uRibbonBoost * 0.45;
        }

        gl_PointSize = clamp(aSize * (1.0 + uCharge * 0.30 + ribGlow * 0.2) * 305.0 * uPixelRatio / dist, 2.0, 17.0);

        vec3 baseC = mix(aColor, aColor * 0.62, sc * 0.55);
        vColor = mix(baseC, vec3(1.0, 0.96, 0.99), clamp(uCharge * 0.78 + ribGlow * 0.55, 0.0, 1.0));
        vAlpha = twinkle * (0.72 - sc * 0.20 + uCharge * 0.25) * smoothstep(28.0, 3.5, dist);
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
        float flash = 0.62 + 0.38 * sin(uTime * (2.0 + aSeed * 3.2) + aSeed * 30.0);
        gl_PointSize = clamp(aSize * (0.95 + flash * 0.25 + uCharge * 0.3) * 230.0 * uPixelRatio / dist, 4.0, 26.0);
        vAlpha = flash * (1.0 - uScatter * 0.35);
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

  // ===== 5. 碎晶炸开时的清透樱花粉切面大碎晶 =====
  const heroCount = Math.floor(60 * CONFIG.particleScale);
  const heroGeo = createCrystalShardGeometry(0.165, 0.90, 5);
  const heroMat = new THREE.MeshStandardMaterial({
    color: 0xf7bad8,
    emissive: 0x822858,
    emissiveIntensity: 0.58,
    roughness: 0.16,
    metalness: 0.28,
    flatShading: true,
    transparent: true,
    opacity: 0,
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
    // 让其中 4 块碎晶反射出原视频 pair_9.1 左图那样的高亮白粉镜面闪光！
    if (i === 2 || i === 7 || i === 13 || i === 22) {
      hCol.setRGB(1.6, 1.38, 1.5);
    } else {
      hCol.setRGB(1.0, 1.0, 1.0);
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

  function update(t) {
    const visible = t >= 2.1;
    group.visible = visible;
    if (!visible) return;

    const baseRot = t * 0.16;
    sprigs.rotation.y = baseRot;
    treeParticles.rotation.y = baseRot;
    icicles.rotation.y = baseRot;
    pearlPoints.rotation.y = baseRot;

    const formP = easeOutQuart(rangeProgress(t, 2.55, 5.0));
    const chargeP = easeInCubic(rangeProgress(t, 7.4, 8.82)) * (1.0 - smoothstep(8.82, 9.0, t));
    const scatterOut = easeOutExpo(rangeProgress(t, 8.82, 10.35));
    const gatherRaw = rangeProgress(t, 11.4, 13.85);
    const gatherBack = easeInOutCubic(gatherRaw);
    const scatterAmt = clamp(scatterOut * (1.0 - gatherBack), 0, 1);

    const swirlForm = (1.0 - formP) * 3.8;
    const vortexGather = gatherRaw > 0.001 && gatherRaw < 0.999 ? Math.sin(gatherRaw * Math.PI) : 0;

    const ribProg = easeInOutCubic(rangeProgress(t, 14.05, 15.78));
    const ribY = baseY + 0.18 + ribProg * (height - 0.08);
    const ribSweepBoost = smoothstep(14.0, 14.25, t) * (1.0 - smoothstep(15.65, 16.4, t));

    const fadeIn = smoothstep(2.2, 3.0, t);

    // 1. 立体 3D 羽状松枝层
    const sprigOp = smoothstep(3.2, 4.6, t) * (1.0 - smoothstep(0.03, 0.25, scatterAmt));
    sprigs.visible = sprigOp > 0.05;
    sprigMat.opacity = sprigOp * 0.96;
    sprigMat.emissiveIntensity = 0.58 + chargeP * 1.45;
    if (sprigs.visible) {
      for (let i = 0; i < sprigCount; i++) {
        const d = sprigData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        dummy.position.set(
          lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt),
          lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt),
          lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt)
        );
        const tumble = scatterAmt * (t - 8.8) * d.spin;
        dummy.rotation.set(d.pitchX + tumble, d.rotY + tumble * 0.7, d.rollZ + tumble * 0.5);
        dummy.scale.setScalar(d.scale * (0.25 + 0.75 * ef));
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
    particleMat.uniforms.uOpacity.value = fadeIn * 0.96;

    // 3. 珍珠光球
    const pearlOp = smoothstep(3.5, 4.8, t);
    pearlPoints.visible = pearlOp > 0.01;
    pearlMat.uniforms.uTime.value = t;
    pearlMat.uniforms.uForm.value = formP;
    pearlMat.uniforms.uScatter.value = scatterAmt;
    pearlMat.uniforms.uCharge.value = chargeP;
    pearlMat.uniforms.uOpacity.value = pearlOp * 0.92;

    // 4. 精选 ~92 枚发光白芯冰晶棱柱
    const icicleOp = smoothstep(3.4, 4.7, t) * (1.0 - smoothstep(0.04, 0.30, scatterAmt));
    icicles.visible = icicleOp > 0.01;
    icicleMat.opacity = icicleOp * 0.94;
    icicleMat.emissiveIntensity = 1.35 + chargeP * 1.4;
    if (icicles.visible) {
      for (let i = 0; i < icicleCount; i++) {
        const d = icicleData[i];
        const f = clamp((formP - d.seed * 0.18) / 0.82, 0, 1);
        const ef = easeOutCubic(f);
        dummy.position.set(
          lerp(lerp(d.sx * 0.45, d.tx, ef), d.sx, scatterAmt),
          lerp(lerp(d.sy * 0.45, d.ty, ef), d.sy, scatterAmt),
          lerp(lerp(d.sz * 0.45, d.tz, ef), d.sz, scatterAmt)
        );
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

    // 6. 树顶 14 芒立体水晶星簇
    const starIn = smoothstep(4.55, 5.2, t);
    const starDuringScatter = 1.0 - smoothstep(8.8, 9.0, t) + smoothstep(13.2, 13.9, t);
    const starOutForHeart = 1.0 - smoothstep(15.6, 16.05, t);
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

    const cfAmt = smoothstep(8.05, 8.78, t) * (1.0 - smoothstep(8.84, 9.02, t));
    chargeFlare.visible = cfAmt > 0.005;
    chargeFlareMat.opacity = cfAmt * 0.90;
    chargeFlare.scale.set(8.5 * (0.4 + cfAmt * 0.8), 2.2 * (0.4 + cfAmt * 0.7), 1);

    // 8. 双冲击波环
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
