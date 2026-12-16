import * as THREE from 'three';
import { createCrystalShardGeometry } from '../utils/textures.js';
import { createCrystalMaterial } from '../utils/crystalMaterial.js';
import { createRNG, easeInCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第一幕 V5（精细对齐 audit_0.5.png 左图）：穿越星门 crossGate(t)
 * - 3 层同心嵌套的半透明 Fresnel 玫瑰玻璃装甲星环（边缘泛粉白荧光、内芯深玫瑰通透）
 * - 左下与右侧醒目的拉丝银白弧形护甲片 + 紧贴外缘切向簇生的冰晶尖刺
 * - 环绕星轨的气态粉紫星云拖尾与环上闪烁星斑
 * - 内发光渐变中心菱形水晶核（中心白亮炽热、两端粉晶半透明）+ 柔光晕与伴星
 */
export function createPortalScene(flareTex, glowTex) {
  const group = new THREE.Group();
  group.position.y = -0.02;
  group.scale.set(1.20, 0.98, 1.0);
  const rand = createRNG(2002);

  // 半透明 Fresnel 玻璃冰晶环材质（边缘高亮泛白粉，中心深莓红通透）
  const glassRingMat = createCrystalMaterial({
    deepColor: 0x2e051b,
    midColor: 0xc94e8c,
    rimColor: 0xffd8ee,
    opacity: 0.90,
    fresnelPower: 1.85,
    fresnelStrength: 1.45,
    specularStrength: 1.75,
  });

  const subTrackMat = createCrystalMaterial({
    deepColor: 0x1f0312,
    midColor: 0x993068,
    rimColor: 0xf7a8d4,
    opacity: 0.85,
    fresnelPower: 2.0,
    fresnelStrength: 1.15,
    specularStrength: 1.3,
  });

  // 左右两侧醒目的银白拉丝金属护甲片（audit_0.5.png 左图标志性细节）
  const silverArmorMat = createCrystalMaterial({
    deepColor: 0x7d586e,
    midColor: 0xeae0e8,
    rimColor: 0xffffff,
    opacity: 0.96,
    fresnelPower: 1.5,
    fresnelStrength: 1.35,
    specularStrength: 2.2,
  });

  const brightRimMat = new THREE.MeshBasicMaterial({
    color: 0xffbde2,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 切向斜刺的半透明粉晶簇
  const spikeGeo = createCrystalShardGeometry(0.13, 0.66, 5);
  const spikeMat = createCrystalMaterial({
    deepColor: 0x4a0b2d,
    midColor: 0xe474ae,
    rimColor: 0xffe4f4,
    opacity: 0.92,
    fresnelPower: 1.9,
    fresnelStrength: 1.3,
    specularStrength: 1.65,
    frostTip: 0.42,
    instanced: true,
  });

  // 星环周围的气态星云丝带光晕
  function createRingNebulaTrail(radius, width) {
    const geo = new THREE.RingGeometry(radius - width, radius + width, 120, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: radius - width },
        uOuter: { value: radius + width },
        uOpacity: { value: 0.34 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uInner;
        uniform float uOuter;
        uniform float uOpacity;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float mid = 0.5 * (uInner + uOuter);
          float hw = 0.5 * (uOuter - uInner);
          float g = exp(-pow((r - mid) / (hw * 0.46), 2.0));
          float ang = atan(vPos.y, vPos.x);
          float swirl = 0.45 + 0.55 * sin(ang * 2.0 - uTime * 1.5 + cos(ang * 3.0));
          vec3 col = mix(vec3(0.48, 0.08, 0.30), vec3(0.95, 0.48, 0.76), g * swirl);
          gl_FragColor = vec4(col, g * swirl * uOpacity);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), mat };
  }

  // 外主环 + 中护甲环 + 内纤细导轨环（3 层立体同心结构，完全还原 audit_0.5.png 左图层次！）
  const ringConfigs = [
    { radius: 4.55, tube: 0.145, tiltX: 0.74, tiltY: -0.14, tiltZ: 0.08, speed: 0.32, clusters: 12, zOff: 0.22, hasArmor: true },
    { radius: 3.68, tube: 0.115, tiltX: 0.71, tiltY: 0.10, tiltZ: -0.06, speed: -0.44, clusters: 10, zOff: -0.05, hasArmor: true },
    { radius: 2.92, tube: 0.055, tiltX: 0.73, tiltY: -0.06, tiltZ: 0.14, speed: 0.52, clusters: 6, zOff: -0.22, hasArmor: false },
  ];

  const ringGroups = [];
  const wispMats = [];
  const dummy = new THREE.Object3D();

  ringConfigs.forEach((cfg, rIdx) => {
    const rg = new THREE.Group();
    rg.position.z = cfg.zOff;
    rg.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

    const wisp = createRingNebulaTrail(cfg.radius, cfg.tube * 5.8);
    rg.add(wisp.mesh);
    wispMats.push(wisp.mat);

    const segs = cfg.hasArmor ? 7 : 5;
    for (let s = 0; s < segs; s++) {
      const arc = (Math.PI * 2) / segs - 0.10;
      const baseAng = (s * Math.PI * 2) / segs;

      const mainArc = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, cfg.tube, 10, 32, arc),
        glassRingMat
      );
      mainArc.scale.set(1, 1, 0.42);
      mainArc.rotation.z = baseAng;
      rg.add(mainArc);

      if (cfg.hasArmor) {
        const subArc = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.radius - cfg.tube * 1.4, cfg.tube * 0.48, 8, 24, arc * 0.85),
          subTrackMat
        );
        subArc.scale.set(1, 1, 0.44);
        subArc.rotation.z = baseAng + 0.05;
        rg.add(subArc);

        // 在外环右侧与中环左下侧镶嵌宽幅银白高光装甲板
        if ((rIdx === 0 && (s === 0 || s === 4)) || (rIdx === 1 && (s === 3 || s === 6))) {
          const plate = new THREE.Mesh(
            new THREE.TorusGeometry(cfg.radius + cfg.tube * 0.18, cfg.tube * 0.88, 8, 24, arc * 0.58),
            silverArmorMat
          );
          plate.scale.set(1, 1, 0.38);
          plate.rotation.z = baseAng + arc * 0.18;
          rg.add(plate);
        }
      }
    }

    // 亮粉白内外导光细线
    const rim1 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius + cfg.tube * 0.98, 0.017, 6, 128), brightRimMat);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius - cfg.tube * 1.05, 0.014, 6, 128), brightRimMat);
    rg.add(rim1, rim2);

    const spikesPerCluster = cfg.hasArmor ? 4 : 2;
    const totalSpikes = cfg.clusters * spikesPerCluster;
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, totalSpikes);
    let idx = 0;
    for (let c = 0; c < cfg.clusters; c++) {
      const clusterAng = (c / cfg.clusters) * Math.PI * 2 + (rand() - 0.5) * 0.32;
      for (let k = 0; k < spikesPerCluster; k++) {
        const ang = clusterAng + (k - 1.5) * 0.055 + (rand() - 0.5) * 0.03;
        const rOff = cfg.radius + (rand() - 0.36) * cfg.tube * 2.5;
        const zOff = (rand() - 0.5) * 0.15;
        dummy.position.set(Math.cos(ang) * rOff, Math.sin(ang) * rOff, zOff);
        dummy.rotation.set(
          (rand() - 0.5) * 0.42,
          (rand() - 0.5) * 0.42,
          ang + 0.36 + (rand() - 0.5) * 0.38
        );
        const sc = (0.46 + rand() * 0.78) * (k === 1 ? 1.25 : 0.82);
        dummy.scale.set(sc * 0.85, sc * 1.18, sc * 0.65);
        dummy.updateMatrix();
        spikes.setMatrixAt(idx++, dummy.matrix);
      }
    }
    spikes.instanceMatrix.needsUpdate = true;
    rg.add(spikes);

    group.add(rg);
    ringGroups.push({ group: rg, cfg });
  });

  // 中心内发光渐变菱形粉钻（腰部炽白发光、上下尖锥半透明玫瑰粉，与 audit_0.5.png 左图完全一致！）
  const coreGeo = createCrystalShardGeometry(0.165, 0.96, 5);
  const coreMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.6, 0.5, 0.8));
        float diff = max(dot(N, L), 0.0);
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 28.0);
        // 中心腰部炽热白粉光核，向两端尖端过渡为半透明深樱花粉
        float centerHot = exp(-pow(vLocalPos.y * 3.1, 2.0));
        vec3 tipCol = mix(vec3(0.45, 0.10, 0.28), vec3(0.92, 0.52, 0.74), diff);
        vec3 col = mix(tipCol, vec3(1.0, 0.94, 0.98) * 1.45, centerHot * 0.85) + spec * 0.7;
        gl_FragColor = vec4(col, uOpacity * (0.86 + centerHot * 0.14));
      }
    `,
  });
  const coreCrystal = new THREE.Mesh(coreGeo, coreMat);
  coreCrystal.rotation.z = -0.18;
  group.add(coreCrystal);

  // 中心柔和圆晕 + 纤细水平拉丝星芒
  const coreGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb8e0,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreGlow = new THREE.Sprite(coreGlowMat);
  coreGlow.scale.set(1.35, 1.35, 1);
  group.add(coreGlow);

  const coreFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffd6ec,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlare = new THREE.Sprite(coreFlareMat);
  coreFlare.scale.set(2.8, 0.65, 1);
  group.add(coreFlare);

  const orbiterMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbiter = new THREE.Sprite(orbiterMat);
  orbiter.scale.set(0.26, 0.26, 1);
  group.add(orbiter);

  // 贴附在星环轨道上的璀璨光斑亮点（还原原视频环带上的白色发光星珠！）
  const ringGemCount = 56;
  const ringGemPos = new Float32Array(ringGemCount * 3);
  for (let i = 0; i < ringGemCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = (i % 2 === 0 ? 4.55 : 3.68) + (rand() - 0.5) * 0.35;
    ringGemPos[i * 3] = Math.cos(a) * r;
    ringGemPos[i * 3 + 1] = Math.sin(a) * r * 0.68;
    ringGemPos[i * 3 + 2] = (rand() - 0.5) * 0.8;
  }
  const ringGemGeo = new THREE.BufferGeometry();
  ringGemGeo.setAttribute('position', new THREE.BufferAttribute(ringGemPos, 3));
  const ringGemMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffffff,
    size: 0.32,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(ringGemGeo, ringGemMat));

  function update(t) {
    const visible = t < 2.0;
    group.visible = visible;
    if (!visible) return;

    const rush = easeInCubic(rangeProgress(t, 0.25, 1.85));
    group.position.z = rush * 14.8;
    const fadeOut = 1.0 - smoothstep(1.42, 1.9, t);

    ringGroups.forEach(({ group: rg, cfg }) => {
      rg.rotation.z = cfg.tiltZ + t * cfg.speed;
      rg.rotation.x = cfg.tiltX + Math.sin(t * 0.9) * 0.03;
    });

    wispMats.forEach((m) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uOpacity.value = 0.34 * fadeOut;
    });

    coreCrystal.rotation.y = t * 1.35;
    const coreFade = 1.0 - smoothstep(1.35, 1.72, t);
    coreCrystal.visible = coreFade > 0.01;
    coreMat.uniforms.uOpacity.value = coreFade;

    const pulse = 1.0 + 0.12 * Math.sin(t * 5.0);
    coreFlare.scale.set(2.8 * pulse, 0.65 * pulse, 1);
    coreFlareMat.opacity = coreFade * 0.72;
    coreGlowMat.opacity = coreFade * 0.62;

    orbiter.position.set(0.24 * Math.cos(t * 2.4), -0.04 + 0.12 * Math.sin(t * 2.4), 0.2);
    orbiterMat.opacity = coreFade * 0.90;

    glassRingMat.uniforms.uOpacity.value = 0.90 * fadeOut;
    subTrackMat.uniforms.uOpacity.value = 0.85 * fadeOut;
    silverArmorMat.uniforms.uOpacity.value = 0.96 * fadeOut;
    spikeMat.uniforms.uOpacity.value = 0.92 * fadeOut;
    brightRimMat.opacity = 0.78 * fadeOut;
    ringGemMat.opacity = 0.92 * fadeOut;
  }

  return { group, update };
}
