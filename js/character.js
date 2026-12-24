/* Refined Articulated 3D Human Character Factory (Shared by 3P Player & Campus Pedestrians) */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  let GEO = null;
  let SHARED = null;
  const torsoTexCache = new Map();
  const sneakerGeoCache = new Map();
  const matCache = {
    torso: new Map(),
    coat: new Map(),
    shirt: new Map(),
    pants: new Map(),
    shoe: new Map(),
    shoeAccent: new Map(),
    skin: new Map(),
    hair: new Map(),
    bag: new Map(),
  };

  function hexToCss(hex) {
    return '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
  }

  function shadeHex(hex, factor) {
    const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((hex & 255) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  /* Pure-JS BufferGeometry merger for Three.js r147 (preserves indexing & optional vertex colors) */
  function mergeBufferGeometries(entries) {
    const prepared = [];
    let hasColor = false;
    let allIndexed = true;
    let totalVerts = 0;
    let totalIndices = 0;

    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();

    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      if (!item || !item.geo) continue;
      if (item.color !== undefined && item.color !== null) hasColor = true;
      const g = item.geo.clone();
      if (item.pos || item.rot || item.scale) {
        p.set(
          item.pos ? item.pos[0] : 0,
          item.pos ? item.pos[1] : 0,
          item.pos ? item.pos[2] : 0
        );
        e.set(
          item.rot ? item.rot[0] : 0,
          item.rot ? item.rot[1] : 0,
          item.rot ? item.rot[2] : 0,
          'XYZ'
        );
        q.setFromEuler(e);
        s.set(
          item.scale ? item.scale[0] : 1,
          item.scale ? item.scale[1] : 1,
          item.scale ? item.scale[2] : 1
        );
        m.compose(p, q, s);
        g.applyMatrix4(m);
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.index) allIndexed = false;
      prepared.push({ g, color: item.color });
    }

    if (!allIndexed) {
      for (let i = 0; i < prepared.length; i++) {
        if (prepared[i].g.index) {
          const nonIdx = prepared[i].g.toNonIndexed();
          prepared[i].g.dispose();
          prepared[i].g = nonIdx;
        }
      }
    }

    let hasUv = true;
    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i].g;
      totalVerts += g.attributes.position.count;
      if (allIndexed) totalIndices += g.index.count;
      if (!g.attributes.uv) hasUv = false;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
    const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
    const indices = allIndexed
      ? (totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices))
      : null;

    let vOffset = 0;
    let iOffset = 0;
    const tmpColor = new THREE.Color();

    for (let i = 0; i < prepared.length; i++) {
      const g = prepared[i].g;
      const posAttr = g.attributes.position;
      const normAttr = g.attributes.normal;
      const uvAttr = g.attributes.uv;
      const count = posAttr.count;

      positions.set(posAttr.array.subarray(0, count * 3), vOffset * 3);
      normals.set(normAttr.array.subarray(0, count * 3), vOffset * 3);
      if (uvs && uvAttr) uvs.set(uvAttr.array.subarray(0, count * 2), vOffset * 2);

      if (colors) {
        tmpColor.setHex(
          prepared[i].color !== undefined && prepared[i].color !== null
            ? prepared[i].color
            : 0xffffff
        );
        const r = tmpColor.r;
        const gr = tmpColor.g;
        const b = tmpColor.b;
        const base = vOffset * 3;
        for (let k = 0; k < count; k++) {
          colors[base + k * 3] = r;
          colors[base + k * 3 + 1] = gr;
          colors[base + k * 3 + 2] = b;
        }
      }

      if (indices && g.index) {
        const idxArr = g.index.array;
        for (let k = 0; k < idxArr.length; k++) {
          indices[iOffset + k] = idxArr[k] + vOffset;
        }
        iOffset += idxArr.length;
      }

      vOffset += count;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (indices) merged.setIndex(new THREE.BufferAttribute(indices, 1));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  /* Crisp tailored jacket + inner shirt V-placket + subtle fabric weave mapped seamlessly onto LatheGeometry torso! */
  function getTailoredTorsoTexture(coatHex, shirtHex) {
    const key = coatHex + '_' + shirtHex;
    if (torsoTexCache.has(key)) return torsoTexCache.get(key);

    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    // Base jacket color + fine woven textile grain
    ctx.fillStyle = hexToCss(coatHex);
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, 0, 1, h);
    }

    // Subtle darker jacket hem ribbing at bottom (v near 0 -> canvas bottom y = 236..256)
    ctx.fillStyle = shadeHex(coatHex, 0.86);
    ctx.fillRect(0, h - 18, w, 18);

    // Front center is u = 0.5 -> x = 128! Draw crisp open-jacket front showing inner shirt & tailored lapels
    const cx = w * 0.5;
    ctx.fillStyle = hexToCss(shirtHex);
    ctx.beginPath();
    ctx.moveTo(cx - 20, 0);
    ctx.lineTo(cx + 20, 0);
    ctx.lineTo(cx + 10, h - 18);
    ctx.lineTo(cx - 10, h - 18);
    ctx.closePath();
    ctx.fill();

    // Subtle shaded lapel folds flanking the inner shirt
    ctx.fillStyle = shadeHex(coatHex, 0.80);
    ctx.beginPath();
    ctx.moveTo(cx - 26, 0);
    ctx.lineTo(cx - 20, 0);
    ctx.lineTo(cx - 10, h - 18);
    ctx.lineTo(cx - 14, h - 18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 26, 0);
    ctx.lineTo(cx + 20, 0);
    ctx.lineTo(cx + 10, h - 18);
    ctx.lineTo(cx + 14, h - 18);
    ctx.closePath();
    ctx.fill();

    // Subtle diagonal side pocket welts
    ctx.strokeStyle = shadeHex(coatHex, 0.72);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 38, 178); ctx.lineTo(cx - 26, 206);
    ctx.moveTo(cx + 38, 178); ctx.lineTo(cx + 26, 206);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    torsoTexCache.set(key, tex);
    return tex;
  }

  function createFabricTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#efefef';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(0, y, 128, 1);
    }
    for (let x = 0; x < 128; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, 0, 1, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createBadgeTexture() {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fbfbf9';
    ctx.fillRect(0, 0, 96, 128);
    ctx.fillStyle = '#c7000b';
    ctx.fillRect(0, 0, 96, 26);
    ctx.fillStyle = '#dbe3ec';
    ctx.fillRect(26, 36, 44, 48);
    ctx.fillStyle = '#55687a';
    ctx.beginPath();
    ctx.arc(48, 54, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(48, 82, 17, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#2d343d';
    ctx.fillRect(22, 94, 52, 6);
    ctx.fillStyle = '#7c8691';
    ctx.fillRect(18, 108, 60, 4);
    ctx.fillRect(26, 116, 44, 3);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(10, 14, 20, 0.34)');
    g.addColorStop(0.6, 'rgba(10, 14, 20, 0.14)');
    g.addColorStop(1, 'rgba(10, 14, 20, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function ensureShared() {
    if (SHARED) return SHARED;
    const fabricTex = createFabricTexture();
    const badgeTex = createBadgeTexture();
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.82 });
    const badgeFaceMat = new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.42 });

    SHARED = {
      fabricTex,
      soleMat,
      faceMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.08 }),
      trimMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.50, metalness: 0.35 }),
      sneakerMat: new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.72, metalness: 0.02, envMapIntensity: 0.45,
      }),
      glassesLensMat: new THREE.MeshPhysicalMaterial({
        color: 0xd6e8f5, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22,
      }),
      badgeFaceMat,
      badgeMats: [soleMat, soleMat, soleMat, soleMat, soleMat, badgeFaceMat],
      laptopMat: new THREE.MeshStandardMaterial({ color: 0xc7ced6, roughness: 0.28, metalness: 0.78 }),
      phoneMat: new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.2, metalness: 0.65 }),
      phoneScreenMat: new THREE.MeshStandardMaterial({
        color: 0x9ec8e8, emissive: new THREE.Color(0x5da4dc), emissiveIntensity: 0.45, roughness: 0.12,
      }),
      shadowMat: new THREE.MeshBasicMaterial({
        map: createShadowTexture(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -64,
      }),
    };
    return SHARED;
  }

  function getCachedMaterial(kind, key, factory) {
    const cache = matCache[kind];
    let mat = cache.get(key);
    if (!mat) {
      mat = factory();
      cache.set(key, mat);
    }
    return mat;
  }

  function ensureGeometries() {
    if (GEO) return GEO;

    const torsoPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.146, 0.012),
      new THREE.Vector2(0.158, 0.095),
      new THREE.Vector2(0.150, 0.225),
      new THREE.Vector2(0.168, 0.37),
      new THREE.Vector2(0.180, 0.455),
      new THREE.Vector2(0.152, 0.515),
      new THREE.Vector2(0.072, 0.538),
      new THREE.Vector2(0.001, 0.542),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
    torsoGeo.scale(1.16, 1.0, 0.74);

    const beltGeo = new THREE.TorusGeometry(0.156, 0.016, 8, 24);
    beltGeo.rotateX(Math.PI / 2);
    beltGeo.scale(1.16, 1.0, 0.76);
    const buckleGeo = new THREE.BoxGeometry(0.042, 0.030, 0.016);

    const hipGeo = new THREE.SphereGeometry(0.160, 22, 16);
    hipGeo.scale(1.14, 0.78, 0.78);

    const shoulderGeo = new THREE.SphereGeometry(0.058, 16, 14);
    const elbowJointGeo = new THREE.SphereGeometry(0.043, 14, 12);
    const kneeJointGeo = new THREE.SphereGeometry(0.055, 14, 12);

    const upperArmRaw = new THREE.CapsuleGeometry(0.047, 0.17, 10, 18);
    const foreArmRaw = new THREE.CapsuleGeometry(0.039, 0.165, 10, 18);
    const cuffGeo = new THREE.CylinderGeometry(0.041, 0.040, 0.036, 14);
    const wristGeo = new THREE.CylinderGeometry(0.029, 0.031, 0.032, 12);
    const handGeo = new THREE.SphereGeometry(0.035, 12, 10);
    handGeo.scale(0.84, 1.15, 0.68);
    const watchBandGeo = new THREE.TorusGeometry(0.032, 0.0055, 6, 14);
    watchBandGeo.rotateX(Math.PI / 2);
    const watchFaceGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.009, 12);
    watchFaceGeo.rotateZ(Math.PI / 2);

    const thighGeo = new THREE.CapsuleGeometry(0.067, 0.25, 10, 18);
    const shinRaw = new THREE.CapsuleGeometry(0.052, 0.255, 10, 18);
    const hemGeo = new THREE.CylinderGeometry(0.055, 0.056, 0.030, 14);

    const shoeUpperGeo = new THREE.CapsuleGeometry(0.047, 0.12, 8, 16);
    shoeUpperGeo.rotateX(Math.PI / 2);
    const shoeSoleGeo = new THREE.CapsuleGeometry(0.051, 0.128, 6, 14);
    shoeSoleGeo.rotateX(Math.PI / 2);
    shoeSoleGeo.scale(1.02, 0.40, 1.05);
    const shoeHeelGeo = new THREE.BoxGeometry(0.088, 0.046, 0.055);
    const shoeLaceGeo = new THREE.BoxGeometry(0.046, 0.016, 0.072);

    // Head, neck, ears & clean expressive face
    const neckGeo = new THREE.CylinderGeometry(0.044, 0.053, 0.095, 16);
    const headRaw = new THREE.SphereGeometry(0.112, 26, 22);
    headRaw.scale(0.92, 1.08, 0.96);
    const earGeo = new THREE.SphereGeometry(0.021, 10, 8);
    earGeo.scale(0.55, 1.0, 0.8);

    const eyeWhiteGeo = new THREE.SphereGeometry(0.0145, 12, 10);
    eyeWhiteGeo.scale(1.16, 0.78, 0.45);
    const irisGeo = new THREE.SphereGeometry(0.0102, 10, 8);
    irisGeo.scale(1.0, 1.0, 0.55);
    const catchGeo = new THREE.SphereGeometry(0.0028, 6, 6);
    const browGeo = new THREE.CapsuleGeometry(0.0038, 0.024, 4, 8);
    browGeo.rotateZ(Math.PI / 2);
    const noseGeo = new THREE.SphereGeometry(0.0095, 10, 8);
    noseGeo.scale(0.75, 1.12, 0.92);
    const mouthGeo = new THREE.TorusGeometry(0.0165, 0.0030, 6, 12, Math.PI * 0.70);
    mouthGeo.rotateZ(Math.PI * 1.15);

    // Slim modern eyeglasses
    const glassRimGeo = new THREE.TorusGeometry(0.020, 0.0028, 8, 18);
    const glassLensGeo = new THREE.CircleGeometry(0.019, 16);
    const glassBridgeGeo = new THREE.BoxGeometry(0.024, 0.0036, 0.0036);
    const glassArmGeo = new THREE.BoxGeometry(0.0036, 0.0036, 0.112);

    // Smooth fitted hairstyles
    const hairCapGeo = new THREE.SphereGeometry(0.119, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    hairCapGeo.scale(0.95, 1.06, 0.99);
    const hairBackGeo = new THREE.SphereGeometry(0.116, 20, 14, 0, Math.PI * 2, Math.PI * 0.34, Math.PI * 0.46);
    hairBackGeo.scale(0.96, 1.05, 1.02);
    const fringeGeo = new THREE.SphereGeometry(0.118, 18, 10, Math.PI * 0.72, Math.PI * 0.56, Math.PI * 0.24, Math.PI * 0.22);
    fringeGeo.scale(0.95, 1.04, 1.01);
    const hairBobGeo = new THREE.CylinderGeometry(0.114, 0.128, 0.185, 22, 1, false, -Math.PI * 0.64, Math.PI * 1.28);
    const hairLongGeo = new THREE.CapsuleGeometry(0.095, 0.22, 8, 16);
    hairLongGeo.scale(1.18, 1.0, 0.50);
    const ponytailGeo = new THREE.CapsuleGeometry(0.036, 0.16, 8, 12);
    const hairTieGeo = new THREE.TorusGeometry(0.032, 0.010, 8, 14);

    // Modern tech commuter backpack + fitted shoulder straps
    const bagBodyGeo = new THREE.CapsuleGeometry(0.116, 0.175, 10, 18);
    bagBodyGeo.scale(1.14, 1.0, 0.56);
    const bagPocketGeo = new THREE.CapsuleGeometry(0.084, 0.082, 8, 14);
    bagPocketGeo.scale(1.16, 0.92, 0.44);
    const bagZipGeo = new THREE.BoxGeometry(0.135, 0.009, 0.014);
    const bagHandleGeo = new THREE.TorusGeometry(0.034, 0.008, 6, 12, Math.PI);
    const bagStrapGeo = new THREE.TorusGeometry(0.116, 0.013, 6, 16, Math.PI * 0.85);
    bagStrapGeo.rotateY(Math.PI / 2);
    bagStrapGeo.scale(0.60, 1.32, 1.06);

    const collarGeo = new THREE.TorusGeometry(0.068, 0.017, 10, 20);
    collarGeo.rotateX(Math.PI / 2);
    const strapGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.20, 6);
    const badgeGeo = new THREE.BoxGeometry(0.062, 0.086, 0.010);

    const cupGeo = new THREE.CylinderGeometry(0.036, 0.026, 0.105, 14);
    const cupSleeveGeo = new THREE.CylinderGeometry(0.034, 0.030, 0.042, 14);
    const cupLidGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.016, 14);
    const laptopGeo = new THREE.BoxGeometry(0.022, 0.21, 0.30);
    const phoneGeo = new THREE.BoxGeometry(0.072, 0.010, 0.145);
    const phoneScreenGeo = new THREE.PlaneGeometry(0.062, 0.132);
    const shadowGeo = new THREE.PlaneGeometry(0.72, 0.72);

    // Pre-merged articulated limb & accessory geometries (1 draw call per same-material limb/part!)
    const upperArmGeo = mergeBufferGeometries([
      { geo: shoulderGeo, pos: [0, 0, 0] },
      { geo: upperArmRaw, pos: [0, -0.118, 0] },
    ]);
    const foreArmGeo = mergeBufferGeometries([
      { geo: elbowJointGeo, pos: [0, 0, 0] },
      { geo: foreArmRaw, pos: [0, -0.108, 0] },
    ]);
    const handMergedGeo = mergeBufferGeometries([
      { geo: wristGeo, pos: [0, -0.208, 0] },
      { geo: handGeo, pos: [0, -0.236, 0] },
    ]);
    const watchMergedGeo = mergeBufferGeometries([
      { geo: watchBandGeo, pos: [0, -0.206, 0], color: 0x1d2025 },
      { geo: watchFaceGeo, pos: [-0.032, -0.206, 0], color: 0x101822 },
    ]);
    const shinMergedGeo = mergeBufferGeometries([
      { geo: kneeJointGeo, pos: [0, 0, 0] },
      { geo: shinRaw, pos: [0, -0.182, 0] },
      { geo: hemGeo, pos: [0, -0.342, 0] },
    ]);
    const headSkinGeo = mergeBufferGeometries([
      { geo: neckGeo, pos: [0, 0.042, 0] },
      { geo: headRaw, pos: [0, 0.176, 0] },
      { geo: earGeo, pos: [-0.102, 0.172, 0.005] },
      { geo: earGeo, pos: [0.102, 0.172, 0.005] },
      { geo: noseGeo, pos: [0, 0.156, -0.108] },
    ]);
    const bagMergedGeo = mergeBufferGeometries([
      { geo: bagBodyGeo, pos: [0, 0.31, 0.156] },
      { geo: bagPocketGeo, pos: [0, 0.31 - 0.055, 0.156 + 0.056] },
      { geo: bagStrapGeo, pos: [-0.122, 0.325, 0.006] },
      { geo: bagStrapGeo, pos: [0.122, 0.325, 0.006] },
    ]);
    const glassesLensMergedGeo = mergeBufferGeometries([
      { geo: glassLensGeo, pos: [-0.036, 0.178, -0.114], rot: [0, Math.PI, 0] },
      { geo: glassLensGeo, pos: [0.036, 0.178, -0.114], rot: [0, Math.PI, 0] },
    ]);
    const coffeeMergedGeo = mergeBufferGeometries([
      { geo: cupGeo, pos: [0, 0, 0], color: 0xf4f1ea },
      { geo: cupSleeveGeo, pos: [0, 0, 0], color: 0xa67a52 },
      { geo: cupLidGeo, pos: [0, 0.055, 0], color: 0xf4f1ea },
    ]);

    // Pre-merged hair + eyebrows per hairstyle (5 cached geometries)
    const hairGeos = {};
    ['short', 'parted', 'bob', 'ponytail', 'long'].forEach((style) => {
      const parts = [
        { geo: browGeo, pos: [-0.036, 0.204, -0.097], rot: [0, 0, 0.08] },
        { geo: browGeo, pos: [0.036, 0.204, -0.097], rot: [0, 0, -0.08] },
        { geo: hairCapGeo, pos: [0, 0.188, 0.011], rot: [0.14, 0, 0] },
        { geo: hairBackGeo, pos: [0, 0.174, 0.024], rot: [0.24, 0, 0] },
        { geo: fringeGeo, pos: [0, 0.186, 0.003], rot: [0, style === 'parted' ? 0.14 : 0, 0] },
      ];
      if (style === 'bob') {
        parts.push({ geo: hairBobGeo, pos: [0, 0.112, 0.020] });
      } else if (style === 'ponytail') {
        parts.push({ geo: ponytailGeo, pos: [0, 0.145, 0.144], rot: [0.38, 0, 0] });
      } else if (style === 'long') {
        parts.push({ geo: hairLongGeo, pos: [0, 0.045, 0.088], rot: [0.16, 0, 0] });
      }
      hairGeos[style] = mergeBufferGeometries(parts);
    });

    // Pre-merged face features + optional glasses frame + optional ponytail tie (4 cached geometries)
    const faceDetailGeos = {};
    [false, true].forEach((hasGlasses) => {
      [false, true].forEach((hasPonytail) => {
        const key = (hasGlasses ? '1' : '0') + '_' + (hasPonytail ? '1' : '0');
        const parts = [
          { geo: eyeWhiteGeo, pos: [-0.036, 0.178, -0.098], color: 0xf8f9fb },
          { geo: eyeWhiteGeo, pos: [0.036, 0.178, -0.098], color: 0xf8f9fb },
          { geo: irisGeo, pos: [-0.036, 0.178, -0.103], color: 0x1b1615 },
          { geo: irisGeo, pos: [0.036, 0.178, -0.103], color: 0x1b1615 },
          { geo: catchGeo, pos: [-0.033, 0.181, -0.107], color: 0xffffff },
          { geo: catchGeo, pos: [0.039, 0.181, -0.107], color: 0xffffff },
          { geo: mouthGeo, pos: [0, 0.128, -0.097], color: 0xc27768 },
        ];
        if (hasGlasses) {
          parts.push(
            { geo: glassRimGeo, pos: [-0.036, 0.178, -0.114], color: 0x20242a },
            { geo: glassRimGeo, pos: [0.036, 0.178, -0.114], color: 0x20242a },
            { geo: glassBridgeGeo, pos: [0, 0.183, -0.114], color: 0x20242a },
            { geo: glassArmGeo, pos: [-0.080, 0.178, -0.058], rot: [0, 0.24, 0], color: 0x20242a },
            { geo: glassArmGeo, pos: [0.080, 0.178, -0.058], rot: [0, -0.24, 0], color: 0x20242a }
          );
        }
        if (hasPonytail) {
          parts.push({ geo: hairTieGeo, pos: [0, 0.215, 0.106], rot: [0.45, 0, 0], color: 0xc7000b });
        }
        faceDetailGeos[key] = mergeBufferGeometries(parts);
      });
    });

    // Pre-merged upper-body trim details: belt + buckle + optional bag handle/zipper + optional lanyard straps (4 cached geometries)
    const upperTrimGeos = {};
    [false, true].forEach((hasBag) => {
      [false, true].forEach((hasBadge) => {
        const key = (hasBag ? '1' : '0') + '_' + (hasBadge ? '1' : '0');
        const parts = [
          { geo: beltGeo, pos: [0, 0.022, 0], color: 0x262423 },
          { geo: buckleGeo, pos: [0, 0.022, -0.122], color: 0xd0d5dc },
        ];
        if (hasBag) {
          parts.push(
            { geo: bagZipGeo, pos: [0, 0.31 + 0.008, 0.156 + 0.098], color: 0xbac0c8 },
            { geo: bagHandleGeo, pos: [0, 0.31 + 0.185, 0.156], color: 0x262423 }
          );
        }
        if (hasBadge) {
          parts.push(
            { geo: strapGeo, pos: [-0.028, 0.422, -0.128], rot: [0.14, 0, 0.25], color: 0xc7000b },
            { geo: strapGeo, pos: [0.028, 0.422, -0.128], rot: [0.14, 0, -0.25], color: 0xc7000b }
          );
        }
        upperTrimGeos[key] = mergeBufferGeometries(parts);
      });
    });

    // Dispose raw source sub-geometries that are no longer needed directly
    [
      beltGeo, buckleGeo, shoulderGeo, elbowJointGeo, kneeJointGeo,
      upperArmRaw, foreArmRaw, wristGeo, handGeo, watchBandGeo, watchFaceGeo,
      shinRaw, hemGeo, neckGeo, headRaw, earGeo,
      eyeWhiteGeo, irisGeo, catchGeo, browGeo, noseGeo, mouthGeo,
      glassRimGeo, glassLensGeo, glassBridgeGeo, glassArmGeo,
      hairCapGeo, hairBackGeo, fringeGeo, hairBobGeo, hairLongGeo, ponytailGeo, hairTieGeo,
      bagBodyGeo, bagPocketGeo, bagZipGeo, bagHandleGeo, bagStrapGeo,
      strapGeo, cupGeo, cupSleeveGeo, cupLidGeo,
    ].forEach((geo) => geo.dispose());

    GEO = {
      torsoGeo,
      hipGeo,
      upperArmGeo,
      foreArmGeo,
      cuffGeo,
      handMergedGeo,
      watchMergedGeo,
      thighGeo,
      shinMergedGeo,
      shoeUpperGeo,
      shoeSoleGeo,
      shoeHeelGeo,
      shoeLaceGeo,
      headSkinGeo,
      hairGeos,
      faceDetailGeos,
      glassesLensMergedGeo,
      upperTrimGeos,
      bagMergedGeo,
      collarGeo,
      badgeGeo,
      coffeeMergedGeo,
      laptopGeo,
      phoneGeo,
      phoneScreenGeo,
      shadowGeo,
    };
    return GEO;
  }

  function getSneakerGeometry(shoeColor, shoeAccent) {
    const key = shoeColor + '_' + shoeAccent;
    let geo = sneakerGeoCache.get(key);
    if (!geo) {
      const g = ensureGeometries();
      geo = mergeBufferGeometries([
        { geo: g.shoeUpperGeo, pos: [0, 0.018, 0], color: shoeColor },
        { geo: g.shoeHeelGeo, pos: [0, 0.024, 0.064], color: shoeAccent },
        { geo: g.shoeLaceGeo, pos: [0, 0.056, -0.012], rot: [0.16, 0, 0], color: 0xf7f7f4 },
        { geo: g.shoeSoleGeo, pos: [0, -0.018, 0], color: 0xf7f7f4 },
      ]);
      sneakerGeoCache.set(key, geo);
    }
    return geo;
  }

  function createSmoothCharacter(opts) {
    const g = ensureGeometries();
    const sh = ensureShared();
    const cfg = opts || {};

    const coatColor = cfg.coatColor !== undefined ? cfg.coatColor : 0x2d4359;
    const shirtColor = cfg.shirtColor !== undefined ? cfg.shirtColor : 0xf2f3f5;
    const pantsColor = cfg.pantsColor !== undefined ? cfg.pantsColor : 0x2b3038;
    const shoeColor = cfg.shoeColor !== undefined ? cfg.shoeColor : 0xeeeeea;
    const shoeAccent = cfg.shoeAccent !== undefined ? cfg.shoeAccent : coatColor;
    const skinColor = cfg.skinColor !== undefined ? cfg.skinColor : 0xebc0a0;
    const hairColor = cfg.hairColor !== undefined ? cfg.hairColor : 0x1d1917;
    const bagColor = cfg.bagColor !== undefined ? cfg.bagColor : 0x363d47;
    const hairStyle = cfg.hairStyle || 'short'; // 'short' | 'parted' | 'bob' | 'ponytail' | 'long'
    const hasBag = cfg.hasBag !== false;
    const hasBadge = cfg.hasBadge !== false;
    const hasGlasses = !!cfg.hasGlasses;
    const prop = cfg.prop || null; // null | 'coffee' | 'laptop' | 'phone'
    const scale = cfg.scale || 1.0;

    // Globally cached materials by color / key
    const torsoMat = getCachedMaterial('torso', coatColor + '_' + shirtColor, () => new THREE.MeshStandardMaterial({
      map: getTailoredTorsoTexture(coatColor, shirtColor),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.35,
    }));
    const coatMat = getCachedMaterial('coat', coatColor, () => new THREE.MeshStandardMaterial({
      color: coatColor, map: sh.fabricTex, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.35,
    }));
    const shirtMat = getCachedMaterial('shirt', shirtColor, () => new THREE.MeshStandardMaterial({
      color: shirtColor, map: sh.fabricTex, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.3,
    }));
    const pantsMat = getCachedMaterial('pants', pantsColor, () => new THREE.MeshStandardMaterial({
      color: pantsColor, map: sh.fabricTex, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.25,
    }));
    const skinMat = getCachedMaterial('skin', skinColor, () => new THREE.MeshStandardMaterial({
      color: skinColor, roughness: 0.74, metalness: 0.0, envMapIntensity: 0.25,
    }));
    const hairMat = getCachedMaterial('hair', hairColor, () => new THREE.MeshStandardMaterial({
      color: hairColor, roughness: 0.74, metalness: 0.04, envMapIntensity: 0.45,
    }));
    const bagMat = hasBag ? getCachedMaterial('bag', bagColor, () => new THREE.MeshStandardMaterial({
      color: bagColor, map: sh.fabricTex, roughness: 0.80, metalness: 0.04, envMapIntensity: 0.38,
    })) : null;
    const sneakerGeo = getSneakerGeometry(shoeColor, shoeAccent);

    const root = new THREE.Group();
    root.scale.setScalar(scale);

    // Soft grounded contact shadow right beneath feet
    const contactShadow = new THREE.Mesh(g.shadowGeo, sh.shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    root.add(contactShadow);

    const pelvis = new THREE.Group();
    pelvis.position.y = 0.85;
    root.add(pelvis);

    const hipMesh = new THREE.Mesh(g.hipGeo, pantsMat);
    hipMesh.position.y = -0.01;
    hipMesh.castShadow = true;
    pelvis.add(hipMesh);

    const upperBody = new THREE.Group();
    upperBody.position.y = 0.02;
    pelvis.add(upperBody);

    // Seamless tailored torso (with open jacket, inner shirt & pocket details baked cleanly onto curved mesh!)
    const torso = new THREE.Mesh(g.torsoGeo, torsoMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    upperBody.add(torso);

    const collar = new THREE.Mesh(g.collarGeo, shirtMat);
    collar.position.set(0, 0.528, -0.005);
    upperBody.add(collar);

    // Merged belt, buckle, optional bag handle/zipper, and optional lanyard straps
    const trimKey = (hasBag ? '1' : '0') + '_' + (hasBadge ? '1' : '0');
    const upperTrim = new THREE.Mesh(g.upperTrimGeos[trimKey], sh.trimMat);
    upperBody.add(upperTrim);

    // Huawei printed ID badge sitting cleanly proud of curved chest (-Z)
    if (hasBadge) {
      const badge = new THREE.Mesh(g.badgeGeo, sh.badgeMats);
      badge.position.set(0, 0.295, -0.136);
      badge.rotation.x = -0.04;
      upperBody.add(badge);
    }

    // Merged tech commuter backpack (body + pocket + shoulder straps)
    if (hasBag) {
      const bagMesh = new THREE.Mesh(g.bagMergedGeo, bagMat);
      bagMesh.castShadow = true;
      upperBody.add(bagMesh);
    }

    // Head, Neck, Expressive Face & Fitted Hair (merged by material)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.54, 0);
    upperBody.add(headPivot);

    const headSkin = new THREE.Mesh(g.headSkinGeo, skinMat);
    headSkin.castShadow = true;
    headPivot.add(headSkin);

    const faceKey = (hasGlasses ? '1' : '0') + '_' + (hairStyle === 'ponytail' ? '1' : '0');
    const faceDetails = new THREE.Mesh(g.faceDetailGeos[faceKey], sh.faceMat);
    headPivot.add(faceDetails);

    if (hasGlasses) {
      const lenses = new THREE.Mesh(g.glassesLensMergedGeo, sh.glassesLensMat);
      headPivot.add(lenses);
    }

    const hairMesh = new THREE.Mesh(g.hairGeos[hairStyle] || g.hairGeos.short, hairMat);
    headPivot.add(hairMesh);

    // Articulated Arms (merged shoulder+upperArm, elbow+foreArm, wrist+hand, watch)
    function makeArm(side) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.184, 0.455, 0);
      upperBody.add(shoulder);

      const uArm = new THREE.Mesh(g.upperArmGeo, coatMat);
      shoulder.add(uArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.232, 0);
      shoulder.add(elbow);

      const fArm = new THREE.Mesh(g.foreArmGeo, coatMat);
      elbow.add(fArm);

      const cuff = new THREE.Mesh(g.cuffGeo, shirtMat);
      cuff.position.y = -0.190;
      elbow.add(cuff);

      const hand = new THREE.Mesh(g.handMergedGeo, skinMat);
      elbow.add(hand);

      if (side === -1) {
        const watch = new THREE.Mesh(g.watchMergedGeo, sh.trimMat);
        elbow.add(watch);
      }

      if (side === 1 && prop === 'coffee') {
        const cup = new THREE.Mesh(g.coffeeMergedGeo, sh.faceMat);
        cup.position.set(0, -0.245, -0.035);
        cup.rotation.x = -0.75;
        elbow.add(cup);
      } else if (side === 1 && prop === 'laptop') {
        const lap = new THREE.Mesh(g.laptopGeo, sh.laptopMat);
        lap.position.set(0.035, -0.165, -0.06);
        lap.rotation.x = 0.15;
        elbow.add(lap);
      } else if (side === 1 && prop === 'phone') {
        const phG = new THREE.Group();
        phG.position.set(-0.02, -0.235, -0.055);
        phG.rotation.x = -0.45;
        phG.add(new THREE.Mesh(g.phoneGeo, sh.phoneMat));
        const scr = new THREE.Mesh(g.phoneScreenGeo, sh.phoneScreenMat);
        scr.rotation.x = -Math.PI / 2;
        scr.position.y = 0.006;
        phG.add(scr);
        elbow.add(phG);
      }

      shoulder.rotation.z = side * 0.058;
      return { shoulder, elbow, side };
    }
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Articulated Legs + Merged Knee/Shin/Hem + Merged Two-Tone Sneakers
    function makeLeg(side) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.088, -0.02, 0);
      pelvis.add(hip);

      const thigh = new THREE.Mesh(g.thighGeo, pantsMat);
      thigh.position.y = -0.185;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.365, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(g.shinMergedGeo, pantsMat);
      knee.add(shin);

      const foot = new THREE.Group();
      foot.position.set(0, -0.395, -0.036);
      knee.add(foot);

      const sneaker = new THREE.Mesh(sneakerGeo, sh.sneakerMat);
      foot.add(sneaker);

      return { hip, knee, foot, side };
    }
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    function setPose(phase, speedNorm, isRunning, idleTime, headYaw, airHeight) {
      const s = Math.max(0, Math.min(1, speedNorm));
      const inAir = (airHeight || 0) > 0.06;
      const shadowScale = inAir ? Math.max(0.45, 1.0 - (airHeight || 0) * 0.35) : 1.0;
      contactShadow.scale.setScalar(shadowScale);
      contactShadow.position.y = Math.max(0.015, 0.015 - (airHeight || 0));

      if (inAir) {
        const airBlend = Math.min(1, (airHeight || 0) * 2.2);
        pelvis.position.y = 0.85;
        pelvis.rotation.z = 0;
        upperBody.rotation.y = 0;
        upperBody.rotation.x = -0.09 * airBlend;
        leftLeg.hip.rotation.x = 0.42 * airBlend;
        rightLeg.hip.rotation.x = -0.18 * airBlend;
        leftLeg.knee.rotation.x = -0.68 * airBlend;
        rightLeg.knee.rotation.x = -0.45 * airBlend;
        leftLeg.foot.rotation.x = 0.25 * airBlend;
        rightLeg.foot.rotation.x = 0.2 * airBlend;
        leftArm.shoulder.rotation.x = -0.42 * airBlend;
        rightArm.shoulder.rotation.x = 0.35 * airBlend;
        leftArm.elbow.rotation.x = 0.55 * airBlend;
        rightArm.elbow.rotation.x = 0.55 * airBlend;
      } else if (s > 0.02) {
        const legAmp = (isRunning ? 0.72 : 0.46) * s;
        const armAmp = (isRunning ? 0.78 : 0.42) * s;
        const sinL = Math.sin(phase);
        const sinR = -sinL;

        leftLeg.hip.rotation.x = sinL * legAmp;
        rightLeg.hip.rotation.x = sinR * legAmp;

        const kneeMax = (isRunning ? 1.05 : 0.58) * s;
        const kneeL = Math.max(0, Math.sin(phase - 0.65)) * kneeMax + (isRunning ? 0.14 * s : 0.04 * s);
        const kneeR = Math.max(0, Math.sin(phase + Math.PI - 0.65)) * kneeMax + (isRunning ? 0.14 * s : 0.04 * s);
        leftLeg.knee.rotation.x = -kneeL;
        rightLeg.knee.rotation.x = -kneeR;

        leftLeg.foot.rotation.x = kneeL * 0.25;
        rightLeg.foot.rotation.x = kneeR * 0.25;

        leftArm.shoulder.rotation.x = sinR * armAmp;
        const baseElbow = isRunning ? 0.92 * s : 0.24 * s;
        leftArm.elbow.rotation.x = baseElbow + Math.max(0, sinR) * (isRunning ? 0.45 : 0.32) * s;

        if (prop === 'coffee' || prop === 'phone') {
          rightArm.shoulder.rotation.x = 0.18 + sinL * 0.08 * s;
          rightArm.elbow.rotation.x = prop === 'phone' ? 1.05 : 0.92;
        } else if (prop === 'laptop') {
          rightArm.shoulder.rotation.x = 0.06 + sinL * 0.10 * s;
          rightArm.elbow.rotation.x = 0.48;
        } else {
          rightArm.shoulder.rotation.x = sinL * armAmp;
          rightArm.elbow.rotation.x = baseElbow + Math.max(0, sinL) * (isRunning ? 0.45 : 0.32) * s;
        }

        const bounce = Math.abs(Math.cos(phase)) * (isRunning ? 0.05 : 0.025) * s;
        pelvis.position.y = 0.84 + bounce;
        pelvis.rotation.z = sinL * 0.028 * s;
        upperBody.rotation.y = sinL * 0.09 * s;
        upperBody.rotation.x = -(isRunning ? 0.12 : 0.035) * s;
      } else {
        const breath = Math.sin((idleTime || 0) * 2.1);
        pelvis.position.y = 0.85 + breath * 0.006;
        pelvis.rotation.z *= 0.85;
        upperBody.rotation.y *= 0.85;
        upperBody.rotation.x *= 0.85;
        leftLeg.hip.rotation.x *= 0.84;
        rightLeg.hip.rotation.x *= 0.84;
        leftLeg.knee.rotation.x *= 0.84;
        rightLeg.knee.rotation.x *= 0.84;
        leftLeg.foot.rotation.x *= 0.84;
        rightLeg.foot.rotation.x *= 0.84;
        leftArm.shoulder.rotation.x *= 0.84;
        leftArm.elbow.rotation.x = 0.14 + breath * 0.025;

        if (prop === 'coffee' || prop === 'phone') {
          rightArm.shoulder.rotation.x = 0.24 + breath * 0.02;
          rightArm.elbow.rotation.x = prop === 'phone' ? 1.15 : 0.96;
        } else if (prop === 'laptop') {
          rightArm.shoulder.rotation.x = 0.08;
          rightArm.elbow.rotation.x = 0.48;
        } else {
          rightArm.shoulder.rotation.x *= 0.84;
          rightArm.elbow.rotation.x = 0.14 - breath * 0.025;
        }
      }

      headPivot.rotation.y = headYaw || 0;
      headPivot.rotation.x = (prop === 'phone' && s < 0.05) ? -0.22 : 0;
    }

    return { root, pelvis, upperBody, headPivot, leftArm, rightArm, leftLeg, rightLeg, setPose };
  }

  window.BeiyanApp.createSmoothCharacter = createSmoothCharacter;
})();
