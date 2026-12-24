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
    const SINK = { minX: -66.5, maxX: 12.8, minZ: -78.0, maxZ: -21.5 };
    const getDem = (x, z) => (collision.getDemHeight ? collision.getDemHeight(x, z) : 0);

    // Build continuous subdivided DEM terrain grid covering [-540, 540] x [-450, 450] with clean cutout over SINK!
    // Vertex colors blend suburban grass -> manicured campus parcel -> lush Central Park seamlessly & update live per season!
    let demGeoRef = null;
    let demZoneTypes = null;
    let demMatRef = null;
    let skirtMatRef = null;
    let grassTexRef = null;
    let snowTexRef = null;
    let getTerrainMeshY = getDem;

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

      for (let r = 0; r < rows; r++) {
        const z = zMin + (zMax - zMin) * (r / segZ);
        for (let c = 0; c < cols; c++) {
          const x = xMin + (xMax - xMin) * (c / segX);
          const idx = r * cols + c;
          const y = getDem(x, z);
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = y;
          positions[idx * 3 + 2] = z;
          uvs[idx * 2] = x / 24;
          uvs[idx * 2 + 1] = z / 24;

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
          zoneTypes[idx] = zt;
          colors[idx * 3] = col.r;
          colors[idx * 3 + 1] = col.g;
          colors[idx * 3 + 2] = col.b;
        }
      }

      for (let r = 0; r < segZ; r++) {
        const z0 = zMin + (zMax - zMin) * (r / segZ);
        const z1 = zMin + (zMax - zMin) * ((r + 1) / segZ);
        for (let c = 0; c < segX; c++) {
          const x0 = xMin + (xMax - xMin) * (c / segX);
          const x1 = xMin + (xMax - xMin) * ((c + 1) / segX);
          // Skip ANY DEM quad intersecting the sunken B1 waterside basin (stone collars & Q13 seal the exact rim!)
          if (x1 > SINK.minX + 0.1 && x0 < SINK.maxX - 0.1 && z1 > SINK.minZ + 0.1 && z0 < SINK.maxZ - 0.1) {
            continue;
          }
          const a = r * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          indices.push(a, d, b);
          indices.push(b, d, e);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      demGeoRef = geo;
      demZoneTypes = zoneTypes;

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

      // Exact piecewise-linear triangle elevation of demMesh at (x, z) so draped roads & collision match terrain triangles!
      getTerrainMeshY = function (x, z) {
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

    // Road-aligned 1F granite rim plaza framing the sunken basin (strictly follows R38/R89/R63/R13 so zero corners poke into grass!)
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
    const rimPlazaOuter = [
      [-52.7, -101.5], [14.0, -101.5], [14.0, -18.5],
      [76.22, -17.5], [76.22, -7.11], [39.03, -9.55], [30.53, -8.2],
      [-5.65, -12.39], [-12.5, -5.68], [-21.88, -4.1], [-32.58, -7.04],
      [-45.96, -8.59], [-59.35, -14.39], [-68.5, -15.6],
      [-68.5, -81.0], [-53.23, -80.57],
    ];
    const rimPlazaShape = makeShapeFromXZ(rimPlazaOuter);
    const sinkHolePath = new THREE.Path();
    sinkHolePath.moveTo(SINK.minX, -SINK.minZ);
    sinkHolePath.lineTo(SINK.maxX, -SINK.minZ);
    sinkHolePath.lineTo(SINK.maxX, -SINK.maxZ);
    sinkHolePath.lineTo(SINK.minX, -SINK.maxZ);
    sinkHolePath.closePath();
    rimPlazaShape.holes.push(sinkHolePath);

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

    // Sunken B1 Waterside Plaza Floor (y = -2.2m) + Granite Retaining Walls on North / West / South sides
    const sinkW = SINK.maxX - SINK.minX;
    const sinkD = SINK.maxZ - SINK.minZ;
    const sinkCX = (SINK.minX + SINK.maxX) * 0.5;
    const sinkCZ = (SINK.minZ + SINK.maxZ) * 0.5;

    const sinkFloorMat = plazaStoneMat.clone();
    sinkFloorMat.map = textures.plaza.clone();
    sinkFloorMat.map.repeat.set(14, 10);
    sinkFloorMat.map.needsUpdate = true;
    const sinkFloor = new THREE.Mesh(new THREE.BoxGeometry(sinkW + 0.6, 0.2, sinkD + 0.6), sinkFloorMat);
    sinkFloor.position.set(sinkCX, SINK_Y - 0.1, sinkCZ);
    sinkFloor.receiveShadow = true;
    root.add(sinkFloor);

    const retWallMat = new THREE.MeshStandardMaterial({ color: 0xb0aba1, roughness: 0.84 });
    const retCapMat = new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.78 });
    function addRetainingWall(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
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
    // Retaining walls with clean openings for North entry stairs (x=-8.5..5.5) and South B1->1F exit stairs (x=2.2..11.4)
    addRetainingWall(SINK.minX, SINK.minZ, -8.5, SINK.minZ);
    addRetainingWall(5.5, SINK.minZ, SINK.maxX, SINK.minZ);
    addRetainingWall(SINK.minX, SINK.minZ, SINK.minX, SINK.maxZ);
    addRetainingWall(SINK.minX, SINK.maxZ, 2.2, SINK.maxZ);

    function isInsidePondPlaza(x, z, pad) {
      const m = pad || 0;
      return x >= -70 - m && x <= 26 + m && z >= -104 - m && z <= -12 + m;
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
    // Support height strictly clears BOTH the rendered DEM triangles AND flat sunken-rim plaza (zero grass/plaza bleed!)
    function getRoadSupportY(x, z) {
      let y = Math.max(getDem(x, z), getTerrainMeshY(x, z));
      if (x >= -69.5 && x <= 77.0 && z >= -102.5 && z <= -3.5) {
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
        const inSink = p[0] > SINK.minX - 2 && p[0] < SINK.maxX + 2 && p[1] > SINK.minZ - 2 && p[1] < SINK.maxZ + 2;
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
    // 5. Instanced Campus Greenery (Beijing Ginkgo / Plane / Pine)
    // ---------------------------------------------------------
    const treePlacements = [];
    const shrubPlacements = [];

    function canPlaceTree(x, z) {
      if (isInsidePondPlaza(x, z, 2.5)) return false;
      // Keep K-EXH south arrival plaza open and clean
      if (x >= -18 && x <= 102 && z >= -368 && z <= -320) return false;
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
      return true;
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
        if (collision.isClearOfBuildingsAndWater(x, z, 2.5) && !collision.isNearAnyRoad(x, z, 1.0)) {
          shrubPlacements.push({ x, z, scale: 0.7 + rng() * 0.65 });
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
          shrubPlacements.push({ x, z, scale: 0.72 + rng() * 0.45 });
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

    // Architectural stone planter beds with ornamental blooms framing the 1F north/south plaza rim
    const planterStoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ad, roughness: 0.8 });
    const plazaHedgeMat = new THREE.MeshStandardMaterial({ color: 0x3a6331, roughness: 0.92 });
    const bloomPalette = [0xd46a7e, 0xe8b24c, 0x9b7cc4, 0xe08460];
    const plazaFlowerGroup = new THREE.Group();
    const plazaFlowerMats = [];
    const plazaBeds = [
      { pos: [-20, -94], size: [11, 2.4] },
      { pos: [-40, -94], size: [11, 2.4] },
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
      if (!collision.isClearOfBuildingsAndWater(x, z, 2.0)) return;
      if (collision.isNearAnyRoad(x, z, 0.7)) return;
      for (let i = 0; i < lampPositions.length; i++) {
        if (Math.hypot(lampPositions[i].x - x, lampPositions[i].z - z) < 20) return;
      }
      lampPositions.push({ x, z });
    }

    // Around pond plaza & courtyards & campus ring
    if (data.water) {
      const wc = data.water.center;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addLampIfValid(wc[0] + Math.cos(a) * 32, wc[1] + Math.sin(a) * 29);
      }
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

      bulbMat.emissiveIntensity = p.lampEm;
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
      if (demGeoRef && demZoneTypes) {
        const colAttr = demGeoRef.attributes.color;
        const cOut = new THREE.Color(sp.outerGrass);
        const cPar = new THREE.Color(sp.parcelGrass);
        const cPrk = new THREE.Color(sp.parkGrass);
        for (let i = 0; i < demZoneTypes.length; i++) {
          const zt = demZoneTypes[i];
          const c = zt === 2 ? cPrk : (zt === 1 ? cPar : cOut);
          colAttr.setXYZ(i, c.r, c.g, c.b);
        }
        colAttr.needsUpdate = true;
      }
      if (skirtMatRef) {
        skirtMatRef.map = isWinter ? snowTexRef : grassTexRef;
        skirtMatRef.color.setHex(sp.skirt);
        skirtMatRef.needsUpdate = true;
      }
      plazaStoneMat.color.setHex(sp.plazaTint);
      sinkFloorMat.color.setHex(sp.plazaTint);

      // 2. Update all foliage, shrubs & plaza flowerbeds
      planeMat.color.setHex(sp.plane1);
      planeMatAlt.color.setHex(sp.plane2);
      ginkgoMat.color.setHex(sp.ginkgo1);
      ginkgoMatAlt.color.setHex(sp.ginkgo2);
      pineMat.color.setHex(sp.pine1);
      pineMatTop.color.setHex(sp.pine2);
      if (shrubMatRef) shrubMatRef.color.setHex(sp.shrub);
      plazaHedgeMat.color.setHex(sp.shrub);
      plazaFlowerGroup.visible = !!sp.showFlowers;
      plazaFlowerMats.forEach((m, i) => m.color.setHex(sp.flowers[i % sp.flowers.length]));

      // 3. Fountain visibility (paused in snowy winter)
      if (fountainParts.sprayGroup) {
        fountainParts.sprayGroup.visible = !!sp.showFountain;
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

      // Animate central pond fountain plumes & expanding ripple rings (only when active)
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
