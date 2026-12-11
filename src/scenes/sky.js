import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRNG } from '../timeline.js';

/**
 * 背景与空间氛围层：
 * 1. 深紫黑天幕 + 丝绸状暗紫极光云带 + 地面微弱粉紫辉映
 * 2. 远景闪烁微星
 * 3. 中远景飘雪
 * 4. 镜头近景大尺寸虚化飘雪/花瓣（Foreground Bokeh Petals，营造电影级镜头景深）
 */
export function createSkyScene(glowTex, petalTex) {
  const group = new THREE.Group();
  const rand = createRNG(1001);

  // ===== 1. 暗紫极光背景幕布 =====
  const auroraGeo = new THREE.PlaneGeometry(82, 46);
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
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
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

        // 画面左上与右上柔和起伏的暗紫极光帷幕（避开正中树冠，突出主体对比）
        float wave1 = 0.68 + 0.07 * sin(uv.x * 4.5 + uTime * 0.16) + 0.035 * cos(uv.x * 9.0 - uTime * 0.11);
        float band1 = exp(-pow((uv.y - wave1) * 5.6, 2.0));

        float wave2 = 0.56 + 0.06 * cos(uv.x * 3.4 - uTime * 0.13);
        float band2 = exp(-pow((uv.y - wave2) * 5.0, 2.0));

        float n = fbm(vec2(uv.x * 3.4 + uTime * 0.04, uv.y * 2.8 - uTime * 0.025));
        float n2 = fbm(vec2(uv.x * 6.0 - uTime * 0.035, uv.y * 4.2));
        // 纵向极光丝帘纹理
        float curtain = 0.65 + 0.35 * sin(uv.x * 26.0 + n * 5.0 + uTime * 0.2);

        vec3 colDeep = vec3(0.0015, 0.0003, 0.003);
        vec3 colPurple = vec3(0.036, 0.0045, 0.030);
        vec3 colMagenta = vec3(0.075, 0.009, 0.048);

        float aurora = (band1 * n * 0.95 + band2 * n2 * 0.48) * curtain;
        float horizonFade = smoothstep(0.32, 0.58, uv.y) * smoothstep(0.99, 0.74, uv.y);
        vec3 col = colDeep + mix(colPurple, colMagenta, n) * aurora * horizonFade * 0.88 * uIntensity;

        // 树底柔和星尘地面微光
        float groundGlow = exp(-pow((uv.x - 0.5) * 3.2, 2.0)) * exp(-pow((uv.y - 0.17) * 7.0, 2.0));
        col += vec3(0.032, 0.004, 0.022) * groundGlow * 0.75;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(0, 0.5, -24);
  group.add(auroraMesh);

  // ===== 2. 远景闪烁星空 =====
  const starCount = Math.floor(720 * CONFIG.particleScale);
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSize = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rand() - 0.5) * 48;
    starPos[i * 3 + 1] = (rand() - 0.5) * 28;
    starPos[i * 3 + 2] = -7 - rand() * 16;
    starPhase[i] = rand() * Math.PI * 2;
    starSize[i] = 1.0 + Math.pow(rand(), 3.2) * 3.8;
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
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(uTime * 1.9 + aPhase), 1.5);
        vAlpha = twinkle * 0.76;
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mv.z, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = exp(-d * d * 20.0);
        vec3 col = mix(vec3(1.0, 0.78, 0.92), vec3(1.0), core);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
  });
  group.add(new THREE.Points(starGeo, starMat));

  // ===== 3. 中远景飘雪（确定性函数） =====
  const snowCount = Math.floor(460 * CONFIG.particleScale);
  const snowBase = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount * 3);
  const snowSize = new Float32Array(snowCount);
  const snowPos = new Float32Array(snowCount * 3);

  for (let i = 0; i < snowCount; i++) {
    snowBase[i * 3] = (rand() - 0.5) * 26;
    snowBase[i * 3 + 1] = (rand() - 0.5) * 16;
    snowBase[i * 3 + 2] = -8 + rand() * 13;
    snowVel[i * 3] = 0.12 + (rand() - 0.4) * 0.42; // 轻微随风斜飘
    snowVel[i * 3 + 1] = 0.42 + rand() * 0.82;
    snowVel[i * 3 + 2] = rand() * Math.PI * 2;
    snowSize[i] = 0.065 + Math.pow(rand(), 2.4) * 0.18;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));

  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: glowTex },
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
        gl_PointSize = clamp(aSize * 200.0 * uPixelRatio / dist, 1.5, 18.0);
        vAlpha = smoothstep(22.0, 4.0, dist) * smoothstep(0.8, 2.8, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(1.0, 0.82, 0.93), vec3(1.0), tex.r);
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  });
  group.add(new THREE.Points(snowGeo, snowMat));

  // ===== 4. 近景景深虚化雪瓣（原视频标志性的斜飘柔光斑） =====
  const bokehCount = Math.floor(38 * CONFIG.particleScale);
  const bokehBase = new Float32Array(bokehCount * 3);
  const bokehVel = new Float32Array(bokehCount * 3);
  const bokehSize = new Float32Array(bokehCount);
  const bokehPos = new Float32Array(bokehCount * 3);

  for (let i = 0; i < bokehCount; i++) {
    bokehBase[i * 3] = (rand() - 0.5) * 16;
    bokehBase[i * 3 + 1] = (rand() - 0.5) * 11;
    bokehBase[i * 3 + 2] = 4.2 + rand() * 4.8; // 贴近镜头前方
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
        // 越贴近镜头越虚化半透明，不抢主体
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

  function update(t) {
    auroraMat.uniforms.uTime.value = t;
    starMat.uniforms.uTime.value = t;

    snowMat.uniforms.uOpacity.value = t < 2.3 ? 0.32 : 0.78;
    bokehMat.uniforms.uOpacity.value = t < 2.8 ? 0.18 : 0.46;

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
  }

  return { group, update };
}
