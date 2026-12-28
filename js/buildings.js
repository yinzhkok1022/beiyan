/* 3D Campus Architecture: Recessed Colonnades, Curtain Walls, Courtyards, Signs & Gates */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function signedAreaXZ(poly) {
    if (!poly || poly.length < 3) return 0;
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a * 0.5;
  }

  function makeShapeFromXZ(poly, holes) {
    const outerArea = signedAreaXZ(poly);
    const shape = new THREE.Shape();
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (i === 0) shape.moveTo(p[0], -p[1]);
      else shape.lineTo(p[0], -p[1]);
    }
    shape.closePath();
    if (holes && holes.length) {
      for (let h = 0; h < holes.length; h++) {
        const hp = holes[h];
        if (!hp || hp.length < 3) continue;
        // Ensure hole winding is strictly opposite to outer polygon so interior courtyard walls face inward cleanly
        const holeArea = signedAreaXZ(hp);
        const reverse = outerArea !== 0 && holeArea * outerArea > 0;
        const path = new THREE.Path();
        for (let i = 0; i < hp.length; i++) {
          const p = reverse ? hp[hp.length - 1 - i] : hp[i];
          if (i === 0) path.moveTo(p[0], -p[1]);
          else path.lineTo(p[0], -p[1]);
        }
        path.closePath();
        shape.holes.push(path);
      }
    }
    return shape;
  }

  /* =====================================================================
   * Procedural Architectural Canvas Textures (100% offline, zero URLs)
   * ===================================================================== */
  function cfgProcTex(canvas, rx, ry, srgb) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx || 1, ry || 1);
    tex.anisotropy = 4;
    if (srgb && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createSolarPanelTexture() {
    const w = 512, h = 512;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    // Anodized aluminum outer frame
    ctx.fillStyle = '#aeb9c6';
    ctx.fillRect(0, 0, w, h);
    // 2x4 module sub-grid
    const modCols = 2, modRows = 4;
    const mw = w / modCols, mh = h / modRows;
    for (let r = 0; r < modRows; r++) {
      for (let col = 0; col < modCols; col++) {
        const mx = col * mw + 5, my = r * mh + 5;
        const bw = mw - 10, bh = mh - 10;
        const grad = ctx.createLinearGradient(mx, my, mx + bw, my + bh);
        grad.addColorStop(0, '#122645');
        grad.addColorStop(0.5, '#1c3b6b');
        grad.addColorStop(1, '#0e1d38');
        ctx.fillStyle = grad;
        ctx.fillRect(mx, my, bw, bh);
        // Individual silicon wafer cells & silver busbars
        const cellC = 6, cellR = 3;
        const cw = bw / cellC, ch = bh / cellR;
        ctx.strokeStyle = 'rgba(170,205,235,0.42)';
        ctx.lineWidth = 1.2;
        for (let ci = 1; ci < cellC; ci++) {
          ctx.beginPath(); ctx.moveTo(mx + ci * cw, my); ctx.lineTo(mx + ci * cw, my + bh); ctx.stroke();
        }
        for (let ri = 1; ri < cellR; ri++) {
          ctx.beginPath(); ctx.moveTo(mx, my + ri * ch); ctx.lineTo(mx + bw, my + ri * ch); ctx.stroke();
        }
        // Fine horizontal busbar lines
        ctx.strokeStyle = 'rgba(205,225,245,0.22)';
        ctx.lineWidth = 0.7;
        for (let ri = 0; ri < cellR; ri++) {
          const y1 = my + (ri + 0.33) * ch;
          const y2 = my + (ri + 0.67) * ch;
          ctx.beginPath(); ctx.moveTo(mx, y1); ctx.lineTo(mx + bw, y1); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(mx, y2); ctx.lineTo(mx + bw, y2); ctx.stroke();
        }
        // Diagonal specular highlight
        ctx.fillStyle = 'rgba(220,240,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(mx, my); ctx.lineTo(mx + bw * 0.45, my);
        ctx.lineTo(mx + bw * 0.12, my + bh); ctx.lineTo(mx, my + bh);
        ctx.closePath(); ctx.fill();
      }
    }
    return cfgProcTex(c, 1, 1, true);
  }

  function createMetalSeamRoofTexture() {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#7e8790';
    ctx.fillRect(0, 0, w, h);
    const panels = 16;
    const pw = w / panels;
    for (let i = 0; i < panels; i++) {
      const x = i * pw;
      const g = ctx.createLinearGradient(x, 0, x + pw, 0);
      g.addColorStop(0, '#6c747d');
      g.addColorStop(0.15, '#89929c');
      g.addColorStop(0.85, '#7c858e');
      g.addColorStop(1, '#586068');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, pw, h);
      // Standing seam rib highlight
      ctx.fillStyle = '#a4adb6';
      ctx.fillRect(x + 1, 0, 1.5, h);
      ctx.fillStyle = '#474f57';
      ctx.fillRect(x + pw - 1.5, 0, 1.5, h);
    }
    // Subtle cross lap joints
    ctx.fillStyle = 'rgba(40,46,52,0.16)';
    for (let y = 64; y < h; y += 64) ctx.fillRect(0, y, w, 1.5);
    return cfgProcTex(c, 8, 8, true);
  }

  function createChineseTileRoofTexture() {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3f4650';
    ctx.fillRect(0, 0, w, h);
    const cols = 16, rows = 12;
    const cw = w / cols, rh = h / rows;
    for (let i = 0; i < cols; i++) {
      const x = i * cw;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0, '#2c323b');
      g.addColorStop(0.35, '#4c5561');
      g.addColorStop(0.65, '#596370');
      g.addColorStop(1, '#292f37');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, cw, h);
    }
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = 'rgba(20,24,30,0.34)';
      ctx.fillRect(0, y, w, 2.5);
      ctx.fillStyle = 'rgba(180,192,205,0.12)';
      ctx.fillRect(0, y + 2.5, w, 1.5);
    }
    return cfgProcTex(c, 6, 4, true);
  }

  function createGardenFacadeTextures() {
    const w = 512, h = 512;
    const cColor = document.createElement('canvas');
    cColor.width = w; cColor.height = h;
    const ctx = cColor.getContext('2d');
    const cEm = document.createElement('canvas');
    cEm.width = w; cEm.height = h;
    const ectx = cEm.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    // Warm cream limestone / classical stucco base
    ctx.fillStyle = '#e5ded0';
    ctx.fillRect(0, 0, w, h);
    // Subtle ashlar stone bands
    ctx.fillStyle = 'rgba(130,118,98,0.14)';
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 2);

    const cols = 4, rows = 2;
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      const ry = r * ch;
      // Timber/bronze frieze & stone sill band
      ctx.fillStyle = '#5c4230';
      ctx.fillRect(0, ry, w, 14);
      ctx.fillStyle = '#c8bdab';
      ctx.fillRect(0, ry + 14, w, 6);
      ctx.fillStyle = '#cbc1ae';
      ctx.fillRect(0, ry + ch - 12, w, 12);

      for (let col = 0; col < cols; col++) {
        const cx = col * cw;
        const wx = cx + 18, wy = ry + 34, ww = cw - 36, wh = ch - 56;
        // Dark timber/bronze neo-classical window surround
        ctx.fillStyle = '#4a3526';
        ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        // Warm reflective interior glass
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#445864');
        g.addColorStop(0.55, '#5d7380');
        g.addColorStop(1, '#31424c');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        // Night warm golden lantern glow
        const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
        eg.addColorStop(0, '#ffe3ad');
        eg.addColorStop(0.55, '#f2b866');
        eg.addColorStop(1, '#c47e34');
        ectx.fillStyle = eg;
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
        // Traditional Chinese lattice mullions (dark wood)
        const drawLattice = (target, strokeCol) => {
          target.fillStyle = strokeCol;
          target.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
          target.fillRect(wx + ww * 0.25 - 1, wy, 2, wh);
          target.fillRect(wx + ww * 0.75 - 1, wy, 2, wh);
          target.fillRect(wx, wy + wh * 0.25 - 1.5, ww, 3);
          target.fillRect(wx, wy + wh * 0.65 - 1.5, ww, 3);
        };
        drawLattice(ctx, '#4a3526');
        drawLattice(ectx, '#000000');
      }
    }
    return {
      map: cfgProcTex(cColor, 1, 1, true),
      emissiveMap: cfgProcTex(cEm, 1, 1, true),
    };
  }

  function createGarageGlassTexture() {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#4296ab');
    g.addColorStop(0.45, '#68b9ca');
    g.addColorStop(1, '#337f94');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Crisp laminated glass panel seams & diagonal sky reflections
    ctx.fillStyle = 'rgba(235,252,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(92, 0); ctx.lineTo(30, h); ctx.lineTo(-20, h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(28,58,72,0.45)';
    for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 3, h);
    for (let y = 0; y < h; y += 64) ctx.fillRect(0, y, w, 2);
    return cfgProcTex(c, 1, 1, true);
  }

  function createLouverTexture() {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#aeb4ba';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = '#4e565e';
      ctx.fillRect(0, y, w, 5);
      ctx.fillStyle = '#cfd4d9';
      ctx.fillRect(0, y + 5, w, 4);
      ctx.fillStyle = '#8b939b';
      ctx.fillRect(0, y + 9, w, 3);
    }
    ctx.fillStyle = '#606870';
    ctx.fillRect(0, 0, 6, h);
    ctx.fillRect(w - 6, 0, 6, h);
    return cfgProcTex(c, 2, 2, true);
  }

  /* Build a 4-slope hipped roof (or truncated hip roof with flat upper crown plateau) in local XZ */
  function createHippedRoofGeometry(minX, maxX, minZ, maxZ, baseY, ridgeH, topInsetX, topInsetZ) {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const ix = Math.min(w * 0.49, Math.max(0.05, topInsetX));
    const iz = Math.min(d * 0.49, Math.max(0.05, topInsetZ));
    const x0 = minX, x1 = maxX, z0 = minZ, z1 = maxZ;
    const tx0 = minX + ix, tx1 = maxX - ix, tz0 = minZ + iz, tz1 = maxZ - iz;
    const y0 = baseY, y1 = baseY + ridgeH;

    const pos = [];
    const uvs = [];
    function pushTri(a, b, c, uva, uvb, uvc) {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
    }
    function pushQuad(a, b, c, dPt, su, sv) {
      const lenA = Math.hypot(b[0] - a[0], b[2] - a[2]) / (su || 12);
      const slopeLen = Math.hypot(dPt[0] - a[0], dPt[1] - a[1], dPt[2] - a[2]) / (sv || 12);
      pushTri(a, b, c, [0, 0], [lenA, 0], [lenA, slopeLen]);
      pushTri(a, c, dPt, [0, 0], [lenA, slopeLen], [0, slopeLen]);
    }

    const bNW = [x0, y0, z0], bNE = [x1, y0, z0], bSE = [x1, y0, z1], bSW = [x0, y0, z1];
    const tNW = [tx0, y1, tz0], tNE = [tx1, y1, tz0], tSE = [tx1, y1, tz1], tSW = [tx0, y1, tz1];

    // Outward-facing CCW triangles (verified by cross product)
    pushQuad(bSW, bSE, tSE, tSW, 14, 14); // South slope (+Z)
    pushQuad(bSE, bNE, tNE, tSE, 14, 14); // East slope (+X)
    pushQuad(bNE, bNW, tNW, tNE, 14, 14); // North slope (-Z)
    pushQuad(bNW, bSW, tSW, tNW, 14, 14); // West slope (-X)
    // Flat upper crown plateau (when truncated)
    if (tx1 - tx0 > 0.2 && tz1 - tz0 > 0.2) {
      pushQuad(tSW, tSE, tNE, tNW, 14, 14);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  /* Offset a convex/rounded 2D XZ polygon outward by dist meters (used for Q27 double-tier elliptical overhang) */
  function offsetPolyOutward(poly, dist) {
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    return poly.map((p) => {
      const dx = p[0] - cx, dz = p[1] - cz;
      const len = Math.hypot(dx, dz) || 1;
      return [p[0] + (dx / len) * dist, p[1] + (dz / len) * dist];
    });
  }

  /* Create extruded prism sitting from y = y0 to y = y0 + h with world-metric side UVs (supports inner holes) */
  function createExtrudedPrism(poly, y0, h, bevel, holes) {
    const shape = makeShapeFromXZ(poly, holes);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: !!bevel,
      bevelThickness: bevel ? 0.14 : 0,
      bevelSize: bevel ? 0.12 : 0,
      bevelSegments: 1,
      steps: 1,
    });
    geom.rotateX(-Math.PI / 2);
    if (y0 !== 0) {
      geom.translate(0, y0, 0);
    }
    geom.computeVertexNormals();
    return geom;
  }

  /* Merge multiple ExtrudeGeometries with matching material groups (e.g. [roof, side]) into 1 BufferGeometry */
  function mergeMultiGroupGeometries(geos, numGroups) {
    if (!geos.length) return null;
    const prepared = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const groupCounts = new Array(numGroups).fill(0);
    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i];
      for (let gi = 0; gi < g.groups.length; gi++) {
        const gr = g.groups[gi];
        if (gr.materialIndex >= 0 && gr.materialIndex < numGroups) {
          groupCounts[gr.materialIndex] += gr.count;
        }
      }
    }
    let totalVerts = 0;
    const groupOffsets = new Array(numGroups).fill(0);
    for (let m = 0; m < numGroups; m++) {
      groupOffsets[m] = totalVerts;
      totalVerts += groupCounts[m];
    }
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const hasUv = prepared.every((g) => !!g.attributes.uv);
    const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
    const writeCursor = groupOffsets.slice();

    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i];
      const gp = g.attributes.position.array;
      const gn = g.attributes.normal ? g.attributes.normal.array : null;
      const gu = hasUv ? g.attributes.uv.array : null;
      for (let gi = 0; gi < g.groups.length; gi++) {
        const gr = g.groups[gi];
        const m = gr.materialIndex;
        if (m < 0 || m >= numGroups) continue;
        const dst = writeCursor[m];
        const srcStart = gr.start;
        const count = gr.count;
        pos.set(gp.subarray(srcStart * 3, (srcStart + count) * 3), dst * 3);
        if (gn) norm.set(gn.subarray(srcStart * 3, (srcStart + count) * 3), dst * 3);
        if (gu) uv.set(gu.subarray(srcStart * 2, (srcStart + count) * 2), dst * 2);
        writeCursor[m] += count;
      }
      g.dispose();
      if (prepared[i] !== geos[i]) geos[i].dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    if (uv) merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (let m = 0; m < numGroups; m++) {
      if (groupCounts[m] > 0) merged.addGroup(groupOffsets[m], groupCounts[m], m);
    }
    return merged;
  }

  /* Merge single-material BufferGeometries (supports both indexed and non-indexed sets) */
  function mergeSingleMatGeometries(geos) {
    if (!geos.length) return null;
    if (geos.length === 1) return geos[0];
    const allIndexed = geos.every((g) => !!g.index);
    const hasUv = geos.every((g) => !!g.attributes.uv);
    const hasNorm = geos.every((g) => !!g.attributes.normal);

    if (allIndexed) {
      let totalVerts = 0;
      let totalIdx = 0;
      for (let i = 0; i < geos.length; i++) {
        totalVerts += geos[i].attributes.position.count;
        totalIdx += geos[i].index.count;
      }
      const pos = new Float32Array(totalVerts * 3);
      const norm = hasNorm ? new Float32Array(totalVerts * 3) : null;
      const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
      const idx = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
      let vOff = 0;
      let iOff = 0;
      for (let i = 0; i < geos.length; i++) {
        const g = geos[i];
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vOff * 3);
        if (norm) norm.set(g.attributes.normal.array, vOff * 3);
        if (uv) uv.set(g.attributes.uv.array, vOff * 2);
        const gi = g.index.array;
        for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
        vOff += vc;
        iOff += gi.length;
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (norm) merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      if (uv) merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      merged.setIndex(new THREE.BufferAttribute(idx, 1));
      if (!norm) merged.computeVertexNormals();
      return merged;
    }

    const prepared = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let totalVerts = 0;
    for (let i = 0; i < prepared.length; i++) totalVerts += prepared[i].attributes.position.count;
    const pos = new Float32Array(totalVerts * 3);
    const norm = hasNorm ? new Float32Array(totalVerts * 3) : null;
    const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
    let vOff = 0;
    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i];
      const vc = g.attributes.position.count;
      pos.set(g.attributes.position.array, vOff * 3);
      if (norm) norm.set(g.attributes.normal.array, vOff * 3);
      if (uv) uv.set(g.attributes.uv.array, vOff * 2);
      vOff += vc;
      g.dispose();
      if (prepared[i] !== geos[i]) geos[i].dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (norm) merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    if (uv) merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!norm) merged.computeVertexNormals();
    return merged;
  }

  /* Collector for batching repeated architectural elements into minimal InstancedMeshes */
  function createInstanceCollector() {
    const buckets = Object.create(null);
    const dummy = new THREE.Object3D();
    const mLocal = new THREE.Matrix4();
    const mFinal = new THREE.Matrix4();
    const qTmp = new THREE.Quaternion();
    const vPos = new THREE.Vector3();
    const vScale = new THREE.Vector3();
    const eRot = new THREE.Euler();

    function pushMat(key, mat) {
      let list = buckets[key];
      if (!list) {
        list = [];
        buckets[key] = list;
      }
      list.push(mat);
    }

    function add(key, px, py, pz, rx, ry, rz, sx, sy, sz) {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      pushMat(key, dummy.matrix.clone());
    }

    function addUnder(key, parentMat, lx, ly, lz, rx, ry, rz, sx, sy, sz) {
      vPos.set(lx, ly, lz);
      eRot.set(rx, ry, rz);
      qTmp.setFromEuler(eRot);
      vScale.set(sx, sy, sz);
      mLocal.compose(vPos, qTmp, vScale);
      mFinal.multiplyMatrices(parentMat, mLocal);
      pushMat(key, mFinal.clone());
    }

    function build(target, key, geometry, material, castShadow, receiveShadow, name) {
      const list = buckets[key];
      if (!list || !list.length) return null;
      const im = new THREE.InstancedMesh(geometry, material, list.length);
      if (name) im.name = name;
      im.castShadow = !!castShadow;
      im.receiveShadow = !!receiveShadow;
      im.frustumCulled = false;
      for (let i = 0; i < list.length; i++) {
        im.setMatrixAt(i, list[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      target.add(im);
      return im;
    }

    return { add, addUnder, build };
  }

  function makeTransformMatrix(x, y, z, rotY) {
    return new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(rotY || 0));
  }

  /* Add an instanced box cleanly aligned from 3D point (x0,y0,z0) to (x1,y1,z1) using exact Ry*Rx matrix */
  function addSegmentBox(inst, bucketKey, x0, y0, z0, x1, y1, z1, thickX, thickY, extraLen) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const segLen = Math.hypot(dx, dy, dz);
    if (segLen < 1e-4) return;
    const horiz = Math.hypot(dx, dz) || 1e-5;
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    const m = new THREE.Matrix4()
      .makeTranslation((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
      .multiply(new THREE.Matrix4().makeRotationY(yaw))
      .multiply(new THREE.Matrix4().makeRotationX(pitch));
    inst.addUnder(bucketKey, m, 0, 0, 0, 0, 0, 0, thickX, thickY, segLen + (extraLen || 0));
  }

  /* Collect overhanging architectural edge band (cornice / slab trim / parapet) instances around polygon */
  function collectEdgeTrimInstances(inst, poly, worldYCenter, thickness, bucketKey, outWidth) {
    const w = outWidth || 0.34;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      inst.add(
        bucketKey,
        (a[0] + b[0]) * 0.5,
        worldYCenter,
        (a[1] + b[1]) * 0.5,
        0,
        -Math.atan2(dz, dx),
        0,
        len + w,
        thickness,
        w
      );
    }
  }

  /* Find the exact point on a building's corePolygon or outer polygon for a specified edge index */
  function getEdgeDoorAnchor(poly, edgeIdx, tPos) {
    const idx = ((edgeIdx % poly.length) + poly.length) % poly.length;
    const a = poly[idx];
    const b = poly[(idx + 1) % poly.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    // CCW polygon outward normal = (dz, -dx) / len
    const nx = dz / len;
    const nz = -dx / len;
    const t = typeof tPos === 'number' ? tPos : 0.5;
    return {
      x: a[0] + dx * t,
      z: a[1] + dz * t,
      nx,
      nz,
      len,
      rotY: Math.atan2(nx, nz),
    };
  }

  /* Collect realistic modern automatic double glass entrance door parts into shared InstancedMeshes */
  function collectDoorAssembly(inst, signTarget, unitBoxGeo, worldPos, rotY, opts, textures, sharedMats, signMats) {
    const width = opts.width || 5.2;
    const height = opts.height || 3.45;
    const isWide = width >= 6.4;
    const doorMat = makeTransformMatrix(worldPos[0], worldPos[1], worldPos[2], rotY);

    // Warm recessed lobby interior backdrop behind the glass doors
    inst.addUnder(
      opts.isAmenity ? 'doorBackAmenity' : 'doorBackOffice',
      doorMat,
      0, height * 0.5, -0.18,
      0, 0, 0,
      width - 0.16, height - 0.16, 0.12
    );

    // Outer anodized aluminum portal surround
    const frameThick = 0.24;
    const frameDepth = 0.36;
    inst.addUnder('darkMetalBoxesShadow', doorMat, -width * 0.5, height * 0.5, 0, 0, 0, 0, frameThick, height, frameDepth);
    inst.addUnder('darkMetalBoxesShadow', doorMat, width * 0.5, height * 0.5, 0, 0, 0, 0, frameThick, height, frameDepth);
    inst.addUnder('darkMetalBoxesShadow', doorMat, 0, height, 0.04, 0, 0, 0, width + frameThick, 0.42, frameDepth + 0.08);

    // Automatic sensor bar above doors
    inst.addUnder('darkMetalBoxesNoShadow', doorMat, 0, height - 0.18, 0.2, 0, 0, 0, 0.65, 0.12, 0.14);

    // Sliding glass door leaves (2 leaves standard, 4 leaves for grand entrances like Q13 1F)
    const leafCount = isWide ? 4 : 2;
    const leafW = (width - frameThick) / leafCount;
    const doorH = height - 0.26;
    for (let i = 0; i < leafCount; i++) {
      const lx = -width * 0.5 + frameThick * 0.5 + leafW * (i + 0.5);
      inst.addUnder('doorGlassBoxes', doorMat, lx, doorH * 0.5, 0.02, 0, 0, 0, leafW - 0.08, doorH, 0.06);

      // Vertical stiles & bottom kickplate
      inst.addUnder('darkMetalBoxesNoShadow', doorMat, lx, 0.1, 0.02, 0, 0, 0, leafW - 0.06, 0.2, 0.08);
      inst.addUnder('darkMetalBoxesNoShadow', doorMat, lx - leafW * 0.5 + 0.03, doorH * 0.5, 0.03, 0, 0, 0, 0.05, doorH, 0.08);

      // Brushed stainless vertical pull handles on center meeting leaves
      const isCenterLeft = (leafCount === 2 && i === 0) || (leafCount === 4 && i === 1);
      const isCenterRight = (leafCount === 2 && i === 1) || (leafCount === 4 && i === 2);
      if (isCenterLeft || isCenterRight) {
        const hx = lx + (isCenterLeft ? leafW * 0.38 : -leafW * 0.38);
        inst.addUnder('chromeCyls', doorMat, hx, 1.18, 0.11, 0, 0, 0, 0.022, 0.95, 0.022);
        inst.addUnder('chromeCyls', doorMat, hx, 0.82, 0.065, Math.PI / 2, 0, 0, 0.015, 0.09, 0.015);
        inst.addUnder('chromeCyls', doorMat, hx, 1.54, 0.065, Math.PI / 2, 0, 0, 0.015, 0.09, 0.015);
      }
    }

    // Crisp entrance transom sign above door header (lightweight shared unit-box Mesh per unique sign)
    if (opts.label) {
      const stex = textures.createBuildingSignTexture(opts.label, opts.subLabel || 'MAIN ENTRANCE', '#c7000b');
      const sMat = new THREE.MeshStandardMaterial({
        map: stex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: stex,
        emissiveIntensity: 0.16,
        roughness: 0.35,
      });
      if (signMats) signMats.push(sMat);
      const frameMat = sharedMats.darkMetal;
      const board = new THREE.Mesh(unitBoxGeo, [
        frameMat, frameMat, frameMat, frameMat, sMat, frameMat,
      ]);
      const p = localToWorldXZ(worldPos[0], worldPos[2], rotY, 0, 0.12);
      board.position.set(p[0], worldPos[1] + height + 0.62, p[1]);
      board.rotation.y = rotY;
      board.scale.set(Math.min(width * 0.85, 4.4), 0.86, 0.12);
      signTarget.add(board);
    }

    // Welcome stone threshold & dark anti-slip entry mat
    inst.addUnder('doorMats', doorMat, 0, 0.025, 0.95, 0, 0, 0, width + 0.8, 0.05, 1.8);

    // Sleek cylindrical potted welcome shrubs tucked flush against facade, column-cleared
    if (opts.planters !== false) {
      const pots = Array.isArray(opts.planterPositions)
        ? opts.planterPositions
        : [-1, 1].map((side) => ({ lx: side * (width * 0.5 + 0.52), lz: 0.14 }));
      for (let pi = 0; pi < pots.length; pi++) {
        const pt = pots[pi];
        inst.addUnder('doorPotCyls', doorMat, pt.lx, 0.28, pt.lz, 0, 0, 0, 1.0, 1.0, 1.0);
        inst.addUnder('doorBushSpheres', doorMat, pt.lx, 0.68, pt.lz, 0, 0, 0, 1.0, 1.12, 1.0);
      }
    }
  }

  function localToWorldXZ(gx, gz, rotY, lx, lz) {
    const c = Math.cos(rotY || 0);
    const s = Math.sin(rotY || 0);
    return [gx + lx * c + lz * s, gz - lx * s + lz * c];
  }

  function distToSegmentXZ(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-9) return Math.hypot(px - x1, pz - z1);
    let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  }

  function pointInPolygonXZ(x, z, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      const intersect = ((zi > z) !== (zj > z)) &&
        (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function signedDistToCoreXZ(x, z, b) {
    const cores = (b && b.corePolygons && b.corePolygons.length)
      ? b.corePolygons
      : (b && b.corePolygon ? [b.corePolygon] : []);
    let best = Infinity;
    for (let ci = 0; ci < cores.length; ci++) {
      const poly = cores[ci];
      if (!poly || poly.length < 3) continue;
      let dPoly = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const q = poly[(i + 1) % poly.length];
        const d = distToSegmentXZ(x, z, a[0], a[1], q[0], q[1]);
        if (d < dPoly) dPoly = d;
      }
      const sd = pointInPolygonXZ(x, z, poly) ? -dPoly : dPoly;
      if (sd < best) best = sd;
    }
    return best;
  }

  /* Compute flanking door planter positions tucked flush against core wall with >= 1.32m column clearance */
  function computeDoorPlanters(b, doorX, doorZ, rotY, width, opts) {
    if (opts && opts.planters === false) return [];
    const POT_R = 0.30;
    const MIN_COL_GAP = 1.32;
    const baseLz = (opts && typeof opts.potLz === 'number') ? opts.potLz : 0.14;
    const maxNegU = (opts && typeof opts.maxNegU === 'number') ? opts.maxNegU : (width * 0.5 + 3.6);
    const maxPosU = (opts && typeof opts.maxPosU === 'number') ? opts.maxPosU : (width * 0.5 + 3.6);
    const cols = (b && b.columns) || [];
    const colR = b ? (b.type === 'exhibition' ? 0.62 : (b.type === 'amenity' ? 0.56 : 0.50)) : 0.50;

    function evalCandidate(lx) {
      let lz = baseLz;
      let wp = localToWorldXZ(doorX, doorZ, rotY, lx, lz);
      if (b) {
        const dCore0 = signedDistToCoreXZ(wp[0], wp[1], b);
        if (dCore0 > 0.85) return null; // Avoid placing pots across open courtyard gaps
        const targetCore = POT_R - 0.02; // 2cm flush touch -> zero dead-end air gap behind pot
        const delta = Math.max(-0.26, Math.min(0.26, targetCore - dCore0));
        lz = baseLz + delta;
        wp = localToWorldXZ(doorX, doorZ, rotY, lx, lz);
        const dCore1 = signedDistToCoreXZ(wp[0], wp[1], b);
        if (dCore1 - POT_R > 0.02) return null;
      }
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (Math.hypot(wp[0] - c[0], wp[1] - c[1]) - POT_R - colR < MIN_COL_GAP) {
          return null;
        }
      }
      return { lx, lz, r: POT_R, world: wp };
    }

    const candidates = [width * 0.5 + 0.52, width * 0.5 + 0.44];
    for (let off = 0.72; off <= 3.401; off += 0.15) {
      candidates.push(width * 0.5 + off);
    }

    const maxSym = Math.min(maxNegU, maxPosU, width * 0.5 + 3.4);
    for (let i = 0; i < candidates.length; i++) {
      const absX = candidates[i];
      if (absX > maxSym) continue;
      const neg = evalCandidate(-absX);
      if (!neg) continue;
      const pos = evalCandidate(absX);
      if (pos) return [neg, pos];
    }

    const res = [];
    [-1, 1].forEach((side) => {
      const lim = Math.min(side < 0 ? maxNegU : maxPosU, width * 0.5 + 3.6);
      for (let i = 0; i < candidates.length; i++) {
        const absX = candidates[i];
        if (absX > lim) continue;
        const hit = evalCandidate(side * absX);
        if (hit) {
          res.push(hit);
          return;
        }
      }
    });
    return res;
  }

  function registerDoorPlanters(collision, doorX, doorZ, rotY, width, hasPlanters, planterPositions) {
    if (!collision || !collision.addCircleCollider || hasPlanters === false) return;
    if (Array.isArray(planterPositions)) {
      for (let i = 0; i < planterPositions.length; i++) {
        const pt = planterPositions[i];
        const wp = pt.world || localToWorldXZ(doorX, doorZ, rotY, pt.lx, pt.lz);
        collision.addCircleCollider(wp[0], wp[1], pt.r || 0.30, 'pot');
      }
      return;
    }
    [-1, 1].forEach((side) => {
      const p = localToWorldXZ(doorX, doorZ, rotY, side * (width * 0.5 + 0.52), 0.14);
      collision.addCircleCollider(p[0], p[1], 0.30, 'pot');
    });
  }

  /* Collect visible architectural granite entrance steps descending from an elevated building plinth to terrain */
  function collectPlinthEntranceStair(inst, b, bBaseY, outerAnchor, desiredW, collision, getDem) {
    if (!b || b.id === 'Q13' || !outerAnchor) return;
    const ox = outerAnchor.x;
    const oz = outerAnchor.z;
    let nx = outerAnchor.nx;
    let nz = outerAnchor.nz;
    if (collision && collision.pointInPolygon && collision.pointInPolygon(ox + nx * 0.2, oz + nz * 0.2, b.polygon)) {
      nx = -nx;
      nz = -nz;
    }
    const tx = nz;
    const tz = -nx;
    const rotY = Math.atan2(nx, nz);

    const apronY = bBaseY + 0.14;
    const kExhLift = (wx, wz) => (wx >= -15 && wx <= 99 && wz >= -366 && wz <= -324 ? 0.045 : 0);
    const edgeGroundY = getDem(ox, oz) + kExhLift(ox, oz);
    const drop0 = apronY - edgeGroundY;
    if (drop0 <= 0.22) return;

    const width = Math.min(outerAnchor.len - 1.6, Math.max(4.4, desiredW));
    if (width < 3.0) return;

    const idealSteps = Math.max(2, Math.min(18, Math.round(drop0 / 0.175)));
    const idealDepth = Math.min(4.8, Math.max(0.85, idealSteps * 0.34));
    const minNeededDepth = Math.max(0.75, drop0 * 0.80);

    // Measure safe outward run for a given stair width without intruding onto roads or footprint
    function measureSafeDepth(testHalfW) {
      let safe = 0;
      const sampleUs = [-testHalfW, 0, testHalfW];
      for (let d = 0.25; d <= idealDepth + 1e-4; d += 0.25) {
        let ok = true;
        for (let i = 0; i < sampleUs.length; i++) {
          const u = sampleUs[i];
          const px = ox + tx * u + nx * d;
          const pz = oz + tz * u + nz * d;
          if (collision && collision.isNearAnyRoad && collision.isNearAnyRoad(px, pz, 0.35)) {
            ok = false;
            break;
          }
          if (collision && collision.pointInPolygon && collision.pointInPolygon(px, pz, b.polygon)) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
        safe = d;
      }
      return Math.min(idealDepth, safe);
    }

    let finalWidth = width;
    let halfW = finalWidth * 0.5;
    let depth = measureSafeDepth(halfW);
    if (depth < minNeededDepth && finalWidth > 5.0) {
      const compactW = Math.max(4.4, Math.min(finalWidth, 5.0));
      const compactDepth = measureSafeDepth(compactW * 0.5);
      if (compactDepth >= minNeededDepth) {
        finalWidth = compactW;
        halfW = compactW * 0.5;
        depth = compactDepth;
      }
    }
    if (depth < minNeededDepth) return;

    const fNegX = ox - tx * halfW + nx * depth;
    const fNegZ = oz - tz * halfW + nz * depth;
    const fMidX = ox + nx * depth;
    const fMidZ = oz + nz * depth;
    const fPosX = ox + tx * halfW + nx * depth;
    const fPosZ = oz + tz * halfW + nz * depth;
    const footYNeg = getDem(fNegX, fNegZ) + kExhLift(fNegX, fNegZ);
    const footYMid = getDem(fMidX, fMidZ) + kExhLift(fMidX, fMidZ);
    const footYPos = getDem(fPosX, fPosZ) + kExhLift(fPosX, fPosZ);
    const drop = apronY - footYMid;
    if (drop <= 0.20) return;

    const stepCount = Math.max(2, Math.min(18, Math.round(drop / 0.175)));
    const treadD = depth / stepCount;
    const minFootY = Math.min(footYNeg, footYMid, footYPos);
    const bottomY = minFootY - 1.6;
    const stairMat = makeTransformMatrix(ox, 0, oz, rotY);

    for (let k = 0; k < stepCount; k++) {
      const vCenter = (k + 0.5) * treadD;
      const topY = apronY - ((k + 1) / (stepCount + 1)) * drop;
      const h = Math.max(0.15, topY - bottomY);
      inst.addUnder('graniteBoxesShadow', stairMat, 0, bottomY + h * 0.5, vCenter, 0, 0, 0, finalWidth, h, treadD + 0.04);
    }

    // Subtle stepped stone side curbs framing the granite entrance flight
    const curbSegs = Math.min(stepCount, 6);
    const curbD = depth / curbSegs;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const side = sIdx === 0 ? -1 : 1;
      const cx = side * (halfW + 0.12);
      const sideFootY = side < 0 ? footYNeg : footYPos;
      for (let k = 0; k < curbSegs; k++) {
        const tMid = (k + 0.5) / curbSegs;
        const topY = apronY + (sideFootY - apronY) * tMid + 0.08;
        const h = Math.max(0.18, topY - bottomY);
        inst.addUnder('stoneBoxesShadow', stairMat, cx, bottomY + h * 0.5, (k + 0.5) * curbD, 0, 0, 0, 0.24, h, curbD + 0.03);
      }
    }

    if (collision && collision.addPlinthStair) {
      collision.addPlinthStair({
        bldId: b.id,
        ox, oz,
        nx, nz,
        tx, tz,
        halfW,
        depth,
        apronY,
        footYNeg,
        footYPos,
      });
    }
  }

  /* Build Q13 Real Flat 1F Main Entrance (NO stairs!) + Sunken B1 Waterside Door & B1->1F Exterior Stairs */
  function buildQ13StairsAndTerrace(group, b, inst, unitBoxGeo, textures, sharedMats, signMats, collision, creekCascade) {
    const SINK_Y = -2.2;
    const SINK_H = 2.2;
    const metalMat = sharedMats.darkMetal;

    // Helper: sleek transparent glass safety balustrade along a 3D line segment (instanced!)
    function addGlassRailing(x1, z1, x2, z2, y1, y2) {
      const dx = x2 - x1, dz = z2 - z1, dy = y2 - y1;
      const horiz = Math.hypot(dx, dz);
      const total = Math.hypot(horiz, dy);
      const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5, my = (y1 + y2) * 0.5;
      const yaw = Math.atan2(dx, dz);
      const slope = Math.atan2(dy, horiz);

      const tiltMat = new THREE.Matrix4()
        .makeTranslation(mx, my, mz)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(-slope));

      inst.addUnder('railGlassBoxes', tiltMat, 0, 0.52, 0, 0, 0, 0, 0.05, 0.96, total);
      inst.addUnder('chromeBoxes', tiltMat, 0, 1.05, 0, 0, 0, 0, 0.09, 0.06, total + 0.06);

      const posts = Math.max(2, Math.round(horiz / 3.4));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        inst.add('darkMetalCyls', x1 + dx * t, y1 + dy * t + 0.52, z1 + dz * t, 0, 0, 0, 0.032, 1.05, 0.032);
      }
    }

    // 1. Glass safety railings along the 1F upper rim of the sunken B1 waterside basin (leaving stair & creek cascade openings clear!)
    // NW corner chamfered (-66.5,-45.0) -> (-42.0,-78.0) so Q16 & campus ring roads R38/R89 have wide clearance!
    if (creekCascade && typeof creekCascade.openingMinX === 'number' && typeof creekCascade.openingMaxX === 'number') {
      const cascRailMinX = Math.max(creekCascade.openingMinX, -17.30);
      const cascRailMaxX = Math.min(creekCascade.openingMaxX, -11.65);
      addGlassRailing(-42.0, -78.0, cascRailMinX, -78.0, 0, 0);
      addGlassRailing(cascRailMaxX, -78.0, -8.5, -78.0, 0, 0);
    } else {
      addGlassRailing(-42.0, -78.0, -8.5, -78.0, 0, 0);
    }
    addGlassRailing(5.5, -78.0, 13.45, -78.0, 0, 0);
    addGlassRailing(-66.5, -45.0, -42.0, -78.0, 0, 0);
    addGlassRailing(-66.5, -45.0, -66.5, -21.5, 0, 0);
    addGlassRailing(-66.5, -21.5, 2.2, -21.5, 0, 0);

    // 2. South-East B1->1F Grand Staircase: exit Q13 B1 door (y=-2.2m), climb south (z=-36.5 -> -21.5) up to flat 1F (y=0)
    // Widened flush into Q13's sloped west core wall (12.454@z=-36.5 -> 12.130@z=-21.5) so zero narrow slot exists!
    const sSteps = 14;
    const seMinX = 2.2, seMaxX = 12.5, seZLow = -36.5, seZHigh = -21.5;
    const seW = seMaxX - seMinX;
    const seRun = (seZHigh - seZLow) / sSteps;
    const seRise = SINK_H / sSteps;
    for (let i = 0; i < sSteps; i++) {
      const sh = seRise * (i + 1);
      const sz = seZLow + seRun * (i + 0.5);
      inst.add('graniteBoxesShadow', (seMinX + seMaxX) * 0.5, SINK_Y + sh * 0.5, sz, 0, 0, 0, seW, sh, seRun + 0.04);
      if (i % 2 === 1) {
        inst.add('stepLightBoxes', 7.0, SINK_Y + sh - 0.04, sz - seRun * 0.5 - 0.02, 0, 0, 0, 9.2, 0.04, 0.05);
      }
    }
    addGlassRailing(seMinX + 0.1, seZLow, seMinX + 0.1, seZHigh, SINK_Y, 0);
    addGlassRailing(12.28, seZLow, 12.02, seZHigh, SINK_Y, 0);

    // 3. North 1F->B1 Grand Waterside Steps (descend south from 1F North Plaza z=-78.0 at y=0 down to B1 basin z=-65.0 at y=-2.2m)
    const nSteps = 14;
    const neMinX = -8.5, neMaxX = 5.5, neZHigh = -78.0, neZLow = -65.0;
    const neW = neMaxX - neMinX;
    const neRun = (neZLow - neZHigh) / nSteps;
    const neRise = SINK_H / nSteps;
    for (let i = 0; i < nSteps; i++) {
      const sh = SINK_H - neRise * i;
      const sz = neZHigh + neRun * (i + 0.5);
      inst.add('graniteBoxesShadow', (neMinX + neMaxX) * 0.5, SINK_Y + sh * 0.5, sz, 0, 0, 0, neW, sh, neRun + 0.04);
      if (i % 2 === 1) {
        inst.add('stepLightBoxes', (neMinX + neMaxX) * 0.5, SINK_Y + sh - 0.04, sz + neRun * 0.5 + 0.02, 0, 0, 0, neW - 0.5, 0.04, 0.05);
      }
    }
    addGlassRailing(neMinX + 0.1, neZHigh, neMinX + 0.1, neZLow, 0, SINK_Y);
    addGlassRailing(neMaxX - 0.1, neZHigh, neMaxX - 0.1, neZLow, 0, SINK_Y);
    addGlassRailing(-1.5, neZHigh, -1.5, neZLow, 0, SINK_Y);

    // 4. Q13 1F MAIN ENTRANCE DOOR (FLAT AT y = 0 ON GROUND LEVEL — ZERO STAIRS! Facing R13 drop-off loop!)
    const q13MainPots = computeDoorPlanters(b, 55.5, -20.55, 0, 8.6, { potLz: 0.26, maxNegU: 20, maxPosU: 20 });
    collectDoorAssembly(inst, group, unitBoxGeo, [55.5, 0.08, -20.55], 0, {
      width: 8.6,
      height: 3.55,
      label: 'Q13 正门 · 1F',
      subLabel: '一楼主入口 · MAIN ENTRANCE',
      isAmenity: true,
      planters: true,
      planterPositions: q13MainPots,
    }, textures, sharedMats, signMats);
    registerDoorPlanters(collision, 55.5, -20.55, 0, 8.6, true, q13MainPots);

    // Grand cantilevered architectural glass canopy over Q13 1F Main Entrance
    inst.add('darkMetalBoxesShadow', 55.5, 4.45, -17.6, 0, 0, 0, 13.8, 0.24, 5.6);
    inst.add('canopyGlassBoxes', 55.5, 4.50, -17.6, 0, 0, 0, 13.2, 0.08, 5.0);

    // Prominent Q13 1F Main Entrance facade sign mounted cleanly above the grand canopy
    const mainSignTex = textures.createBuildingSignTexture('华为 Q13 · 1F 正门', '综合楼 / 员工餐厅一楼主入口', '#c7000b');
    const mainSignMat = new THREE.MeshStandardMaterial({
      map: mainSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: mainSignTex,
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    if (signMats) signMats.push(mainSignMat);
    const mainSignBoard = new THREE.Mesh(unitBoxGeo, [
      metalMat, metalMat, metalMat, metalMat, mainSignMat, metalMat,
    ]);
    mainSignBoard.position.set(55.5, 6.25, -17.3);
    mainSignBoard.scale.set(8.6, 2.3, 0.26);
    group.add(mainSignBoard);

    // 4.5 Q13 1F Main Entrance Oval Floral Planter Bed (centered cleanly inside the real OSM R13 drop-off loop!)
    (function buildQ13FrontFlowerbed() {
      const fx = 55.5;
      const fz = 1.2;
      const fRotY = -0.07;
      const fGroup = new THREE.Group();
      fGroup.name = 'q13-front-flowerbed';
      fGroup.position.set(fx, 0, fz);
      fGroup.rotation.y = fRotY;
      const fWorldMat = makeTransformMatrix(fx, 0, fz, fRotY);

      // Shared unit cylinder for oval tiers (32 segments)
      const ovalCylGeo = new THREE.CylinderGeometry(1, 1, 1, 32);

      // Outer tiered granite oval planter wall (approx 28m x 9.6m)
      const outerWall = new THREE.Mesh(ovalCylGeo, sharedMats.stoneTrim);
      outerWall.scale.set(14.0, 0.56, 4.8);
      outerWall.position.y = 0.28;
      outerWall.castShadow = true;
      outerWall.receiveShadow = true;
      fGroup.add(outerWall);

      // Granite coping lip
      const coping = new THREE.Mesh(ovalCylGeo, sharedMats.granite);
      coping.scale.set(14.3, 0.1, 5.05);
      coping.position.y = 0.58;
      coping.receiveShadow = true;
      fGroup.add(coping);

      // Rich soil & sculpted evergreen hedge base
      const soil = new THREE.Mesh(
        ovalCylGeo,
        new THREE.MeshStandardMaterial({ color: 0x4b3f33, roughness: 0.96 })
      );
      soil.scale.set(13.3, 0.18, 4.3);
      soil.position.y = 0.54;
      fGroup.add(soil);

      const hedgeBase = new THREE.Mesh(ovalCylGeo, sharedMats.hedge);
      hedgeBase.scale.set(12.6, 0.34, 3.85);
      hedgeBase.position.y = 0.72;
      hedgeBase.castShadow = true;
      hedgeBase.receiveShadow = true;
      fGroup.add(hedgeBase);

      // Inner raised floral mound tier
      const innerTier = new THREE.Mesh(ovalCylGeo, sharedMats.stoneTrim);
      innerTier.scale.set(7.6, 0.32, 2.35);
      innerTier.position.y = 0.94;
      fGroup.add(innerTier);

      const innerHedgeMat = new THREE.MeshStandardMaterial({ color: 0x457338, roughness: 0.9 });
      const innerHedge = new THREE.Mesh(ovalCylGeo, innerHedgeMat);
      innerHedge.scale.set(7.1, 0.28, 2.05);
      innerHedge.position.y = 1.18;
      fGroup.add(innerHedge);

      // Colorful seasonal floral bands (72 blossoms batched into 4 InstancedMeshes inside flowerGroup!)
      const flowerColors = [0xd63b4a, 0xf0b238, 0xe87a90, 0xf2d15b];
      const flowerMats = flowerColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
      const fGeo = new THREE.SphereGeometry(0.28, 10, 8);
      const flowerGroup = new THREE.Group();
      const perColor = flowerColors.map(() => []);
      const flDummy = new THREE.Object3D();
      for (let i = 0; i < 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        flDummy.position.set(Math.cos(ang) * 10.2, 0.94, Math.sin(ang) * 3.05);
        flDummy.scale.set(1.25, 0.72, 1.25);
        flDummy.updateMatrix();
        perColor[i % flowerColors.length].push(flDummy.matrix.clone());
      }
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        flDummy.position.set(Math.cos(ang) * 5.6, 1.36, Math.sin(ang) * 1.48);
        flDummy.scale.set(1.15, 0.7, 1.15);
        flDummy.updateMatrix();
        perColor[(i + 1) % flowerColors.length].push(flDummy.matrix.clone());
      }
      perColor.forEach((mats, ci) => {
        const im = new THREE.InstancedMesh(fGeo, flowerMats[ci], mats.length);
        im.frustumCulled = false;
        for (let k = 0; k < mats.length; k++) im.setMatrixAt(k, mats[k]);
        im.instanceMatrix.needsUpdate = true;
        flowerGroup.add(im);
      });
      fGroup.add(flowerGroup);

      // Two graceful ornamental courtyard trees anchoring the center of the floral bed
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x356130, roughness: 0.88 });
      const crownAlt = new THREE.MeshStandardMaterial({ color: 0xc99c2c, roughness: 0.85 });
      const crownSphereGeo = new THREE.SphereGeometry(1, 14, 10);
      [-3.4, 3.4].forEach((tx, ti) => {
        inst.addUnder('woodCyls', fWorldMat, tx, 2.2, 0, 0, 0, 0, 0.16, 2.4, 0.16);
        const cm = ti === 0 ? crownMat : crownAlt;
        const cIm = new THREE.InstancedMesh(crownSphereGeo, cm, 2);
        cIm.castShadow = true;
        cIm.frustumCulled = false;
        flDummy.position.set(tx, 3.65, 0);
        flDummy.scale.set(1.15 * 1.1, 1.15 * 0.85, 1.15 * 1.1);
        flDummy.updateMatrix();
        cIm.setMatrixAt(0, flDummy.matrix);
        flDummy.position.set(tx + (ti === 0 ? -0.55 : 0.55), 3.25, 0.3);
        flDummy.scale.set(0.82, 0.82, 0.82);
        flDummy.updateMatrix();
        cIm.setMatrixAt(1, flDummy.matrix);
        cIm.instanceMatrix.needsUpdate = true;
        fGroup.add(cIm);
      });

      if (sharedMats.seasonHooks) {
        sharedMats.seasonHooks.push({
          flowerGroup,
          flowerMats,
          crownMat,
          crownAlt,
          innerHedgeMat,
        });
      }

      // Subtle warm bollard accent lights around the planter perimeter
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const bx = Math.cos(ang) * 14.5;
        const bz = Math.sin(ang) * 5.25;
        inst.addUnder('darkMetalCyls', fWorldMat, bx, 0.38, bz, 0, 0, 0, 0.085, 0.75, 0.085);
        inst.addUnder('stepLightCyls', fWorldMat, bx, 0.82, bz, 0, 0, 0, 0.085, 0.18, 0.085);
      }

      group.add(fGroup);
    })();

    // 5. Q13 WEST WATERSIDE B1 ENTRANCE DOOR (seated in sunken B1 level y = -2.2m, facing Central Pond & Ducks!)
    const q13B1Pots = computeDoorPlanters(b, 12.6, -51.4, -Math.PI / 2 - 0.02, 6.4, { potLz: 0.14, maxNegU: 15, maxPosU: 15 });
    collectDoorAssembly(inst, group, unitBoxGeo, [12.6, SINK_Y + 0.04, -51.4], -Math.PI / 2 - 0.02, {
      width: 6.4,
      height: 3.35,
      label: 'Q13 · B1 滨水门',
      subLabel: '负一层水池出口 · B1 WATERSIDE',
      isAmenity: true,
      planters: true,
      planterPositions: q13B1Pots,
    }, textures, sharedMats, signMats);
    registerDoorPlanters(collision, 12.6, -51.4, -Math.PI / 2 - 0.02, 6.4, true, q13B1Pots);

    // Directional wayfinding sign right outside B1 door pointing south up the B1->1F staircase toward Q13 1F Main Door!
    const wayTex = textures.createBuildingSignTexture('↗ 上行至 1F 正门', '沿楼梯上至一楼平地直达 Q13 正门', '#c7000b');
    const wayMat = new THREE.MeshStandardMaterial({
      map: wayTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: wayTex,
      emissiveIntensity: 0.16,
      roughness: 0.35,
    });
    if (signMats) signMats.push(wayMat);
    inst.add('darkMetalCyls', 4.5, SINK_Y + 1.15, -39.0, 0, 0, 0, 0.065, 2.3, 0.065);
    if (collision && collision.addCircleCollider) {
      collision.addCircleCollider(4.5, -39.0, 0.18, 'signPole');
    }
    const wayBoard = new THREE.Mesh(unitBoxGeo, [
      metalMat, metalMat, metalMat, metalMat, wayMat, wayMat,
    ]);
    wayBoard.position.set(4.5, SINK_Y + 2.15, -39.0);
    wayBoard.rotation.y = -Math.PI * 0.35;
    wayBoard.scale.set(2.8, 0.82, 0.08);
    group.add(wayBoard);

    // 6. Q13 NORTH-FACING ELEVATED TERRACE (+2.2m) & DOWNWARD GRAND STAIRCASE TOWARD Q14 COURTYARD (y = 0)
    const NT_Y = 2.2;
    const ntMinX = 47.8, ntMaxX = 66.4, ntMinZ = -80.5, ntMaxZ = -63.8;
    const ntW = ntMaxX - ntMinX;
    const ntD = ntMaxZ - ntMinZ;
    const ntCX = (ntMinX + ntMaxX) * 0.5;
    const ntCZ = (ntMinZ + ntMaxZ) * 0.5;

    // Solid elevated granite podium deck + crisp perimeter stone coping band
    inst.add('graniteBoxesShadow', ntCX, (NT_Y - 0.25) * 0.5, ntCZ, 0, 0, 0, ntW, NT_Y + 0.25, ntD);
    inst.add('stoneBoxesShadow', ntCX, NT_Y - 0.06, ntMinZ, 0, 0, 0, ntW + 0.24, 0.16, 0.36);
    inst.add('stoneBoxesShadow', ntMinX, NT_Y - 0.06, ntCZ, 0, 0, 0, 0.36, 0.16, ntD + 0.24);
    inst.add('stoneBoxesShadow', ntMaxX, NT_Y - 0.06, ntCZ, 0, 0, 0, 0.36, 0.16, ntD + 0.24);

    // Terrace-top dark metal bases for the two Q13 colonnade columns passing through the terrace deck
    inst.add('colBases', 52.01, NT_Y + 0.14, -66.86, 0, 0, 0, 0.42, 0.28, 0.42);
    inst.add('colBases', 62.12, NT_Y + 0.14, -66.64, 0, 0, 0, 0.42, 0.28, 0.42);

    // Sleek glass safety balustrades framing the +2.2m terrace (leaving the 11.0m north stair mouth wide open!)
    const nStairMinX = 51.6, nStairMaxX = 62.6, nStairZHigh = -80.5, nStairZLow = -95.0;
    addGlassRailing(ntMinX + 0.12, ntMaxZ - 0.4, ntMinX + 0.12, ntMinZ + 0.12, NT_Y, NT_Y);
    addGlassRailing(ntMaxX - 0.12, ntMaxZ - 0.4, ntMaxX - 0.12, ntMinZ + 0.12, NT_Y, NT_Y);
    addGlassRailing(ntMinX + 0.12, ntMinZ + 0.12, nStairMinX + 0.12, ntMinZ + 0.12, NT_Y, NT_Y);
    addGlassRailing(nStairMaxX - 0.12, ntMinZ + 0.12, ntMaxX - 0.12, ntMinZ + 0.12, NT_Y, NT_Y);

    // Downward Grand Staircase: descend NORTH (-Z) from terrace (z=-80.5, y=+2.2m) down to flat Q14 level (z=-95.0, y=0)
    const ntSteps = 14;
    const ntStairW = nStairMaxX - nStairMinX;
    const ntStairCX = (nStairMinX + nStairMaxX) * 0.5;
    const ntRun = (nStairZHigh - nStairZLow) / ntSteps;
    const ntRise = NT_Y / ntSteps;
    for (let i = 0; i < ntSteps; i++) {
      // Step 0 is highest (just north of z=-80.5); step 13 is lowest (meeting ground at z=-95.0)
      const sh = NT_Y - ntRise * (i + 0.5);
      const sz = nStairZHigh - ntRun * (i + 0.5);
      inst.add('graniteBoxesShadow', ntStairCX, (sh - 0.18) * 0.5, sz, 0, 0, 0, ntStairW, sh + 0.18, ntRun + 0.04);
      if (i % 2 === 1) {
        inst.add('stepLightBoxes', ntStairCX, sh - 0.04, sz - ntRun * 0.5 - 0.02, 0, 0, 0, ntStairW - 0.4, 0.04, 0.05);
      }
    }
    // Sloping glass balustrades & solid stepped side cheek curbs flanking the downward staircase
    addGlassRailing(nStairMinX + 0.12, nStairZHigh, nStairMinX + 0.12, nStairZLow, NT_Y, 0);
    addGlassRailing(nStairMaxX - 0.12, nStairZHigh, nStairMaxX - 0.12, nStairZLow, NT_Y, 0);

    // Flush granite approach walkway from stair foot (z=-95.0) into Q13/Q14 courtyard (z=-103.5)
    inst.add('graniteBoxesShadow', ntStairCX, -0.02, -99.15, 0, 0, 0, 14.2, 0.12, 8.7);

    // Q13 North Terrace Entrance Door (seated on +2.2m terrace facing Q14, cleanly under 4.8m overhang soffit!)
    const q13NtPots = computeDoorPlanters(b, 57.1, -64.46, Math.PI + 0.022, 6.0, { potLz: 0.14, maxNegU: 8.0, maxPosU: 8.0 });
    collectDoorAssembly(inst, group, unitBoxGeo, [57.1, NT_Y + 0.02, -64.46], Math.PI + 0.022, {
      width: 6.0,
      height: 2.42,
      label: null,
      isAmenity: true,
      planters: true,
      planterPositions: q13NtPots,
    }, textures, sharedMats, signMats);
    registerDoorPlanters(collision, 57.1, -64.46, Math.PI + 0.022, 6.0, true, q13NtPots);

    // Crisp illuminated fascia signboard mounted on Q13 north bay overhang facing Q14 & courtyard
    const ntSignTex = textures.createBuildingSignTexture('Q13 · 北露台出口', '北侧观景露台 · 下行直通 Q14', '#c7000b');
    const ntSignMat = new THREE.MeshStandardMaterial({
      map: ntSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: ntSignTex,
      emissiveIntensity: 0.16,
      roughness: 0.35,
    });
    if (signMats) signMats.push(ntSignMat);
    const ntSignBoard = new THREE.Mesh(unitBoxGeo, [
      metalMat, metalMat, metalMat, metalMat, ntSignMat, metalMat,
    ]);
    ntSignBoard.position.set(57.1, 5.75, -67.65);
    ntSignBoard.rotation.y = Math.PI + 0.022;
    ntSignBoard.scale.set(5.4, 1.05, 0.16);
    group.add(ntSignBoard);

    // Teak seating benches on the east & west sides of the +2.2m terrace overlooking Q14 courtyard (1.50m clear from side rails)
    [49.85, 64.35].forEach((bx, bi) => {
      const rotY = bi === 0 ? Math.PI / 2 : -Math.PI / 2;
      const bMat = makeTransformMatrix(bx, NT_Y, -74.0, rotY);
      inst.addUnder('benchWoodBoxes', bMat, 0, 0.46, 0, 0, 0, 0, 2.4, 0.14, 0.62);
      inst.addUnder('darkMetalBoxesNoShadow', bMat, -0.9, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.52);
      inst.addUnder('darkMetalBoxesNoShadow', bMat, 0.9, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.52);
      if (collision && collision.addOrientedBox) {
        collision.addOrientedBox(bx, -74.0, 1.22, 0.35, rotY, 'bench', 'Q13_N_TERRACE_BENCH_' + bi);
      }
    });
  }

  /* Build Q27 1F Specialty Spaces: Warm Cafe (with outdoor parasol seating) & Floor-to-Ceiling Glass Library */
  function buildQ27CafeAndLibrary(group, b, bBaseY, inst, unitBoxGeo, textures, sharedMats, signMats, collision) {
    const metalMat = sharedMats.darkMetal;
    const darkWoodMat = sharedMats.darkWood;

    // -------------------------------------------------------
    // A. Q27 1F CAFÉ on edge 3 (east-northeast right beside main entrance!)
    // Shallow recessed storefront flush to Q27 core wall -> >= 2.0m clear of end columns & >= 2.8m clear of outdoor tables
    // -------------------------------------------------------
    const cafeAnchor = getEdgeDoorAnchor(b.corePolygon, 3, 0.5);
    const cafeX = cafeAnchor.x + cafeAnchor.nx * 0.04;
    const cafeZ = cafeAnchor.z + cafeAnchor.nz * 0.04;
    const cafeG = new THREE.Group();
    cafeG.name = 'q27-1f-cafe';
    cafeG.position.set(cafeX, 0.14, cafeZ);
    cafeG.rotation.y = cafeAnchor.rotY;
    const cafeWorldMat = makeTransformMatrix(cafeX, bBaseY + 0.14, cafeZ, cafeAnchor.rotY);

    const cafeW = Math.min(11.4, Math.max(9.0, cafeAnchor.len - 4.2));
    const cafeH = 4.25;

    // Warm glowing interior cafe backdrop
    const cafeWallMat = new THREE.MeshStandardMaterial({
      map: textures.cafeInterior,
      emissive: new THREE.Color(0xffdfa6),
      emissiveMap: textures.cafeInterior,
      emissiveIntensity: 0.42,
      roughness: 0.72,
    });
    if (sharedMats.lobbyGlowList) sharedMats.lobbyGlowList.push(cafeWallMat);
    const cafeBack = new THREE.Mesh(unitBoxGeo, cafeWallMat);
    cafeBack.position.set(0, cafeH * 0.5, 0.06);
    cafeBack.scale.set(cafeW - 0.3, cafeH - 0.25, 0.08);
    cafeG.add(cafeBack);

    // Interior warm floor, ceiling soffit, oak counter, marble top & espresso machine
    inst.addUnder('benchWoodBoxes', cafeWorldMat, 0, 0.07, 0.36, 0, 0, 0, cafeW, 0.14, 0.68);
    inst.addUnder('darkWoodBoxes', cafeWorldMat, 0, cafeH, 0.38, 0, 0, 0, cafeW + 0.3, 0.22, 0.80);
    inst.addUnder('benchWoodBoxes', cafeWorldMat, -0.4, 0.6, 0.34, 0, 0, 0, cafeW * 0.56, 1.05, 0.38);
    inst.addUnder('stoneBoxesNoShadow', cafeWorldMat, -0.4, 1.15, 0.34, 0, 0, 0, cafeW * 0.58, 0.08, 0.44);
    inst.addUnder('chromeBoxes', cafeWorldMat, -1.3, 1.44, 0.34, 0, 0, 0, 0.95, 0.52, 0.30);

    [-cafeW * 0.28, 0, cafeW * 0.28].forEach((lx) => {
      inst.addUnder('darkMetalCyls', cafeWorldMat, lx, cafeH - 0.6, 0.38, 0, 0, 0, 0.015, 1.05, 0.015);
      inst.addUnder('darkWoodCones', cafeWorldMat, lx, cafeH - 1.2, 0.38, 0, 0, 0, 0.24, 0.28, 0.24);
      inst.addUnder('warmBulbSpheres', cafeWorldMat, lx, cafeH - 1.32, 0.38, 0, 0, 0, 0.11, 0.11, 0.11);
    });

    // Clear panoramic glass storefront + dark timber portal frame
    inst.addUnder('railGlassBoxes', cafeWorldMat, 0, cafeH * 0.5, 0.68, 0, 0, 0, cafeW - 0.2, cafeH - 0.2, 0.05);
    [-cafeW * 0.5, -cafeW * 0.18, cafeW * 0.18, cafeW * 0.5].forEach((mx) => {
      inst.addUnder('darkWoodBoxes', cafeWorldMat, mx, cafeH * 0.5, 0.68, 0, 0, 0, 0.14, cafeH, 0.12);
    });

    // Warm Cafe Fascia Signboard
    const cafeSignTex = textures.createBuildingSignTexture('Q27 CAFÉ · 咖啡厅', '1F 精品咖啡与轻食休闲区', '#b86b35');
    const cafeSignMat = new THREE.MeshStandardMaterial({
      map: cafeSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: cafeSignTex,
      emissiveIntensity: 0.22,
      roughness: 0.35,
    });
    if (signMats) signMats.push(cafeSignMat);
    const cafeSign = new THREE.Mesh(unitBoxGeo, [
      darkWoodMat, darkWoodMat, darkWoodMat, darkWoodMat, cafeSignMat, darkWoodMat,
    ]);
    cafeSign.position.set(0, cafeH + 0.58, 2.12);
    cafeSign.scale.set(5.8, 1.1, 0.18);
    cafeG.add(cafeSign);

    // Outdoor Cafe Patio Seating: 3 round marble café tables + chairs + cream parasols
    [-3.6, 0, 3.6].forEach((tx) => {
      const tz = 4.23;
      inst.addUnder('marbleCyls', cafeWorldMat, tx, 0.76, tz, 0, 0, 0, 0.55, 0.06, 0.55);
      inst.addUnder('darkMetalCyls', cafeWorldMat, tx, 0.38, tz, 0, 0, 0, 0.10, 0.74, 0.10);

      [-0.86, 0.86].forEach((cx) => {
        inst.addUnder('woodCyls', cafeWorldMat, tx + cx, 0.46, tz, 0, 0, 0, 0.21, 0.06, 0.21);
        inst.addUnder('darkMetalCyls', cafeWorldMat, tx + cx, 0.22, tz, 0, 0, 0, 0.07, 0.44, 0.07);
      });

      inst.addUnder('woodCyls', cafeWorldMat, tx, 1.28, tz, 0, 0, 0, 0.035, 2.55, 0.035);
      inst.addUnder('parasolCones', cafeWorldMat, tx, 2.48, tz, 0, 0, 0, 1.38, 0.42, 1.38);

      if (collision && collision.addOrientedBox) {
        const tp = localToWorldXZ(cafeX, cafeZ, cafeAnchor.rotY, tx, tz);
        collision.addOrientedBox(tp[0], tp[1], 1.12, 0.58, cafeAnchor.rotY, 'table', 'Q27_CAFE_TABLE_' + tx);
      }
    });

    if (collision && collision.addOrientedBox) {
      const cb = localToWorldXZ(cafeX, cafeZ, cafeAnchor.rotY, 0, 0.35);
      collision.addOrientedBox(cb[0], cb[1], cafeW * 0.5, 0.41, cafeAnchor.rotY, 'storefront', 'Q27_CAFE_BAY');
    }

    group.add(cafeG);

    // -------------------------------------------------------
    // B. Q27 1F LIBRARY on edge 8 (due south facing central campus & Q19/park!)
    // Shallow recessed storefront flush to Q27 core wall -> >= 2.0m clear of end columns
    // -------------------------------------------------------
    const libAnchor = getEdgeDoorAnchor(b.corePolygon, 8, 0.5);
    const libX = libAnchor.x + libAnchor.nx * 0.04;
    const libZ = libAnchor.z + libAnchor.nz * 0.04;
    const libG = new THREE.Group();
    libG.name = 'q27-1f-library';
    libG.position.set(libX, 0.14, libZ);
    libG.rotation.y = libAnchor.rotY;
    const libWorldMat = makeTransformMatrix(libX, bBaseY + 0.14, libZ, libAnchor.rotY);

    const libW = Math.min(11.2, Math.max(9.0, libAnchor.len - 4.2));
    const libH = 4.35;

    // Towering oak bookshelf wall + 2 protruding perpendicular bookcases (batched in 1 InstancedMesh inside libG)
    const shelfMat = new THREE.MeshStandardMaterial({
      map: textures.bookshelf,
      emissive: new THREE.Color(0xffe1ad),
      emissiveMap: textures.bookshelf,
      emissiveIntensity: 0.42,
      roughness: 0.7,
    });
    if (sharedMats.lobbyGlowList) sharedMats.lobbyGlowList.push(shelfMat);
    const shelfIm = new THREE.InstancedMesh(unitBoxGeo, shelfMat, 3);
    shelfIm.frustumCulled = false;
    const sd = new THREE.Object3D();
    sd.position.set(0, libH * 0.5, 0.10); sd.scale.set(libW - 0.3, libH - 0.3, 0.16); sd.updateMatrix();
    shelfIm.setMatrixAt(0, sd.matrix);
    sd.position.set(-libW * 0.36, libH * 0.5, 0.38); sd.scale.set(0.32, libH - 0.45, 0.56); sd.updateMatrix();
    shelfIm.setMatrixAt(1, sd.matrix);
    sd.position.set(libW * 0.36, libH * 0.5, 0.38); sd.scale.set(0.32, libH - 0.45, 0.56); sd.updateMatrix();
    shelfIm.setMatrixAt(2, sd.matrix);
    shelfIm.instanceMatrix.needsUpdate = true;
    libG.add(shelfIm);

    // Warm oak reading table + 3 glowing librarian desk lamps + floor/ceiling/glazing
    inst.addUnder('benchWoodBoxes', libWorldMat, 0, 0.78, 0.44, 0, 0, 0, libW * 0.48, 0.08, 0.44);
    [-libW * 0.18, libW * 0.18].forEach((lx) => {
      inst.addUnder('darkMetalBoxesNoShadow', libWorldMat, lx, 0.38, 0.44, 0, 0, 0, 0.08, 0.76, 0.40);
    });
    [-1.4, 0, 1.4].forEach((lx) => {
      inst.addUnder('darkMetalCyls', libWorldMat, lx, 0.98, 0.44, 0, 0, 0, 0.04, 0.36, 0.04);
      inst.addUnder('warmBulbSpheres', libWorldMat, lx, 1.18, 0.44, 0, 0, 0, 0.11, 0.11, 0.11);
    });

    inst.addUnder('benchWoodBoxes', libWorldMat, 0, 0.07, 0.36, 0, 0, 0, libW, 0.14, 0.68);
    inst.addUnder('darkWoodBoxes', libWorldMat, 0, libH, 0.38, 0, 0, 0, libW + 0.3, 0.22, 0.80);
    inst.addUnder('railGlassBoxes', libWorldMat, 0, libH * 0.5, 0.68, 0, 0, 0, libW - 0.2, libH - 0.2, 0.05);
    [-libW * 0.5, -libW * 0.22, libW * 0.22, libW * 0.5].forEach((mx) => {
      inst.addUnder('darkMetalBoxesNoShadow', libWorldMat, mx, libH * 0.5, 0.68, 0, 0, 0, 0.14, libH, 0.12);
    });

    // Library Fascia Signboard
    const libSignTex = textures.createBuildingSignTexture('Q27 LIBRARY · 图书馆', '1F 华为北研所阅览图书馆', '#2e5c7a');
    const libSignMat = new THREE.MeshStandardMaterial({
      map: libSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: libSignTex,
      emissiveIntensity: 0.22,
      roughness: 0.35,
    });
    if (signMats) signMats.push(libSignMat);
    const libSign = new THREE.Mesh(unitBoxGeo, [
      metalMat, metalMat, metalMat, metalMat, libSignMat, metalMat,
    ]);
    libSign.position.set(0, libH + 0.52, 2.12);
    libSign.scale.set(6.2, 1.1, 0.18);
    libG.add(libSign);

    if (collision && collision.addOrientedBox) {
      const lb = localToWorldXZ(libX, libZ, libAnchor.rotY, 0, 0.35);
      collision.addOrientedBox(lb[0], lb[1], libW * 0.5, 0.41, libAnchor.rotY, 'storefront', 'Q27_LIB_BAY');
    }

    // Visible granite stairs descending from Q27 1F Library terrace to south campus lawn
    const libOuterAnchor = getEdgeDoorAnchor(b.polygon, 8, 0.5);
    const getDemLocal = (x, z) => (collision && collision.getDemHeight ? collision.getDemHeight(x, z) : 0);
    collectPlinthEntranceStair(inst, b, bBaseY, libOuterAnchor, 6.2, collision, getDemLocal);

    group.add(libG);

    // -------------------------------------------------------
    // C. Q27 Double-Tier Sleek Elliptical Roof Overhang + Grand Elliptical Glass Skylight
    // -------------------------------------------------------
    const sky = b.skylight || { center: b.center, rx: 14.5, rz: 16.5 };
    const sx = sky.center[0], sz = sky.center[1];
    const rx = sky.rx || 14.5, rz = sky.rz || 16.5;

    // Double-tier cantilevered elliptical overhang halos hugging Q27's updated footprint
    const tier1Outer = offsetPolyOutward(b.polygon, 1.45);
    const tier1Inner = offsetPolyOutward(b.polygon, -0.35);
    const tier1Geo = createExtrudedPrism(tier1Outer, b.height - 0.55, 0.42, false, [tier1Inner]);
    const tier1Mesh = new THREE.Mesh(tier1Geo, [sharedMats.stoneTrim, sharedMats.darkMetal]);
    tier1Mesh.castShadow = true;
    tier1Mesh.receiveShadow = true;
    group.add(tier1Mesh);

    const tier2Outer = offsetPolyOutward(b.polygon, 2.55);
    const tier2Inner = offsetPolyOutward(b.polygon, -1.2);
    const tier2Geo = createExtrudedPrism(tier2Outer, b.height + 0.35, 0.48, false, [tier2Inner]);
    const tier2Mesh = new THREE.Mesh(tier2Geo, [sharedMats.stoneTrim, sharedMats.darkMetal]);
    tier2Mesh.castShadow = true;
    tier2Mesh.receiveShadow = true;
    group.add(tier2Mesh);

    // Grand elliptical stone & dark-metal skylight curb
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.03, 1.15, 36),
      sharedMats.stoneTrim
    );
    domeBase.position.set(sx, b.height + 0.58, sz);
    domeBase.scale.set(rx, 1.0, rz);
    domeBase.castShadow = true;
    domeBase.receiveShadow = true;
    group.add(domeBase);

    // Warm interior atrium light well disk (glows warmly through the elliptical glass dome at dusk/night)
    const atriumWell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.16, 32),
      sharedMats.atriumGlowMat || sharedMats.stoneTrim
    );
    atriumWell.position.set(sx, b.height + 0.92, sz);
    atriumWell.scale.set(rx, 1.0, rz);
    group.add(atriumWell);

    // Low-profile sleek elliptical glass dome
    const domeCapH = 4.6;
    const domeGlass = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 36, 14, 0, Math.PI * 2, 0, Math.PI * 0.34),
      sharedMats.canopyGlass
    );
    const domeSphereR = domeCapH / (1 - Math.cos(Math.PI * 0.34)); // ~8.88
    domeGlass.position.set(sx, b.height + 1.05 - domeSphereR * Math.cos(Math.PI * 0.34), sz);
    domeGlass.scale.set((rx - 0.35) / Math.sin(Math.PI * 0.34), domeSphereR, (rz - 0.35) / Math.sin(Math.PI * 0.34));
    group.add(domeGlass);

    // 12 radial arched steel skylight ribs + outer ring mullion
    const ribSegs = 10;
    const ribMaxPhi = Math.PI * 0.34;
    const ribRadX = (rx - 0.35) / Math.sin(ribMaxPhi);
    const ribRadZ = (rz - 0.35) / Math.sin(ribMaxPhi);
    const ribBaseY = b.height + 1.05 - domeSphereR * Math.cos(ribMaxPhi);
    for (let r = 0; r < 12; r++) {
      const ang = (r / 12) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let s = 0; s < ribSegs; s++) {
        const p0 = (s / ribSegs) * ribMaxPhi;
        const p1 = ((s + 1) / ribSegs) * ribMaxPhi;
        const x0 = sx + Math.sin(p0) * ca * ribRadX;
        const y0 = ribBaseY + Math.cos(p0) * domeSphereR;
        const z0 = sz + Math.sin(p0) * sa * ribRadZ;
        const x1 = sx + Math.sin(p1) * ca * ribRadX;
        const y1 = ribBaseY + Math.cos(p1) * domeSphereR;
        const z1 = sz + Math.sin(p1) * sa * ribRadZ;
        addSegmentBox(inst, 'darkMetalBoxesNoShadow', x0, bBaseY + y0 + 0.04, z0, x1, bBaseY + y1 + 0.04, z1, 0.14, 0.16, 0.08);
      }
    }
  }

  /* =====================================================================
   * Bespoke Landmark Roof & Campus Architectural Subsystem Builders
   * ===================================================================== */

  /* SE-B Roof: Tilted Solar PV Array, North Clerestory Volume & Two South Loading Dock Canopies */
  function buildSEBRoofFeatures(group, b, bBaseY, inst, mats, cameraOccluders) {
    const totalH = b.height;

    // 1. Procedural Solar Photovoltaic Panel Array across main roof
    if (b.solarRoof) {
      const sr = b.solarRoof;
      const rows = sr.rows || 8;
      const tiltRad = ((sr.tiltDeg || 18) * Math.PI) / 180;
      const spanX = sr.maxX - sr.minX;
      const spanZ = sr.maxZ - sr.minZ;
      const rowStepZ = spanZ / rows;
      const panelDepth = Math.min(rowStepZ * 0.66, 4.6);
      const colGroups = 6;
      const aisleX = 1.6;
      const panelW = (spanX - aisleX * (colGroups - 1)) / colGroups;

      const pvTex = mats.solarPanelTex;
      const pvMat = mats.solarPanelMat;
      const panelGeos = [];
      const tmpBox = new THREE.BoxGeometry(1, 1, 1);

      for (let r = 0; r < rows; r++) {
        const cz = sr.minZ + (r + 0.5) * rowStepZ;
        const mountY = totalH + 0.45 + Math.sin(tiltRad) * panelDepth * 0.5;
        for (let c = 0; c < colGroups; c++) {
          const cx = sr.minX + c * (panelW + aisleX) + panelW * 0.5;
          // Tilted solar panel module (tilted south toward +Z sun!)
          const pg = tmpBox.clone();
          pg.scale(panelW, 0.12, panelDepth);
          pg.rotateX(tiltRad);
          pg.translate(cx, mountY, cz);
          // Scale top UVs neatly for crisp PV cell grid
          const uv = pg.attributes.uv;
          for (let ui = 0; ui < uv.count; ui++) {
            uv.setXY(ui, uv.getX(ui) * Math.max(1, Math.round(panelW / 4.2)), uv.getY(ui) * Math.max(1, Math.round(panelDepth / 2.2)));
          }
          panelGeos.push(pg);

          // Dark anodized support struts & back bracing legs resting solidly on roof slab
          const backZ = cz - Math.cos(tiltRad) * panelDepth * 0.36;
          const frontZ = cz + Math.cos(tiltRad) * panelDepth * 0.36;
          const backH = 0.45 + Math.sin(tiltRad) * panelDepth * 0.86;
          const frontH = 0.45 + Math.sin(tiltRad) * panelDepth * 0.14;
          [-panelW * 0.34, panelW * 0.34].forEach((ox) => {
            inst.add('darkMetalBoxesNoShadow', cx + ox, bBaseY + totalH + backH * 0.5, backZ, 0, 0, 0, 0.14, backH, 0.14);
            inst.add('darkMetalBoxesNoShadow', cx + ox, bBaseY + totalH + frontH * 0.5, frontZ, 0, 0, 0, 0.14, frontH, 0.14);
          });
          // Longitudinal rail under panel row
          inst.add('darkMetalBoxesNoShadow', cx, bBaseY + mountY - 0.12, cz, tiltRad, 0, 0, panelW + 0.16, 0.10, 0.14);
        }
      }
      tmpBox.dispose();
      const mergedPV = mergeSingleMatGeometries(panelGeos);
      if (mergedPV) {
        const pvMesh = new THREE.Mesh(mergedPV, pvMat);
        pvMesh.name = 'seb-solar-pv-array';
        pvMesh.castShadow = true;
        pvMesh.receiveShadow = true;
        group.add(pvMesh);
      }
      void pvTex;
    }

    // 2. North Clerestory Daylight Monitor Volume
    if (b.northClerestory) {
      const nc = b.northClerestory;
      const cw = nc.maxX - nc.minX;
      const cd = nc.maxZ - nc.minZ;
      const ch = nc.height || 2.6;
      const cx = (nc.minX + nc.maxX) * 0.5;
      const cz = (nc.minZ + nc.maxZ) * 0.5;

      // Glowing clerestory interior core
      const clCore = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.5, ch - 0.35, cd - 0.5), mats.atriumGlowMat);
      clCore.position.set(cx, totalH + (ch - 0.35) * 0.5, cz);
      group.add(clCore);
      cameraOccluders.push(clCore);

      // Glazed clerestory shell around all 4 sides
      const clGlass = new THREE.Mesh(new THREE.BoxGeometry(cw, ch - 0.2, cd), mats.skylightMat);
      clGlass.position.set(cx, totalH + (ch - 0.2) * 0.5, cz);
      group.add(clGlass);

      // Overhanging standing-seam roof cap & fascia
      const clCap = new THREE.Mesh(new THREE.BoxGeometry(cw + 1.4, 0.42, cd + 1.4), mats.metalRoofMat);
      clCap.position.set(cx, totalH + ch + 0.12, cz);
      clCap.castShadow = true;
      clCap.receiveShadow = true;
      group.add(clCap);
      cameraOccluders.push(clCap);

      // Vertical mullions along north & south clerestory glazing
      const mCount = Math.max(6, Math.round(cw / 3.8));
      for (let i = 0; i <= mCount; i++) {
        const mx = nc.minX + (cw * i) / mCount;
        inst.add('darkMetalBoxesNoShadow', mx, bBaseY + totalH + ch * 0.5, nc.minZ, 0, 0, 0, 0.14, ch, 0.16);
        inst.add('darkMetalBoxesNoShadow', mx, bBaseY + totalH + ch * 0.5, nc.maxZ, 0, 0, 0, 0.14, ch, 0.16);
      }
    }

    // 3. Two South Loading Dock Canopies + Recessed Roll-Up Dock Doors & Safety Bollards
    (b.loadingBays || []).forEach((lb) => {
      const lx = lb.center[0];
      const lz = lb.center[1];
      const lw = lb.width || 4.2;
      const ld = lb.depth || 8.5;
      const clrY = lb.clearanceY || 4.4;
      const northZ = lz - ld * 0.5;

      // Cantilevered steel frame + translucent canopy roof (slight drainage pitch south)
      inst.add('darkMetalBoxesShadow', lx, bBaseY + clrY + 0.12, lz, 0.05, 0, 0, lw + 1.2, 0.22, ld);
      inst.add('canopyGlassBoxes', lx, bBaseY + clrY + 0.20, lz, 0.05, 0, 0, lw + 0.6, 0.08, ld - 0.5);

      // Pair of diagonal steel tension tie-rods anchoring canopy back up into SE-B south wall
      [-lw * 0.44, lw * 0.44].forEach((ox) => {
        const tieLen = Math.hypot(ld * 0.62, 2.2);
        const tiePitch = Math.atan2(2.2, ld * 0.62);
        inst.add('darkMetalCyls', lx + ox, bBaseY + clrY + 1.25, northZ + ld * 0.31, Math.PI * 0.5 + tiePitch, 0, 0, 0.045, tieLen, 0.045);
        // Outer slim support columns near south canopy edge
        inst.add('darkMetalCyls', lx + ox, bBaseY + clrY * 0.5, lz + ld * 0.40, 0, 0, 0, 0.11, clrY, 0.11);
      });

      // Industrial roll-up loading bay shutter door flush against SE-B south facade
      inst.add('darkMetalBoxesNoShadow', lx, bBaseY + 2.0, northZ - 0.15, 0, 0, 0, lw - 0.4, 3.7, 0.25);
      inst.add('roofEquipBoxes', lx, bBaseY + 1.95, northZ - 0.05, 0, 0, 0, lw - 0.75, 3.45, 0.14);
      // Warm overhead dock work-light strip
      inst.add('stepLightBoxes', lx, bBaseY + clrY - 0.06, northZ + 0.65, 0, 0, 0, lw * 0.72, 0.08, 0.18);
      // Protective dock bollards flanking bay entrance
      [-lw * 0.56, lw * 0.56].forEach((ox) => {
        inst.add('huaweiRedBoxes', lx + ox, bBaseY + 0.52, northZ + 0.9, 0, 0, 0, 0.22, 1.04, 0.22);
      });
    });
  }

  /* K-EXH Refinement: 4-Slope Grey Metal Hipped Roof + Central Glass Pyramid Skylight + North Annex Domed Rotunda */
  function buildKEXHRoofFeatures(group, b, bBaseY, inst, mats, cameraOccluders) {
    const totalH = b.height;

    // 1. Four-Slope Standing-Seam Grey Metal Hipped Roof
    let plateauY = totalH + 0.2;
    if (b.hipRoof) {
      const hr = b.hipRoof;
      const rh = hr.ridgeHeight || 4.6;
      const insetX = 21.5;
      const insetZ = 21.0;
      const hipGeo = createHippedRoofGeometry(hr.minX, hr.maxX, hr.minZ, hr.maxZ, totalH + 0.15, rh, insetX, insetZ);
      const hipMesh = new THREE.Mesh(hipGeo, mats.metalRoofMat);
      hipMesh.name = 'kexh-hip-roof';
      hipMesh.castShadow = true;
      hipMesh.receiveShadow = true;
      group.add(hipMesh);
      cameraOccluders.push(hipMesh);
      plateauY = totalH + 0.15 + rh;

      // Crisp dark-metal hip ridge ribs connecting the 4 base corners to the upper crown corners
      const corners = [
        [[hr.minX, totalH + 0.18, hr.minZ], [hr.minX + insetX, plateauY + 0.04, hr.minZ + insetZ]],
        [[hr.maxX, totalH + 0.18, hr.minZ], [hr.maxX - insetX, plateauY + 0.04, hr.minZ + insetZ]],
        [[hr.maxX, totalH + 0.18, hr.maxZ], [hr.maxX - insetX, plateauY + 0.04, hr.maxZ - insetZ]],
        [[hr.minX, totalH + 0.18, hr.maxZ], [hr.minX + insetX, plateauY + 0.04, hr.maxZ - insetZ]],
      ];
      corners.forEach(([p0, p1]) => {
        addSegmentBox(inst, 'darkMetalBoxesNoShadow', p0[0], bBaseY + p0[1], p0[2], p1[0], bBaseY + p1[1], p1[2], 0.34, 0.24, 0.08);
      });
    }

    // 2. Iconic Central Glass Pyramid Skylight seated cleanly atop hip roof plateau
    if (b.pyramidSkylight) {
      const ps = b.pyramidSkylight;
      const px = ps.center[0], pz = ps.center[1];
      const pw = ps.width || 24, pd = ps.depth || 24, ph = ps.height || 5.5;
      const baseY = plateauY;

      // Raised dark-steel perimeter curb + glowing interior skylight atrium base
      inst.add('darkMetalBoxesShadow', px, bBaseY + baseY + 0.32, pz - pd * 0.5, 0, 0, 0, pw + 0.6, 0.64, 0.55);
      inst.add('darkMetalBoxesShadow', px, bBaseY + baseY + 0.32, pz + pd * 0.5, 0, 0, 0, pw + 0.6, 0.64, 0.55);
      inst.add('darkMetalBoxesShadow', px - pw * 0.5, bBaseY + baseY + 0.32, pz, 0, 0, 0, 0.55, 0.64, pd + 0.6);
      inst.add('darkMetalBoxesShadow', px + pw * 0.5, bBaseY + baseY + 0.32, pz, 0, 0, 0, 0.55, 0.64, pd + 0.6);

      const glowPlate = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.8, 0.24, pd - 0.8), mats.atriumGlowMat);
      glowPlate.position.set(px, baseY + 0.22, pz);
      group.add(glowPlate);

      // 4 glazed triangular pyramid faces (ConeGeometry with 4 radial segments rotated 45 deg)
      const pyrGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1.0, 4, 1, true);
      pyrGeo.rotateY(Math.PI * 0.25);
      const pyrMesh = new THREE.Mesh(pyrGeo, mats.skylightMat);
      pyrMesh.name = 'kexh-pyramid-skylight';
      pyrMesh.position.set(px, baseY + 0.55 + ph * 0.5, pz);
      pyrMesh.scale.set(pw, ph, pd);
      group.add(pyrMesh);

      // Structural dark-steel corner hip rafters + horizontal space-frame purlin rings
      const apex = [px, baseY + 0.55 + ph, pz];
      const baseCorners = [
        [px - pw * 0.5, baseY + 0.55, pz - pd * 0.5],
        [px + pw * 0.5, baseY + 0.55, pz - pd * 0.5],
        [px + pw * 0.5, baseY + 0.55, pz + pd * 0.5],
        [px - pw * 0.5, baseY + 0.55, pz + pd * 0.5],
      ];
      baseCorners.forEach((c) => {
        addSegmentBox(inst, 'darkMetalBoxesNoShadow', c[0], bBaseY + c[1], c[2], apex[0], bBaseY + apex[1], apex[2], 0.22, 0.26, 0.08);
      });
      // 3 stepped horizontal mullion rings + mid-face rafters
      [0.25, 0.5, 0.75].forEach((f) => {
        const rw = pw * (1 - f), rd = pd * (1 - f);
        const ry = bBaseY + baseY + 0.55 + ph * f;
        inst.add('darkMetalBoxesNoShadow', px, ry, pz - rd * 0.5, 0, 0, 0, rw, 0.14, 0.16);
        inst.add('darkMetalBoxesNoShadow', px, ry, pz + rd * 0.5, 0, 0, 0, rw, 0.14, 0.16);
        inst.add('darkMetalBoxesNoShadow', px - rw * 0.5, ry, pz, 0, 0, 0, 0.16, 0.14, rd);
        inst.add('darkMetalBoxesNoShadow', px + rw * 0.5, ry, pz, 0, 0, 0, 0.16, 0.14, rd);
      });
    }

    // 3. Circular Domed Rotunda on North Annex
    if (b.rotunda) {
      const rot = b.rotunda;
      const rx = rot.center[0], rz = rot.center[1];
      const rad = rot.radius || 7.2;
      const domeH = rot.domeHeight || 4.8;
      const drumH = 2.6;

      // Stone base drum + glowing clerestory ribbon window drum + cornice ring
      const baseDrum = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.35, rad + 0.45, 0.9, 28), mats.stoneTrimMat);
      baseDrum.position.set(rx, totalH + 0.45, rz);
      baseDrum.castShadow = true;
      baseDrum.receiveShadow = true;
      group.add(baseDrum);
      cameraOccluders.push(baseDrum);

      const glassDrum = new THREE.Mesh(new THREE.CylinderGeometry(rad - 0.1, rad - 0.1, drumH - 0.9, 28), mats.atriumGlowMat);
      glassDrum.position.set(rx, totalH + 0.9 + (drumH - 0.9) * 0.5, rz);
      group.add(glassDrum);

      const outerGlassDrum = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.05, rad + 0.05, drumH - 0.9, 28, 1, true), mats.skylightMat);
      outerGlassDrum.position.set(rx, totalH + 0.9 + (drumH - 0.9) * 0.5, rz);
      group.add(outerGlassDrum);

      const corniceRing = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.55, rad + 0.35, 0.45, 28), mats.stoneTrimMat);
      corniceRing.position.set(rx, totalH + drumH + 0.15, rz);
      corniceRing.castShadow = true;
      group.add(corniceRing);

      // 16 vertical dark-steel drum pilasters
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        inst.add('darkMetalBoxesNoShadow', rx + Math.cos(ang) * (rad + 0.12), bBaseY + totalH + drumH * 0.5, rz + Math.sin(ang) * (rad + 0.12), 0, -ang, 0, 0.24, drumH, 0.22);
      }

      // Ribbed standing-seam metal hemisphere dome + glazed lantern cupola at apex
      const domeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        mats.metalRoofMat
      );
      domeMesh.name = 'kexh-north-rotunda-dome';
      domeMesh.position.set(rx, totalH + drumH + 0.28, rz);
      domeMesh.scale.set(1.0, domeH / rad, 1.0);
      domeMesh.castShadow = true;
      domeMesh.receiveShadow = true;
      group.add(domeMesh);
      cameraOccluders.push(domeMesh);

      // Apex lantern ring & skylight cap
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.75, 16), mats.skylightMat);
      lantern.position.set(rx, totalH + drumH + domeH + 0.35, rz);
      group.add(lantern);
      const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.75, 16), mats.darkMetalMat);
      lanternCap.position.set(rx, totalH + drumH + domeH + 1.05, rz);
      group.add(lanternCap);
    }
  }

  /* K-Zone North Garden Reception Complex: Pitched Chinese/Neo-Classical Tiled Roofs & Deep Overhanging Eaves */
  function buildGardenBuildingRoof(group, b, bBaseY, inst, mats, cameraOccluders) {
    const clearH = b.groundClearHeight || 4.0;
    const totalH = b.height;

    function addChineseHippedVolume(cx, cz, lenU, lenV, rotY, baseY, ridgeH, eaveOverhang, includeFinials) {
      const hw = lenU * 0.5 + eaveOverhang;
      const hd = lenV * 0.5 + eaveOverhang;
      const gSub = new THREE.Group();
      gSub.position.set(cx, 0, cz);
      gSub.rotation.y = rotY || 0;

      // Ridge runs along longer axis (classic hipped Chinese hall proportions)
      const insetX = hw >= hd ? Math.min(hd * 0.92, hw * 0.42) : hw * 0.96;
      const insetZ = hd > hw ? Math.min(hw * 0.92, hd * 0.42) : hd * 0.96;
      const roofGeo = createHippedRoofGeometry(-hw, hw, -hd, hd, baseY, ridgeH, insetX, insetZ);
      const roofMesh = new THREE.Mesh(roofGeo, mats.chineseTileMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      gSub.add(roofMesh);
      cameraOccluders.push(roofMesh);

      // Deep warm dark-wood fascia & eave soffit trim under roof overhang
      const fasciaGeo = new THREE.BoxGeometry(hw * 2 + 0.35, 0.34, hd * 2 + 0.35);
      const fasciaMesh = new THREE.Mesh(fasciaGeo, mats.darkWoodMat);
      fasciaMesh.position.y = baseY - 0.14;
      fasciaMesh.castShadow = true;
      gSub.add(fasciaMesh);

      // Ornamental ridge beam & upturned scroll finials (chiwen) at ridge ends
      const wMat = makeTransformMatrix(cx, bBaseY, cz, rotY || 0);
      const ridgeLenX = Math.max(0.4, (hw - insetX) * 2);
      const ridgeLenZ = Math.max(0.4, (hd - insetZ) * 2);
      inst.addUnder('stoneBoxesNoShadow', wMat, 0, baseY + ridgeH + 0.14, 0, 0, 0, 0, ridgeLenX + 0.5, 0.28, ridgeLenZ + 0.5);
      if (includeFinials) {
        if (ridgeLenX >= ridgeLenZ) {
          [-ridgeLenX * 0.5, ridgeLenX * 0.5].forEach((rx) => {
            inst.addUnder('stoneBoxesShadow', wMat, rx, baseY + ridgeH + 0.42, 0, 0, 0, 0, 0.42, 0.52, 0.46);
          });
        } else {
          [-ridgeLenZ * 0.5, ridgeLenZ * 0.5].forEach((rz) => {
            inst.addUnder('stoneBoxesShadow', wMat, 0, baseY + ridgeH + 0.42, rz, 0, 0, 0, 0.46, 0.52, 0.42);
          });
        }
      }
      group.add(gSub);
    }

    if (b.id === 'K-N-MAIN') {
      // H-shaped symmetrical Chinese garden reception hall: central grand hall + east/west flanking wings
      // Lower 1F->2F overhanging eave cornice skirt around main volume & wings
      addChineseHippedVolume(51, -633.5, 30, 17, 0, clearH - 0.05, 0.85, 1.8, false);
      addChineseHippedVolume(31, -634, 10, 24, 0, clearH - 0.05, 0.78, 1.4, false);
      addChineseHippedVolume(71, -634, 10, 24, 0, clearH - 0.05, 0.78, 1.4, false);

      // Upper grand double-eave pitched Chinese hipped roofs (central hall taller than wings)
      addChineseHippedVolume(51, -633.5, 30, 17, 0, totalH, 3.85, 2.2, true);
      addChineseHippedVolume(31, -634, 10, 24, 0, totalH - 0.65, 2.85, 1.7, true);
      addChineseHippedVolume(71, -634, 10, 24, 0, totalH - 0.65, 2.85, 1.7, true);
    } else {
      // Oriented rectangular garden pavilions (K-N-WEST, K-N-EAST)
      const p0 = b.polygon[0], p1 = b.polygon[1], p2 = b.polygon[2];
      const uDx = p1[0] - p0[0], uDz = p1[1] - p0[1];
      const lenU = Math.hypot(uDx, uDz);
      const lenV = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const rotY = -Math.atan2(uDz, uDx);
      // Lower intermediate eave skirt + upper pitched hipped roof
      addChineseHippedVolume(b.center[0], b.center[1], lenU, lenV, rotY, clearH - 0.05, 0.75, 1.35, false);
      addChineseHippedVolume(b.center[0], b.center[1], lenU, lenV, rotY, totalH, 2.95, 1.85, true);
    }
  }

  /* Q9 Refinement: Iconic Central 6x6 Grid-Patterned Glass Skylight Atrium Roof */
  function buildQ9GridSkylight(group, b, bBaseY, inst, mats, cameraOccluders) {
    const gs = b.gridSkylight;
    if (!gs) return;
    const cx = gs.center[0], cz = gs.center[1];
    const w = gs.width || 34, d = gs.depth || 34, h = gs.height || 2.2;
    const cellsX = gs.cellsX || 6, cellsZ = gs.cellsZ || 6;
    const baseY = b.height;

    // Raised stone & steel atrium curb walls framing the 34x34m skylight
    const curbH = 0.85;
    inst.add('stoneBoxesShadow', cx, bBaseY + baseY + curbH * 0.5, cz - d * 0.5, 0, 0, 0, w + 0.8, curbH, 0.65);
    inst.add('stoneBoxesShadow', cx, bBaseY + baseY + curbH * 0.5, cz + d * 0.5, 0, 0, 0, w + 0.8, curbH, 0.65);
    inst.add('stoneBoxesShadow', cx - w * 0.5, bBaseY + baseY + curbH * 0.5, cz, 0, 0, 0, 0.65, curbH, d + 0.8);
    inst.add('stoneBoxesShadow', cx + w * 0.5, bBaseY + baseY + curbH * 0.5, cz, 0, 0, 0, 0.65, curbH, d + 0.8);

    // Warm glowing interior atrium well floor (illuminates the skylight grid softly at dusk & night)
    const wellMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.22, d - 0.8), mats.atriumGlowMat);
    wellMesh.position.set(cx, baseY + 0.25, cz);
    group.add(wellMesh);
    cameraOccluders.push(wellMesh);

    // Gentle low-pitched 4-slope glass skylight canopy rising h meters above curb
    const glassGeo = createHippedRoofGeometry(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5, baseY + curbH, h, w * 0.42, d * 0.42);
    const glassMesh = new THREE.Mesh(glassGeo, mats.skylightMat);
    glassMesh.name = 'q9-grid-skylight-glass';
    group.add(glassMesh);

    // Crisp 6x6 space-frame steel grid mullions following the skylight slope
    // createHippedRoofGeometry uses topInset = 0.42*w -> sloped span covers fx/fz in [0, 0.84], plateau in [0.84, 1]
    const ridgeY = baseY + curbH + h;
    const slopeFrac = 0.84;
    function skylightY(wx, wz) {
      const fx = 1 - Math.min(1, Math.abs(wx - cx) / (w * 0.5));
      const fz = 1 - Math.min(1, Math.abs(wz - cz) / (d * 0.5));
      return baseY + curbH + h * Math.min(1, Math.min(fx, fz) / slopeFrac);
    }
    // Longitudinal grid beams (along Z, stepped across X)
    for (let ix = 0; ix <= cellsX; ix++) {
      const gx = cx - w * 0.5 + (w * ix) / cellsX;
      for (let iz = 0; iz < cellsZ; iz++) {
        const z0 = cz - d * 0.5 + (d * iz) / cellsZ;
        const z1 = cz - d * 0.5 + (d * (iz + 1)) / cellsZ;
        const y0 = skylightY(gx, z0);
        const y1 = skylightY(gx, z1);
        const dz = z1 - z0, dy = y1 - y0;
        const len = Math.hypot(dz, dy);
        inst.add('darkMetalBoxesNoShadow', gx, bBaseY + (y0 + y1) * 0.5 + 0.06, (z0 + z1) * 0.5, -Math.atan2(dy, dz), 0, 0, 0.22, 0.24, len + 0.08);
      }
    }
    // Transverse grid beams (along X, stepped across Z)
    for (let iz = 0; iz <= cellsZ; iz++) {
      const gz = cz - d * 0.5 + (d * iz) / cellsZ;
      for (let ix = 0; ix < cellsX; ix++) {
        const x0 = cx - w * 0.5 + (w * ix) / cellsX;
        const x1 = cx - w * 0.5 + (w * (ix + 1)) / cellsX;
        const y0 = skylightY(x0, gz);
        const y1 = skylightY(x1, gz);
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        inst.add('darkMetalBoxesNoShadow', (x0 + x1) * 0.5, bBaseY + (y0 + y1) * 0.5 + 0.06, gz, 0, 0, Math.atan2(dy, dx), len + 0.08, 0.24, 0.22);
      }
    }
    // Crown ridge frame highlight
    inst.add('darkMetalBoxesNoShadow', cx, bBaseY + ridgeY + 0.1, cz, 0, 0, 0, w * 0.18, 0.24, d * 0.18);
  }

  /* Enclosed Glass-and-Steel Skybridges (e.g. SE-A <-> SE-B) */
  function buildSkybridges(root, data, buildingBaseYById, getDem, inst, mats, cameraOccluders) {
    (data.skybridges || []).forEach((sb) => {
      const sx = sb.start[0], sz = sb.start[1];
      const ex = sb.end[0], ez = sb.end[1];
      const dx = ex - sx, dz = ez - sz;
      const spanLen = Math.hypot(dx, dz);
      if (spanLen < 1.0) return;

      const rotY = Math.atan2(dx, dz);
      const cx = (sx + ex) * 0.5;
      const cz = (sz + ez) * 0.5;

      const byFrom = buildingBaseYById[sb.fromBuilding];
      const byTo = buildingBaseYById[sb.toBuilding];
      const baseY = (typeof byFrom === 'number' && typeof byTo === 'number')
        ? (byFrom + byTo) * 0.5
        : getDem(cx, cz);

      const width = sb.width || 5.2;
      const floorY = sb.floorY || 9.2;
      const height = sb.height || 4.2;
      const clearanceY = sb.clearanceY || (floorY - 0.6);
      const deckThick = Math.max(0.45, floorY - clearanceY);
      const embedLen = spanLen + 1.8; // embed 0.9m cleanly into both building facades (zero gaps!)
      const mSpacing = sb.mullionSpacing || 2.8;

      const sbGroup = new THREE.Group();
      sbGroup.name = 'skybridge-' + sb.id;
      sbGroup.position.set(cx, baseY, cz);
      sbGroup.rotation.y = rotY;
      const sbWorldMat = makeTransformMatrix(cx, baseY, cz, rotY);

      // 1. Structural steel box-girder floor slab & underside soffit
      const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, deckThick, embedLen), mats.darkMetalMat);
      deckMesh.position.set(0, clearanceY + deckThick * 0.5, 0);
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      sbGroup.add(deckMesh);
      cameraOccluders.push(deckMesh);

      // Light aluminum exterior side spandrel fascias (bottom & top bands)
      inst.addUnder('stoneBoxesShadow', sbWorldMat, -width * 0.5 - 0.14, clearanceY + deckThick * 0.5, 0, 0, 0, 0, 0.16, deckThick + 0.14, embedLen);
      inst.addUnder('stoneBoxesShadow', sbWorldMat, width * 0.5 + 0.14, clearanceY + deckThick * 0.5, 0, 0, 0, 0, 0.16, deckThick + 0.14, embedLen);

      // 2. Enclosed roof slab & seasonal snow-responsive roof top
      const roofThick = 0.44;
      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.48, roofThick, embedLen), mats.roofMat);
      roofMesh.position.set(0, floorY + height - roofThick * 0.5, 0);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      sbGroup.add(roofMesh);
      cameraOccluders.push(roofMesh);
      inst.addUnder('darkMetalBoxesNoShadow', sbWorldMat, 0, floorY + height + 0.08, 0, 0, 0, 0, width + 0.56, 0.16, embedLen);

      // 3. Warm night interior floor walkway & glowing ceiling light cove visible through curtain walls
      const glassH = height - roofThick - 0.12;
      const interiorGlowFloor = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 0.12, spanLen), mats.atriumGlowMat);
      interiorGlowFloor.position.set(0, floorY + 0.08, 0);
      sbGroup.add(interiorGlowFloor);
      const interiorGlowCeil = new THREE.Mesh(new THREE.BoxGeometry(width - 0.9, 0.14, spanLen), mats.atriumGlowMat);
      interiorGlowCeil.position.set(0, floorY + height - roofThick - 0.08, 0);
      sbGroup.add(interiorGlowCeil);

      // 4. Full-height transparent glass curtain side walls
      [-1, 1].forEach((side) => {
        const gx = side * (width * 0.5);
        inst.addUnder('doorGlassBoxes', sbWorldMat, gx, floorY + glassH * 0.5, 0, 0, 0, 0, 0.08, glassH, embedLen - 0.2);
        // Horizontal handrail & upper transom bars
        inst.addUnder('darkMetalBoxesNoShadow', sbWorldMat, gx, floorY + 1.05, 0, 0, 0, 0, 0.14, 0.12, embedLen);
        inst.addUnder('darkMetalBoxesNoShadow', sbWorldMat, gx, floorY + glassH - 0.45, 0, 0, 0, 0, 0.14, 0.12, embedLen);
      });

      // 5. Structural vertical mullions + diagonal truss braces along span
      const bayCount = Math.max(4, Math.round(spanLen / mSpacing));
      const bayStep = spanLen / bayCount;
      for (let i = 0; i <= bayCount; i++) {
        const lz = -spanLen * 0.5 + i * bayStep;
        [-1, 1].forEach((side) => {
          const mx = side * (width * 0.5 + 0.04);
          inst.addUnder('darkMetalBoxesShadow', sbWorldMat, mx, floorY + glassH * 0.5, lz, 0, 0, 0, 0.18, glassH + 0.1, 0.18);
        });
        // Subtle diagonal V-truss strut inside glazing bays
        if (i < bayCount) {
          const midZ = lz + bayStep * 0.5;
          const diagLen = Math.hypot(bayStep, glassH);
          const diagAngle = (i % 2 === 0 ? 1 : -1) * Math.atan2(glassH, bayStep);
          [-1, 1].forEach((side) => {
            const tx = side * (width * 0.5 - 0.12);
            inst.addUnder('darkMetalBoxesNoShadow', sbWorldMat, tx, floorY + glassH * 0.5, midZ, diagAngle, 0, 0, 0.09, 0.11, diagLen - 0.18);
          });
        }
      }

      // 6. Crisp architectural portal collars where skybridge anchors into SE-A and SE-B facades
      [-spanLen * 0.5 - 0.15, spanLen * 0.5 + 0.15].forEach((pz) => {
        inst.addUnder('stoneBoxesShadow', sbWorldMat, 0, clearanceY + (height + deckThick) * 0.5, pz, 0, 0, 0, width + 0.85, height + deckThick + 0.45, 0.55);
      });

      root.add(sbGroup);
    });
  }

  /* Curved Translucent Blue-Green Glass Underground Garage Ramp Canopies (data.garageCanopies) */
  function buildGarageCanopies(root, data, getDem, inst, mats) {
    const canopies = data.garageCanopies || [];
    if (!canopies.length) return;

    const glassGeos = [];
    const curbGeos = [];
    const rampGeos = [];

    canopies.forEach((gc) => {
      const rawPath = gc.path;
      if (!rawPath || rawPath.length < 2) return;
      const width = gc.width || 7.2;
      const halfW = width * 0.5;
      const archH = gc.archHeight || 3.2;
      const curbH = 0.88;

      // Subdivide polyline smoothly with CatmullRomCurve3 when >= 3 points
      const stations = [];
      let totalLen = 0;
      if (rawPath.length >= 3) {
        const ctrl = rawPath.map((p) => new THREE.Vector3(p[0], 0, p[1]));
        const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
        totalLen = curve.getLength();
        const segs = Math.max(8, Math.round(totalLen / 2.6));
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const pt = curve.getPoint(t);
          const tan = curve.getTangent(t);
          const tl = Math.hypot(tan.x, tan.z) || 1;
          stations.push({
            x: pt.x, z: pt.z,
            tx: tan.x / tl, tz: tan.z / tl,
            nx: -tan.z / tl, nz: tan.x / tl,
            s: t * totalLen,
            t,
          });
        }
      } else {
        const p0 = rawPath[0], p1 = rawPath[1];
        const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
        totalLen = Math.hypot(dx, dz) || 1;
        const segs = Math.max(6, Math.round(totalLen / 2.8));
        const tx = dx / totalLen, tz = dz / totalLen;
        const nx = -tz, nz = tx;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          stations.push({
            x: p0[0] + dx * t, z: p0[1] + dz * t,
            tx, tz, nx, nz,
            s: t * totalLen,
            t,
          });
        }
      }

      // Compute smooth base ground elevation along each station
      stations.forEach((st) => { st.gy = getDem(st.x, st.z); });

      // 1. Curved barrel-vault translucent blue-green glass roof surface
      const archSegs = 10;
      const gPos = [], gUvs = [], gIdx = [];
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        for (let j = 0; j <= archSegs; j++) {
          const u = -1 + (2 * j) / archSegs;
          const lat = u * halfW;
          const elev = st.gy + curbH + Math.cos(u * Math.PI * 0.5) * archH;
          gPos.push(st.x + st.nx * lat, elev, st.z + st.nz * lat);
          gUvs.push(st.s / 4.0, (j / archSegs) * 2.0);
        }
      }
      const stride = archSegs + 1;
      for (let i = 0; i < stations.length - 1; i++) {
        for (let j = 0; j < archSegs; j++) {
          const a = i * stride + j, b1 = a + 1, c1 = a + stride, d1 = c1 + 1;
          gIdx.push(a, c1, b1, b1, c1, d1);
        }
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
      gGeo.setIndex(gIdx);
      gGeo.computeVertexNormals();
      glassGeos.push(gGeo);

      // 2. Low stone/concrete side retaining curb walls (both sides, grounded -1.2m below DEM, outward normals verified!)
      [-1, 1].forEach((side) => {
        const cPos = [], cIdx = [];
        const offA = side * (halfW - 0.16);
        const offB = side * (halfW + 0.22);
        const lowOff = Math.min(offA, offB);
        const highOff = Math.max(offA, offB);
        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          const yBot = st.gy - 1.2;
          const yTop = st.gy + curbH;
          const lx = st.x + st.nx * lowOff, lz = st.z + st.nz * lowOff;
          const hx = st.x + st.nx * highOff, hz = st.z + st.nz * highOff;
          // 0: lowBot, 1: lowTop, 2: highTop, 3: highBot
          cPos.push(lx, yBot, lz, lx, yTop, lz, hx, yTop, hz, hx, yBot, hz);
        }
        for (let i = 0; i < stations.length - 1; i++) {
          const a = i * 4, b = (i + 1) * 4;
          // Top cap (+Y): (L0, H0, H1) & (L0, H1, L1)
          cIdx.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
          // Low-n wall (-n): (L0_bot, L0_top, L1_top) & (L0_bot, L1_top, L1_bot)
          cIdx.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
          // High-n wall (+n): (H0_bot, H1_bot, H1_top) & (H0_bot, H1_top, H0_top)
          cIdx.push(a + 3, b + 3, b + 2, a + 3, b + 2, a + 2);
        }
        const cGeo = new THREE.BufferGeometry();
        cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
        cGeo.setIndex(cIdx);
        cGeo.computeVertexNormals();
        curbGeos.push(cGeo);
      });

      // 3. Recessed dark underground ramp asphalt floor surface beneath canopy (+Y upward normal!)
      const rPos = [], rIdx = [];
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        const yRamp = st.gy + 0.05;
        rPos.push(
          st.x - st.nx * (halfW - 0.18), yRamp, st.z - st.nz * (halfW - 0.18),
          st.x + st.nx * (halfW - 0.18), yRamp, st.z + st.nz * (halfW - 0.18)
        );
      }
      for (let i = 0; i < stations.length - 1; i++) {
        const a = i * 2, b = (i + 1) * 2;
        rIdx.push(a, a + 1, b + 1, a, b + 1, b);
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      rGeo.setIndex(rIdx);
      rGeo.computeVertexNormals();
      rampGeos.push(rGeo);

      // 4. Arched structural steel ribs (every ~3.8m) + longitudinal purlins
      const ribInterval = Math.max(1, Math.round(3.8 / (totalLen / (stations.length - 1))));
      for (let i = 0; i < stations.length; i++) {
        const isEnd = i === 0 || i === stations.length - 1;
        if (!isEnd && i % ribInterval !== 0) continue;
        const st = stations[i];
        const ribSteps = 8;
        for (let j = 0; j < ribSteps; j++) {
          const u0 = -1 + (2 * j) / ribSteps;
          const u1 = -1 + (2 * (j + 1)) / ribSteps;
          const x0 = st.x + st.nx * (u0 * halfW);
          const y0 = st.gy + curbH + Math.cos(u0 * Math.PI * 0.5) * archH - 0.06;
          const z0 = st.z + st.nz * (u0 * halfW);
          const x1 = st.x + st.nx * (u1 * halfW);
          const y1 = st.gy + curbH + Math.cos(u1 * Math.PI * 0.5) * archH - 0.06;
          const z1 = st.z + st.nz * (u1 * halfW);
          addSegmentBox(inst, 'darkMetalBoxesNoShadow', x0, y0, z0, x1, y1, z1, isEnd ? 0.22 : 0.14, isEnd ? 0.24 : 0.16, 0.08);
        }
      }
      // Longitudinal steel purlins along crown & both eaves
      for (let i = 0; i < stations.length - 1; i++) {
        const s0 = stations[i], s1 = stations[i + 1];
        [-1, 0, 1].forEach((u) => {
          const x0 = s0.x + s0.nx * (u * halfW);
          const y0 = s0.gy + curbH + Math.cos(u * Math.PI * 0.5) * archH - 0.05;
          const z0 = s0.z + s0.nz * (u * halfW);
          const x1 = s1.x + s1.nx * (u * halfW);
          const y1 = s1.gy + curbH + Math.cos(u * Math.PI * 0.5) * archH - 0.05;
          const z1 = s1.z + s1.nz * (u * halfW);
          addSegmentBox(inst, 'darkMetalBoxesNoShadow', x0, y0, z0, x1, y1, z1, 0.13, 0.13, 0.08);
        });
      }

      // 5. Recessed dark underground portal frame & warm night LED clearance bar at inner end
      const endSt = stations[stations.length - 1];
      const portalRotY = Math.atan2(endSt.tx, endSt.tz);
      const pMat = makeTransformMatrix(endSt.x, endSt.gy, endSt.z, portalRotY);
      inst.addUnder('darkMetalBoxesNoShadow', pMat, 0, 1.45, 0, 0, 0, 0, width - 0.6, 2.75, 0.35);
      inst.addUnder('stepLightBoxes', pMat, 0, 2.72, -0.22, 0, 0, 0, width - 1.4, 0.12, 0.14);
      // Warm interior guide light at entry end too
      const startSt = stations[0];
      const entryRotY = Math.atan2(startSt.tx, startSt.tz);
      const eMat = makeTransformMatrix(startSt.x, startSt.gy, startSt.z, entryRotY);
      inst.addUnder('stepLightBoxes', eMat, 0, curbH + archH - 0.35, 0.15, 0, 0, 0, width * 0.55, 0.10, 0.14);
    });

    const mergedGlass = mergeSingleMatGeometries(glassGeos);
    if (mergedGlass) {
      const m = new THREE.Mesh(mergedGlass, mats.garageGlassMat);
      m.name = 'garage-canopies-glass';
      m.receiveShadow = true;
      root.add(m);
    }
    const mergedCurbs = mergeSingleMatGeometries(curbGeos);
    if (mergedCurbs) {
      const m = new THREE.Mesh(mergedCurbs, mats.stoneTrimMat);
      m.name = 'garage-canopies-curbs';
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }
    const mergedRamps = mergeSingleMatGeometries(rampGeos);
    if (mergedRamps) {
      const m = new THREE.Mesh(mergedRamps, mats.darkRampMat);
      m.name = 'garage-canopies-ramps';
      m.receiveShadow = true;
      root.add(m);
    }
  }

  /* Campus Auxiliary Structures (data.auxStructures): Gatehouse, Pavilion, 4-Bay Substation, Utility Box, Chiller Yards */
  function buildAuxStructures(root, data, getDem, inst, mats, cameraOccluders) {
    (data.auxStructures || []).forEach((aux) => {
      const cx = aux.center[0], cz = aux.center[1];
      const baseY = getDem(cx, cz);
      const w = aux.width || 12;
      const d = aux.depth || 12;
      const h = aux.height || 6.0;
      const rotY = aux.rotY || 0;

      const ag = new THREE.Group();
      ag.name = 'aux-' + aux.id;
      ag.position.set(cx, baseY, cz);
      ag.rotation.y = rotY;
      const wMat = makeTransformMatrix(cx, baseY, cz, rotY);

      if (aux.style === 'pitched-gatehouse') {
        // Warm limestone west gatehouse/reception with pitched slate-tile roof & glowing windows
        const bodyH = h - 1.8;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH + 2.0, d), [
          mats.gardenFacadeMat, mats.gardenFacadeMat, mats.roofMat, mats.roofMat, mats.gardenFacadeMat, mats.gardenFacadeMat,
        ]);
        body.position.set(0, (bodyH - 2.0) * 0.5, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        ag.add(body);
        cameraOccluders.push(body);

        // Granite plinth base & front glass entrance canopy
        inst.addUnder('stoneBoxesShadow', wMat, 0, 0.2, 0, 0, 0, 0, w + 0.6, 0.8, d + 0.6);
        inst.addUnder('darkMetalBoxesShadow', wMat, 0, 3.6, -d * 0.5 - 1.2, 0, 0, 0, 6.2, 0.22, 2.6);
        inst.addUnder('canopyGlassBoxes', wMat, 0, 3.66, -d * 0.5 - 1.2, 0, 0, 0, 5.6, 0.08, 2.2);
        inst.addUnder('doorBackAmenity', wMat, 0, 1.75, -d * 0.5 - 0.08, 0, 0, 0, 4.4, 3.1, 0.14);

        // Pitched Chinese/slate hipped roof with overhanging eaves
        const roofGeo = createHippedRoofGeometry(-w * 0.5 - 1.2, w * 0.5 + 1.2, -d * 0.5 - 1.2, d * 0.5 + 1.2, bodyH, 2.4, Math.min(w, d) * 0.42, d * 0.48);
        const roofMesh = new THREE.Mesh(roofGeo, mats.chineseTileMat);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        ag.add(roofMesh);
        cameraOccluders.push(roofMesh);
        inst.addUnder('darkWoodBoxes', wMat, 0, bodyH - 0.12, 0, 0, 0, 0, w + 2.5, 0.28, d + 2.5);
      } else if (aux.style === 'pavilion') {
        // Open-sided courtyard entrance pavilion with stone plinth, perimeter colonnade & pitched hipped roof
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 2.3, d + 1.0), mats.stoneTrimMat);
        plinth.position.set(0, -0.95, 0);
        plinth.receiveShadow = true;
        ag.add(plinth);

        const eaveY = h - 1.4;
        // 8 perimeter dark-wood/steel columns (skip mid-edge columns where an attached corridor connects!)
        const colCoords = [
          [-w * 0.44, -d * 0.44], [0, -d * 0.44], [w * 0.44, -d * 0.44],
          [-w * 0.44, 0], [w * 0.44, 0],
          [-w * 0.44, d * 0.44], [0, d * 0.44], [w * 0.44, d * 0.44],
        ];
        const cosP = Math.cos(rotY), sinP = Math.sin(rotY);
        colCoords.forEach(([lx, lz]) => {
          if (aux.corridors && aux.corridors.length) {
            const wx = cx + lx * cosP + lz * sinP;
            const wz = cz - lx * sinP + lz * cosP;
            const blockedByCorridor = aux.corridors.some((cr) => (
              (cr.start && Math.hypot(wx - cr.start[0], wz - cr.start[1]) < 1.35) ||
              (cr.end && Math.hypot(wx - cr.end[0], wz - cr.end[1]) < 1.35)
            ));
            if (blockedByCorridor) return;
          }
          inst.addUnder('gardenColShafts', wMat, lx, eaveY * 0.5 + 0.1, lz, 0, 0, 0, 0.24, eaveY, 0.24);
          inst.addUnder('colBases', wMat, lx, 0.3, lz, 0, 0, 0, 0.30, 0.24, 0.30);
        });

        // Sleek central glazed kiosk core inside pavilion
        const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, eaveY - 0.2, d * 0.34), mats.gardenFacadeMat);
        core.position.set(0, (eaveY - 0.2) * 0.5 + 0.18, 0);
        core.castShadow = true;
        ag.add(core);
        cameraOccluders.push(core);

        // Overhanging pitched pavilion roof + dark timber cornice fascia
        const roofGeo = createHippedRoofGeometry(-w * 0.5 - 1.35, w * 0.5 + 1.35, -d * 0.5 - 1.35, d * 0.5 + 1.35, eaveY, 2.0, w * 0.46, d * 0.46);
        const roofMesh = new THREE.Mesh(roofGeo, mats.chineseTileMat);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        ag.add(roofMesh);
        cameraOccluders.push(roofMesh);
        inst.addUnder('darkWoodBoxes', wMat, 0, eaveY - 0.10, 0, 0, 0, 0, w + 2.8, 0.26, d + 2.8);

        // Attached open-sided covered Chinese garden gallery wings (长廊)
        (aux.corridors || []).forEach((cr) => {
          if (!cr.start || !cr.end) return;
          const dx = cr.end[0] - cr.start[0];
          const dz = cr.end[1] - cr.start[1];
          const len = Math.hypot(dx, dz);
          if (len < 1.5) return;
          const cw = cr.width || 4.2;
          const cEaveY = cr.eaveY || 3.9;
          const cRidgeH = cr.ridgeH || 1.25;
          const ccx = (cr.start[0] + cr.end[0]) * 0.5;
          const ccz = (cr.start[1] + cr.end[1]) * 0.5;
          const cRotY = -Math.atan2(dz, dx);
          const cBaseY = getDem(ccx, ccz);
          const cMat = makeTransformMatrix(ccx, cBaseY, ccz, cRotY);

          const cg = new THREE.Group();
          cg.name = 'aux-corridor-' + (cr.id || 'wing');
          cg.position.set(ccx, cBaseY, ccz);
          cg.rotation.y = cRotY;

          // Terrain-draped walkable granite gallery deck (top flush at getDem + 0.08, matching collision 1:1)
          const cosC = Math.cos(cRotY), sinC = Math.sin(cRotY);
          const segX = Math.max(4, Math.ceil((len + 0.4) / 1.5));
          const segZ = Math.max(2, Math.ceil((cw + 0.4) / 1.5));
          const deckGeo = new THREE.BoxGeometry(len + 0.4, 1.56, cw + 0.4, segX, 1, segZ);
          const dPos = deckGeo.attributes.position;
          for (let vi = 0; vi < dPos.count; vi++) {
            const dlx = dPos.getX(vi);
            const dly = dPos.getY(vi);
            const dlz = dPos.getZ(vi);
            const dwx = ccx + dlx * cosC + dlz * sinC;
            const dwz = ccz - dlx * sinC + dlz * cosC;
            const localGround = getDem(dwx, dwz) - cBaseY;
            dPos.setY(vi, dly > 0 ? localGround + 0.08 : localGround - 1.48);
          }
          deckGeo.computeVertexNormals();
          const deck = new THREE.Mesh(deckGeo, mats.stoneTrimMat);
          deck.receiveShadow = true;
          cg.add(deck);

          // Paired colonnade pillars along both gallery edges (open walkable central promenade)
          const bays = Math.max(2, Math.round(len / (cr.baySpacing || 3.4)));
          const colLat = cw * 0.43;
          for (let bi = 0; bi <= bays; bi++) {
            const lx = -len * 0.5 + (bi / bays) * len;
            for (const side of [-1, 1]) {
              const lz = side * colLat;
              const cwx = ccx + lx * cosC + lz * sinC;
              const cwz = ccz - lx * sinC + lz * cosC;
              const colDeckY = getDem(cwx, cwz) - cBaseY + 0.08;
              const shaftH = Math.max(1.2, cEaveY - colDeckY);
              inst.addUnder('gardenColShafts', cMat, lx, colDeckY + shaftH * 0.5, lz, 0, 0, 0, 0.19, shaftH, 0.19);
              inst.addUnder('colBases', cMat, lx, colDeckY + 0.10, lz, 0, 0, 0, 0.25, 0.20, 0.25);
            }
            // Transverse timber tie-beam spanning gallery width
            inst.addUnder('darkWoodBoxes', cMat, lx, cEaveY - 0.14, 0, 0, 0, 0, 0.20, 0.22, cw + 0.35);
          }

          // Longitudinal wood eaves beams along both sides
          for (const side of [-1, 1]) {
            inst.addUnder('darkWoodBoxes', cMat, 0, cEaveY - 0.14, side * colLat, 0, 0, 0, len + 0.9, 0.24, 0.22);
          }

          // Continuous pitched Chinese tiled corridor roof with overhanging eaves
          const ovX = 0.55;
          const ovZ = 0.85;
          const cRoofGeo = createHippedRoofGeometry(
            -len * 0.5 - ovX, len * 0.5 + ovX,
            -cw * 0.5 - ovZ, cw * 0.5 + ovZ,
            cEaveY, cRidgeH,
            Math.min(len * 0.25, cw * 0.48), cw * 0.5 + ovZ - 0.12
          );
          const cRoof = new THREE.Mesh(cRoofGeo, mats.chineseTileMat);
          cRoof.castShadow = true;
          cRoof.receiveShadow = true;
          cg.add(cRoof);
          cameraOccluders.push(cRoof);
          root.add(cg);
        });
      } else if (aux.style === 'substation-4bay') {
        // 4-bay bright white architectural utility/substation building with 4 distinct pitched roof bays & louvers
        const bays = aux.bays || 4;
        const wallH = h - 1.8;
        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, wallH + 2.2, d), mats.whiteUtilMat);
        mainBody.position.set(0, (wallH - 2.2) * 0.5, 0);
        mainBody.castShadow = true;
        mainBody.receiveShadow = true;
        ag.add(mainBody);
        cameraOccluders.push(mainBody);

        // Perimeter stone plinth & dark parapet trim
        inst.addUnder('stoneBoxesShadow', wMat, 0, 0.35, 0, 0, 0, 0, w + 0.6, 0.9, d + 0.6);
        inst.addUnder('darkMetalBoxesNoShadow', wMat, 0, wallH + 0.1, 0, 0, 0, 0, w + 0.4, 0.22, d + 0.4);

        // 4 distinct white pitched gable/hipped roof bays spanning along the depth
        const bayD = d / bays;
        for (let i = 0; i < bays; i++) {
          const z0 = -d * 0.5 + i * bayD + 0.25;
          const z1 = -d * 0.5 + (i + 1) * bayD - 0.25;
          const bGeo = createHippedRoofGeometry(-w * 0.5 + 0.2, w * 0.5 - 0.2, z0, z1, wallH + 0.12, 1.85, 1.2, bayD * 0.44);
          const bMesh = new THREE.Mesh(bGeo, mats.whiteRoofMat);
          bMesh.castShadow = true;
          bMesh.receiveShadow = true;
          ag.add(bMesh);
          cameraOccluders.push(bMesh);

          // Industrial aluminum ventilation louvers on both long facades per bay
          const bz = (z0 + z1) * 0.5;
          const louverL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, bayD * 0.58), mats.louverMat);
          louverL.position.set(-w * 0.5 - 0.04, wallH * 0.62, bz);
          ag.add(louverL);
          const louverR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, bayD * 0.58), mats.louverMat);
          louverR.position.set(w * 0.5 + 0.04, wallH * 0.62, bz);
          ag.add(louverR);
          // Steel double service door on east/west bay base
          inst.addUnder('darkMetalBoxesNoShadow', wMat, -w * 0.5 - 0.06, 1.45, bz, 0, 0, 0, 0.16, 2.6, 2.4);
        }
      } else if (aux.style === 'utility-box') {
        // Clean white architectural utility building with louvers, parapet & rooftop vents
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h + 2.2, d), mats.whiteUtilMat);
        body.position.set(0, (h - 2.2) * 0.5, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        ag.add(body);
        cameraOccluders.push(body);

        // Crisp dark parapet cap & horizontal reveal band
        inst.addUnder('darkMetalBoxesNoShadow', wMat, 0, h + 0.14, 0, 0, 0, 0, w + 0.36, 0.26, d + 0.36);
        inst.addUnder('stoneBoxesNoShadow', wMat, 0, h * 0.55, 0, 0, 0, 0, w + 0.18, 0.22, d + 0.18);

        // Louvered vents along long sides & rooftop exhaust hoods
        const louvCount = Math.max(2, Math.round(d / 8));
        for (let i = 0; i < louvCount; i++) {
          const lz = -d * 0.5 + ((i + 0.5) / louvCount) * d;
          [-1, 1].forEach((side) => {
            const lv = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 4.2), mats.louverMat);
            lv.position.set(side * (w * 0.5 + 0.03), h * 0.68, lz);
            ag.add(lv);
          });
          inst.addUnder('roofEquipBoxes', wMat, 0, h + 0.72, lz, 0, 0, 0, 2.4, 1.1, 2.6);
        }
      } else if (aux.style === 'chiller-yard') {
        // J-zone Industrial Chiller / Cooling Tower Array: louvered acoustic screen + cooling towers + fan grilles + pipes
        const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 2.2, d + 0.6), mats.stoneTrimMat);
        pad.position.set(0, -0.98, 0);
        pad.receiveShadow = true;
        ag.add(pad);

        // Perimeter louvered acoustic screen wall (height 3.4m)
        const wallH = 3.4;
        const wallThick = 0.26;
        const wNorth = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, wallThick), mats.louverMat);
        wNorth.position.set(0, wallH * 0.5 + 0.12, -d * 0.5);
        wNorth.castShadow = true;
        ag.add(wNorth);
        const wSouth = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, wallThick), mats.louverMat);
        wSouth.position.set(0, wallH * 0.5 + 0.12, d * 0.5);
        wSouth.castShadow = true;
        ag.add(wSouth);
        const wWest = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, d), mats.louverMat);
        wWest.position.set(-w * 0.5, wallH * 0.5 + 0.12, 0);
        wWest.castShadow = true;
        ag.add(wWest);
        const wEast = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, d), mats.louverMat);
        wEast.position.set(w * 0.5, wallH * 0.5 + 0.12, 0);
        wEast.castShadow = true;
        ag.add(wEast);
        cameraOccluders.push(wNorth, wSouth, wWest, wEast);

        // Top frame rail on screen wall
        inst.addUnder('darkMetalBoxesNoShadow', wMat, 0, wallH + 0.18, -d * 0.5, 0, 0, 0, w + 0.2, 0.18, 0.34);
        inst.addUnder('darkMetalBoxesNoShadow', wMat, 0, wallH + 0.18, d * 0.5, 0, 0, 0, w + 0.2, 0.18, 0.34);
        inst.addUnder('darkMetalBoxesNoShadow', wMat, -w * 0.5, wallH + 0.18, 0, 0, 0, 0, 0.34, 0.18, d + 0.2);
        inst.addUnder('darkMetalBoxesNoShadow', wMat, w * 0.5, wallH + 0.18, 0, 0, 0, 0, 0.34, 0.18, d + 0.2);

        // Cooling tower array arranged in neat 2-row grid
        const units = aux.units || 6;
        const alongX = w >= d;
        const cols = alongX ? Math.ceil(units / 2) : 2;
        const rows = alongX ? 2 : Math.ceil(units / 2);
        const cellW = (w - 3.6) / cols;
        const cellD = (d - 3.6) / rows;
        const unitW = Math.min(cellW * 0.78, 5.4);
        const unitD = Math.min(cellD * 0.78, 5.4);
        const unitH = Math.max(3.6, h - 1.1);
        const fanRad = Math.min(unitW, unitD) * 0.36;

        let placed = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (placed >= units) break;
            placed++;
            const ux = -w * 0.5 + 1.8 + (c + 0.5) * cellW;
            const uz = -d * 0.5 + 1.8 + (r + 0.5) * cellD;

            // Cooling tower metal casing
            inst.addUnder('roofEquipBoxes', wMat, ux, unitH * 0.5 + 0.15, uz, 0, 0, 0, unitW, unitH, unitD);
            // Cylindrical fan cowl shroud atop cooling tower
            inst.addUnder('planterCyls', wMat, ux, unitH + 0.65, uz, 0, 0, 0, fanRad, 1.05, fanRad);
            // Dark recessed fan well & cross fan-blade grille bars inside cowl
            inst.addUnder('darkMetalCyls', wMat, ux, unitH + 0.92, uz, 0, 0, 0, fanRad * 0.86, 0.35, fanRad * 0.86);
            inst.addUnder('chromeBoxes', wMat, ux, unitH + 1.14, uz, 0, 0, 0, fanRad * 1.75, 0.06, 0.14);
            inst.addUnder('chromeBoxes', wMat, ux, unitH + 1.14, uz, 0, Math.PI * 0.5, 0, fanRad * 1.75, 0.06, 0.14);
          }
        }
        // Chilled-water header pipes running down the central service aisle
        if (alongX) {
          inst.addUnder('chromeCyls', wMat, 0, 2.2, -0.45, 0, 0, Math.PI * 0.5, 0.16, w - 2.4, 0.16);
          inst.addUnder('chromeCyls', wMat, 0, 2.2, 0.45, 0, 0, Math.PI * 0.5, 0.16, w - 2.4, 0.16);
        } else {
          inst.addUnder('chromeCyls', wMat, -0.45, 2.2, 0, Math.PI * 0.5, 0, 0, 0.16, d - 2.4, 0.16);
          inst.addUnder('chromeCyls', wMat, 0.45, 2.2, 0, Math.PI * 0.5, 0, 0, 0.16, d - 2.4, 0.16);
        }
      }

      root.add(ag);
    });
  }

  /* Compute best outward facade point for mounting building nameplate sign */
  function findSignMount(poly, targetX, targetZ) {
    let bestScore = -Infinity;
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      // For CCW poly in (x, z), outward normal is (dz, -dx) / len
      const nx = dz / len;
      const nz = -dx / len;
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[1] + b[1]) * 0.5;
      const tx = targetX - mx;
      const tz = targetZ - mz;
      const dist = Math.hypot(tx, tz) || 1;
      const facing = (nx * tx + nz * tz) / dist;
      const score = facing * 2.2 + Math.min(len, 60) * 0.025 - dist * 0.004;
      if (score > bestScore) {
        bestScore = score;
        best = { x: mx + nx * 0.32, z: mz + nz * 0.32, nx, nz, rotY: Math.atan2(nx, nz) };
      }
    }
    return best;
  }

  function buildCampusArchitecture(scene, data, textures, collision) {
    const root = new THREE.Group();
    root.name = 'campus-architecture';
    const getDem = (x, z) => (collision && collision.getDemHeight ? collision.getDemHeight(x, z) : 0);
    const inst = createInstanceCollector();
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Shared materials (keep refs to update night emissive intensity & seasonal tints smoothly)
    const facadeMats = [];
    const lobbyMats = [];
    const signMats = [];
    const cameraOccluders = []; // Upper building shells + recessed lobbies for 3P camera raycast

    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc9c6be,
      roughness: 0.72,
      metalness: 0.08,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x3b444d,
      roughness: 0.42,
      metalness: 0.65,
    });
    const columnMat = new THREE.MeshStandardMaterial({
      color: 0xd5d2ca,
      roughness: 0.68,
      metalness: 0.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x8f9296,
      roughness: 0.92,
      metalness: 0.04,
    });
    const roofEquipMat = new THREE.MeshStandardMaterial({
      color: 0xb7b9bc,
      roughness: 0.75,
      metalness: 0.25,
    });
    const skylightMat = new THREE.MeshStandardMaterial({
      color: 0x6f9ab5,
      roughness: 0.15,
      metalness: 0.45,
      transparent: true,
      opacity: 0.76,
    });
    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ec4dc,
      roughness: 0.08,
      metalness: 0.2,
      transmission: 0.25,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.4,
    });

    const doorGlowList = [];
    const seasonHooks = [];

    // Shared door interior glow backdrops (2 shared materials instead of 39 per-door clones!)
    const officeDoorBackMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ea,
      emissive: new THREE.Color(0xffe0ad),
      emissiveIntensity: 0.25,
      roughness: 0.7,
    });
    const amenityDoorBackMat = new THREE.MeshStandardMaterial({
      color: 0xe8d9c4,
      emissive: new THREE.Color(0xffcb82),
      emissiveIntensity: 0.25,
      roughness: 0.7,
    });
    const stepLightMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b0,
      emissive: new THREE.Color(0xffc970),
      emissiveIntensity: 0.15,
    });
    const warmBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: new THREE.Color(0xffca72),
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    doorGlowList.push(officeDoorBackMat, amenityDoorBackMat, stepLightMat, warmBulbMat);

    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4f3622, roughness: 0.78 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.35, metalness: 0.08 });
    const parasolMat = new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.85, side: THREE.DoubleSide });

    // Procedural architectural materials for new satellite-aligned features (100% offline CanvasTextures)
    const solarPanelTex = createSolarPanelTexture();
    const solarPanelMat = new THREE.MeshStandardMaterial({
      map: solarPanelTex,
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.55,
      envMapIntensity: 1.45,
    });
    const metalRoofTex = createMetalSeamRoofTexture();
    const metalRoofMat = new THREE.MeshStandardMaterial({
      map: metalRoofTex,
      color: 0xc8cfd6,
      roughness: 0.48,
      metalness: 0.42,
    });
    const chineseTileTex = createChineseTileRoofTexture();
    const chineseTileMat = new THREE.MeshStandardMaterial({
      map: chineseTileTex,
      color: 0xcfd4da,
      roughness: 0.78,
      metalness: 0.14,
    });
    const gardenFacadePack = createGardenFacadeTextures();
    const gardenFacadeMat = new THREE.MeshStandardMaterial({
      map: gardenFacadePack.map,
      emissive: new THREE.Color(0xffe1ad),
      emissiveMap: gardenFacadePack.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.74,
      metalness: 0.12,
    });
    facadeMats.push(gardenFacadeMat);

    const garageGlassTex = createGarageGlassTexture();
    const garageGlassMat = new THREE.MeshPhysicalMaterial({
      map: garageGlassTex,
      color: 0x7ad0de,
      roughness: 0.12,
      metalness: 0.18,
      transmission: 0.22,
      transparent: true,
      opacity: 0.66,
      side: THREE.DoubleSide,
      envMapIntensity: 1.4,
    });
    const darkRampMat = new THREE.MeshStandardMaterial({
      color: 0x262b31,
      roughness: 0.92,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -4,
    });
    const louverTex = createLouverTexture();
    const louverMat = new THREE.MeshStandardMaterial({
      map: louverTex,
      color: 0xd0d4d8,
      roughness: 0.58,
      metalness: 0.36,
    });
    const whiteUtilMat = new THREE.MeshStandardMaterial({
      color: 0xeaeae6,
      roughness: 0.76,
      metalness: 0.06,
    });
    const whiteRoofMat = new THREE.MeshStandardMaterial({
      color: 0xe3e5e8,
      roughness: 0.84,
      metalness: 0.08,
    });
    const atriumGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe6dcc9,
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.18,
      roughness: 0.65,
    });
    doorGlowList.push(atriumGlowMat);

    const archMats = {
      solarPanelTex,
      solarPanelMat,
      metalRoofMat,
      chineseTileMat,
      gardenFacadeMat,
      garageGlassMat,
      darkRampMat,
      louverMat,
      whiteUtilMat,
      whiteRoofMat,
      atriumGlowMat,
      skylightMat,
      stoneTrimMat,
      darkMetalMat,
      darkWoodMat,
      roofMat,
    };

    const sharedDoorMats = {
      darkMetal: darkMetalMat,
      stoneTrim: stoneTrimMat,
      darkWood: darkWoodMat,
      atriumGlowMat,
      chrome: new THREE.MeshStandardMaterial({ color: 0xe2e6ea, roughness: 0.22, metalness: 0.88, envMapIntensity: 1.4 }),
      doorGlass: new THREE.MeshPhysicalMaterial({
        color: 0x7da8c2,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.56,
        envMapIntensity: 1.5,
      }),
      doorMat: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.92 }),
      hedge: new THREE.MeshStandardMaterial({ color: 0x396230, roughness: 0.9 }),
      granite: new THREE.MeshStandardMaterial({ map: textures.plaza, color: 0xd4d0c7, roughness: 0.84 }),
      railGlass: new THREE.MeshPhysicalMaterial({
        color: 0x9ec4dc,
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.45,
        envMapIntensity: 1.4,
      }),
      canopyGlass: canopyGlassMat,
      lobbyGlowList: doorGlowList,
      seasonHooks,
    };

    // Real OSM road-facing primary + secondary entrance edge indices per building
    const REAL_ENTRANCES = {
      Q11:    [{ edge: 5, t: 0.5, main: true }, { edge: 1, t: 0.5, main: false }],
      Q10:    [{ edge: 5, t: 0.5, main: true }, { edge: 3, t: 0.5, main: false }],
      Q14:    [{ edge: 0, t: 0.5, main: true }, { edge: 2, t: 0.5, main: false }],
      Q15:    [{ edge: 2, t: 0.5, main: true }, { edge: 3, t: 0.5, main: false }],
      Q16:    [{ edge: 1, t: 0.5, main: true }, { edge: 0, t: 0.5, main: false }],
      Q19:    [{ edge: 1, t: 0.5, main: true }, { edge: 4, t: 0.5, main: false }],
      Q20:    [{ edge: 5, t: 0.5, main: true }, { edge: 2, t: 0.5, main: false }],
      Q22:    [{ edge: 1, t: 0.5, main: true }, { edge: 4, t: 0.5, main: false }],
      Q21:    [{ edge: 4, t: 0.5, main: true }, { edge: 5, t: 0.5, main: false }],
      'SE-A': [{ edge: 7, t: 0.5, main: true }, { edge: 2, t: 0.5, main: false }],
      'SE-B': [{ edge: 15, t: 0.5, main: true }, { edge: 0, t: 0.5, main: false }],
      Q27:    [{ edge: 4, t: 0.5, main: true }, { edge: 13, t: 0.5, main: false }],
      // K-zone buildings & north garden reception complex
      'K-EXH':    [{ edge: 17, t: 0.5, main: true }, { edge: 14, t: 0.5, main: false }],
      'K-RD':     [{ edge: 5, t: 0.5, main: true }, { edge: 4, t: 0.5, main: false }],
      'K-N-MAIN': [{ edge: 8, t: 0.5, main: true }, { edge: 2, t: 0.5, main: false }],
      'K-N-WEST': [{ edge: 2, t: 0.5, main: true }],
      'K-N-EAST': [{ edge: 3, t: 0.5, main: true }],
      // J-zone buildings (solid West/East walls on hollow buildings; South edge used for upper sign)
      Q5:      [{ edge: 6, t: 0.5, main: true, signEdge: 3 }, { edge: 2, t: 0.5, main: false }],
      Q6:      [{ edge: 6, t: 0.5, main: true, signEdge: 3 }, { edge: 2, t: 0.5, main: false }],
      Q7:      [{ edge: 2, t: 0.5, main: true, signEdge: 5 }, { edge: 6, t: 0.5, main: false }],
      Q9:      [{ edge: 0, t: 0.32, main: true, signEdge: 1 }, { edge: 2, t: 0.5, main: false }],
      'J-AUX': [{ edge: 1, t: 0.5, main: true }],
    };

    function cloneFacadeMat(texPack, isAmenity, repeatU, repeatV) {
      const m = texPack.map.clone();
      m.needsUpdate = true;
      m.repeat.set(repeatU, repeatV);
      const em = texPack.emissiveMap.clone();
      em.needsUpdate = true;
      em.repeat.set(repeatU, repeatV);
      const rm = texPack.roughnessMap.clone();
      rm.needsUpdate = true;
      rm.repeat.set(repeatU, repeatV);

      const mat = new THREE.MeshStandardMaterial({
        map: m,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: em,
        emissiveIntensity: 0.0,
        roughnessMap: rm,
        roughness: 0.68,
        metalness: isAmenity ? 0.36 : 0.42,
        envMapIntensity: 1.35,
      });
      facadeMats.push(mat);
      return mat;
    }

    const officeLobbyMat = new THREE.MeshStandardMaterial({
      map: textures.officeLobby.map.clone(),
      emissive: new THREE.Color(0xffdfa6),
      emissiveMap: textures.officeLobby.emissiveMap.clone(),
      emissiveIntensity: 0.08,
      roughness: 0.12,
      metalness: 0.52,
      envMapIntensity: 1.45,
    });
    officeLobbyMat.map.repeat.set(0.14, 0.23);
    officeLobbyMat.map.needsUpdate = true;
    officeLobbyMat.emissiveMap.repeat.set(0.14, 0.23);
    officeLobbyMat.emissiveMap.needsUpdate = true;
    lobbyMats.push(officeLobbyMat);

    const amenityLobbyMat = new THREE.MeshStandardMaterial({
      map: textures.amenityLobby.map.clone(),
      emissive: new THREE.Color(0xffd28d),
      emissiveMap: textures.amenityLobby.emissiveMap.clone(),
      emissiveIntensity: 0.16,
      roughness: 0.1,
      metalness: 0.45,
      envMapIntensity: 1.5,
    });
    amenityLobbyMat.map.repeat.set(0.13, 0.22);
    amenityLobbyMat.map.needsUpdate = true;
    amenityLobbyMat.emissiveMap.repeat.set(0.13, 0.22);
    amenityLobbyMat.emissiveMap.needsUpdate = true;
    lobbyMats.push(amenityLobbyMat);

    // Shared seasonal materials for plazas, building aprons & courtyards
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x8f6644, roughness: 0.8 });
    const planterMat = new THREE.MeshStandardMaterial({ color: 0xc2beb5, roughness: 0.82 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x4f7843, roughness: 0.92 });
    const plazaTex = textures.plaza.clone();
    plazaTex.repeat.set(1, 1);
    plazaTex.needsUpdate = true;
    const plazaSeasonalMat = new THREE.MeshStandardMaterial({
      map: plazaTex,
      color: 0xd4d0c7,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -0.6,
      polygonOffsetUnits: -1,
    });
    const apronOfficeMat = new THREE.MeshStandardMaterial({
      color: 0xc9c5bc,
      roughness: 0.85,
      metalness: 0.02,
    });
    const apronExhMat = new THREE.MeshStandardMaterial({
      color: 0xd2d0ca,
      roughness: 0.85,
      metalness: 0.02,
    });

    // Helper: compute building base elevation using collision single source of truth (or identical fallback)
    function computeFallbackBuildingBaseY(b) {
      if (b.id === 'Q13') return 0;
      const centerDem = getDem(b.center[0], b.center[1]);
      let maxFootprintDem = centerDem;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let ci = 0; ci < b.polygon.length; ci++) {
        const p = b.polygon[ci];
        const ch = getDem(p[0], p[1]);
        if (ch > maxFootprintDem) maxFootprintDem = ch;
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
      }
      if (collision && collision.pointInPolygon) {
        for (let gx = minX; gx <= maxX; gx += 2) {
          for (let gz = minZ; gz <= maxZ; gz += 2) {
            if (collision.pointInPolygon(gx, gz, b.polygon)) {
              const gh = getDem(gx, gz);
              if (gh > maxFootprintDem) maxFootprintDem = gh;
            }
          }
        }
      }
      let baseY = Math.max(centerDem, maxFootprintDem - 0.10);
      const hasHoles = !!(b.holes && b.holes.length);
      if (hasHoles || b.type === 'exhibition') {
        baseY = Math.max(baseY, Math.min(centerDem + 0.45, maxFootprintDem + 0.06));
      }
      return baseY;
    }

    // Merged BufferGeometry queues for static architectural surfaces
    const officeApronGeos = [];
    const exhApronGeos = [];
    const plazaPadGeos = [];

    // ---------------------------------------------------------
    // 1. Core Huawei Campus Buildings (Q / K / J OSM footprints)
    // ---------------------------------------------------------
    const focusX = -15;
    const focusZ = -35;
    const buildingBaseYById = Object.create(null);

    data.buildings.forEach((b, idx) => {
      const group = new THREE.Group();
      group.name = 'building-' + b.id;

      const isGarden = b.roofStyle === 'pitched-chinese' || b.type === 'garden-hall' || b.type === 'garden-pavilion';
      const isAmenity = b.type === 'amenity' || isGarden;
      const isExhibition = b.type === 'exhibition';
      const hasHoles = !!(b.holes && b.holes.length);

      // Seat each building solidly on the DEM using collision.getBuildingBaseY single source of truth
      const bBaseY = (collision && typeof collision.getBuildingBaseY === 'function')
        ? collision.getBuildingBaseY(b)
        : computeFallbackBuildingBaseY(b);
      buildingBaseYById[b.id] = bBaseY;
      group.position.y = bBaseY;

      const clearH = b.groundClearHeight || 4.4;
      const totalH = b.height;
      const upperH = Math.max(4.6, totalH - clearH);
      let sideMat;
      if (isGarden) {
        const gm = gardenFacadePack.map.clone();
        gm.needsUpdate = true;
        gm.repeat.set(1 / 14, 1 / 7.8);
        const gem = gardenFacadePack.emissiveMap.clone();
        gem.needsUpdate = true;
        gem.repeat.set(1 / 14, 1 / 7.8);
        sideMat = new THREE.MeshStandardMaterial({
          map: gm,
          emissive: new THREE.Color(0xffe1ad),
          emissiveMap: gem,
          emissiveIntensity: 0.0,
          roughness: 0.74,
          metalness: 0.12,
        });
        facadeMats.push(sideMat);
      } else {
        const texPack = isExhibition && textures.exhibitionFacade
          ? textures.exhibitionFacade
          : (isAmenity
            ? textures.amenityFacade
            : (idx % 2 === 0 ? textures.officeFacade : textures.officeFacadeAlt));

        // ExtrudeGeometry uses world meters directly as side UVs -> scale repeats to realistic bay & floor sizes!
        sideMat = cloneFacadeMat(
          texPack,
          isAmenity,
          isExhibition ? 1 / 28 : (isAmenity ? 1 / 22 : 1 / 26),
          isExhibition ? 1 / 12.8 : (isAmenity ? 1 / 9.2 : 1 / 13.6)
        );
      }

      // A. Ground-floor recessed lobby core (deepened to -4.4m on non-Q13; stops 3cm below clearH to prevent z-fighting with upper soffit!)
      const lobbyBaseY = b.id === 'Q13' ? -2.2 : -4.4;
      const coreList = (b.corePolygons && b.corePolygons.length) ? b.corePolygons : [b.corePolygon];
      coreList.forEach((cp) => {
        if (!cp || cp.length < 3) return;
        const lobbyGeo = createExtrudedPrism(cp, lobbyBaseY, (clearH - 0.03) - lobbyBaseY, false);
        const lobbyMesh = new THREE.Mesh(lobbyGeo, [roofMat, isAmenity ? amenityLobbyMat : officeLobbyMat]);
        lobbyMesh.castShadow = true;
        lobbyMesh.receiveShadow = true;
        group.add(lobbyMesh);
        cameraOccluders.push(lobbyMesh);
      });

      // B. Raised ground plaza plinth under colonnade & inner courtyards (extends down -4.2m, top flush at local y = 0.14!)
      if (b.id !== 'Q13') {
        const apronGeo = createExtrudedPrism(b.polygon, -4.2, 4.34, false);
        apronGeo.translate(0, bBaseY, 0);
        if (isExhibition) exhApronGeos.push(apronGeo);
        else officeApronGeos.push(apronGeo);
      }

      // C. Perimeter colonnade structural columns -> batched into global InstancedMeshes (warm timber for K-north garden halls!)
      const colRadius = isExhibition ? 0.46 : (isGarden ? 0.30 : (isAmenity ? 0.42 : 0.36));
      const colBucket = isGarden ? 'gardenColShafts' : 'colShafts';
      (b.columns || []).forEach((pt) => {
        const inSunken = b.id === 'Q13' && pt[0] < 13.2 && pt[1] > -78.2 && pt[1] < -21.2;
        const cH = inSunken ? clearH + 2.2 : clearH;
        const baseY = inSunken ? -2.2 : 0;
        inst.add(colBucket, pt[0], bBaseY + baseY + cH * 0.5, pt[1], 0, 0, 0, colRadius, cH, colRadius);
        inst.add('colBases', pt[0], bBaseY + baseY + 0.16, pt[1], 0, 0, 0, colRadius, 0.28, colRadius);
      });

      // D. Upper floors (full real OSM footprint with normalized inner courtyard holes for SE-A/Q5/Q6/Q7/Q9!)
      const upperGeo = createExtrudedPrism(b.polygon, clearH, upperH, false, b.holes);
      const upperMesh = new THREE.Mesh(upperGeo, [roofMat, sideMat]);
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      group.add(upperMesh);
      cameraOccluders.push(upperMesh);

      // E. Architectural horizontal trims, vertical sun-shading fins & parapet cornice -> InstancedMeshes!
      if (!isGarden) {
        const trimPolys = hasHoles ? [b.polygon].concat(b.holes) : [b.polygon];
        const numUpperLevels = Math.max(2, b.levels - 1);
        trimPolys.forEach((rawTp, tpIdx) => {
          const isHole = tpIdx > 0;
          // Normalize winding so outward normal (dz,-dx) always faces open air (outward for outer poly, inward for hole)
          const tpArea = signedAreaXZ(rawTp);
          const tp = (isHole ? tpArea > 0 : tpArea < 0) ? rawTp.slice().reverse() : rawTp;

          collectEdgeTrimInstances(inst, tp, bBaseY + clearH + 0.12, 0.42, 'stoneBoxesNoShadow', isExhibition ? 0.64 : 0.46);
          for (let lv = 1; lv < numUpperLevels; lv++) {
            const ly = clearH + (upperH / numUpperLevels) * lv;
            collectEdgeTrimInstances(inst, tp, bBaseY + ly, 0.24, 'stoneBoxesNoShadow', 0.32);
          }
          // Roof parapet wall (casts shadow) + thin dark metal coping (no shadow)
          collectEdgeTrimInstances(inst, tp, bBaseY + totalH + 0.45, 0.95, 'stoneBoxesShadow', isExhibition ? 0.72 : 0.58);
          collectEdgeTrimInstances(inst, tp, bBaseY + totalH + 0.94, 0.14, 'darkMetalBoxesNoShadow', isExhibition ? 0.84 : 0.68);

          // Vertical architectural stone/aluminum facade pilasters
          for (let i = 0; i < tp.length; i++) {
            const p1 = tp[i];
            const p2 = tp[(i + 1) % tp.length];
            const dx = p2[0] - p1[0], dz = p2[1] - p1[1];
            const len = Math.hypot(dx, dz);
            if (len < 6) continue;
            const nx = dz / len, nz = -dx / len;
            const finYaw = -Math.atan2(dz, dx);
            const step = isExhibition ? 7.0 : (isAmenity ? 6.2 : 5.4);
            const count = Math.floor(len / step);
            for (let k = 1; k < count; k++) {
              const t = k / count;
              inst.add(
                'fins',
                p1[0] + dx * t + nx * (isHole ? 0.18 : 0.2),
                bBaseY + clearH + upperH * 0.5,
                p1[1] + dz * t + nz * (isHole ? 0.18 : 0.2),
                0, finYaw, 0,
                1, upperH, 1
              );
            }
          }
        });
      } else {
        // Warm timber fascia & carved stone base trims for K-zone north garden buildings
        collectEdgeTrimInstances(inst, b.polygon, bBaseY + clearH - 0.12, 0.28, 'darkWoodBoxes', 0.36);
      }

      // F. Bespoke Rooftop Architecture OR generic mechanical penthouse & skylight details
      const hasCustomRoof = !!(b.hasSolarRoof || b.roofStyle === 'hip-pyramid-rotunda' || b.roofStyle === 'grid-skylight' || isGarden || b.id === 'Q27' || b.id === 'J-AUX');
      if (b.hasSolarRoof) {
        buildSEBRoofFeatures(group, b, bBaseY, inst, archMats, cameraOccluders);
      } else if (b.roofStyle === 'hip-pyramid-rotunda') {
        buildKEXHRoofFeatures(group, b, bBaseY, inst, archMats, cameraOccluders);
      } else if (isGarden) {
        buildGardenBuildingRoof(group, b, bBaseY, inst, archMats, cameraOccluders);
      } else if (b.roofStyle === 'grid-skylight') {
        buildQ9GridSkylight(group, b, bBaseY, inst, archMats, cameraOccluders);
      }

      if (!hasCustomRoof && collision && collision.pointInPolygon) {
        const isInsideSolidRoof = (x, z) => {
          if (!collision.pointInPolygon(x, z, b.polygon)) return false;
          if (b.holes) {
            for (let hi = 0; hi < b.holes.length; hi++) {
              if (collision.pointInPolygon(x, z, b.holes[hi])) return false;
            }
          }
          return true;
        };
        const roofBoundaryClearance = (x, z) => {
          let best = collision.distToPolygonEdges(x, z, b.polygon);
          if (b.holes) {
            for (let hi = 0; hi < b.holes.length; hi++) {
              const dh = collision.distToPolygonEdges(x, z, b.holes[hi]);
              if (dh < best) best = dh;
            }
          }
          return best;
        };
        let roofRotY = 0;
        let maxEdgeLen = 0;
        for (let ei = 0; ei < b.polygon.length; ei++) {
          const p1 = b.polygon[ei];
          const p2 = b.polygon[(ei + 1) % b.polygon.length];
          const edx = p2[0] - p1[0], edz = p2[1] - p1[1];
          const elen = Math.hypot(edx, edz);
          if (elen > maxEdgeLen) {
            maxEdgeLen = elen;
            roofRotY = -Math.atan2(edz, edx);
          }
        }
        const findSafeRoofSpot = (boxW, boxD, rotY, exclude) => {
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let pi = 0; pi < b.polygon.length; pi++) {
            const p = b.polygon[pi];
            if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
            if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
          }
          const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
          const hw = boxW * 0.5, hd = boxD * 0.5;
          const checks = [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd], [0, 0], [-hw, 0], [hw, 0], [0, -hd], [0, hd]];
          let bestSpot = null;
          let bestClear = -Infinity;
          for (let x = minX + 2.0; x <= maxX - 2.0; x += 3.0) {
            for (let z = minZ + 2.0; z <= maxZ - 2.0; z += 3.0) {
              if (!isInsideSolidRoof(x, z)) continue;
              if (exclude && Math.hypot(x - exclude.x, z - exclude.z) < exclude.minDist) continue;
              let minClr = Infinity;
              let ok = true;
              for (let k = 0; k < checks.length; k++) {
                const lx = checks[k][0], lz = checks[k][1];
                const wx = x + lx * cosR + lz * sinR;
                const wz = z - lx * sinR + lz * cosR;
                if (!isInsideSolidRoof(wx, wz)) { ok = false; break; }
                const c = roofBoundaryClearance(wx, wz);
                if (c < minClr) minClr = c;
              }
              if (ok && minClr >= 2.0 && minClr > bestClear) {
                bestClear = minClr;
                bestSpot = { x, z };
              }
            }
          }
          return bestSpot;
        };

        const mechW = isExhibition ? 18 : (isAmenity ? 11 : 9);
        const mechD = isExhibition ? 10 : (isAmenity ? 7 : 6);
        const mechSpot = findSafeRoofSpot(mechW, mechD, roofRotY, null);
        if (mechSpot) {
          inst.add('roofEquipBoxes', mechSpot.x, bBaseY + totalH + 1.1, mechSpot.z, 0, roofRotY, 0, mechW, 2.2, mechD);
        }

        if (!hasHoles) {
          const skyW = isExhibition ? 22 : 8.0;
          const skyD = isExhibition ? 10 : 4.8;
          const skySpot = findSafeRoofSpot(
            skyW,
            skyD,
            roofRotY,
            mechSpot ? { x: mechSpot.x, z: mechSpot.z, minDist: (mechW + skyW) * 0.55 } : null
          );
          if (skySpot) {
            const skyH = isExhibition ? 1.1 : 0.75;
            inst.add('skylightBoxes', skySpot.x, bBaseY + totalH + (isExhibition ? 0.55 : 0.38), skySpot.z, 0, roofRotY, 0, skyW, skyH, skyD);
          }
        }
      }

      // F2. Inner Courtyard Landscaping for J-zone hollow buildings (instanced planters, hedges, trees & benches)
      if (b.innerCourtyards && b.innerCourtyards.length) {
        b.innerCourtyards.forEach((ic) => {
          const cx = ic.center[0];
          const cz = ic.center[1];
          const cy = bBaseY + 0.14;
          const minDim = Math.min(ic.width || 12, ic.depth || 12);
          const pRad = Math.min(2.5, minDim * 0.15);

          inst.add('planterCyls', cx, cy + 0.26, cz, 0, 0, 0, pRad, 0.52, pRad);
          inst.add('hedgeCyls', cx, cy + 0.58, cz, 0, 0, 0, pRad - 0.2, 0.38, pRad - 0.2);

          // Ornamental courtyard centerpiece tree
          inst.add('woodCyls', cx, cy + 1.65, cz, 0, 0, 0, 0.15, 2.3, 0.15);
          const crownR = minDim > 18 ? 1.55 : 1.15;
          inst.add('hedgeSpheres', cx, cy + 3.1, cz, 0, 0, 0, crownR * 1.1, crownR * 0.85, crownR * 1.1);

          // Teak courtyard benches around planter
          const benchCount = minDim > 18 ? 4 : 2;
          const benchDist = pRad + 2.6;
          for (let k = 0; k < benchCount; k++) {
            const ang = (k * Math.PI * 2) / benchCount + Math.PI / 4;
            const bx = cx + Math.cos(ang) * benchDist;
            const bz = cz + Math.sin(ang) * benchDist;
            const rotY = -ang + Math.PI / 2;
            const bMat = makeTransformMatrix(bx, cy, bz, rotY);
            inst.addUnder('benchWoodBoxes', bMat, 0, 0.46, 0, 0, 0, 0, 2.2, 0.14, 0.6);
            inst.addUnder('darkMetalBoxesNoShadow', bMat, -0.82, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.5);
            inst.addUnder('darkMetalBoxesNoShadow', bMat, 0.82, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.5);
            if (collision && collision.addOrientedBox) {
              collision.addOrientedBox(bx, bz, 1.12, 0.34, rotY, 'bench', b.id + '_IC_BENCH_' + k);
            }
          }
        });
      }

      // F3. K-EXH Modern South Arrival Plaza (only emit legacy slab when data.plazas does not supply PLAZA_K_EXH_SOUTH)
      const hasDataKExhPlaza = !!(data.plazas && data.plazas.some((p) => p.id === 'PLAZA_K_EXH_SOUTH'));
      if (b.id === 'K-EXH' && !hasDataKExhPlaza) {
        const minX = -15, maxX = 99, minZ = -366, maxZ = -324;
        const sx = 24, sz = 10;
        const cols = sx + 1, rows = sz + 1;
        const pos = new Float32Array(cols * rows * 3);
        const uvs = new Float32Array(cols * rows * 2);
        const pIdx = [];
        for (let r = 0; r < rows; r++) {
          const wz = minZ + (maxZ - minZ) * (r / sz);
          for (let c = 0; c < cols; c++) {
            const wx = minX + (maxX - minX) * (c / sx);
            const k = r * cols + c;
            pos[k * 3] = wx;
            pos[k * 3 + 1] = getDem(wx, wz) + 0.045;
            pos[k * 3 + 2] = wz;
            uvs[k * 2] = wx / 6.5;
            uvs[k * 2 + 1] = wz / 6.5;
          }
        }
        for (let r = 0; r < sz; r++) {
          for (let c = 0; c < sx; c++) {
            const a = r * cols + c, b1 = a + 1, d1 = a + cols, e1 = d1 + 1;
            pIdx.push(a, d1, b1, b1, d1, e1);
          }
        }
        const kpGeo = new THREE.BufferGeometry();
        kpGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        kpGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        kpGeo.setIndex(pIdx);
        kpGeo.computeVertexNormals();
        plazaPadGeos.push(kpGeo);
      }

      // G. Crisp building nameplate sign facing plaza / road + Real directional glass entrance doors!
      const entSpecs = REAL_ENTRANCES[b.id];
      if (b.id === 'Q13') {
        buildQ13StairsAndTerrace(group, b, inst, unitBoxGeo, textures, sharedDoorMats, signMats, collision, data.creek && data.creek.cascade);
        const mount = findSignMount(b.polygon, focusX, focusZ);
        if (mount) {
          const stex = textures.createBuildingSignTexture('Q13', '综合楼 · B1滨水 / 1F正门', '#c7000b');
          const sMat = new THREE.MeshStandardMaterial({
            map: stex,
            emissive: new THREE.Color(0xffffff),
            emissiveMap: stex,
            emissiveIntensity: 0.08,
            roughness: 0.35,
            metalness: 0.2,
          });
          signMats.push(sMat);
          const sBoard = new THREE.Mesh(unitBoxGeo, [
            darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, sMat, darkMetalMat,
          ]);
          sBoard.position.set(mount.x, clearH + 1.85, mount.z);
          sBoard.rotation.y = mount.rotY;
          sBoard.scale.set(8.2, 2.6, 0.28);
          group.add(sBoard);
        }
      } else {
        // Mount real directional doors on each building's OSM road-facing & courtyard-facing ground core edges
        (entSpecs || []).forEach((es) => {
          const coreAnchor = getEdgeDoorAnchor(b.corePolygon, es.edge, es.t);
          const outerAnchor = getEdgeDoorAnchor(b.polygon, es.edge, es.t);
          const doorW = isExhibition && es.main
            ? 8.8
            : (es.main ? Math.min(6.4, Math.max(4.4, coreAnchor.len * 0.16)) : 4.2);
          const doorH = isExhibition && es.main ? 4.2 : 3.4;
          const doorX = coreAnchor.x + coreAnchor.nx * 0.16;
          const doorZ = coreAnchor.z + coreAnchor.nz * 0.16;
          const doorPots = es.main
            ? computeDoorPlanters(b, doorX, doorZ, coreAnchor.rotY, doorW, {
                potLz: 0.14,
                maxNegU: coreAnchor.len * (typeof es.t === 'number' ? es.t : 0.5) - 0.55,
                maxPosU: coreAnchor.len * (1 - (typeof es.t === 'number' ? es.t : 0.5)) - 0.55,
              })
            : [];
          collectDoorAssembly(inst, root, unitBoxGeo, [doorX, bBaseY + 0.14, doorZ], coreAnchor.rotY, {
            width: doorW,
            height: doorH,
            label: es.main ? (b.shortName + ' 主入口') : (b.shortName + ' 侧门'),
            subLabel: es.main ? (b.name + ' · MAIN ENTRANCE') : '庭院入口 · COURTYARD',
            isAmenity: isAmenity,
            planters: es.main,
            planterPositions: doorPots,
          }, textures, sharedDoorMats, signMats);
          registerDoorPlanters(collision, doorX, doorZ, coreAnchor.rotY, doorW, es.main, doorPots);

          // Cantilevered architectural glass canopy over main entrance aligned to real road direction!
          if (es.main) {
            const cDepth = isExhibition ? 6.4 : 3.2;
            const cx = outerAnchor.x + outerAnchor.nx * (cDepth * 0.48);
            const cy = bBaseY + clearH - 0.18;
            const cz = outerAnchor.z + outerAnchor.nz * (cDepth * 0.48);
            const cMat = makeTransformMatrix(cx, cy, cz, outerAnchor.rotY);
            inst.addUnder('darkMetalBoxesShadow', cMat, 0, 0, 0, 0, 0, 0, doorW + (isExhibition ? 6.4 : 3.2), isExhibition ? 0.28 : 0.16, cDepth);
            inst.addUnder('canopyGlassBoxes', cMat, 0, 0.05, 0, 0, 0, 0, doorW + (isExhibition ? 5.6 : 2.8), 0.06, cDepth - 0.4);
          }

          // Visible architectural granite entrance staircase connecting raised plinth to surrounding ground
          collectPlinthEntranceStair(inst, b, bBaseY, outerAnchor, doorW + (es.main ? 1.6 : 1.0), collision, getDem);
        });

        // Crisp upper facade building nameplate (understated bronze plaque for K-north garden hall; skip pavilions)
        const signEdgeIdx = entSpecs
          ? (typeof entSpecs[0].signEdge === 'number' ? entSpecs[0].signEdge : entSpecs[0].edge)
          : null;
        const mount = signEdgeIdx !== null
          ? getEdgeDoorAnchor(b.polygon, signEdgeIdx, entSpecs[0].t)
          : findSignMount(b.polygon, focusX, focusZ);
        if (mount && b.type !== 'garden-pavilion') {
          const sub = b.id === 'Q27'
            ? '研发综合楼 · 7F（1F 咖啡厅/图书馆）'
            : (isExhibition
              ? 'HUAWEI BEIJING EXHIBITION CENTER'
              : (isGarden
                ? 'K区北侧园林接待中心 · GARDEN RECEPTION'
                : (b.id === 'K-RD'
                  ? '研发办公楼 · 5F'
                  : (b.id === 'Q9'
                    ? 'J区综合楼 / 员工餐厅 · 3F'
                    : (hasHoles
                      ? (b.id === 'SE-A' ? '东南侧中庭研发楼 · ' + b.levels + 'F' : 'J区 8字形双中庭研发楼 · ' + b.levels + 'F')
                      : (b.id.startsWith('SE-') ? '研发办公楼 · ' + b.levels + 'F' : '研发办公楼 · ' + b.levels + 'F'))))));
          const stex = textures.createBuildingSignTexture(b.shortName, sub, isGarden ? '#7a5230' : '#c7000b');
          const sMat = new THREE.MeshStandardMaterial({
            map: stex,
            emissive: new THREE.Color(0xffffff),
            emissiveMap: stex,
            emissiveIntensity: 0.08,
            roughness: 0.35,
            metalness: 0.2,
          });
          signMats.push(sMat);
          const sW = isExhibition ? 10.2 : (isGarden ? 6.8 : 7.6);
          const sH = isExhibition ? 2.9 : (isGarden ? 1.85 : 2.5);
          const sBoard = new THREE.Mesh(unitBoxGeo, [
            darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, sMat, darkMetalMat,
          ]);
          sBoard.position.set(mount.x + mount.nx * 0.34, clearH + (isExhibition ? 2.1 : (isGarden ? 2.2 : 1.7)), mount.z + mount.nz * 0.34);
          sBoard.rotation.y = mount.rotY;
          sBoard.scale.set(sW, sH, 0.28);
          group.add(sBoard);
        }

        // Q27 7-story landmark specialty: 1F Cafe (outdoor seating) + 1F Glass Library + Rooftop Dome!
        if (b.id === 'Q27') {
          buildQ27CafeAndLibrary(group, b, bBaseY, inst, unitBoxGeo, textures, sharedDoorMats, signMats, collision);
        }
      }

      // H. Q13 sunken B1 lakeside wooden boardwalk (y = -2.2m, sits cleanly between north & south stairs!)
      if (b.id === 'Q13') {
        const SINK_Y = -2.2;
        const deckLen = 26.9;
        const deckCenterZ = -49.95;
        const deckGeo = new THREE.BoxGeometry(9.4, 0.14, deckLen);
        const deckMat = new THREE.MeshStandardMaterial({
          map: textures.wood,
          color: 0xd0bca6,
          roughness: 0.84,
          metalness: 0.04,
        });
        const deck = new THREE.Mesh(deckGeo, deckMat);
        deck.position.set(-3.8, SINK_Y + 0.07, deckCenterZ);
        deck.receiveShadow = true;
        deck.castShadow = true;
        group.add(deck);

        inst.add('stoneBoxesNoShadow', -3.8, SINK_Y + 0.07, -63.45, 0, 0, 0, 9.6, 0.14, 0.35);
        inst.add('stoneBoxesNoShadow', -3.8, SINK_Y + 0.07, -36.45, 0, 0, 0, 9.6, 0.14, 0.35);

        // Waterside slim steel balustrade posts & top rail (aligned 1:1 with SINK_RAIL_11: x=-8.35, z=-63.3..-37.1)
        for (let z = -63.2; z <= -37.15; z += 3.25) {
          inst.add('darkMetalCyls', -8.35, SINK_Y + 0.58, z, 0, 0, 0, 0.05, 1.0, 0.05);
        }
        inst.add('darkMetalBoxesNoShadow', -8.35, SINK_Y + 1.08, -50.2, 0, 0, 0, 0.09, 0.07, 26.2);
      }

      root.add(group);
    });

    // Emit merged building aprons (2 meshes total for all non-Q13 buildings, seasonally tinted!)
    const mergedOfficeAprons = mergeSingleMatGeometries(officeApronGeos);
    if (mergedOfficeAprons) {
      const m = new THREE.Mesh(mergedOfficeAprons, apronOfficeMat);
      m.name = 'building-aprons-office';
      m.receiveShadow = true;
      root.add(m);
    }
    const mergedExhAprons = mergeSingleMatGeometries(exhApronGeos);
    if (mergedExhAprons) {
      const m = new THREE.Mesh(mergedExhAprons, apronExhMat);
      m.name = 'building-apron-exhibition';
      m.receiveShadow = true;
      root.add(m);
    }

    // ---------------------------------------------------------
    // 1.5 Skybridges, Curved Glass Garage Canopies & Auxiliary Structures
    // ---------------------------------------------------------
    buildSkybridges(root, data, buildingBaseYById, getDem, inst, archMats, cameraOccluders);
    buildGarageCanopies(root, data, getDem, inst, archMats);
    buildAuxStructures(root, data, getDem, inst, archMats, cameraOccluders);

    // ---------------------------------------------------------
    // 2. Courtyard Plazas, Planters, Benches & Modern Sculpture
    // ---------------------------------------------------------
    (data.courtyards || []).forEach((ct, ci) => {
      const cy = getDem(ct.center[0], ct.center[1]);

      // DEM-draped circular paved courtyard floor disk (world coords -> merged into 1 seasonal plaza mesh!)
      const padRadius = ct.radius * 0.72;
      const rings = 4, segs = 28;
      const pPos = [ct.center[0], cy + 0.045, ct.center[1]];
      const pUvs = [ct.center[0] / 6.5, ct.center[1] / 6.5];
      const pIdx = [];
      for (let rg = 1; rg <= rings; rg++) {
        const rr = padRadius * (rg / rings);
        for (let s = 0; s < segs; s++) {
          const ang = (s / segs) * Math.PI * 2;
          const wx = ct.center[0] + Math.cos(ang) * rr;
          const wz = ct.center[1] + Math.sin(ang) * rr;
          const wy = getDem(wx, wz) + 0.045;
          pPos.push(wx, wy, wz);
          pUvs.push(wx / 6.5, wz / 6.5);
        }
      }
      for (let s = 0; s < segs; s++) {
        const sn = (s + 1) % segs;
        pIdx.push(0, 1 + sn, 1 + s);
      }
      for (let rg = 1; rg < rings; rg++) {
        const r0 = 1 + (rg - 1) * segs;
        const r1 = 1 + rg * segs;
        for (let s = 0; s < segs; s++) {
          const sn = (s + 1) % segs;
          pIdx.push(r0 + s, r0 + sn, r1 + s);
          pIdx.push(r0 + sn, r1 + sn, r1 + s);
        }
      }
      const padGeo = new THREE.BufferGeometry();
      padGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
      padGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUvs, 2));
      padGeo.setIndex(pIdx);
      padGeo.computeVertexNormals();
      plazaPadGeos.push(padGeo);

      // Central low planter ring with hedge
      inst.add('planterCyls', ct.center[0], cy + 0.28, ct.center[1], 0, 0, 0, 4.2, 0.55, 4.2);
      inst.add('hedgeCyls', ct.center[0], cy + 0.62, ct.center[1], 0, 0, 0, 3.8, 0.42, 3.8);

      if (ci === 2) {
        // Minimalist brushed steel campus sculpture on dark stone plinth (east wing courtyard only)
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 0.85, 20), darkMetalMat);
        plinth.position.set(ct.center[0], cy + 1.05, ct.center[1]);
        plinth.castShadow = true;
        root.add(plinth);
        const sc = new THREE.Mesh(new THREE.TorusKnotGeometry(0.92, 0.14, 72, 16), darkMetalMat);
        sc.position.set(ct.center[0], cy + 2.65, ct.center[1]);
        sc.castShadow = true;
        root.add(sc);
      }

      // 4 teak benches around the planter
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        const bx = ct.center[0] + Math.cos(ang) * 7.2;
        const bz = ct.center[1] + Math.sin(ang) * 7.2;
        const rotY = -ang + Math.PI / 2;
        const bMat = makeTransformMatrix(bx, cy, bz, rotY);
        inst.addUnder('benchWoodBoxes', bMat, 0, 0.46, 0, 0, 0, 0, 2.4, 0.14, 0.62);
        inst.addUnder('darkMetalBoxesNoShadow', bMat, -0.9, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.52);
        inst.addUnder('darkMetalBoxesNoShadow', bMat, 0.9, 0.22, 0, 0, 0, 0, 0.14, 0.42, 0.52);
        if (collision && collision.addOrientedBox) {
          collision.addOrientedBox(bx, bz, 1.22, 0.35, rotY, 'bench', 'CT_BENCH_' + ci + '_' + k);
        }
      }
    });

    // Emit 1 merged seasonal plaza mesh (K-EXH South Arrival Plaza + all 5 courtyard disks)
    const mergedPlazas = mergeSingleMatGeometries(plazaPadGeos);
    if (mergedPlazas) {
      const plazaMesh = new THREE.Mesh(mergedPlazas, plazaSeasonalMat);
      plazaMesh.name = 'seasonal-plaza-pads';
      plazaMesh.receiveShadow = true;
      root.add(plazaMesh);
    }

    // ---------------------------------------------------------
    // 3. Context Buildings (39 neighboring urban buildings merged into 1 multi-group mesh!)
    // ---------------------------------------------------------
    const ctxSideMat = new THREE.MeshStandardMaterial({
      color: 0xc2c6cc,
      roughness: 0.85,
      metalness: 0.08,
    });
    const ctxRoofMat = new THREE.MeshStandardMaterial({
      color: 0x9ca1a8,
      roughness: 0.92,
    });
    const ctxGeos = [];
    (data.contextBuildings || []).forEach((cb) => {
      const cby = getDem(cb.center[0], cb.center[1]);
      ctxGeos.push(createExtrudedPrism(cb.polygon, cby - 2.5, cb.height + 2.5, false));
    });
    const mergedCtxGeo = mergeMultiGroupGeometries(ctxGeos, 2);
    if (mergedCtxGeo) {
      const ctxMesh = new THREE.Mesh(mergedCtxGeo, [ctxRoofMat, ctxSideMat]);
      ctxMesh.name = 'context-buildings-merged';
      ctxMesh.castShadow = false;
      ctxMesh.receiveShadow = true;
      root.add(ctxMesh);
    }

    // ---------------------------------------------------------
    // 4. Modern Campus Entrance Gates
    // ---------------------------------------------------------
    const huaweiRedMat = new THREE.MeshStandardMaterial({
      color: 0xc7000b,
      roughness: 0.35,
      metalness: 0.2,
    });
    const gateSignSpecs = {
      GATE_NORTH: ['华为北京研究所 · M区', 'HUAWEI BEIJING RESEARCH INSTITUTE · ZONE M'],
      GATE_WEST: ['华为北京研究所 · 西门', 'WEST GATE · ZONE M'],
      GATE_K_SOUTH: ['华为北京会展中心 · K区', 'HUAWEI BEIJING EXHIBITION CENTER'],
      GATE_K_NORTH: ['华为北京研究所 · K区北门', 'NORTH GATE · ZONE K'],
      GATE_J_NORTH: ['华为北京研究所 · J区', 'HUAWEI BEIJING RESEARCH INSTITUTE · ZONE J'],
    };
    (data.gates || []).forEach((g) => {
      const gy = getDem(g.pos[0], g.pos[1]);
      const gMat = makeTransformMatrix(g.pos[0], gy, g.pos[1], g.rotY);
      const hw = (g.width || 16) * 0.5;

      // Left & right stone gate piers + caps
      [-hw, hw].forEach((ox) => {
        inst.addUnder('stoneBoxesShadow', gMat, ox, 2.2, 0, 0, 0, 0, 1.6, 4.4, 2.2);
        inst.addUnder('darkMetalBoxesNoShadow', gMat, ox, 4.45, 0, 0, 0, 0, 1.85, 0.25, 2.45);
        if (collision && collision.addOrientedBox) {
          const wp = localToWorldXZ(g.pos[0], g.pos[1], g.rotY, ox, 0);
          collision.addOrientedBox(wp[0], wp[1], 0.90, 1.20, g.rotY, 'gatePier', g.id + '_PIER_' + (ox < 0 ? 'L' : 'R'));
        }
      });

      // Overhead sleek canopy beam, subtle red accent stripe & warm night soffit downlight
      inst.addUnder('darkMetalBoxesShadow', gMat, 0, 4.65, 0, 0, 0, 0, g.width + 2.8, 0.65, 3.2);
      inst.addUnder('huaweiRedBoxes', gMat, 0, 4.98, 0, 0, 0, 0, g.width + 2.6, 0.14, 3.3);
      inst.addUnder('stepLightBoxes', gMat, 0, 4.30, 0, 0, 0, 0, g.width - 1.2, 0.06, 0.22);

      if (gateSignSpecs[g.id]) {
        const tex = textures.createBuildingSignTexture(gateSignSpecs[g.id][0], gateSignSpecs[g.id][1], '#c7000b');
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: tex,
          emissiveIntensity: 0.12,
          roughness: 0.35,
        });
        signMats.push(mat);
        const sign = new THREE.Mesh(unitBoxGeo, [
          darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, mat, mat,
        ]);
        const sp = localToWorldXZ(g.pos[0], g.pos[1], g.rotY, -hw - 4.4, 0);
        sign.position.set(sp[0], gy + 1.5, sp[1]);
        sign.rotation.y = g.rotY;
        sign.scale.set(7.2, 1.9, 0.24);
        root.add(sign);

        inst.addUnder('stoneBoxesShadow', gMat, -hw - 4.4, 1.2, -0.35, 0, 0, 0, 7.8, 2.4, 0.8);
        if (collision && collision.addOrientedBox) {
          const wp = localToWorldXZ(g.pos[0], g.pos[1], g.rotY, -hw - 4.4, -0.35);
          collision.addOrientedBox(wp[0], wp[1], 3.95, 0.50, g.rotY, 'gateWall', g.id + '_WALL');
        }
      }
    });

    // ---------------------------------------------------------
    // 5. Realistic Beijing Street Name Signs & Crosswalks on External Municipal Roads
    // ---------------------------------------------------------
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x565f68, roughness: 0.45, metalness: 0.7 });
    (data.streetSigns || []).forEach((ss) => {
      const sy = getDem(ss.pos[0], ss.pos[1]);
      inst.add('streetPoleCyls', ss.pos[0], sy + 2.05, ss.pos[1], 0, 0, 0, 1, 1, 1);
      if (collision && collision.addCircleCollider) {
        collision.addCircleCollider(ss.pos[0], ss.pos[1], 0.18, 'signPole');
      }

      const tex = textures.createStreetSignTexture(ss.name, ss.sub, ss.dir);
      const plateMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: tex,
        emissiveIntensity: 0.06,
        roughness: 0.42,
      });
      signMats.push(plateMat);
      const plate = new THREE.Mesh(unitBoxGeo, [
        darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, plateMat, plateMat,
      ]);
      plate.position.set(ss.pos[0], sy + 3.68, ss.pos[1]);
      plate.rotation.y = ss.rotY || 0;
      plate.scale.set(3.2, 1.06, 0.09);
      root.add(plate);
    });

    // Pedestrian zebra crosswalks across external municipal roads (merged into 1 DEM-draped Mesh!)
    const zebraMat = new THREE.MeshStandardMaterial({
      color: 0xf1f3f5,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -3.5,
      polygonOffsetUnits: -66,
    });
    const crosswalks = [
      { x: -16, z: -273, rotY: 0.035, span: 9.2, width: 4.6 },
      { x: -15, z: -292, rotY: 0.035, span: 9.2, width: 4.6 },
      { x: -64, z: -556, rotY: 1.18, span: 8.8, width: 4.4 },
      { x: -346, z: -48, rotY: 1.15, span: 8.8, width: 4.4 },
    ];
    const zPos = [], zIdx = [];
    crosswalks.forEach((cw) => {
      const cosR = Math.cos(cw.rotY), sinR = Math.sin(cw.rotY);
      const stripeCount = 6;
      const spacing = cw.span / stripeCount;
      const barD = spacing * 0.52;
      const hw = cw.width * 0.5, hd = barD * 0.5;
      for (let s = 0; s < stripeCount; s++) {
        const oz = -cw.span * 0.5 + (s + 0.5) * spacing;
        const corners = [[-hw, oz - hd], [hw, oz - hd], [-hw, oz + hd], [hw, oz + hd]];
        const base = zPos.length / 3;
        for (let k = 0; k < 4; k++) {
          const lx = corners[k][0], lz = corners[k][1];
          const wx = cw.x + lx * cosR + lz * sinR;
          const wz = cw.z - lx * sinR + lz * cosR;
          zPos.push(wx, getDem(wx, wz) + 0.172, wz);
        }
        zIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    });
    const zGeo = new THREE.BufferGeometry();
    zGeo.setAttribute('position', new THREE.Float32BufferAttribute(zPos, 3));
    zGeo.setIndex(zIdx);
    zGeo.computeVertexNormals();
    const zMesh = new THREE.Mesh(zGeo, zebraMat);
    zMesh.name = 'crosswalks-merged';
    zMesh.receiveShadow = true;
    root.add(zMesh);

    // ---------------------------------------------------------
    // 6. Emit All Shared Architectural InstancedMeshes
    // ---------------------------------------------------------
    const finMat = new THREE.MeshStandardMaterial({
      color: 0xd0cdc5,
      roughness: 0.65,
      metalness: 0.18,
    });
    const unitCyl8 = new THREE.CylinderGeometry(1, 1, 1, 8);
    const unitCone12 = new THREE.ConeGeometry(1, 1, 12, 1, true);
    const unitSphere10 = new THREE.SphereGeometry(1, 10, 8);

    // Columns (office shafts, warm timber garden shafts & bases -> 3 InstancedMeshes!)
    const colShaftGeo = new THREE.CylinderGeometry(0.96, 1.0, 1.0, 10);
    inst.build(root, 'colShafts', colShaftGeo, columnMat, true, true, 'colonnade-shafts');
    inst.build(root, 'gardenColShafts', colShaftGeo, darkWoodMat, true, true, 'garden-colonnade-shafts');
    inst.build(root, 'colBases', new THREE.CylinderGeometry(1.24, 1.28, 1.0, 10), darkMetalMat, false, false, 'colonnade-bases');

    // Vertical facade pilasters
    inst.build(root, 'fins', new THREE.BoxGeometry(0.24, 1.0, 0.44), finMat, true, true, 'facade-fins');

    // Architectural stone & dark metal boxes (trims, parapets, door frames, canopies, gates, bench legs)
    inst.build(root, 'stoneBoxesShadow', unitBoxGeo, stoneTrimMat, true, true, 'stone-boxes-shadow');
    inst.build(root, 'stoneBoxesNoShadow', unitBoxGeo, stoneTrimMat, false, true, 'stone-boxes-noshadow');
    inst.build(root, 'darkMetalBoxesShadow', unitBoxGeo, darkMetalMat, true, true, 'metal-boxes-shadow');
    inst.build(root, 'darkMetalBoxesNoShadow', unitBoxGeo, darkMetalMat, false, true, 'metal-boxes-noshadow');
    inst.build(root, 'darkMetalCyls', unitCyl8, darkMetalMat, false, false, 'metal-cyls');

    // Entrance doors, glazing, handles, mats, planters & canopies
    inst.build(root, 'doorBackOffice', unitBoxGeo, officeDoorBackMat, false, false, 'door-back-office');
    inst.build(root, 'doorBackAmenity', unitBoxGeo, amenityDoorBackMat, false, false, 'door-back-amenity');
    inst.build(root, 'doorGlassBoxes', unitBoxGeo, sharedDoorMats.doorGlass, false, false, 'door-glass');
    inst.build(root, 'canopyGlassBoxes', unitBoxGeo, canopyGlassMat, false, false, 'canopy-glass');
    inst.build(root, 'railGlassBoxes', unitBoxGeo, sharedDoorMats.railGlass, false, false, 'rail-glass');
    inst.build(root, 'chromeCyls', unitCyl8, sharedDoorMats.chrome, false, false, 'chrome-cyls');
    inst.build(root, 'chromeBoxes', unitBoxGeo, sharedDoorMats.chrome, false, false, 'chrome-boxes');
    inst.build(root, 'doorMats', unitBoxGeo, sharedDoorMats.doorMat, false, true, 'door-mats');
    inst.build(root, 'doorPotCyls', new THREE.CylinderGeometry(0.27, 0.22, 0.56, 14), stoneTrimMat, true, true, 'door-pots');
    inst.build(root, 'doorBushSpheres', new THREE.SphereGeometry(0.31, 12, 10), sharedDoorMats.hedge, true, false, 'door-bushes');

    // Rooftop mechanical units & skylights
    inst.build(root, 'roofEquipBoxes', unitBoxGeo, roofEquipMat, true, true, 'roof-equip');
    inst.build(root, 'skylightBoxes', unitBoxGeo, skylightMat, false, false, 'roof-skylights');

    // Q13 stairs, step LEDs & bollards
    inst.build(root, 'graniteBoxesShadow', unitBoxGeo, sharedDoorMats.granite, true, true, 'q13-granite-steps');
    inst.build(root, 'stepLightBoxes', unitBoxGeo, stepLightMat, false, false, 'q13-step-leds');
    inst.build(root, 'stepLightCyls', unitCyl8, stepLightMat, false, false, 'q13-bollard-tops');

    // Courtyards (planters, hedges, benches, inner courtyard trees)
    inst.build(root, 'planterCyls', new THREE.CylinderGeometry(1.0, 1.05, 1.0, 16), planterMat, true, true, 'courtyard-planters');
    inst.build(root, 'hedgeCyls', new THREE.CylinderGeometry(0.95, 1.0, 1.0, 16), hedgeMat, false, true, 'courtyard-hedges');
    inst.build(root, 'benchWoodBoxes', unitBoxGeo, benchWoodMat, true, true, 'courtyard-benches');
    inst.build(root, 'woodCyls', unitCyl8, benchWoodMat, true, false, 'wood-cyls');
    inst.build(root, 'hedgeSpheres', new THREE.SphereGeometry(1, 14, 10), hedgeMat, true, false, 'courtyard-tree-crowns');

    // Q27 Cafe & Library furniture accents
    inst.build(root, 'darkWoodBoxes', unitBoxGeo, darkWoodMat, false, false, 'q27-darkwood-boxes');
    inst.build(root, 'darkWoodCones', unitCone12, darkWoodMat, false, false, 'q27-lamp-shades');
    inst.build(root, 'warmBulbSpheres', unitSphere10, warmBulbMat, false, false, 'q27-warm-bulbs');
    inst.build(root, 'marbleCyls', new THREE.CylinderGeometry(1, 1, 1, 16), marbleMat, true, false, 'q27-marble-tables');
    inst.build(root, 'parasolCones', unitCone12, parasolMat, true, false, 'q27-parasols');

    // Gates red accent stripes & Street sign poles
    inst.build(root, 'huaweiRedBoxes', unitBoxGeo, huaweiRedMat, false, false, 'gate-red-stripes');
    inst.build(root, 'streetPoleCyls', new THREE.CylinderGeometry(0.085, 0.11, 4.1, 8), poleMat, true, false, 'street-sign-poles');

    scene.add(root);

    /* Smoothly update emissive intensities when switching Day / Dusk / Night */
    function setLightingMode(mode) {
      const facadeEm = mode === 'night' ? 0.92 : (mode === 'dusk' ? 0.48 : 0.0);
      const lobbyEm = mode === 'night' ? 0.95 : (mode === 'dusk' ? 0.56 : 0.06);
      const signEm = mode === 'night' ? 0.65 : (mode === 'dusk' ? 0.34 : 0.06);

      facadeMats.forEach((m) => { m.emissiveIntensity = facadeEm; });
      lobbyMats.forEach((m) => { m.emissiveIntensity = lobbyEm; });
      signMats.forEach((m) => { m.emissiveIntensity = signEm; });
      const doorGlow = mode === 'night' ? 1.15 : (mode === 'dusk' ? 0.65 : 0.18);
      doorGlowList.forEach((m) => { m.emissiveIntensity = doorGlow; });
    }

    /* Update architectural roofs, plazas, building aprons, flowerbeds & hedges across Spring / Summer / Autumn / Winter */
    function setSeason(season) {
      const cfg = {
        spring: {
          roof: 0x8f9296, ctxRoof: 0x9ca1a8,
          plazaTint: 0xd9d5cc, apronOffice: 0xcfcac1, apronExh: 0xd7d5cf,
          hedge: 0x4b803d, innerHedge: 0x568d46,
          c1: 0x568c44, c2: 0xf4b6c4, showFlowers: true,
          flowers: [0xf29cb0, 0xffe27a, 0xc9a3e8, 0xff8a7a],
        },
        summer: {
          roof: 0x8d9094, ctxRoof: 0x9aa0a6,
          plazaTint: 0xd6d2c9, apronOffice: 0xcbc7be, apronExh: 0xd4d2cc,
          hedge: 0x2f632b, innerHedge: 0x3a7033,
          c1: 0x2f5f2b, c2: 0x3f7537, showFlowers: true,
          flowers: [0xe03a48, 0xff9b28, 0xf5d442, 0xc74a88],
        },
        autumn: {
          roof: 0x8f9296, ctxRoof: 0x9ca1a8,
          plazaTint: 0xd4d0c7, apronOffice: 0xc9c5bc, apronExh: 0xd2d0ca,
          hedge: 0x456834, innerHedge: 0x4f7339,
          c1: 0x3b6332, c2: 0xd4a12a, showFlowers: true,
          flowers: [0xd63b4a, 0xf0b238, 0xe87a90, 0xf2d15b],
        },
        winter: {
          roof: 0xe6edf5, ctxRoof: 0xdfe7f0,
          plazaTint: 0xe4e9f0, apronOffice: 0xdfe6ef, apronExh: 0xe4eaf2,
          hedge: 0x9eb2a6, innerHedge: 0xb8c8bf,
          c1: 0xdbe5ee, c2: 0xe6eef6, showFlowers: false,
          flowers: [0xe6eef6, 0xe6eef6, 0xe6eef6, 0xe6eef6],
        },
      }[season] || {};

      if (cfg.roof !== undefined) {
        roofMat.color.setHex(cfg.roof);
        ctxRoofMat.color.setHex(cfg.ctxRoof);
        plazaSeasonalMat.color.setHex(cfg.plazaTint);
        apronOfficeMat.color.setHex(cfg.apronOffice);
        apronExhMat.color.setHex(cfg.apronExh);
        sharedDoorMats.granite.color.setHex(cfg.plazaTint);
        sharedDoorMats.hedge.color.setHex(cfg.hedge);
        hedgeMat.color.setHex(cfg.hedge);
        const isWinter = season === 'winter';
        metalRoofMat.color.setHex(isWinter ? 0xe4ecf4 : 0xc8cfd6);
        chineseTileMat.color.setHex(isWinter ? 0xdde6f0 : 0xcfd4da);
        whiteRoofMat.color.setHex(isWinter ? 0xf0f5fa : 0xe3e5e8);
        solarPanelMat.color.setHex(isWinter ? 0xdbe6f2 : 0xffffff);
      }
      seasonHooks.forEach((h) => {
        h.flowerGroup.visible = !!cfg.showFlowers;
        if (cfg.flowers) {
          h.flowerMats.forEach((m, i) => m.color.setHex(cfg.flowers[i % cfg.flowers.length]));
        }
        if (cfg.c1 !== undefined) h.crownMat.color.setHex(cfg.c1);
        if (cfg.c2 !== undefined) h.crownAlt.color.setHex(cfg.c2);
        if (cfg.innerHedge !== undefined) h.innerHedgeMat.color.setHex(cfg.innerHedge);
      });
    }

    return {
      group: root,
      cameraOccluders,
      setLightingMode,
      setSeason,
    };
  }

  window.BeiyanApp.buildCampusArchitecture = buildCampusArchitecture;
})();
