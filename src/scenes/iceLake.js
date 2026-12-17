import * as THREE from 'three';
import { clamp, easeInOutCubic, rangeProgress, smoothstep } from '../timeline.js';

/**
 * 独一无二典藏层：黑曜石冰封星镜湖面（Frozen Starlight Mirror Lake）
 * - 位于圣诞树正下方 y = -3.06，呈现深邃黑曜石冰面反射与细微冰裂霜纹
 * - 实时映射圣诞树玫瑰粉金体光、螺旋星河光带、蓄力爆裂闪光与树顶心跳共鸣波
 * - 支持落雪微涟漪与用户点击“放飞许愿星”触发的璀璨冰晶同心波纹
 */
export function createIceLakeScene() {
  const group = new THREE.Group();

  const lakeGeo = new THREE.PlaneGeometry(34, 22, 1, 1);
  lakeGeo.rotateX(-Math.PI / 2);

  const lakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uTreePresence: { value: 0 },
      uRibbonPresence: { value: 0 },
      uCharge: { value: 0 },
      uHeartbeat: { value: 0 },
      uWishBurst: { value: 0 },
      uCenterX: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uTreePresence;
      uniform float uRibbonPresence;
      uniform float uCharge;
      uniform float uHeartbeat;
      uniform float uWishBurst;
      uniform float uCenterX;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(3.1, 1.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // p.x = 世界 X, p.y = 世界 Z（树心在 0, 前缘松枝在 z≈2.3, 画面底边切在 z≈3.42）
        vec2 p = vec2(vWorldPos.x - uCenterX, vWorldPos.z);

        // 镜面黑曜石冰面极细微的横向拉丝波纹（平滑丝绸水镜感，无噪点碎块）
        float frostNoise = fbm(vec2(p.x * 0.9, p.y * 4.8 - uTime * 0.06));
        float silkWave = 0.84 + 0.16 * sin(p.y * 20.0 + frostNoise * 4.0 - uTime * 1.1);

        // 1. 圣诞树在冰面前缘（z: 1.2 ~ 3.25）的温润镜面倒影光晕
        float reflX = p.x + (frostNoise - 0.5) * 0.18;
        float coneWidth = clamp(2.05 - max(p.y - 1.5, 0.0) * 0.55, 0.65, 2.15);
        float xFalloff = exp(-pow(reflX / coneWidth, 2.0) * 1.75);
        float zWindow = smoothstep(0.6, 1.85, p.y) * smoothstep(3.38, 2.35, p.y);
        float treeRefl = xFalloff * zWindow * silkWave * uTreePresence;

        // 2. 螺旋星河光带在冰镜中央投映的一道柔亮粉白丝光
        float coreMirror = exp(-pow((reflX - 0.12 * sin(p.y * 4.0 - uTime)) / 0.68, 2.0) * 2.0) * zWindow * uRibbonPresence;

        // 3. 心跳共鸣同心冰环（以 z=1.15 为椭圆透视焦点向外舒展，恰好在树前冰镜上清晰浮现）
        vec2 ringSpace = vec2(p.x * 0.78, (p.y - 1.15) * 1.35);
        float rr = length(ringSpace);
        float beatPhase = fract(max(uTime - 18.6, 0.0) / 1.18);
        float beatRadius = 0.45 + beatPhase * 2.35;
        float beatRing = exp(-pow((rr - beatRadius) * 8.0, 2.0)) * (1.0 - beatPhase) * step(18.6, uTime);

        // 4. 用户点击放飞许愿星抵达心冠瞬间：在冰湖荡开双层璀璨同心冰晶涟漪环！
        float expand = 1.0 - uWishBurst;
        float wishR1 = 0.35 + expand * 3.0;
        float wishR2 = 0.15 + expand * 1.95;
        float wishRing1 = exp(-pow((rr - wishR1) * 7.5, 2.0)) * uWishBurst;
        float wishRing2 = exp(-pow((rr - wishR2) * 9.5, 2.0)) * uWishBurst * 0.85;

        vec3 colDeepRose = vec3(0.42, 0.075, 0.26);
        vec3 colSakura = vec3(0.95, 0.46, 0.74);
        vec3 colChampagne = vec3(1.0, 0.93, 0.97);

        vec3 col = mix(colDeepRose, colSakura, clamp(treeRefl * 0.8 + frostNoise * 0.25, 0.0, 1.0));
        col *= treeRefl * (0.62 + uCharge * 0.55 + uHeartbeat * 0.24);

        // 丝带柔和中心镜影
        col += mix(colSakura, colChampagne, 0.65) * coreMirror * (0.28 + uHeartbeat * 0.14);

        // 同心心跳涟漪与许愿冰环
        float ringMask = smoothstep(0.7, 1.6, p.y) * smoothstep(3.38, 2.55, p.y);
        col += mix(colSakura, colChampagne, 0.55) * beatRing * ringMask * (0.34 + uHeartbeat * 0.30);
        col += colChampagne * (wishRing1 + wishRing2) * ringMask * 1.15;

        // 画幅底边（z≈3.42）前平滑归零，绝不留硬截断线
        float edgeMask = smoothstep(5.5, 2.2, abs(p.x)) * smoothstep(3.40, 2.50, p.y);
        float alpha = clamp(length(col) * 1.25, 0.0, 0.78) * edgeMask * uOpacity;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(0, -3.05, 0.0);
  group.add(lakeMesh);

  function heartbeat(dt) {
    const period = 1.18;
    const phase = (dt % period) / period;
    const beat1 = Math.exp(-Math.pow((phase - 0.12) / 0.06, 2));
    const beat2 = 0.60 * Math.exp(-Math.pow((phase - 0.28) / 0.072, 2));
    return beat1 + beat2;
  }

  function update(t, wishBurst = 0) {
    const vis = smoothstep(3.0, 4.6, t);
    group.visible = vis > 0.005;
    if (!group.visible) return;

    const scatterDip = 1.0 - 0.75 * (smoothstep(8.8, 9.1, t) * (1.0 - smoothstep(12.2, 13.8, t)));
    const chargeP = smoothstep(7.4, 8.75, t) * (1.0 - smoothstep(8.78, 8.9, t));
    const ribP = easeInOutCubic(rangeProgress(t, 14.8, 16.3));
    const beatWeight = smoothstep(18.6, 19.2, t);
    const hb = beatWeight * heartbeat(Math.max(0, t - 18.6));

    lakeMat.uniforms.uTime.value = t;
    lakeMat.uniforms.uOpacity.value = vis;
    lakeMat.uniforms.uTreePresence.value = scatterDip;
    lakeMat.uniforms.uRibbonPresence.value = ribP;
    lakeMat.uniforms.uCharge.value = chargeP;
    lakeMat.uniforms.uHeartbeat.value = hb;
    lakeMat.uniforms.uWishBurst.value = clamp(wishBurst, 0, 1);
  }

  return { group, update };
}
