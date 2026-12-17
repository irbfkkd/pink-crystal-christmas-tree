import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, createRNG, lerp, smoothstep } from '../timeline.js';

/**
 * 背景与天幕典藏层 V7：
 * 1. 丝绸级多层极光帷幕（午夜紫梅天幕 + 玫瑰紫红极光弧 + 极淡香槟珠光丝帘）
 * 2. 远景闪烁钻石星空
 * 3. 划破夜空的“许愿流星”系统（在 16.4s 与 18.2s 写下许愿诗句时悄然划过夜空，定格后每 ~7 秒或每次点击许愿时再度划过！）
 * 4. 中景圆润飘雪 + 近景景深虚化雪瓣 + 树周轻盈升腾的暖粉许愿微尘（反重力上升星火，与落雪交织出梦幻空间感！）
 */
export function createSkyScene(glowTex, petalTex) {
  const group = new THREE.Group();
  const rand = createRNG(1001);

  // ===== 1. 丝绸多层极光天幕 =====
  const auroraGeo = new THREE.PlaneGeometry(84, 48);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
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
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;

        // 左上方与右上方双层丝绸极光帷幕（带真实极光竖向光线褶皱 rayCurtain）
        float curve1 = 0.56 + 0.085 * sin(uv.x * 6.2 - 0.6 + uTime * 0.14) + 0.03 * cos(uv.x * 13.0 - uTime * 0.09);
        float ribbonLeft = exp(-pow((uv.y - curve1) * 9.8, 2.0)) * smoothstep(0.46, 0.15, uv.x);

        float curve2 = 0.66 + 0.065 * cos(uv.x * 5.0 + uTime * 0.11) + 0.025 * sin(uv.x * 11.0 + uTime * 0.07);
        float ribbonRight = exp(-pow((uv.y - curve2) * 7.2, 2.0)) * smoothstep(0.54, 0.85, uv.x) * 0.68;

        float n = fbm(vec2(uv.x * 4.0 + uTime * 0.035, uv.y * 3.2 - uTime * 0.02));
        float rayCurtain = 0.68 + 0.32 * sin(uv.x * 38.0 + n * 6.5 - uTime * 0.25);

        vec3 colSky = mix(vec3(0.0020, 0.0004, 0.0036), vec3(0.0070, 0.0015, 0.0105), smoothstep(0.20, 0.82, uv.y));
        vec3 colAurora = mix(vec3(0.052, 0.005, 0.038), vec3(0.125, 0.014, 0.078), n);
        // 极光上缘一抹极淡的香槟玫瑰珠光
        colAurora += vec3(0.05, 0.022, 0.038) * pow(rayCurtain, 3.0) * n;

        float horizonFade = smoothstep(0.30, 0.48, uv.y) * smoothstep(0.97, 0.74, uv.y);
        vec3 col = colSky + colAurora * (ribbonLeft * 1.15 + ribbonRight) * rayCurtain * horizonFade * uIntensity;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(0, 0.5, -24);
  group.add(auroraMesh);

  // ===== 2. 远景闪烁钻石星空 =====
  const starCount = Math.floor(780 * CONFIG.particleScale);
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSize = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rand() - 0.5) * 48;
    starPos[i * 3 + 1] = (rand() - 0.5) * 28;
    starPos[i * 3 + 2] = -7 - rand() * 16;
    starPhase[i] = rand() * Math.PI * 2;
    starSize[i] = 1.0 + Math.pow(rand(), 3.0) * 4.0;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.0 + aPhase), 1.6);
        vAlpha = twinkle * 0.80;
        vWarm = fract(aPhase * 1.37);
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mv.z, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vWarm;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = exp(-d * d * 20.0);
        vec3 tint = mix(vec3(1.0, 0.78, 0.92), vec3(1.0, 0.94, 0.86), step(0.7, vWarm));
        vec3 col = mix(tint, vec3(1.0), core);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
  });
  group.add(new THREE.Points(starGeo, starMat));

  // ===== 3. 划破夜空的“许愿流星”系统（Shooting Stars） =====
  const meteorSegs = 28;
  function createMeteorObject() {
    const pos = new Float32Array((meteorSegs + 1) * 2 * 3);
    const uv = new Float32Array((meteorSegs + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i <= meteorSegs; i++) {
      const u = i / meteorSegs;
      uv[i * 4] = u;
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 2] = u;
      uv[i * 4 + 3] = 1;
      if (i < meteorSegs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = (vUv.y - 0.5) * 2.0;
          float core = exp(-d * d * 32.0);
          float halo = exp(-d * d * 5.0);
          float tail = pow(vUv.x, 2.2);
          vec3 col = mix(vec3(1.0, 0.62, 0.86), vec3(1.0, 0.98, 0.95), core * vUv.x);
          gl_FragColor = vec4(col * 1.45, (core * 0.95 + halo * 0.32) * tail * uOpacity);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const headMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfff8f2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const head = new THREE.Sprite(headMat);
    head.scale.set(0.52, 0.52, 1);
    group.add(mesh, head);
    return { mesh, geo, mat, head, headMat };
  }

  const meteor1 = createMeteorObject();
  const meteor2 = createMeteorObject();

  function updateMeteor(mObj, prog, sx, sy, ex, ey, zDepth) {
    const active = prog > 0.001 && prog < 0.999;
    mObj.mesh.visible = active;
    mObj.head.visible = active;
    if (!active) return;

    const op = smoothstep(0.0, 0.14, prog) * (1.0 - smoothstep(0.65, 1.0, prog));
    const span = 0.28;
    const arr = mObj.geo.attributes.position.array;

    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 0.048;
    const ny = (dx / len) * 0.048;

    for (let i = 0; i <= meteorSegs; i++) {
      const f = i / meteorSegs;
      const u = clamp(prog - (1.0 - f) * span, 0, prog);
      // 极其微妙的重力弧线
      const arcY = Math.sin(u * Math.PI) * 0.35;
      const px = lerp(sx, ex, u);
      const py = lerp(sy, ey, u) + arcY;
      const w = 0.25 + 0.75 * f;
      arr[i * 6] = px - nx * w;
      arr[i * 6 + 1] = py - ny * w;
      arr[i * 6 + 2] = zDepth;
      arr[i * 6 + 3] = px + nx * w;
      arr[i * 6 + 4] = py + ny * w;
      arr[i * 6 + 5] = zDepth;
    }
    mObj.geo.attributes.position.needsUpdate = true;
    mObj.mat.uniforms.uOpacity.value = op * 0.92;

    const hx = lerp(sx, ex, prog);
    const hy = lerp(sy, ey, prog) + Math.sin(prog * Math.PI) * 0.35;
    mObj.head.position.set(hx, hy, zDepth);
    mObj.headMat.opacity = op * 0.96;
  }

  // ===== 4. 中景圆润飘雪 =====
  const snowCount = Math.floor(460 * CONFIG.particleScale);
  const snowBase = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount * 3);
  const snowSize = new Float32Array(snowCount);
  const snowPos = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowBase[i * 3] = (rand() - 0.5) * 26;
    snowBase[i * 3 + 1] = (rand() - 0.5) * 16;
    snowBase[i * 3 + 2] = -8 + rand() * 13;
    snowVel[i * 3] = 0.12 + (rand() - 0.4) * 0.42;
    snowVel[i * 3 + 1] = 0.42 + rand() * 0.82;
    snowVel[i * 3 + 2] = rand() * Math.PI * 2;
    snowSize[i] = 0.11 + Math.pow(rand(), 2.0) * 0.24;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));

  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 0.75 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.2);
        gl_PointSize = clamp(aSize * 255.0 * uPixelRatio / dist, 2.5, 22.0);
        vAlpha = smoothstep(22.0, 3.5, dist) * smoothstep(0.8, 2.5, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        float body = exp(-r2 * 4.5);
        vec3 col = mix(vec3(1.0, 0.84, 0.94), vec3(1.0), body);
        gl_FragColor = vec4(col, body * vAlpha * uOpacity);
      }
    `,
  });
  group.add(new THREE.Points(snowGeo, snowMat));

  // ===== 5. 近景景深虚化雪瓣 =====
  const bokehCount = Math.floor(38 * CONFIG.particleScale);
  const bokehBase = new Float32Array(bokehCount * 3);
  const bokehVel = new Float32Array(bokehCount * 3);
  const bokehSize = new Float32Array(bokehCount);
  const bokehPos = new Float32Array(bokehCount * 3);

  for (let i = 0; i < bokehCount; i++) {
    bokehBase[i * 3] = (rand() - 0.5) * 16;
    bokehBase[i * 3 + 1] = (rand() - 0.5) * 11;
    bokehBase[i * 3 + 2] = 4.2 + rand() * 4.8;
    bokehVel[i * 3] = 0.25 + rand() * 0.45;
    bokehVel[i * 3 + 1] = 0.38 + rand() * 0.55;
    bokehVel[i * 3 + 2] = rand() * Math.PI * 2;
    bokehSize[i] = 0.16 + rand() * 0.28;
  }

  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bokehSize, 1));

  const bokehMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: petalTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uOpacity: { value: 0.45 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 1.0);
        gl_PointSize = clamp(aSize * 220.0 * uPixelRatio / dist, 6.0, 38.0);
        vAlpha = smoothstep(0.8, 3.2, dist) * 0.65;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(tex.rgb, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  group.add(new THREE.Points(bokehGeo, bokehMat));

  // ===== 6. 围绕圣诞树缓缓升腾的暖香槟粉“许愿星火”（15.5s 后从冰湖微光处反重力轻盈浮升） =====
  const emberCount = Math.floor(95 * CONFIG.particleScale);
  const emberSeed = [];
  const emberPos = new Float32Array(emberCount * 3);
  const emberSize = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    emberSeed.push({
      rad: 1.1 + rand() * 2.4,
      ang: rand() * Math.PI * 2,
      speed: 0.32 + rand() * 0.48,
      yOff: rand() * 7.2,
      sway: rand() * Math.PI * 2,
    });
    emberSize[i] = 0.06 + rand() * 0.11;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1));
  const emberMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vHeightFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * 220.0 * uPixelRatio / max(-mv.z, 1.2), 1.8, 14.0);
        // 底部淡入，升至高空自然消散
        vHeightFade = smoothstep(-3.1, -2.1, position.y) * smoothstep(4.2, 1.6, position.y);
        vAlpha = vHeightFade;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 6.5);
        vec3 col = mix(vec3(1.0, 0.68, 0.86), vec3(1.0, 0.94, 0.86), core);
        gl_FragColor = vec4(col * 1.25, core * vAlpha * uOpacity);
      }
    `,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  group.add(emberPoints);

  function update(t, extraMeteorProg = 0) {
    auroraMat.uniforms.uTime.value = t;
    starMat.uniforms.uTime.value = t;

    snowMat.uniforms.uOpacity.value = t < 2.3 ? 0.35 : 0.90;
    bokehMat.uniforms.uOpacity.value = t < 2.8 ? 0.18 : 0.46;

    // 许愿流星调度（严格避开左上角 noel.js 代码面板区域，在树冠中右上方极光夜空优雅划落）：
    // 1) t = 16.45s ~ 17.45s（写下祝福首句瞬间，右上夜空优雅划过第一颗许愿流星）
    // 2) t = 18.20s ~ 19.20s（写下“记得给自己也留一个”瞬间，中上方天际划过第二颗许愿流星）
    // 3) t > 23.0s 定格观赏期，每隔 7.5 秒悄然划过一颗流星
    let m1P = 0;
    if (t >= 16.45 && t <= 17.45) {
      m1P = (t - 16.45) / 1.0;
      updateMeteor(meteor1, m1P, 9.2, 5.1, 2.4, 2.3, -9.5);
    } else if (t > 23.0) {
      const cycle = (t - 23.0) % 7.5;
      if (cycle < 1.1) {
        const idx = Math.floor((t - 23.0) / 7.5);
        if (idx % 2 === 0) {
          updateMeteor(meteor1, cycle / 1.1, 9.0, 5.0, 2.0, 2.2, -9.5);
        } else {
          updateMeteor(meteor1, cycle / 1.1, -1.8, 5.3, 4.8, 2.6, -9.5);
        }
      } else {
        updateMeteor(meteor1, 0, 0, 0, 0, 0, -9.5);
      }
    } else {
      updateMeteor(meteor1, 0, 0, 0, 0, 0, -9.5);
    }

    // 第二颗流星（18.20s 或用户点击放飞许愿星抵达心冠时，自中上方极光天际掠向右上星空！）
    if (extraMeteorProg > 0.001 && extraMeteorProg < 0.999) {
      updateMeteor(meteor2, extraMeteorProg, -1.6, 5.3, 5.4, 2.5, -9.0);
    } else if (t >= 18.20 && t <= 19.20) {
      updateMeteor(meteor2, (t - 18.20) / 1.0, 7.6, 5.4, 1.2, 2.9, -9.0);
    } else {
      updateMeteor(meteor2, 0, 0, 0, 0, 0, -9.0);
    }

    // 飘雪
    const sArr = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      let x = snowBase[i * 3] + snowVel[i * 3] * t + Math.sin(t * 0.75 + snowVel[i * 3 + 2]) * 0.42;
      let y = snowBase[i * 3 + 1] - snowVel[i * 3 + 1] * t;
      x = ((((x + 13) % 26) + 26) % 26) - 13;
      y = ((((y + 8) % 16) + 16) % 16) - 8;
      sArr[i * 3] = x;
      sArr[i * 3 + 1] = y;
      sArr[i * 3 + 2] = snowBase[i * 3 + 2];
    }
    snowGeo.attributes.position.needsUpdate = true;

    // 景深雪瓣
    const bArr = bokehGeo.attributes.position.array;
    for (let i = 0; i < bokehCount; i++) {
      let x = bokehBase[i * 3] + bokehVel[i * 3] * t + Math.sin(t * 0.9 + bokehVel[i * 3 + 2]) * 0.35;
      let y = bokehBase[i * 3 + 1] - bokehVel[i * 3 + 1] * t;
      x = ((((x + 8) % 16) + 16) % 16) - 8;
      y = ((((y + 5.5) % 11) + 11) % 11) - 5.5;
      bArr[i * 3] = x;
      bArr[i * 3 + 1] = y;
      bArr[i * 3 + 2] = bokehBase[i * 3 + 2];
    }
    bokehGeo.attributes.position.needsUpdate = true;

    // 升腾的暖香槟粉许愿微尘（15.5s 起柔和显现）
    const emOp = smoothstep(15.2, 17.2, t) * 0.72;
    emberPoints.visible = emOp > 0.01;
    emberMat.uniforms.uOpacity.value = emOp;
    if (emberPoints.visible) {
      const eArr = emberGeo.attributes.position.array;
      for (let i = 0; i < emberCount; i++) {
        const s = emberSeed[i];
        const y = -3.1 + ((s.yOff + t * s.speed) % 7.2);
        const a = s.ang + t * 0.25;
        const r = s.rad * (1.0 - Math.max(0, y + 2.5) * 0.08);
        eArr[i * 3] = Math.cos(a) * r + Math.sin(t * 1.2 + s.sway) * 0.15;
        eArr[i * 3 + 1] = y;
        eArr[i * 3 + 2] = Math.sin(a) * r;
      }
      emberGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, update };
}
