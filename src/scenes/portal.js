import * as THREE from 'three';
import { createCrystalShardGeometry } from '../utils/textures.js';
import { createRNG, easeInCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 第一幕 V3（精确对齐 pair_0.5.png 左图）：穿越星门 crossGate(t)
 * - 宽幅椭圆透视（横向舒展铺满 16:9 画面）
 * - 2 层深莓果粉多轨扁平装甲水晶环（切面高对比反光 + 左右亮银白金属护甲弧段）
 * - 沿环簇状斜刺的锋利深粉三角晶簇（告别均匀齿轮感）
 * - 小巧精致的切面中心菱形粉钻 + 纤细水平拉丝星芒 + 伴星亮点
 */
export function createPortalScene(flareTex, glowTex) {
  const group = new THREE.Group();
  group.position.y = -0.02;
  group.scale.set(1.18, 0.98, 1.0);
  const rand = createRNG(2002);

  // 高对比切面粉晶材质（保留深暗玫瑰面与高亮镜面反差，不过曝泛白）
  const ringBandMat = new THREE.MeshStandardMaterial({
    color: 0xeb84ba,
    emissive: 0x721c4a,
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.58,
    flatShading: false,
    transparent: true,
    opacity: 0.95,
  });

  const darkTrackMat = new THREE.MeshStandardMaterial({
    color: 0xb0427a,
    emissive: 0x450b2a,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });

  // 左右两侧醒目的银白反光护甲弧片（看原视频 f_01.png 左右两侧银白装甲块）
  const silverPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xd8a4c2,
    emissiveIntensity: 0.88,
    roughness: 0.10,
    metalness: 0.85,
    transparent: true,
    opacity: 0.98,
  });

  const thinGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb2dc,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 锋利深粉晶刺（簇状紧贴环带，切面分明）
  const spikeGeo = createCrystalShardGeometry(0.14, 0.68, 4);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xf7a6d0,
    emissive: 0x8c245c,
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.42,
    flatShading: true,
    transparent: true,
    opacity: 0.96,
  });

  // 极克制的环周柔粉气晕
  function createSubtleWisp(radius, width) {
    const geo = new THREE.RingGeometry(radius - width, radius + width, 96, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uInner: { value: radius - width },
        uOuter: { value: radius + width },
        uOpacity: { value: 0.22 },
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
          float g = exp(-pow((r - mid) / (hw * 0.48), 2.0));
          gl_FragColor = vec4(vec3(0.68, 0.14, 0.42), g * uOpacity);
        }
      `,
    });
    return { mesh: new THREE.Mesh(geo, mat), mat };
  }

  // 原视频是 2 个主复合宽环（外大环 + 内中环，各自包含多条平行断续弧轨）
  const ringConfigs = [
    { radius: 4.52, tube: 0.14, tiltX: 0.76, tiltY: -0.12, tiltZ: 0.06, speed: 0.34, clusters: 12, zOff: 0.15 },
    { radius: 3.45, tube: 0.11, tiltX: 0.74, tiltY: 0.08, tiltZ: -0.05, speed: -0.46, clusters: 10, zOff: -0.08 },
  ];

  const ringGroups = [];
  const wispMats = [];
  const dummy = new THREE.Object3D();

  ringConfigs.forEach((cfg, rIdx) => {
    const rg = new THREE.Group();
    rg.position.z = cfg.zOff;
    rg.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

    const wisp = createSubtleWisp(cfg.radius, cfg.tube * 4.5);
    rg.add(wisp.mesh);
    wispMats.push(wisp.mat);

    // 主扁平装甲分段弧（压扁 Z 轴使其呈宽幅扁带而非圆管）
    const segs = 7;
    for (let s = 0; s < segs; s++) {
      const arc = (Math.PI * 2) / segs - 0.11;
      const baseAng = (s * Math.PI * 2) / segs;

      const mainArc = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, cfg.tube, 8, 28, arc),
        ringBandMat
      );
      mainArc.scale.set(1, 1, 0.42);
      mainArc.rotation.z = baseAng;
      rg.add(mainArc);

      // 内外副深色机械轨
      const subArc = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius - cfg.tube * 1.45, cfg.tube * 0.45, 6, 22, arc * 0.82),
        darkTrackMat
      );
      subArc.scale.set(1, 1, 0.45);
      subArc.rotation.z = baseAng + 0.06;
      rg.add(subArc);

      // 左右两侧醒目的银白装甲弧片
      if (s === 0 || s === 3 || (rIdx === 0 && s === 5)) {
        const plate = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.radius + cfg.tube * 0.25, cfg.tube * 0.78, 6, 20, arc * 0.46),
          silverPlateMat
        );
        plate.scale.set(1, 1, 0.36);
        plate.rotation.z = baseAng + arc * 0.22;
        rg.add(plate);
      }
    }

    // 纤细高光边线
    const rim1 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius + cfg.tube * 1.05, 0.016, 6, 120), thinGlowMat);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius - cfg.tube * 1.85, 0.013, 6, 120), thinGlowMat);
    rg.add(rim1, rim2);

    // 簇状不对称分布的斜刺碎晶（每簇 3~4 枚大小错落的尖晶，紧贴环带切向）
    const spikesPerCluster = 4;
    const totalSpikes = cfg.clusters * spikesPerCluster;
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, totalSpikes);
    let idx = 0;
    for (let c = 0; c < cfg.clusters; c++) {
      const clusterAng = (c / cfg.clusters) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      for (let k = 0; k < spikesPerCluster; k++) {
        const ang = clusterAng + (k - 1.5) * 0.055 + (rand() - 0.5) * 0.03;
        const rOff = cfg.radius + (rand() - 0.38) * cfg.tube * 2.6;
        const zOff = (rand() - 0.5) * 0.16;
        dummy.position.set(Math.cos(ang) * rOff, Math.sin(ang) * rOff, zOff);
        // 顺着环带略微向外斜刺，而非垂直 90 度辐射
        dummy.rotation.set(
          (rand() - 0.5) * 0.45,
          (rand() - 0.5) * 0.45,
          ang + 0.38 + (rand() - 0.5) * 0.42
        );
        const sc = (0.48 + rand() * 0.82) * (k === 1 ? 1.25 : 0.85);
        dummy.scale.set(sc * 0.85, sc * 1.15, sc * 0.65);
        dummy.updateMatrix();
        spikes.setMatrixAt(idx++, dummy.matrix);
      }
    }
    spikes.instanceMatrix.needsUpdate = true;
    rg.add(spikes);

    group.add(rg);
    ringGroups.push({ group: rg, cfg });
  });

  // 中心精致切面菱形粉钻（尺寸严格匹配 pair_0.5.png 左图的小巧比例）
  const coreGeo = createCrystalShardGeometry(0.16, 0.92, 4);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffd2ea,
    emissive: 0xd45898,
    emissiveIntensity: 1.05,
    roughness: 0.08,
    metalness: 0.45,
    flatShading: true,
    transparent: true,
    opacity: 0.98,
  });
  const coreCrystal = new THREE.Mesh(coreGeo, coreMat);
  // 还原原视频中心水晶约 12° 的优雅右倾角
  coreCrystal.rotation.z = -0.18;
  group.add(coreCrystal);

  const coreFlareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffcce6,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlare = new THREE.Sprite(coreFlareMat);
  coreFlare.scale.set(2.4, 0.72, 1);
  group.add(coreFlare);

  const orbiterMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbiter = new THREE.Sprite(orbiterMat);
  orbiter.scale.set(0.28, 0.28, 1);
  group.add(orbiter);

  // 环带附近散落的闪烁微星点
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 2.4 + rand() * 2.8;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = Math.sin(a) * r * 0.68;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 1.8;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xfff0f8,
    size: 0.24,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(dustGeo, dustMat));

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
      m.uniforms.uOpacity.value = 0.22 * fadeOut;
    });

    coreCrystal.rotation.y = t * 1.35;
    const coreFade = 1.0 - smoothstep(1.35, 1.72, t);
    coreCrystal.visible = coreFade > 0.01;
    coreMat.opacity = coreFade * 0.98;

    const pulse = 1.0 + 0.12 * Math.sin(t * 5.0);
    coreFlare.scale.set(2.4 * pulse, 0.72 * pulse, 1);
    coreFlareMat.opacity = coreFade * 0.68;

    orbiter.position.set(0.24 * Math.cos(t * 2.4), -0.04 + 0.12 * Math.sin(t * 2.4), 0.2);
    orbiterMat.opacity = coreFade * 0.88;

    ringBandMat.opacity = 0.95 * fadeOut;
    darkTrackMat.opacity = 0.92 * fadeOut;
    silverPlateMat.opacity = 0.96 * fadeOut;
    spikeMat.opacity = 0.96 * fadeOut;
    thinGlowMat.opacity = 0.52 * fadeOut;
    dustMat.opacity = 0.82 * fadeOut;
  }

  return { group, update };
}
