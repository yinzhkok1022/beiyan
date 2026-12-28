/* Campus Environment: Terrain, Real OSM Roads, Central Park, Pond, Instanced Trees, Lamps & Sky/Lighting */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function makeShapeFromXZ(poly) {
    const shape = new THREE.Shape();
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (i === 0) shape.moveTo(p[0], -p[1]);
      else shape.lineTo(p[0], -p[1]);
    }
    shape.closePath();
    return shape;
  }

  /* Custom atmospheric gradient sky dome shader with drifting soft clouds & night stars */
  function createSkyDome() {
    const geo = new THREE.SphereGeometry(1480, 40, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2f6fbc) },
        uHorizonColor: { value: new THREE.Color(0xd2e6f7) },
        uGroundColor: { value: new THREE.Color(0xcfdbe4) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.7, 0.55).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4dc) },
        uSunGlow: { value: 0.28 },
        uStarAlpha: { value: 0.0 },
        uCloudColor: { value: new THREE.Color(0xffffff) },
        uCloudShade: { value: new THREE.Color(0xb8cde0) },
        uCloudAlpha: { value: 0.72 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunGlow;
        uniform float uStarAlpha;
        uniform vec3 uCloudColor;
        uniform vec3 uCloudShade;
        uniform float uCloudAlpha;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash2(i);
          float b = hash2(i + vec2(1.0, 0.0));
          float c = hash2(i + vec2(0.0, 1.0));
          float d = hash2(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm3(vec2 p) {
          float v = 0.0;
          float a = 0.535;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 3; i++) {
            v += a * noise2(p);
            p = rot * p * 2.05 + vec2(11.3, 7.1);
            a *= 0.5;
          }
          return v;
        }

        float fbm2(vec2 p) {
          float v = 0.0;
          float a = 0.625;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 2; i++) {
            v += a * noise2(p);
            p = rot * p * 2.05 + vec2(11.3, 7.1);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            float t = pow(clamp(h, 0.0, 1.0), 0.52);
            col = mix(uHorizonColor, uTopColor, t);
          } else {
            float t = pow(clamp(-h * 3.5, 0.0, 1.0), 0.7);
            col = mix(uHorizonColor, uGroundColor, t);
          }

          // Sun / Moon disc + soft atmospheric halo
          vec3 sunN = normalize(uSunDir);
          float sunAmt = max(dot(d, sunN), 0.0);
          col += uSunColor * pow(sunAmt, 10.0) * uSunGlow;
          col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * (uSunGlow * 2.4 + 0.15);

          // Soft drifting Beijing cumulus clouds
          if (h > 0.03 && uCloudAlpha > 0.01) {
            vec2 uv = d.xz / (h + 0.16) * 0.95;
            uv.x += uTime * 0.008;
            uv.y += uTime * 0.003;
            float n = fbm3(uv);
            float n2 = fbm2(uv * 1.9 + vec2(3.4, -2.1) + uTime * 0.004);
            float cloud = smoothstep(0.49, 0.76, n * 0.72 + n2 * 0.34);
            float horizonFade = smoothstep(0.03, 0.24, h);
            float shade = smoothstep(0.35, 0.78, n2);
            vec3 cCol = mix(uCloudShade, uCloudColor, shade);
            cCol += uSunColor * pow(sunAmt, 4.0) * 0.28;
            col = mix(col, cCol, cloud * horizonFade * uCloudAlpha);
          }

          // Crisp pinpoint stars at deep night only
          if (uStarAlpha > 0.01 && h > 0.06) {
            vec3 scaled = d * 240.0;
            vec3 cell = floor(scaled);
            vec3 f = fract(scaled) - 0.5;
            float n = hash(cell);
            if (n > 0.9945) {
              float dist = length(f);
              float core = smoothstep(0.28, 0.03, dist);
              float s = core * smoothstep(0.9945, 0.999, n) * uStarAlpha * smoothstep(0.06, 0.34, h);
              col += vec3(0.88, 0.93, 1.0) * s;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  /* Organic smoothly-shaded foliage cluster geometry (indexed SphereGeometry -> zero flat facets!) */
  function createOrganicCanopyGeo(radius, seed) {
    const geo = new THREE.SphereGeometry(radius, 20, 14);
    const pos = geo.attributes.position;
    const ph = (seed || 42) * 0.37;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len, ny = vy / len, nz = vz / len;
      const bump = 1.0
        + 0.12 * Math.sin(nx * 4.6 + nz * 3.5 + ph) * Math.cos(ny * 4.1)
        + 0.06 * Math.cos(nx * 7.8 - ny * 5.2 + nz * 6.9);
      const yScale = ny < 0 ? 0.78 : 0.95;
      pos.setXYZ(i, vx * bump * 1.08, vy * bump * yScale, vz * bump * 1.06);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /* Build procedural PMREM cubemap for realistic PBR reflections on glass, water & car paint */
  function createEnvMapForPreset(renderer, p) {
    if (!renderer || !THREE.PMREMGenerator) return null;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: new THREE.Color(p.top) },
          uHor: { value: new THREE.Color(p.horizon) },
          uGnd: { value: new THREE.Color(p.hemiGnd) },
          uSun: { value: new THREE.Color(p.sunCol) },
          uDir: { value: p.sunDir.clone().normalize() },
        },
        vertexShader: `
          varying vec3 vD;
          void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGnd; uniform vec3 uSun; uniform vec3 uDir;
          varying vec3 vD;
          void main() {
            vec3 d = normalize(vD);
            vec3 c = d.y >= 0.0 ? mix(uHor, uTop, pow(d.y, 0.55)) : mix(uHor, uGnd, pow(-d.y, 0.65));
            float s = max(dot(d, uDir), 0.0);
            c += uSun * pow(s, 18.0) * 1.4;
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      })
    );
    envScene.add(dome);
    const rt = pmrem.fromScene(envScene, 0.04);
    dome.geometry.dispose();
    dome.material.dispose();
    pmrem.dispose();
    return rt;
  }

  /* Clean road geometry & batching helpers: smooth corner filleting, closed loops, cross-section DEM draping, anti-fold guard */
  function pointToSegDistSq(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    if (l2 < 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
    let t = ((px - ax) * dx + (pz - az) * dz) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const ex = px - (ax + dx * t);
    const ez = pz - (az + dz * t);
    return ex * ex + ez * ez;
  }

  function segsIntersect2D(ax, az, bx, bz, cx, cz, dx, dz) {
    const ccw = (p1x, p1z, p2x, p2z, p3x, p3z) => (p3z - p1z) * (p2x - p1x) > (p2z - p1z) * (p3x - p1x);
    return ccw(ax, az, cx, cz, dx, dz) !== ccw(bx, bz, cx, cz, dx, dz)
      && ccw(ax, az, bx, bz, cx, cz) !== ccw(ax, az, bx, bz, dx, dz);
  }

  function segToSegDistSq(ax, az, bx, bz, cx, cz, dx, dz) {
    if (segsIntersect2D(ax, az, bx, bz, cx, cz, dx, dz)) return 0;
    return Math.min(
      pointToSegDistSq(ax, az, cx, cz, dx, dz),
      pointToSegDistSq(bx, bz, cx, cz, dx, dz),
      pointToSegDistSq(cx, cz, ax, az, bx, bz),
      pointToSegDistSq(dx, dz, ax, az, bx, bz)
    );
  }

  /* Split self-touching lollipop polylines (e.g. R7, R8, R33) & detect closed loops (R10, R13, R120, R133, R160, R162) */
  function splitAndCleanPolyline(rawPts) {
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.08) {
        pts.push([p[0], p[1]]);
      }
    }
    if (pts.length < 2) return [];
    const n = pts.length;
    const first = pts[0], last = pts[n - 1];
    if (n >= 4 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.5) {
      return [{ points: pts.slice(0, -1), closed: true }];
    }
    // Check lollipop where last vertex matches an interior vertex
    for (let k = 1; k < n - 2; k++) {
      if (Math.hypot(pts[k][0] - last[0], pts[k][1] - last[1]) < 0.5) {
        const out = [];
        if (k + 1 >= 2) out.push({ points: pts.slice(0, k + 1), closed: false });
        if (n - 1 - k >= 3) out.push({ points: pts.slice(k, n - 1), closed: true });
        return out;
      }
    }
    // Check lollipop where first vertex matches an interior vertex
    for (let k = 3; k < n - 1; k++) {
      if (Math.hypot(pts[k][0] - first[0], pts[k][1] - first[1]) < 0.5) {
        const out = [];
        if (k >= 3) out.push({ points: pts.slice(0, k), closed: true });
        if (n - k >= 2) out.push({ points: pts.slice(k), closed: false });
        return out;
      }
    }
    return [{ points: pts, closed: false }];
  }

  /* Smooth sharp bends via quadratic Bezier corner fillets, then subdivide cleanly for DEM draping */
  function smoothAndSubdividePolyline(pts, closed, width, maxLen) {
    const n = pts.length;
    if (n < 2) return pts;
    const filleted = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (!closed && (i === 0 || i === n - 1)) {
        filleted.push(p);
        continue;
      }
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const v1x = prev[0] - p[0], v1z = prev[1] - p[1];
      const v2x = next[0] - p[0], v2z = next[1] - p[1];
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < 0.4 || l2 < 0.4) {
        filleted.push(p);
        continue;
      }
      const dot = Math.max(-1, Math.min(1, -(v1x * v2x + v1z * v2z) / (l1 * l2)));
      const turn = Math.acos(dot); // 0 = straight, PI/2 = 90-deg corner
      if (turn > 0.34) {
        const pull = Math.min(l1 * 0.36, l2 * 0.36, width * 0.78);
        if (pull > 0.35) {
          const ax = p[0] + (v1x / l1) * pull, az = p[1] + (v1z / l1) * pull;
          const bx = p[0] + (v2x / l2) * pull, bz = p[1] + (v2z / l2) * pull;
          const arcSteps = turn > 1.05 ? 4 : 3;
          for (let s = 0; s <= arcSteps; s++) {
            const t = s / arcSteps;
            const mt = 1 - t;
            const qx = mt * mt * ax + 2 * mt * t * p[0] + t * t * bx;
            const qz = mt * mt * az + 2 * mt * t * p[1] + t * t * bz;
            filleted.push([qx, qz]);
          }
          continue;
        }
      }
      filleted.push(p);
    }

    // Uniform longitudinal subdivision (including closing segment if closed)
    const segCount = closed ? filleted.length : filleted.length - 1;
    const out = [];
    for (let i = 0; i < segCount; i++) {
      const a = filleted[i];
      const b = filleted[(i + 1) % filleted.length];
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (dist < 0.12) continue;
      if (out.length === 0) out.push(a);
      const steps = Math.max(1, Math.ceil(dist / maxLen));
      for (let s = 1; s <= steps; s++) {
        if (closed && i === segCount - 1 && s === steps) continue;
        const t = s / steps;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    // Remove accidental near-duplicate closure point
    if (closed && out.length > 2) {
      const f = out[0], l = out[out.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.15) out.pop();
    }
    return out;
  }

  /* Compute per-vertex tangents, normals, clamped miter widths & anti-fold left/right edges */
  function computeRoadFrames(pts, closed, halfW) {
    const n = pts.length;
    const frames = [];
    let distAcc = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (i > 0) distAcc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      let tx = 0, tz = 0, miterScale = 1.0;
      if (!closed && i === 0) {
        tx = pts[1][0] - p[0];
        tz = pts[1][1] - p[1];
      } else if (!closed && i === n - 1) {
        tx = p[0] - pts[n - 2][0];
        tz = p[1] - pts[n - 2][1];
      } else {
        const prev = pts[(i - 1 + n) % n];
        const next = pts[(i + 1) % n];
        const dx1 = p[0] - prev[0], dz1 = p[1] - prev[1];
        const l1 = Math.hypot(dx1, dz1) || 1;
        const dx2 = next[0] - p[0], dz2 = next[1] - p[1];
        const l2 = Math.hypot(dx2, dz2) || 1;
        const u1x = dx1 / l1, u1z = dz1 / l1;
        const u2x = dx2 / l2, u2z = dz2 / l2;
        tx = u1x + u2x;
        tz = u1z + u2z;
        const tl = Math.hypot(tx, tz);
        if (tl < 1e-4) {
          tx = u1x; tz = u1z;
        } else {
          tx /= tl; tz /= tl;
          const cosHalf = Math.max(0.65, u1x * tx + u1z * tz);
          miterScale = Math.min(1.28, 1.0 / cosHalf);
        }
      }
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const effHalf = halfW * miterScale;
      frames.push({
        x: p[0], z: p[1],
        tx, tz, nx, nz,
        effHalf,
        lx: p[0] - nx * effHalf, lz: p[1] - nz * effHalf,
        rx: p[0] + nx * effHalf, rz: p[1] + nz * effHalf,
        dist: distAcc,
      });
    }

    // Anti-fold relaxation pass: ensure inner-turn edges never cross backwards on tight curves
    const segCount = closed ? n : n - 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < segCount; i++) {
        const a = frames[i];
        const b = frames[(i + 1) % n];
        const sdx = b.x - a.x, sdz = b.z - a.z;
        const sl = Math.hypot(sdx, sdz);
        if (sl < 1e-4) continue;
        const ux = sdx / sl, uz = sdz / sl;
        const lDot = (b.lx - a.lx) * ux + (b.lz - a.lz) * uz;
        if (lDot < sl * 0.08) {
          const mx = (a.lx + b.lx) * 0.5, mz = (a.lz + b.lz) * 0.5;
          a.lx = mx - ux * sl * 0.08; a.lz = mz - uz * sl * 0.08;
          b.lx = mx + ux * sl * 0.08; b.lz = mz + uz * sl * 0.08;
        }
        const rDot = (b.rx - a.rx) * ux + (b.rz - a.rz) * uz;
        if (rDot < sl * 0.08) {
          const mx = (a.rx + b.rx) * 0.5, mz = (a.rz + b.rz) * 0.5;
          a.rx = mx - ux * sl * 0.08; a.rz = mz - uz * sl * 0.08;
          b.rx = mx + ux * sl * 0.08; b.rz = mz + uz * sl * 0.08;
        }
      }
    }
    return frames;
  }

  /* Append DEM-draped cross-subdivided road ribbon + DEM-draped rounded end-caps into a shared batch */
  function appendRoadToBatch(batch, frames, closed, halfW, yOffset, getHeight, crossSegs, uvScale) {
    const n = frames.length;
    if (n < 2) return;
    const cols = crossSegs + 1;
    const baseVert = batch.pos.length / 3;

    for (let i = 0; i < n; i++) {
      const f = frames[i];
      for (let c = 0; c <= crossSegs; c++) {
        const uFrac = c / crossSegs;
        const vx = f.lx + (f.rx - f.lx) * uFrac;
        const vz = f.lz + (f.rz - f.lz) * uFrac;
        const vy = getHeight(vx, vz) + yOffset;
        batch.pos.push(vx, vy, vz);
        batch.uv.push(vx * uvScale, vz * uvScale);
      }
    }

    const segCount = closed ? n : n - 1;
    for (let i = 0; i < segCount; i++) {
      const rowA = baseVert + i * cols;
      const rowB = baseVert + ((i + 1) % n) * cols;
      for (let c = 0; c < crossSegs; c++) {
        const a = rowA + c;
        const b = rowA + c + 1;
        const d = rowB + c;
        const e = rowB + c + 1;
        batch.idx.push(a, b, d);
        batch.idx.push(b, e, d);
      }
    }

    // DEM-draped semicircular end-caps at open endpoints (every perimeter vertex hugs DEM slope -> 0 protrusion!)
    if (!closed) {
      const capSteps = 8;
      // Start cap (sweeps around -t from right edge to left edge)
      const f0 = frames[0];
      const c0 = batch.pos.length / 3;
      batch.pos.push(f0.x, getHeight(f0.x, f0.z) + yOffset, f0.z);
      batch.uv.push(f0.x * uvScale, f0.z * uvScale);
      for (let s = 0; s <= capSteps; s++) {
        const ang = (s / capSteps) * Math.PI;
        const sinA = Math.sin(ang), cosA = Math.cos(ang);
        const vx = f0.x + (-f0.tx * sinA + f0.nx * cosA) * halfW;
        const vz = f0.z + (-f0.tz * sinA + f0.nz * cosA) * halfW;
        batch.pos.push(vx, getHeight(vx, vz) + yOffset, vz);
        batch.uv.push(vx * uvScale, vz * uvScale);
      }
      for (let s = 0; s < capSteps; s++) {
        batch.idx.push(c0, c0 + 1 + s + 1, c0 + 1 + s);
      }

      // End cap (sweeps around +t from left edge to right edge)
      const fn = frames[n - 1];
      const cn = batch.pos.length / 3;
      batch.pos.push(fn.x, getHeight(fn.x, fn.z) + yOffset, fn.z);
      batch.uv.push(fn.x * uvScale, fn.z * uvScale);
      for (let s = 0; s <= capSteps; s++) {
        const ang = (s / capSteps) * Math.PI;
        const sinA = Math.sin(ang), cosA = Math.cos(ang);
        const vx = fn.x + (fn.tx * sinA - fn.nx * cosA) * halfW;
        const vz = fn.z + (fn.tz * sinA - fn.nz * cosA) * halfW;
        batch.pos.push(vx, getHeight(vx, vz) + yOffset, vz);
        batch.uv.push(vx * uvScale, vz * uvScale);
      }
      for (let s = 0; s < capSteps; s++) {
        batch.idx.push(cn, cn + 1 + s + 1, cn + 1 + s);
      }
    }
  }

  /* Append a single DEM-draped flat strip quad (for crisp curbs, shoulder stripes & lane markings) */
  function appendStripQuad(batch, ax, az, bx, bz, halfStripW, yLift, getHeight) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) return;
    const nx = -dz / len, nz = dx / len;
    const base = batch.pos.length / 3;
    const aLx = ax - nx * halfStripW, aLz = az - nz * halfStripW;
    const aRx = ax + nx * halfStripW, aRz = az + nz * halfStripW;
    const bLx = bx - nx * halfStripW, bLz = bz - nz * halfStripW;
    const bRx = bx + nx * halfStripW, bRz = bz + nz * halfStripW;
    batch.pos.push(
      aLx, getHeight(aLx, aLz) + yLift, aLz,
      aRx, getHeight(aRx, aRz) + yLift, aRz,
      bLx, getHeight(bLx, bLz) + yLift, bLz,
      bRx, getHeight(bRx, bRz) + yLift, bRz
    );
    batch.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  function buildBatchMesh(batch, mat, hasUv) {
    if (!batch.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
    if (hasUv && batch.uv && batch.uv.length) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    }
    geo.setIndex(batch.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  function distToPolylineSq(px, pz, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const d2 = pointToSegDistSq(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d2 < best) best = d2;
    }
    return best;
  }

  function distToPolyEdgesSq(px, pz, poly) {
    let best = Infinity;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const d2 = pointToSegDistSq(px, pz, a[0], a[1], b[0], b[1]);
      if (d2 < best) best = d2;
    }
    return best;
  }

  function sampleSmoothCenterline(pts, widths, stepsPerSeg) {
    if (!pts || pts.length < 2) return [];
    const vecs = pts.map((p) => new THREE.Vector3(p[0], 0, p[1]));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.5);
    const total = Math.max(8, (pts.length - 1) * (stepsPerSeg || 6));
    const wArr = widths && widths.length === pts.length ? widths : null;
    const out = [];
    for (let i = 0; i <= total; i++) {
      const u = i / total;
      const pt = curve.getPoint(u);
      let w = 4.6;
      if (wArr) {
        const wf = u * (wArr.length - 1);
        const wi = Math.min(wArr.length - 2, Math.floor(wf));
        const wt = wf - wi;
        w = wArr[wi] + (wArr[wi + 1] - wArr[wi]) * wt;
      }
      out.push({ x: pt.x, z: pt.z, w, u });
    }
    for (let i = 0; i < out.length; i++) {
      const prev = out[Math.max(0, i - 1)];
      const next = out[Math.min(out.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      out[i].tx = tx;
      out[i].tz = tz;
      out[i].nx = -tz;
      out[i].nz = tx;
    }
    return out;
  }

  function createPebbleSwaleTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const r = seededRandom(8421);
    ctx.fillStyle = '#a8a293';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = r() * 256, y = r() * 256;
      const rx = 2.5 + r() * 6.5, ry = 2.0 + r() * 5.0;
      const shade = 128 + Math.floor(r() * 78);
      const warm = Math.floor((r() - 0.45) * 20);
      ctx.fillStyle = `rgb(${shade + warm},${shade},${shade - 10})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,252,240,0.22)' : 'rgba(62,58,50,0.24)';
      ctx.fillRect(r() * 256, r() * 256, 1.5, 1.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createSportsCourtTexture(sport, colorHex, isDualWide) {
    const w = 512, h = 512;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(sport === 'football' ? 7101 : (sport === 'tennis' ? 7202 : 7303));

    ctx.fillStyle = colorHex || '#2e8b44';
    ctx.fillRect(0, 0, w, h);

    if (sport === 'football') {
      // Mowed turf bands
      const bands = 12;
      const bh = h / bands;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(0, i * bh, w, bh);
      }
      // Subtle grass blade grain
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(220,255,200,0.08)' : 'rgba(15,50,20,0.09)';
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      ctx.strokeStyle = 'rgba(248,252,248,0.92)';
      ctx.lineWidth = 5;
      const padX = 26, padY = 24;
      const pw = w - padX * 2, ph = h - padY * 2;
      ctx.strokeRect(padX, padY, pw, ph);
      // Halfway line & center circle
      ctx.beginPath(); ctx.moveTo(padX, h * 0.5); ctx.lineTo(w - padX, h * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 4.5, 0, Math.PI * 2); ctx.fill();
      // Penalty boxes & 6-yard boxes
      const penW = pw * 0.54, penH = ph * 0.17;
      const sixW = pw * 0.28, sixH = ph * 0.065;
      ctx.strokeRect((w - penW) * 0.5, padY, penW, penH);
      ctx.strokeRect((w - sixW) * 0.5, padY, sixW, sixH);
      ctx.strokeRect((w - penW) * 0.5, h - padY - penH, penW, penH);
      ctx.strokeRect((w - sixW) * 0.5, h - padY - sixH, sixW, sixH);
      // Penalty arcs
      ctx.beginPath(); ctx.arc(w * 0.5, padY + penH * 0.68, 36, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * 0.5, h - padY - penH * 0.68, 36, 1.22 * Math.PI, 1.78 * Math.PI); ctx.stroke();
    } else if (sport === 'tennis') {
      // Muted green outer run-off apron around purple court interior
      ctx.fillStyle = '#3f684e';
      ctx.fillRect(0, 0, w, h);
      const padX = 56, padY = 44;
      const cw = w - padX * 2, ch = h - padY * 2;
      ctx.fillStyle = colorHex || '#7a528a';
      ctx.fillRect(padX, padY, cw, ch);
      for (let i = 0; i < 2000; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      ctx.strokeStyle = 'rgba(250,252,255,0.94)';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(padX, padY, cw, ch);
      // Singles sidelines
      const alley = cw * 0.13;
      ctx.beginPath();
      ctx.moveTo(padX + alley, padY); ctx.lineTo(padX + alley, h - padY);
      ctx.moveTo(w - padX - alley, padY); ctx.lineTo(w - padX - alley, h - padY);
      // Service lines & center service line
      const svcY = ch * 0.23;
      ctx.moveTo(padX + alley, padY + svcY); ctx.lineTo(w - padX - alley, padY + svcY);
      ctx.moveTo(padX + alley, h - padY - svcY); ctx.lineTo(w - padX - alley, h - padY - svcY);
      ctx.moveTo(w * 0.5, padY + svcY); ctx.lineTo(w * 0.5, h - padY - svcY);
      // Net center line
      ctx.moveTo(padX - 10, h * 0.5); ctx.lineTo(w - padX + 10, h * 0.5);
      ctx.stroke();
    } else {
      // Basketball court (standard vertical or SE-B blue dual-half wide layout)
      ctx.fillStyle = isDualWide ? '#204e8c' : '#3a6c45';
      ctx.fillRect(0, 0, w, h);
      const padX = 32, padY = 30;
      const cw = w - padX * 2, ch = h - padY * 2;
      ctx.fillStyle = colorHex || '#4a8a56';
      ctx.fillRect(padX, padY, cw, ch);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      ctx.strokeStyle = 'rgba(252,254,255,0.95)';
      ctx.lineWidth = 5;
      ctx.strokeRect(padX, padY, cw, ch);
      if (isDualWide) {
        // Horizontal full/dual-half blue court (long axis along X)
        ctx.fillStyle = '#d96b38';
        ctx.fillRect(padX, h * 0.5 - 56, 98, 112);
        ctx.fillRect(w - padX - 98, h * 0.5 - 56, 98, 112);
        ctx.strokeRect(padX, h * 0.5 - 56, 98, 112);
        ctx.strokeRect(w - padX - 98, h * 0.5 - 56, 98, 112);
        ctx.beginPath();
        ctx.moveTo(w * 0.5, padY); ctx.lineTo(w * 0.5, h - padY);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 44, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(padX + 98, h * 0.5, 34, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(w - padX - 98, h * 0.5, 34, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
        // 3-point arcs
        ctx.beginPath(); ctx.arc(padX + 26, h * 0.5, 132, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
        ctx.beginPath(); ctx.arc(w - padX - 26, h * 0.5, 132, Math.PI * 0.56, Math.PI * 1.44); ctx.stroke();
      } else {
        // Standard vertical basketball court (long axis along Z)
        ctx.fillStyle = '#3c7048';
        ctx.fillRect(w * 0.5 - 56, padY, 112, 96);
        ctx.fillRect(w * 0.5 - 56, h - padY - 96, 112, 96);
        ctx.strokeRect(w * 0.5 - 56, padY, 112, 96);
        ctx.strokeRect(w * 0.5 - 56, h - padY - 96, 112, 96);
        ctx.beginPath();
        ctx.moveTo(padX, h * 0.5); ctx.lineTo(w - padX, h * 0.5);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 42, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, padY + 96, 36, 0, Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, h - padY - 96, 36, Math.PI, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, padY + 26, 128, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, h - padY - 26, 128, 1.08 * Math.PI, 1.92 * Math.PI); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function detectQualityTier(options) {
    if (options && (options.quality === 'low' || options.quality === 'high')) {
      return options.quality;
    }
    const lowCores = typeof navigator !== 'undefined'
      && typeof navigator.hardwareConcurrency === 'number'
      && navigator.hardwareConcurrency > 0
      && navigator.hardwareConcurrency <= 4;
    const narrowScreen = typeof window !== 'undefined'
      && typeof window.innerWidth === 'number'
      && window.innerWidth > 0
      && window.innerWidth <= 780;
    return (lowCores || narrowScreen) ? 'low' : 'high';
  }

  function buildEnvironment(scene, data, textures, collision, options) {
    const root = new THREE.Group();
    root.name = 'campus-environment';
    const rng = seededRandom(202612);
    const qualityTier = detectQualityTier(options);
    const isLowQuality = qualityTier === 'low';
    const shadowMapSize = isLowQuality ? 1024 : 2048;

    // ---------------------------------------------------------
    // 1. Sky Dome & Lighting Rig (Day / Dusk / Night presets)
    // ---------------------------------------------------------
    const skyDome = createSkyDome();
    scene.add(skyDome);

    const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x5c6b53, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.38);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = shadowMapSize;
    sunLight.shadow.mapSize.height = shadowMapSize;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 360;
    const shHalf = 95;
    sunLight.shadow.camera.left = -shHalf;
    sunLight.shadow.camera.right = shHalf;
    sunLight.shadow.camera.top = shHalf;
    sunLight.shadow.camera.bottom = -shHalf;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.04;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0xaec8e8, 0.3);
    fillLight.position.set(-100, 65, -80);
    scene.add(fillLight);

    const fog = new THREE.FogExp2(0xcde2f2, 0.00145);
    scene.fog = fog;

    const PRESETS = {
      day: {
        top: 0x2c6db8, horizon: 0xd0e4f5, ground: 0xd0dbe2,
        sunDir: new THREE.Vector3(0.46, 0.68, 0.56).normalize(),
        sunCol: 0xfff3da, sunInt: 1.46, sunGlow: 0.26, star: 0.0,
        cloudCol: 0xffffff, cloudShade: 0xb5cae0, cloudAlpha: 0.78,
        hemiSky: 0xcfe5ff, hemiGnd: 0x4b5c42, hemiInt: 0.58,
        fillCol: 0xa2bfe2, fillInt: 0.22,
        fogCol: 0xcbe0f0, fogDens: 0.00118,
        waterCol: 0x1d5d7a, waterSpec: 0xdff2ff, waterOp: 0.86,
        lampEm: 0.0, lampLightInt: 0.0, exposure: 0.98,
      },
      dusk: {
        top: 0x233463, horizon: 0xe68b58, ground: 0x62493f,
        sunDir: new THREE.Vector3(-0.78, 0.16, 0.6).normalize(),
        sunCol: 0xffa45c, sunInt: 1.15, sunGlow: 0.68, star: 0.0,
        cloudCol: 0xffc694, cloudShade: 0x78566d, cloudAlpha: 0.72,
        hemiSky: 0x8f749c, hemiGnd: 0x342c27, hemiInt: 0.45,
        fillCol: 0x627da6, fillInt: 0.2,
        fogCol: 0xba7d62, fogDens: 0.00158,
        waterCol: 0x264459, waterSpec: 0xffc68f, waterOp: 0.9,
        lampEm: 1.05, lampLightInt: 1.25, exposure: 0.96,
      },
      night: {
        top: 0x050a16, horizon: 0x132038, ground: 0x0d1522,
        sunDir: new THREE.Vector3(0.42, 0.58, -0.68).normalize(),
        sunCol: 0x9ab8e6, sunInt: 0.34, sunGlow: 0.2, star: 1.0,
        cloudCol: 0x283a59, cloudShade: 0x10192b, cloudAlpha: 0.34,
        hemiSky: 0x243859, hemiGnd: 0x101721, hemiInt: 0.30,
        fillCol: 0x243654, fillInt: 0.14,
        fogCol: 0x0f1829, fogDens: 0.00178,
        waterCol: 0x0b1f30, waterSpec: 0x7ca2c9, waterOp: 0.92,
        lampEm: 2.2, lampLightInt: 2.5, exposure: 1.06,
      },
    };
    const envMapCache = {};
    let currentSunOffset = PRESETS.day.sunDir.clone().multiplyScalar(140);
    let currentTimeMode = 'day';
    let currentSeason = 'autumn';
    let cachedRenderer = null;

    // Seasonal visual palettes for terrain, foliage, flowers, water & weather atmosphere
    const SEASON_PALETTES = {
      spring: {
        outerGrass: 0x8fb578, parcelGrass: 0xaad08a, parkGrass: 0x7bc25d, skirt: 0x8eb378,
        plazaTint: 0xd9d5cc,
        plane1: 0x4d823b, plane2: 0x679d4b,
        ginkgo1: 0xf2b5c4, ginkgo2: 0xfad3dc, // Spring cherry / magnolia blossoms!
        pine1: 0x2b5932, pine2: 0x3b6e40, shrub: 0x447536,
        flowers: [0xf49bb2, 0xffe478, 0xc9a0eb, 0xff8978], showFlowers: true,
        waterTint: 0x226e8c, showFountain: true,
        fogMul: 0.96, cloudBoost: 0.0, topBlend: null, horBlend: null,
        weather: 'petals',
      },
      summer: {
        outerGrass: 0x7ea664, parcelGrass: 0x95be76, parkGrass: 0x62a84c, skirt: 0x7da464,
        plazaTint: 0xd6d2c9,
        plane1: 0x2c5928, plane2: 0x3b6e34,
        ginkgo1: 0x376a2f, ginkgo2: 0x4b7f3d, // Lush full green summer ginkgo!
        pine1: 0x1e4424, pine2: 0x2a5630, shrub: 0x2f5b28,
        flowers: [0xe03a48, 0xff9424, 0xf5d442, 0xc74a88], showFlowers: true,
        waterTint: 0x175c7a, showFountain: true,
        fogMul: 0.85, cloudBoost: 0.08, topBlend: 0x1e60b5, horBlend: null,
        weather: 'none',
      },
      autumn: {
        outerGrass: 0x9fb38c, parcelGrass: 0xb6ca9f, parkGrass: 0x88b868, skirt: 0x9ab087,
        plazaTint: 0xd4d0c7,
        plane1: 0x8a642e, plane2: 0xb36b32, // Warm amber / russet autumn plane trees!
        ginkgo1: 0xc9921e, ginkgo2: 0xe3b12c, // Iconic Beijing golden ginkgo!
        pine1: 0x234629, pine2: 0x2e5633, shrub: 0x4a6633,
        flowers: [0xd45848, 0xe8a832, 0xc44860, 0xf2c94c], showFlowers: true,
        waterTint: 0x1d5d7a, showFountain: true,
        fogMul: 1.0, cloudBoost: -0.04, topBlend: null, horBlend: null,
        weather: 'leaves',
      },
      winter: {
        outerGrass: 0xdbe3ec, parcelGrass: 0xe6edf4, parkGrass: 0xdde6ef, skirt: 0xd6e0ea,
        plazaTint: 0xe4e9f0,
        plane1: 0xd3dde8, plane2: 0xe6edf5, // Snow-dusted winter branches & crowns!
        ginkgo1: 0xcbd6e2, ginkgo2: 0xe2eaf2,
        pine1: 0x3c594e, pine2: 0xcad9d6, // Frosty winter pines!
        shrub: 0xaab9b4,
        flowers: [0xe6edf5, 0xe6edf5, 0xe6edf5, 0xe6edf5], showFlowers: false,
        waterTint: 0x4e7994, showFountain: false,
        fogMul: 1.65, cloudBoost: 0.18, topBlend: 0x8fa3b8, horBlend: 0xd8e2ec,
        weather: 'snow',
      },
    };

    // ---------------------------------------------------------
    // 2. Real 30m Terrarium DEM Subdivided Terrain Surface + Sunken B1 Waterside Basin Cutout
    // ---------------------------------------------------------
    const SINK_Y = -2.2;
    const SINK = { minX: -66.5, maxX: 12.8, minZ: -78.0, maxZ: -21.5, nwWestZ: -45.0, nwNorthX: -42.0 };
    const sinkChamferDx = SINK.nwNorthX - SINK.minX;
    const sinkChamferDz = SINK.minZ - SINK.nwWestZ;
    const sinkChamferLen = Math.hypot(sinkChamferDx, sinkChamferDz);
    // Inward (SE, into basin) unit normal of the NW chamfer wall (-66.5,-45.0) -> (-42.0,-78.0)
    const sinkChamferInNx = -sinkChamferDz / sinkChamferLen;
    const sinkChamferInNz = sinkChamferDx / sinkChamferLen;
    function sinkChamferSignedIn(x, z) {
      return (x - SINK.minX) * sinkChamferInNx + (z - SINK.nwWestZ) * sinkChamferInNz;
    }
    function isInsideSink(x, z, pad) {
      const m = pad || 0;
      return x >= SINK.minX - m && x <= SINK.maxX + m
        && z >= SINK.minZ - m && z <= SINK.maxZ + m
        && sinkChamferSignedIn(x, z) >= -m;
    }
    const getDem = (x, z) => (collision.getDemHeight ? collision.getDemHeight(x, z) : 0);

    // Build continuous subdivided DEM terrain grid covering [-780, 540] x [-840, 450] with clean cutouts for SINK and the high-res carved Q13-Q16 creek woodland!
    // Vertex colors blend suburban grass -> manicured campus parcel -> lush Central Park seamlessly & update live per season!
    let demGeoRef = null;
    let demZoneTypes = null;
    let creekTerrainGeoRef = null;
    let creekTerrainZoneTypes = null;
    let demMatRef = null;
    let skirtMatRef = null;
    let grassTexRef = null;
    let snowTexRef = null;
    let getTerrainMeshY = getDem;
    const seasonalPlazaMats = [];
    const sportsCourtMats = [];
    const cascadeFoamSheets = [];
    const cascadePlungeRings = [];
    let cascadeFoamGroup = null;
    let canalWaterMat = null;
    let krdWaterMat = null;
    const bridgeBollardMats = [];

    const creekSmoothPts = (data.creek && data.creek.centerline && data.creek.centerline.length >= 2)
      ? sampleSmoothCenterline(data.creek.centerline.slice(1), (data.creek.widths || []).slice(1), 6)
      : [];

    function createSnowGroundTex() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const r = seededRandom(9981);
      ctx.fillStyle = '#eef4fa';
      ctx.fillRect(0, 0, 256, 256);
      // Soft wind-blown snow drifts & crisp subtle sparkle speckle
      for (let i = 0; i < 45; i++) {
        const rx = r() * 256, ry = r() * 256, rad = 22 + r() * 38;
        const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
        g.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(195,212,230,0.28)');
        g.addColorStop(1, 'rgba(238,244,250,0)');
        ctx.fillStyle = g;
        ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = r() > 0.4 ? 'rgba(255,255,255,0.55)' : 'rgba(175,194,216,0.28)';
        ctx.fillRect(r() * 256, r() * 256, 1.5, 1.5);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      tex.needsUpdate = true;
      return tex;
    }

    (function buildDemTerrainMesh() {
      const dem = data.terrain || {};
      const xMin = typeof dem.minX === 'number' ? dem.minX : -780;
      const xMax = typeof dem.maxX === 'number' ? dem.maxX : 540;
      const zMin = typeof dem.minZ === 'number' ? dem.minZ : -840;
      const zMax = typeof dem.maxZ === 'number' ? dem.maxZ : 450;
      const segX = 148, segZ = 144;
      const cols = segX + 1, rows = segZ + 1;
      const positions = new Float32Array(cols * rows * 3);
      const uvs = new Float32Array(cols * rows * 2);
      const colors = new Float32Array(cols * rows * 3);
      const zoneTypes = new Uint8Array(cols * rows);
      const indices = [];

      const colOuter = new THREE.Color(0x9fb38c);
      const colParcel = new THREE.Color(0xb6ca9f);
      const colPark = new THREE.Color(0x88b868);

      const jingmiCanal = (data.canals || []).find((cn) => cn.type === 'canal' && cn.polygon && cn.polygon.length >= 3);
      const nwLake = (data.canals || []).find((cn) => cn.type === 'lake' && cn.polygon && cn.polygon.length >= 3);

      for (let r = 0; r < rows; r++) {
        const z = zMin + (zMax - zMin) * (r / segZ);
        for (let c = 0; c < cols; c++) {
          const x = xMin + (xMax - xMin) * (c / segX);
          const idx = r * cols + c;
          let y = getDem(x, z);
          let col = colOuter;
          let zt = 0;

          const inPark = (data.parks || []).some((pk) => collision.pointInPolygon(x, z, pk.polygon));
          if (inPark) {
            col = colPark;
            zt = 2;
          } else if (collision.isInsideAnyParcel ? collision.isInsideAnyParcel(x, z) : collision.pointInPolygon(x, z, data.parcel)) {
            col = colParcel;
            zt = 1;
          }

          // Carve real recessed channel & green embankment levee for Jing-Mi Waterduct (京密引水渠)
          if (jingmiCanal && z > 195) {
            if (collision.pointInPolygon(x, z, jingmiCanal.polygon)) {
              y -= 2.05;
              col = colPark;
              zt = 2;
            } else {
              const dBank = Math.sqrt(distToPolyEdgesSq(x, z, jingmiCanal.polygon));
              if (dBank < 16.0) {
                // Smooth green embankment crest peaking ~5m from water edge, tapering back to natural grade by 16m
                const levee = dBank < 5.0
                  ? (dBank / 5.0) * 0.42
                  : Math.max(0, 1 - (dBank - 5.0) / 11.0) * 0.42;
                y += levee;
                col = colPark;
                zt = 2;
              }
            }
          }

          // Carve recessed basin for NW J-zone lake shoreline
          if (nwLake && x < -560 && z < -580) {
            if (collision.pointInPolygon(x, z, nwLake.polygon)) {
              y = Math.min(y - 1.2, (typeof nwLake.waterY === 'number' ? nwLake.waterY : -1.1) - 1.0);
              col = colPark;
              zt = 2;
            }
          }

          positions[idx * 3] = x;
          positions[idx * 3 + 1] = y;
          positions[idx * 3 + 2] = z;
          uvs[idx * 2] = x / 24;
          uvs[idx * 2 + 1] = z / 24;

          zoneTypes[idx] = zt;
          colors[idx * 3] = col.r;
          colors[idx * 3 + 1] = col.g;
          colors[idx * 3 + 2] = col.b;
        }
      }

      // Snap fine-grid Q13-Q16 woodland creek patch to exact coarse DEM grid lines for watertight stitching
      const cellW = (xMax - xMin) / segX;
      const cellD = (zMax - zMin) / segZ;
      const creekC0 = Math.max(0, Math.floor((-54 - xMin) / cellW));
      const creekC1 = Math.min(segX, Math.ceil((-9 - xMin) / cellW));
      const creekR0 = Math.max(0, Math.floor((-149 - zMin) / cellD));
      // Stop right at the SINK coarse cutout northern edge so fine patch meets SINK cleanly
      let sinkCutR0 = segZ;
      for (let r = 0; r < segZ; r++) {
        const z0 = zMin + (zMax - zMin) * (r / segZ);
        const z1 = zMin + (zMax - zMin) * ((r + 1) / segZ);
        if (z1 > SINK.minZ + 0.1 && z0 < SINK.maxZ - 0.1) {
          sinkCutR0 = r;
          break;
        }
      }
      const creekR1 = Math.min(sinkCutR0, Math.ceil((-78.5 - zMin) / cellD));
      const hasCreekPatch = creekSmoothPts.length >= 2 && creekC1 > creekC0 && creekR1 > creekR0;

      const extraPos = [];
      const extraUv = [];
      const extraCol = [];
      const extraZT = [];
      let nextExtraVert = cols * rows;

      for (let r = 0; r < segZ; r++) {
        const z0 = zMin + (zMax - zMin) * (r / segZ);
        const z1 = zMin + (zMax - zMin) * ((r + 1) / segZ);
        for (let c = 0; c < segX; c++) {
          const x0 = xMin + (xMax - xMin) * (c / segX);
          const x1 = xMin + (xMax - xMin) * ((c + 1) / segX);
          // Skip coarse DEM quads replaced by the fine 1m carved Q13-Q16 woodland creek terrain patch
          if (hasCreekPatch && c >= creekC0 && c < creekC1 && r >= creekR0 && r < creekR1) {
            continue;
          }
          // Handle coarse DEM quads intersecting the chamfered sunken B1 waterside basin
          if (x1 > SINK.minX + 0.1 && x0 < SINK.maxX - 0.1 && z1 > SINK.minZ + 0.1 && z0 < SINK.maxZ - 0.1) {
            // Maximum inward signed distance over [x0,x1]x[z0,z1] is at SE corner (x1,z1); min is at NW corner (x0,z0)
            const dNW = sinkChamferSignedIn(x0, z0);
            const dSE = sinkChamferSignedIn(x1, z1);
            if (dSE <= 0.1) {
              // Quad is completely outside (NW of) the chamfered SINK basin -> keep as normal DEM terrain!
            } else if (dNW >= 0.15) {
              // Quad is completely inside the sunken basin -> skip cleanly
              continue;
            } else {
              // Quad straddles the NW chamfer edge -> clip convex quad to the NW outside half-plane (signedIn <= 0.15)
              // Vertex order (x0,z0)->(x0,z1)->(x1,z1)->(x1,z0) yields +Y upward normals in Three.js XZ plane
              const a = r * cols + c;
              const b = a + 1;
              const d = a + cols;
              const e = d + 1;
              const qVerts = [
                { x: x0, z: z0, y: positions[a * 3 + 1], r: colors[a * 3], g: colors[a * 3 + 1], b: colors[a * 3 + 2], zt: zoneTypes[a] },
                { x: x0, z: z1, y: positions[d * 3 + 1], r: colors[d * 3], g: colors[d * 3 + 1], b: colors[d * 3 + 2], zt: zoneTypes[d] },
                { x: x1, z: z1, y: positions[e * 3 + 1], r: colors[e * 3], g: colors[e * 3 + 1], b: colors[e * 3 + 2], zt: zoneTypes[e] },
                { x: x1, z: z0, y: positions[b * 3 + 1], r: colors[b * 3], g: colors[b * 3 + 1], b: colors[b * 3 + 2], zt: zoneTypes[b] },
              ];
              const clipped = [];
              const clipLim = 0.15;
              for (let vi = 0; vi < qVerts.length; vi++) {
                const curV = qVerts[vi];
                const nxtV = qVerts[(vi + 1) % qVerts.length];
                const fCur = sinkChamferSignedIn(curV.x, curV.z) - clipLim;
                const fNxt = sinkChamferSignedIn(nxtV.x, nxtV.z) - clipLim;
                if (fCur <= 0) clipped.push(curV);
                if ((fCur < 0 && fNxt > 0) || (fCur > 0 && fNxt < 0)) {
                  const t = fCur / (fCur - fNxt);
                  clipped.push({
                    x: curV.x + (nxtV.x - curV.x) * t,
                    z: curV.z + (nxtV.z - curV.z) * t,
                    y: curV.y + (nxtV.y - curV.y) * t,
                    r: curV.r + (nxtV.r - curV.r) * t,
                    g: curV.g + (nxtV.g - curV.g) * t,
                    b: curV.b + (nxtV.b - curV.b) * t,
                    zt: curV.zt,
                  });
                }
              }
              if (clipped.length >= 3) {
                const baseIdx = nextExtraVert;
                for (let vi = 0; vi < clipped.length; vi++) {
                  const cv = clipped[vi];
                  extraPos.push(cv.x, cv.y, cv.z);
                  extraUv.push(cv.x / 24, cv.z / 24);
                  extraCol.push(cv.r, cv.g, cv.b);
                  extraZT.push(cv.zt);
                  nextExtraVert++;
                }
                for (let k = 1; k < clipped.length - 1; k++) {
                  indices.push(baseIdx, baseIdx + k, baseIdx + k + 1);
                }
              }
              continue;
            }
          }
          const a = r * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          indices.push(a, d, b);
          indices.push(b, d, e);
        }
      }

      let finalPos = positions;
      let finalUv = uvs;
      let finalCol = colors;
      let finalZT = zoneTypes;
      if (extraPos.length > 0) {
        const extraVerts = extraZT.length;
        finalPos = new Float32Array(positions.length + extraPos.length);
        finalPos.set(positions);
        finalPos.set(extraPos, positions.length);
        finalUv = new Float32Array(uvs.length + extraUv.length);
        finalUv.set(uvs);
        finalUv.set(extraUv, uvs.length);
        finalCol = new Float32Array(colors.length + extraCol.length);
        finalCol.set(colors);
        finalCol.set(extraCol, colors.length);
        finalZT = new Uint8Array(zoneTypes.length + extraVerts);
        finalZT.set(zoneTypes);
        finalZT.set(extraZT, zoneTypes.length);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(finalPos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(finalUv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(finalCol, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      demGeoRef = geo;
      demZoneTypes = finalZT;

      const grassTex = textures.grass.clone();
      grassTex.repeat.set(1, 1);
      grassTex.needsUpdate = true;
      grassTexRef = grassTex;
      snowTexRef = createSnowGroundTex();
      demMatRef = new THREE.MeshStandardMaterial({
        map: grassTex,
        vertexColors: true,
        roughness: 0.95,
        metalness: 0.0,
      });
      const demMesh = new THREE.Mesh(geo, demMatRef);
      demMesh.receiveShadow = true;
      root.add(demMesh);

      // Exact piecewise-linear triangle elevation of coarse demMesh at (x, z)
      const getCoarseTerrainMeshY = function (x, z) {
        const gx = Math.max(0, Math.min(segX, (x - xMin) / (xMax - xMin) * segX));
        const gz = Math.max(0, Math.min(segZ, (z - zMin) / (zMax - zMin) * segZ));
        const c = Math.max(0, Math.min(segX - 1, Math.floor(gx)));
        const r = Math.max(0, Math.min(segZ - 1, Math.floor(gz)));
        const fx = gx - c;
        const fz = gz - r;
        const a = r * cols + c;
        const ha = positions[a * 3 + 1];
        const hb = positions[(a + 1) * 3 + 1];
        const hd = positions[(a + cols) * 3 + 1];
        const he = positions[(a + cols + 1) * 3 + 1];
        if (fx + fz <= 1) {
          return ha + (hb - ha) * fx + (hd - ha) * fz;
        }
        return he + (hd - he) * (1 - fx) + (hb - he) * (1 - fz);
      };
      getTerrainMeshY = getCoarseTerrainMeshY;

      // Build watertight high-resolution (~1m) carved Q13-Q16 woodland creek terrain patch stitched to coarse DEM edges
      if (hasCreekPatch) {
        const px0 = xMin + (xMax - xMin) * (creekC0 / segX);
        const px1 = xMin + (xMax - xMin) * (creekC1 / segX);
        const pz0 = zMin + (zMax - zMin) * (creekR0 / segZ);
        const pz1 = zMin + (zMax - zMin) * (creekR1 / segZ);
        const subPerCell = 8;
        const fSegX = (creekC1 - creekC0) * subPerCell;
        const fSegZ = (creekR1 - creekR0) * subPerCell;
        const fCols = fSegX + 1;
        const fRows = fSegZ + 1;
        const fPos = new Float32Array(fCols * fRows * 3);
        const fUv = new Float32Array(fCols * fRows * 2);
        const fCol = new Float32Array(fCols * fRows * 3);
        const fZT = new Uint8Array(fCols * fRows);
        const fIdx = [];
        const creekDepth = Math.abs(typeof data.creek.bedY === 'number' ? data.creek.bedY : -0.78);

        for (let r = 0; r < fRows; r++) {
          const z = pz0 + (pz1 - pz0) * (r / fSegZ);
          for (let c = 0; c < fCols; c++) {
            const x = px0 + (px1 - px0) * (c / fSegX);
            const idx = r * fCols + c;
            // Start from exact coarse DEM mesh surface so outer boundary stitches with 0.000m seam!
            let y = getCoarseTerrainMeshY(x, z);
            let zt = 2; // Lush woodland park grass green
            const isOuterEdge = (c === 0 || c === fSegX || r === 0);
            if (!isOuterEdge) {
              // Find closest station on smoothed creek centerline
              let bestD2 = Infinity;
              let bestHw = 2.6;
              let bestU = 0;
              for (let s = 0; s < creekSmoothPts.length - 1; s++) {
                const a = creekSmoothPts[s], b = creekSmoothPts[s + 1];
                const dx = b.x - a.x, dz = b.z - a.z;
                const l2 = dx * dx + dz * dz;
                let t = l2 < 1e-9 ? 0 : ((x - a.x) * dx + (z - a.z) * dz) / l2;
                if (t < 0) t = 0; else if (t > 1) t = 1;
                const ex = x - (a.x + dx * t);
                const ez = z - (a.z + dz * t);
                const d2 = ex * ex + ez * ez;
                if (d2 < bestD2) {
                  bestD2 = d2;
                  bestHw = (a.w + (b.w - a.w) * t) * 0.5;
                  bestU = a.u + (b.u - a.u) * t;
                }
              }
              const dist = Math.sqrt(bestD2);
              const innerR = bestHw * 0.72;
              const outerR = bestHw * 1.42;
              // Gently taper out at the northern spring tip (u -> 1)
              const headFade = bestU > 0.94 ? Math.max(0, 1 - (bestU - 0.94) / 0.06) : 1.0;
              if (dist < outerR) {
                let carve = 1.0;
                if (dist > innerR) {
                  const u = (dist - innerR) / (outerR - innerR);
                  carve = 1.0 - (u * u * (3 - 2 * u));
                }
                y -= creekDepth * carve * headFade;
              }
              // Smoothly notch the southern cascade throat (x in [-18.2..-11.2], z approaching -78.5)
              if (z > -81.5 && x >= -19.2 && x <= -10.2) {
                const cxDist = Math.abs(x - (-14.7));
                const throatFade = cxDist < 2.8 ? 1.0 : Math.max(0, 1 - (cxDist - 2.8) / 1.7);
                const targetY = -creekDepth * throatFade;
                if (targetY < y) y = targetY;
              }
            } else {
              // Match coarse parcel/park zone color right on the outer boundary
              const inPark = (data.parks || []).some((pk) => collision.pointInPolygon(x, z, pk.polygon));
              zt = inPark ? 2 : 1;
            }

            fPos[idx * 3] = x;
            fPos[idx * 3 + 1] = y;
            fPos[idx * 3 + 2] = z;
            fUv[idx * 2] = x / 24;
            fUv[idx * 2 + 1] = z / 24;
            fZT[idx] = zt;
            const col = zt === 2 ? colPark : colParcel;
            fCol[idx * 3] = col.r;
            fCol[idx * 3 + 1] = col.g;
            fCol[idx * 3 + 2] = col.b;
          }
        }
        for (let r = 0; r < fSegZ; r++) {
          for (let c = 0; c < fSegX; c++) {
            const a = r * fCols + c;
            const b = a + 1;
            const d = a + fCols;
            const e = d + 1;
            fIdx.push(a, d, b);
            fIdx.push(b, d, e);
          }
        }
        const fGeo = new THREE.BufferGeometry();
        fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
        fGeo.setAttribute('uv', new THREE.BufferAttribute(fUv, 2));
        fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
        fGeo.setIndex(fIdx);
        fGeo.computeVertexNormals();
        creekTerrainGeoRef = fGeo;
        creekTerrainZoneTypes = fZT;
        const creekTerrainMesh = new THREE.Mesh(fGeo, demMatRef);
        creekTerrainMesh.receiveShadow = true;
        root.add(creekTerrainMesh);

        // Sync exact carved fine-grid creek terrain triangle elevation into terrainHeightProvider
        getTerrainMeshY = function (x, z) {
          if (x >= px0 - 1e-4 && x <= px1 + 1e-4 && z >= pz0 - 1e-4 && z <= pz1 + 1e-4) {
            const gx = Math.max(0, Math.min(fSegX, (x - px0) / (px1 - px0) * fSegX));
            const gz = Math.max(0, Math.min(fSegZ, (z - pz0) / (pz1 - pz0) * fSegZ));
            const c = Math.max(0, Math.min(fSegX - 1, Math.floor(gx)));
            const r = Math.max(0, Math.min(fSegZ - 1, Math.floor(gz)));
            const fx = gx - c;
            const fz = gz - r;
            const a = r * fCols + c;
            const ha = fPos[a * 3 + 1];
            const hb = fPos[(a + 1) * 3 + 1];
            const hd = fPos[(a + fCols) * 3 + 1];
            const he = fPos[(a + fCols + 1) * 3 + 1];
            if (fx + fz <= 1) {
              return ha + (hb - ha) * fx + (hd - ha) * fz;
            }
            return he + (hd - he) * (1 - fx) + (hb - he) * (1 - fz);
          }
          return getCoarseTerrainMeshY(x, z);
        };
      }

      if (collision && collision.setTerrainHeightProvider) {
        collision.setTerrainHeightProvider(getTerrainMeshY);
      }

      // Distant horizon skirt around the DEM patch so the world blends into fog seamlessly
      const skirtShape = new THREE.Shape();
      skirtShape.moveTo(-1650, -1650);
      skirtShape.lineTo(1650, -1650);
      skirtShape.lineTo(1650, 1650);
      skirtShape.lineTo(-1650, 1650);
      skirtShape.closePath();
      const innerHole = new THREE.Path();
      innerHole.moveTo(xMin, -zMax);
      innerHole.lineTo(xMax, -zMax);
      innerHole.lineTo(xMax, -zMin);
      innerHole.lineTo(xMin, -zMin);
      innerHole.closePath();
      skirtShape.holes.push(innerHole);
      const skirtGeo = new THREE.ShapeGeometry(skirtShape);
      skirtGeo.rotateX(-Math.PI / 2);
      const sUv = skirtGeo.attributes.uv;
      for (let i = 0; i < sUv.count; i++) sUv.setXY(i, sUv.getX(i) / 36, sUv.getY(i) / 36);
      skirtMatRef = new THREE.MeshStandardMaterial({ map: grassTex, color: 0x9ab087, roughness: 0.96 });
      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMatRef);
      skirtMesh.position.y = -0.15;
      root.add(skirtMesh);
    })();

    // Shrunk road-aligned 1F granite rim collar framing the sunken basin:
    // North edge pulled back from z=-101.5 to z=-80.2/-81.5 AND opened cleanly at x=[-18.2..-11.2] for the Q13-Q16 creek cascade!
    const plazaTex = textures.plaza.clone();
    plazaTex.repeat.set(1, 1);
    plazaTex.needsUpdate = true;
    const plazaStoneMat = new THREE.MeshStandardMaterial({
      map: plazaTex,
      color: 0xd4d0c7,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -0.5,
      polygonOffsetUnits: -1,
    });
    const cascadeOpenMinX = (data.creek && data.creek.cascade) ? data.creek.cascade.openingMinX : -18.2;
    const cascadeOpenMaxX = (data.creek && data.creek.cascade) ? data.creek.cascade.openingMaxX : -11.2;
    // Exact north rim mouth corners aligned 1:1 with SINK_RAIL_0 (-17.30) & SINK_RAIL_1 (-11.65)
    const cascadeWallMinX = Math.max(cascadeOpenMinX, -17.30);
    const cascadeWallMaxX = Math.min(cascadeOpenMaxX, -11.65);
    // Single simply-connected C-shaped rim collar (leaves the cascade mouth open and chamfers NW away from Q16/R38/R89!)
    const rimPlazaCShape = [
      [cascadeOpenMaxX, -81.6], [14.0, -81.6], [14.0, -18.5],
      [76.22, -17.5], [76.22, -7.11], [39.03, -9.55], [30.53, -8.2],
      [-5.65, -12.39], [-12.5, -5.68], [-21.88, -4.1], [-32.58, -7.04],
      [-45.96, -8.59], [-59.35, -14.39], [-68.5, -15.6],
      [-68.5, -45.66], [-42.86, -80.2], [cascadeOpenMinX, -80.2],
      [cascadeWallMinX, SINK.minZ], [SINK.nwNorthX, SINK.minZ],
      [SINK.minX, SINK.nwWestZ], [SINK.minX, SINK.maxZ],
      [SINK.maxX, SINK.maxZ], [SINK.maxX, SINK.minZ], [cascadeWallMaxX, SINK.minZ],
    ];
    const rimPlazaShape = makeShapeFromXZ(rimPlazaCShape);
    const rimPlazaGeo = new THREE.ExtrudeGeometry(rimPlazaShape, { depth: 0.16, bevelEnabled: false });
    rimPlazaGeo.rotateX(-Math.PI / 2);
    const rpUv = rimPlazaGeo.attributes.uv;
    for (let i = 0; i < rpUv.count; i++) {
      rpUv.setXY(i, rpUv.getX(i) / 6.5, rpUv.getY(i) / 6.5);
    }
    const rimPlazaMesh = new THREE.Mesh(rimPlazaGeo, plazaStoneMat);
    rimPlazaMesh.position.y = -0.10;
    rimPlazaMesh.receiveShadow = true;
    root.add(rimPlazaMesh);

    // Sunken B1 Waterside Plaza Floor (y = -2.2m, chamfered to match SINK) + Granite Retaining Walls on North / NW / West / South sides
    const sinkFloorPoly = [
      [SINK.minX - 0.3, SINK.maxZ + 0.3],
      [SINK.maxX + 0.3, SINK.maxZ + 0.3],
      [SINK.maxX + 0.3, SINK.minZ - 0.3],
      [SINK.nwNorthX - 0.15, SINK.minZ - 0.3],
      [SINK.minX - 0.3, SINK.nwWestZ - 0.15],
    ];
    const sinkFloorGeo = new THREE.ExtrudeGeometry(makeShapeFromXZ(sinkFloorPoly), { depth: 0.2, bevelEnabled: false });
    sinkFloorGeo.rotateX(-Math.PI / 2);
    const sfUv = sinkFloorGeo.attributes.uv;
    for (let i = 0; i < sfUv.count; i++) {
      sfUv.setXY(i, sfUv.getX(i) / 6.5, sfUv.getY(i) / 6.5);
    }
    const sinkFloorMat = plazaStoneMat.clone();
    sinkFloorMat.map = textures.plaza.clone();
    sinkFloorMat.map.repeat.set(1, 1);
    sinkFloorMat.map.needsUpdate = true;
    const sinkFloor = new THREE.Mesh(sinkFloorGeo, sinkFloorMat);
    sinkFloor.position.y = SINK_Y - 0.2;
    sinkFloor.receiveShadow = true;
    root.add(sinkFloor);

    const retWallMat = new THREE.MeshStandardMaterial({ color: 0xb0aba1, roughness: 0.84 });
    const retCapMat = new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.78 });
    function addRetainingWall(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 2.35, 0.45), retWallMat);
      wall.position.set((x1 + x2) * 0.5, SINK_Y * 0.5 - 0.06, (z1 + z2) * 0.5);
      wall.rotation.y = -Math.atan2(dz, dx);
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.12, 0.65), retCapMat);
      cap.position.set((x1 + x2) * 0.5, 0.06, (z1 + z2) * 0.5);
      cap.rotation.y = -Math.atan2(dz, dx);
      cap.receiveShadow = true;
      root.add(cap);
    }
    // Retaining walls with clean openings for:
    // 1) Q13-Q16 Creek Rock Cascade (x = -17.30..-11.65, synced 1:1 with glass railings & creek bank)
    // 2) North entry grand stairs (x = -8.5..5.5)
    // 3) South B1->1F exit stairs (x = 2.2..12.5)
    addRetainingWall(SINK.nwNorthX, SINK.minZ, cascadeWallMinX, SINK.minZ);
    addRetainingWall(cascadeWallMaxX, SINK.minZ, -8.5, SINK.minZ);
    addRetainingWall(5.5, SINK.minZ, 13.45, SINK.minZ);
    addRetainingWall(SINK.minX, SINK.nwWestZ, SINK.nwNorthX, SINK.minZ);
    addRetainingWall(SINK.minX, SINK.nwWestZ, SINK.minX, SINK.maxZ);
    addRetainingWall(SINK.minX, SINK.maxZ, 2.2, SINK.maxZ);

    function isInsidePondPlaza(x, z, pad) {
      const m = pad || 0;
      return x >= -70 - m && x <= 16 + m && z >= -82 - m && z <= -12 + m
        && sinkChamferSignedIn(x, z) >= -(2.6 + m);
    }

    // ---------------------------------------------------------
    // 3. Central Landscape Pond (way/433824146) seated inside Sunken B1 Basin (y = -2.2m)
    // ---------------------------------------------------------
    const waterNormal = textures.waterNormal;
    const fountainParts = { centerJet: null, arcs: [], rings: [] };
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d5d7a,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      transparent: true,
      opacity: 0.86,
    });

    if (data.water && data.water.outer) {
      const pondGroup = new THREE.Group();
      pondGroup.position.y = SINK_Y;

      // Hollow stone coping rim
      const rimShape = makeShapeFromXZ(data.water.outer);
      const holePath = new THREE.Path();
      const innerPts = data.water.inner;
      for (let i = 0; i < innerPts.length; i++) {
        const p = innerPts[i];
        if (i === 0) holePath.moveTo(p[0], -p[1]);
        else holePath.lineTo(p[0], -p[1]);
      }
      holePath.closePath();
      rimShape.holes.push(holePath);

      const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.38, bevelEnabled: false });
      rimGeo.rotateX(-Math.PI / 2);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xbfb9ae, roughness: 0.84 });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = -0.02;
      rim.receiveShadow = true;
      rim.castShadow = true;
      pondGroup.add(rim);

      // Deep dark blue-teal pond bed
      const bedGeo = new THREE.ShapeGeometry(makeShapeFromXZ(data.water.inner));
      bedGeo.rotateX(-Math.PI / 2);
      const bed = new THREE.Mesh(bedGeo, new THREE.MeshStandardMaterial({ color: 0x102c3a, roughness: 0.96 }));
      bed.position.y = 0.08;
      pondGroup.add(bed);

      // Animated shimmering water surface recessed slightly inside the stone lip
      const wGeo = new THREE.ShapeGeometry(makeShapeFromXZ(data.water.inner));
      wGeo.rotateX(-Math.PI / 2);
      const waterMesh = new THREE.Mesh(wGeo, waterMat);
      waterMesh.position.y = 0.28;
      waterMesh.receiveShadow = true;
      pondGroup.add(waterMesh);

      // Decorative stone fountain base + animated multi-jet water fountain & ripple rings
      const wc = data.water.center;
      const jetBase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.35, 0.58, 20), rimMat);
      jetBase.position.set(wc[0], 0.34, wc[1]);
      pondGroup.add(jetBase);

      const sprayGroup = new THREE.Group();
      const sprayMat = new THREE.MeshStandardMaterial({
        color: 0xe8f6ff,
        emissive: new THREE.Color(0x9bd4f5),
        emissiveIntensity: 0.18,
        roughness: 0.15,
        transparent: true,
        opacity: 0.72,
      });
      const centerJet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, 3.8, 12, 1, true), sprayMat);
      centerJet.position.set(wc[0], 2.45, wc[1]);
      sprayGroup.add(centerJet);
      fountainParts.centerJet = centerJet;
      fountainParts.sprayGroup = sprayGroup;

      fountainParts.arcs = [];
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(wc[0] + Math.cos(ang) * 0.7, 0.65, wc[1] + Math.sin(ang) * 0.7),
          new THREE.Vector3(wc[0] + Math.cos(ang) * 2.5, 3.1, wc[1] + Math.sin(ang) * 2.5),
          new THREE.Vector3(wc[0] + Math.cos(ang) * 4.4, 0.28, wc[1] + Math.sin(ang) * 4.4)
        );
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.08, 6, false), sprayMat);
        sprayGroup.add(tube);
        fountainParts.arcs.push(tube);
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xeaf7ff,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
      fountainParts.rings = [];
      for (let r = 0; r < 3; r++) {
        const rg = new THREE.RingGeometry(0.9, 1.08, 32);
        rg.rotateX(-Math.PI / 2);
        const rm = new THREE.Mesh(rg, ringMat.clone());
        rm.position.set(wc[0], 0.305, wc[1]);
        sprayGroup.add(rm);
        fountainParts.rings.push({ mesh: rm, phase: r / 3 });
      }
      pondGroup.add(sprayGroup);
      root.add(pondGroup);
    }

    // ---------------------------------------------------------
    // 4. Real OSM Roads & Footways (Graph-Colored Layered Base + DEM-Draped End Caps + Intersection-Masked Markings)
    // ---------------------------------------------------------
    // Support height strictly clears BOTH the rendered DEM triangles AND shrunk sunken-rim plaza (zero grass/plaza bleed!)
    function getRoadSupportY(x, z) {
      let y = Math.max(getDem(x, z), getTerrainMeshY(x, z));
      if (x >= -69.5 && x <= 77.0 && z >= -82.0 && z <= -3.5 && sinkChamferSignedIn(x, z) >= -2.5) {
        if (y < 0.06) y = 0.06;
      }
      return y;
    }

    // Effective visual width (tunes closely spaced split dual carriageways like 稻香湖路 / 东埠头路 so lanes never smother each other)
    function getEffectiveRoadWidth(r) {
      if (r.type === 'arterial') {
        if (r.highway === 'secondary_link') return 6.5;
        if (r.name === '稻香湖路' || r.name === '东埠头路' || r.name === '双坡路') return 8.4;
        if (r.name === '跃进路') return 9.6;
        return Math.min(r.width, 12.4);
      }
      if (r.type === 'street') {
        if (r.name === '稻香湖路辅路') return 7.2;
        return Math.min(r.width, 9.0);
      }
      return r.width;
    }

    // Skip rendering flat road ribbons across the sunken pedestrian waterside basin (e.g. R27 middle segment)
    function clipOutOfSunken(pts) {
      const segs = [];
      let cur = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const inSink = isInsideSink(p[0], p[1], 1.5);
        if (!inSink) {
          cur.push(p);
        } else {
          if (cur.length >= 2) segs.push(cur);
          cur = [];
        }
      }
      if (cur.length >= 2) segs.push(cur);
      return segs;
    }

    // 4A. Prepare smoothed, subdivided, closed-loop & lollipop-split road instances
    const preparedRoads = [];
    (data.roads || []).forEach((r) => {
      if (r.id === 'R27') return;
      const effW = getEffectiveRoadWidth(r);
      const halfW = effW * 0.5;
      const isVehicle = r.type !== 'footway';
      const maxSegLen = isVehicle ? 4.0 : 3.5;
      const clipped = clipOutOfSunken(r.points);
      clipped.forEach((rawSeg) => {
        const pieces = splitAndCleanPolyline(rawSeg);
        pieces.forEach((piece) => {
          const smoothPts = smoothAndSubdividePolyline(piece.points, piece.closed, effW, maxSegLen);
          if (smoothPts.length < (piece.closed ? 3 : 2)) return;
          const frames = computeRoadFrames(smoothPts, piece.closed, halfW);
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let i = 0; i < frames.length; i++) {
            const f = frames[i];
            if (f.x < minX) minX = f.x; if (f.x > maxX) maxX = f.x;
            if (f.z < minZ) minZ = f.z; if (f.z > maxZ) maxZ = f.z;
          }
          preparedRoads.push({
            idx: preparedRoads.length,
            id: r.id,
            name: r.name || '',
            highway: r.highway || '',
            type: r.type || 'campus_ring',
            isVehicle,
            width: effW,
            halfW,
            closed: piece.closed,
            frames,
            bbox: { minX, maxX, minZ, maxZ },
            colorIdx: 0,
            yOffset: 0.1,
          });
        });
      });
    });

    // 4B. Welsh-Powell graph coloring per road type so NO two overlapping same-type roads EVER share a depth layer!
    const roadTypeOrder = ['footway', 'campus_ring', 'campus_road', 'street', 'arterial'];
    const typeDepthCfg = {
      footway:     { yBase: 0.086, yStep: 0.003, factor: -1.0, unitsBase: -4,  unitsStep: -2, crossSegs: 2, uvScale: 0.22 },
      campus_ring: { yBase: 0.106, yStep: 0.003, factor: -1.5, unitsBase: -10, unitsStep: -2, crossSegs: 2, uvScale: 0.14 },
      campus_road: { yBase: 0.126, yStep: 0.003, factor: -1.5, unitsBase: -20, unitsStep: -2, crossSegs: 2, uvScale: 0.14 },
      street:      { yBase: 0.146, yStep: 0.003, factor: -2.0, unitsBase: -30, unitsStep: -2, crossSegs: 4, uvScale: 0.13 },
      arterial:    { yBase: 0.168, yStep: 0.003, factor: -2.0, unitsBase: -42, unitsStep: -2, crossSegs: 4, uvScale: 0.13 },
    };

    const byRoadType = {};
    roadTypeOrder.forEach((t) => { byRoadType[t] = []; });
    preparedRoads.forEach((pr) => {
      (byRoadType[pr.type] || byRoadType.campus_ring).push(pr);
    });

    roadTypeOrder.forEach((type) => {
      const list = byRoadType[type];
      const n = list.length;
      const adj = list.map(() => []);
      for (let i = 0; i < n; i++) {
        const a = list[i];
        const aSegs = a.closed ? a.frames.length : a.frames.length - 1;
        for (let j = i + 1; j < n; j++) {
          const b = list[j];
          const thr = (a.halfW + b.halfW) * 1.08 + 1.0;
          if (a.bbox.maxX + thr < b.bbox.minX || b.bbox.maxX + thr < a.bbox.minX
            || a.bbox.maxZ + thr < b.bbox.minZ || b.bbox.maxZ + thr < a.bbox.minZ) {
            continue;
          }
          const thrSq = thr * thr;
          const bSegs = b.closed ? b.frames.length : b.frames.length - 1;
          let hit = false;
          for (let p = 0; p < aSegs && !hit; p++) {
            const a0 = a.frames[p], a1 = a.frames[(p + 1) % a.frames.length];
            for (let q = 0; q < bSegs && !hit; q++) {
              const b0 = b.frames[q], b1 = b.frames[(q + 1) % b.frames.length];
              if (segToSegDistSq(a0.x, a0.z, a1.x, a1.z, b0.x, b0.z, b1.x, b1.z) < thrSq) {
                hit = true;
              }
            }
          }
          if (hit) {
            adj[i].push(j);
            adj[j].push(i);
          }
        }
      }
      const order = list.map((_, i) => i).sort((x, y) => adj[y].length - adj[x].length);
      const colors = new Array(n).fill(-1);
      for (let oi = 0; oi < order.length; oi++) {
        const u = order[oi];
        const used = {};
        for (let k = 0; k < adj[u].length; k++) {
          const c = colors[adj[u][k]];
          if (c >= 0) used[c] = true;
        }
        let c = 0;
        while (used[c]) c++;
        colors[u] = c;
        list[u].colorIdx = c;
      }
    });

    // 4C. Build batched road base surface meshes (world-space XZ UVs -> invisible seamless asphalt intersections!)
    const footwayTex = textures.plaza.clone();
    footwayTex.repeat.set(1, 1);
    footwayTex.needsUpdate = true;

    const baseStyleMap = {
      arterial:    { map: textures.asphaltArterial, color: 0xffffff, roughness: 0.88, metalness: 0.04 },
      street:      { map: textures.asphaltStreet,   color: 0xffffff, roughness: 0.88, metalness: 0.04 },
      campus_road: { map: textures.asphaltCampusRoad, color: 0xffffff, roughness: 0.90, metalness: 0.02 },
      campus_ring: { map: textures.asphaltCampusRing, color: 0xffffff, roughness: 0.90, metalness: 0.02 },
      footway:     { map: footwayTex, color: 0xe0dbd2, roughness: 0.88, metalness: 0.01 },
    };

    roadTypeOrder.forEach((type) => {
      const list = byRoadType[type];
      if (!list.length) return;
      const cfg = typeDepthCfg[type];
      const batchesByColor = {};
      list.forEach((pr) => {
        const c = pr.colorIdx;
        pr.yOffset = cfg.yBase + c * cfg.yStep;
        if (!batchesByColor[c]) batchesByColor[c] = { pos: [], uv: [], idx: [] };
        appendRoadToBatch(batchesByColor[c], pr.frames, pr.closed, pr.halfW, pr.yOffset, getRoadSupportY, cfg.crossSegs, cfg.uvScale);
      });
      const st = baseStyleMap[type];
      Object.keys(batchesByColor).forEach((ck) => {
        const c = Number(ck);
        const mat = new THREE.MeshStandardMaterial({
          map: st.map,
          color: st.color,
          roughness: st.roughness,
          metalness: st.metalness,
          polygonOffset: true,
          polygonOffsetFactor: cfg.factor,
          polygonOffsetUnits: cfg.unitsBase + c * cfg.unitsStep,
        });
        const mesh = buildBatchMesh(batchesByColor[ck], mat, true);
        if (mesh) root.add(mesh);
      });
    });

    // 4C-2. Fast spatial-grid + bbox road-surface height provider for collision system
    const ROAD_SURF_CELL = 24.0;
    const roadSurfGrid = new Map();
    const roadSurfBounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    preparedRoads.forEach((pr) => {
      const n = pr.frames.length;
      const segCount = pr.closed ? n : n - 1;
      const pad = pr.halfW + 0.15;
      const halfWSq = pr.halfW * pr.halfW;
      const bbMinX = pr.bbox.minX - pad;
      const bbMaxX = pr.bbox.maxX + pad;
      const bbMinZ = pr.bbox.minZ - pad;
      const bbMaxZ = pr.bbox.maxZ + pad;
      if (bbMinX < roadSurfBounds.minX) roadSurfBounds.minX = bbMinX;
      if (bbMaxX > roadSurfBounds.maxX) roadSurfBounds.maxX = bbMaxX;
      if (bbMinZ < roadSurfBounds.minZ) roadSurfBounds.minZ = bbMinZ;
      if (bbMaxZ > roadSurfBounds.maxZ) roadSurfBounds.maxZ = bbMaxZ;

      for (let i = 0; i < segCount; i++) {
        const a = pr.frames[i];
        const b = pr.frames[(i + 1) % n];
        const sMinX = (a.x < b.x ? a.x : b.x) - pad;
        const sMaxX = (a.x > b.x ? a.x : b.x) + pad;
        const sMinZ = (a.z < b.z ? a.z : b.z) - pad;
        const sMaxZ = (a.z > b.z ? a.z : b.z) + pad;
        const seg = {
          ax: a.x, az: a.z, bx: b.x, bz: b.z,
          minX: sMinX, maxX: sMaxX, minZ: sMinZ, maxZ: sMaxZ,
          halfWSq,
          yOffset: pr.yOffset,
        };
        const c0 = Math.floor(sMinX / ROAD_SURF_CELL);
        const c1 = Math.floor(sMaxX / ROAD_SURF_CELL);
        const r0 = Math.floor(sMinZ / ROAD_SURF_CELL);
        const r1 = Math.floor(sMaxZ / ROAD_SURF_CELL);
        for (let gx = c0; gx <= c1; gx++) {
          for (let gz = r0; gz <= r1; gz++) {
            const key = (gx + 4096) * 8192 + (gz + 4096);
            let arr = roadSurfGrid.get(key);
            if (!arr) { arr = []; roadSurfGrid.set(key, arr); }
            arr.push(seg);
          }
        }
      }
    });
    roadSurfGrid.forEach((arr) => {
      arr.sort((a, b) => b.yOffset - a.yOffset);
    });

    function getRoadSurfaceY(x, z) {
      if (x < roadSurfBounds.minX || x > roadSurfBounds.maxX || z < roadSurfBounds.minZ || z > roadSurfBounds.maxZ) {
        return null;
      }
      const gx = Math.floor(x / ROAD_SURF_CELL);
      const gz = Math.floor(z / ROAD_SURF_CELL);
      const arr = roadSurfGrid.get((gx + 4096) * 8192 + (gz + 4096));
      if (!arr) return null;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        if (pointToSegDistSq(x, z, s.ax, s.az, s.bx, s.bz) <= s.halfWSq) {
          return getRoadSupportY(x, z) + s.yOffset;
        }
      }
      return null;
    }
    if (collision && collision.setRoadSurfaceProvider) {
      collision.setRoadSurfaceProvider(getRoadSurfaceY);
    }

    // 4D. Spatial hash index of all vehicle road segments for fast intersection masking of curbs & lane lines
    const GRID_CELL = 24.0;
    const roadGrid = new Map();
    preparedRoads.forEach((pr) => {
      if (!pr.isVehicle) return;
      const n = pr.frames.length;
      const segCount = pr.closed ? n : n - 1;
      for (let i = 0; i < segCount; i++) {
        const a = pr.frames[i], b = pr.frames[(i + 1) % n];
        const sdx = b.x - a.x, sdz = b.z - a.z;
        const sl = Math.hypot(sdx, sdz) || 1;
        const seg = {
          roadIdx: pr.idx,
          segIdx: i,
          closed: pr.closed,
          segCount,
          halfW: pr.halfW,
          ax: a.x, az: a.z, bx: b.x, bz: b.z,
          ux: sdx / sl, uz: sdz / sl,
        };
        const pad = pr.halfW + 2.5;
        const c0 = Math.floor((Math.min(a.x, b.x) - pad) / GRID_CELL);
        const c1 = Math.floor((Math.max(a.x, b.x) + pad) / GRID_CELL);
        const r0 = Math.floor((Math.min(a.z, b.z) - pad) / GRID_CELL);
        const r1 = Math.floor((Math.max(a.z, b.z) + pad) / GRID_CELL);
        for (let gx = c0; gx <= c1; gx++) {
          for (let gz = r0; gz <= r1; gz++) {
            const key = gx + ',' + gz;
            let arr = roadGrid.get(key);
            if (!arr) { arr = []; roadGrid.set(key, arr); }
            arr.push(seg);
          }
        }
      }
    });

    function isCoveredByOtherVehicleRoad(x, z, pr, segIdx, dirX, dirZ, parallelMargin, crossMargin) {
      const gx = Math.floor(x / GRID_CELL);
      const gz = Math.floor(z / GRID_CELL);
      const arr = roadGrid.get(gx + ',' + gz);
      if (!arr) return false;
      const nSeg = pr.closed ? pr.frames.length : pr.frames.length - 1;
      for (let k = 0; k < arr.length; k++) {
        const s = arr[k];
        if (s.roadIdx === pr.idx) {
          let diff = Math.abs(s.segIdx - segIdx);
          if (pr.closed) diff = Math.min(diff, nSeg - diff);
          if (diff <= 3) continue;
        }
        const dot = Math.abs(dirX * s.ux + dirZ * s.uz);
        const margin = dot > 0.85 ? parallelMargin : crossMargin;
        const lim = s.halfW + margin;
        if (lim <= 0) continue;
        if (pointToSegDistSq(x, z, s.ax, s.az, s.bx, s.bz) < lim * lim) {
          return true;
        }
      }
      return false;
    }

    // 4E. Generate clean batched, intersection-masked curbs, shoulder stripes & lane centerlines (ZERO stray lines!)
    const curbBatch = { pos: [], idx: [] };
    const whiteEdgeBatch = { pos: [], idx: [] };
    const yellowLineBatch = { pos: [], idx: [] };
    const whiteDashBatch = { pos: [], idx: [] };

    function emitDashedLine(batch, pr, segIdx, ax, az, bx, bz, d0, d1, halfW, yLift, dashLen, gapLen, ux, uz) {
      const period = dashLen + gapLen;
      const segLen = d1 - d0;
      if (segLen < 0.05) return;
      const kStart = Math.floor(d0 / period);
      const kEnd = Math.ceil(d1 / period);
      for (let k = kStart; k <= kEnd; k++) {
        const dashA = Math.max(d0, k * period);
        const dashB = Math.min(d1, k * period + dashLen);
        if (dashB - dashA < 0.05) continue;
        const t0 = (dashA - d0) / segLen;
        const t1 = (dashB - d0) / segLen;
        const p0x = ax + (bx - ax) * t0, p0z = az + (bz - az) * t0;
        const p1x = ax + (bx - ax) * t1, p1z = az + (bz - az) * t1;
        const mx = (p0x + p1x) * 0.5, mz = (p0z + p1z) * 0.5;
        if (!isCoveredByOtherVehicleRoad(mx, mz, pr, segIdx, ux, uz, -0.15, 1.35)
          && !isCoveredByOtherVehicleRoad(p0x, p0z, pr, segIdx, ux, uz, -0.15, 0.9)
          && !isCoveredByOtherVehicleRoad(p1x, p1z, pr, segIdx, ux, uz, -0.15, 0.9)) {
          appendStripQuad(batch, p0x, p0z, p1x, p1z, halfW, yLift, getRoadSupportY);
        }
      }
    }

    preparedRoads.forEach((pr) => {
      if (!pr.isVehicle) return;
      const n = pr.frames.length;
      const segCount = pr.closed ? n : n - 1;
      const isArterial = pr.type === 'arterial';
      const isStreet = pr.type === 'street';
      const isCampusRoad = pr.type === 'campus_road';
      const isDualOneWayArterial = isArterial && pr.width < 11.0;
      const isFrontageStreet = isStreet && pr.name === '稻香湖路辅路';

      const curbW = isArterial ? 0.30 : (isStreet ? 0.26 : 0.18);
      const curbInset = curbW * 0.5;
      const edgeLineInset = isArterial ? 0.52 : (isStreet ? 0.44 : 0.30);
      const edgeLineW = isArterial ? 0.15 : (isStreet ? 0.13 : 0.11);
      const hasEdgeLine = isArterial || isStreet || isCampusRoad;
      const curbY = pr.yOffset + 0.004;
      const markY = pr.yOffset + 0.008;

      for (let i = 0; i < segCount; i++) {
        const fA = pr.frames[i];
        const fB = pr.frames[(i + 1) % n];
        const sdx = fB.x - fA.x, sdz = fB.z - fA.z;
        const sLen = Math.hypot(sdx, sdz);
        if (sLen < 0.08) continue;
        const ux = sdx / sLen, uz = sdz / sLen;
        const d0 = fA.dist;
        const d1 = (i === n - 1 && pr.closed) ? (fA.dist + sLen) : fB.dist;

        // Left & Right outer curbs and shoulder stripes (automatically masked wherever another road joins/crosses!)
        for (let side = -1; side <= 1; side += 2) {
          const eAx = side < 0 ? fA.lx : fA.rx;
          const eAz = side < 0 ? fA.lz : fA.rz;
          const eBx = side < 0 ? fB.lx : fB.rx;
          const eBz = side < 0 ? fB.lz : fB.rz;

          // Pull inward along local normal from actual edge
          const inAx = -side * fA.nx, inAz = -side * fA.nz;
          const inBx = -side * fB.nx, inBz = -side * fB.nz;

          // Curb strip
          const cAx = eAx + inAx * curbInset, cAz = eAz + inAz * curbInset;
          const cBx = eBx + inBx * curbInset, cBz = eBz + inBz * curbInset;
          const cMx = (cAx + cBx) * 0.5, cMz = (cAz + cBz) * 0.5;
          if (!isCoveredByOtherVehicleRoad(cMx, cMz, pr, i, ux, uz, 0.25, 0.35)
            && !isCoveredByOtherVehicleRoad(cAx, cAz, pr, i, ux, uz, 0.15, 0.2)
            && !isCoveredByOtherVehicleRoad(cBx, cBz, pr, i, ux, uz, 0.15, 0.2)) {
            appendStripQuad(curbBatch, cAx, cAz, cBx, cBz, curbW * 0.5, curbY, getRoadSupportY);
          }

          // White shoulder edge line
          if (hasEdgeLine) {
            const wAx = eAx + inAx * edgeLineInset, wAz = eAz + inAz * edgeLineInset;
            const wBx = eBx + inBx * edgeLineInset, wBz = eBz + inBz * edgeLineInset;
            const wMx = (wAx + wBx) * 0.5, wMz = (wAz + wBz) * 0.5;
            if (!isCoveredByOtherVehicleRoad(wMx, wMz, pr, i, ux, uz, 0.35, 0.55)
              && !isCoveredByOtherVehicleRoad(wAx, wAz, pr, i, ux, uz, 0.25, 0.35)
              && !isCoveredByOtherVehicleRoad(wBx, wBz, pr, i, ux, uz, 0.25, 0.35)) {
              appendStripQuad(whiteEdgeBatch, wAx, wAz, wBx, wBz, edgeLineW * 0.5, markY, getRoadSupportY);
            }
          }
        }

        // Centerlines & lane dividers (stopped cleanly before intersections!)
        const mCx = (fA.x + fB.x) * 0.5, mCz = (fA.z + fB.z) * 0.5;
        if (isArterial && !isDualOneWayArterial) {
          // Single 2-way arterial (e.g. 温北路): double yellow center + dashed lane dividers
          if (!isCoveredByOtherVehicleRoad(mCx, mCz, pr, i, ux, uz, -0.15, 1.8)
            && !isCoveredByOtherVehicleRoad(fA.x, fA.z, pr, i, ux, uz, -0.15, 1.2)
            && !isCoveredByOtherVehicleRoad(fB.x, fB.z, pr, i, ux, uz, -0.15, 1.2)) {
            const off = 0.17;
            appendStripQuad(yellowLineBatch, fA.x - fA.nx * off, fA.z - fA.nz * off, fB.x - fB.nx * off, fB.z - fB.nz * off, 0.075, markY, getRoadSupportY);
            appendStripQuad(yellowLineBatch, fA.x + fA.nx * off, fA.z + fA.nz * off, fB.x + fB.nx * off, fB.z + fB.nz * off, 0.075, markY, getRoadSupportY);
          }
          const laneOff = pr.halfW * 0.5;
          emitDashedLine(whiteDashBatch, pr, i, fA.x - fA.nx * laneOff, fA.z - fA.nz * laneOff, fB.x - fB.nx * laneOff, fB.z - fB.nz * laneOff, d0, d1, 0.065, markY, 3.8, 5.2, ux, uz);
          emitDashedLine(whiteDashBatch, pr, i, fA.x + fA.nx * laneOff, fA.z + fA.nz * laneOff, fB.x + fB.nx * laneOff, fB.z + fB.nz * laneOff, d0, d1, 0.065, markY, 3.8, 5.2, ux, uz);
        } else if (isDualOneWayArterial || isFrontageStreet) {
          // Divided one-way arterial / frontage road: crisp white dashed lane divider down center
          emitDashedLine(whiteDashBatch, pr, i, fA.x, fA.z, fB.x, fB.z, d0, d1, 0.07, markY, 3.8, 5.2, ux, uz);
        } else if (isStreet) {
          // Named municipal street (地锦路 / 景天路 / 文松路 / 紫雀路 / 银桦路): solid yellow centerline
          if (!isCoveredByOtherVehicleRoad(mCx, mCz, pr, i, ux, uz, -0.15, 1.7)
            && !isCoveredByOtherVehicleRoad(fA.x, fA.z, pr, i, ux, uz, -0.15, 1.1)
            && !isCoveredByOtherVehicleRoad(fB.x, fB.z, pr, i, ux, uz, -0.15, 1.1)) {
            appendStripQuad(yellowLineBatch, fA.x, fA.z, fB.x, fB.z, 0.09, markY, getRoadSupportY);
          }
        } else {
          // Internal campus road & campus ring: subtle dashed white centerline
          emitDashedLine(whiteDashBatch, pr, i, fA.x, fA.z, fB.x, fB.z, d0, d1, 0.055, markY, 2.8, 4.4, ux, uz);
        }
      }
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xb6b8ba, roughness: 0.88, metalness: 0.02,
      polygonOffset: true, polygonOffsetFactor: -2.6, polygonOffsetUnits: -58,
    });
    const whiteEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xeef1f3, roughness: 0.84, metalness: 0.01,
      polygonOffset: true, polygonOffsetFactor: -3.0, polygonOffsetUnits: -62,
    });
    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xe6ba45, roughness: 0.82, metalness: 0.02,
      polygonOffset: true, polygonOffsetFactor: -3.0, polygonOffsetUnits: -62,
    });
    const whiteDashMat = new THREE.MeshStandardMaterial({
      color: 0xe4e7e9, roughness: 0.86, metalness: 0.01,
      polygonOffset: true, polygonOffsetFactor: -3.0, polygonOffsetUnits: -62,
    });

    [
      buildBatchMesh(curbBatch, curbMat, false),
      buildBatchMesh(whiteEdgeBatch, whiteEdgeMat, false),
      buildBatchMesh(yellowLineBatch, yellowLineMat, false),
      buildBatchMesh(whiteDashBatch, whiteDashMat, false),
    ].forEach((m) => { if (m) root.add(m); });

    // ---------------------------------------------------------
    // 4.5 New Satellite-Aligned Landscape, Water, Plazas, Canals, Sports & Bus Depot
    // ---------------------------------------------------------
    function getBaseLandY(x, z) {
      return Math.max(getDem(x, z), getTerrainMeshY(x, z));
    }

    // Subdivided DEM-draped polygon mesh builder (handles concave plazas/aprons/streams with 0 floating & 0 grass bleed!)
    function buildDrapedPolygonMesh(poly, yOffset, mat, uvScale, maxEdgeLen, heightFn) {
      if (!poly || poly.length < 3) return null;
      const clean = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i];
        if (i === poly.length - 1 && clean.length && Math.hypot(p[0] - clean[0][0], p[1] - clean[0][1]) < 1e-3) continue;
        if (!clean.length || Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1]) > 1e-3) {
          clean.push([p[0], p[1]]);
        }
      }
      if (clean.length < 3) return null;
      const shape = makeShapeFromXZ(clean);
      const rawGeo = new THREE.ShapeGeometry(shape);
      const rawPos = rawGeo.attributes.position;
      const rawIdx = rawGeo.index;
      let tris = [];
      const readPt = (vi) => [rawPos.getX(vi), -rawPos.getY(vi)];
      if (rawIdx) {
        for (let i = 0; i < rawIdx.count; i += 3) {
          tris.push([readPt(rawIdx.getX(i)), readPt(rawIdx.getX(i + 1)), readPt(rawIdx.getX(i + 2))]);
        }
      } else {
        for (let i = 0; i < rawPos.count; i += 3) {
          tris.push([readPt(i), readPt(i + 1), readPt(i + 2)]);
        }
      }
      rawGeo.dispose();

      const limSq = (maxEdgeLen || 5.0) * (maxEdgeLen || 5.0);
      for (let pass = 0; pass < 4 && tris.length < 3600; pass++) {
        const nextTris = [];
        let splitAny = false;
        for (let i = 0; i < tris.length; i++) {
          const [a, b, c] = tris[i];
          const dAB = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
          const dBC = (c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2;
          const dCA = (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2;
          if (Math.max(dAB, dBC, dCA) > limSq) {
            const mAB = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
            const mBC = [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5];
            const mCA = [(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5];
            nextTris.push([a, mAB, mCA], [mAB, b, mBC], [mCA, mBC, c], [mAB, mBC, mCA]);
            splitAny = true;
          } else {
            nextTris.push(tris[i]);
          }
        }
        tris = nextTris;
        if (!splitAny) break;
      }

      const pos = new Float32Array(tris.length * 9);
      const uv = new Float32Array(tris.length * 6);
      const hSampler = heightFn || getBaseLandY;
      const uSc = uvScale || 0.16;
      for (let i = 0; i < tris.length; i++) {
        let [a, b, c] = tris[i];
        // Guarantee upward (+Y) normal in Three.js XZ right-handed coords: (bz-az)*(cx-ax) - (bx-ax)*(cz-az) > 0
        const crossY = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
        if (crossY < 0) { const tmp = b; b = c; c = tmp; }
        const pts3 = [a, b, c];
        for (let k = 0; k < 3; k++) {
          const px = pts3[k][0], pz = pts3[k][1];
          const py = hSampler(px, pz) + yOffset;
          pos[i * 9 + k * 3] = px;
          pos[i * 9 + k * 3 + 1] = py;
          pos[i * 9 + k * 3 + 2] = pz;
          uv[i * 6 + k * 2] = px * uSc;
          uv[i * 6 + k * 2 + 1] = pz * uSc;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      return mesh;
    }

    // Shared natural rock / boulder & lakeside reed instancing pools
    const rockPlacements = [];
    const reedPlacements = [];

    // 4.5A. Q13-Q16 S-Shaped Creek, Tiered Rock Cascade / Weir & Arched Timber-Stone Footbridge
    if (data.creek && creekSmoothPts.length >= 2) {
      const creekGroup = new THREE.Group();
      creekGroup.name = 'q13-q16-creek';
      const waterRelY = typeof data.creek.waterY === 'number' ? data.creek.waterY : -0.35;
      const bedRelY = typeof data.creek.bedY === 'number' ? data.creek.bedY : -0.78;

      // 1) Recessed dark pebble creek bed & animated shimmering creek water ribbon following real terrain slope
      const bedPos = [], bedUv = [], bedIdx = [];
      const watPos = [], watUv = [], watIdx = [];
      const nSt = creekSmoothPts.length;
      for (let i = 0; i < nSt; i++) {
        const s = creekSmoothPts[i];
        const baseY = getBaseLandY(s.x, s.z);
        const hwBed = s.w * 0.56;
        const hwWat = s.w * 0.50;
        const wy = baseY + waterRelY;
        const by = baseY + bedRelY + 0.04;

        // Bed row (3 vertices across: left bank slope, center bed, right bank slope)
        const bL = [s.x - s.nx * hwBed, by + 0.14, s.z - s.nz * hwBed];
        const bC = [s.x, by, s.z];
        const bR = [s.x + s.nx * hwBed, by + 0.14, s.z + s.nz * hwBed];
        bedPos.push(...bL, ...bC, ...bR);
        bedUv.push(0, i * 0.35, 0.5, i * 0.35, 1, i * 0.35);

        // Water row (extends slightly into carved grassy banks so zero edge gaps appear)
        const wL = [s.x - s.nx * (hwWat + 0.35), wy, s.z - s.nz * (hwWat + 0.35)];
        const wR = [s.x + s.nx * (hwWat + 0.35), wy, s.z + s.nz * (hwWat + 0.35)];
        watPos.push(...wL, ...wR);
        watUv.push(wL[0] * 0.18, wL[2] * 0.18, wR[0] * 0.18, wR[2] * 0.18);

        if (i < nSt - 1) {
          const b0 = i * 3, b1 = (i + 1) * 3;
          bedIdx.push(b0, b0 + 1, b1, b0 + 1, b1 + 1, b1);
          bedIdx.push(b0 + 1, b0 + 2, b1 + 1, b0 + 2, b1 + 2, b1 + 1);
          const w0 = i * 2, w1 = (i + 1) * 2;
          watIdx.push(w0, w0 + 1, w1, w0 + 1, w1 + 1, w1);
        }

        // Natural riverside boulders & reed clumps along both banks (clear of bridge crossing z in [-90.5..-86.0])
        const nearBridge = (s.z > -90.6 && s.z < -86.0);
        if (!nearBridge && i > 0 && i < nSt - 1) {
          for (const side of [-1, 1]) {
            if (rng() < 0.62) {
              const dist = s.w * (0.46 + rng() * 0.18);
              const rx = s.x + s.nx * dist * side + (rng() - 0.5) * 0.5;
              const rz = s.z + s.nz * dist * side + (rng() - 0.5) * 0.5;
              rockPlacements.push({
                x: rx, y: baseY + waterRelY + 0.04 + rng() * 0.18, z: rz,
                sx: 0.42 + rng() * 0.55, sy: 0.28 + rng() * 0.35, sz: 0.38 + rng() * 0.52,
                rot: rng() * Math.PI * 2,
              });
            }
            if (rng() < 0.45) {
              const rDist = s.w * (0.48 + rng() * 0.22);
              const cx = s.x + s.nx * rDist * side;
              const cz = s.z + s.nz * rDist * side;
              reedPlacements.push({
                x: cx, y: baseY + waterRelY + 0.05, z: cz,
                scale: 0.78 + rng() * 0.55, rot: rng() * Math.PI * 2,
              });
            }
          }
        }
      }

      const creekBedMat = new THREE.MeshStandardMaterial({
        color: 0x2c3b36,
        roughness: 0.96,
        metalness: 0.02,
      });
      const bedMesh = buildBatchMesh({ pos: bedPos, uv: bedUv, idx: bedIdx }, creekBedMat, true);
      if (bedMesh) creekGroup.add(bedMesh);
      const creekWaterMesh = buildBatchMesh({ pos: watPos, uv: watUv, idx: watIdx }, waterMat, true);
      if (creekWaterMesh) creekGroup.add(creekWaterMesh);

      // Headwater spring boulder cluster at northern tip of creek
      const tip = creekSmoothPts[nSt - 1];
      const tipY = getBaseLandY(tip.x, tip.z);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        rockPlacements.push({
          x: tip.x + Math.cos(a) * (1.4 + rng() * 0.9),
          y: tipY + waterRelY + 0.18,
          z: tip.z + Math.sin(a) * (1.4 + rng() * 0.9),
          sx: 0.65 + rng() * 0.5, sy: 0.42 + rng() * 0.35, sz: 0.6 + rng() * 0.5,
          rot: rng() * Math.PI * 2,
        });
      }

      // 2) Tiered Rock Cascade / Stepped Weir through the opened SINK north retaining wall (z=-80.5 -> -74.0)
      const casc = data.creek.cascade;
      if (casc) {
        const steps = casc.steps || 4;
        const topY = typeof casc.topY === 'number' ? casc.topY : -0.35;
        const botY = typeof casc.bottomY === 'number' ? casc.bottomY : -1.92;
        const zStart = casc.start[1]; // -80.5
        const zEnd = casc.end[1] + 1.6; // -74.2 (extends cleanly over pond coping into pond inner water!)
        const xStart = casc.start[0];
        const xEnd = casc.end[0];
        const wOpen = casc.width || 5.6;

        const weirRockMat = new THREE.MeshStandardMaterial({ color: 0x6f6c64, roughness: 0.92, metalness: 0.04 });
        const mossRockMat = new THREE.MeshStandardMaterial({ color: 0x566253, roughness: 0.94 });
        cascadeFoamGroup = new THREE.Group();
        const foamMat = new THREE.MeshStandardMaterial({
          color: 0xebf7ff,
          emissive: new THREE.Color(0x88c8ea),
          emissiveIntensity: 0.16,
          roughness: 0.22,
          transparent: true,
          opacity: 0.72,
        });

        // Dark sloped wet rocky chute backing underneath all steps (completely seals the DEM/retaining-wall transition!)
        const chuteLen = Math.hypot(xEnd - xStart, zEnd - zStart) + 1.4;
        const chuteAng = Math.atan2(xEnd - xStart, zEnd - zStart);
        const chuteSlope = Math.atan2(topY - botY, chuteLen);
        const chuteMesh = new THREE.Mesh(
          new THREE.BoxGeometry(wOpen + 2.4, 0.7, chuteLen + 1.0),
          weirRockMat
        );
        chuteMesh.position.set((xStart + xEnd) * 0.5, (topY + botY) * 0.5 - 0.36, (zStart + zEnd) * 0.5);
        chuteMesh.rotation.set(chuteSlope, chuteAng, 0);
        chuteMesh.receiveShadow = true;
        creekGroup.add(chuteMesh);

        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          const yStepTop = topY + (botY - topY) * t0;
          const yStepBot = topY + (botY - topY) * t1;
          const stepH = Math.max(0.2, yStepTop - yStepBot);
          const cx = xStart + (xEnd - xStart) * ((t0 + t1) * 0.5);
          const cz = zStart + (zEnd - zStart) * ((t0 + t1) * 0.5);
          const stepDepth = (zEnd - zStart) / steps;

          // Natural stepped stone weir slab
          const ledge = new THREE.Mesh(
            new THREE.BoxGeometry(wOpen + 0.6 - s * 0.15, stepH + 0.35, stepDepth + 0.45),
            s % 2 === 0 ? weirRockMat : mossRockMat
          );
          ledge.position.set(cx, yStepTop - stepH * 0.5 - 0.18, cz - stepDepth * 0.12);
          ledge.castShadow = true;
          ledge.receiveShadow = true;
          creekGroup.add(ledge);

          // Stepped shimmering pool terrace on each weir step
          const pool = new THREE.Mesh(
            new THREE.PlaneGeometry(wOpen - 0.25, stepDepth + 0.25),
            waterMat
          );
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(cx, yStepTop - 0.02, cz - stepDepth * 0.15);
          creekGroup.add(pool);

          // Tumbling white-water cascade spill curtain down the front lip of each step
          const spillZ = zStart + (zEnd - zStart) * t1;
          const spillX = xStart + (xEnd - xStart) * t1;
          const spill = new THREE.Mesh(
            new THREE.PlaneGeometry(wOpen * 0.78, Math.hypot(stepH + 0.06, 0.36)),
            foamMat.clone()
          );
          spill.position.set(spillX, (yStepTop + yStepBot) * 0.5, spillZ + 0.08);
          spill.rotation.x = -0.32;
          cascadeFoamGroup.add(spill);
          cascadeFoamSheets.push({ mesh: spill, phase: s * 1.4 });
        }

        // Stacked mossy flanking boulders hugging both cut ends of the retaining wall (-17.30 & -11.65)
        for (const side of [-1, 1]) {
          const bankX = side < 0 ? cascadeWallMinX : cascadeWallMaxX;
          for (let k = 0; k < 8; k++) {
            const frac = k / 7;
            const bz = zStart - 0.4 + (zEnd - zStart + 0.8) * frac;
            const by = topY + (botY - topY) * frac + 0.12 + (k % 2) * 0.26;
            rockPlacements.push({
              x: bankX + side * (0.05 + rng() * 0.50),
              y: by,
              z: bz + (rng() - 0.5) * 0.35,
              sx: 0.85 + rng() * 0.55,
              sy: 0.58 + rng() * 0.48,
              sz: 0.85 + rng() * 0.55,
              rot: rng() * Math.PI * 2,
            });
          }
        }

        // Expanding plunge pool foam ripples where cascade meets the B1 pond
        const plungeMat = new THREE.MeshBasicMaterial({
          color: 0xecf8ff, transparent: true, opacity: 0.48, depthWrite: false,
        });
        for (let r = 0; r < 3; r++) {
          const rg = new THREE.RingGeometry(0.65, 0.92, 24);
          rg.rotateX(-Math.PI / 2);
          const rm = new THREE.Mesh(rg, plungeMat.clone());
          rm.position.set(xEnd, botY + 0.025, zEnd + 0.45);
          cascadeFoamGroup.add(rm);
          cascadePlungeRings.push({ mesh: rm, phase: r / 3 });
        }
        creekGroup.add(cascadeFoamGroup);
      }

      root.add(creekGroup);
    }

    // 4.5B. Arched Timber-and-Stone Footbridge(s) (data.bridges)
    // EXACT shared deckTopY formula synchronized with collision-hud:
    //   t = clamp(((x-sx)*(ex-sx) + (z-sz)*(ez-sz)) / spanLenSq, 0, 1)
    //   deckTopY = deckBaseY + archRise * Math.sin(Math.PI * t)
    (data.bridges || []).forEach((br) => {
      const bGroup = new THREE.Group();
      bGroup.name = br.id || 'footbridge';
      const sx = br.start[0], sz = br.start[1];
      const ex = br.end[0], ez = br.end[1];
      const dx = ex - sx, dz = ez - sz;
      const spanLen = Math.hypot(dx, dz) || 1;
      const ux = dx / spanLen, uz = dz / spanLen;
      const nx = -uz, nz = ux;
      const halfW = (br.width || 2.8) * 0.5;
      const baseY = typeof br.deckBaseY === 'number' ? br.deckBaseY : 0.08;
      const archRise = typeof br.archRise === 'number' ? br.archRise : 0.58;
      const thick = typeof br.deckThickness === 'number' ? br.deckThickness : 0.18;
      const railH = typeof br.railHeight === 'number' ? br.railHeight : 0.96;

      const deckTopAt = (t) => baseY + archRise * Math.sin(Math.PI * Math.max(0, Math.min(1, t)));

      const woodDeckTex = textures.wood.clone();
      woodDeckTex.repeat.set(1, 1);
      woodDeckTex.needsUpdate = true;
      const deckWoodMat = new THREE.MeshStandardMaterial({
        map: woodDeckTex, color: 0xa47d58, roughness: 0.78, metalness: 0.04,
      });
      const bridgeStoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ae, roughness: 0.84, metalness: 0.03 });
      const bridgeSteelMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.45, metalness: 0.65 });
      const bridgeRailWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a5638, roughness: 0.72, metalness: 0.05 });

      // 1) Stone abutments & gently sloped approach pads at both ends
      const bridgeYaw = -Math.atan2(dz, dx);
      [
        { px: sx, pz: sz, dir: -1 },
        { px: ex, pz: ez, dir: 1 },
      ].forEach((ab) => {
        const abut = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, br.width + 0.55), bridgeStoneMat);
        abut.position.set(ab.px + ux * ab.dir * 0.42, baseY - 0.575, ab.pz + uz * ab.dir * 0.42);
        abut.rotation.y = bridgeYaw;
        abut.castShadow = true;
        abut.receiveShadow = true;
        bGroup.add(abut);

        // Smooth ramp transition slab down from deckBaseY (0.08) to ground (0.01)
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.10, br.width + 0.16), bridgeStoneMat);
        ramp.position.set(ab.px + ux * ab.dir * 0.78, baseY * 0.5 - 0.01, ab.pz + uz * ab.dir * 0.78);
        ramp.rotation.y = bridgeYaw;
        ramp.rotation.z = ab.dir * 0.04;
        ramp.receiveShadow = true;
        bGroup.add(ramp);
      });

      // 2) Continuous arched timber plank deck (24 segments -> top surface matches deckTopAt(t) to <1mm!)
      const segs = 24;
      const dPos = [], dUv = [], dIdx = [];
      const sPos = [], sIdx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const cx = sx + dx * t;
        const cz = sz + dz * t;
        const topY = deckTopAt(t);
        const botY = topY - thick;
        const lx = cx - nx * halfW, lz = cz - nz * halfW;
        const rx = cx + nx * halfW, rz = cz + nz * halfW;

        // Top plank face
        dPos.push(lx, topY, lz, rx, topY, rz);
        dUv.push(0, t * spanLen * 0.65, 1, t * spanLen * 0.65);

        // Side & underside structural arch fascia (sPos)
        sPos.push(
          lx, topY, lz,
          lx, botY, lz,
          rx, topY, rz,
          rx, botY, rz
        );

        if (i < segs) {
          const a = i * 2, b = (i + 1) * 2;
          dIdx.push(a, a + 1, b, a + 1, b + 1, b);
          const k0 = i * 4, k1 = (i + 1) * 4;
          // Left outer arch beam
          sIdx.push(k0, k1, k0 + 1, k1, k1 + 1, k0 + 1);
          // Right outer arch beam
          sIdx.push(k0 + 2, k0 + 3, k1 + 2, k1 + 2, k0 + 3, k1 + 3);
          // Underside soffit
          sIdx.push(k0 + 1, k1 + 1, k0 + 3, k1 + 1, k1 + 3, k0 + 3);
        }
      }
      const deckMesh = buildBatchMesh({ pos: dPos, uv: dUv, idx: dIdx }, deckWoodMat, true);
      if (deckMesh) {
        deckMesh.castShadow = true;
        bGroup.add(deckMesh);
      }
      const archBeamMesh = buildBatchMesh({ pos: sPos, idx: sIdx }, bridgeStoneMat, false);
      if (archBeamMesh) {
        archBeamMesh.castShadow = true;
        bGroup.add(archBeamMesh);
      }

      // 3) Arched timber/bronze railings, intermediate balusters & glowing stone end-newel bollards
      const bollardLightMat = new THREE.MeshStandardMaterial({
        color: 0xf4eee0,
        emissive: new THREE.Color(0xffca7a),
        emissiveIntensity: 0.0,
        roughness: 0.22,
      });
      bridgeBollardMats.push(bollardLightMat);

      for (const side of [-1, 1]) {
        const edgeOff = (halfW - 0.10) * side;
        const topPts = [];
        const midPts = [];
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const px = sx + dx * t + nx * edgeOff;
          const pz = sz + dz * t + nz * edgeOff;
          const ty = deckTopAt(t);
          topPts.push(new THREE.Vector3(px, ty + railH, pz));
          midPts.push(new THREE.Vector3(px, ty + railH * 0.52, pz));
        }
        const topRailCurve = new THREE.CatmullRomCurve3(topPts);
        const midRailCurve = new THREE.CatmullRomCurve3(midPts);
        const topRail = new THREE.Mesh(new THREE.TubeGeometry(topRailCurve, 28, 0.048, 8, false), bridgeRailWoodMat);
        topRail.castShadow = true;
        bGroup.add(topRail);
        const midRail = new THREE.Mesh(new THREE.TubeGeometry(midRailCurve, 28, 0.026, 6, false), bridgeSteelMat);
        bGroup.add(midRail);

        // End stone newel posts with warm lantern caps + intermediate steel balusters
        const postCount = Math.max(8, Math.round(spanLen / 0.95));
        for (let p = 0; p <= postCount; p++) {
          const t = p / postCount;
          const px = sx + dx * t + nx * edgeOff;
          const pz = sz + dz * t + nz * edgeOff;
          const ty = deckTopAt(t);
          if (p === 0 || p === postCount) {
            const newel = new THREE.Mesh(new THREE.BoxGeometry(0.26, railH + 0.16, 0.26), bridgeStoneMat);
            newel.position.set(px, ty + (railH + 0.16) * 0.5 - 0.04, pz);
            newel.rotation.y = bridgeYaw;
            newel.castShadow = true;
            bGroup.add(newel);
            const capGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.18), bollardLightMat);
            capGlow.position.set(px, ty + railH + 0.16, pz);
            capGlow.rotation.y = bridgeYaw;
            bGroup.add(capGlow);
          } else {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, railH, 6), bridgeSteelMat);
            post.position.set(px, ty + railH * 0.5, pz);
            post.castShadow = true;
            bGroup.add(post);
          }
        }
      }
      root.add(bGroup);
    });

    // 4.5C. M-Zone Central Park S-Shaped Streams / Pebble Swale & Curved Stone Footpaths
    const pebbleTex = createPebbleSwaleTexture();
    const pebbleSwaleMat = new THREE.MeshStandardMaterial({
      map: pebbleTex,
      color: 0xd5d0c4,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -0.9,
      polygonOffsetUnits: -4,
    });
    const parkStreamBedMat = new THREE.MeshStandardMaterial({
      map: pebbleTex,
      color: 0x52635d,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -0.8,
      polygonOffsetUnits: -3,
    });

    (data.parkStreams || []).forEach((ps) => {
      const pts = sampleSmoothCenterline(ps.centerline, ps.widths, 6);
      if (pts.length < 2) return;
      const isWaterStream = ps.style === 'landscape-stream';
      const bedPos = [], bedUv = [], bedIdx = [];
      const watPos = [], watUv = [], watIdx = [];

      for (let i = 0; i < pts.length; i++) {
        const s = pts[i];
        const hw = s.w * 0.5;
        const lx = s.x - s.nx * hw, lz = s.z - s.nz * hw;
        const rx = s.x + s.nx * hw, rz = s.z + s.nz * hw;
        const yL = getBaseLandY(lx, lz);
        const yC = getBaseLandY(s.x, s.z);
        const yR = getBaseLandY(rx, rz);

        // Raised cobblestone/pebble rim edges + flat stream/swale center
        bedPos.push(
          lx, yL + (isWaterStream ? 0.14 : 0.08), lz,
          s.x, yC + 0.045, s.z,
          rx, yR + (isWaterStream ? 0.14 : 0.08), rz
        );
        bedUv.push(0, i * 0.4, 0.5, i * 0.4, 1, i * 0.4);

        if (isWaterStream) {
          const whw = hw * 0.78;
          const wlx = s.x - s.nx * whw, wlz = s.z - s.nz * whw;
          const wrx = s.x + s.nx * whw, wrz = s.z + s.nz * whw;
          const wy = Math.max(getBaseLandY(wlx, wlz), yC, getBaseLandY(wrx, wrz)) + 0.095;
          watPos.push(wlx, wy, wlz, wrx, wy, wrz);
          watUv.push(wlx * 0.18, wlz * 0.18, wrx * 0.18, wrz * 0.18);
        }

        if (i < pts.length - 1) {
          const b0 = i * 3, b1 = (i + 1) * 3;
          bedIdx.push(b0, b0 + 1, b1, b0 + 1, b1 + 1, b1);
          bedIdx.push(b0 + 1, b0 + 2, b1 + 1, b0 + 2, b1 + 2, b1 + 1);
          if (isWaterStream) {
            const w0 = i * 2, w1 = (i + 1) * 2;
            watIdx.push(w0, w0 + 1, w1, w0 + 1, w1 + 1, w1);
          }
        }

        // Accent boulders & reeds along park stream edges
        if (i > 1 && i < pts.length - 2 && i % 3 === 0) {
          const side = (i % 6 === 0) ? 1 : -1;
          const bx = s.x + s.nx * (hw + 0.22) * side;
          const bz = s.z + s.nz * (hw + 0.22) * side;
          const by = getBaseLandY(bx, bz);
          rockPlacements.push({
            x: bx, y: by + 0.14, z: bz,
            sx: 0.45 + rng() * 0.42, sy: 0.26 + rng() * 0.24, sz: 0.4 + rng() * 0.38,
            rot: rng() * Math.PI * 2,
          });
          if (isWaterStream && rng() < 0.6) {
            reedPlacements.push({
              x: bx + s.nx * 0.35 * side, y: by + 0.04, z: bz + s.nz * 0.35 * side,
              scale: 0.72 + rng() * 0.45, rot: rng() * Math.PI * 2,
            });
          }
        }
      }

      const bMesh = buildBatchMesh({ pos: bedPos, uv: bedUv, idx: bedIdx }, isWaterStream ? parkStreamBedMat : pebbleSwaleMat, true);
      if (bMesh) root.add(bMesh);
      if (isWaterStream && watPos.length) {
        const wMesh = buildBatchMesh({ pos: watPos, uv: watUv, idx: watIdx }, waterMat, true);
        if (wMesh) root.add(wMesh);
      }
    });

    // Curved Stone Park & Woodland Footpaths (data.parkPaths)
    const parkPathBatch = { pos: [], uv: [], idx: [] };
    const parkPathCurbBatch = { pos: [], idx: [] };
    (data.parkPaths || []).forEach((pp) => {
      if (!pp.points || pp.points.length < 2) return;
      const w = pp.width || 2.5;
      const hw = w * 0.5;
      const smoothPts = smoothAndSubdividePolyline(pp.points, false, w, 2.2);
      if (smoothPts.length < 2) return;
      const frames = computeRoadFrames(smoothPts, false, hw);
      appendRoadToBatch(parkPathBatch, frames, false, hw, 0.072, getBaseLandY, 2, 0.24);
      // Subtle light stone border edging
      for (let i = 0; i < frames.length - 1; i++) {
        const fA = frames[i], fB = frames[i + 1];
        appendStripQuad(parkPathCurbBatch, fA.lx, fA.lz, fB.lx, fB.lz, 0.08, 0.076, getBaseLandY);
        appendStripQuad(parkPathCurbBatch, fA.rx, fA.rz, fB.rx, fB.rz, 0.08, 0.076, getBaseLandY);
      }
    });
    const parkPathMat = new THREE.MeshStandardMaterial({
      map: footwayTex,
      color: 0xe2ddd4,
      roughness: 0.88,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1.1,
      polygonOffsetUnits: -5,
    });
    seasonalPlazaMats.push({ mat: parkPathMat, baseHex: 0xe2ddd4 });
    const parkPathMesh = buildBatchMesh(parkPathBatch, parkPathMat, true);
    if (parkPathMesh) root.add(parkPathMesh);
    const parkPathCurbMesh = buildBatchMesh(parkPathCurbBatch, curbMat, false);
    if (parkPathCurbMesh) root.add(parkPathCurbMesh);

    // 4.5D. Missing Hardscape Plazas & Q27 Landscaped Roundabout (data.plazas)
    const roundaboutTrees = [];
    (data.plazas || []).forEach((pl) => {
      if (!pl.polygon || pl.polygon.length < 3) return;
      const baseHex = pl.color ? new THREE.Color(pl.color).getHex() : 0xd6d2c8;
      const pMat = new THREE.MeshStandardMaterial({
        map: plazaTex,
        color: baseHex,
        roughness: 0.89,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -0.7,
        polygonOffsetUnits: -2,
      });
      seasonalPlazaMats.push({ mat: pMat, baseHex });
      const pMesh = buildDrapedPolygonMesh(pl.polygon, 0.052, pMat, 0.16, 4.5);
      if (pMesh) root.add(pMesh);

      // Decorative architectural details per plaza style
      if (pl.style === 'roundabout' && pl.center && pl.islandRadius) {
        const cx = pl.center[0], cz = pl.center[1];
        const iRad = pl.islandRadius;
        const cy = getBaseLandY(cx, cz);
        // Stone curb ring around landscaped roundabout island (extended downward to anchor cleanly into sloping DEM)
        const curbRing = new THREE.Mesh(
          new THREE.CylinderGeometry(iRad + 0.35, iRad + 0.45, 0.82, 32),
          new THREE.MeshStandardMaterial({ color: 0xc2bdb4, roughness: 0.82 })
        );
        curbRing.position.set(cx, cy - 0.11, cz);
        curbRing.receiveShadow = true;
        root.add(curbRing);

        // Lush grassy island crown
        const islandMat = new THREE.MeshStandardMaterial({
          map: grassTexRef, color: 0x86b264, roughness: 0.94,
        });
        const islandTop = new THREE.Mesh(new THREE.CylinderGeometry(iRad - 0.15, iRad + 0.1, 0.24, 32), islandMat);
        islandTop.position.set(cx, cy + 0.22, cz);
        islandTop.receiveShadow = true;
        root.add(islandTop);

        // Ornamental focal ginkgo & pine cluster inside roundabout island
        roundaboutTrees.push(
          { x: cx, z: cz, scale: 1.08, rot: 0.5, kind: 'ginkgo' },
          { x: cx + 4.4, z: cz - 2.8, scale: 0.88, rot: 2.1, kind: 'pine' },
          { x: cx - 4.2, z: cz + 3.1, scale: 0.86, rot: 4.0, kind: 'plane' }
        );
      } else if (pl.style === 'garden-circle' && pl.center && pl.radius) {
        // Concentric dark granite ceremonial inlay ring in K-north circular garden plaza
        const cx = pl.center[0], cz = pl.center[1];
        const cy = getBaseLandY(cx, cz);
        const ringGeo = new THREE.RingGeometry(pl.radius * 0.52, pl.radius * 0.58, 36);
        ringGeo.rotateX(-Math.PI / 2);
        const inlayMat = new THREE.MeshStandardMaterial({
          color: 0x8e8a82, roughness: 0.85,
          polygonOffset: true, polygonOffsetFactor: -1.2, polygonOffsetUnits: -6,
        });
        const ringMesh = new THREE.Mesh(ringGeo, inlayMat);
        ringMesh.position.set(cx, cy + 0.068, cz);
        ringMesh.receiveShadow = true;
        root.add(ringMesh);
      } else if (pl.style === 'ceremonial' && pl.center) {
        // Subtle twin curved ceremonial driveway border inlays in K-EXH south arrival plaza
        const cx = pl.center[0], cz = pl.center[1];
        const driveBatch = { pos: [], idx: [] };
        for (const side of [-1, 1]) {
          const arcPts = [];
          for (let k = 0; k <= 12; k++) {
            const t = k / 12;
            const ang = (t - 0.5) * 1.6;
            arcPts.push([cx + side * (16 + Math.cos(ang) * 26), cz - 14 + t * 28]);
          }
          for (let k = 0; k < arcPts.length - 1; k++) {
            appendStripQuad(driveBatch, arcPts[k][0], arcPts[k][1], arcPts[k + 1][0], arcPts[k + 1][1], 0.35, 0.065, getBaseLandY);
          }
        }
        const driveTrim = buildBatchMesh(driveBatch, new THREE.MeshStandardMaterial({
          color: 0x9e9a92, roughness: 0.86,
          polygonOffset: true, polygonOffsetFactor: -1.1, polygonOffsetUnits: -5,
        }), false);
        if (driveTrim) root.add(driveTrim);
      }
    });

    // 4.5E. K-RD 4 Interior Sunken Water / Garden Courtyards (K-RD.courtyardBasins)
    krdWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x163f52,
      roughness: 0.06,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      transparent: true,
      opacity: 0.90,
    });
    const krdBld = (data.buildings || []).find((b) => b.id === 'K-RD');
    if (krdBld && krdBld.courtyardBasins && krdBld.courtyardBasins.length) {
      const copingMat = new THREE.MeshStandardMaterial({ color: 0x76746f, roughness: 0.78, metalness: 0.06 });
      const darkBasaltMat = new THREE.MeshStandardMaterial({ color: 0x11242e, roughness: 0.95 });
      const krdGardenMat = new THREE.MeshStandardMaterial({
        map: plazaTex, color: 0xc9c5bc, roughness: 0.88,
        polygonOffset: true, polygonOffsetFactor: -0.7, polygonOffsetUnits: -2,
      });
      seasonalPlazaMats.push({ mat: krdGardenMat, baseHex: 0xc9c5bc });
      const stepStoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.82 });

      krdBld.courtyardBasins.forEach((basin) => {
        if (!basin.gardenPolygon || !basin.waterPolygon) return;
        // Draped stone courtyard garden apron
        const gMesh = buildDrapedPolygonMesh(basin.gardenPolygon, 0.055, krdGardenMat, 0.18, 4.0);
        if (gMesh) root.add(gMesh);

        // Compute clean level pool elevation strictly above highest DEM vertex in waterPolygon
        let minW = Infinity, maxW = -Infinity;
        let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
        basin.waterPolygon.forEach((p) => {
          const h = getBaseLandY(p[0], p[1]);
          if (h < minW) minW = h;
          if (h > maxW) maxW = h;
          if (p[0] < wMinX) wMinX = p[0]; if (p[0] > wMaxX) wMaxX = p[0];
          if (p[1] < wMinZ) wMinZ = p[1]; if (p[1] > wMaxZ) wMaxZ = p[1];
        });
        const cH = getBaseLandY(basin.center[0], basin.center[1]);
        if (cH > maxW) maxW = cH;
        const poolTopY = maxW + 0.24;
        const rimBaseY = Math.min(minW - 0.35, poolTopY - 0.55);
        const rimH = poolTopY - rimBaseY;

        // Crisp dark-granite coping frame around reflecting basin
        const bw = wMaxX - wMinX;
        const bd = wMaxZ - wMinZ;
        const bcx = (wMinX + wMaxX) * 0.5;
        const bcz = (wMinZ + wMaxZ) * 0.5;
        const wallT = 0.55;
        const wallSpecs = [
          [bcx, bcz - bd * 0.5, bw + wallT, wallT],
          [bcx, bcz + bd * 0.5, bw + wallT, wallT],
          [bcx - bw * 0.5, bcz, wallT, bd],
          [bcx + bw * 0.5, bcz, wallT, bd],
        ];
        wallSpecs.forEach(([wx, wz, sw, sd]) => {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(sw, rimH, sd), copingMat);
          wall.position.set(wx, rimBaseY + rimH * 0.5, wz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          root.add(wall);
        });

        // Deep basalt floor + reflective dark water surface
        const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.2, bd - 0.2), darkBasaltMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.set(bcx, poolTopY - 0.14, bcz);
        root.add(floorMesh);

        const waterSurf = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.2, bd - 0.2), krdWaterMat);
        waterSurf.rotation.x = -Math.PI / 2;
        waterSurf.position.set(bcx, poolTopY - 0.04, bcz);
        waterSurf.receiveShadow = true;
        root.add(waterSurf);

        // Minimalist garden stone walkway bridge crossing the shorter axis of the reflecting pool
        const spanAlongZ = bd <= bw;
        const bridgeSpan = spanAlongZ ? bd + 0.6 : bw + 0.6;
        const deckHalfW = 1.1;
        const deckHalfSpan = bridgeSpan * 0.5;
        const deckTopY = poolTopY + 0.10;
        const walkDeck = new THREE.Mesh(
          new THREE.BoxGeometry(spanAlongZ ? deckHalfW * 2 : bridgeSpan, 0.14, spanAlongZ ? bridgeSpan : deckHalfW * 2),
          stepStoneMat
        );
        walkDeck.position.set(bcx, poolTopY + 0.03, bcz);
        walkDeck.castShadow = true;
        walkDeck.receiveShadow = true;
        root.add(walkDeck);

        // Matching sloped stone approach ramps at both walkway ends (clamped strictly inside gardenPolygon)
        let gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity;
        basin.gardenPolygon.forEach((p) => {
          if (p[0] < gMinX) gMinX = p[0]; if (p[0] > gMaxX) gMaxX = p[0];
          if (p[1] < gMinZ) gMinZ = p[1]; if (p[1] > gMaxZ) gMaxZ = p[1];
        });
        const pushRampQuad = (arr, a, b, c, d) => {
          arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
          arr.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
        };
        const slabThickness = 0.14;
        const rampSegs = 4;
        [-1, 1].forEach((dir) => {
          const endAxis0 = (spanAlongZ ? bcz : bcx) + dir * deckHalfSpan;
          const gardenLimit = spanAlongZ
            ? (dir < 0 ? gMinZ : gMaxZ)
            : (dir < 0 ? gMinX : gMaxX);
          const avail = (gardenLimit - endAxis0) * dir;
          if (avail <= 0.8) return;
          const rampLen = Math.max(0.6, Math.min(2.2, avail - 0.7));
          const fx = spanAlongZ ? 0 : dir;
          const fz = spanAlongZ ? dir : 0;
          const rx = fz, rz = -fx; // forward x right = +Y
          const sx = spanAlongZ ? bcx : endAxis0;
          const sz = spanAlongZ ? endAxis0 : bcz;
          const ex = sx + fx * rampLen;
          const ez = sz + fz * rampLen;
          const footYL = getBaseLandY(ex - rx * deckHalfW, ez - rz * deckHalfW) + 0.055;
          const footYR = getBaseLandY(ex + rx * deckHalfW, ez + rz * deckHalfW) + 0.055;

          const L = [], R = [], SL = [], SR = [];
          let minGroundY = Math.min(footYL, footYR);
          for (let k = 0; k <= rampSegs; k++) {
            const t = k / rampSegs;
            const cx = sx + fx * rampLen * t;
            const cz = sz + fz * rampLen * t;
            const lx = cx - rx * deckHalfW;
            const lz = cz - rz * deckHalfW;
            const rpx = cx + rx * deckHalfW;
            const rpz = cz + rz * deckHalfW;
            const yL = deckTopY + (footYL - deckTopY) * t;
            const yR = deckTopY + (footYR - deckTopY) * t;
            L.push([lx, yL, lz]);
            R.push([rpx, yR, rpz]);
            SL.push([lx, yL - slabThickness, lz]);
            SR.push([rpx, yR - slabThickness, rpz]);
            const gL = getBaseLandY(lx, lz);
            const gR = getBaseLandY(rpx, rpz);
            if (gL < minGroundY) minGroundY = gL;
            if (gR < minGroundY) minGroundY = gR;
          }
          const baseY = minGroundY - 0.35;
          const BL = L.map((p) => [p[0], baseY, p[2]]);
          const BR = R.map((p) => [p[0], baseY, p[2]]);

          const slabPos = [];
          const plinthPos = [];
          for (let k = 0; k < rampSegs; k++) {
            // Sloped light-stone top surface & 0.14m side rim matching walkDeck
            pushRampQuad(slabPos, L[k], L[k + 1], R[k + 1], R[k]);
            pushRampQuad(slabPos, L[k], SL[k], SL[k + 1], L[k + 1]);
            pushRampQuad(slabPos, R[k], R[k + 1], SR[k + 1], SR[k]);
            // Grounded dark-granite supporting cheek walls under ramp slab
            pushRampQuad(plinthPos, SL[k], BL[k], BL[k + 1], SL[k + 1]);
            pushRampQuad(plinthPos, SR[k], SR[k + 1], BR[k + 1], BR[k]);
          }
          // Front toe face & back seal
          pushRampQuad(slabPos, L[rampSegs], SL[rampSegs], SR[rampSegs], R[rampSegs]);
          pushRampQuad(plinthPos, SL[rampSegs], BL[rampSegs], BR[rampSegs], SR[rampSegs]);
          pushRampQuad(plinthPos, SL[0], SR[0], BR[0], BL[0]);

          const slabGeo = new THREE.BufferGeometry();
          slabGeo.setAttribute('position', new THREE.Float32BufferAttribute(slabPos, 3));
          slabGeo.computeVertexNormals();
          const slabMesh = new THREE.Mesh(slabGeo, stepStoneMat);
          slabMesh.castShadow = true;
          slabMesh.receiveShadow = true;
          root.add(slabMesh);

          const plinthGeo = new THREE.BufferGeometry();
          plinthGeo.setAttribute('position', new THREE.Float32BufferAttribute(plinthPos, 3));
          plinthGeo.computeVertexNormals();
          const plinthMesh = new THREE.Mesh(plinthGeo, copingMat);
          plinthMesh.castShadow = true;
          plinthMesh.receiveShadow = true;
          root.add(plinthMesh);
        });

        // Ornamental garden boulders in courtyard corners
        [
          [wMinX - 1.6, wMinZ - 1.4],
          [wMaxX + 1.6, wMinZ - 1.4],
          [wMinX - 1.6, wMaxZ + 1.4],
          [wMaxX + 1.6, wMaxZ + 1.4],
        ].forEach(([rx, rz]) => {
          const ry = getBaseLandY(rx, rz);
          rockPlacements.push({
            x: rx, y: ry + 0.22, z: rz,
            sx: 0.65, sy: 0.42, sz: 0.58, rot: rng() * Math.PI,
          });
        });
      });
    }

    canalWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a6e66, // Iconic emerald-teal Jing-Mi Waterduct hue
      roughness: 0.10,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.4,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      transparent: true,
      opacity: 0.89,
    });

    // 4.5E2. Ornamental Garden Ponds (K-north courtyard water features & East context water garden)
    if (data.gardenPonds && data.gardenPonds.length) {
      const gpCopingMat = new THREE.MeshStandardMaterial({ color: 0x87837a, roughness: 0.82, metalness: 0.04 });
      const gpBedMat = new THREE.MeshStandardMaterial({ color: 0x12262e, roughness: 0.96 });
      const lotusPadMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3e, roughness: 0.72, side: THREE.DoubleSide });
      const lotusBloomMat = new THREE.MeshStandardMaterial({ color: 0xf6c9d4, roughness: 0.55 });
      const lotusPadPlacements = [];
      const lotusBloomPlacements = [];

      data.gardenPonds.forEach((gp) => {
        if (!gp.polygon || gp.polygon.length < 3) return;
        const poly = gp.polygon;
        let minW = Infinity, maxW = -Infinity;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        poly.forEach((p) => {
          const h = getBaseLandY(p[0], p[1]);
          if (h < minW) minW = h;
          if (h > maxW) maxW = h;
          if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
          if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
        });
        if (gp.center) {
          const cH = getBaseLandY(gp.center[0], gp.center[1]);
          if (cH > maxW) maxW = cH;
        }
        const isContextLake = gp.style === 'context-lake';
        const poolTopY = maxW + (isContextLake ? 0.16 : 0.22);
        const rimBotY = Math.min(minW - 0.55, poolTopY - 0.65);

        // Dark recessed pond bed & shimmering reflective water surface
        const bedMesh = buildDrapedPolygonMesh(poly, 0, gpBedMat, 0.08, isContextLake ? 10 : 4.5, () => poolTopY - 0.16);
        if (bedMesh) root.add(bedMesh);
        const wMat = isContextLake ? canalWaterMat : krdWaterMat;
        const watMesh = buildDrapedPolygonMesh(poly, 0, wMat, 0.08, isContextLake ? 10 : 4.5, () => poolTopY - 0.04);
        if (watMesh) root.add(watMesh);

        // Continuous granite coping curb segments hugging pond perimeter
        const copingW = isContextLake ? 0.85 : 0.56;
        const copingH = poolTopY + 0.06 - rimBotY;
        const copingCenterY = rimBotY + copingH * 0.5;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const segLen = Math.hypot(dx, dz);
          if (segLen < 0.2) continue;
          const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen + copingW * 0.65, copingH, copingW), gpCopingMat);
          curb.position.set((a[0] + b[0]) * 0.5, copingCenterY, (a[1] + b[1]) * 0.5);
          curb.rotation.y = -Math.atan2(dz, dx);
          curb.castShadow = !isContextLake;
          curb.receiveShadow = true;
          root.add(curb);

          // Perimeter ornamental boulders & reeds
          if (i % (isContextLake ? 1 : 2) === 0) {
            const mx = (a[0] + b[0]) * 0.5;
            const mz = (a[1] + b[1]) * 0.5;
            const nx = -dz / segLen, nz = dx / segLen;
            // Pick outward normal (away from pond center)
            const toCenterX = (gp.center ? gp.center[0] : (minX + maxX) * 0.5) - mx;
            const toCenterZ = (gp.center ? gp.center[1] : (minZ + maxZ) * 0.5) - mz;
            const sign = (nx * toCenterX + nz * toCenterZ) > 0 ? -1 : 1;
            const ox = mx + nx * sign * (copingW + 0.45);
            const oz = mz + nz * sign * (copingW + 0.45);
            rockPlacements.push({
              x: ox, y: getBaseLandY(ox, oz) + 0.22, z: oz,
              sx: 0.55 + rng() * 0.55, sy: 0.34 + rng() * 0.36, sz: 0.52 + rng() * 0.50,
              rot: rng() * Math.PI * 2,
            });
            if (rng() < 0.68) {
              const rx = mx + nx * sign * (copingW + 0.20);
              const rz = mz + nz * sign * (copingW + 0.20);
              reedPlacements.push({
                x: rx, y: poolTopY - 0.08, z: rz,
                scale: 0.78 + rng() * 0.55, rot: rng() * Math.PI * 2,
              });
            }
          }
        }

        // Floating green lotus pads & soft pink blossoms for K-north Chinese courtyard ponds
        if (gp.lotusPads) {
          for (let attempt = 0; attempt < 55; attempt++) {
            const lx = minX + 1.4 + rng() * Math.max(1, maxX - minX - 2.8);
            const lz = minZ + 1.4 + rng() * Math.max(1, maxZ - minZ - 2.8);
            if (!collision.pointInPolygon(lx, lz, poly)) continue;
            if (distToPolyEdgesSq(lx, lz, poly) < 2.1) continue;
            const rad = 0.32 + rng() * 0.26;
            lotusPadPlacements.push({ x: lx, y: poolTopY - 0.022, z: lz, r: rad, rot: rng() * Math.PI * 2 });
            if (rng() < 0.24) {
              lotusBloomPlacements.push({ x: lx + (rng() - 0.5) * 0.16, y: poolTopY + 0.055, z: lz + (rng() - 0.5) * 0.16, s: 0.75 + rng() * 0.4 });
            }
          }
        }
      });

      if (lotusPadPlacements.length) {
        const padGeo = new THREE.CircleGeometry(1.0, 12, 0.18, Math.PI * 1.88);
        padGeo.rotateX(-Math.PI / 2);
        const padMesh = new THREE.InstancedMesh(padGeo, lotusPadMat, lotusPadPlacements.length);
        const lDum = new THREE.Object3D();
        lotusPadPlacements.forEach((lp, i) => {
          lDum.position.set(lp.x, lp.y, lp.z);
          lDum.rotation.set(0, lp.rot, 0);
          lDum.scale.set(lp.r, 1, lp.r);
          lDum.updateMatrix();
          padMesh.setMatrixAt(i, lDum.matrix);
        });
        root.add(padMesh);
      }
      if (lotusBloomPlacements.length) {
        const bloomGeo = new THREE.ConeGeometry(0.14, 0.18, 7);
        bloomGeo.rotateX(Math.PI);
        const bloomMesh = new THREE.InstancedMesh(bloomGeo, lotusBloomMat, lotusBloomPlacements.length);
        const bDum = new THREE.Object3D();
        lotusBloomPlacements.forEach((lb, i) => {
          bDum.position.set(lb.x, lb.y, lb.z);
          bDum.rotation.set(0, i * 1.1, 0);
          bDum.scale.set(lb.s, lb.s, lb.s);
          bDum.updateMatrix();
          bloomMesh.setMatrixAt(i, bDum.matrix);
        });
        root.add(bloomMesh);
      }
    }

    // 4.5F. Canals: Jing-Mi Waterduct (京密引水渠) & NW J-Zone Lake Edge (data.canals)
    (data.canals || []).forEach((cn) => {
      if (!cn.polygon || cn.polygon.length < 3) return;
      if (cn.type === 'canal') {
        const refDem = getDem(cn.polygon[0][0], Math.min(cn.polygon[0][1], 445));
        const canalWaterY = refDem - 1.02;
        const canalBedY = refDem - 1.88;

        // Expand water polygon slightly (+2.5m outward from centerline) so water tucks cleanly into sloped green DEM banks
        const bedMat = new THREE.MeshStandardMaterial({ color: 0x13332f, roughness: 0.96 });
        const bedMesh = buildDrapedPolygonMesh(cn.polygon, 0, bedMat, 0.05, 22, () => canalBedY);
        if (bedMesh) root.add(bedMesh);

        const waterMesh = buildDrapedPolygonMesh(cn.polygon, 0, canalWaterMat, 0.04, 22, () => canalWaterY);
        if (waterMesh) root.add(waterMesh);

        // Embankment concrete toe-curbs & green sloped levee shoulders along centerline (also cleanly frames z > 450 past DEM edge!)
        if (cn.centerline && cn.centerline.length >= 2) {
          const halfCanalW = (cn.width || 36) * 0.5;
          const smoothCl = sampleSmoothCenterline(cn.centerline, null, 6);
          const bankStoneMat = new THREE.MeshStandardMaterial({ color: 0xa2a098, roughness: 0.88 });
          const bankGrassMat = new THREE.MeshStandardMaterial({ map: grassTexRef, color: 0x7da85f, roughness: 0.94 });
          const slopePos = [], slopeUv = [], slopeIdx = [];
          const curbPos = [], curbIdx = [];

          for (const side of [-1, 1]) {
            const baseS = slopePos.length / 3;
            const baseC = curbPos.length / 3;
            for (let i = 0; i < smoothCl.length; i++) {
              const s = smoothCl[i];
              // Sloped green embankment bank running from water edge up to levee crest
              const xIn = s.x + s.nx * (halfCanalW - 1.0) * side;
              const zIn = s.z + s.nz * (halfCanalW - 1.0) * side;
              const xOut = s.x + s.nx * (halfCanalW + 6.5) * side;
              const zOut = s.z + s.nz * (halfCanalW + 6.5) * side;
              slopePos.push(xIn, canalWaterY - 0.15, zIn, xOut, refDem + 0.35, zOut);
              slopeUv.push(xIn / 20, zIn / 20, xOut / 20, zOut / 20);

              // Subtle stone coping path along top of embankment
              const cx1 = s.x + s.nx * (halfCanalW + 5.8) * side;
              const cz1 = s.z + s.nz * (halfCanalW + 5.8) * side;
              const cx2 = s.x + s.nx * (halfCanalW + 7.6) * side;
              const cz2 = s.z + s.nz * (halfCanalW + 7.6) * side;
              curbPos.push(cx1, refDem + 0.38, cz1, cx2, refDem + 0.38, cz2);

              if (i < smoothCl.length - 1) {
                const a = baseS + i * 2, b = baseS + (i + 1) * 2;
                // sampleSmoothCenterline defines T x N = -Y, so N x T = +Y (upward-facing CCW winding)
                if (side > 0) slopeIdx.push(a, a + 1, b, a + 1, b + 1, b);
                else slopeIdx.push(a, b, a + 1, a + 1, b, b + 1);
                const ca = baseC + i * 2, cb = baseC + (i + 1) * 2;
                if (side > 0) curbIdx.push(ca, ca + 1, cb, ca + 1, cb + 1, cb);
                else curbIdx.push(ca, cb, ca + 1, ca + 1, cb, cb + 1);
              }
            }
          }
          const slopeMesh = buildBatchMesh({ pos: slopePos, uv: slopeUv, idx: slopeIdx }, bankGrassMat, true);
          if (slopeMesh) root.add(slopeMesh);
          const curbMesh = buildBatchMesh({ pos: curbPos, idx: curbIdx }, bankStoneMat, false);
          if (curbMesh) root.add(curbMesh);
        }
      } else {
        // NW J-zone lake shoreline (LAKE_DAOXIANGHU_NW)
        const lakeY = typeof cn.waterY === 'number' ? cn.waterY : -1.1;
        const lakeBedMesh = buildDrapedPolygonMesh(cn.polygon, 0, new THREE.MeshStandardMaterial({ color: 0x102835, roughness: 0.96 }), 0.04, 24, () => lakeY - 0.85);
        if (lakeBedMesh) root.add(lakeBedMesh);
        const lakeWaterMesh = buildDrapedPolygonMesh(cn.polygon, 0, waterMat, 0.04, 24, () => lakeY);
        if (lakeWaterMesh) root.add(lakeWaterMesh);
      }
    });

    // 4.5G. M-South Huawei Shuttle Bus Parking Lot (49 Instanced Coaches) & Sports Complex (7 Courts)
    if (data.sportsAndBus) {
      // 1) Shuttle Bus Parking Lot
      const busLot = data.sportsAndBus.busLot;
      if (busLot && busLot.polygon && busLot.polygon.length >= 3) {
        const lotAsphaltMat = new THREE.MeshStandardMaterial({
          map: textures.asphaltCampusRoad,
          color: 0xd8dce0,
          roughness: 0.90,
          metalness: 0.03,
          polygonOffset: true,
          polygonOffsetFactor: -0.8,
          polygonOffsetUnits: -3,
        });
        const lotMesh = buildDrapedPolygonMesh(busLot.polygon, 0.062, lotAsphaltMat, 0.14, 5.5);
        if (lotMesh) root.add(lotMesh);

        // White painted parking bay lines + instanced white Huawei commuter shuttle buses
        const busLineBatch = { pos: [], idx: [] };
        const busPlacements = [];
        (busLot.busRows || []).forEach((row) => {
          const cnt = row.count || 1;
          const yaw = typeof row.busYaw === 'number' ? row.busYaw : 1.2748;
          // Bus length axis (+X rotated by yaw): (cos(yaw), -sin(yaw))
          const dirX = Math.cos(yaw), dirZ = -Math.sin(yaw);
          const sideX = Math.sin(yaw), sideZ = Math.cos(yaw);
          for (let i = 0; i < cnt; i++) {
            const t = cnt > 1 ? i / (cnt - 1) : 0.5;
            const bx = row.start[0] + (row.end[0] - row.start[0]) * t;
            const bz = row.start[1] + (row.end[1] - row.start[1]) * t;
            const by = getBaseLandY(bx, bz) + 0.065;
            busPlacements.push({ x: bx, y: by, z: bz, yaw });

            // Register lightweight bus collider so players walk cleanly around parked buses
            if (collision && collision.addOrientedBox) {
              collision.addOrientedBox(bx, bz, 5.5, 1.38, yaw, 'bus');
            }
            // Crisp white painted parking stall divider stripe beside each bus
            const sx1 = bx + sideX * 1.75 - dirX * 5.6;
            const sz1 = bz + sideZ * 1.75 - dirZ * 5.6;
            const sx2 = bx + sideX * 1.75 + dirX * 5.6;
            const sz2 = bz + sideZ * 1.75 + dirZ * 5.6;
            appendStripQuad(busLineBatch, sx1, sz1, sx2, sz2, 0.07, 0.072, getBaseLandY);
          }
        });
        const busLinesMesh = buildBatchMesh(busLineBatch, whiteEdgeMat, false);
        if (busLinesMesh) root.add(busLinesMesh);

        if (busPlacements.length) {
          const nBus = busPlacements.length;
          // Bus length along local +X (10.6m), height along +Y (3.05m), width along +Z (2.52m)
          const bodyGeo = new THREE.BoxGeometry(10.6, 2.55, 2.52);
          const winGeo = new THREE.BoxGeometry(10.66, 0.92, 2.56);
          const stripeGeo = new THREE.BoxGeometry(10.68, 0.24, 2.56);
          const acGeo = new THREE.BoxGeometry(3.4, 0.34, 1.65);
          const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 2.62, 10);
          wheelGeo.rotateX(Math.PI / 2);

          const busWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.35, metalness: 0.18 });
          const busWinMat = new THREE.MeshStandardMaterial({ color: 0x1c2732, roughness: 0.14, metalness: 0.55 });
          const busRedMat = new THREE.MeshStandardMaterial({ color: 0xc81622, roughness: 0.45, metalness: 0.12 });
          const busTireMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.88 });

          const busBodies = new THREE.InstancedMesh(bodyGeo, busWhiteMat, nBus);
          const busWins = new THREE.InstancedMesh(winGeo, busWinMat, nBus);
          const busStripes = new THREE.InstancedMesh(stripeGeo, busRedMat, nBus);
          const busACs = new THREE.InstancedMesh(acGeo, busWhiteMat, nBus);
          const busWheels = new THREE.InstancedMesh(wheelGeo, busTireMat, nBus * 2);
          busBodies.castShadow = true;
          busBodies.receiveShadow = true;

          const bDum = new THREE.Object3D();
          busPlacements.forEach((bp, i) => {
            const cosY = Math.cos(bp.yaw), sinY = Math.sin(bp.yaw);
            // Match local terrain pitch along bus length so wheels never float on sloped asphalt!
            const hFront = getBaseLandY(bp.x + cosY * 4.0, bp.z - sinY * 4.0);
            const hBack = getBaseLandY(bp.x - cosY * 4.0, bp.z + sinY * 4.0);
            const pitchZ = Math.atan2(hFront - hBack, 8.0);

            bDum.rotation.order = 'YXZ';
            bDum.rotation.set(0, bp.yaw, pitchZ);
            bDum.scale.set(1, 1, 1);

            bDum.position.set(bp.x, bp.y + 1.72, bp.z);
            bDum.updateMatrix();
            busBodies.setMatrixAt(i, bDum.matrix);

            bDum.position.set(bp.x, bp.y + 2.15, bp.z);
            bDum.updateMatrix();
            busWins.setMatrixAt(i, bDum.matrix);

            bDum.position.set(bp.x, bp.y + 1.24, bp.z);
            bDum.updateMatrix();
            busStripes.setMatrixAt(i, bDum.matrix);

            bDum.position.set(bp.x, bp.y + 3.12, bp.z);
            bDum.updateMatrix();
            busACs.setMatrixAt(i, bDum.matrix);

            // Front & rear axle wheels
            for (let w = 0; w < 2; w++) {
              const axOff = w === 0 ? 3.25 : -3.25;
              const wx = bp.x + cosY * axOff;
              const wz = bp.z - sinY * axOff;
              bDum.position.set(wx, getBaseLandY(wx, wz) + 0.50, wz);
              bDum.rotation.set(0, bp.yaw, 0);
              bDum.updateMatrix();
              busWheels.setMatrixAt(i * 2 + w, bDum.matrix);
            }
          });
          root.add(busBodies, busWins, busStripes, busACs, busWheels);
        }
      }

      // 2) Sports Courts (2 Green Football Pitches, 2 Green Basketball, 2 Purple Tennis, 1 SE-B Blue Dual-Half Basketball)
      const courtGoalMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.38, metalness: 0.45 });
      const courtNetMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.8, transparent: true, opacity: 0.45, side: THREE.DoubleSide,
      });
      const courtPostMat = new THREE.MeshStandardMaterial({ color: 0x2f3a44, roughness: 0.45, metalness: 0.6 });
      const courtBoardMat = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.25, metalness: 0.1 });
      const courtRimMat = new THREE.MeshStandardMaterial({ color: 0xe6521f, roughness: 0.4, metalness: 0.5 });

      (data.sportsAndBus.courts || []).forEach((ct) => {
        const cx = ct.center[0], cz = ct.center[1];
        const cw = ct.width, cl = ct.length;
        const rotY = ct.rotY || 0;
        const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
        const toWorld = (lx, lz) => [cx + lx * cosR + lz * sinR, cz - lx * sinR + lz * cosR];
        const isDualWide = ct.sport === 'basketball' && cw > cl;

        // Build DEM-draped oriented court mesh (12 x 16 grid -> hugs terrain smoothly with crisp UV markings!)
        const segU = 12, segV = 16;
        const cPos = [], cUv = [], cIdx = [];
        for (let iv = 0; iv <= segV; iv++) {
          const fv = iv / segV;
          const lz = (fv - 0.5) * cl;
          for (let iu = 0; iu <= segU; iu++) {
            const fu = iu / segU;
            const lx = (fu - 0.5) * cw;
            const [wx, wz] = toWorld(lx, lz);
            const wy = getBaseLandY(wx, wz) + 0.072;
            cPos.push(wx, wy, wz);
            cUv.push(fu, 1 - fv);
          }
        }
        const rowCols = segU + 1;
        for (let iv = 0; iv < segV; iv++) {
          for (let iu = 0; iu < segU; iu++) {
            const a = iv * rowCols + iu;
            const b = a + 1;
            const d = a + rowCols;
            const e = d + 1;
            cIdx.push(a, d, b, b, d, e);
          }
        }
        const courtTex = createSportsCourtTexture(ct.sport, ct.color, isDualWide);
        const courtMat = new THREE.MeshStandardMaterial({
          map: courtTex,
          color: 0xffffff,
          roughness: ct.sport === 'football' ? 0.92 : 0.78,
          metalness: 0.02,
          polygonOffset: true,
          polygonOffsetFactor: -1.0,
          polygonOffsetUnits: -5,
        });
        sportsCourtMats.push(courtMat);
        const courtMesh = buildBatchMesh({ pos: cPos, uv: cUv, idx: cIdx }, courtMat, true);
        if (courtMesh) root.add(courtMesh);

        // 3D Sport Equipment (Goalposts / Basketball Hoops / Tennis Nets) seated flush on DEM
        if (ct.sport === 'football') {
          const goalW = 7.32, goalH = 2.44, goalD = 1.8;
          for (const endSign of [-1, 1]) {
            const [gx, gz] = toWorld(0, endSign * (cl * 0.5 - 1.5));
            const gy = getBaseLandY(gx, gz) + 0.07;
            const gGrp = new THREE.Group();
            gGrp.position.set(gx, gy, gz);
            gGrp.rotation.y = rotY + (endSign > 0 ? Math.PI : 0);

            const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, goalH, 8), courtGoalMat);
            postL.position.set(-goalW * 0.5, goalH * 0.5, 0);
            const postR = postL.clone();
            postR.position.set(goalW * 0.5, goalH * 0.5, 0);
            const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, goalW + 0.12, 8), courtGoalMat);
            cross.rotation.z = Math.PI / 2;
            cross.position.set(0, goalH, 0);
            const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH), courtNetMat);
            backNet.position.set(0, goalH * 0.5, -goalD * 0.65);
            backNet.rotation.x = 0.25;
            gGrp.add(postL, postR, cross, backNet);
            root.add(gGrp);
          }
        } else if (ct.sport === 'basketball') {
          const hoopPositions = isDualWide
            ? [{ lx: -(cw * 0.5 - 1.2), lz: 0, faceYaw: rotY + Math.PI * 0.5 }, { lx: (cw * 0.5 - 1.2), lz: 0, faceYaw: rotY - Math.PI * 0.5 }]
            : [{ lx: 0, lz: -(cl * 0.5 - 1.2), faceYaw: rotY }, { lx: 0, lz: (cl * 0.5 - 1.2), faceYaw: rotY + Math.PI }];
          hoopPositions.forEach((hp) => {
            const [hx, hz] = toWorld(hp.lx, hp.lz);
            const hy = getBaseLandY(hx, hz) + 0.07;
            const hGrp = new THREE.Group();
            hGrp.position.set(hx, hy, hz);
            hGrp.rotation.y = hp.faceYaw;

            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 3.35, 8), courtPostMat);
            pole.position.set(0, 1.68, -0.55);
            pole.castShadow = true;
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.0), courtPostMat);
            arm.position.set(0, 3.25, -0.10);
            const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.08), courtBoardMat);
            board.position.set(0, 3.35, 0.42);
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 6, 16), courtRimMat);
            rim.rotation.x = Math.PI / 2;
            rim.position.set(0, 3.05, 0.70);
            hGrp.add(pole, arm, board, rim);
            root.add(hGrp);
          });
        } else if (ct.sport === 'tennis') {
          const [tx, tz] = toWorld(0, 0);
          const ty = getBaseLandY(tx, tz) + 0.07;
          const netW = cw * 0.78;
          const tGrp = new THREE.Group();
          tGrp.position.set(tx, ty, tz);
          tGrp.rotation.y = rotY;
          const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(netW, 0.96), courtNetMat);
          netMesh.position.set(0, 0.52, 0);
          const tape = new THREE.Mesh(new THREE.BoxGeometry(netW, 0.06, 0.04), courtGoalMat);
          tape.position.set(0, 1.01, 0);
          const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.08, 8), courtPostMat);
          pL.position.set(-netW * 0.5, 0.54, 0);
          const pR = pL.clone();
          pR.position.set(netW * 0.5, 0.54, 0);
          tGrp.add(netMesh, tape, pL, pR);
          root.add(tGrp);
        }
      });
    }

    // 4.5G3. SE-A / SE-B West Roadside Surface Parking Rows (data.surfaceParking)
    if (data.surfaceParking && data.surfaceParking.length) {
      const spAsphaltMat = new THREE.MeshStandardMaterial({
        map: textures.asphaltCampusRoad,
        color: 0xcfd4da,
        roughness: 0.90,
        metalness: 0.03,
        polygonOffset: true,
        polygonOffsetFactor: -0.8,
        polygonOffsetUnits: -3,
      });
      const spLineBatch = { pos: [], idx: [] };
      const wheelStopPlacements = [];
      const parkedCars = [];
      const carPalette = [0xe8ecef, 0x2b333d, 0x5c6670, 0x9aa4ae, 0x1e3552, 0xd8dce0, 0x444b54, 0x76322c];

      data.surfaceParking.forEach((sp, spIdx) => {
        if (!sp.polygon || sp.polygon.length < 3) return;
        const apronMesh = buildDrapedPolygonMesh(sp.polygon, 0.058, spAsphaltMat, 0.16, 4.0);
        if (apronMesh) root.add(apronMesh);

        const cnt = sp.stallCount || 16;
        const depth = sp.stallDepth || 5.4;
        const halfD = depth * 0.5;
        const yaw = typeof sp.carYaw === 'number' ? sp.carYaw : 0;
        const dirX = Math.cos(yaw), dirZ = -Math.sin(yaw); // stall length axis (+X for yaw=0)
        const sx0 = sp.stallStart[0], sz0 = sp.stallStart[1];
        const sx1 = sp.stallEnd[0], sz1 = sp.stallEnd[1];
        const rowDx = sx1 - sx0, rowDz = sz1 - sz0;
        const rowLen = Math.hypot(rowDx, rowDz) || 1;
        const stepX = rowDx / cnt, stepZ = rowDz / cnt;

        // Rear painted curb boundary stripe along west edge of parking row
        appendStripQuad(
          spLineBatch,
          sx0 - dirX * halfD, sz0 - dirZ * halfD,
          sx1 - dirX * halfD, sz1 - dirZ * halfD,
          0.075, 0.068, getBaseLandY
        );

        // Stall divider stripes, concrete wheel stops & ~65% occupied parked sedans
        for (let i = 0; i <= cnt; i++) {
          const bx = sx0 + stepX * i;
          const bz = sz0 + stepZ * i;
          appendStripQuad(
            spLineBatch,
            bx - dirX * halfD, bz - dirZ * halfD,
            bx + dirX * halfD, bz + dirZ * halfD,
            0.055, 0.068, getBaseLandY
          );
          if (i < cnt) {
            const cx = sx0 + stepX * (i + 0.5);
            const cz = sz0 + stepZ * (i + 0.5);
            const wx = cx - dirX * (halfD - 0.85);
            const wz = cz - dirZ * (halfD - 0.85);
            wheelStopPlacements.push({ x: wx, y: getBaseLandY(wx, wz) + 0.11, z: wz, yaw });

            // Deterministic ~65% occupancy leaving realistic open stalls
            const hash = ((spIdx * 37 + i * 19 + 7) % 11);
            if (hash < 7) {
              const carYawFinal = yaw + (hash % 3 === 0 ? Math.PI : 0);
              const cy = getBaseLandY(cx, cz) + 0.06;
              parkedCars.push({
                x: cx, y: cy, z: cz,
                yaw: carYawFinal,
                colorHex: carPalette[(spIdx * 5 + i * 3) % carPalette.length],
              });
              if (collision && collision.addOrientedBox) {
                collision.addOrientedBox(cx, cz, 2.32, 0.96, carYawFinal, 'car');
              }
            }
          }
        }
      });

      const spLinesMesh = buildBatchMesh(spLineBatch, whiteEdgeMat, false);
      if (spLinesMesh) root.add(spLinesMesh);

      if (wheelStopPlacements.length) {
        const stopGeo = new THREE.BoxGeometry(0.18, 0.11, 1.65);
        const stopMat = new THREE.MeshStandardMaterial({ color: 0xb7b9bc, roughness: 0.88 });
        const stopMesh = new THREE.InstancedMesh(stopGeo, stopMat, wheelStopPlacements.length);
        const wDum = new THREE.Object3D();
        wheelStopPlacements.forEach((ws, i) => {
          wDum.position.set(ws.x, ws.y, ws.z);
          wDum.rotation.set(0, ws.yaw, 0);
          wDum.updateMatrix();
          stopMesh.setMatrixAt(i, wDum.matrix);
        });
        root.add(stopMesh);
      }

      if (parkedCars.length) {
        const nCar = parkedCars.length;
        const cBodyGeo = new THREE.BoxGeometry(4.45, 0.72, 1.82);
        const cCabinGeo = new THREE.BoxGeometry(2.35, 0.56, 1.56);
        const cGlassGeo = new THREE.BoxGeometry(2.42, 0.44, 1.60);
        const cWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.88, 10);
        cWheelGeo.rotateX(Math.PI / 2);

        const cBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.42 });
        const cGlassMat = new THREE.MeshStandardMaterial({ color: 0x1a2632, roughness: 0.14, metalness: 0.62 });
        const cTireMat = new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.88 });

        const carBodies = new THREE.InstancedMesh(cBodyGeo, cBodyMat, nCar);
        const carCabins = new THREE.InstancedMesh(cCabinGeo, cBodyMat, nCar);
        const carGlass = new THREE.InstancedMesh(cGlassGeo, cGlassMat, nCar);
        const carWheels = new THREE.InstancedMesh(cWheelGeo, cTireMat, nCar * 2);
        carBodies.castShadow = true;
        carBodies.receiveShadow = true;
        carCabins.castShadow = true;

        const cDum = new THREE.Object3D();
        const tmpCol = new THREE.Color();
        parkedCars.forEach((pc, i) => {
          const cosY = Math.cos(pc.yaw), sinY = Math.sin(pc.yaw);
          const hF = getBaseLandY(pc.x + cosY * 1.6, pc.z - sinY * 1.6);
          const hB = getBaseLandY(pc.x - cosY * 1.6, pc.z + sinY * 1.6);
          const pitchZ = Math.atan2(hF - hB, 3.2);
          tmpCol.setHex(pc.colorHex);

          cDum.rotation.order = 'YXZ';
          cDum.rotation.set(0, pc.yaw, pitchZ);
          cDum.scale.set(1, 1, 1);

          cDum.position.set(pc.x, pc.y + 0.62, pc.z);
          cDum.updateMatrix();
          carBodies.setMatrixAt(i, cDum.matrix);
          carBodies.setColorAt(i, tmpCol);

          cDum.position.set(pc.x - cosY * 0.16, pc.y + 1.18, pc.z + sinY * 0.16);
          cDum.updateMatrix();
          carCabins.setMatrixAt(i, cDum.matrix);
          carCabins.setColorAt(i, tmpCol);

          cDum.position.set(pc.x - cosY * 0.16, pc.y + 1.16, pc.z + sinY * 0.16);
          cDum.updateMatrix();
          carGlass.setMatrixAt(i, cDum.matrix);

          for (let w = 0; w < 2; w++) {
            const ax = w === 0 ? 1.38 : -1.38;
            const wx = pc.x + cosY * ax;
            const wz = pc.z - sinY * ax;
            cDum.position.set(wx, getBaseLandY(wx, wz) + 0.34, wz);
            cDum.rotation.set(0, pc.yaw, 0);
            cDum.updateMatrix();
            carWheels.setMatrixAt(i * 2 + w, cDum.matrix);
          }
        });
        if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
        if (carCabins.instanceColor) carCabins.instanceColor.needsUpdate = true;
        root.add(carBodies, carCabins, carGlass, carWheels);
      }
    }

    // Build shared instanced riverside boulders & reed clumps (creek + park streams + K-RD gardens)
    if (rockPlacements.length) {
      const rockGeo = new THREE.DodecahedronGeometry(0.85, 1);
      const rPos = rockGeo.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        const vx = rPos.getX(i), vy = rPos.getY(i), vz = rPos.getZ(i);
        const f = 0.88 + 0.16 * Math.sin(vx * 4.3 + vz * 3.7) * Math.cos(vy * 3.9);
        rPos.setXYZ(i, vx * f, vy * f * 0.76, vz * f);
      }
      rockGeo.computeVertexNormals();
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x737067, roughness: 0.92, metalness: 0.04 });
      const rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
      rocksMesh.castShadow = true;
      rocksMesh.receiveShadow = true;
      const rDum = new THREE.Object3D();
      rockPlacements.forEach((rk, i) => {
        rDum.position.set(rk.x, rk.y, rk.z);
        rDum.rotation.set((i % 3) * 0.12, rk.rot, ((i + 1) % 3) * 0.1);
        rDum.scale.set(rk.sx, rk.sy, rk.sz);
        rDum.updateMatrix();
        rocksMesh.setMatrixAt(i, rDum.matrix);
      });
      root.add(rocksMesh);
    }

    let reedMatRef = null;
    if (reedPlacements.length) {
      const reedGeo = new THREE.ConeGeometry(0.18, 1.35, 6);
      reedGeo.translate(0, 0.65, 0);
      reedMatRef = new THREE.MeshStandardMaterial({ color: 0x4f7842, roughness: 0.9 });
      const reedsMesh = new THREE.InstancedMesh(reedGeo, reedMatRef, reedPlacements.length * 3);
      const rdDum = new THREE.Object3D();
      reedPlacements.forEach((rd, i) => {
        for (let k = 0; k < 3; k++) {
          const ang = rd.rot + k * 2.1;
          rdDum.position.set(rd.x + Math.cos(ang) * 0.18, rd.y, rd.z + Math.sin(ang) * 0.18);
          rdDum.rotation.set((k - 1) * 0.12, ang, (k === 1 ? 0.14 : -0.1));
          rdDum.scale.set(rd.scale * (0.85 + k * 0.1), rd.scale * (0.8 + k * 0.15), rd.scale * (0.85 + k * 0.1));
          rdDum.updateMatrix();
          reedsMesh.setMatrixAt(i * 3 + k, rdDum.matrix);
        }
      });
      root.add(reedsMesh);
    }

    // ---------------------------------------------------------
    // 5. Instanced Campus Greenery (Beijing Ginkgo / Plane / Pine)
    // ---------------------------------------------------------
    const treePlacements = [];
    const shrubPlacements = [];
    // Include focal ornamental trees inside Q27 landscaped roundabout island
    roundaboutTrees.forEach((rt) => treePlacements.push(rt));

    // Precompute fast exclusion polygon & polyline lists so NO tree, shrub, or lamp ever spawns inside new plazas, creek, bridges, courts, bus lot, canals, aux structures, or canopies!
    const excludedPolys = [];
    const addExclPoly = (poly, pad) => {
      if (!poly || poly.length < 3) return;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < poly.length; i++) {
        if (poly[i][0] < minX) minX = poly[i][0]; if (poly[i][0] > maxX) maxX = poly[i][0];
        if (poly[i][1] < minZ) minZ = poly[i][1]; if (poly[i][1] > maxZ) maxZ = poly[i][1];
      }
      excludedPolys.push({ poly, minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad, padSq: pad * pad });
    };
    if (data.creek && data.creek.outer) addExclPoly(data.creek.outer, 2.8);
    (data.parkStreams || []).forEach((ps) => addExclPoly(ps.polygon, 2.2));
    (data.plazas || []).forEach((pl) => addExclPoly(pl.polygon, 1.8));
    (data.canals || []).forEach((cn) => addExclPoly(cn.polygon, 4.5));
    (data.gardenPonds || []).forEach((gp) => addExclPoly(gp.polygon, gp.style === 'context-lake' ? 3.2 : 2.2));
    (data.surfaceParking || []).forEach((sp) => addExclPoly(sp.polygon, 2.0));
    if (data.sportsAndBus) {
      if (data.sportsAndBus.busLot) addExclPoly(data.sportsAndBus.busLot.polygon, 3.0);
      (data.sportsAndBus.courts || []).forEach((ct) => addExclPoly(ct.polygon, 2.8));
    }
    (data.auxStructures || []).forEach((ax) => {
      addExclPoly(ax.polygon, 3.0);
      (ax.corridors || []).forEach((cr) => addExclPoly(cr.polygon, 2.2));
    });
    (data.garageCanopies || []).forEach((gc) => addExclPoly(gc.polygon, 3.0));
    if (krdBld && krdBld.courtyardBasins) {
      krdBld.courtyardBasins.forEach((bs) => addExclPoly(bs.gardenPolygon, 2.2));
    }

    function isExcludedFromLandscape(x, z, extraPad) {
      const ep = extraPad || 0;
      for (let i = 0; i < excludedPolys.length; i++) {
        const ex = excludedPolys[i];
        if (x < ex.minX - ep || x > ex.maxX + ep || z < ex.minZ - ep || z > ex.maxZ + ep) continue;
        if (collision.pointInPolygon(x, z, ex.poly)) return true;
        const lim = Math.sqrt(ex.padSq) + ep;
        if (distToPolyEdgesSq(x, z, ex.poly) < lim * lim) return true;
      }
      // Keep clear of bridges & skybridge corridors
      const bridges = data.bridges || [];
      for (let i = 0; i < bridges.length; i++) {
        const br = bridges[i];
        const clr = (br.width || 2.8) * 0.5 + 3.2 + ep;
        if (pointToSegDistSq(x, z, br.start[0], br.start[1], br.end[0], br.end[1]) < clr * clr) return true;
      }
      const skybs = data.skybridges || [];
      for (let i = 0; i < skybs.length; i++) {
        const sb = skybs[i];
        const clr = (sb.width || 5.2) * 0.5 + 2.5 + ep;
        if (pointToSegDistSq(x, z, sb.start[0], sb.start[1], sb.end[0], sb.end[1]) < clr * clr) return true;
      }
      // Keep clear of curved stone park & woodland footpaths
      const paths = data.parkPaths || [];
      for (let i = 0; i < paths.length; i++) {
        const pp = paths[i];
        const clr = (pp.width || 2.5) * 0.5 + 1.8 + ep;
        if (distToPolylineSq(x, z, pp.points) < clr * clr) return true;
      }
      return false;
    }

    // Centerlines of all sunken basin (SINK) retaining walls, glass railings, stair cheeks & B1 boardwalk railing
    // (rail collider half-thickness is ~0.20m; callers pass desired net edge clearance + object radius + 0.25m buffer)
    const sinkRailingSegments = [
      // North retaining wall / rim (SINK_RAIL_0, cascade mouth, SINK_RAIL_1, SINK_RAIL_2 into Q13 wall)
      [SINK.nwNorthX - 0.2, SINK.minZ, 13.6, SINK.minZ],
      // NW chamfer retaining wall (SINK_RAIL_3)
      [SINK.minX, SINK.nwWestZ, SINK.nwNorthX, SINK.minZ],
      // West retaining wall (SINK_RAIL_4)
      [SINK.minX, SINK.nwWestZ - 0.2, SINK.minX, SINK.maxZ + 0.2],
      // South retaining wall (SINK_RAIL_5)
      [SINK.minX - 0.2, SINK.maxZ, 2.2, SINK.maxZ],
      // southExit B1->1F staircase west & east cheek railings (SINK_RAIL_6, SINK_RAIL_7)
      [2.2, -36.5, 2.2, SINK.maxZ],
      [12.28, -36.5, 12.02, SINK.maxZ],
      // northEntry grand staircase cheek walls & center divider (SINK_RAIL_8, 9, 10)
      [-8.5, SINK.minZ, -8.5, -65.0],
      [-1.5, SINK.minZ, -1.5, -65.0],
      [5.5, SINK.minZ, 5.5, -65.0],
      // B1 wooden boardwalk waterside railing (SINK_RAIL_11)
      [-8.35, -63.4, -8.35, -37.0],
      [-9.05, -64.0, -9.05, -37.0],
      // Q13 north elevated terrace railings & downward stair cheeks (Q13_NORTH_RAIL_0..5)
      [47.8, -80.5, 47.8, -64.0],
      [66.4, -80.5, 66.4, -64.0],
      [47.8, -80.5, 51.6, -80.5],
      [62.6, -80.5, 66.4, -80.5],
      [51.6, -95.0, 51.6, -80.5],
      [62.6, -95.0, 62.6, -80.5],
    ];
    function isNearSinkRailing(x, z, centerDist) {
      // Keep clear of northEntry (x=-8.5..5.5, z=-78..-65) & southExit (x=2.2..12.5, z=-36.5..-21.5) stair footprints
      if (x >= -8.5 - centerDist && x <= 5.5 + centerDist && z >= -78.0 - centerDist && z <= -65.0 + centerDist) return true;
      if (x >= 2.2 - centerDist && x <= 12.5 + centerDist && z >= -36.5 - centerDist && z <= -21.5 + centerDist) return true;
      const limSq = centerDist * centerDist;
      for (let i = 0; i < sinkRailingSegments.length; i++) {
        const s = sinkRailingSegments[i];
        if (pointToSegDistSq(x, z, s[0], s[1], s[2], s[3]) < limSq) return true;
      }
      return false;
    }

    function canPlaceShrub(x, z, scale) {
      const r = Math.max(0.45, 0.72 * scale);
      // Maintain >= 1.45m net clearance from all sunken basin (SINK) retaining walls, railings & stairs
      if (isNearSinkRailing(x, z, 1.45 + r + 0.25)) return false;
      // Maintain >= 1.30m net edge-to-edge clearance from already-placed shrubs
      for (let i = 0; i < shrubPlacements.length; i++) {
        const s = shrubPlacements[i];
        const sr = Math.max(0.45, 0.72 * s.scale);
        const minDist = r + sr + 1.35;
        if (Math.abs(s.x - x) < minDist && Math.abs(s.z - z) < minDist) {
          if (Math.hypot(s.x - x, s.z - z) < minDist) return false;
        }
      }
      // Maintain >= 1.30m net edge-to-edge clearance from already-placed trees
      for (let i = 0; i < treePlacements.length; i++) {
        const t = treePlacements[i];
        const tr = Math.max(0.28, 0.30 * t.scale);
        const minDist = r + tr + 1.35;
        if (Math.abs(t.x - x) < minDist && Math.abs(t.z - z) < minDist) {
          if (Math.hypot(t.x - x, t.z - z) < minDist) return false;
        }
      }
      return true;
    }

    function canPlaceTree(x, z) {
      if (isInsidePondPlaza(x, z, 2.5)) return false;
      if (isNearSinkRailing(x, z, 1.45 + 0.45 + 0.25)) return false;
      // Keep K-EXH south arrival plaza open and clean
      if (x >= -18 && x <= 102 && z >= -368 && z <= -320) return false;
      if (isExcludedFromLandscape(x, z, 0.4)) return false;
      if (!collision.isClearOfBuildingsAndWater(x, z, 4.6)) return false;
      if (collision.isNearAnyRoad(x, z, 2.2)) return false;
      // Avoid crowding spawn plazas & landmark camera sightlines (M / K / J)
      const zSpawns = (data.meta && data.meta.zoneSpawns) || { M: data.meta.spawn };
      for (const key in zSpawns) {
        const sp = zSpawns[key];
        if (sp && Math.hypot(x - sp.x, z - sp.z) < 10.5) return false;
      }
      const lms = data.landmarks || [];
      for (let i = 0; i < lms.length; i++) {
        const lm = lms[i];
        if ((lm.zone === 'K' || lm.zone === 'J') && Math.hypot(x - lm.pos[0], z - lm.pos[1]) < 11.5) {
          return false;
        }
      }
      // Avoid existing trees too close
      for (let i = 0; i < treePlacements.length; i++) {
        const t = treePlacements[i];
        if (Math.abs(t.x - x) < 7.5 && Math.abs(t.z - z) < 7.5) {
          if (Math.hypot(t.x - x, t.z - z) < 7.5) return false;
        }
      }
      // Maintain >= 1.30m net edge-to-edge clearance from any already-placed shrubs
      for (let i = 0; i < shrubPlacements.length; i++) {
        const s = shrubPlacements[i];
        const sr = Math.max(0.45, 0.72 * s.scale);
        const minDist = 0.45 + sr + 1.35;
        if (Math.abs(s.x - x) < minDist && Math.abs(s.z - z) < minDist) {
          if (Math.hypot(s.x - x, s.z - z) < minDist) return false;
        }
      }
      return true;
    }

    // A0. Dedicated Q13-Q16 Restored Woodland Creekside Grove (lush shaded trees & shrubs flanking the S-shaped creek!)
    if (creekSmoothPts.length >= 2) {
      for (let attempt = 0; attempt < 220; attempt++) {
        const tx = -58 + rng() * 62;
        const tz = -150 + rng() * 67;
        if (canPlaceTree(tx, tz)) {
          const roll = rng();
          treePlacements.push({
            x: tx, z: tz,
            scale: 0.85 + rng() * 0.46,
            rot: rng() * Math.PI * 2,
            kind: roll < 0.34 ? 'ginkgo' : (roll < 0.62 ? 'plane' : 'pine'),
          });
        }
      }
      for (let attempt = 0; attempt < 110; attempt++) {
        const sx = -56 + rng() * 58;
        const sz = -148 + rng() * 65;
        if (!isInsidePondPlaza(sx, sz, 1.0) && !isExcludedFromLandscape(sx, sz, -0.8)
          && collision.isClearOfBuildingsAndWater(sx, sz, 2.4) && !collision.isNearAnyRoad(sx, sz, 1.0)) {
          const scale = 0.65 + rng() * 0.55;
          if (canPlaceShrub(sx, sz, scale)) {
            shrubPlacements.push({ x: sx, z: sz, scale });
          }
        }
      }
    }

    // A. Street trees along major named roads (地锦路 / 景天路 / 稻香湖路辅路 / 文松路 / 紫雀路)
    (data.roads || []).forEach((r) => {
      if (r.type !== 'street' && r.type !== 'arterial') return;
      const spacing = 21.0;
      const offset = r.width * 0.5 + 3.4;
      for (let k = 0; k < r.points.length - 1; k++) {
        const a = r.points[k], b = r.points[k + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < spacing * 0.7) continue;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux;
        const count = Math.floor(len / spacing);
        for (let i = 1; i <= count; i++) {
          const t = (i - 0.5) / count;
          const bx = a[0] + dx * t;
          const bz = a[1] + dz * t;
          if (bx < -680 || bx > 420 || bz < -750 || bz > 315) continue;
          for (const side of [-1, 1]) {
            const tx = bx + nx * offset * side;
            const tz = bz + nz * offset * side;
            if (canPlaceTree(tx, tz)) {
              treePlacements.push({
                x: tx, z: tz,
                scale: 0.92 + rng() * 0.34,
                rot: rng() * Math.PI * 2,
                kind: rng() < 0.32 ? 'ginkgo' : 'plane',
              });
            }
          }
        }
      }
    });

    // B. Central Park & J-zone Greenbelt lush groves (dynamic polygon bounding box!)
    (data.parks || []).forEach((pk) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      pk.polygon.forEach((p) => {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
      });
      const isJ = pk.zone === 'J';
      const treeAttempts = isJ ? 45 : 240;
      const shrubAttempts = isJ ? 28 : 160;
      for (let attempt = 0; attempt < treeAttempts; attempt++) {
        const x = minX + rng() * (maxX - minX);
        const z = minZ + rng() * (maxZ - minZ);
        if (!collision.pointInPolygon(x, z, pk.polygon)) continue;
        if (canPlaceTree(x, z)) {
          const roll = rng();
          treePlacements.push({
            x, z,
            scale: 0.88 + rng() * 0.52,
            rot: rng() * Math.PI * 2,
            kind: roll < 0.25 ? 'ginkgo' : (roll < 0.5 ? 'pine' : 'plane'),
          });
        }
      }
      for (let attempt = 0; attempt < shrubAttempts; attempt++) {
        const x = minX + rng() * (maxX - minX);
        const z = minZ + rng() * (maxZ - minZ);
        if (!collision.pointInPolygon(x, z, pk.polygon)) continue;
        if (!isExcludedFromLandscape(x, z, -0.6) && collision.isClearOfBuildingsAndWater(x, z, 2.5) && !collision.isNearAnyRoad(x, z, 1.0)) {
          const scale = 0.7 + rng() * 0.65;
          if (canPlaceShrub(x, z, scale)) {
            shrubPlacements.push({ x, z, scale });
          }
        }
      }
    });

    // C. Courtyard & general campus landscaped lawns across M, K, and J parcels
    const allParcels = (data.parcels && data.parcels.length)
      ? data.parcels
      : [{ id: 'M', polygon: data.parcel }];
    allParcels.forEach((pc) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      pc.polygon.forEach((p) => {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
      });
      const attempts = pc.id === 'M' ? 860 : 420;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const x = minX + rng() * (maxX - minX);
        const z = minZ + rng() * (maxZ - minZ);
        if (!collision.pointInPolygon(x, z, pc.polygon)) continue;
        if (canPlaceTree(x, z)) {
          const roll = rng();
          treePlacements.push({
            x, z,
            scale: 0.82 + rng() * 0.45,
            rot: rng() * Math.PI * 2,
            kind: roll < 0.22 ? 'ginkgo' : (roll < 0.44 ? 'pine' : 'plane'),
          });
        }
      }
    });

    // D. Waterside accent shrubs (strictly on grassy banks, never on paved plaza!)
    if (data.water) {
      const wc = data.water.center;
      for (let k = 0; k < 26; k++) {
        const ang = (k / 26) * Math.PI * 2;
        const x = wc[0] + Math.cos(ang) * (31 + rng() * 4);
        const z = wc[1] + Math.sin(ang) * (29 + rng() * 4);
        if (!isInsidePondPlaza(x, z, -1.0) && collision.isClearOfBuildingsAndWater(x, z, 2.2) && !collision.isNearAnyRoad(x, z, 0.8) && x < -12) {
          const scale = 0.72 + rng() * 0.45;
          if (canPlaceShrub(x, z, scale)) {
            shrubPlacements.push({ x, z, scale });
          }
        }
      }
    }

    // Build Rich Organic Multi-Cluster InstancedMeshes (smooth high-subdivision crowns + colorful flower accents)
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.27, 4.0, 9);
    const branchGeo = new THREE.CylinderGeometry(0.06, 0.12, 1.8, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.96 });
    const leafClusterGeo = createOrganicCanopyGeo(1.75, 42);
    const leafClusterGeo2 = createOrganicCanopyGeo(1.5, 99);
    const pineTierGeo = new THREE.ConeGeometry(2.15, 2.75, 12);

    const planeMat = new THREE.MeshStandardMaterial({ color: 0x355c2d, roughness: 0.88 });
    const planeMatAlt = new THREE.MeshStandardMaterial({ color: 0x456e35, roughness: 0.88 });
    const ginkgoMat = new THREE.MeshStandardMaterial({ color: 0xbe8d22, roughness: 0.84 });
    const ginkgoMatAlt = new THREE.MeshStandardMaterial({ color: 0xd6a72e, roughness: 0.84 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x224428, roughness: 0.9 });
    const pineMatTop = new THREE.MeshStandardMaterial({ color: 0x2d5432, roughness: 0.9 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePlacements.length);
    const branches = new THREE.InstancedMesh(branchGeo, trunkMat, treePlacements.length * 2);
    trunks.castShadow = true;
    trunks.receiveShadow = true;

    const planesList = treePlacements.filter((t) => t.kind === 'plane');
    const ginkgosList = treePlacements.filter((t) => t.kind === 'ginkgo');
    const pinesList = treePlacements.filter((t) => t.kind === 'pine');

    const planeMesh = new THREE.InstancedMesh(leafClusterGeo, planeMat, Math.max(1, planesList.length * 2));
    const planeMeshTop = new THREE.InstancedMesh(leafClusterGeo2, planeMatAlt, Math.max(1, planesList.length * 2));
    const ginkgoMesh = new THREE.InstancedMesh(leafClusterGeo, ginkgoMat, Math.max(1, ginkgosList.length * 2));
    const ginkgoMeshTop = new THREE.InstancedMesh(leafClusterGeo2, ginkgoMatAlt, Math.max(1, ginkgosList.length * 2));
    const pineMesh = new THREE.InstancedMesh(pineTierGeo, pineMat, Math.max(1, pinesList.length * 2));
    const pineMeshTop = new THREE.InstancedMesh(pineTierGeo, pineMatTop, Math.max(1, pinesList.length));
    [planeMesh, planeMeshTop, ginkgoMesh, ginkgoMeshTop, pineMesh, pineMeshTop].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
    });

    const dummy = new THREE.Object3D();
    treePlacements.forEach((t, i) => {
      const ty = getDem(t.x, t.z);
      t.y = ty;
      if (collision && collision.addCircleCollider) {
        collision.addCircleCollider(t.x, t.z, Math.max(0.28, 0.30 * t.scale), 'tree');
      }
      dummy.position.set(t.x, ty + 1.95 * t.scale, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Subtle Y-branches reaching into canopy
      const ca = Math.cos(t.rot), sa = Math.sin(t.rot);
      dummy.position.set(t.x + ca * 0.35 * t.scale, ty + 3.65 * t.scale, t.z + sa * 0.35 * t.scale);
      dummy.rotation.set(0.45 * sa, t.rot, -0.45 * ca);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      branches.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x - ca * 0.32 * t.scale, ty + 3.75 * t.scale, t.z - sa * 0.32 * t.scale);
      dummy.rotation.set(-0.42 * sa, t.rot, 0.42 * ca);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      branches.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    planesList.forEach((t, i) => {
      const ty = t.y || 0;
      const ca = Math.cos(t.rot), sa = Math.sin(t.rot);
      dummy.position.set(t.x + ca * 0.95 * t.scale, ty + 4.45 * t.scale, t.z + sa * 0.95 * t.scale);
      dummy.rotation.set(0.12, t.rot, 0.08);
      dummy.scale.set(t.scale * 0.96, t.scale * 0.88, t.scale * 0.96);
      dummy.updateMatrix();
      planeMesh.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x - ca * 0.85 * t.scale, ty + 4.65 * t.scale, t.z - sa * 0.85 * t.scale);
      dummy.rotation.set(-0.08, t.rot + 2.1, -0.06);
      dummy.scale.set(t.scale * 0.9, t.scale * 0.84, t.scale * 0.92);
      dummy.updateMatrix();
      planeMesh.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.set(t.x - sa * 0.65 * t.scale, ty + 5.15 * t.scale, t.z + ca * 0.65 * t.scale);
      dummy.rotation.set(0.06, t.rot + 1.1, 0.05);
      dummy.scale.set(t.scale * 0.95, t.scale * 0.9, t.scale * 0.95);
      dummy.updateMatrix();
      planeMeshTop.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x + sa * 0.3 * t.scale, ty + 5.75 * t.scale, t.z - ca * 0.3 * t.scale);
      dummy.rotation.set(0, t.rot + 0.4, 0);
      dummy.scale.set(t.scale * 0.88, t.scale * 0.88, t.scale * 0.88);
      dummy.updateMatrix();
      planeMeshTop.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    ginkgosList.forEach((t, i) => {
      const ty = t.y || 0;
      const ca = Math.cos(t.rot), sa = Math.sin(t.rot);
      dummy.position.set(t.x + ca * 0.6 * t.scale, ty + 4.45 * t.scale, t.z + sa * 0.6 * t.scale);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale * 0.85, t.scale * 0.92, t.scale * 0.85);
      dummy.updateMatrix();
      ginkgoMesh.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x - ca * 0.55 * t.scale, ty + 4.8 * t.scale, t.z - sa * 0.55 * t.scale);
      dummy.rotation.set(0, t.rot + 2.1, 0);
      dummy.scale.set(t.scale * 0.82, t.scale * 0.94, t.scale * 0.82);
      dummy.updateMatrix();
      ginkgoMesh.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.set(t.x - sa * 0.45 * t.scale, ty + 5.4 * t.scale, t.z + ca * 0.45 * t.scale);
      dummy.rotation.set(0, t.rot + 1.0, 0);
      dummy.scale.set(t.scale * 0.8, t.scale * 1.02, t.scale * 0.8);
      dummy.updateMatrix();
      ginkgoMeshTop.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x, ty + 6.15 * t.scale, t.z);
      dummy.rotation.set(0, t.rot + 1.7, 0);
      dummy.scale.set(t.scale * 0.68, t.scale * 1.05, t.scale * 0.68);
      dummy.updateMatrix();
      ginkgoMeshTop.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    pinesList.forEach((t, i) => {
      const ty = t.y || 0;
      dummy.position.set(t.x, ty + 3.1 * t.scale, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale * 1.05, t.scale * 0.95, t.scale * 1.05);
      dummy.updateMatrix();
      pineMesh.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(t.x, ty + 4.7 * t.scale, t.z);
      dummy.rotation.set(0, t.rot + 0.5, 0);
      dummy.scale.set(t.scale * 0.84, t.scale * 0.92, t.scale * 0.84);
      dummy.updateMatrix();
      pineMesh.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.set(t.x, ty + 6.2 * t.scale, t.z);
      dummy.rotation.set(0, t.rot + 1.0, 0);
      dummy.scale.set(t.scale * 0.6, t.scale * 0.88, t.scale * 0.6);
      dummy.updateMatrix();
      pineMeshTop.setMatrixAt(i, dummy.matrix);
    });

    root.add(trunks);
    root.add(branches);
    if (planesList.length) { root.add(planeMesh); root.add(planeMeshTop); }
    if (ginkgosList.length) { root.add(ginkgoMesh); root.add(ginkgoMeshTop); }
    if (pinesList.length) { root.add(pineMesh); root.add(pineMeshTop); }

    let shrubMatRef = null;
    if (shrubPlacements.length) {
      const shrubGeo = createOrganicCanopyGeo(0.82, 131);
      shrubGeo.scale(1.18, 0.66, 1.18);
      shrubMatRef = new THREE.MeshStandardMaterial({ color: 0x355c2b, roughness: 0.9 });
      const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMatRef, shrubPlacements.length);
      shrubs.receiveShadow = true;
      shrubPlacements.forEach((s, i) => {
        const sy = getDem(s.x, s.z);
        if (collision && collision.addCircleCollider) {
          collision.addCircleCollider(s.x, s.z, Math.max(0.45, 0.72 * s.scale), 'shrub');
        }
        dummy.position.set(s.x, sy + 0.32 * s.scale, s.z);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(s.scale, s.scale, s.scale);
        dummy.updateMatrix();
        shrubs.setMatrixAt(i, dummy.matrix);
      });
      root.add(shrubs);
    }

    // Architectural stone planter beds with ornamental blooms framing the 1F south plaza rim (north woodland restored!)
    const planterStoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ad, roughness: 0.8 });
    const plazaHedgeMat = new THREE.MeshStandardMaterial({ color: 0x3a6331, roughness: 0.92 });
    const bloomPalette = [0xd46a7e, 0xe8b24c, 0x9b7cc4, 0xe08460];
    const plazaFlowerGroup = new THREE.Group();
    const plazaFlowerMats = [];
    const plazaBeds = [
      { pos: [-14, -17], size: [11, 2.4] },
    ];
    plazaBeds.forEach((pb, bi) => {
      const pby = getDem(pb.pos[0], pb.pos[1]);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(pb.size[0], 0.48, pb.size[1]), planterStoneMat);
      bed.position.set(pb.pos[0], pby + 0.26, pb.pos[1]);
      bed.castShadow = true;
      bed.receiveShadow = true;
      root.add(bed);

      const hedge = new THREE.Mesh(
        new THREE.BoxGeometry(pb.size[0] - 0.5, 0.38, pb.size[1] - 0.5),
        plazaHedgeMat
      );
      hedge.position.set(pb.pos[0], pby + 0.58, pb.pos[1]);
      root.add(hedge);

      // Colorful flower accents tucked into the planter hedge
      const fMat = new THREE.MeshStandardMaterial({ color: bloomPalette[bi % bloomPalette.length], roughness: 0.78 });
      plazaFlowerMats.push(fMat);
      const fGeo = new THREE.SphereGeometry(0.22, 8, 6);
      const count = 10;
      for (let k = 0; k < count; k++) {
        const fl = new THREE.Mesh(fGeo, fMat);
        const fx = pb.pos[0] + (rng() - 0.5) * (pb.size[0] - 1.2);
        const fz = pb.pos[1] + (rng() - 0.5) * (pb.size[1] - 1.2);
        fl.position.set(fx, pby + 0.8 + rng() * 0.08, fz);
        fl.scale.set(1.2, 0.7, 1.2);
        plazaFlowerGroup.add(fl);
      }
    });
    root.add(plazaFlowerGroup);

    // ---------------------------------------------------------
    // 5.5 Dynamic Seasonal Weather Particle System (Winter Snow / Spring Petals / Autumn Leaves)
    // ---------------------------------------------------------
    function createSoftParticleTex() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      return tex;
    }

    const WEATHER_MAX = isLowQuality ? 900 : 2200;
    const W_BOX = 96;
    const W_H = 30;
    const wPositions = new Float32Array(WEATHER_MAX * 3);
    const wSeeds = new Float32Array(WEATHER_MAX * 3); // fallSpeed, swayPhase, swayAmp
    for (let i = 0; i < WEATHER_MAX; i++) {
      wPositions[i * 3] = (rng() - 0.5) * W_BOX;
      wPositions[i * 3 + 1] = rng() * W_H - 2;
      wPositions[i * 3 + 2] = (rng() - 0.5) * W_BOX;
      wSeeds[i * 3] = 0.7 + rng() * 0.8;
      wSeeds[i * 3 + 1] = rng() * Math.PI * 2;
      wSeeds[i * 3 + 2] = 0.5 + rng() * 1.1;
    }
    const weatherGeo = new THREE.BufferGeometry();
    weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPositions, 3));
    weatherGeo.setAttribute('aSeed', new THREE.BufferAttribute(wSeeds, 3));
    const initialBufH = (typeof window !== 'undefined'
      ? (window.innerHeight || 720) * Math.min(window.devicePixelRatio || 1, 2)
      : 720);
    const weatherMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0.0 },
        uPlayerPos: { value: new THREE.Vector3() },
        uBoxSize: { value: W_BOX },
        uBoxHeight: { value: W_H },
        uFallSpeed: { value: 2.8 },
        uWind: { value: new THREE.Vector2(1.35, 0.65) },
        uColor: { value: new THREE.Color(0xffffff) },
        uPointSize: { value: 0.34 },
        uOpacity: { value: 0.9 },
        uMap: { value: createSoftParticleTex() },
        uScale: { value: initialBufH * 0.5 },
      },
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform vec3 uPlayerPos;
        uniform float uBoxSize;
        uniform float uBoxHeight;
        uniform float uFallSpeed;
        uniform vec2 uWind;
        uniform float uPointSize;
        uniform float uScale;
        varying float vFade;

        void main() {
          float fallMul = aSeed.x;
          float phase = aSeed.y;
          float amp = aSeed.z;
          float halfBox = uBoxSize * 0.5;

          float wx = position.x + uWind.x * uTime - cos(uTime * 1.4 + phase) * (amp * 0.72);
          float wy = position.y - uFallSpeed * fallMul * uTime;
          float wz = position.z + uWind.y * uTime + sin(uTime * 1.1 + phase) * (amp * 0.72);

          float relX = mod(wx - uPlayerPos.x + halfBox, uBoxSize) - halfBox;
          float relZ = mod(wz - uPlayerPos.z + halfBox, uBoxSize) - halfBox;
          float minY = uPlayerPos.y - 4.0;
          float relY = mod(wy - minY, uBoxHeight);

          vec3 worldPos = vec3(uPlayerPos.x + relX, minY + relY, uPlayerPos.z + relZ);
          vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(uPointSize * (uScale / max(0.5, -mvPosition.z)), 1.0, 64.0);

          float edgeXZ = 1.0 - smoothstep(halfBox * 0.78, halfBox, max(abs(relX), abs(relZ)));
          float edgeY = smoothstep(0.0, 2.0, relY) * (1.0 - smoothstep(uBoxHeight - 2.5, uBoxHeight, relY));
          vFade = edgeXZ * edgeY;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform sampler2D uMap;
        varying float vFade;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * uOpacity * vFade;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(uColor * tex.rgb, alpha);
        }
      `,
    });
    const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
    weatherPoints.frustumCulled = false;
    weatherPoints.visible = false;
    scene.add(weatherPoints);
    let weatherActiveCount = 0;

    // ---------------------------------------------------------
    // 6. Campus Lamp Posts + Pooled Night PointLights
    // ---------------------------------------------------------
    const lampPositions = [];
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 4.6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x374049, roughness: 0.5, metalness: 0.65 });
    const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xf4f0e6,
      emissive: new THREE.Color(0xffcf86),
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });

    function addLampIfValid(x, z) {
      if (isExcludedFromLandscape(x, z, -0.5)) return;
      if (!collision.isClearOfBuildingsAndWater(x, z, 2.0)) return;
      if (collision.isNearAnyRoad(x, z, 0.7)) return;
      // Keep >= 1.45m net clearance from all sunken basin (SINK) retaining walls, railings & stairs
      if (isNearSinkRailing(x, z, 1.95)) return;
      for (let i = 0; i < lampPositions.length; i++) {
        if (Math.hypot(lampPositions[i].x - x, lampPositions[i].z - z) < 20) return;
      }
      // Maintain >= 1.30m net edge-to-edge clearance from all placed trees and shrubs
      const lampR = 0.18;
      for (let i = 0; i < treePlacements.length; i++) {
        const t = treePlacements[i];
        const tr = Math.max(0.28, 0.30 * t.scale);
        const minDist = lampR + tr + 1.35;
        if (Math.abs(t.x - x) < minDist && Math.abs(t.z - z) < minDist) {
          if (Math.hypot(t.x - x, t.z - z) < minDist) return;
        }
      }
      for (let i = 0; i < shrubPlacements.length; i++) {
        const s = shrubPlacements[i];
        const sr = Math.max(0.45, 0.72 * s.scale);
        const minDist = lampR + sr + 1.35;
        if (Math.abs(s.x - x) < minDist && Math.abs(s.z - z) < minDist) {
          if (Math.hypot(s.x - x, s.z - z) < minDist) return;
        }
      }
      lampPositions.push({ x, z });
    }

    // Around sunken pond 1F rim promenade (kept >= 1.85m clear of all SINK retaining walls & railings)
    if (data.water) {
      [
        [-24.0, -18.8],
        [-50.0, -18.8],
        [-69.0, -34.0],
        [-53.0, -67.0],
        [-30.0, -80.6],
      ].forEach((p) => addLampIfValid(p[0], p[1]));
    }
    (data.courtyards || []).forEach((ct) => {
      addLampIfValid(ct.center[0] + 10, ct.center[1] + 10);
      addLampIfValid(ct.center[0] - 10, ct.center[1] - 10);
    });
    (data.roads || []).forEach((r) => {
      if (r.type !== 'street' && r.type !== 'campus_ring' && r.type !== 'campus_road') return;
      const off = r.width * 0.5 + 1.4;
      for (let k = 0; k < r.points.length - 1; k += 2) {
        const a = r.points[k], b = r.points[k + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        const mx = (a[0] + b[0]) * 0.5 + (-dz / len) * off;
        const mz = (a[1] + b[1]) * 0.5 + (dx / len) * off;
        if (mx > -660 && mx < 375 && mz > -720 && mz < 275) {
          addLampIfValid(mx, mz);
        }
      }
    });
    // Subtle lamps framing K-EXH front arrival plaza
    [[12, -330], [42, -330], [72, -330], [142, -412], [142, -478]].forEach((p) => addLampIfValid(p[0], p[1]));

    const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, Math.max(1, lampPositions.length));
    const lampBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, lampPositions.length));
    lampPoles.castShadow = false;
    // Place lamp poles at real ground height (supports sunken B1 waterside lamps!)
    lampPositions.forEach((lp, i) => {
      if (collision && collision.addCircleCollider) {
        collision.addCircleCollider(lp.x, lp.z, 0.18, 'lamp');
      }
      const gy = collision.getGroundHeight ? collision.getGroundHeight(lp.x, lp.z) : 0;
      lp.y = gy;
      dummy.position.set(lp.x, gy + 2.3, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x, gy + 4.75, lp.z);
      dummy.updateMatrix();
      lampBulbs.setMatrixAt(i, dummy.matrix);
    });
    if (lampPositions.length) {
      root.add(lampPoles);
      root.add(lampBulbs);
    }

    // Pool of 5 real PointLights that dynamically jump to the nearest lamps to player at dusk/night
    const lampLightPool = [];
    for (let i = 0; i < 5; i++) {
      const pl = new THREE.PointLight(0xffcb80, 0.0, 32, 1.8);
      scene.add(pl);
      lampLightPool.push(pl);
    }
    const LAMP_POOL_K = lampLightPool.length;
    const lampTopIdx = new Int32Array(LAMP_POOL_K);
    const lampTopD2 = new Float64Array(LAMP_POOL_K);
    const LAMP_MAX_D2 = 90 * 90;
    const LAMP_MOVE_THRESH_SQ = 0.8 * 0.8;
    let lastLampPlayerX = Infinity;
    let lastLampPlayerZ = Infinity;
    let lampNeedsUpdate = true;
    let activeLampIntensity = 0.0;

    scene.add(root);

    function applyAtmosphere(mode, season, renderer) {
      const p = PRESETS[mode] || PRESETS.day;
      const sp = SEASON_PALETTES[season] || SEASON_PALETTES.autumn;
      const isWinter = season === 'winter';
      const isDay = mode === 'day';

      const topCol = new THREE.Color(p.top);
      const horCol = new THREE.Color(p.horizon);
      const fogCol = new THREE.Color(p.fogCol);
      const gndCol = new THREE.Color(p.ground);

      // Blend seasonal atmospheric hue (crisp winter snow-sky, rich summer azure, gentle spring warmth)
      if (isWinter && isDay) {
        topCol.lerp(new THREE.Color(sp.topBlend), 0.72);
        horCol.lerp(new THREE.Color(sp.horBlend), 0.68);
        fogCol.lerp(new THREE.Color(0xdbe4ee), 0.72);
        gndCol.setHex(0xdbe4ee);
      } else if (isWinter && mode === 'dusk') {
        topCol.lerp(new THREE.Color(0x3a4a66), 0.45);
        horCol.lerp(new THREE.Color(0xcfa5a8), 0.42);
        fogCol.lerp(new THREE.Color(0x9b8e9e), 0.45);
      } else if (isWinter && mode === 'night') {
        topCol.lerp(new THREE.Color(0x162235), 0.5);
        horCol.lerp(new THREE.Color(0x283952), 0.55);
        fogCol.lerp(new THREE.Color(0x203047), 0.55);
      } else if (sp.topBlend && isDay) {
        topCol.lerp(new THREE.Color(sp.topBlend), 0.35);
      }

      skyDome.material.uniforms.uTopColor.value.copy(topCol);
      skyDome.material.uniforms.uHorizonColor.value.copy(horCol);
      skyDome.material.uniforms.uGroundColor.value.copy(gndCol);
      skyDome.material.uniforms.uSunDir.value.copy(p.sunDir);
      skyDome.material.uniforms.uSunColor.value.setHex(isWinter && isDay ? 0xf2f6ff : p.sunCol);
      skyDome.material.uniforms.uSunGlow.value = isWinter && isDay ? 0.14 : p.sunGlow;
      skyDome.material.uniforms.uStarAlpha.value = isWinter ? p.star * 0.25 : p.star;
      skyDome.material.uniforms.uCloudColor.value.setHex(isWinter && isDay ? 0xeef3f8 : p.cloudCol);
      skyDome.material.uniforms.uCloudShade.value.setHex(isWinter && isDay ? 0xb4c2d0 : p.cloudShade);
      skyDome.material.uniforms.uCloudAlpha.value = Math.max(0, Math.min(1, p.cloudAlpha + sp.cloudBoost));

      if (renderer) {
        cachedRenderer = renderer;
        const envKey = mode + '_' + (isWinter ? 'w' : 'n');
        if (!envMapCache[envKey]) {
          envMapCache[envKey] = createEnvMapForPreset(renderer, {
            top: topCol.getHex(),
            horizon: horCol.getHex(),
            hemiGnd: isWinter ? 0xaab6c4 : p.hemiGnd,
            sunCol: isWinter && isDay ? 0xf2f6ff : p.sunCol,
            sunDir: p.sunDir,
          });
        }
        if (envMapCache[envKey]) {
          scene.environment = envMapCache[envKey].texture;
        }
        renderer.toneMappingExposure = isWinter && isDay ? 0.94 : p.exposure;
      }

      hemiLight.color.setHex(isWinter && isDay ? 0xdde8f5 : p.hemiSky);
      hemiLight.groundColor.setHex(isWinter ? (mode === 'night' ? 0x263242 : 0x9aa8b8) : p.hemiGnd);
      hemiLight.intensity = isWinter && isDay ? 0.72 : p.hemiInt;

      sunLight.color.setHex(isWinter && isDay ? 0xf0f5ff : p.sunCol);
      sunLight.intensity = isWinter && isDay ? 0.95 : p.sunInt;
      currentSunOffset.copy(p.sunDir).multiplyScalar(145);

      fillLight.color.setHex(p.fillCol);
      fillLight.intensity = p.fillInt;

      fog.color.copy(fogCol);
      fog.density = p.fogDens * sp.fogMul;
      if (!scene.background) scene.background = new THREE.Color();
      scene.background.copy(horCol);

      // Water tone blends preset brightness with season tint
      const wCol = new THREE.Color(p.waterCol);
      if (isDay) wCol.lerp(new THREE.Color(sp.waterTint), 0.75);
      else if (isWinter) wCol.lerp(new THREE.Color(0x284359), 0.45);
      waterMat.color.copy(wCol);
      waterMat.opacity = isWinter ? 0.92 : p.waterOp;
      waterMat.roughness = isWinter ? 0.16 : 0.08;

      if (canalWaterMat) {
        const cCol = new THREE.Color(isWinter ? 0x4b748a : 0x1a6e66);
        if (mode === 'dusk') cCol.lerp(new THREE.Color(0x274552), 0.55);
        else if (mode === 'night') cCol.lerp(new THREE.Color(0x0b1f29), 0.75);
        canalWaterMat.color.copy(cCol);
        canalWaterMat.opacity = isWinter ? 0.94 : 0.89;
        canalWaterMat.roughness = isWinter ? 0.18 : 0.10;
      }
      if (krdWaterMat) {
        const kCol = new THREE.Color(isWinter ? 0x426880 : 0x163f52);
        if (mode === 'dusk') kCol.lerp(new THREE.Color(0x21394a), 0.5);
        else if (mode === 'night') kCol.lerp(new THREE.Color(0x0a1824), 0.72);
        krdWaterMat.color.copy(kCol);
        krdWaterMat.roughness = isWinter ? 0.16 : 0.06;
      }

      bulbMat.emissiveIntensity = p.lampEm;
      bridgeBollardMats.forEach((m) => { m.emissiveIntensity = p.lampEm * 0.85; });
      activeLampIntensity = p.lampLightInt;
      lampNeedsUpdate = true;
      if (activeLampIntensity <= 0.01) {
        lampLightPool.forEach((l) => { l.intensity = 0; });
      }
    }

    function setLightingMode(mode, renderer) {
      currentTimeMode = PRESETS[mode] ? mode : 'day';
      applyAtmosphere(currentTimeMode, currentSeason, renderer || cachedRenderer);
    }

    function setSeason(season, renderer) {
      const key = SEASON_PALETTES[season] ? season : 'autumn';
      currentSeason = key;
      const sp = SEASON_PALETTES[key];

      // 1. Update DEM terrain vertex colors & swap to powdery snow ground texture in winter!
      const isWinter = key === 'winter';
      if (demMatRef) {
        demMatRef.map = isWinter ? snowTexRef : grassTexRef;
        demMatRef.roughness = isWinter ? 0.82 : 0.95;
        demMatRef.needsUpdate = true;
      }
      const cOut = new THREE.Color(sp.outerGrass);
      const cPar = new THREE.Color(sp.parcelGrass);
      const cPrk = new THREE.Color(sp.parkGrass);
      if (demGeoRef && demZoneTypes) {
        const colAttr = demGeoRef.attributes.color;
        for (let i = 0; i < demZoneTypes.length; i++) {
          const zt = demZoneTypes[i];
          const c = zt === 2 ? cPrk : (zt === 1 ? cPar : cOut);
          colAttr.setXYZ(i, c.r, c.g, c.b);
        }
        colAttr.needsUpdate = true;
      }
      if (creekTerrainGeoRef && creekTerrainZoneTypes) {
        const fColAttr = creekTerrainGeoRef.attributes.color;
        for (let i = 0; i < creekTerrainZoneTypes.length; i++) {
          const zt = creekTerrainZoneTypes[i];
          const c = zt === 2 ? cPrk : (zt === 1 ? cPar : cOut);
          fColAttr.setXYZ(i, c.r, c.g, c.b);
        }
        fColAttr.needsUpdate = true;
      }
      if (skirtMatRef) {
        skirtMatRef.map = isWinter ? snowTexRef : grassTexRef;
        skirtMatRef.color.setHex(sp.skirt);
        skirtMatRef.needsUpdate = true;
      }
      plazaStoneMat.color.setHex(sp.plazaTint);
      sinkFloorMat.color.setHex(sp.plazaTint);
      seasonalPlazaMats.forEach((entry) => {
        const col = new THREE.Color(entry.baseHex);
        if (isWinter) col.lerp(new THREE.Color(0xe6ecf3), 0.55);
        entry.mat.color.copy(col);
      });
      sportsCourtMats.forEach((m) => {
        m.color.setHex(isWinter ? 0xdde6f0 : 0xffffff);
      });

      // 2. Update all foliage, shrubs, reeds & plaza flowerbeds
      planeMat.color.setHex(sp.plane1);
      planeMatAlt.color.setHex(sp.plane2);
      ginkgoMat.color.setHex(sp.ginkgo1);
      ginkgoMatAlt.color.setHex(sp.ginkgo2);
      pineMat.color.setHex(sp.pine1);
      pineMatTop.color.setHex(sp.pine2);
      if (shrubMatRef) shrubMatRef.color.setHex(sp.shrub);
      if (reedMatRef) reedMatRef.color.setHex(isWinter ? 0x9aa498 : (key === 'autumn' ? 0x8b7e48 : sp.shrub));
      plazaHedgeMat.color.setHex(sp.shrub);
      plazaFlowerGroup.visible = !!sp.showFlowers;
      plazaFlowerMats.forEach((m, i) => m.color.setHex(sp.flowers[i % sp.flowers.length]));

      // 3. Fountain & cascade white-water visibility (frozen/paused in snowy winter)
      if (fountainParts.sprayGroup) {
        fountainParts.sprayGroup.visible = !!sp.showFountain;
      }
      if (cascadeFoamGroup) {
        cascadeFoamGroup.visible = !!sp.showFountain;
      }

      // 4. Configure seasonal GPU weather particle system (snow / spring petals / autumn leaves)
      const wu = weatherMat.uniforms;
      if (sp.weather === 'snow') {
        weatherActiveCount = WEATHER_MAX;
        weatherGeo.setDrawRange(0, weatherActiveCount);
        wu.uColor.value.setHex(0xffffff);
        wu.uPointSize.value = 0.38;
        wu.uOpacity.value = 0.92;
        wu.uFallSpeed.value = 2.8;
        wu.uWind.value.set(1.35, 0.65);
        weatherPoints.visible = true;
      } else if (sp.weather === 'petals') {
        weatherActiveCount = Math.min(WEATHER_MAX, isLowQuality ? 260 : 420);
        weatherGeo.setDrawRange(0, weatherActiveCount);
        wu.uColor.value.setHex(0xffc9d9);
        wu.uPointSize.value = 0.28;
        wu.uOpacity.value = 0.85;
        wu.uFallSpeed.value = 1.15;
        wu.uWind.value.set(1.65, 0.5);
        weatherPoints.visible = true;
      } else if (sp.weather === 'leaves') {
        weatherActiveCount = Math.min(WEATHER_MAX, isLowQuality ? 280 : 460);
        weatherGeo.setDrawRange(0, weatherActiveCount);
        wu.uColor.value.setHex(0xe8b230);
        wu.uPointSize.value = 0.34;
        wu.uOpacity.value = 0.88;
        wu.uFallSpeed.value = 1.55;
        wu.uWind.value.set(1.25, 0.5);
        weatherPoints.visible = true;
      } else {
        weatherActiveCount = 0;
        weatherPoints.visible = false;
      }

      // 5. Refresh atmosphere & reflections
      applyAtmosphere(currentTimeMode, currentSeason, renderer || cachedRenderer);
    }

    function update(dt, elapsed, playerPos) {
      // Keep sky dome centered on player so it never gets clipped by camera.far at distant campus edges (J/K zones)
      skyDome.position.set(playerPos.x, 0, playerPos.z);
      // Drift soft sky clouds & water ripples
      skyDome.material.uniforms.uTime.value = elapsed;
      waterNormal.offset.x = (elapsed * 0.024) % 1;
      waterNormal.offset.y = (elapsed * 0.015) % 1;

      // Update GPU seasonal weather particle uniforms (ZERO per-frame CPU loop & ZERO GPU buffer upload!)
      if (weatherPoints.visible && weatherActiveCount > 0) {
        const wu = weatherMat.uniforms;
        wu.uTime.value = elapsed;
        wu.uPlayerPos.value.set(playerPos.x, playerPos.y, playerPos.z);
        const bufH = (cachedRenderer && cachedRenderer.domElement && cachedRenderer.domElement.height)
          || (typeof window !== 'undefined'
            ? (window.innerHeight || 720) * Math.min(window.devicePixelRatio || 1, 2)
            : 720);
        wu.uScale.value = bufH * 0.5;
      }

      // Animate central pond fountain plumes, expanding ripple rings & Q13-Q16 rock cascade shimmer
      if (fountainParts.sprayGroup && fountainParts.sprayGroup.visible) {
        if (fountainParts.centerJet) {
          const pulse = 1.0 + Math.sin(elapsed * 4.2) * 0.08;
          fountainParts.centerJet.scale.set(1, pulse, 1);
        }
        for (let i = 0; i < fountainParts.rings.length; i++) {
          const r = fountainParts.rings[i];
          const t = (elapsed * 0.35 + r.phase) % 1;
          const sc = 1.0 + t * 6.5;
          r.mesh.scale.set(sc, sc, sc);
          r.mesh.material.opacity = (1 - t) * 0.45;
        }
      }
      if (cascadeFoamGroup && cascadeFoamGroup.visible) {
        for (let i = 0; i < cascadeFoamSheets.length; i++) {
          const cs = cascadeFoamSheets[i];
          cs.mesh.material.opacity = 0.56 + 0.20 * Math.sin(elapsed * 5.2 + cs.phase);
        }
        for (let i = 0; i < cascadePlungeRings.length; i++) {
          const pr = cascadePlungeRings[i];
          const t = (elapsed * 0.45 + pr.phase) % 1;
          const sc = 0.75 + t * 2.6;
          pr.mesh.scale.set(sc, sc, sc);
          pr.mesh.material.opacity = (1 - t) * 0.48;
        }
      }

      // Texel-snapped directional shadow camera following the player across the 800m campus
      const snap = (shHalf * 2) / shadowMapSize;
      const sx = Math.round(playerPos.x / snap) * snap;
      const sz = Math.round(playerPos.z / snap) * snap;
      sunLight.target.position.set(sx, 0, sz);
      sunLight.position.set(sx + currentSunOffset.x, currentSunOffset.y, sz + currentSunOffset.z);

      // Zero-allocation top-K linear scan for pooled streetlamp lights nearest to player during dusk / night
      if (activeLampIntensity > 0.01 && lampPositions.length > 0) {
        const mdx = playerPos.x - lastLampPlayerX;
        const mdz = playerPos.z - lastLampPlayerZ;
        if (lampNeedsUpdate || (mdx * mdx + mdz * mdz) >= LAMP_MOVE_THRESH_SQ) {
          lampNeedsUpdate = false;
          lastLampPlayerX = playerPos.x;
          lastLampPlayerZ = playerPos.z;

          for (let k = 0; k < LAMP_POOL_K; k++) {
            lampTopIdx[k] = -1;
            lampTopD2[k] = LAMP_MAX_D2;
          }

          const px = playerPos.x;
          const pz = playerPos.z;
          const nLamps = lampPositions.length;
          for (let i = 0; i < nLamps; i++) {
            const lp = lampPositions[i];
            const dx = lp.x - px;
            const dz = lp.z - pz;
            const d2 = dx * dx + dz * dz;
            if (d2 >= lampTopD2[LAMP_POOL_K - 1]) continue;
            let pos = LAMP_POOL_K - 1;
            while (pos > 0 && d2 < lampTopD2[pos - 1]) {
              lampTopD2[pos] = lampTopD2[pos - 1];
              lampTopIdx[pos] = lampTopIdx[pos - 1];
              pos--;
            }
            lampTopD2[pos] = d2;
            lampTopIdx[pos] = i;
          }

          for (let k = 0; k < LAMP_POOL_K; k++) {
            const idx = lampTopIdx[k];
            if (idx >= 0) {
              const lp = lampPositions[idx];
              lampLightPool[k].position.set(lp.x, lp.y + 4.9, lp.z);
              lampLightPool[k].intensity = activeLampIntensity;
            } else {
              lampLightPool[k].intensity = 0;
            }
          }
        }
      }
    }

    return {
      group: root,
      treeCount: treePlacements.length,
      lampCount: lampPositions.length,
      quality: qualityTier,
      getTerrainMeshY,
      getRoadSurfaceY,
      setLightingMode,
      setSeason,
      update,
    };
  }

  window.BeiyanApp.buildEnvironment = buildEnvironment;
})();
