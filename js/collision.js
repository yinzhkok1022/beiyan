/* 2D Polygon Collision, 3P Camera Raycast, Location & Surface Resolver */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function pointInPolygon(x, z, poly) {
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

  function closestPointOnSegment(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-9) return { x: x1, z: z1, distSq: (px - x1) ** 2 + (pz - z1) ** 2 };
    let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = x1 + t * dx;
    const cz = z1 + t * dz;
    const ex = px - cx;
    const ez = pz - cz;
    return { x: cx, z: cz, distSq: ex * ex + ez * ez };
  }

  function distToSegment(px, pz, x1, z1, x2, z2) {
    return Math.sqrt(closestPointOnSegment(px, pz, x1, z1, x2, z2).distSq);
  }

  function distToPolygonEdges(px, pz, poly) {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const d = distToSegment(px, pz, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    return best;
  }

  function computeBBox(poly) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    return { minX, maxX, minZ, maxZ };
  }

  function buildCollisionSystem(data) {
    // Solid obstacle polygons (player & pedestrians cannot enter):
    // 1. Building recessed ground-floor core polygons (allows walking under colonnade!)
    // 2. Central pond inner water perimeter
    // 3. Context buildings
    // 4. Dynamically registered architectural boxes (gate piers, walls, benches, Q27 storefront bays, railings, etc.)
    const solids = [];
    const circleColliders = [];
    const GRID_CELL = 16;
    const solidGrid = new Map();
    const circleGrid = new Map();
    let visitStamp = 0;

    function indexSolid(obj) {
      const bb = obj.bbox;
      const c0 = Math.floor((bb.minX - 1.5) / GRID_CELL);
      const c1 = Math.floor((bb.maxX + 1.5) / GRID_CELL);
      const r0 = Math.floor((bb.minZ - 1.5) / GRID_CELL);
      const r1 = Math.floor((bb.maxZ + 1.5) / GRID_CELL);
      for (let gx = c0; gx <= c1; gx++) {
        for (let gz = r0; gz <= r1; gz++) {
          const key = gx + ',' + gz;
          let arr = solidGrid.get(key);
          if (!arr) { arr = []; solidGrid.set(key, arr); }
          arr.push(obj);
        }
      }
    }

    function addSolidPolygon(poly, kind, id) {
      if (!poly || poly.length < 3) return;
      const obj = {
        id: id || ('SOLID_' + solids.length),
        kind: kind || 'solid',
        poly,
        bbox: computeBBox(poly),
        _stamp: 0,
      };
      solids.push(obj);
      indexSolid(obj);
      return obj;
    }

    function addOrientedBox(cx, cz, halfW, halfD, rotY, kind, id) {
      const cosR = Math.cos(rotY || 0);
      const sinR = Math.sin(rotY || 0);
      const corners = [
        [-halfW, -halfD],
        [halfW, -halfD],
        [halfW, halfD],
        [-halfW, halfD],
      ];
      const poly = corners.map((c) => [
        cx + c[0] * cosR + c[1] * sinR,
        cz - c[0] * sinR + c[1] * cosR,
      ]);
      return addSolidPolygon(poly, kind || 'box', id);
    }

    function addCircleCollider(x, z, r, kind) {
      if (!(r > 0)) return;
      const obj = { x, z, r, kind: kind || 'circle', _stamp: 0 };
      circleColliders.push(obj);
      const pad = r + 1.2;
      const c0 = Math.floor((x - pad) / GRID_CELL);
      const c1 = Math.floor((x + pad) / GRID_CELL);
      const r0 = Math.floor((z - pad) / GRID_CELL);
      const r1 = Math.floor((z + pad) / GRID_CELL);
      for (let gx = c0; gx <= c1; gx++) {
        for (let gz = r0; gz <= r1; gz++) {
          const key = gx + ',' + gz;
          let arr = circleGrid.get(key);
          if (!arr) { arr = []; circleGrid.set(key, arr); }
          arr.push(obj);
        }
      }
      return obj;
    }

    data.buildings.forEach((b) => {
      if (b.corePolygons && b.corePolygons.length) {
        b.corePolygons.forEach((cp, ci) => {
          addSolidPolygon(cp, 'buildingCore', b.id + '_CORE_' + ci);
        });
      } else if (b.corePolygon) {
        addSolidPolygon(b.corePolygon, 'buildingCore', b.id);
      }
    });

    if (data.water && data.water.outer) {
      addSolidPolygon(data.water.outer, 'water', 'WATER_POND');
    }

    (data.contextBuildings || []).forEach((cb) => {
      addSolidPolygon(cb.polygon, 'context', 'CTX_' + cb.osmId);
    });

    // Walkable outer bounds spanning Q, K, and J zones (including perimeter municipal roads)
    const mb = (data.meta && data.meta.bounds) || {};
    const walkBounds = {
      minX: typeof mb.minX === 'number' ? mb.minX - 18 : -668,
      maxX: typeof mb.maxX === 'number' ? mb.maxX + 6 : 400,
      minZ: typeof mb.minZ === 'number' ? mb.minZ - 18 : -738,
      maxZ: typeof mb.maxZ === 'number' ? mb.maxZ + 2 : 306,
    };

    // Multi-parcel metadata (M / K / J)
    const parcelMeta = (data.parcels && data.parcels.length
      ? data.parcels
      : [{ id: 'M', name: 'M区（环保园核心区）', polygon: data.parcel }]
    ).map((pc) => ({
      id: pc.id,
      name: pc.name,
      polygon: pc.polygon,
      bbox: computeBBox(pc.polygon),
    }));

    function getStrictParcelId(x, z) {
      for (let i = 0; i < parcelMeta.length; i++) {
        const pc = parcelMeta[i];
        const bb = pc.bbox;
        if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
        if (pointInPolygon(x, z, pc.polygon)) return pc.id;
      }
      return null;
    }

    function isInsideAnyParcel(x, z) {
      for (let i = 0; i < parcelMeta.length; i++) {
        const pc = parcelMeta[i];
        const bb = pc.bbox;
        if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
        if (pointInPolygon(x, z, pc.polygon)) return true;
      }
      return false;
    }

    // Real 30m Terrarium DEM macro elevation bilinear sampler
    // Plus smooth C1 grading plateau aligning Q14 & the Q13/Q14 north courtyard to flat campus datum (y = 0)
    const dem = data.terrain || null;
    let terrainHeightProvider = null;
    let roadSurfaceProvider = null;

    function getQ14PlateauFlattenWeight(x, z) {
      const dx = x < 6 ? 6 - x : (x > 114 ? x - 114 : 0);
      const dz = z < -213 ? -213 - z : (z > -100 ? z - (-100) : 0);
      const d = Math.hypot(dx, dz);
      const feather = 32;
      if (d >= feather) return 0;
      const t = d / feather;
      return 1 - t * t * (3 - 2 * t);
    }

    function getDemHeight(x, z) {
      if (!dem || !dem.heights) return 0;
      const u = (x - dem.minX) / (dem.maxX - dem.minX) * (dem.cols - 1);
      const v = (z - dem.minZ) / (dem.maxZ - dem.minZ) * (dem.rows - 1);
      const c0 = Math.max(0, Math.min(dem.cols - 2, Math.floor(u)));
      const r0 = Math.max(0, Math.min(dem.rows - 2, Math.floor(v)));
      const fu = Math.max(0, Math.min(1, u - c0));
      const fv = Math.max(0, Math.min(1, v - r0));
      const i00 = r0 * dem.cols + c0;
      const h00 = dem.heights[i00];
      const h10 = dem.heights[i00 + 1];
      const h01 = dem.heights[i00 + dem.cols];
      const h11 = dem.heights[i00 + dem.cols + 1];
      const h0 = h00 + (h10 - h00) * fu;
      const h1 = h01 + (h11 - h01) * fu;
      const rawH = h0 + (h1 - h0) * fv;
      const fw = getQ14PlateauFlattenWeight(x, z);
      return fw > 0 ? rawH * (1 - fw) : rawH;
    }

    function setTerrainHeightProvider(fn) {
      terrainHeightProvider = typeof fn === 'function' ? fn : null;
    }

    function setRoadSurfaceProvider(fn) {
      roadSurfaceProvider = typeof fn === 'function' ? fn : null;
    }

    function getTerrainHeight(x, z) {
      if (terrainHeightProvider) {
        const y = terrainHeightProvider(x, z);
        if (typeof y === 'number' && !Number.isNaN(y)) return y;
      }
      return getDemHeight(x, z);
    }

    function getRoadHeight(x, z, fallbackLift) {
      if (roadSurfaceProvider) {
        const y = roadSurfaceProvider(x, z);
        if (typeof y === 'number' && !Number.isNaN(y)) return y;
      }
      const lift = typeof fallbackLift === 'number' ? fallbackLift : 0.12;
      return getTerrainHeight(x, z) + lift;
    }

    // Single source of truth for building plinth base & visible apron top elevation (shared with buildings.js)
    const APRON_LOCAL_TOP = 0.14;
    const MAX_PLINTH_STEP_UP = 0.68;
    const plinthStairs = [];

    function computeBuildingBaseY(b) {
      if (!b || b.id === 'Q13') return 0;
      const poly = b.polygon;
      if (!poly || poly.length < 3) {
        return b.center ? getDemHeight(b.center[0], b.center[1]) : 0;
      }
      const centerDem = b.center
        ? getDemHeight(b.center[0], b.center[1])
        : getDemHeight(poly[0][0], poly[0][1]);
      let maxCornerH = centerDem;
      let maxFootprintDem = centerDem;
      const bb = computeBBox(poly);

      // Sample all polygon vertices and perimeter edges (~0.5m step)
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const vh = getDemHeight(a[0], a[1]);
        if (vh > maxCornerH) maxCornerH = vh;
        if (vh > maxFootprintDem) maxFootprintDem = vh;
        const next = poly[(i + 1) % poly.length];
        const edgeLen = Math.hypot(next[0] - a[0], next[1] - a[1]);
        const steps = Math.max(1, Math.ceil(edgeLen / 0.5));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const eh = getDemHeight(a[0] + (next[0] - a[0]) * t, a[1] + (next[1] - a[1]) * t);
          if (eh > maxFootprintDem) maxFootprintDem = eh;
        }
      }

      // Sample exact DEM grid nodes inside footprint & edge intersections with DEM grid lines
      // (a bilinear DEM patch achieves its maximum on DEM grid nodes, polygon vertices, or polygon edges)
      if (dem && dem.heights && dem.cols > 1 && dem.rows > 1) {
        const stepX = (dem.maxX - dem.minX) / (dem.cols - 1);
        const stepZ = (dem.maxZ - dem.minZ) / (dem.rows - 1);
        const cStart = Math.max(0, Math.ceil((bb.minX - dem.minX) / stepX));
        const cEnd = Math.min(dem.cols - 1, Math.floor((bb.maxX - dem.minX) / stepX));
        const rStart = Math.max(0, Math.ceil((bb.minZ - dem.minZ) / stepZ));
        const rEnd = Math.min(dem.rows - 1, Math.floor((bb.maxZ - dem.minZ) / stepZ));
        for (let r = rStart; r <= rEnd; r++) {
          const gz = dem.minZ + r * stepZ;
          for (let c = cStart; c <= cEnd; c++) {
            const gx = dem.minX + c * stepX;
            if (pointInPolygon(gx, gz, poly)) {
              const nh = getDemHeight(gx, gz);
              if (nh > maxFootprintDem) maxFootprintDem = nh;
            }
          }
        }
        // Check exact intersections of polygon edges with DEM vertical/horizontal grid lines
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const bPt = poly[(i + 1) % poly.length];
          const dx = bPt[0] - a[0];
          const dz = bPt[1] - a[1];
          if (Math.abs(dx) > 1e-6) {
            const eMinX = Math.min(a[0], bPt[0]);
            const eMaxX = Math.max(a[0], bPt[0]);
            const cs = Math.max(0, Math.ceil((eMinX - dem.minX) / stepX));
            const ce = Math.min(dem.cols - 1, Math.floor((eMaxX - dem.minX) / stepX));
            for (let c = cs; c <= ce; c++) {
              const gx = dem.minX + c * stepX;
              const t = (gx - a[0]) / dx;
              if (t > 0 && t < 1) {
                const ih = getDemHeight(gx, a[1] + dz * t);
                if (ih > maxFootprintDem) maxFootprintDem = ih;
              }
            }
          }
          if (Math.abs(dz) > 1e-6) {
            const eMinZ = Math.min(a[1], bPt[1]);
            const eMaxZ = Math.max(a[1], bPt[1]);
            const rs = Math.max(0, Math.ceil((eMinZ - dem.minZ) / stepZ));
            const re = Math.min(dem.rows - 1, Math.floor((eMaxZ - dem.minZ) / stepZ));
            for (let r = rs; r <= re; r++) {
              const gz = dem.minZ + r * stepZ;
              const t = (gz - a[1]) / dz;
              if (t > 0 && t < 1) {
                const ih = getDemHeight(a[0] + dx * t, gz);
                if (ih > maxFootprintDem) maxFootprintDem = ih;
              }
            }
          }
        }
      }

      // Also sample interior footprint grid points (~2m step)
      for (let gx = bb.minX; gx <= bb.maxX; gx += 2.0) {
        for (let gz = bb.minZ; gz <= bb.maxZ; gz += 2.0) {
          if (pointInPolygon(gx, gz, poly)) {
            const ih = getDemHeight(gx, gz);
            if (ih > maxFootprintDem) maxFootprintDem = ih;
          }
        }
      }

      let bBaseY = Math.max(centerDem, maxFootprintDem - 0.10);
      const hasHoles = !!(b.holes && b.holes.length);
      const isExhibition = b.type === 'exhibition';
      if (hasHoles || isExhibition) {
        bBaseY = Math.max(bBaseY, Math.min(centerDem + 0.45, maxCornerH + 0.06));
      }
      return bBaseY;
    }

    // Precompute building upper-shell bboxes, plinth heights & inner courtyard bboxes for fast lookup
    const buildingBaseYMap = new Map();
    const buildingApronYMap = new Map();
    const bldMeta = data.buildings.map((b) => {
      const bb = computeBBox(b.polygon);
      const baseY = computeBuildingBaseY(b);
      const apronY = b.id === 'Q13' ? 0 : baseY + APRON_LOCAL_TOP;
      buildingBaseYMap.set(b.id, baseY);
      buildingApronYMap.set(b.id, apronY);
      return {
        id: b.id,
        zone: b.zone || 'M',
        name: b.name,
        shortName: b.shortName,
        center: b.center,
        polygon: b.polygon,
        holes: (b.holes || []).map((hp) => ({ poly: hp, bbox: computeBBox(hp) })),
        innerCourtyards: (b.innerCourtyards || []).map((ic) => ({
          name: ic.name,
          center: ic.center,
          poly: ic.polygon,
          bbox: computeBBox(ic.polygon),
        })),
        bbox: bb,
        baseY,
        apronY,
      };
    });

    function addPlinthStair(spec) {
      if (!spec || !(spec.depth > 0) || !(spec.halfW > 0)) return;
      const ox = spec.ox, oz = spec.oz;
      const nx = spec.nx, nz = spec.nz;
      const tx = spec.tx, tz = spec.tz;
      const hw = spec.halfW;
      const d = spec.depth;
      const corners = [
        [ox - tx * hw, oz - tz * hw],
        [ox + tx * hw, oz + tz * hw],
        [ox - tx * hw + nx * d, oz - tz * hw + nz * d],
        [ox + tx * hw + nx * d, oz + tz * hw + nz * d],
      ];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < 4; i++) {
        if (corners[i][0] < minX) minX = corners[i][0];
        if (corners[i][0] > maxX) maxX = corners[i][0];
        if (corners[i][1] < minZ) minZ = corners[i][1];
        if (corners[i][1] > maxZ) maxZ = corners[i][1];
      }
      plinthStairs.push({
        bldId: spec.bldId || '',
        ox, oz,
        nx, nz,
        tx, tz,
        halfW: hw,
        depth: d,
        apronY: spec.apronY,
        footYNeg: spec.footYNeg,
        footYPos: spec.footYPos,
        minX, maxX, minZ, maxZ,
      });
    }

    function samplePlinthStair(x, z, padU, padVNeg, padVPos) {
      const pu = padU || 0;
      const pvn = padVNeg || 0;
      const pvp = padVPos || 0;
      let best = null;
      let bestY = -Infinity;
      for (let i = 0; i < plinthStairs.length; i++) {
        const st = plinthStairs[i];
        if (x < st.minX - pu - pvn - pvp - 0.5 || x > st.maxX + pu + pvn + pvp + 0.5 ||
            z < st.minZ - pu - pvn - pvp - 0.5 || z > st.maxZ + pu + pvn + pvp + 0.5) {
          continue;
        }
        const dx = x - st.ox;
        const dz = z - st.oz;
        const u = dx * st.tx + dz * st.tz;
        const v = dx * st.nx + dz * st.nz;
        if (Math.abs(u) <= st.halfW + pu && v >= -pvn && v <= st.depth + pvp) {
          const t = Math.max(0, Math.min(1, v / st.depth));
          const uFrac = Math.max(0, Math.min(1, (u + st.halfW) / (st.halfW * 2)));
          const footY = st.footYNeg + (st.footYPos - st.footYNeg) * uFrac;
          const y = st.apronY + (footY - st.apronY) * t;
          if (y > bestY) {
            bestY = y;
            best = { stair: st, y, u, v, t };
          }
        }
      }
      return best;
    }

    function getBuildingBaseY(buildingOrId) {
      if (!buildingOrId) return 0;
      if (typeof buildingOrId === 'string') {
        return buildingBaseYMap.has(buildingOrId) ? buildingBaseYMap.get(buildingOrId) : 0;
      }
      if (buildingOrId.id && buildingBaseYMap.has(buildingOrId.id)) {
        return buildingBaseYMap.get(buildingOrId.id);
      }
      return computeBuildingBaseY(buildingOrId);
    }

    function getBuildingApronY(buildingOrId) {
      if (!buildingOrId) return 0;
      if (typeof buildingOrId === 'string') {
        if (buildingApronYMap.has(buildingOrId)) return buildingApronYMap.get(buildingOrId);
        return buildingOrId === 'Q13' ? 0 : APRON_LOCAL_TOP;
      }
      if (buildingOrId.id && buildingApronYMap.has(buildingOrId.id)) {
        return buildingApronYMap.get(buildingOrId.id);
      }
      if (buildingOrId.id === 'Q13') return 0;
      return computeBuildingBaseY(buildingOrId) + APRON_LOCAL_TOP;
    }

    const parkMeta = (data.parks || []).map((p) => ({
      name: p.name,
      polygon: p.polygon,
      bbox: computeBBox(p.polygon),
    }));

    // Named roads for location banner + precomputed bboxes & render lift for fast ground-height sync
    const namedRoads = (data.roads || []).filter((r) => r.name && r.points.length >= 2);
    const roadLiftByType = {
      arterial: 0.172,
      street: 0.148,
      campus_road: 0.128,
      campus_ring: 0.108,
      footway: 0.086,
    };
    const allRoads = (data.roads || []).filter((r) => r.points.length >= 2).map((r) => {
      const bb = computeBBox(r.points);
      const pad = (r.width || 6) * 0.55 + 0.5;
      return {
        ...r,
        _bb: { minX: bb.minX - pad, maxX: bb.maxX + pad, minZ: bb.minZ - pad, maxZ: bb.maxZ + pad },
        _halfW: (r.width || 6) * 0.52,
        _lift: roadLiftByType[r.type] || 0.108,
      };
    });

    // Boardwalk zone inside sunken B1 waterside basin (west of Q13, east of pond)
    const boardwalkZone = { minX: -9.5, maxX: 1.5, minZ: -64.5, maxZ: -36.5 };

    // Real Huawei Q13 elevation topology:
    // - Whole campus & Q13 1F Main Entrance (south side) are flat at y = 0 (NO stairs at Q13 main door!)
    // - Central Pond & Q13 west waterside B1 entrance sit in a real sunken waterside basin at y = -2.2m
    // - Grand exterior staircases connect B1 (-2.2m) up to 1F campus ground (0m)!
    // - Q13 north bay facing Q14 features an elevated terrace (+2.2m) with a downward grand staircase to Q14 level (0m)!
    const SINK_DEPTH = 2.2;
    const SINK = { minX: -66.5, maxX: 12.8, minZ: -78.0, maxZ: -21.5, y: -SINK_DEPTH };
    const sinkStairs = {
      // Main B1->1F staircase: exit Q13 B1 door, walk south up stairs (-2.2m -> 0m), then walk flat east to Q13 1F main door!
      southExit: { minX: 2.2, maxX: 11.4, zLow: -36.5, zHigh: -21.5 },
      // North entry grand steps: walk down from 1F north plaza (0m -> -2.2m) to waterside & ducks!
      northEntry: { minX: -8.5, maxX: 5.5, zHigh: -78.0, zLow: -65.0 },
    };
    const Q13_NORTH_TERRACE_Y = 2.2;
    const q13NorthTerrace = { minX: 47.8, maxX: 66.4, minZ: -80.5, maxZ: -63.8, y: Q13_NORTH_TERRACE_Y };
    const q13NorthStairs = { minX: 51.6, maxX: 62.6, zHigh: -80.5, zLow: -95.0 };

    function getGroundHeight(x, z) {
      // 0. Q13 north-facing elevated terrace (+2.2m) & downward grand staircase toward Q14 courtyard (0m)
      if (x >= q13NorthTerrace.minX && x <= q13NorthTerrace.maxX &&
          z >= q13NorthTerrace.minZ && z <= q13NorthTerrace.maxZ) {
        return Q13_NORTH_TERRACE_Y;
      }
      if (x >= q13NorthStairs.minX && x <= q13NorthStairs.maxX &&
          z >= q13NorthStairs.zLow && z <= q13NorthStairs.zHigh) {
        const t = (q13NorthStairs.zHigh - z) / (q13NorthStairs.zHigh - q13NorthStairs.zLow);
        return Q13_NORTH_TERRACE_Y * (1 - Math.max(0, Math.min(1, t)));
      }
      // 1. South-east B1->1F grand staircase (climbs south from z=-36.5 at -2.2m up to z=-21.5 at 0m)
      const se = sinkStairs.southExit;
      if (x >= se.minX && x <= se.maxX && z >= se.zLow && z <= se.zHigh) {
        const t = (z - se.zLow) / (se.zHigh - se.zLow);
        return -SINK_DEPTH * (1 - Math.max(0, Math.min(1, t)));
      }
      // 2. North 1F->B1 grand steps (descends south from z=-78.0 at 0m down to z=-65.0 at -2.2m)
      const ne = sinkStairs.northEntry;
      if (x >= ne.minX && x <= ne.maxX && z >= ne.zHigh && z <= ne.zLow) {
        const t = (z - ne.zHigh) / (ne.zLow - ne.zHigh);
        return -SINK_DEPTH * Math.max(0, Math.min(1, t));
      }
      // 3. Inside sunken B1 waterside basin (wooden boardwalk deck top sits +0.14m above basin floor!)
      if (x >= SINK.minX && x <= SINK.maxX && z >= SINK.minZ && z <= SINK.maxZ) {
        if (x >= boardwalkZone.minX && x <= boardwalkZone.maxX && z >= boardwalkZone.minZ && z <= boardwalkZone.maxZ) {
          return SINK.y + 0.14;
        }
        return SINK.y;
      }
      // 4. Inside any non-Q13 building footprint -> exact raised plinth/apron top (colonnades + inner courtyards)
      for (let i = 0; i < bldMeta.length; i++) {
        const b = bldMeta[i];
        if (b.id === 'Q13') continue;
        const bb = b.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, b.polygon)) {
          return b.apronY;
        }
      }
      // 5. Real 30m Terrarium DEM terrain mesh elevation + road / stone plaza surface lift
      const terrainY = getTerrainHeight(x, z);
      let h = terrainY;
      // Flat sunken-rim stone plaza (matches road-aligned rimPlazaOuter in environment.js, top at y = 0.06)
      if ((x >= -53.2 && x <= 14.0 && z >= -101.5 && z <= -78.0)
        || (x >= -68.5 && x <= -66.0 && z >= -81.0 && z <= -15.6)
        || (x >= -68.5 && x <= 76.5 && z >= -21.5 && z <= -4.1)) {
        if (h < 0.06) h = 0.06;
      }
      // Q13 north stair foot granite approach pad (+0.04m, seamlessly connecting to Q13/Q14 courtyard)
      if (x >= 50.0 && x <= 64.2 && z >= -103.5 && z <= -94.8) {
        if (h < 0.04) h = 0.04;
      }
      // K-EXH draped arrival plaza (+0.045)
      if (x >= -15 && x <= 99 && z >= -366 && z <= -324) {
        h += 0.045;
      }
      // Road surface lift (exact injected road mesh provider when available, else fallback lift)
      if (roadSurfaceProvider) {
        const roadY = roadSurfaceProvider(x, z);
        if (typeof roadY === 'number' && !Number.isNaN(roadY) && roadY > h) {
          h = roadY;
        }
      } else {
        let bestLift = 0;
        for (let i = 0; i < allRoads.length; i++) {
          const r = allRoads[i];
          if (r.id === 'R27' || r._lift <= bestLift) continue;
          const bb = r._bb;
          if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
          for (let k = 0; k < r.points.length - 1; k++) {
            const a = r.points[k], b = r.points[k + 1];
            if (distToSegment(x, z, a[0], a[1], b[0], b[1]) <= r._halfW) {
              bestLift = r._lift;
              break;
            }
          }
        }
        if (bestLift > 0) {
          const demRoadY = terrainY + bestLift;
          if (demRoadY > h) h = demRoadY;
        }
      }
      // 6. Visible granite entrance staircases outside non-Q13 building plinths (1:1 match to rendered steps)
      const stairHit = samplePlinthStair(x, z, 0, 0, 0);
      if (stairHit && stairHit.y > h) {
        h = stairHit.y;
      }
      return h;
    }

    // Thin safety glass railing / retaining-wall barriers along sunken perimeter drop-offs (leaving both stair mouths wide open!)
    const sunkenBarriers = [
      // North rim west of northEntry stairs
      [[-66.7, -78.2], [-8.5, -78.2], [-8.5, -77.8], [-66.7, -77.8]],
      // North rim east of northEntry stairs
      [[5.5, -78.2], [12.8, -78.2], [12.8, -77.8], [5.5, -77.8]],
      // West rim
      [[-66.7, -78.2], [-66.3, -78.2], [-66.3, -21.3], [-66.7, -21.3]],
      // South rim west of southExit stairs
      [[-66.7, -21.7], [2.2, -21.7], [2.2, -21.3], [-66.7, -21.3]],
      // West & East cheek glass railings of southExit B1->1F staircase
      [[2.0, -36.5], [2.4, -36.5], [2.4, -21.5], [2.0, -21.5]],
      [[11.05, -36.5], [11.45, -36.5], [11.45, -21.5], [11.05, -21.5]],
      // Side cheek walls & center glass divider railing of northEntry stairs
      [[-8.7, -78.0], [-8.3, -78.0], [-8.3, -65.0], [-8.7, -65.0]],
      [[-1.68, -78.0], [-1.32, -78.0], [-1.32, -65.0], [-1.68, -65.0]],
      [[5.3, -78.0], [5.7, -78.0], [5.7, -65.0], [5.3, -65.0]],
      // B1 wooden boardwalk waterside steel balustrade railing
      [[-9.22, -64.0], [-8.88, -64.0], [-8.88, -37.0], [-9.22, -37.0]],
    ];
    sunkenBarriers.forEach((poly, i) => {
      addSolidPolygon(poly, 'railing', 'SINK_RAIL_' + i);
    });

    // Q13 north elevated terrace perimeter walls/glass railings & downward stair cheek barriers
    // (leaving the 11.0m north stair mouth x=[51.6..62.6] completely open!)
    const q13NorthBarriers = [
      [[47.6, -80.7], [48.0, -80.7], [48.0, -64.0], [47.6, -64.0]],
      [[66.2, -80.7], [66.6, -80.7], [66.6, -64.0], [66.2, -64.0]],
      [[47.6, -80.7], [51.8, -80.7], [51.8, -80.3], [47.6, -80.3]],
      [[62.4, -80.7], [66.6, -80.7], [66.6, -80.3], [62.4, -80.3]],
      [[51.4, -95.0], [51.8, -95.0], [51.8, -80.5], [51.4, -80.5]],
      [[62.4, -95.0], [62.8, -95.0], [62.8, -80.5], [62.4, -80.5]],
    ];
    q13NorthBarriers.forEach((poly, i) => {
      addSolidPolygon(poly, 'railing', 'Q13_NORTH_RAIL_' + i);
    });

    // Colonnade columns: match exact rendered base radius per building type (buildings.js: 0.46/0.42/0.36 * 1.28)
    data.buildings.forEach((b) => {
      const colR = b.type === 'exhibition' ? 0.62 : (b.type === 'amenity' ? 0.56 : 0.50);
      (b.columns || []).forEach((c) => {
        addCircleCollider(c[0], c[1], colR, 'column');
      });
    });
    // Courtyard central planters as smooth circular colliders
    (data.courtyards || []).forEach((ct) => {
      addCircleCollider(ct.center[0], ct.center[1], 4.48, 'planter');
    });
    // Hollow building inner courtyard planters (Q5/Q6/Q7/Q9 — matches buildings.js pRad + 0.15 base)
    data.buildings.forEach((b) => {
      (b.innerCourtyards || []).forEach((ic) => {
        const minDim = Math.min(ic.width || 12, ic.depth || 12);
        const pRad = Math.min(2.5, minDim * 0.15);
        addCircleCollider(ic.center[0], ic.center[1], pRad + 0.20, 'planter');
      });
    });

    // Waterside plaza ornamental flowerbeds (matching environment.js north/south 1F plaza beds)
    const plazaBedRects = [
      [[-25.6, -95.3], [-14.4, -95.3], [-14.4, -92.7], [-25.6, -92.7]],
      [[-45.6, -95.3], [-34.4, -95.3], [-34.4, -92.7], [-45.6, -92.7]],
      [[-19.6, -18.3], [-8.4, -18.3], [-8.4, -15.7], [-19.6, -15.7]],
    ];
    plazaBedRects.forEach((poly, i) => {
      addSolidPolygon(poly, 'planter', 'FLOWERBED_' + i);
    });

    // Q13 1F Main Entrance oval flowerbed + perimeter bollards inside the R13 drop-off loop (55.5, 1.2, rot=-0.07)
    const q13FlowerPoly = [];
    const fCos = Math.cos(0.07), fSin = Math.sin(0.07);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const lx = Math.cos(a) * 14.65;
      const lz = Math.sin(a) * 5.4;
      q13FlowerPoly.push([55.5 + lx * fCos - lz * fSin, 1.2 + lx * fSin + lz * fCos]);
    }
    addSolidPolygon(q13FlowerPoly, 'planter', 'Q13_FRONT_FLOWERBED');

    /* Push circle (x, z, radius) out of all solid polygons + circular obstacles (columns/trees/lamps/shrubs/etc.) + bounds */
    function resolvePosition(x, z, radius, prevX, prevZ, currentY) {
      let px = x;
      let pz = z;
      let hit = false;
      let nxSum = 0;
      let nzSum = 0;
      const hasPrev = typeof prevX === 'number' && typeof prevZ === 'number';
      const hasY = typeof currentY === 'number' && !Number.isNaN(currentY);

      for (let iter = 0; iter < 3; iter++) {
        let iterHit = false;
        const pad = radius + 1.0;
        const c0 = Math.floor((px - pad) / GRID_CELL);
        const c1 = Math.floor((px + pad) / GRID_CELL);
        const r0 = Math.floor((pz - pad) / GRID_CELL);
        const r1 = Math.floor((pz + pad) / GRID_CELL);

        // 1. Solid polygons via spatial hash
        visitStamp++;
        const sStamp = visitStamp;
        for (let gx = c0; gx <= c1; gx++) {
          for (let gz = r0; gz <= r1; gz++) {
            const arr = solidGrid.get(gx + ',' + gz);
            if (!arr) continue;
            for (let s = 0; s < arr.length; s++) {
              const obj = arr[s];
              if (obj._stamp === sStamp) continue;
              obj._stamp = sStamp;
              const bb = obj.bbox;
              if (px < bb.minX - radius - 0.5 || px > bb.maxX + radius + 0.5 ||
                  pz < bb.minZ - radius - 0.5 || pz > bb.maxZ + radius + 0.5) {
                continue;
              }
              const poly = obj.poly;
              const inside = pointInPolygon(px, pz, poly);
              let bestDistSq = Infinity;
              let bestX = px;
              let bestZ = pz;
              for (let i = 0; i < poly.length; i++) {
                const a = poly[i];
                const b = poly[(i + 1) % poly.length];
                const res = closestPointOnSegment(px, pz, a[0], a[1], b[0], b[1]);
                if (res.distSq < bestDistSq) {
                  bestDistSq = res.distSq;
                  bestX = res.x;
                  bestZ = res.z;
                }
              }
              const dist = Math.sqrt(bestDistSq);
              if (inside) {
                const dx = bestX - px;
                const dz = bestZ - pz;
                const len = Math.sqrt(dx * dx + dz * dz) || 1e-4;
                const nx = dx / len;
                const nz = dz / len;
                px = bestX + nx * (radius + 0.04);
                pz = bestZ + nz * (radius + 0.04);
                nxSum += nx;
                nzSum += nz;
                hit = true;
                iterHit = true;
              } else if (dist < radius) {
                const dx = px - bestX;
                const dz = pz - bestZ;
                const len = Math.sqrt(dx * dx + dz * dz) || 1e-4;
                const nx = dx / len;
                const nz = dz / len;
                const push = radius - dist + 0.01;
                px += nx * push;
                pz += nz * push;
                nxSum += nx;
                nzSum += nz;
                hit = true;
                iterHit = true;
              }
            }
          }
        }

        // 1.5. Tall building plinth retaining walls & upper staircase side faces (block walking straight up sheer >0.68m drops)
        if (hasY) {
          const onStair = samplePlinthStair(px, pz, 0.15, 0.85, 0.25);
          const stairBldId = onStair ? onStair.stair.bldId : '';
          for (let i = 0; i < bldMeta.length; i++) {
            const b = bldMeta[i];
            if (b.id === 'Q13' || b.id === stairBldId) continue;
            if (b.apronY - currentY <= MAX_PLINTH_STEP_UP) continue;
            const bb = b.bbox;
            if (px < bb.minX - radius - 0.5 || px > bb.maxX + radius + 0.5 ||
                pz < bb.minZ - radius - 0.5 || pz > bb.maxZ + radius + 0.5) {
              continue;
            }
            const poly = b.polygon;
            const inside = pointInPolygon(px, pz, poly);
            let bestDistSq = Infinity;
            let bestX = px;
            let bestZ = pz;
            for (let k = 0; k < poly.length; k++) {
              const a = poly[k];
              const c = poly[(k + 1) % poly.length];
              const res = closestPointOnSegment(px, pz, a[0], a[1], c[0], c[1]);
              if (res.distSq < bestDistSq) {
                bestDistSq = res.distSq;
                bestX = res.x;
                bestZ = res.z;
              }
            }
            const dist = Math.sqrt(bestDistSq);
            if (inside) {
              const dx = bestX - px;
              const dz = bestZ - pz;
              const len = Math.sqrt(dx * dx + dz * dz) || 1e-4;
              const nx = dx / len;
              const nz = dz / len;
              px = bestX + nx * (radius + 0.04);
              pz = bestZ + nz * (radius + 0.04);
              nxSum += nx;
              nzSum += nz;
              hit = true;
              iterHit = true;
            } else if (dist < radius) {
              const dx = px - bestX;
              const dz = pz - bestZ;
              const len = Math.sqrt(dx * dx + dz * dz) || 1e-4;
              const nx = dx / len;
              const nz = dz / len;
              const push = radius - dist + 0.01;
              px += nx * push;
              pz += nz * push;
              nxSum += nx;
              nzSum += nz;
              hit = true;
              iterHit = true;
            }
          }
          // Block entering the tall upper side faces of an entrance staircase laterally from lower ground
          for (let i = 0; i < plinthStairs.length; i++) {
            const st = plinthStairs[i];
            if (px < st.minX - radius - 0.5 || px > st.maxX + radius + 0.5 ||
                pz < st.minZ - radius - 0.5 || pz > st.maxZ + radius + 0.5) {
              continue;
            }
            const dx = px - st.ox;
            const dz = pz - st.oz;
            const u = dx * st.tx + dz * st.tz;
            const v = dx * st.nx + dz * st.nz;
            if (v < 0 || v > st.depth) continue;
            const t = Math.max(0, Math.min(1, v / st.depth));
            const uFrac = Math.max(0, Math.min(1, (u + st.halfW) / (st.halfW * 2)));
            const footY = st.footYNeg + (st.footYPos - st.footYNeg) * uFrac;
            const stairY = st.apronY + (footY - st.apronY) * t;
            if (stairY - currentY <= MAX_PLINTH_STEP_UP) continue;
            const limU = st.halfW + radius;
            if (Math.abs(u) < limU) {
              let side = u >= 0 ? 1 : -1;
              if (hasPrev) {
                const prevU = (prevX - st.ox) * st.tx + (prevZ - st.oz) * st.tz;
                if (Math.abs(prevU) > 1e-4) side = prevU >= 0 ? 1 : -1;
              }
              const push = limU - Math.abs(u) + 0.01;
              px += st.tx * side * push;
              pz += st.tz * side * push;
              nxSum += st.tx * side;
              nzSum += st.tz * side;
              hit = true;
              iterHit = true;
            }
          }
        }

        // 2. Circular obstacles via spatial hash (columns, trees, shrubs, lamp poles, sign poles, planters, potted shrubs)
        visitStamp++;
        const cStamp = visitStamp;
        for (let gx = c0; gx <= c1; gx++) {
          for (let gz = r0; gz <= r1; gz++) {
            const arr = circleGrid.get(gx + ',' + gz);
            if (!arr) continue;
            for (let i = 0; i < arr.length; i++) {
              const col = arr[i];
              if (col._stamp === cStamp) continue;
              col._stamp = cStamp;
              const dx = px - col.x;
              const dz = pz - col.z;
              const minDist = radius + col.r;
              if (Math.abs(dx) > minDist || Math.abs(dz) > minDist) continue;
              const d2 = dx * dx + dz * dz;
              if (d2 < minDist * minDist) {
                const d = Math.sqrt(d2);
                let nx, nz;
                if (d > 1e-5) {
                  nx = dx / d;
                  nz = dz / d;
                } else if (hasPrev) {
                  const pdx = prevX - col.x;
                  const pdz = prevZ - col.z;
                  const pd = Math.hypot(pdx, pdz);
                  nx = pd > 1e-5 ? pdx / pd : 1;
                  nz = pd > 1e-5 ? pdz / pd : 0;
                } else {
                  nx = 1;
                  nz = 0;
                }
                const push = minDist - d + 0.008;
                px += nx * push;
                pz += nz * push;
                nxSum += nx;
                nzSum += nz;
                hit = true;
                iterHit = true;
              }
            }
          }
        }

        if (!iterHit) break;
      }

      // 3. Soft world walking perimeter
      if (px < walkBounds.minX) { px = walkBounds.minX; nxSum += 1; hit = true; }
      if (px > walkBounds.maxX) { px = walkBounds.maxX; nxSum -= 1; hit = true; }
      if (pz < walkBounds.minZ) { pz = walkBounds.minZ; nzSum += 1; hit = true; }
      if (pz > walkBounds.maxZ) { pz = walkBounds.maxZ; nzSum -= 1; hit = true; }

      const nLen = Math.hypot(nxSum, nzSum);
      return {
        x: px,
        z: pz,
        hit,
        nx: nLen > 1e-6 ? nxSum / nLen : 0,
        nz: nLen > 1e-6 ? nzSum / nLen : 0,
      };
    }

    /* Check if point is near ground for surface audio & UI */
    function getSurfaceType(x, z) {
      // Boardwalk beside pond inside sunken B1 basin
      if (x >= boardwalkZone.minX && x <= boardwalkZone.maxX &&
          z >= boardwalkZone.minZ && z <= boardwalkZone.maxZ) {
        return 'wood';
      }
      if (getGroundHeight(x, z) < -0.05) {
        return 'stone';
      }
      // Q13 north elevated terrace, downward staircase & approach pad -> stone
      if ((x >= q13NorthTerrace.minX && x <= q13NorthTerrace.maxX && z >= q13NorthTerrace.minZ && z <= q13NorthTerrace.maxZ)
        || (x >= q13NorthStairs.minX && x <= q13NorthStairs.maxX && z >= q13NorthStairs.zLow && z <= q13NorthStairs.zHigh)
        || (x >= 50.0 && x <= 64.2 && z >= -103.5 && z <= -94.8)) {
        return 'stone';
      }
      // Visible building entrance staircases -> stone
      if (samplePlinthStair(x, z, 0.2, 0.2, 0.2)) {
        return 'stone';
      }
      // Roads
      for (let i = 0; i < allRoads.length; i++) {
        const r = allRoads[i];
        const halfW = r.width * 0.55;
        for (let k = 0; k < r.points.length - 1; k++) {
          const a = r.points[k];
          const b = r.points[k + 1];
          if (distToSegment(x, z, a[0], a[1], b[0], b[1]) <= halfW) {
            return r.type === 'footway' ? 'stone' : 'asphalt';
          }
        }
      }
      // Central parks
      for (let i = 0; i < parkMeta.length; i++) {
        const p = parkMeta[i];
        const bb = p.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (pointInPolygon(x, z, p.polygon)) return 'grass';
        }
      }
      // K-EXH south front arrival plaza -> stone
      if (x >= -18 && x <= 105 && z >= -368 && z <= -320) {
        return 'stone';
      }
      // Under building colonnade, hollow inner courtyard, or courtyard plaza -> stone
      for (let i = 0; i < bldMeta.length; i++) {
        const b = bldMeta[i];
        const bb = b.bbox;
        if (x >= bb.minX - 18 && x <= bb.maxX + 18 && z >= bb.minZ - 18 && z <= bb.maxZ + 18) {
          if (pointInPolygon(x, z, b.polygon) || distToPolygonEdges(x, z, b.polygon) < 12) {
            return 'stone';
          }
        }
      }
      return 'grass';
    }

    function getExternalRoadNote(name, x, z) {
      if (name === '地锦路') {
        return x >= -215
          ? '外部市政道路 · 位于 M区 与 华为北京会展中心/K区 之间'
          : '外部市政道路 · 连接 景天路 与 紫雀路';
      }
      if (name === '景天路') {
        return z <= -290
          ? '外部市政道路 · 位于 J区 与 华为北京会展中心/K区 之间'
          : '外部市政道路 · M区西侧市政车行道';
      }
      if (name === '稻香湖路' || name === '稻香湖路辅路') {
        return '外部市政道路 · M区 / K区 东侧市政主干道';
      }
      if (name === '文松路') return '外部市政道路 · J区 / K区 北侧市政车行道';
      if (name === '紫雀路') return '外部市政道路 · J区西侧市政车行道';
      if (name === '文竹路') return '外部市政道路 · 连接 地锦路 与 J区南侧';
      if (name === '银桦路') return '外部市政道路 · M区西侧市政道路';
      if (name === '温北路') return '外部市政道路 · M区南侧市政主干道';
      if (name === '跃进路') return '外部市政道路 · 稻香湖路东侧（地锦路东延）';
      if (name === '东埠头路') return '外部市政道路 · 稻香湖路东侧主干道';
      if (name === '木荷路') return '外部市政道路 · 文松路北侧市政道路';
      if (name === '包必达小道') return '外部步道 · J区南侧林荫步道';
      return '外部市政道路 · 公共车行道';
    }

    function findNearestNamedRoad(x, z, maxDist) {
      let bestRoad = null;
      let bestD = maxDist;
      for (let i = 0; i < namedRoads.length; i++) {
        const r = namedRoads[i];
        const isExt = r.type === 'arterial' || r.type === 'street';
        const limit = Math.max(maxDist, (r.width || 8) * 0.5 + 8);
        for (let k = 0; k < r.points.length - 1; k++) {
          const a = r.points[k];
          const b = r.points[k + 1];
          const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
          const score = isExt ? d - 2.0 : d;
          if (d < limit && score < bestD) {
            bestD = score;
            bestRoad = r;
          }
        }
      }
      return bestRoad;
    }

    /* Determine human-readable current campus zone for HUD pill */
    function getLocationInfo(x, z) {
      const strictParcel = getStrictParcelId(x, z);
      const zoneGroup = strictParcel || 'outer';

      // When outside all campus parcels (M / K / J), prioritize external municipal roads
      if (!strictParcel) {
        const extRoad = findNearestNamedRoad(x, z, 22);
        if (extRoad) {
          return {
            title: extRoad.name,
            zone: 'street',
            zoneGroup: 'outer',
            isExternal: true,
            roadNote: getExternalRoadNote(extRoad.name, x, z),
            nearPark: false,
          };
        }
      }

      // Q13 north elevated terrace & downward staircase facing Q14
      if (x >= q13NorthTerrace.minX && x <= q13NorthTerrace.maxX &&
          z >= q13NorthTerrace.minZ && z <= q13NorthTerrace.maxZ) {
        return { title: '华为 Q13 · 北侧露台（面向 Q14）', zone: 'terrace', zoneGroup: 'M', nearPark: false };
      }
      if (x >= q13NorthStairs.minX && x <= q13NorthStairs.maxX &&
          z >= q13NorthStairs.zLow && z <= q13NorthStairs.zHigh) {
        return { title: '华为 Q13 · 北露台下行楼梯（通往 Q14）', zone: 'stairs', zoneGroup: 'M', nearPark: false };
      }
      // Q13 real sunken B1 <-> stairs <-> flat 1F Main Entrance
      const se = sinkStairs.southExit;
      if (x >= se.minX && x <= se.maxX && z >= se.zLow && z <= se.zHigh) {
        return { title: '华为 Q13 · B1 至 1F 景观楼梯', zone: 'stairs', zoneGroup: 'M', nearPark: true };
      }
      const ne = sinkStairs.northEntry;
      if (x >= ne.minX && x <= ne.maxX && z >= ne.zHigh && z <= ne.zLow) {
        return { title: '中央水池 · 亲水下沉台阶', zone: 'stairs', zoneGroup: 'M', nearPark: true };
      }
      if (x >= 2 && x <= 14 && z >= -62 && z <= -40) {
        return { title: '华为 Q13 · B1 滨水门', zone: 'pond', zoneGroup: 'M', nearPark: true };
      }
      if (x >= 38 && x <= 74 && z >= -20 && z <= -4) {
        return { title: '华为 Q13 · 1F 正门广场', zone: 'terrace', zoneGroup: 'M', nearPark: false };
      }
      if (Math.hypot(x + 201, z + 98) < 16) {
        return { title: '华为 Q27 · 1F 咖啡厅', zone: 'q27cafe', zoneGroup: 'M', nearPark: false };
      }
      if (Math.hypot(x + 226, z + 48) < 16) {
        return { title: '华为 Q27 · 1F 图书馆', zone: 'q27lib', zoneGroup: 'M', nearPark: false };
      }
      if (x >= -15 && x <= 95 && z >= -364 && z <= -324) {
        return { title: '华为北京会展中心 · 前广场', zone: 'plaza', zoneGroup: 'K', nearPark: false };
      }

      // Inside hollow inner courtyard OR under building colonnade / overhang
      for (let i = 0; i < bldMeta.length; i++) {
        const b = bldMeta[i];
        const bb = b.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (pointInPolygon(x, z, b.polygon)) {
            for (let h = 0; h < b.innerCourtyards.length; h++) {
              const ic = b.innerCourtyards[h];
              if (x >= ic.bbox.minX && x <= ic.bbox.maxX && z >= ic.bbox.minZ && z <= ic.bbox.maxZ) {
                if (pointInPolygon(x, z, ic.poly)) {
                  return { title: b.name + ' · ' + ic.name.replace(b.shortName + ' ', ''), zone: 'courtyard', zoneGroup: b.zone, nearPark: true };
                }
              }
            }
            return { title: b.name + ' · 底层柱廊', zone: 'colonnade', zoneGroup: b.zone, nearPark: false };
          }
        }
      }

      // Central pond waterside
      if (data.water) {
        const dWater = distToPolygonEdges(x, z, data.water.outer);
        if (dWater < 18) {
          return { title: '中央景观水池', zone: 'pond', zoneGroup: 'M', nearPark: true };
        }
      }

      // Parks (Q Central Park & J-zone greenbelts)
      for (let i = 0; i < parkMeta.length; i++) {
        const p = parkMeta[i];
        if (x >= p.bbox.minX && x <= p.bbox.maxX && z >= p.bbox.minZ && z <= p.bbox.maxZ) {
          if (pointInPolygon(x, z, p.polygon)) {
            return { title: p.name.indexOf('J区') >= 0 ? 'J区 · 园区绿地' : '中央景观公园', zone: 'park', zoneGroup, nearPark: true };
          }
        }
      }

      // Courtyards
      const cts = data.courtyards || [];
      for (let i = 0; i < cts.length; i++) {
        const ct = cts[i];
        if (Math.hypot(x - ct.center[0], z - ct.center[1]) < ct.radius) {
          return { title: ct.name, zone: 'courtyard', zoneGroup: 'M', nearPark: false };
        }
      }

      // Named perimeter street fallback
      const bestRoad = findNearestNamedRoad(x, z, 16);
      if (bestRoad) {
        const isExt = bestRoad.type === 'arterial' || bestRoad.type === 'street';
        return {
          title: bestRoad.name,
          zone: 'street',
          zoneGroup: isExt ? 'outer' : zoneGroup,
          isExternal: isExt,
          roadNote: getExternalRoadNote(bestRoad.name, x, z),
          nearPark: false,
        };
      }

      // Nearest building fallback
      let nearest = null;
      let nearestD = Infinity;
      for (let i = 0; i < bldMeta.length; i++) {
        const b = bldMeta[i];
        const d = distToPolygonEdges(x, z, b.polygon);
        if (d < nearestD) {
          nearestD = d;
          nearest = b;
        }
      }
      if (nearest && nearestD < 42) {
        return { title: '近 ' + nearest.name, zone: 'campus', zoneGroup: nearest.zone || zoneGroup, nearPark: nearestD > 20 };
      }
      const fallbackTitle = zoneGroup === 'K'
        ? '华为 K区 · 园区广场'
        : (zoneGroup === 'J' ? '华为 J区 · 园区步道' : '华为北京研究所 · 园区步道');
      return { title: fallbackTitle, zone: 'campus', zoneGroup, nearPark: true };
    }

    /* Check if point is clear of buildings/water (used for tree/lamp placement) */
    function isClearOfBuildingsAndWater(x, z, margin) {
      const m = margin || 2.0;
      if (data.water) {
        if (pointInPolygon(x, z, data.water.outer) || distToPolygonEdges(x, z, data.water.outer) < m) {
          return false;
        }
      }
      for (let i = 0; i < bldMeta.length; i++) {
        const b = bldMeta[i];
        const bb = b.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, b.polygon) || distToPolygonEdges(x, z, b.polygon) < m) {
          return false;
        }
      }
      // Keep Q13 north terrace, downward staircase & approach walkway clear of trees and streetlamps
      const qPad = Math.min(m, 2.0);
      if (x >= q13NorthTerrace.minX - qPad && x <= q13NorthTerrace.maxX + qPad &&
          z >= -103.5 - qPad && z <= q13NorthTerrace.maxZ + qPad) {
        return false;
      }
      for (let i = 0; i < plinthStairs.length; i++) {
        const st = plinthStairs[i];
        const pad = Math.min(m, 1.5);
        if (x < st.minX - pad || x > st.maxX + pad || z < st.minZ - pad || z > st.maxZ + pad) continue;
        const dx = x - st.ox;
        const dz = z - st.oz;
        const u = dx * st.tx + dz * st.tz;
        const v = dx * st.nx + dz * st.nz;
        if (Math.abs(u) <= st.halfW + pad && v >= -0.5 && v <= st.depth + pad) {
          return false;
        }
      }
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.kind !== 'context') continue;
        const bb = s.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, s.poly) || distToPolygonEdges(x, z, s.poly) < m) {
          return false;
        }
      }
      return true;
    }

    function isNearAnyRoad(x, z, extra) {
      for (let i = 0; i < allRoads.length; i++) {
        const r = allRoads[i];
        const lim = r.width * 0.5 + (extra || 0);
        for (let k = 0; k < r.points.length - 1; k++) {
          const a = r.points[k];
          const b = r.points[k + 1];
          if (distToSegment(x, z, a[0], a[1], b[0], b[1]) < lim) {
            return true;
          }
        }
      }
      return false;
    }

    return {
      pointInPolygon,
      distToSegment,
      distToPolygonEdges,
      resolvePosition,
      addCircleCollider,
      addSolidPolygon,
      addOrientedBox,
      addPlinthStair,
      getDemHeight,
      getTerrainHeight,
      setTerrainHeightProvider,
      setRoadSurfaceProvider,
      getRoadHeight,
      getBuildingBaseY,
      getBuildingApronY,
      getGroundHeight,
      getSurfaceType,
      getLocationInfo,
      isInsideAnyParcel,
      isClearOfBuildingsAndWater,
      isNearAnyRoad,
      walkBounds,
    };
  }

  window.BeiyanApp.createCollisionSystem = buildCollisionSystem;
})();
