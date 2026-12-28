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

    // Q13-Q16 S-shaped creek (non-walkable water hazard EXCEPT across bridges in data.bridges)
    if (data.creek && data.creek.outer && data.creek.outer.length >= 3) {
      addSolidPolygon(data.creek.outer, 'creek', data.creek.id || 'WATER_CREEK');
    }

    // Canals & perimeter lakes (Jing-Mi Waterduct, NW Daoxianghu lake corner)
    (data.canals || []).forEach((cn, idx) => {
      if (cn.polygon && cn.polygon.length >= 3) {
        addSolidPolygon(cn.polygon, 'canal', cn.id || ('CANAL_' + idx));
      }
    });

    // Ornamental garden ponds (K-north courtyard ponds & East context water garden)
    (data.gardenPonds || []).forEach((gp, idx) => {
      if (gp.polygon && gp.polygon.length >= 3) {
        addSolidPolygon(gp.polygon, 'water', gp.id || ('GARDEN_POND_' + idx));
      }
    });

    // K-RD sunken courtyard water basins (non-walkable reflective pools) + walkable 2.2m stone walkway bridges
    const krdWalkDecks = [];
    data.buildings.forEach((b) => {
      (b.courtyardBasins || []).forEach((cb, idx) => {
        if (cb.waterPolygon && cb.waterPolygon.length >= 3) {
          const basinId = cb.id || (b.id + '_BASIN_' + idx);
          const bb = computeBBox(cb.waterPolygon);
          const bw = bb.maxX - bb.minX;
          const bd = bb.maxZ - bb.minZ;
          const bcx = (bb.minX + bb.maxX) * 0.5;
          const bcz = (bb.minZ + bb.maxZ) * 0.5;
          const spanAlongZ = bd <= bw;
          const deckHalfW = 1.1; // matches 2.2m walkDeck width in environment.js
          const deckHalfSpan = (spanAlongZ ? bd + 0.6 : bw + 0.6) * 0.5;
          const dkMinX = spanAlongZ ? bcx - deckHalfW : bcx - deckHalfSpan;
          const dkMaxX = spanAlongZ ? bcx + deckHalfW : bcx + deckHalfSpan;
          const dkMinZ = spanAlongZ ? bcz - deckHalfSpan : bcz - deckHalfW;
          const dkMaxZ = spanAlongZ ? bcz + deckHalfSpan : bcz + deckHalfW;

          const gbb = cb.gardenPolygon && cb.gardenPolygon.length >= 3 ? computeBBox(cb.gardenPolygon) : null;
          function makeRampSpec(dir) {
            if (!gbb) return null;
            const endAxis0 = (spanAlongZ ? bcz : bcx) + dir * deckHalfSpan;
            const gardenLimit = spanAlongZ
              ? (dir < 0 ? gbb.minZ : gbb.maxZ)
              : (dir < 0 ? gbb.minX : gbb.maxX);
            const avail = (gardenLimit - endAxis0) * dir;
            if (avail <= 0.8) return null;
            const len = Math.max(0.6, Math.min(2.2, avail - 0.7));
            return {
              dir,
              endAxis0,
              footAxis: endAxis0 + dir * len,
              len,
              footYNeg: 0,
              footYPos: 0,
            };
          }

          krdWalkDecks.push({
            basinId,
            waterPolygon: cb.waterPolygon,
            center: cb.center || [bcx, bcz],
            spanAlongZ,
            bcx,
            bcz,
            halfW: deckHalfW,
            halfSpan: deckHalfSpan,
            minX: dkMinX,
            maxX: dkMaxX,
            minZ: dkMinZ,
            maxZ: dkMaxZ,
            poolTopY: 0,
            topY: 0,
            rampNeg: makeRampSpec(-1),
            rampPos: makeRampSpec(1),
          });

          // Split rectangular reflective pool water collider around the 2.2m walkway bridge
          // so players walk smoothly shore-to-shore while still blocked from walking off the sides into water
          const isAxisRect = cb.waterPolygon.length === 4 && cb.waterPolygon.every((p) => (
            (Math.abs(p[0] - bb.minX) < 1e-3 || Math.abs(p[0] - bb.maxX) < 1e-3) &&
            (Math.abs(p[1] - bb.minZ) < 1e-3 || Math.abs(p[1] - bb.maxZ) < 1e-3)
          ));
          if (isAxisRect) {
            if (spanAlongZ) {
              if (bcx - deckHalfW > bb.minX + 0.05) {
                addSolidPolygon(
                  [[bb.minX, bb.minZ], [bcx - deckHalfW, bb.minZ], [bcx - deckHalfW, bb.maxZ], [bb.minX, bb.maxZ]],
                  'water',
                  basinId + '_W'
                );
              }
              if (bb.maxX > bcx + deckHalfW + 0.05) {
                addSolidPolygon(
                  [[bcx + deckHalfW, bb.minZ], [bb.maxX, bb.minZ], [bb.maxX, bb.maxZ], [bcx + deckHalfW, bb.maxZ]],
                  'water',
                  basinId + '_E'
                );
              }
            } else {
              if (bcz - deckHalfW > bb.minZ + 0.05) {
                addSolidPolygon(
                  [[bb.minX, bb.minZ], [bb.maxX, bb.minZ], [bb.maxX, bcz - deckHalfW], [bb.minX, bcz - deckHalfW]],
                  'water',
                  basinId + '_N'
                );
              }
              if (bb.maxZ > bcz + deckHalfW + 0.05) {
                addSolidPolygon(
                  [[bb.minX, bcz + deckHalfW], [bb.maxX, bcz + deckHalfW], [bb.maxX, bb.maxZ], [bb.minX, bb.maxZ]],
                  'water',
                  basinId + '_S'
                );
              }
            }
          } else {
            addSolidPolygon(cb.waterPolygon, 'water', basinId);
          }
        }
      });
    });

    function sampleKrdWalkDeck(x, z, padAlong, padAcross) {
      const pa = padAlong || 0;
      const pc = padAcross || 0;
      for (let i = 0; i < krdWalkDecks.length; i++) {
        const dk = krdWalkDecks[i];
        const across = dk.spanAlongZ ? (x - dk.bcx) : (z - dk.bcz);
        if (Math.abs(across) > dk.halfW + pc) continue;
        const axis = dk.spanAlongZ ? z : x;
        const axisMin = dk.spanAlongZ ? dk.minZ : dk.minX;
        const axisMax = dk.spanAlongZ ? dk.maxZ : dk.maxX;
        if (axis >= axisMin - pa && axis <= axisMax + pa) {
          return { deck: dk, y: dk.topY, onRamp: false };
        }
        const uFrac = Math.max(0, Math.min(1, (across + dk.halfW) / (dk.halfW * 2)));
        if (dk.rampNeg && axis < axisMin && axis >= dk.rampNeg.footAxis - pa) {
          const t = Math.max(0, Math.min(1, (dk.rampNeg.endAxis0 - axis) / dk.rampNeg.len));
          const footY = dk.rampNeg.footYNeg + (dk.rampNeg.footYPos - dk.rampNeg.footYNeg) * uFrac;
          return { deck: dk, y: dk.topY + (footY - dk.topY) * t, onRamp: true };
        }
        if (dk.rampPos && axis > axisMax && axis <= dk.rampPos.footAxis + pa) {
          const t = Math.max(0, Math.min(1, (axis - dk.rampPos.endAxis0) / dk.rampPos.len));
          const footY = dk.rampPos.footYNeg + (dk.rampPos.footYPos - dk.rampPos.footYNeg) * uFrac;
          return { deck: dk, y: dk.topY + (footY - dk.topY) * t, onRamp: true };
        }
      }
      return null;
    }

    // Auxiliary buildings & equipment yards (enclosed structures solid; open pavilions use 8 perimeter columns + central kiosk core)
    (data.auxStructures || []).forEach((aux, idx) => {
      if (aux.style === 'pavilion') {
        const w = aux.width || 12;
        const d = aux.depth || 12;
        const rotY = aux.rotY || 0;
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        const colCoords = [
          [-w * 0.44, -d * 0.44], [0, -d * 0.44], [w * 0.44, -d * 0.44],
          [-w * 0.44, 0], [w * 0.44, 0],
          [-w * 0.44, d * 0.44], [0, d * 0.44], [w * 0.44, d * 0.44],
        ];
        colCoords.forEach((c) => {
          const wx = aux.center[0] + c[0] * cosR + c[1] * sinR;
          const wz = aux.center[1] - c[0] * sinR + c[1] * cosR;
          if (aux.corridors && aux.corridors.length) {
            const openEntry = aux.corridors.some((cr) => (
              (cr.start && Math.hypot(wx - cr.start[0], wz - cr.start[1]) < 1.35) ||
              (cr.end && Math.hypot(wx - cr.end[0], wz - cr.end[1]) < 1.35)
            ));
            if (openEntry) return;
          }
          addCircleCollider(wx, wz, 0.38, 'column');
        });
        addOrientedBox(
          aux.center[0],
          aux.center[1],
          w * 0.21,
          d * 0.17,
          rotY,
          'auxStructure',
          (aux.id || ('AUX_' + idx)) + '_CORE'
        );
        // Open-sided covered gallery corridors attached to pavilion (columns only -> freely walkable!)
        (aux.corridors || []).forEach((cr) => {
          if (!cr.start || !cr.end) return;
          const dx = cr.end[0] - cr.start[0];
          const dz = cr.end[1] - cr.start[1];
          const len = Math.hypot(dx, dz);
          if (len < 1.5) return;
          const ux = dx / len, uz = dz / len;
          const nx = -uz, nz = ux;
          const cw = cr.width || 4.2;
          const colLat = cw * 0.43;
          const bays = Math.max(2, Math.round(len / (cr.baySpacing || 3.4)));
          for (let bi = 0; bi <= bays; bi++) {
            const t = bi / bays;
            const px = cr.start[0] + dx * t;
            const pz = cr.start[1] + dz * t;
            addCircleCollider(px - nx * colLat, pz - nz * colLat, 0.28, 'column');
            addCircleCollider(px + nx * colLat, pz + nz * colLat, 0.28, 'column');
          }
        });
      } else if (aux.polygon && aux.polygon.length >= 3) {
        addSolidPolygon(aux.polygon, 'auxStructure', aux.id || ('AUX_' + idx));
      }
    });

    // Curved glass underground garage ramp canopies (prevent walking into recessed dark ramp pits / glass shells)
    (data.garageCanopies || []).forEach((gc, idx) => {
      if (gc.polygon && gc.polygon.length >= 3) {
        addSolidPolygon(gc.polygon, 'garageCanopy', gc.id || ('CANOPY_' + idx));
      }
    });

    (data.contextBuildings || []).forEach((cb) => {
      addSolidPolygon(cb.polygon, 'context', 'CTX_' + cb.osmId);
    });

    // Precompute bridge geometry (exact shared deck arch formula with environment.js) & side railing colliders
    const bridgeMeta = (data.bridges || []).map((br, idx) => {
      const sx = br.start[0], sz = br.start[1];
      const ex = br.end[0], ez = br.end[1];
      const dx = ex - sx, dz = ez - sz;
      const spanLenSq = dx * dx + dz * dz || 1;
      const spanLen = Math.sqrt(spanLenSq);
      const tx = dx / spanLen, tz = dz / spanLen;
      const nx = -tz, nz = tx;
      const halfW = (br.width || 2.8) * 0.5;
      const deckBaseY = typeof br.deckBaseY === 'number' ? br.deckBaseY : 0.08;
      const archRise = typeof br.archRise === 'number' ? br.archRise : 0.58;
      const pad = halfW + 2.0;
      const minX = Math.min(sx, ex) - pad;
      const maxX = Math.max(sx, ex) + pad;
      const minZ = Math.min(sz, ez) - pad;
      const maxZ = Math.max(sz, ez) + pad;

      // Register both side railing colliders so players cannot walk off the bridge sides into the creek
      const railU0 = -0.18;
      const railU1 = spanLen + 0.18;
      const railInner = Math.max(0.95, halfW - 0.08);
      const railOuter = halfW + 0.14;
      [-1, 1].forEach((side) => {
        const v0 = side * railInner;
        const v1 = side * railOuter;
        const p0 = [sx + tx * railU0 + nx * v0, sz + tz * railU0 + nz * v0];
        const p1 = [sx + tx * railU1 + nx * v0, sz + tz * railU1 + nz * v0];
        const p2 = [sx + tx * railU1 + nx * v1, sz + tz * railU1 + nz * v1];
        const p3 = [sx + tx * railU0 + nx * v1, sz + tz * railU0 + nz * v1];
        addSolidPolygon([p0, p1, p2, p3], 'railing', (br.id || ('BRIDGE_' + idx)) + '_RAIL_' + (side > 0 ? 'L' : 'R'));
      });

      return {
        id: br.id || ('BRIDGE_' + idx),
        name: br.name || '溪上小桥',
        zone: br.zone || 'M',
        style: br.style || 'arched-timber-stone',
        sx, sz, ex, ez, dx, dz,
        spanLen, spanLenSq,
        tx, tz, nx, nz,
        halfW, deckBaseY, archRise,
        minX, maxX, minZ, maxZ,
      };
    });

    function sampleBridge(x, z, padAlong, padAcross) {
      const pa = padAlong || 0;
      const pc = padAcross || 0;
      for (let i = 0; i < bridgeMeta.length; i++) {
        const br = bridgeMeta[i];
        if (x < br.minX - pa - pc || x > br.maxX + pa + pc ||
            z < br.minZ - pa - pc || z > br.maxZ + pa + pc) {
          continue;
        }
        const rx = x - br.sx;
        const rz = z - br.sz;
        const u = rx * br.tx + rz * br.tz;
        const v = rx * br.nx + rz * br.nz;
        if (u >= -pa && u <= br.spanLen + pa && Math.abs(v) <= br.halfW + pc) {
          const tRaw = (rx * br.dx + rz * br.dz) / br.spanLenSq;
          const t = Math.max(0, Math.min(1, tRaw));
          const deckTopY = br.deckBaseY + br.archRise * Math.sin(Math.PI * t);
          return { bridge: br, u, v, t, deckTopY };
        }
      }
      return null;
    }

    // Precompute plazas, parkPaths, sports courts, bus lot, canals & creek bboxes for fast height/surface/location lookups
    const plazaMeta = (data.plazas || []).filter((p) => p.polygon && p.polygon.length >= 3).map((p) => ({
      ...p,
      bbox: computeBBox(p.polygon),
    }));

    const parkPathMeta = (data.parkPaths || []).filter((p) => p.points && p.points.length >= 2).map((p) => {
      const bb = computeBBox(p.points);
      const halfW = (p.width || 2.4) * 0.55;
      const pad = halfW + 0.5;
      return {
        ...p,
        _halfW: halfW,
        _bb: { minX: bb.minX - pad, maxX: bb.maxX + pad, minZ: bb.minZ - pad, maxZ: bb.maxZ + pad },
      };
    });

    const canalMeta = (data.canals || []).filter((c) => c.polygon && c.polygon.length >= 3).map((c) => ({
      ...c,
      bbox: computeBBox(c.polygon),
    }));

    const creekOuterBBox = (data.creek && data.creek.outer && data.creek.outer.length >= 3)
      ? computeBBox(data.creek.outer)
      : null;

    const sportsCourtsMeta = ((data.sportsAndBus && data.sportsAndBus.courts) || [])
      .filter((c) => c.polygon && c.polygon.length >= 3)
      .map((c) => ({ ...c, bbox: computeBBox(c.polygon) }));

    const busLotMeta = (data.sportsAndBus && data.sportsAndBus.busLot && data.sportsAndBus.busLot.polygon)
      ? { ...data.sportsAndBus.busLot, bbox: computeBBox(data.sportsAndBus.busLot.polygon) }
      : null;

    const auxMeta = (data.auxStructures || []).filter((a) => a.polygon && a.polygon.length >= 3).map((a) => ({
      ...a,
      bbox: computeBBox(a.polygon),
    }));

    const corridorMeta = [];
    (data.auxStructures || []).forEach((a) => {
      (a.corridors || []).forEach((cr) => {
        if (cr.polygon && cr.polygon.length >= 3) {
          corridorMeta.push({ ...cr, bbox: computeBBox(cr.polygon) });
        }
      });
    });

    const gardenPondsMeta = (data.gardenPonds || []).filter((gp) => gp.polygon && gp.polygon.length >= 3).map((gp) => ({
      ...gp,
      bbox: computeBBox(gp.polygon),
    }));

    const surfaceParkingMeta = (data.surfaceParking || []).filter((sp) => sp.polygon && sp.polygon.length >= 3).map((sp) => ({
      ...sp,
      bbox: computeBBox(sp.polygon),
    }));

    const canopyMeta = (data.garageCanopies || []).filter((g) => g.polygon && g.polygon.length >= 3).map((g) => ({
      ...g,
      bbox: computeBBox(g.polygon),
    }));

    const krdBasinsMeta = [];
    data.buildings.forEach((b) => {
      (b.courtyardBasins || []).forEach((cb) => {
        if (cb.waterPolygon && cb.waterPolygon.length >= 3) {
          krdBasinsMeta.push({
            ...cb,
            bbox: computeBBox(cb.waterPolygon),
            gardenBBox: cb.gardenPolygon && cb.gardenPolygon.length >= 3 ? computeBBox(cb.gardenPolygon) : null,
          });
        }
      });
    });

    function isOnParkPath(x, z, extra) {
      const ex = extra || 0;
      for (let i = 0; i < parkPathMeta.length; i++) {
        const pp = parkPathMeta[i];
        const bb = pp._bb;
        if (x < bb.minX - ex || x > bb.maxX + ex || z < bb.minZ - ex || z > bb.maxZ + ex) continue;
        const lim = pp._halfW + ex;
        for (let k = 0; k < pp.points.length - 1; k++) {
          const a = pp.points[k], b = pp.points[k + 1];
          if (distToSegment(x, z, a[0], a[1], b[0], b[1]) <= lim) return pp;
        }
      }
      return null;
    }

    function findPlazaAt(x, z) {
      for (let i = 0; i < plazaMeta.length; i++) {
        const pl = plazaMeta[i];
        const bb = pl.bbox;
        if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
        if (pointInPolygon(x, z, pl.polygon)) return pl;
      }
      return null;
    }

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

    function getTerrainHeight(x, z) {
      if (terrainHeightProvider) {
        const y = terrainHeightProvider(x, z);
        if (typeof y === 'number' && !Number.isNaN(y)) return y;
      }
      return getDemHeight(x, z);
    }

    // Matches environment.js getBaseLandY(x, z) = Math.max(getDem, getTerrainMeshY)
    function getBaseLandY(x, z) {
      return Math.max(getDemHeight(x, z), getTerrainHeight(x, z));
    }

    function refreshKrdWalkDecks() {
      for (let i = 0; i < krdWalkDecks.length; i++) {
        const dk = krdWalkDecks[i];
        let maxW = -Infinity;
        for (let k = 0; k < dk.waterPolygon.length; k++) {
          const p = dk.waterPolygon[k];
          const h = getBaseLandY(p[0], p[1]);
          if (h > maxW) maxW = h;
        }
        if (dk.center) {
          const cH = getBaseLandY(dk.center[0], dk.center[1]);
          if (cH > maxW) maxW = cH;
        }
        const poolTopY = maxW + 0.24;
        dk.poolTopY = poolTopY;
        dk.topY = poolTopY + 0.10; // walkDeck center at poolTopY + 0.03, thickness 0.14 -> top = poolTopY + 0.10
        const ramps = [dk.rampNeg, dk.rampPos];
        for (let r = 0; r < ramps.length; r++) {
          const rp = ramps[r];
          if (!rp) continue;
          if (dk.spanAlongZ) {
            rp.footYNeg = getBaseLandY(dk.bcx - dk.halfW, rp.footAxis) + 0.055;
            rp.footYPos = getBaseLandY(dk.bcx + dk.halfW, rp.footAxis) + 0.055;
          } else {
            rp.footYNeg = getBaseLandY(rp.footAxis, dk.bcz - dk.halfW) + 0.055;
            rp.footYPos = getBaseLandY(rp.footAxis, dk.bcz + dk.halfW) + 0.055;
          }
        }
      }
    }
    refreshKrdWalkDecks();

    function setTerrainHeightProvider(fn) {
      terrainHeightProvider = typeof fn === 'function' ? fn : null;
      refreshKrdWalkDecks();
    }

    function setRoadSurfaceProvider(fn) {
      roadSurfaceProvider = typeof fn === 'function' ? fn : null;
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

    // Open pavilion stone plinth platforms (exact match to buildings.js: BoxGeometry(w+1, 2.3, d+1) centered at y=-0.95 -> top = baseDem + 0.20)
    const pavilionMeta = (data.auxStructures || [])
      .filter((a) => a.style === 'pavilion' && a.center)
      .map((a) => {
        const cx = a.center[0], cz = a.center[1];
        const halfW = ((a.width || 12) + 1.0) * 0.5;
        const halfD = ((a.depth || 12) + 1.0) * 0.5;
        const rotY = a.rotY || 0;
        const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
        const pad = Math.hypot(halfW, halfD) + 0.5;
        return {
          id: a.id || 'PAVILION',
          cx,
          cz,
          halfW,
          halfD,
          cosR,
          sinR,
          topY: getDemHeight(cx, cz) + 0.20,
          minX: cx - pad,
          maxX: cx + pad,
          minZ: cz - pad,
          maxZ: cz + pad,
        };
      });

    function findPavilionAt(x, z) {
      for (let i = 0; i < pavilionMeta.length; i++) {
        const pv = pavilionMeta[i];
        if (x < pv.minX || x > pv.maxX || z < pv.minZ || z > pv.maxZ) continue;
        const dx = x - pv.cx, dz = z - pv.cz;
        const lx = dx * pv.cosR - dz * pv.sinR;
        const lz = dx * pv.sinR + dz * pv.cosR;
        if (Math.abs(lx) <= pv.halfW && Math.abs(lz) <= pv.halfD) return pv;
      }
      return null;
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
    const boardwalkZone = { minX: -8.6, maxX: 1.0, minZ: -63.4, maxZ: -36.5 };

    // Real Huawei Q13 elevation topology:
    // - Whole campus & Q13 1F Main Entrance (south side) are flat at y = 0 (NO stairs at Q13 main door!)
    // - Central Pond & Q13 west waterside B1 entrance sit in a real sunken waterside basin at y = -2.2m
    // - Grand exterior staircases connect B1 (-2.2m) up to 1F campus ground (0m)!
    // - Q13 north bay facing Q14 features an elevated terrace (+2.2m) with a downward grand staircase to Q14 level (0m)!
    const SINK_DEPTH = 2.2;
    const SINK = { minX: -66.5, maxX: 12.8, minZ: -78.0, maxZ: -21.5, nwWestZ: -45.0, nwNorthX: -42.0, y: -SINK_DEPTH };
    const sinkChamferDx = SINK.nwNorthX - SINK.minX;
    const sinkChamferDz = SINK.minZ - SINK.nwWestZ;
    const sinkChamferLen = Math.hypot(sinkChamferDx, sinkChamferDz);
    const sinkChamferInNx = -sinkChamferDz / sinkChamferLen;
    const sinkChamferInNz = sinkChamferDx / sinkChamferLen;
    function sinkChamferSignedIn(x, z) {
      return (x - SINK.minX) * sinkChamferInNx + (z - SINK.nwWestZ) * sinkChamferInNz;
    }
    function isInsideSink(x, z) {
      return x >= SINK.minX && x <= SINK.maxX
        && z >= SINK.minZ && z <= SINK.maxZ
        && sinkChamferSignedIn(x, z) >= 0;
    }
    const sinkStairs = {
      // Main B1->1F staircase: exit Q13 B1 door, walk south up stairs (-2.2m -> 0m), then walk flat east to Q13 1F main door!
      southExit: { minX: 2.2, maxX: 12.5, zLow: -36.5, zHigh: -21.5 },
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
      // 0.5. Arched footbridges (exact shared sin-arch formula with environment.js: deckBaseY + archRise * sin(pi * t))
      // Tight lateral bound (-0.20m inside halfW) prevents carved creek banks outside railings from snapping up to deck height
      const bridgeHit = sampleBridge(x, z, 0.25, -0.20);
      if (bridgeHit) {
        return bridgeHit.deckTopY;
      }
      // 0.6. K-RD 4 courtyard basin stone walkway bridges & end approach ramps (exact match to environment.js)
      const krdDeck = sampleKrdWalkDeck(x, z, 0, 0);
      if (krdDeck) {
        return krdDeck.y;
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
      if (isInsideSink(x, z)) {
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
      // 5. Real 30m Terrarium DEM terrain mesh elevation + road / stone plaza / footpath surface lift
      const terrainY = getTerrainHeight(x, z);
      let h = terrainY;
      // Flat sunken-rim stone plaza (matches chamfered rimPlazaCShape in environment.js, top at y = 0.06)
      const casc = data.creek && data.creek.cascade;
      const inCascadeOpening = !!(casc && x >= -17.30 && x <= -11.65);
      const chamfD = sinkChamferSignedIn(x, z);
      if ((((x >= -43.0 && x <= 14.0 && z >= -81.0 && z <= -78.0) && !inCascadeOpening)
        || (x >= -68.5 && x <= -42.0 && z >= -80.2 && z <= -45.0 && chamfD >= -2.05 && chamfD <= 0.05)
        || (x >= -68.5 && x <= -66.0 && z >= -45.7 && z <= -15.6)
        || (x >= -68.5 && x <= 76.5 && z >= -21.5 && z <= -4.1))) {
        if (h < 0.06) h = 0.06;
      }
      // Q13 north stair foot granite approach pad (+0.04m, seamlessly connecting to Q13/Q14 courtyard)
      if (x >= 50.0 && x <= 64.2 && z >= -103.5 && z <= -94.8) {
        if (h < 0.04) h = 0.04;
      }
      // K-EXH draped arrival plaza (+0.045)
      if (x >= -15 && x <= 99 && z >= -366 && z <= -324) {
        h += 0.045;
      } else {
        const plHit = findPlazaAt(x, z);
        if (plHit) {
          if (plHit.style === 'roundabout' && plHit.islandRadius && plHit.center) {
            const distR = Math.hypot(x - plHit.center[0], z - plHit.center[1]);
            const iRad = plHit.islandRadius;
            const cy = getBaseLandY(plHit.center[0], plHit.center[1]);
            if (distR <= iRad - 0.15) {
              // Lush grassy island crown (environment.js: top at cy + 0.34)
              const grassTopY = cy + 0.34;
              if (grassTopY > h) h = grassTopY;
            } else if (distR <= iRad + 0.35) {
              // Stone curb ring around roundabout island (environment.js: top at cy + 0.30)
              const curbTopY = cy + 0.30;
              if (curbTopY > h) h = curbTopY;
            } else if (distR <= iRad + 0.45) {
              // Outer beveled curb rim transition down to surrounding plaza apron
              const t = (distR - (iRad + 0.35)) / 0.10;
              const edgeY = (cy + 0.30) * (1 - t) + (terrainY + 0.045) * t;
              if (edgeY > h) h = edgeY;
            } else {
              const plY = terrainY + 0.045;
              if (plY > h) h = plY;
            }
          } else {
            const plY = terrainY + 0.045;
            if (plY > h) h = plY;
          }
        }
      }
      // Curved park footpaths (match draped stone footpaths & smooth abutment entry at 0.08m)
      if (isOnParkPath(x, z, 0)) {
        const pathY = terrainY + 0.075;
        if (pathY > h) h = pathY;
      }
      // Sports courts (+0.072m) & shuttle bus parking lot (+0.062m) draped over getBaseLandY in environment.js
      let onSportsCourt = false;
      for (let i = 0; i < sportsCourtsMeta.length; i++) {
        const sc = sportsCourtsMeta[i];
        const bb = sc.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, sc.polygon)) {
          const courtY = getBaseLandY(x, z) + 0.072;
          if (courtY > h) h = courtY;
          onSportsCourt = true;
          break;
        }
      }
      if (!onSportsCourt && busLotMeta) {
        const bb = busLotMeta.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, busLotMeta.polygon)) {
          const lotY = getBaseLandY(x, z) + 0.062;
          if (lotY > h) h = lotY;
        }
      }
      // SE-A / SE-B west roadside surface parking rows (+0.058m draped asphalt apron)
      for (let i = 0; i < surfaceParkingMeta.length; i++) {
        const sp = surfaceParkingMeta[i];
        const bb = sp.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, sp.polygon)) {
          const spY = getBaseLandY(x, z) + 0.058;
          if (spY > h) h = spY;
          break;
        }
      }
      // Open pavilion raised granite plinths (buildings.js: baseDem + 0.20)
      const pavHit = findPavilionAt(x, z);
      if (pavHit && pavHit.topY > h) {
        h = pavHit.topY;
      }
      // Covered garden corridor flush stone decks (+0.08m)
      for (let i = 0; i < corridorMeta.length; i++) {
        const cr = corridorMeta[i];
        const bb = cr.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, cr.polygon)) {
          const crY = getBaseLandY(x, z) + 0.08;
          if (crY > h) h = crY;
          break;
        }
      }
      // K-RD courtyard stone garden aprons (+0.055m draped over getBaseLandY in environment.js)
      for (let i = 0; i < krdBasinsMeta.length; i++) {
        const kb = krdBasinsMeta[i];
        const gbb = kb.gardenBBox;
        if (gbb && x >= gbb.minX && x <= gbb.maxX && z >= gbb.minZ && z <= gbb.maxZ && pointInPolygon(x, z, kb.gardenPolygon)) {
          const gardenY = getBaseLandY(x, z) + 0.055;
          if (gardenY > h) h = gardenY;
          break;
        }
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

    // Thin safety glass railing / retaining-wall barriers along sunken perimeter drop-offs
    // Leaving northEntry stairs (x=-8.5..5.5), southExit stairs (x=2.2..12.5), and creek cascade outlet (x=-17.15..-11.80) open!
    const cascRailWestEnd = -17.15;
    const cascRailEastStart = -11.80;
    const chamfTx = sinkChamferDx / sinkChamferLen;
    const chamfTz = sinkChamferDz / sinkChamferLen;
    const chamfExt = 0.25;
    const chamfHalfT = 0.20;
    const chamfAx = SINK.minX - chamfTx * chamfExt;
    const chamfAz = SINK.nwWestZ - chamfTz * chamfExt;
    const chamfBx = SINK.nwNorthX + chamfTx * chamfExt;
    const chamfBz = SINK.minZ + chamfTz * chamfExt;
    const sunkenBarriers = [
      // North rim west of creek cascade opening (starts at NW chamfer corner x=-42.0, seals into creek west bank)
      [[SINK.nwNorthX - 0.2, -78.2], [cascRailWestEnd, -78.2], [cascRailWestEnd, -77.8], [SINK.nwNorthX - 0.2, -77.8]],
      // North rim between creek cascade opening and northEntry stairs (seals into creek east bank)
      [[cascRailEastStart, -78.2], [-8.5, -78.2], [-8.5, -77.8], [cascRailEastStart, -77.8]],
      // North rim east of northEntry stairs (extends flush into Q13 core wall)
      [[5.5, -78.2], [13.50, -78.2], [13.50, -77.8], [5.5, -77.8]],
      // NW chamfer rim (-66.5,-45.0) -> (-42.0,-78.0), keeps wide clearance from Q16 & R38/R89
      [
        [chamfAx - sinkChamferInNx * chamfHalfT, chamfAz - sinkChamferInNz * chamfHalfT],
        [chamfBx - sinkChamferInNx * chamfHalfT, chamfBz - sinkChamferInNz * chamfHalfT],
        [chamfBx + sinkChamferInNx * chamfHalfT, chamfBz + sinkChamferInNz * chamfHalfT],
        [chamfAx + sinkChamferInNx * chamfHalfT, chamfAz + sinkChamferInNz * chamfHalfT],
      ],
      // West rim (south of NW chamfer corner z=-45.0)
      [[-66.7, SINK.nwWestZ - 0.2], [-66.3, SINK.nwWestZ - 0.2], [-66.3, -21.3], [-66.7, -21.3]],
      // South rim west of southExit stairs
      [[-66.7, -21.7], [2.2, -21.7], [2.2, -21.3], [-66.7, -21.3]],
      // West & East cheek glass railings of southExit B1->1F staircase (east cheek seals flush into Q13 sloped west wall)
      [[2.0, -36.5], [2.4, -36.5], [2.4, -21.5], [2.0, -21.5]],
      [[12.15, -36.5], [12.55, -36.5], [12.25, -21.5], [11.90, -21.5]],
      // Side cheek walls & center glass divider railing of northEntry stairs
      [[-8.7, -78.0], [-8.3, -78.0], [-8.3, -65.0], [-8.7, -65.0]],
      [[-1.68, -78.0], [-1.32, -78.0], [-1.32, -65.0], [-1.68, -65.0]],
      [[5.3, -78.0], [5.7, -78.0], [5.7, -65.0], [5.3, -65.0]],
      // B1 wooden boardwalk waterside steel balustrade railing
      [[-8.52, -63.4], [-8.18, -63.4], [-8.18, -37.0], [-8.52, -37.0]],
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

    // Waterside plaza ornamental flowerbed (south 1F plaza bed only — north beds removed for restored Q13-Q16 woodland & creek)
    const plazaBedRects = [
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
        // Allow walking smoothly across any footbridge deck spanning the creek (bridge side railings still block lateral exit!)
        const onBridgeWalkway = bridgeMeta.length > 0 && !!sampleBridge(px, pz, radius + 0.35, -0.10);
        for (let gx = c0; gx <= c1; gx++) {
          for (let gz = r0; gz <= r1; gz++) {
            const arr = solidGrid.get(gx + ',' + gz);
            if (!arr) continue;
            for (let s = 0; s < arr.length; s++) {
              const obj = arr[s];
              if (obj._stamp === sStamp) continue;
              obj._stamp = sStamp;
              if (obj.kind === 'creek' && onBridgeWalkway) continue;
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
      // Footbridges over creek -> wood timber deck
      if (sampleBridge(x, z, 0.25, -0.20)) {
        return 'wood';
      }
      // K-RD courtyard basin stone walkway bridges, end approach ramps & stone garden aprons -> stone
      if (sampleKrdWalkDeck(x, z, 0, 0)) {
        return 'stone';
      }
      for (let i = 0; i < krdBasinsMeta.length; i++) {
        const kb = krdBasinsMeta[i];
        const gbb = kb.gardenBBox;
        if (gbb && x >= gbb.minX && x <= gbb.maxX && z >= gbb.minZ && z <= gbb.maxZ && pointInPolygon(x, z, kb.gardenPolygon)) {
          return 'stone';
        }
      }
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
      // Sports courts & shuttle bus parking lot
      for (let i = 0; i < sportsCourtsMeta.length; i++) {
        const sc = sportsCourtsMeta[i];
        const bb = sc.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, sc.polygon)) {
          return sc.sport === 'football' ? 'turf' : 'court';
        }
      }
      if (busLotMeta) {
        const bb = busLotMeta.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, busLotMeta.polygon)) {
          return 'asphalt';
        }
      }
      for (let i = 0; i < surfaceParkingMeta.length; i++) {
        const sp = surfaceParkingMeta[i];
        const bb = sp.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, sp.polygon)) {
          return 'asphalt';
        }
      }
      if (findPavilionAt(x, z)) {
        return 'stone';
      }
      for (let i = 0; i < corridorMeta.length; i++) {
        const cr = corridorMeta[i];
        const bb = cr.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, cr.polygon)) {
          return 'stone';
        }
      }
      // Curved stone park footpaths (including Q16-bridge-Q13 approaches & Central Park paths)
      if (isOnParkPath(x, z, 0.15)) {
        return 'stone';
      }
      // Named hardscape plazas (J-zone Q9 south, Q10/Q11 courtyard, K-north garden circle, Q27, K-EXH, SE-A/SE-B)
      const plHit = findPlazaAt(x, z);
      if (plHit) {
        if (plHit.style === 'roundabout' && plHit.islandRadius && plHit.center
          && Math.hypot(x - plHit.center[0], z - plHit.center[1]) <= plHit.islandRadius - 0.15) {
          return 'grass';
        }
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
      // Restored Q13-Q16 creek woodland corridor -> natural grass (when not on paths/bridge)
      if (x >= -53 && x <= 6 && z >= -146 && z <= -81) {
        return 'grass';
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
    function getLocationInfo(x, z, y) {
      const strictParcel = getStrictParcelId(x, z);
      const zoneGroup = strictParcel || 'outer';

      // Sports courts & Huawei shuttle bus parking lot (high priority, spans M-south & SE-B)
      for (let i = 0; i < sportsCourtsMeta.length; i++) {
        const sc = sportsCourtsMeta[i];
        const bb = sc.bbox;
        if (x >= bb.minX - 6 && x <= bb.maxX + 6 && z >= bb.minZ - 6 && z <= bb.maxZ + 6) {
          if (pointInPolygon(x, z, sc.polygon) || distToPolygonEdges(x, z, sc.polygon) < 5) {
            return {
              title: sc.name,
              zone: 'sports',
              zoneGroup: sc.zone === 'M' ? 'M' : 'outer',
              nearPark: true,
            };
          }
        }
      }
      if (busLotMeta) {
        const bb = busLotMeta.bbox;
        if (x >= bb.minX - 5 && x <= bb.maxX + 5 && z >= bb.minZ - 5 && z <= bb.maxZ + 5) {
          if (pointInPolygon(x, z, busLotMeta.polygon) || distToPolygonEdges(x, z, busLotMeta.polygon) < 4) {
            return {
              title: busLotMeta.name || '华为员工班车停车场',
              zone: 'buslot',
              zoneGroup: 'outer',
              nearPark: false,
            };
          }
        }
      }

      // When outside all campus parcels (M / K / J), check canals & external municipal roads
      if (!strictParcel) {
        for (let i = 0; i < canalMeta.length; i++) {
          const cn = canalMeta[i];
          const bb = cn.bbox;
          if (x >= bb.minX - 30 && x <= bb.maxX + 30 && z >= bb.minZ - 30 && z <= bb.maxZ + 30) {
            if (distToPolygonEdges(x, z, cn.polygon) < 26) {
              return {
                title: cn.id === 'CANAL_JINGMI' ? '京密引水渠 · 滨河绿岸' : cn.name,
                zone: 'canal',
                zoneGroup: 'outer',
                nearPark: true,
              };
            }
          }
        }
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

      // Q13-Q16 arched creek footbridge (high priority when walking on or beside bridge)
      const brLoc = sampleBridge(x, z, 3.2, 2.2);
      if (brLoc) {
        return {
          title: brLoc.bridge.name || 'Q13-Q16 溪上小桥',
          zone: 'bridge',
          zoneGroup: brLoc.bridge.zone || 'M',
          nearPark: true,
        };
      }

      // SE-A <-> SE-B enclosed skybridge corridor (only when elevation matches skybridge floor level, not ground below)
      if (typeof y === 'number' && !Number.isNaN(y)) {
        const skyList = data.skybridges || [];
        for (let i = 0; i < skyList.length; i++) {
          const sb = skyList[i];
          if (!sb.start || !sb.end) continue;
          const floorY = typeof sb.floorY === 'number' ? sb.floorY : 9.0;
          const deckH = typeof sb.height === 'number' ? sb.height : 4.2;
          const cx = (sb.start[0] + sb.end[0]) * 0.5;
          const cz = (sb.start[1] + sb.end[1]) * 0.5;
          const deckWorldY = getDemHeight(cx, cz) + floorY;
          if (y >= deckWorldY - 1.5 && y <= deckWorldY + deckH + 1.0
            && distToSegment(x, z, sb.start[0], sb.start[1], sb.end[0], sb.end[1]) < 9.5) {
            return {
              title: sb.name || '东南研发楼 · 空中连廊',
              zone: 'skybridge',
              zoneGroup: sb.zone || 'M',
              nearPark: false,
            };
          }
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
      // Q27 shifted +7.2m south to align with satellite footprint
      if (Math.hypot(x + 201, z + 90.8) < 16) {
        return { title: '华为 Q27 · 1F 咖啡厅', zone: 'q27cafe', zoneGroup: 'M', nearPark: false };
      }
      if (Math.hypot(x + 226, z + 40.8) < 16) {
        return { title: '华为 Q27 · 1F 图书馆', zone: 'q27lib', zoneGroup: 'M', nearPark: false };
      }
      if (x >= -15 && x <= 95 && z >= -364 && z <= -324) {
        return { title: '华为北京会展中心 · 前广场', zone: 'plaza', zoneGroup: 'K', nearPark: false, plazaNote: '华为北京会展中心 · 南侧迎宾广场' };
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

      // Named Plazas (K-north garden plazas, J-zone Q9 south grand plaza, Q10/Q11 courtyard plaza, etc.)
      const plLoc = findPlazaAt(x, z);
      if (plLoc) {
        if (plLoc.id === 'PLAZA_K_NORTH_GARDEN' || plLoc.id === 'PLAZA_K_NORTH_FORECOURT') {
          return {
            title: 'K区北侧园林 · ' + (plLoc.id === 'PLAZA_K_NORTH_GARDEN' ? '圆形园林广场' : '主楼前庭广场'),
            zone: 'garden',
            zoneGroup: 'K',
            nearPark: true,
          };
        }
        if (plLoc.id === 'PLAZA_J_Q9_SOUTH') {
          return {
            title: 'J区 Q9 · 南侧大广场',
            zone: 'plaza',
            zoneGroup: 'J',
            nearPark: false,
            plazaNote: 'J区 · Q9 餐厅综合楼南侧开阔石材广场',
          };
        }
        if (plLoc.id === 'PLAZA_M_Q10_Q11') {
          return {
            title: 'Q10 / Q11 · 东翼庭院广场',
            zone: 'plaza',
            zoneGroup: 'M',
            nearPark: false,
            plazaNote: 'M区 · S 形白色石材庭院广场',
          };
        }
        if (plLoc.id === 'PLAZA_M_Q27_ROUNDABOUT') {
          return {
            title: 'Q27 · 南侧景观环岛',
            zone: 'plaza',
            zoneGroup: 'M',
            nearPark: true,
            plazaNote: 'M区 · 西门景观环岛与主入口广场',
          };
        }
        return {
          title: plLoc.name,
          zone: 'plaza',
          zoneGroup: plLoc.zone || zoneGroup,
          nearPark: false,
          plazaNote: (plLoc.zone === 'K' ? 'K区 · ' : (plLoc.zone === 'J' ? 'J区 · ' : 'M区 · ')) + '硬质石材铺装广场',
        };
      }

      // Q13-Q16 S-shaped creek corridor (when walking along the creek banks in the restored woodland)
      if (creekOuterBBox && x >= creekOuterBBox.minX - 15 && x <= creekOuterBBox.maxX + 15 &&
          z >= creekOuterBBox.minZ - 15 && z <= creekOuterBBox.maxZ + 15) {
        if (distToPolygonEdges(x, z, data.creek.outer) < 14) {
          return { title: data.creek.name || 'Q13-Q16 景观小溪', zone: 'creek', zoneGroup: 'M', nearPark: true };
        }
      }

      // K-zone north garden complex general grounds (inside north ring road)
      if (zoneGroup === 'K' && x >= -40 && x <= 125 && z >= -668 && z <= -530) {
        return { title: 'K区北侧园林 · 接待建筑群', zone: 'garden', zoneGroup: 'K', nearPark: true };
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

    /* Check if point is clear of buildings/water/creek/bridges/canals/plazas/sports/aux/canopies (used for tree/lamp placement) */
    function isClearOfBuildingsAndWater(x, z, margin) {
      const m = margin || 2.0;
      if (data.water) {
        if (pointInPolygon(x, z, data.water.outer) || distToPolygonEdges(x, z, data.water.outer) < m) {
          return false;
        }
      }
      if (creekOuterBBox && x >= creekOuterBBox.minX - m && x <= creekOuterBBox.maxX + m &&
          z >= creekOuterBBox.minZ - m && z <= creekOuterBBox.maxZ + m) {
        if (pointInPolygon(x, z, data.creek.outer) || distToPolygonEdges(x, z, data.creek.outer) < Math.min(m, 2.2)) {
          return false;
        }
      }
      if (sampleBridge(x, z, Math.min(m, 2.5), Math.min(m, 2.2))) {
        return false;
      }
      if (isOnParkPath(x, z, Math.min(m, 1.3))) {
        return false;
      }
      for (let i = 0; i < canalMeta.length; i++) {
        const cn = canalMeta[i];
        const bb = cn.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, cn.polygon) || distToPolygonEdges(x, z, cn.polygon) < m) {
          return false;
        }
      }
      for (let i = 0; i < gardenPondsMeta.length; i++) {
        const gp = gardenPondsMeta[i];
        const bb = gp.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, gp.polygon) || distToPolygonEdges(x, z, gp.polygon) < Math.min(m, 2.2)) {
          return false;
        }
      }
      for (let i = 0; i < surfaceParkingMeta.length; i++) {
        const sp = surfaceParkingMeta[i];
        const bb = sp.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, sp.polygon) || distToPolygonEdges(x, z, sp.polygon) < Math.min(m, 2.0)) {
          return false;
        }
      }
      for (let i = 0; i < corridorMeta.length; i++) {
        const cr = corridorMeta[i];
        const bb = cr.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, cr.polygon) || distToPolygonEdges(x, z, cr.polygon) < Math.min(m, 2.0)) {
          return false;
        }
      }
      const pMargin = Math.min(m, 1.6);
      for (let i = 0; i < plazaMeta.length; i++) {
        const pl = plazaMeta[i];
        const bb = pl.bbox;
        if (x < bb.minX - pMargin || x > bb.maxX + pMargin || z < bb.minZ - pMargin || z > bb.maxZ + pMargin) continue;
        if (pl.style === 'roundabout' && pl.islandRadius && pl.center
          && Math.hypot(x - pl.center[0], z - pl.center[1]) < pl.islandRadius - 1.5) {
          continue;
        }
        if (pointInPolygon(x, z, pl.polygon) || distToPolygonEdges(x, z, pl.polygon) < pMargin) {
          return false;
        }
      }
      const sMargin = Math.min(m, 2.2);
      for (let i = 0; i < sportsCourtsMeta.length; i++) {
        const sc = sportsCourtsMeta[i];
        const bb = sc.bbox;
        if (x < bb.minX - sMargin || x > bb.maxX + sMargin || z < bb.minZ - sMargin || z > bb.maxZ + sMargin) continue;
        if (pointInPolygon(x, z, sc.polygon) || distToPolygonEdges(x, z, sc.polygon) < sMargin) {
          return false;
        }
      }
      if (busLotMeta) {
        const bb = busLotMeta.bbox;
        if (x >= bb.minX - sMargin && x <= bb.maxX + sMargin && z >= bb.minZ - sMargin && z <= bb.maxZ + sMargin) {
          if (pointInPolygon(x, z, busLotMeta.polygon) || distToPolygonEdges(x, z, busLotMeta.polygon) < sMargin) {
            return false;
          }
        }
      }
      for (let i = 0; i < auxMeta.length; i++) {
        const aux = auxMeta[i];
        const bb = aux.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, aux.polygon) || distToPolygonEdges(x, z, aux.polygon) < m) {
          return false;
        }
      }
      for (let i = 0; i < canopyMeta.length; i++) {
        const gc = canopyMeta[i];
        const bb = gc.bbox;
        if (x < bb.minX - m || x > bb.maxX + m || z < bb.minZ - m || z > bb.maxZ + m) continue;
        if (pointInPolygon(x, z, gc.polygon) || distToPolygonEdges(x, z, gc.polygon) < m) {
          return false;
        }
      }
      for (let i = 0; i < krdBasinsMeta.length; i++) {
        const cb = krdBasinsMeta[i];
        const bb = cb.bbox;
        if (x < bb.minX - 1.5 || x > bb.maxX + 1.5 || z < bb.minZ - 1.5 || z > bb.maxZ + 1.5) continue;
        if (pointInPolygon(x, z, cb.waterPolygon) || distToPolygonEdges(x, z, cb.waterPolygon) < 1.5) {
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
