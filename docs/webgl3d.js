// Real-Time WebGL 2.0 / WebGL 1.0 3D Engine for HYPER DRIFT
// Renders Blender-exported 3D meshes with Blinn-Phong specular lighting, Fresnel rim glow,
// atmospheric horizon fog, procedural sky sunset dome, and scrolling reflective 3D highway!

function createShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error("Shader compile error: " + gl.getShaderInfoLog(s));
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, createShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, createShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error("Program link error: " + gl.getProgramInfoLog(p));
  }
  return p;
}

// 4x4 Column-major matrix math
export function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0
  ]);
}

export function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1
  ]);
}

export function mat4Model(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // R = Ry * Rx * Rz * S
  const r00 = (cy * cz + syr * sxr * szr) * sx;
  const r01 = (cx * szr) * sx;
  const r02 = (-syr * cz + cy * sxr * szr) * sx;

  const r10 = (-cy * szr + syr * sxr * cz) * sy;
  const r11 = (cx * cz) * sy;
  const r12 = (syr * szr + cy * sxr * cz) * sy;

  const r20 = (syr * cx) * sz;
  const r21 = (-sxr) * sz;
  const r22 = (cy * cx) * sz;

  return new Float32Array([
    r00, r01, r02, 0,
    r10, r11, r12, 0,
    r20, r21, r22, 0,
    x, y, z, 1
  ]);
}

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uBoost;
uniform vec3 uHorizonColor;
uniform vec3 uZenithColor;

void main() {
  float h = clamp((vUv.y - 0.32) / 0.68, 0.0, 1.0);
  vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.68));

  // Distant glowing retro-futuristic sun/nebula orb on the horizon
  vec2 sunPos = vec2(0.5, 0.53);
  vec2 d = (vUv - sunPos) * vec2(1.55, 1.0);
  float dist = length(d);
  float sunDisc = smoothstep(0.16, 0.145, dist);
  float sunStripes = smoothstep(-0.2, 0.3, sin((vUv.y - 0.36) * 145.0));
  vec3 sunCol = mix(vec3(1.0, 0.25, 0.45), vec3(1.0, 0.85, 0.32), clamp((vUv.y - 0.40) * 4.5, 0.0, 1.0));
  col += sunCol * sunDisc * mix(0.65, 1.0, sunStripes) * 0.95;
  // Soft atmospheric solar halo
  col += vec3(1.0, 0.42, 0.28) * exp(-dist * 5.2) * (0.45 + uBoost * 0.25);

  // Crisp circular pinpoint stars (radial distance inside each cell — zero square pixels!)
  vec2 stUv = vUv * vec2(78.0, 46.0);
  vec2 cell = floor(stUv);
  vec2 local = fract(stUv) - 0.5;
  float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  if (rnd > 0.94 && vUv.y > 0.50) {
    vec2 jitter = vec2(fract(rnd * 31.7) - 0.5, fract(rnd * 73.1) - 0.5) * 0.55;
    float starD = length(local - jitter);
    float pinpoint = smoothstep(0.16, 0.02, starD);
    float tw = 0.55 + 0.45 * sin(uTime * 3.2 + rnd * 90.0);
    col += vec3(0.88, 0.96, 1.0) * pinpoint * tw * 0.95;
  }

  // Distant sculpted cyber mountain range silhouette along the horizon
  float mx = vUv.x * 9.0;
  float ridge = 0.435 + 0.048 * abs(sin(mx * 1.15 + 0.4)) + 0.024 * sin(mx * 2.9 - 0.8) + 0.012 * cos(mx * 6.2);
  float mtnMask = smoothstep(ridge + 0.004, ridge - 0.004, vUv.y) * smoothstep(0.38, 0.43, vUv.y);
  col = mix(col, vec3(0.03, 0.03, 0.08) + uHorizonColor * 0.25, mtnMask * 0.82);

  // Horizon atmospheric glow band
  float band = exp(-abs(vUv.y - 0.44) * 15.0);
  col += vec3(0.08, 0.78, 1.0) * band * (0.28 + uBoost * 0.28);

  gl_FragColor = vec4(col, 1.0);
}`;

const MESH_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec3 aCol;
attribute float aEmi;

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying float vEmissive;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNorm);
  vColor = aCol;
  vEmissive = aEmi;
  gl_Position = uProj * uView * wp;
}`;

const MESH_FS = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying float vEmissive;

uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec3 uTint;
uniform float uBoost;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(vec3(-0.42, 0.82, 0.38));
  vec3 H = normalize(L + V);

  // Key sunlight + sky/ground hemisphere ambient + metallic specular + Fresnel rim
  float diff = max(dot(N, L), 0.0);
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(vec3(0.10, 0.08, 0.18), vec3(0.28, 0.38, 0.56), hemi);
  float spec = pow(max(dot(N, H), 0.0), 34.0) * 0.65;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 base = vColor * uTint;
  vec3 lit = base * (ambient + diff * vec3(1.05, 0.96, 0.88)) + vec3(0.85, 0.95, 1.0) * spec;
  lit += vec3(0.12, 0.85, 1.0) * fresnel * (0.28 + uBoost * 0.35);

  vec3 finalCol = mix(lit, base * (1.28 + uBoost * 0.25), clamp(vEmissive, 0.0, 1.0));

  float dist = length(uCamPos - vWorldPos);
  float fog = clamp((dist - 28.0) / 118.0, 0.0, 1.0);
  finalCol = mix(finalCol, uFogColor, fog * fog);

  gl_FragColor = vec4(finalCol, 1.0);
}`;

const ROAD_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
varying vec3 vWorldPos;
void main() {
  vWorldPos = aPos;
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const ROAD_FS = `
precision mediump float;
varying vec3 vWorldPos;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform float uScrollZ;
uniform float uJetX;
uniform float uJetY;
uniform float uBoost;

void main() {
  float x = vWorldPos.x;
  float z = vWorldPos.z - uScrollZ;
  float roadHalf = 5.4;
  float absX = abs(x);

  vec3 col;
  if (absX <= roadHalf) {
    // Glossy dark cyber-asphalt with wet specular center reflection
    float centerGlow = exp(-absX * 0.28) * 0.14;
    col = vec3(0.045, 0.062, 0.105) + vec3(0.12, 0.16, 0.28) * centerGlow;

    // High-speed scrolling lane dashes (3 lanes)
    float laneDash = step(0.45, fract(z * 0.16));
    float laneLine = smoothstep(0.11, 0.04, abs(absX - 1.8));
    col += vec3(0.15, 0.82, 1.0) * laneLine * laneDash * 0.65;

    // Subtle speed cross-grid ribs
    float rib = smoothstep(0.92, 0.99, fract(z * 0.25));
    col += vec3(0.08, 0.32, 0.55) * rib * 0.35;

    // Glowing highway edge rails (amber/cyan turbo shift!)
    float edgeRail = smoothstep(0.28, 0.05, abs(absX - (roadHalf - 0.15)));
    vec3 railCol = mix(vec3(0.06, 0.88, 1.0), vec3(1.0, 0.68, 0.12), uBoost);
    col += railCol * edgeRail * 1.15;

    // Real-time jet underglow reflection on the wet asphalt directly under the 3D hover-jet!
    float dJet = length(vec2(x - uJetX, (vWorldPos.z + 0.5) * 0.65));
    float shadow = smoothstep(1.35, 0.25, dJet) * clamp(1.0 - uJetY * 0.28, 0.15, 1.0);
    col *= (1.0 - shadow * 0.55);
    float underglow = exp(-dJet * 1.15) * clamp(1.0 - uJetY * 0.22, 0.1, 1.0);
    col += vec3(0.10, 0.88, 1.0) * underglow * (0.55 + uBoost * 0.45);
  } else {
    // Distant cyber canyon wireframe floor outside highway
    float gx = smoothstep(0.93, 0.99, fract(absX * 0.28));
    float gz = smoothstep(0.93, 0.99, fract(z * 0.14));
    float grid = max(gx, gz);
    col = vec3(0.025, 0.022, 0.055) + vec3(0.32, 0.12, 0.55) * grid * 0.48;
  }

  float dist = length(uCamPos - vWorldPos);
  float fog = clamp((dist - 24.0) / 118.0, 0.0, 1.0);
  col = mix(col, uFogColor, fog * fog);
  gl_FragColor = vec4(col, 1.0);
}`;

export class WebGL3DRenderer {
  constructor(canvas, meshesData) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false })
      || canvas.getContext("webgl", { antialias: true, alpha: false });
    if (!gl) throw new Error("WebGL not supported");
    this.gl = gl;

    this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
    this.meshProg = createProgram(gl, MESH_VS, MESH_FS);
    this.roadProg = createProgram(gl, ROAD_VS, ROAD_FS);

    this.initSkyQuad();
    this.initRoadPlane();
    this.meshes = {};
    for (const [name, data] of Object.entries(meshesData)) {
      this.meshes[name] = this.uploadMesh(data);
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  initSkyQuad() {
    const gl = this.gl;
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }

  initRoadPlane() {
    const gl = this.gl;
    // Large ground plane stretching from z = +18 behind camera to z = -155 into horizon
    const w = 85;
    const verts = new Float32Array([
      -w, 0, 18,   w, 0, 18,   w, 0, -155,
      -w, 0, 18,   w, 0, -155, -w, 0, -155
    ]);
    this.roadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.roadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  }

  uploadMesh(data) {
    const gl = this.gl;
    const makeBuf = (arr) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return b;
    };
    return {
      pos: makeBuf(data.p),
      nrm: makeBuf(data.n),
      col: makeBuf(data.c),
      emi: makeBuf(data.e),
      count: data.p.length / 3
    };
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this.aspect = w / h;
  }

  beginFrame({ time, camPos, camTarget, camUp, fovDeg, scrollZ, jetX, jetY, boost, fogColor, zenithColor }) {
    const gl = this.gl;
    this.resize();
    gl.clearColor(fogColor[0], fogColor[1], fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this.proj = mat4Perspective((fovDeg * Math.PI) / 180, this.aspect || 1.6, 0.25, 220);
    this.view = mat4LookAt(camPos, camTarget, camUp);
    this.camPos = camPos;
    this.fogColor = fogColor;
    this.boost = boost;

    // 1. Draw Procedural 3D Horizon Sunset Sky Quad
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    const skyLoc = gl.getAttribLocation(this.skyProg, "aPos");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.enableVertexAttribArray(skyLoc);
    gl.vertexAttribPointer(skyLoc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uTime"), time);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uBoost"), boost);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, "uHorizonColor"), fogColor);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, "uZenithColor"), zenithColor);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 2. Draw Scrolling 3D Reflective Highway + Canyon Floor
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.roadProg);
    const roadLoc = gl.getAttribLocation(this.roadProg, "aPos");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.roadBuf);
    gl.enableVertexAttribArray(roadLoc);
    gl.vertexAttribPointer(roadLoc, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.roadProg, "uProj"), false, this.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.roadProg, "uView"), false, this.view);
    gl.uniform3fv(gl.getUniformLocation(this.roadProg, "uCamPos"), camPos);
    gl.uniform3fv(gl.getUniformLocation(this.roadProg, "uFogColor"), fogColor);
    gl.uniform1f(gl.getUniformLocation(this.roadProg, "uScrollZ"), scrollZ);
    gl.uniform1f(gl.getUniformLocation(this.roadProg, "uJetX"), jetX);
    gl.uniform1f(gl.getUniformLocation(this.roadProg, "uJetY"), jetY);
    gl.uniform1f(gl.getUniformLocation(this.roadProg, "uBoost"), boost);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Prepare Mesh Shader Program
    gl.useProgram(this.meshProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.meshProg, "uProj"), false, this.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.meshProg, "uView"), false, this.view);
    gl.uniform3fv(gl.getUniformLocation(this.meshProg, "uCamPos"), camPos);
    gl.uniform3fv(gl.getUniformLocation(this.meshProg, "uFogColor"), fogColor);
    gl.uniform1f(gl.getUniformLocation(this.meshProg, "uBoost"), boost);

    this.uModelLoc = gl.getUniformLocation(this.meshProg, "uModel");
    this.uTintLoc = gl.getUniformLocation(this.meshProg, "uTint");
    this.aPosLoc = gl.getAttribLocation(this.meshProg, "aPos");
    this.aNormLoc = gl.getAttribLocation(this.meshProg, "aNorm");
    this.aColLoc = gl.getAttribLocation(this.meshProg, "aCol");
    this.aEmiLoc = gl.getAttribLocation(this.meshProg, "aEmi");
    this.boundMeshName = null;
  }

  drawMesh(name, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, tint = [1, 1, 1]) {
    const gl = this.gl;
    const m = this.meshes[name];
    if (!m) return;

    if (this.boundMeshName !== name) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.pos);
      gl.enableVertexAttribArray(this.aPosLoc);
      gl.vertexAttribPointer(this.aPosLoc, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, m.nrm);
      gl.enableVertexAttribArray(this.aNormLoc);
      gl.vertexAttribPointer(this.aNormLoc, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, m.col);
      gl.enableVertexAttribArray(this.aColLoc);
      gl.vertexAttribPointer(this.aColLoc, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, m.emi);
      gl.enableVertexAttribArray(this.aEmiLoc);
      gl.vertexAttribPointer(this.aEmiLoc, 1, gl.FLOAT, false, 0, 0);
      this.boundMeshName = name;
    }

    gl.uniformMatrix4fv(this.uModelLoc, false, mat4Model(x, y, z, rx, ry, rz, sx, sy, sz));
    gl.uniform3fv(this.uTintLoc, tint);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
  }
}
