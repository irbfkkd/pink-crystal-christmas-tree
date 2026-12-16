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

        // 还原原视频午夜紫梅天幕（#09020e）与左上方代码面板下那道清晰的暗紫红极光弧带！
        float curve1 = 0.56 + 0.085 * sin(uv.x * 6.5 - 0.6 + uTime * 0.12) + 0.03 * cos(uv.x * 13.0 - uTime * 0.08);
        float ribbonLeft = exp(-pow((uv.y - curve1) * 10.5, 2.0)) * smoothstep(0.45, 0.16, uv.x);

        float curve2 = 0.64 + 0.06 * cos(uv.x * 5.2 + uTime * 0.10);
        float ribbonRight = exp(-pow((uv.y - curve2) * 7.5, 2.0)) * smoothstep(0.55, 0.84, uv.x) * 0.55;

        float n = fbm(vec2(uv.x * 4.0 + uTime * 0.03, uv.y * 3.4 - uTime * 0.02));
        // 温润的午夜深紫梅底色（告别死黑 RGB(0,0,0)！）
        vec3 colSky = mix(vec3(0.0022, 0.0005, 0.0038), vec3(0.0065, 0.0014, 0.0095), smoothstep(0.22, 0.78, uv.y));
        vec3 colAurora = mix(vec3(0.052, 0.005, 0.038), vec3(0.115, 0.012, 0.072), n);

        float horizonFade = smoothstep(0.32, 0.48, uv.y) * smoothstep(0.96, 0.74, uv.y);
        vec3 col = colSky + colAurora * (ribbonLeft * 1.15 + ribbonRight) * horizonFade * uIntensity;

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
        // 清透圆润的雪花光点（对齐 macro_tree_7.4 / 20.5 左图夜空中清晰可见的明亮圆雪点！）
        float body = exp(-r2 * 4.5);
        vec3 col = mix(vec3(1.0, 0.84, 0.94), vec3(1.0), body);
        gl_FragColor = vec4(col, body * vAlpha * uOpacity);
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

    snowMat.uniforms.uOpacity.value = t < 2.3 ? 0.35 : 0.90;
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
