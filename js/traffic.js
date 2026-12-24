/* Realistic Campus & Perimeter Vehicles: Clearcoat EV Sedans, Luxury EV SUVs, Huawei Shuttle Buses & Campus Buggies */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  /* Smooth sharp polyline corners with quadratic Bezier fillets so vehicles steer naturally without angle snaps */
  function smoothRoutePoints(rawPts, closed) {
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.25) {
        pts.push([p[0], p[1]]);
      }
    }
    const n = pts.length;
    if (n < 3) return pts;
    const isClosed = !!closed || (n >= 4 && Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1.0);
    const base = isClosed && Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1.0
      ? pts.slice(0, -1)
      : pts;
    const m = base.length;
    const out = [];
    for (let i = 0; i < m; i++) {
      const p = base[i];
      if (!isClosed && (i === 0 || i === m - 1)) {
        out.push(p);
        continue;
      }
      const prev = base[(i - 1 + m) % m];
      const next = base[(i + 1) % m];
      const v1x = prev[0] - p[0], v1z = prev[1] - p[1];
      const v2x = next[0] - p[0], v2z = next[1] - p[1];
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < 1.0 || l2 < 1.0) {
        out.push(p);
        continue;
      }
      const dot = Math.max(-1, Math.min(1, -(v1x * v2x + v1z * v2z) / (l1 * l2)));
      const turn = Math.acos(dot);
      if (turn > 0.22) {
        const pull = Math.min(l1 * 0.35, l2 * 0.35, 9.5);
        const ax = p[0] + (v1x / l1) * pull, az = p[1] + (v1z / l1) * pull;
        const bx = p[0] + (v2x / l2) * pull, bz = p[1] + (v2z / l2) * pull;
        const steps = turn > 0.9 ? 5 : 3;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const mt = 1 - t;
          out.push([
            mt * mt * ax + 2 * mt * t * p[0] + t * t * bx,
            mt * mt * az + 2 * mt * t * p[1] + t * t * bz,
          ]);
        }
      } else {
        out.push(p);
      }
    }
    if (isClosed && out.length >= 3) {
      out.push([out[0][0], out[0][1]]);
    }
    return out;
  }

  function precomputeRoute(route) {
    const pts = smoothRoutePoints(route.points, !!route.closed);
    const isClosed = !!route.closed || (pts.length >= 4 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1.0);
    const segLens = [];
    const segCum = [0];
    const segUx = [];
    const segUz = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dz = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dz);
      segLens.push(l);
      segUx.push(l > 1e-6 ? dx / l : 0);
      segUz.push(l > 1e-6 ? dz / l : 1);
      total += l;
      segCum.push(total);
    }
    // Precompute smooth C0-continuous miter right-hand normals at each vertex so laneOffset never jumps at corners
    const nSeg = segLens.length;
    const vRx = new Float32Array(pts.length);
    const vRz = new Float32Array(pts.length);
    for (let k = 0; k < pts.length; k++) {
      const iPrev = k > 0 ? k - 1 : (isClosed ? nSeg - 1 : 0);
      const iNext = k < nSeg ? k : (isClosed ? 0 : nSeg - 1);
      const r1x = -segUz[iPrev], r1z = segUx[iPrev];
      const r2x = -segUz[iNext], r2z = segUx[iNext];
      let mx = r1x + r2x, mz = r1z + r2z;
      const ml = Math.hypot(mx, mz);
      if (ml > 1e-4) {
        mx /= ml;
        mz /= ml;
        const miter = 1 / Math.max(0.72, mx * r2x + mz * r2z);
        vRx[k] = mx * miter;
        vRz[k] = mz * miter;
      } else {
        vRx[k] = r2x;
        vRz[k] = r2z;
      }
    }
    return {
      route,
      pts,
      segLens,
      segCum,
      vRx,
      vRz,
      total,
      closed: isClosed,
      pingPong: !!route.pingPong,
      roadLift: typeof route.roadLift === 'number' ? route.roadLift : 0.145,
    };
  }

  function samplePointAtDist(pr, clampedDist, reversed) {
    const d = Math.max(0, Math.min(pr.total, clampedDist));
    // Binary search segment index
    let lo = 0, hi = pr.segLens.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pr.segCum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = lo;
    const l = pr.segLens[i];
    const t = l > 1e-4 ? Math.max(0, Math.min(1, (d - pr.segCum[i]) / l)) : 0;
    const a = pr.pts[i], b = pr.pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const ul = Math.hypot(dx, dz) || 1;
    let ux = dx / ul, uz = dz / ul;
    // Smoothly interpolated right-hand lane offset (China drives on right; C0-continuous across every vertex)
    let rx = pr.vRx[i] + (pr.vRx[i + 1] - pr.vRx[i]) * t;
    let rz = pr.vRz[i] + (pr.vRz[i + 1] - pr.vRz[i]) * t;
    if (reversed) {
      ux = -ux; uz = -uz;
      rx = -rx; rz = -rz;
    }
    const off = pr.route.laneOffset || 0;
    return {
      x: a[0] + dx * t + rx * off,
      z: a[1] + dz * t + rz * off,
      ux,
      uz,
    };
  }

  /* Smooth axle-lookahead sampling; clamps lookahead inside the current leg for pingPong & open routes so yaw never snaps across seams/turnarounds */
  function sampleRoute(pr, rawDist, lookAhead) {
    const la = lookAhead || 1.8;
    let c, f, r;
    let leg = 0;
    let lap = 0;

    if (pr.pingPong) {
      const cycle = pr.total * 2;
      const m = ((rawDist % cycle) + cycle) % cycle;
      const reversed = m > pr.total;
      leg = reversed ? 1 : 0;
      const d = reversed ? (cycle - m) : m;
      const dF = reversed ? Math.max(0, d - la) : Math.min(pr.total, d + la);
      const dR = reversed ? Math.min(pr.total, d + la) : Math.max(0, d - la);
      c = samplePointAtDist(pr, d, reversed);
      f = samplePointAtDist(pr, dF, reversed);
      r = samplePointAtDist(pr, dR, reversed);
    } else if (pr.closed) {
      const d = ((rawDist % pr.total) + pr.total) % pr.total;
      const dF = (((d + la) % pr.total) + pr.total) % pr.total;
      const dR = (((d - la) % pr.total) + pr.total) % pr.total;
      c = samplePointAtDist(pr, d, false);
      f = samplePointAtDist(pr, dF, false);
      r = samplePointAtDist(pr, dR, false);
    } else {
      lap = Math.floor(rawDist / pr.total);
      const d = ((rawDist % pr.total) + pr.total) % pr.total;
      const dF = Math.min(pr.total, d + la);
      const dR = Math.max(0, d - la);
      c = samplePointAtDist(pr, d, false);
      f = samplePointAtDist(pr, dF, false);
      r = samplePointAtDist(pr, dR, false);
    }

    const dx = f.x - r.x;
    const dz = f.z - r.z;
    const len = Math.hypot(dx, dz);
    const yaw = len > 0.25 ? Math.atan2(dx, dz) : Math.atan2(c.ux, c.uz);
    return { x: c.x, z: c.z, yaw, leg, lap };
  }

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  /* Plain Three.js r147 geometry merging & double-sided shell helpers (zero external imports) */
  function makeDoubleSidedGeo(rawGeo) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    const vertCount = pos.length / 3;
    const outPos = new Float32Array(pos.length * 2);
    const outNorm = new Float32Array(norm.length * 2);
    outPos.set(pos, 0);
    outNorm.set(norm, 0);
    const outUv = uv ? new Float32Array(uv.length * 2) : null;
    if (outUv) outUv.set(uv, 0);

    // Append reversed-winding back faces with negated normals
    for (let v = 0; v < vertCount; v += 3) {
      const order = [v, v + 2, v + 1];
      for (let k = 0; k < 3; k++) {
        const src = order[k];
        const dst = vertCount + v + k;
        outPos[dst * 3] = pos[src * 3];
        outPos[dst * 3 + 1] = pos[src * 3 + 1];
        outPos[dst * 3 + 2] = pos[src * 3 + 2];
        outNorm[dst * 3] = -norm[src * 3];
        outNorm[dst * 3 + 1] = -norm[src * 3 + 1];
        outNorm[dst * 3 + 2] = -norm[src * 3 + 2];
        if (outUv) {
          outUv[dst * 2] = uv[src * 2];
          outUv[dst * 2 + 1] = uv[src * 2 + 1];
        }
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    if (outUv) out.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
    g.dispose();
    if (rawGeo !== g) rawGeo.dispose();
    return out;
  }

  function mergeGeometries(items, withColor) {
    const normalized = [];
    let totalVerts = 0;
    let hasAnyUv = false;
    const tmpColor = new THREE.Color();

    for (let i = 0; i < items.length; i++) {
      const entry = items[i];
      const raw = entry && entry.geo ? entry.geo : entry;
      if (!raw) continue;
      const g = raw.index ? raw.toNonIndexed() : raw;
      if (!g.attributes.normal) g.computeVertexNormals();
      const count = g.attributes.position.count;
      if (g.attributes.uv) hasAnyUv = true;
      normalized.push({
        g,
        raw,
        count,
        color: entry && entry.color !== undefined ? entry.color : 0xffffff,
      });
      totalVerts += count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = hasAnyUv ? new Float32Array(totalVerts * 2) : null;
    const colors = withColor ? new Float32Array(totalVerts * 3) : null;

    let offset = 0;
    for (let i = 0; i < normalized.length; i++) {
      const { g, raw, count, color } = normalized[i];
      positions.set(g.attributes.position.array, offset * 3);
      normals.set(g.attributes.normal.array, offset * 3);
      if (uvs && g.attributes.uv) {
        uvs.set(g.attributes.uv.array, offset * 2);
      }
      if (colors) {
        tmpColor.setHex(color);
        const r = tmpColor.r, gr = tmpColor.g, b = tmpColor.b;
        for (let v = 0; v < count; v++) {
          const idx = (offset + v) * 3;
          colors[idx] = r;
          colors[idx + 1] = gr;
          colors[idx + 2] = b;
        }
      }
      offset += count;
      g.dispose();
      if (raw !== g) raw.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  function transformedBox(w, h, d, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x || 0, y || 0, z || 0);
    return g;
  }

  function transformedPlane(w, h, x, y, z, rx, ry, rz) {
    const g = new THREE.PlaneGeometry(w, h);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x || 0, y || 0, z || 0);
    return g;
  }

  /* Procedural canvas textures: Beijing EV / Blue plates, Bus LED display, Contact shadow & Headlight beam pool */
  function createPlateTexture(text, kind) {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 56;
    const ctx = c.getContext('2d');
    if (kind === 'ev') {
      const g = ctx.createLinearGradient(0, 0, 0, 56);
      g.addColorStop(0, '#eef7ee');
      g.addColorStop(0.35, '#ccebc9');
      g.addColorStop(1, '#39b55a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 192, 56);
      ctx.strokeStyle = '#1f5e30';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 186, 50);
      ctx.fillStyle = '#141916';
    } else if (kind === 'buggy') {
      ctx.fillStyle = '#c7000b';
      ctx.fillRect(0, 0, 192, 56);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 186, 50);
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = '#13499e';
      ctx.fillRect(0, 0, 192, 56);
      ctx.strokeStyle = '#e8eef8';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 186, 50);
      ctx.fillStyle = '#ffffff';
    }
    ctx.font = 'bold 28px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 96, 30);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createBusBannerTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 48;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14181d';
    ctx.fillRect(0, 0, 256, 48);
    ctx.fillStyle = '#ffb838';
    ctx.font = 'bold 24px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('华为北研所班车', 128, 25);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);
    const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 60);
    g.addColorStop(0, 'rgba(8, 12, 18, 0.52)');
    g.addColorStop(0.6, 'rgba(8, 12, 18, 0.30)');
    g.addColorStop(1, 'rgba(8, 12, 18, 0.0)');
    ctx.save();
    ctx.scale(1, 2.0);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createHeadlightPoolTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, 'rgba(255, 242, 206, 0.48)');
    g.addColorStop(0.45, 'rgba(255, 240, 202, 0.22)');
    g.addColorStop(1, 'rgba(255, 240, 202, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(40, 256);
    ctx.lineTo(88, 256);
    ctx.lineTo(124, 0);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /* Realistic multi-spoke alloy wheel geometry (tire + dark brake drum merged, plus metallic star-spoke alloy rim) */
  function createSpokeStarGeo(radius, width) {
    const pos = [];
    const idx = [];
    const spokes = 5;
    const rIn = radius * 0.14;
    const rOut = radius * 0.68;
    const halfS = radius * 0.095;
    const xL = -width * 0.5 - 0.016;
    const xR = width * 0.5 + 0.016;
    for (let side = 0; side < 2; side++) {
      const x = side === 0 ? xR : xL;
      const outPosX = side === 0;
      for (let k = 0; k < spokes; k++) {
        const ang = (k / spokes) * Math.PI * 2;
        const cy = Math.cos(ang), cz = Math.sin(ang);
        const py = -cz, pz = cy;
        const b = pos.length / 3;
        pos.push(
          x, cy * rIn - py * halfS, cz * rIn - pz * halfS,
          x, cy * rIn + py * halfS, cz * rIn + pz * halfS,
          x, cy * rOut + py * halfS * 0.72, cz * rOut + pz * halfS * 0.72,
          x, cy * rOut - py * halfS * 0.72, cz * rOut - pz * halfS * 0.72
        );
        // Verified outward normal: (p1-p0)x(p2-p0) points -X, so flip for +X side!
        if (outPosX) idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
        else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      // Bright metallic center hub disc on each outer wheel face
      const cIdx = pos.length / 3;
      const hubR = radius * 0.22;
      pos.push(x + (outPosX ? 0.005 : -0.005), 0, 0);
      const segs = 10;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        pos.push(x + (outPosX ? 0.005 : -0.005), Math.cos(a) * hubR, Math.sin(a) * hubR);
      }
      for (let s = 0; s < segs; s++) {
        const sn = (s + 1) % segs;
        if (outPosX) idx.push(cIdx, cIdx + 1 + sn, cIdx + 1 + s);
        else idx.push(cIdx, cIdx + 1 + s, cIdx + 1 + sn);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function addWheelWellsToTrim(trimItems, positions, radius, width) {
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      const wellGeo = new THREE.CylinderGeometry(radius + 0.075, radius + 0.075, width + 0.08, 12, 1, false, 0, Math.PI);
      wellGeo.rotateZ(Math.PI / 2);
      wellGeo.rotateX(-Math.PI / 2);
      wellGeo.translate(p[0] * 0.94, p[1] + 0.02, p[2]);
      trimItems.push({ geo: makeDoubleSidedGeo(wellGeo), color: 0x0d1014 });
    }
  }

  function getWheelGeoPack(sharedGeos, radius, width, positions) {
    const key = radius.toFixed(2) + '_' + width.toFixed(2);
    if (!sharedGeos[key]) {
      const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
      tireGeo.rotateZ(Math.PI / 2);
      const rimRingGeo = new THREE.CylinderGeometry(radius * 0.70, radius * 0.70, width + 0.014, 16);
      rimRingGeo.rotateZ(Math.PI / 2);
      const tireDrumGeo = mergeGeometries([
        { geo: tireGeo, color: 0x15181c },
        { geo: rimRingGeo, color: 0x1c2128 },
      ], true);
      const starGeo = createSpokeStarGeo(radius, width);

      // Expand bounding sphere to cover all 4 wheel instance offsets so frustum culling never pops wheels at screen edges
      let maxR = radius;
      for (let i = 0; i < positions.length; i++) {
        const p = positions[i];
        const d = Math.hypot(p[0], p[1], p[2]) + radius + 0.2;
        if (d > maxR) maxR = d;
      }
      tireDrumGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, radius, 0), maxR);
      starGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, radius, 0), maxR);
      sharedGeos[key] = { tireDrumGeo, starGeo };
    }
    return sharedGeos[key];
  }

  function writeWheelInstances(tireInst, rimInst, positions, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const ta = tireInst.instanceMatrix.array;
    const ra = rimInst.instanceMatrix.array;
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      const o = i * 16;
      // Column-major 4x4: rotation around X by angle + translation (p[0], p[1], p[2])
      ta[o] = 1;     ta[o + 1] = 0;  ta[o + 2] = 0;  ta[o + 3] = 0;
      ta[o + 4] = 0; ta[o + 5] = c;  ta[o + 6] = s;  ta[o + 7] = 0;
      ta[o + 8] = 0; ta[o + 9] = -s; ta[o + 10] = c; ta[o + 11] = 0;
      ta[o + 12] = p[0]; ta[o + 13] = p[1]; ta[o + 14] = p[2]; ta[o + 15] = 1;

      ra[o] = 1;     ra[o + 1] = 0;  ra[o + 2] = 0;  ra[o + 3] = 0;
      ra[o + 4] = 0; ra[o + 5] = c;  ra[o + 6] = s;  ra[o + 7] = 0;
      ra[o + 8] = 0; ra[o + 9] = -s; ra[o + 10] = c; ra[o + 11] = 0;
      ra[o + 12] = p[0]; ra[o + 13] = p[1]; ra[o + 14] = p[2]; ra[o + 15] = 1;
    }
    tireInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
  }

  function addInstancedWheels(parent, positions, radius, width, mats, sharedGeos) {
    const pack = getWheelGeoPack(sharedGeos, radius, width, positions);
    const tireInst = new THREE.InstancedMesh(pack.tireDrumGeo, mats.wheel, positions.length);
    const rimInst = new THREE.InstancedMesh(pack.starGeo, mats.rim, positions.length);
    writeWheelInstances(tireInst, rimInst, positions, 0);
    parent.add(tireInst);
    parent.add(rimInst);
    return { tireInst, rimInst, positions, radius, spin: 0 };
  }

  /* Cached merged geometry builders per vehicle type (built ONCE per type, shared across all instances!) */
  function getSedanGeos(vehicleGeoCache) {
    if (vehicleGeoCache.sedan) return vehicleGeoCache.sedan;

    const wheelPos = [
      [-0.84, 0.34, 1.40], [0.84, 0.34, 1.40],
      [-0.84, 0.34, -1.36], [0.84, 0.34, -1.36],
    ];

    // Paint body parts
    const s = new THREE.Shape();
    s.moveTo(-2.18, 0.30);
    s.lineTo(2.18, 0.30);
    s.quadraticCurveTo(2.38, 0.38, 2.34, 0.72);
    s.quadraticCurveTo(2.22, 0.90, 1.38, 0.97);
    s.lineTo(-1.62, 1.01);
    s.quadraticCurveTo(-2.22, 0.96, -2.30, 0.74);
    s.quadraticCurveTo(-2.34, 0.44, -2.18, 0.30);
    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 1.64,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    bodyGeo.translate(0, 0, -0.82);
    bodyGeo.rotateY(-Math.PI / 2);

    const paintItems = [
      bodyGeo,
      transformedBox(0.10, 0.07, 1.38, -0.74, 1.49, -0.06),
      transformedBox(0.10, 0.07, 1.38, 0.74, 1.49, -0.06),
      transformedBox(0.18, 0.10, 0.14, -1.07, 1.02, 0.61),
      transformedBox(0.18, 0.10, 0.14, 1.07, 1.02, 0.61),
    ];

    // Dark trim + wheel wells
    const trimItems = [
      { geo: transformedBox(1.88, 0.14, 4.54, 0, 0.27, 0), color: 0x1f252c },
      { geo: transformedBox(0.05, 0.10, 0.22, 0, 1.55, -0.72), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.48, 0.10, -0.85, 1.24, -0.05, 0, 0, -0.16), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.48, 0.10, 0.85, 1.24, -0.05, 0, 0, 0.16), color: 0x1f252c },
      { geo: transformedBox(0.14, 0.04, 0.06, -0.98, 0.99, 0.64), color: 0x1f252c },
      { geo: transformedBox(0.14, 0.04, 0.06, 0.98, 0.99, 0.64), color: 0x1f252c },
      { geo: transformedBox(1.26, 0.24, 0.08, 0, 0.44, 2.43), color: 0x1f252c },
      { geo: transformedBox(1.70, 0.14, 0.06, 0, 0.74, 2.42), color: 0x1f252c },
      { geo: transformedBox(1.72, 0.16, 0.06, 0, 0.80, -2.37), color: 0x1f252c },
    ];
    addWheelWellsToTrim(trimItems, wheelPos, 0.34, 0.22);

    // Glasshouse
    const cab = new THREE.Shape();
    cab.moveTo(-1.54, 0.96);
    cab.lineTo(1.24, 0.95);
    cab.lineTo(0.60, 1.44);
    cab.quadraticCurveTo(0.18, 1.52, -0.58, 1.48);
    cab.closePath();
    const cabGeo = new THREE.ExtrudeGeometry(cab, {
      depth: 1.52,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -0.76);
    cabGeo.rotateY(-Math.PI / 2);

    // Chrome
    const chromeItems = [
      transformedBox(0.025, 0.038, 2.48, -0.95, 0.97, -0.10),
      transformedBox(0.025, 0.038, 2.48, 0.95, 0.97, -0.10),
      transformedBox(0.03, 0.04, 0.18, -0.95, 0.84, 0.34),
      transformedBox(0.03, 0.04, 0.18, -0.95, 0.84, -0.52),
      transformedBox(0.03, 0.04, 0.18, 0.95, 0.84, 0.34),
      transformedBox(0.03, 0.04, 0.18, 0.95, 0.84, -0.52),
    ];

    // Headlights
    const headItems = [
      transformedBox(1.64, 0.05, 0.07, 0, 0.76, 2.44),
      transformedBox(0.36, 0.10, 0.07, -0.64, 0.73, 2.44),
      transformedBox(0.36, 0.10, 0.07, 0.64, 0.73, 2.44),
    ];

    // Taillights
    const tailGeo = transformedBox(1.66, 0.085, 0.08, 0, 0.80, -2.39);

    // License plates
    const plateGeo = mergeGeometries([
      transformedPlane(0.46, 0.135, 0, 0.44, 2.48),
      transformedPlane(0.46, 0.135, 0, 0.54, -2.41, 0, Math.PI, 0),
    ], false);

    // Ground shadow & night headlight beam pool
    const shadowGeo = transformedPlane(2.18, 4.95, 0, 0.03, 0, -Math.PI / 2, 0, 0);
    const beamGeo = transformedPlane(2.18 * 2.1, 13.5, 0, 0.09, 2.42 + 6.75, -Math.PI / 2, 0, 0);

    vehicleGeoCache.sedan = {
      paint: mergeGeometries(paintItems, false),
      trim: mergeGeometries(trimItems, true),
      glass: cabGeo,
      chrome: mergeGeometries(chromeItems, false),
      head: mergeGeometries(headItems, false),
      tail: tailGeo,
      plate: plateGeo,
      shadow: shadowGeo,
      beam: beamGeo,
      wheelPos,
    };
    return vehicleGeoCache.sedan;
  }

  function getSuvGeos(vehicleGeoCache) {
    if (vehicleGeoCache.suv) return vehicleGeoCache.suv;

    const wheelPos = [
      [-0.88, 0.39, 1.50], [0.88, 0.39, 1.50],
      [-0.88, 0.39, -1.48], [0.88, 0.39, -1.48],
    ];

    // Lower hull
    const s = new THREE.Shape();
    s.moveTo(-2.32, 0.36);
    s.lineTo(2.34, 0.36);
    s.quadraticCurveTo(2.50, 0.44, 2.48, 0.86);
    s.quadraticCurveTo(2.42, 1.08, 1.52, 1.14);
    s.lineTo(-2.22, 1.16);
    s.quadraticCurveTo(-2.46, 1.06, -2.44, 0.56);
    s.quadraticCurveTo(-2.44, 0.36, -2.32, 0.36);
    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 1.74,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    bodyGeo.translate(0, 0, -0.87);
    bodyGeo.rotateY(-Math.PI / 2);

    // Upper roof cap + spoiler + wing mirrors
    const upperItems = [
      transformedBox(1.76, 0.11, 2.74, 0, 1.78, -0.50),
      transformedBox(1.72, 0.09, 0.32, 0, 1.76, -1.96),
      transformedBox(0.20, 0.12, 0.15, -1.14, 1.20, 0.70),
      transformedBox(0.20, 0.12, 0.15, 1.14, 1.20, 0.70),
    ];

    // Trim + wheel wells
    const trimItems = [
      { geo: transformedBox(1.98, 0.17, 4.82, 0, 0.32, 0), color: 0x1f252c },
      { geo: transformedBox(0.05, 0.11, 0.24, 0, 1.88, -1.38), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.58, 0.11, -0.90, 1.44, -0.08, 0, 0, -0.12), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.58, 0.11, -0.90, 1.44, -1.12, 0, 0, -0.12), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.58, 0.11, 0.90, 1.44, -0.08, 0, 0, 0.12), color: 0x1f252c },
      { geo: transformedBox(0.04, 0.58, 0.11, 0.90, 1.44, -1.12, 0, 0, 0.12), color: 0x1f252c },
      { geo: transformedBox(0.15, 0.045, 0.07, -1.03, 1.16, 0.74), color: 0x1f252c },
      { geo: transformedBox(0.15, 0.045, 0.07, 1.03, 1.16, 0.74), color: 0x1f252c },
      { geo: transformedBox(1.42, 0.28, 0.08, 0, 0.55, 2.55), color: 0x1f252c },
      { geo: transformedBox(1.82, 0.16, 0.06, 0, 0.94, 2.54), color: 0x1f252c },
      { geo: transformedBox(1.84, 0.18, 0.07, 0, 1.00, -2.51), color: 0x1f252c },
    ];
    addWheelWellsToTrim(trimItems, wheelPos, 0.39, 0.25);

    // Tall glasshouse
    const cab = new THREE.Shape();
    cab.moveTo(-2.22, 1.12);
    cab.lineTo(1.38, 1.11);
    cab.lineTo(0.84, 1.73);
    cab.lineTo(-1.86, 1.73);
    cab.closePath();
    const cabGeo = new THREE.ExtrudeGeometry(cab, {
      depth: 1.62,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -0.81);
    cabGeo.rotateY(-Math.PI / 2);

    // Chrome rails, beltlines & handles
    const chromeItems = [
      transformedBox(0.06, 0.07, 2.35, -0.72, 1.86, -0.50),
      transformedBox(0.06, 0.07, 2.35, 0.72, 1.86, -0.50),
      transformedBox(0.025, 0.04, 3.25, -1.00, 1.13, -0.36),
      transformedBox(0.025, 0.04, 3.25, 1.00, 1.13, -0.36),
      transformedBox(0.03, 0.04, 0.20, -1.00, 0.98, 0.32),
      transformedBox(0.03, 0.04, 0.20, -1.00, 0.98, -0.68),
      transformedBox(0.03, 0.04, 0.20, 1.00, 0.98, 0.32),
      transformedBox(0.03, 0.04, 0.20, 1.00, 0.98, -0.68),
    ];

    const headItems = [
      transformedBox(1.78, 0.06, 0.07, 0, 0.96, 2.56),
      transformedBox(0.38, 0.13, 0.07, -0.68, 0.92, 2.56),
      transformedBox(0.38, 0.13, 0.07, 0.68, 0.92, 2.56),
    ];

    const tailGeo = transformedBox(1.78, 0.10, 0.09, 0, 1.00, -2.53);
    const plateGeo = mergeGeometries([
      transformedPlane(0.48, 0.14, 0, 0.56, 2.60),
      transformedPlane(0.48, 0.14, 0, 0.72, -2.55, 0, Math.PI, 0),
    ], false);
    const shadowGeo = transformedPlane(2.34, 5.25, 0, 0.03, 0, -Math.PI / 2, 0, 0);
    const beamGeo = transformedPlane(2.34 * 2.1, 13.5, 0, 0.09, 2.55 + 6.75, -Math.PI / 2, 0, 0);

    vehicleGeoCache.suv = {
      paint: bodyGeo,
      upper: mergeGeometries(upperItems, false),
      trim: mergeGeometries(trimItems, true),
      glass: cabGeo,
      chrome: mergeGeometries(chromeItems, false),
      head: mergeGeometries(headItems, false),
      tail: tailGeo,
      plate: plateGeo,
      shadow: shadowGeo,
      beam: beamGeo,
      wheelPos,
    };
    return vehicleGeoCache.suv;
  }

  function getBusGeos(vehicleGeoCache) {
    if (vehicleGeoCache.bus) return vehicleGeoCache.bus;

    const wheelPos = [
      [-1.10, 0.46, 2.50], [1.10, 0.46, 2.50],
      [-1.10, 0.46, -2.42], [1.10, 0.46, -2.42],
    ];

    const s = new THREE.Shape();
    s.moveTo(-4.0, 0.46);
    s.lineTo(4.05, 0.46);
    s.quadraticCurveTo(4.24, 0.50, 4.24, 0.88);
    s.lineTo(4.10, 2.74);
    s.quadraticCurveTo(4.02, 3.02, 3.70, 3.05);
    s.lineTo(-3.84, 3.05);
    s.quadraticCurveTo(-4.12, 3.02, -4.15, 2.74);
    s.lineTo(-4.15, 0.72);
    s.quadraticCurveTo(-4.15, 0.46, -4.0, 0.46);
    const busGeo = new THREE.ExtrudeGeometry(s, {
      depth: 2.22,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    busGeo.translate(0, 0, -1.11);
    busGeo.rotateY(-Math.PI / 2);

    // Merge white coach shell + AC pod + crimson-red Huawei livery stripes into 1 vertex-colored clearcoat paint mesh!
    const paintItems = [
      { geo: busGeo, color: 0xf5f6f8 },
      { geo: transformedBox(1.68, 0.28, 2.75, 0, 3.22, -0.35), color: 0xf5f6f8 },
      { geo: transformedBox(2.50, 0.28, 8.34, 0, 1.18, 0), color: 0xc7000b },
      { geo: transformedBox(2.50, 0.07, 8.34, 0, 2.72, 0), color: 0xc7000b },
    ];

    const trimItems = [
      { geo: transformedBox(2.48, 0.24, 8.38, 0, 0.48, 0), color: 0x1f252c },
      { geo: transformedBox(0.32, 0.05, 0.06, -1.28, 2.28, 4.10), color: 0x1f252c },
      { geo: transformedBox(0.10, 0.36, 0.14, -1.44, 2.12, 4.18), color: 0x1f252c },
      { geo: transformedBox(0.32, 0.05, 0.06, 1.28, 2.28, 4.10), color: 0x1f252c },
      { geo: transformedBox(0.10, 0.36, 0.14, 1.44, 2.12, 4.18), color: 0x1f252c },
      { geo: transformedBox(1.70, 0.12, 1.85, 0, 3.23, -0.35), color: 0x1f252c },
    ];
    for (let wz = -3.1; wz <= 3.1; wz += 1.55) {
      trimItems.push({ geo: transformedBox(2.51, 1.08, 0.09, 0, 2.08, wz), color: 0x1f252c });
    }
    addWheelWellsToTrim(trimItems, wheelPos, 0.46, 0.28);

    const glassGeo = mergeGeometries([
      transformedBox(2.49, 1.06, 7.65, 0, 2.08, 0.12),
      transformedBox(2.26, 1.38, 0.14, 0, 2.02, 4.18, -0.08, 0, 0),
    ], false);

    const bannerGeo = transformedPlane(1.52, 0.28, 0, 2.55, 4.24);
    const headGeo = mergeGeometries([
      transformedBox(0.42, 0.16, 0.08, -0.86, 0.84, 4.30),
      transformedBox(0.42, 0.16, 0.08, 0.86, 0.84, 4.30),
    ], false);
    const tailGeo = mergeGeometries([
      transformedBox(0.44, 0.22, 0.08, -0.90, 0.94, -4.22),
      transformedBox(0.44, 0.22, 0.08, 0.90, 0.94, -4.22),
    ], false);
    const plateGeo = mergeGeometries([
      transformedPlane(0.52, 0.16, 0, 0.64, 4.32),
      transformedPlane(0.52, 0.16, 0, 0.72, -4.24, 0, Math.PI, 0),
    ], false);
    const shadowGeo = transformedPlane(2.85, 8.95, 0, 0.03, 0, -Math.PI / 2, 0, 0);
    const beamGeo = transformedPlane(2.85 * 2.1, 13.5, 0, 0.09, 4.32 + 6.75, -Math.PI / 2, 0, 0);

    vehicleGeoCache.bus = {
      paint: mergeGeometries(paintItems, true),
      trim: mergeGeometries(trimItems, true),
      glass: glassGeo,
      banner: bannerGeo,
      head: headGeo,
      tail: tailGeo,
      plate: plateGeo,
      shadow: shadowGeo,
      beam: beamGeo,
      wheelPos,
    };
    return vehicleGeoCache.bus;
  }

  function getBuggyGeos(vehicleGeoCache) {
    if (vehicleGeoCache.buggy) return vehicleGeoCache.buggy;

    const wheelPos = [
      [-0.86, 0.30, 1.32], [0.86, 0.30, 1.32],
      [-0.86, 0.30, -1.32], [0.86, 0.30, -1.32],
    ];

    // White body + cowl + canopy roof + Huawei red stripes merged into 1 vertex-colored clearcoat paint mesh!
    const paintItems = [
      { geo: transformedBox(1.76, 0.48, 4.08, 0, 0.66, 0), color: 0xf5f7f9 },
      { geo: transformedBox(1.70, 0.46, 0.86, 0, 0.90, 1.66, 0.24, 0, 0), color: 0xf5f7f9 },
      { geo: transformedBox(1.78, 0.12, 3.45, 0, 2.04, -0.15), color: 0xf5f7f9 },
      { geo: transformedBox(1.80, 0.13, 4.12, 0, 0.78, 0), color: 0xc7000b },
      { geo: transformedBox(1.80, 0.04, 3.46, 0, 2.02, -0.15), color: 0xc7000b },
    ];

    const wheelRing = new THREE.TorusGeometry(0.16, 0.024, 8, 16);
    wheelRing.rotateX(0.55);
    wheelRing.translate(-0.42, 1.24, 1.06);

    const trimItems = [
      { geo: transformedBox(1.78, 0.16, 4.18, 0, 0.38, 0), color: 0x1f252c },
      { geo: transformedBox(1.52, 0.22, 0.34, 0, 1.12, 1.24), color: 0x1f252c },
      { geo: wheelRing, color: 0x1f252c },
    ];
    [[-0.78, 1.50, 1.20], [0.78, 1.50, 1.20], [-0.78, 1.50, -0.20], [0.78, 1.50, -0.20], [-0.78, 1.50, -1.62], [0.78, 1.50, -1.62]].forEach((p) => {
      const post = new THREE.CylinderGeometry(0.035, 0.035, 1.08, 8);
      post.translate(p[0], p[1], p[2]);
      trimItems.push({ geo: post, color: 0x1f252c });
    });
    [-1.15, -0.08, 0.85].forEach((sz) => {
      trimItems.push({ geo: transformedBox(1.48, 0.14, 0.46, 0, 0.98, sz), color: 0x3b434d });
      trimItems.push({ geo: transformedBox(1.48, 0.44, 0.12, 0, 1.24, sz - 0.18), color: 0x3b434d });
    });
    addWheelWellsToTrim(trimItems, wheelPos, 0.30, 0.19);

    const glassGeo = transformedBox(1.56, 0.86, 0.06, 0, 1.50, 1.32, -0.20, 0, 0);

    const headItems = [-0.58, 0.58].map((hx) => {
      const hl = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12);
      hl.rotateX(Math.PI / 2);
      hl.translate(hx, 0.72, 2.08);
      return hl;
    });
    const tailGeo = mergeGeometries([
      transformedBox(0.28, 0.11, 0.05, -0.62, 0.72, -2.06),
      transformedBox(0.28, 0.11, 0.05, 0.62, 0.72, -2.06),
    ], false);
    const plateGeo = transformedPlane(0.44, 0.13, 0, 0.56, 2.11);
    const shadowGeo = transformedPlane(2.05, 4.45, 0, 0.03, 0, -Math.PI / 2, 0, 0);
    const beamGeo = transformedPlane(2.05 * 2.1, 13.5, 0, 0.09, 2.12 + 6.75, -Math.PI / 2, 0, 0);

    vehicleGeoCache.buggy = {
      paint: mergeGeometries(paintItems, true),
      trim: mergeGeometries(trimItems, true),
      glass: glassGeo,
      head: mergeGeometries(headItems, false),
      tail: tailGeo,
      plate: plateGeo,
      shadow: shadowGeo,
      beam: beamGeo,
      wheelPos,
    };
    return vehicleGeoCache.buggy;
  }

  /* 1. Sleek Modern EV Fastback Sedan */
  function createSleekSedanMesh(colorHex, mats, getPaintMat, sharedGeos, vehicleGeoCache, plateMat) {
    const geos = getSedanGeos(vehicleGeoCache);
    const g = new THREE.Group();
    const paintMat = getPaintMat(colorHex);

    const body = new THREE.Mesh(geos.paint, paintMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    g.add(new THREE.Mesh(geos.trim, mats.trim));

    const cabin = new THREE.Mesh(geos.glass, mats.glass);
    cabin.castShadow = true;
    g.add(cabin);

    g.add(new THREE.Mesh(geos.chrome, mats.chrome));
    g.add(new THREE.Mesh(geos.head, mats.head));

    const tailMesh = new THREE.Mesh(geos.tail, mats.tail);
    g.add(tailMesh);

    g.add(new THREE.Mesh(geos.plate, plateMat));
    g.add(new THREE.Mesh(geos.shadow, mats.shadow));
    g.add(new THREE.Mesh(geos.beam, mats.beam));

    const wheels = addInstancedWheels(g, geos.wheelPos, 0.34, 0.22, mats, sharedGeos);
    return { mesh: g, wheels, tailMesh, halfLength: 2.46, halfWidth: 0.96, height: 1.54 };
  }

  /* 2. Modern Luxury EV SUV */
  function createModernSuvMesh(colorHex, twoToneHex, mats, getPaintMat, sharedGeos, vehicleGeoCache, plateMat) {
    const geos = getSuvGeos(vehicleGeoCache);
    const g = new THREE.Group();
    const paintMat = getPaintMat(colorHex);
    const upperMat = twoToneHex ? getPaintMat(twoToneHex) : paintMat;

    const body = new THREE.Mesh(geos.paint, paintMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    g.add(new THREE.Mesh(geos.upper, upperMat));
    g.add(new THREE.Mesh(geos.trim, mats.trim));

    const cabin = new THREE.Mesh(geos.glass, mats.glass);
    cabin.castShadow = true;
    g.add(cabin);

    g.add(new THREE.Mesh(geos.chrome, mats.chrome));
    g.add(new THREE.Mesh(geos.head, mats.head));

    const tailMesh = new THREE.Mesh(geos.tail, mats.tail);
    g.add(tailMesh);

    g.add(new THREE.Mesh(geos.plate, plateMat));
    g.add(new THREE.Mesh(geos.shadow, mats.shadow));
    g.add(new THREE.Mesh(geos.beam, mats.beam));

    const wheels = addInstancedWheels(g, geos.wheelPos, 0.39, 0.25, mats, sharedGeos);
    return { mesh: g, wheels, tailMesh, halfLength: 2.60, halfWidth: 1.02, height: 1.84 };
  }

  /* 3. Huawei White-and-Red Commuter Shuttle Bus */
  function createShuttleBusMesh(mats, sharedGeos, vehicleGeoCache, busPlateMat, bannerMat) {
    const geos = getBusGeos(vehicleGeoCache);
    const g = new THREE.Group();

    const body = new THREE.Mesh(geos.paint, mats.paintVertex);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    g.add(new THREE.Mesh(geos.trim, mats.trim));
    g.add(new THREE.Mesh(geos.glass, mats.glass));
    g.add(new THREE.Mesh(geos.banner, bannerMat));
    g.add(new THREE.Mesh(geos.head, mats.head));

    const tailMesh = new THREE.Mesh(geos.tail, mats.tail);
    g.add(tailMesh);

    g.add(new THREE.Mesh(geos.plate, busPlateMat));
    g.add(new THREE.Mesh(geos.shadow, mats.shadow));
    g.add(new THREE.Mesh(geos.beam, mats.beam));

    const wheels = addInstancedWheels(g, geos.wheelPos, 0.46, 0.28, mats, sharedGeos);
    return { mesh: g, wheels, tailMesh, halfLength: 4.35, halfWidth: 1.26, height: 3.22 };
  }

  /* 4. Huawei Campus Open-Air Electric Sightseeing Shuttle */
  function createCampusBuggyMesh(mats, sharedGeos, vehicleGeoCache, buggyPlateMat) {
    const geos = getBuggyGeos(vehicleGeoCache);
    const g = new THREE.Group();

    const body = new THREE.Mesh(geos.paint, mats.paintVertex);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    g.add(new THREE.Mesh(geos.trim, mats.trim));
    g.add(new THREE.Mesh(geos.glass, mats.glass));
    g.add(new THREE.Mesh(geos.head, mats.head));

    const tailMesh = new THREE.Mesh(geos.tail, mats.tail);
    g.add(tailMesh);

    g.add(new THREE.Mesh(geos.plate, buggyPlateMat));
    g.add(new THREE.Mesh(geos.shadow, mats.shadow));
    g.add(new THREE.Mesh(geos.beam, mats.beam));

    const wheels = addInstancedWheels(g, geos.wheelPos, 0.30, 0.19, mats, sharedGeos);
    return { mesh: g, wheels, tailMesh, halfLength: 2.15, halfWidth: 0.92, height: 2.10 };
  }

  function buildTraffic(scene, data, collision) {
    const root = new THREE.Group();
    root.name = 'ambient-traffic';
    const getH = (x, z) => (collision && collision.getDemHeight ? collision.getDemHeight(x, z) : 0);
    const getRoadY = (x, z, roadLift) => (
      collision && collision.getRoadHeight
        ? collision.getRoadHeight(x, z, roadLift)
        : (getH(x, z) + roadLift)
    );

    const mats = {
      wheel: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.14 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.20, metalness: 0.85, envMapIntensity: 1.5 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.16, metalness: 0.92, envMapIntensity: 1.5 }),
      trim: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.58, metalness: 0.26 }),
      paintVertex: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.48,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
        envMapIntensity: 1.45,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0x0a131d,
        roughness: 0.06,
        metalness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 0.92,
      }),
      head: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(0xfff2cc),
        emissiveIntensity: 0.35,
        roughness: 0.15,
      }),
      tail: new THREE.MeshStandardMaterial({
        color: 0xb81a1a,
        emissive: new THREE.Color(0xff261e),
        emissiveIntensity: 0.28,
        roughness: 0.2,
      }),
      tailBrake: new THREE.MeshStandardMaterial({
        color: 0xb81a1a,
        emissive: new THREE.Color(0xff261e),
        emissiveIntensity: 2.4,
        roughness: 0.2,
      }),
      shadow: new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3.5,
        polygonOffsetUnits: -68,
      }),
      beam: new THREE.MeshBasicMaterial({
        map: createHeadlightPoolTexture(),
        transparent: true,
        opacity: 0.0,
        visible: false,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3.5,
        polygonOffsetUnits: -70,
      }),
    };

    const paintMatCache = Object.create(null);
    function getPaintMaterial(colorHex) {
      let m = paintMatCache[colorHex];
      if (!m) {
        m = new THREE.MeshPhysicalMaterial({
          color: colorHex,
          roughness: 0.22,
          metalness: 0.48,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
          envMapIntensity: 1.45,
        });
        paintMatCache[colorHex] = m;
      }
      return m;
    }

    const evPlates = ['京A·D8688', '京A·F2026', '京A·D5188', '京A·F9012', '京A·D3679'].map(
      (txt) => new THREE.MeshBasicMaterial({ map: createPlateTexture(txt, 'ev') })
    );
    const busPlateMat = new THREE.MeshBasicMaterial({ map: createPlateTexture('京A·88216', 'blue') });
    const buggyPlateMat = new THREE.MeshBasicMaterial({ map: createPlateTexture('园区接驳', 'buggy') });
    const busBannerTex = createBusBannerTexture();
    const busBannerMat = new THREE.MeshStandardMaterial({
      map: busBannerTex,
      emissive: new THREE.Color(0xffb838),
      emissiveMap: busBannerTex,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });

    const sharedGeos = {};
    const vehicleGeoCache = {};
    // Modern Beijing EV metallic color finishes (Pearl White, Midnight Blue, Titanium Silver, Obsidian, Emerald, Champagne, Slate)
    const carPalette = [0xf2f4f7, 0x20354d, 0x8d97a3, 0x1f242a, 0x244642, 0xb8b2a6, 0x4b5868, 0x6b2f34];
    const suvCombos = [
      [0x22364d, 0xcad0d6], // Two-tone flagship blue + silver roof
      [0x1e2228, 0x1e2228], // Obsidian black
      [0xedeff2, 0x20252b], // Pearl white + black roof
      [0x26443f, 0xcad0d6], // Deep emerald + silver roof
      [0x7b8591, 0x20252b], // Titanium silver + black roof
    ];

    const vehicles = [];
    let baseTailEm = 0.28;

    function spawnVehicle(built, pr, startDist, speed) {
      const look = Math.min(2.6, built.halfLength * 0.85);
      const p = sampleRoute(pr, startDist, look);
      const yCenter = getRoadY(p.x, p.z, pr.roadLift);
      const lookFx = Math.sin(p.yaw) * look;
      const lookFz = Math.cos(p.yaw) * look;
      const hFront = getRoadY(p.x + lookFx, p.z + lookFz, pr.roadLift);
      const hRear = getRoadY(p.x - lookFx, p.z - lookFz, pr.roadLift);
      const initPitch = -Math.atan2(hFront - hRear, look * 2);

      built.mesh.position.set(p.x, yCenter, p.z);
      built.mesh.rotation.order = 'YXZ';
      built.mesh.rotation.y = p.yaw;
      built.mesh.rotation.x = initPitch;
      root.add(built.mesh);
      vehicles.push({
        mesh: built.mesh,
        wheels: built.wheels,
        tailMesh: built.tailMesh,
        isBraking: false,
        halfLength: built.halfLength,
        halfWidth: built.halfWidth || 0.98,
        height: built.height || 1.7,
        pr,
        dist: startDist,
        speed,
        speedFactor: 1.0,
        curYaw: p.yaw,
        curPitch: initPitch,
        curLeg: p.leg,
        curLap: p.lap,
      });
    }

    // 1. Real outer municipal roads (地锦路 / 景天路 / 稻香湖路 / 文松路 / 紫雀路)
    // Trim 地锦路 west tip (-620 -> -596) so vehicles stay strictly on paved R83 asphalt!
    const outerRoutes = (data.trafficRoutes || []).map((r) => {
      const pts = r.points.map((p) => (
        r.id.indexOf('DIJIN') >= 0 && p[0] < -598 ? [-596, -296.4] : p
      ));
      return precomputeRoute({
        ...r,
        points: pts,
        roadLift: r.id.indexOf('DAOXIANG') >= 0 ? 0.168 : 0.148,
      });
    }).filter((r) => r.total > 40);

    outerRoutes.forEach((pr, ri) => {
      const count = pr.total > 700 ? 4 : (pr.total > 450 ? 3 : 2);
      for (let i = 0; i < count; i++) {
        const isBus = (ri % 2 === 0) && i === 0;
        const isSuv = !isBus && ((ri + i) % 2 === 1);
        const plate = evPlates[(ri * 3 + i) % evPlates.length];
        let built;
        if (isBus) {
          built = createShuttleBusMesh(mats, sharedGeos, vehicleGeoCache, busPlateMat, busBannerMat);
        } else if (isSuv) {
          const combo = suvCombos[(ri + i) % suvCombos.length];
          built = createModernSuvMesh(combo[0], combo[1], mats, getPaintMaterial, sharedGeos, vehicleGeoCache, plate);
        } else {
          built = createSleekSedanMesh(carPalette[(ri * 3 + i) % carPalette.length], mats, getPaintMaterial, sharedGeos, vehicleGeoCache, plate);
        }
        const startDist = (pr.total / count) * i + ((ri * 28) % (pr.total / count));
        const spd = (pr.route.speed || 7.2) * (isBus ? 0.80 : (isSuv ? 0.95 : 0.92 + ((i + ri) % 3) * 0.10));
        spawnVehicle(built, pr, startDist, spd);
      }
    });

    // 2. Real internal campus one-way closed loops (M / K / J zones — strictly following real OSM road geometry!)
    // Using one-way closed loops with laneOffset = 0 keeps all vehicles (including 2.52m shuttle buses) strictly centered on
    // 5.4m / 6.8m asphalt with zero opposing overlap and zero turnaround fishtail!
    const roadById = {};
    (data.roads || []).forEach((r) => { roadById[r.id] = r; });

    const closedCampusLoops = [];

    // M-zone East Wing Loop around Q10/Q11 (R7[3..29] is a natural 733m closed loop)
    if (roadById.R7 && roadById.R7.points.length >= 20) {
      closedCampusLoops.push({
        id: 'INT_M_R7_LOOP',
        points: roadById.R7.points.slice(3),
        speed: 5.0,
        count: 3,
        types: ['bus', 'sedan', 'suv'],
        lift: 0.108,
      });
    }

    // M-zone South & Central Park Grand Loop: R23 + R6 + R62 + R28 + R40 + R15 + R20 (1,243m closed one-way loop)
    if (roadById.R23 && roadById.R6 && roadById.R62 && roadById.R28 && roadById.R40 && roadById.R15 && roadById.R20) {
      const mSouthPts = []
        .concat(roadById.R23.points.slice(0, 23))
        .concat([roadById.R6.points[2]])
        .concat(roadById.R62.points.slice(1, 7))
        .concat(roadById.R28.points.slice(7, 13).reverse())
        .concat(roadById.R40.points.slice(1, 21))
        .concat([roadById.R15.points[6]])
        .concat(roadById.R20.points.slice(0, 9).reverse());
      closedCampusLoops.push({
        id: 'INT_M_SOUTH_LOOP',
        points: mSouthPts,
        speed: 4.5,
        count: 5,
        types: ['bus', 'buggy', 'suv', 'sedan', 'buggy'],
        lift: 0.108,
      });
    }

    // M-zone North & Central Grand Loop: R90 + R10 + R6 + R62 + R28 + R13 + R14 + R26 + R8 + R9 + R11 (1,324m closed one-way loop)
    // Shares R62 & R28[12..7] with INT_M_SOUTH_LOOP in the EXACT SAME eastbound direction (merge-only, never opposing!).
    if (roadById.R90 && roadById.R10 && roadById.R6 && roadById.R62 && roadById.R28 && roadById.R13 && roadById.R14 && roadById.R26 && roadById.R8 && roadById.R9 && roadById.R11) {
      const mNorthPts = []
        .concat(roadById.R90.points.slice(0, 7).reverse())
        .concat(roadById.R10.points.slice(7, 12).reverse())
        .concat([roadById.R6.points[2]])
        .concat(roadById.R62.points.slice(1, 7))
        .concat(roadById.R28.points.slice(0, 13).reverse())
        .concat([roadById.R13.points[4]])
        .concat(roadById.R14.points.slice(1, 3))
        .concat(roadById.R26.points.slice(1, 8).reverse())
        .concat([
          roadById.R8.points[1], roadById.R8.points[2], roadById.R8.points[3],
          roadById.R8.points[10], roadById.R8.points[9], roadById.R8.points[8], roadById.R8.points[7],
        ])
        .concat(roadById.R9.points.slice(0, 4).reverse())
        .concat(roadById.R11.points.slice(0, 13).reverse());
      closedCampusLoops.push({
        id: 'INT_M_NORTH_LOOP',
        points: mNorthPts,
        speed: 4.6,
        count: 5,
        types: ['buggy', 'suv', 'bus', 'buggy', 'sedan'],
        lift: 0.108,
      });
    }

    // K-zone closed loop (R133)
    if (roadById.R133 && roadById.R133.points.length >= 4) {
      closedCampusLoops.push({
        id: 'INT_K_R133',
        points: roadById.R133.points,
        speed: 4.8,
        count: 2,
        types: ['buggy', 'suv'],
        lift: 0.128,
      });
    }

    // J-zone perimeter closed loop (R137 + R124)
    if (roadById.R137 && roadById.R124) {
      const r124Pts = roadById.R124.points;
      const idxStart = r124Pts.findIndex((p) => Math.hypot(p[0] + 597.23, p[1] + 517.89) < 2.0);
      const idxEnd = r124Pts.findIndex((p) => Math.hypot(p[0] + 264.62, p[1] + 659.65) < 2.0);
      if (idxStart >= 0 && idxEnd > idxStart) {
        const jLoop = roadById.R137.points.concat(r124Pts.slice(idxStart + 1, idxEnd + 1));
        closedCampusLoops.push({
          id: 'INT_J_LOOP',
          points: jLoop,
          speed: 4.6,
          count: 3,
          types: ['buggy', 'bus', 'suv'],
          lift: 0.128,
        });
      }
    }

    closedCampusLoops.forEach((cl, cli) => {
      const pr = precomputeRoute({
        id: cl.id,
        points: cl.points,
        laneOffset: 0,
        speed: cl.speed,
        pingPong: false,
        closed: true,
        roadLift: cl.lift,
      });
      if (pr.total < 40) return;
      for (let i = 0; i < cl.count; i++) {
        const vtype = cl.types[i % cl.types.length];
        const plate = evPlates[(cli * 2 + i + 1) % evPlates.length];
        let built;
        if (vtype === 'buggy') {
          built = createCampusBuggyMesh(mats, sharedGeos, vehicleGeoCache, buggyPlateMat);
        } else if (vtype === 'bus') {
          built = createShuttleBusMesh(mats, sharedGeos, vehicleGeoCache, busPlateMat, busBannerMat);
        } else if (vtype === 'suv') {
          const combo = suvCombos[(cli + i) % suvCombos.length];
          built = createModernSuvMesh(combo[0], combo[1], mats, getPaintMaterial, sharedGeos, vehicleGeoCache, plate);
        } else {
          built = createSleekSedanMesh(carPalette[(cli * 2 + i + 1) % carPalette.length], mats, getPaintMaterial, sharedGeos, vehicleGeoCache, plate);
        }
        const startDist = (pr.total / cl.count) * i + 26 + cli * 19;
        spawnVehicle(built, pr, startDist, cl.speed * (vtype === 'buggy' ? 0.88 : 1.0));
      }
    });

    scene.add(root);

    function setLightingMode(mode) {
      if (mode === 'night') {
        mats.head.emissiveIntensity = 3.2;
        baseTailEm = 2.2;
        mats.beam.opacity = 0.92;
        mats.beam.visible = true;
        busBannerMat.emissiveIntensity = 1.4;
      } else if (mode === 'dusk') {
        mats.head.emissiveIntensity = 1.8;
        baseTailEm = 1.3;
        mats.beam.opacity = 0.42;
        mats.beam.visible = true;
        busBannerMat.emissiveIntensity = 1.0;
      } else {
        mats.head.emissiveIntensity = 0.35;
        baseTailEm = 0.28;
        mats.beam.opacity = 0.0;
        mats.beam.visible = false;
        busBannerMat.emissiveIntensity = 0.75;
      }
      mats.tail.emissiveIntensity = baseTailEm;
      mats.tailBrake.emissiveIntensity = Math.max(baseTailEm + 1.6, 2.4);
    }

    function update(dt, playerPos, pedActors) {
      const yawBlend = Math.min(1, dt * 8.5);
      const pitchBlend = Math.min(1, dt * 7.5);
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const fx = Math.sin(v.curYaw), fz = Math.cos(v.curYaw);

        // 1. Polite pedestrian yielding for player: brake smoothly & emergency-stop if immediately ahead or brushing hull
        let targetFactor = 1.0;
        let emergencyStop = false;
        if (playerPos && Math.abs(v.mesh.position.y - playerPos.y) < 2.4) {
          const dx = playerPos.x - v.mesh.position.x;
          const dz = playerPos.z - v.mesh.position.z;
          const d2 = dx * dx + dz * dz;
          const stopDist = v.halfLength + 9.5;
          if (d2 < stopDist * stopDist) {
            const forward = dx * fx + dz * fz;
            const lateral = Math.abs(dx * fz - dz * fx);
            if (forward > -v.halfLength * 0.65 && forward < v.halfLength + 1.35 && lateral < v.halfWidth + 0.95) {
              targetFactor = 0.0;
              emergencyStop = true;
            } else if (forward > 0 && forward < stopDist && lateral < v.halfWidth + 1.25) {
              targetFactor = Math.min(targetFactor, forward < v.halfLength + 2.8 ? 0.0 : Math.min(1.0, (forward - (v.halfLength + 2.8)) / 6.0));
            }
          }
        }

        // 2. Polite yielding for campus pedestrians crossing in front of vehicle lane
        if (!emergencyStop && pedActors && pedActors.length) {
          const pStopDist = v.halfLength + 7.0;
          const pStopDist2 = pStopDist * pStopDist;
          for (let p = 0; p < pedActors.length; p++) {
            const ped = pedActors[p];
            if (Math.abs(v.mesh.position.y - ped.y) > 2.2) continue;
            const dx = ped.x - v.mesh.position.x;
            const dz = ped.z - v.mesh.position.z;
            if (Math.abs(dx) > pStopDist || Math.abs(dz) > pStopDist) continue;
            if (dx * dx + dz * dz > pStopDist2) continue;
            const forward = dx * fx + dz * fz;
            const lateral = Math.abs(dx * fz - dz * fx);
            if (forward > -v.halfLength * 0.4 && forward < v.halfLength + 1.15 && lateral < v.halfWidth + 0.65) {
              targetFactor = 0.0;
              emergencyStop = true;
              break;
            } else if (forward > 0 && forward < pStopDist && lateral < v.halfWidth + 0.78) {
              const f = forward < v.halfLength + 2.2 ? 0.0 : Math.min(1.0, (forward - (v.halfLength + 2.2)) / 4.8);
              if (f < targetFactor) targetFactor = f;
            }
          }
        }

        // 3. Vehicle <-> Vehicle safe following, merging, and intersection yielding (prevents rear-ends & T-bones)
        if (!emergencyStop) {
          const vx = v.mesh.position.x;
          const vz = v.mesh.position.z;
          for (let j = 0; j < vehicles.length; j++) {
            if (j === i) continue;
            const v2 = vehicles[j];
            const checkDist = v.halfLength + v2.halfLength + 11.5;
            const dx = v2.mesh.position.x - vx;
            const dz = v2.mesh.position.z - vz;
            if (Math.abs(dx) > checkDist || Math.abs(dz) > checkDist) continue;
            if (dx * dx + dz * dz > checkDist * checkDist) continue;

            const f2x = Math.sin(v2.curYaw), f2z = Math.cos(v2.curYaw);
            const headingDot = fx * f2x + fz * f2z;
            if (headingDot <= -0.65) continue; // Opposing lanes are already separated by road geometry

            const forward = dx * fx + dz * fz;
            const lateral = Math.abs(dx * fz - dz * fx);
            const projLen = Math.abs(f2x * fx + f2z * fz) * v2.halfLength + Math.abs(f2z * fx - f2x * fz) * v2.halfWidth;
            const projLat = Math.abs(f2x * fz - f2z * fx) * v2.halfLength + Math.abs(f2z * fz + f2x * fx) * v2.halfWidth;

            if (headingDot >= 0.45) {
              // Same-direction following & smooth lane merging
              if (forward <= 0) continue;
              const followDist = v.halfLength + projLen + 6.2;
              if (forward >= followDist) continue;
              if (lateral > v.halfWidth + projLat + 0.75) continue;
              const minGap = v.halfLength + projLen + 1.9;
              if (forward < minGap) {
                targetFactor = 0.0;
                emergencyStop = true;
                break;
              }
              const f = Math.min(1.0, (forward - minGap) / 4.3);
              if (f < targetFactor) targetFactor = f;
            } else {
              // Cross-traffic / intersection right-of-way yield
              const crossStop = v.halfLength + projLen + 9.5;
              if (forward <= -v.halfLength * 0.25 || forward >= crossStop) continue;
              const gapAhead = forward - v.halfLength - projLen;
              const inMyPath = lateral < v.halfWidth + projLat + 1.25;

              if (inMyPath) {
                // Other vehicle is already inside or directly entering our corridor -> always yield before reaching it
                if (gapAhead < 2.2) {
                  targetFactor = 0.0;
                  emergencyStop = true;
                  break;
                }
                const f = Math.min(1.0, (gapAhead - 2.2) / 6.0);
                if (f < targetFactor) targetFactor = f;
              } else {
                // Both approaching the same crossing: check if other vehicle's nose is heading toward our lane
                const forward2 = -(dx * f2x + dz * f2z);
                const lateral2 = Math.abs(-dx * f2z + dz * f2x);
                const projLen2 = Math.abs(fx * f2x + fz * f2z) * v.halfLength + Math.abs(fz * f2x - fx * f2z) * v.halfWidth;
                const projLat2 = Math.abs(fx * f2z - fz * f2x) * v.halfLength + Math.abs(fz * f2z + fx * f2x) * v.halfWidth;
                if (forward2 > -v2.halfLength * 0.2 && forward2 < v2.halfLength + projLen2 + 10.5 && lateral < v.halfWidth + projLat + 6.5) {
                  const gap2 = forward2 - v2.halfLength - projLen2;
                  const iAmAlreadyInTheirPath = lateral2 < v2.halfWidth + projLat2 + 1.0;
                  // Yield if they are closer to the conflict zone (or tie-break by index when equidistant) and we haven't already crossed into their lane
                  if (!iAmAlreadyInTheirPath && (gapAhead > gap2 + 0.4 || (Math.abs(gapAhead - gap2) <= 0.4 && i > j))) {
                    if (gapAhead < 2.4) {
                      targetFactor = 0.0;
                      emergencyStop = true;
                      break;
                    }
                    const f = Math.min(1.0, (gapAhead - 2.4) / 6.5);
                    if (f < targetFactor) targetFactor = f;
                  }
                }
              }
            }
          }
        }

        if (emergencyStop) {
          v.speedFactor = 0;
        } else {
          const accelRate = targetFactor < v.speedFactor ? 8.0 : 2.2;
          v.speedFactor += (targetFactor - v.speedFactor) * Math.min(1, dt * accelRate);
          if (v.speedFactor < 0.01 && targetFactor === 0) v.speedFactor = 0;
        }

        // Brighten brake lights cleanly by swapping shared cruising/braking taillight materials
        const braking = v.speedFactor < 0.85;
        if (braking !== v.isBraking) {
          v.isBraking = braking;
          v.tailMesh.material = braking ? mats.tailBrake : mats.tail;
        }

        const step = v.speed * v.speedFactor * dt;
        const nextDist = v.dist + step;
        const look = Math.min(2.6, v.halfLength * 0.85);
        const p = sampleRoute(v.pr, nextDist, look);

        // On open non-closed outer routes, avoid respawning onto a vehicle still near d = 0
        let snapped = false;
        if (!v.pr.closed && !v.pr.pingPong && p.lap !== v.curLap) {
          let spawnBlocked = false;
          for (let j = 0; j < vehicles.length; j++) {
            if (j === i) continue;
            const v2 = vehicles[j];
            const minClear = v.halfLength + v2.halfLength + 3.0;
            const ddx = v2.mesh.position.x - p.x;
            const ddz = v2.mesh.position.z - p.z;
            if (ddx * ddx + ddz * ddz < minClear * minClear) {
              spawnBlocked = true;
              break;
            }
          }
          if (spawnBlocked) {
            v.speedFactor = 0;
            continue;
          }
          v.curLap = p.lap;
          snapped = true;
        } else if (v.pr.pingPong && p.leg !== v.curLeg) {
          v.curLeg = p.leg;
          snapped = true;
        }

        v.dist = nextDist;
        v.curYaw = snapped ? p.yaw : lerpAngle(v.curYaw, p.yaw, yawBlend);

        const yCenter = getRoadY(p.x, p.z, v.pr.roadLift);
        const lookFx = Math.sin(v.curYaw) * look;
        const lookFz = Math.cos(v.curYaw) * look;
        const hFront = getRoadY(p.x + lookFx, p.z + lookFz, v.pr.roadLift);
        const hRear = getRoadY(p.x - lookFx, p.z - lookFz, v.pr.roadLift);
        const targetPitch = -Math.atan2(hFront - hRear, look * 2);
        v.curPitch = snapped ? targetPitch : (v.curPitch + (targetPitch - v.curPitch) * pitchBlend);

        v.mesh.position.set(p.x, yCenter, p.z);
        v.mesh.rotation.y = v.curYaw;
        v.mesh.rotation.x = v.curPitch;

        // Spin all 4 instanced alloy wheels cleanly with forward travel
        if (step > 1e-5) {
          v.wheels.spin += step / v.wheels.radius;
          writeWheelInstances(v.wheels.tireInst, v.wheels.rimInst, v.wheels.positions, v.wheels.spin);
        }
      }
    }

    /* Solid OBB (Oriented Bounding Box) collision: push player circle cleanly out of every vehicle hull */
    function resolvePlayerCollision(px, pz, py, radius, prevX, prevZ) {
      let x = px;
      let z = pz;
      let hit = false;
      let nxSum = 0;
      let nzSum = 0;
      const r = Math.max(radius || 0.46, 0.56);
      const hasPrev = typeof prevX === 'number' && typeof prevZ === 'number';

      for (let pass = 0; pass < 2; pass++) {
        let passHit = false;
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          const vx = v.mesh.position.x;
          const vy = v.mesh.position.y;
          const vz = v.mesh.position.z;
          // Allow jumping completely over a low hood/roof if player clears vehicle height
          if (typeof py === 'number' && py > vy + v.height + 0.05) continue;

          const hw = v.halfWidth + 0.06;
          const hl = v.halfLength + 0.06;
          const maxR = hl + hw + r + 0.5;
          const dx = x - vx;
          const dz = z - vz;
          if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
          if (dx * dx + dz * dz > maxR * maxR) continue;

          const fx = Math.sin(v.curYaw);
          const fz = Math.cos(v.curYaw);
          const rx = fz;
          const rz = -fx;

          // Transform player position into vehicle's local oriented frame (+Z forward, +X right)
          let lx = dx * rx + dz * rz;
          let lz = dx * fx + dz * fz;

          const cx = Math.max(-hw, Math.min(hw, lx));
          const cz = Math.max(-hl, Math.min(hl, lz));
          const ex = lx - cx;
          const ez = lz - cz;
          const d2 = ex * ex + ez * ez;

          if (d2 >= r * r) continue;

          hit = true;
          passHit = true;
          let lnx = 0;
          let lnz = 0;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            lnx = ex / d;
            lnz = ez / d;
            const push = r - d + 0.015;
            lx += lnx * push;
            lz += lnz * push;
          } else {
            // Inside vehicle OBB: prefer pushing back toward the side the player entered from so they never tunnel through
            let usePrev = false;
            if (hasPrev) {
              const pdx = prevX - vx;
              const pdz = prevZ - vz;
              const plx = pdx * rx + pdz * rz;
              const plz = pdx * fx + pdz * fz;
              if (Math.abs(plx) > 1e-4 || Math.abs(plz) > 1e-4) {
                usePrev = true;
                if (Math.abs(plx) / hw >= Math.abs(plz) / hl) {
                  lnx = plx >= 0 ? 1 : -1;
                  lx = lnx * (hw + r + 0.02);
                } else {
                  lnz = plz >= 0 ? 1 : -1;
                  lz = lnz * (hl + r + 0.02);
                }
              }
            }
            if (!usePrev) {
              const penX = hw - Math.abs(lx);
              const penZ = hl - Math.abs(lz);
              if (penX < penZ) {
                lnx = lx >= 0 ? 1 : -1;
                lx = lnx * (hw + r + 0.02);
              } else {
                lnz = lz >= 0 ? 1 : -1;
                lz = lnz * (hl + r + 0.02);
              }
            }
          }

          // Transform back to world XZ
          x = vx + lx * rx + lz * fx;
          z = vz + lx * rz + lz * fz;
          nxSum += lnx * rx + lnz * fx;
          nzSum += lnx * rz + lnz * fz;
        }
        if (!passHit) break;
      }

      const nLen = Math.hypot(nxSum, nzSum);
      const nx = nLen > 1e-6 ? nxSum / nLen : 0;
      const nz = nLen > 1e-6 ? nzSum / nLen : 0;
      return { x, z, hit, nx, nz };
    }

    return {
      group: root,
      vehicleCount: vehicles.length,
      setLightingMode,
      resolvePlayerCollision,
      update,
    };
  }

  window.BeiyanApp.buildTraffic = buildTraffic;
})();
