/* Animated Campus Pedestrians & Strolling Colleagues (using smooth articulated character rig) */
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

  function shortestAngleDiff(a, b) {
    let d = (b - a + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  function buildPedestrians(scene, data, collision, traffic) {
    const root = new THREE.Group();
    root.name = 'campus-pedestrians';
    const rng = seededRandom(88421);

    // Curated coat + inner-shirt pairings for natural campus attire & compact material reuse
    const outfitPalette = [
      { coat: 0x2b435c, shirt: 0xf6f7f9 }, // Navy blazer + crisp white (shared with player)
      { coat: 0x4f6475, shirt: 0xf6f7f9 }, // Slate blue + crisp white
      { coat: 0xd8d0c3, shirt: 0x2c323b }, // Warm sand trench + charcoal knit
      { coat: 0x5c705c, shirt: 0xf3eee4 }, // Sage jacket + cream tee
      { coat: 0x844747, shirt: 0xf6f7f9 }, // Burgundy cardigan + white shirt
      { coat: 0xb9a892, shirt: 0x2c323b }, // Khaki coat + dark inner
      { coat: 0x343d48, shirt: 0xdbe5ee }, // Charcoal hoodie + ice blue
      { coat: 0xbf8359, shirt: 0xf3eee4 }, // Terracotta jacket + warm cream
      { coat: 0x385753, shirt: 0xf6f7f9 }, // Forest teal + crisp white
      { coat: 0xe3dfd6, shirt: 0x2c323b }, // Ivory pullover + dark collar
    ];
    const pantsPalette = [0x262b33, 0x323b47, 0x44403b, 0x5c5347];
    const shoePalette = [0xf4f4f0, 0x30353b, 0xdbd6cb];
    const skinPalette = [0xebc0a0, 0xf2ccb0, 0xf5d4bc, 0xe4b898];
    const hairPalette = [0x1c1816, 0x2a201a, 0x3a2a20];
    const bagPalette = [0x343c47, 0x49515c, 0x5a473a];
    const hairStyles = ['short', 'parted', 'short', 'bob', 'ponytail', 'long'];

    function randomLook() {
      const style = hairStyles[Math.floor(rng() * hairStyles.length)];
      const isMaleStyle = style === 'short' || style === 'parted';
      const propRoll = rng();
      const prop = propRoll < 0.22 ? 'coffee' : (propRoll < 0.36 ? 'laptop' : (propRoll < 0.46 ? 'phone' : null));
      const outfit = outfitPalette[Math.floor(rng() * outfitPalette.length)];
      return {
        coatColor: outfit.coat,
        shirtColor: outfit.shirt,
        pantsColor: pantsPalette[Math.floor(rng() * pantsPalette.length)],
        shoeColor: shoePalette[Math.floor(rng() * shoePalette.length)],
        skinColor: skinPalette[Math.floor(rng() * skinPalette.length)],
        hairColor: hairPalette[Math.floor(rng() * hairPalette.length)],
        bagColor: bagPalette[Math.floor(rng() * bagPalette.length)],
        hairStyle: style,
        hasBag: rng() < 0.64,
        hasBadge: rng() < 0.88,
        hasGlasses: rng() < 0.38,
        prop,
        scale: isMaleStyle ? (0.97 + rng() * 0.08) : (0.90 + rng() * 0.07),
      };
    }

    // Curated scenic walking loops strictly on open plazas, waterside boardwalk, courtyards & central park
    // Every segment is validated clear of building cores, water, sunken railings, flowerbeds & planters.
    const walkLoops = [
      // 1. Sunken B1 Waterside Boardwalk -> South B1->1F Stairs -> 1F Plaza -> Creek Footbridge -> North Entry Steps Loop
      {
        pts: [
          [-4.5, -86], [-4.5, -76], [-4.5, -62], [-4.5, -46], [6.5, -42],
          [6.5, -20], [6.5, -13], [46, -13], [46, -8.5], [18, -8.5], [-10, -11],
          [-70, -14], [-72, -52], [-72, -74.8], [-53.5, -75.0], [-45, -83.6],
          [-37, -85.6], [-23.4, -88.4], [-18.7, -88.3], [-14.0, -88.2], [-7.5, -88.0],
        ],
        count: 6,
      },
      // 2. Q13 -> Q14 Courtyard -> North Plaza Loop
      {
        pts: [
          [4, -108], [34, -124], [52, -138], [80, -130], [72, -110],
          [38, -110], [6, -104], [4, -88], [-10, -88], [-10, -108],
        ],
        count: 4,
      },
      // 3. Q15 / Q16 Courtyard & Pond North Promenade (clear of creek & Q16 south garage canopy)
      {
        pts: [
          [-32, -87], [-52.5, -82.8], [-51, -104], [-51, -155.5], [-78, -162],
          [-114, -162], [-134, -148], [-134, -126], [-162, -126], [-162, -76],
          [-126, -73], [-104, -74.2], [-74, -74.8], [-52.5, -77.5], [-45, -83.6],
        ],
        count: 5,
      },
      // 4. Central Park Leisure Walk Loop
      {
        pts: [
          [-40, -10], [-64, 42], [-86, 86], [-116, 126], [-98, 174],
          [-56, 184], [-28, 140], [-20, 88], [-12, 34],
        ],
        count: 6,
      },
      // 5. Q19 / Q20 & Q27 West Campus Loop
      {
        pts: [
          [-134, 24], [-150, 66], [-178, 86], [-186, 108], [-170, 110],
          [-148, 76], [-116, 86], [-126, 38], [-172, -26], [-186, -68], [-142, -72],
        ],
        count: 4,
      },
      // 6. Q10 / Q11 East Campus Courtyard Loop
      {
        pts: [
          [176, -148], [218, -122], [254, -114], [254, -84], [212, -82],
          [176, -54], [156, -98],
        ],
        count: 4,
      },
      // 7. K-zone Exhibition Center & Central Plaza Loop
      {
        pts: [
          [18, -334], [86, -336], [136, -372], [148, -456], [146, -536],
          [116, -526], [116, -460], [116, -396], [62, -342],
        ],
        count: 4,
      },
      // 8. J-zone Q5 / Q9 / Q6 Promenade Loop
      {
        pts: [
          [-382, -568], [-442, -584], [-486, -584], [-488, -520], [-534, -519],
          [-578, -518], [-614, -530], [-614, -586], [-614, -644], [-550, -645],
          [-486, -646], [-482, -678], [-434, -678], [-386, -678], [-382, -612],
        ],
        count: 5,
      },
      // 9. J-zone Q6 / Q7 & North Entrance Loop
      {
        pts: [
          [-264, -508], [-226, -514], [-226, -554], [-178, -553], [-132, -552],
          [-98, -568], [-98, -624], [-98, -678], [-160, -682], [-216, -682],
          [-274, -682], [-312, -680], [-356, -650], [-358, -604], [-358, -558],
          [-330, -512],
        ],
        count: 4,
      },
      // 10. Scenic Q13-Q16 Creek Footbridge & Restored Woodland Loop (walks smoothly over arched bridge!)
      {
        pts: [
          [-52.5, -82.8], [-45, -83.6], [-37, -85.6], [-29.5, -87.4],
          [-23.4, -88.4], [-18.7, -88.3], [-14.0, -88.2], [-9.8, -87.8],
          [-5, -88.5], [-4, -108], [-8, -130], [-10, -146.5],
          [-22, -148.5], [-38, -152.5], [-53.5, -155.5], [-54, -128], [-53.5, -102],
        ],
        count: 4,
      },
      // 11. K-zone North Garden Complex Scenic Loop
      {
        pts: [
          [44, -526], [26, -546], [18, -572], [24, -600],
          [42, -614], [62, -614], [80, -598], [82, -570], [70, -544], [54, -526],
        ],
        count: 2,
      },
    ];

    const npcs = [];

    walkLoops.forEach((loop, li) => {
      // Pre-validate every waypoint so NPCs never clip solid cores or water
      const safePts = loop.pts.map((p) => {
        const r = collision.resolvePosition(p[0], p[1], 0.65);
        return [r.x, r.z];
      });

      for (let i = 0; i < loop.count; i++) {
        const isPairFollower = (i % 3 === 1);
        const startIdx = Math.floor((safePts.length / loop.count) * i) % safePts.length;
        const nextIdx = (startIdx + 1) % safePts.length;
        const tInit = rng() * 0.75;
        const px = safePts[startIdx][0] + (safePts[nextIdx][0] - safePts[startIdx][0]) * tInit;
        const pz = safePts[startIdx][1] + (safePts[nextIdx][1] - safePts[startIdx][1]) * tInit;
        const look = randomLook();
        const npcRadius = 0.36 * look.scale;
        let safeStart = collision.resolvePosition(px, pz, Math.max(0.55, npcRadius + 0.15));
        let gy0 = collision.getGroundHeight ? collision.getGroundHeight(safeStart.x, safeStart.z) : 0;
        if (traffic && traffic.resolvePlayerCollision) {
          const vt = traffic.resolvePlayerCollision(safeStart.x, safeStart.z, gy0, npcRadius + 0.1);
          if (vt.hit) {
            safeStart = collision.resolvePosition(vt.x, vt.z, Math.max(0.55, npcRadius + 0.15));
            gy0 = collision.getGroundHeight ? collision.getGroundHeight(safeStart.x, safeStart.z) : 0;
          }
        }

        const ch = window.BeiyanApp.createSmoothCharacter(look);
        ch.root.position.set(safeStart.x, gy0, safeStart.z);
        const dir = (i % 2 === 0 || isPairFollower) ? 1 : -1;
        const targetIdx = (startIdx + dir + safePts.length) % safePts.length;
        const initYaw = Math.atan2(-(safePts[targetIdx][0] - safeStart.x), -(safePts[targetIdx][1] - safeStart.z));
        ch.root.rotation.y = initYaw;
        root.add(ch.root);

        npcs.push({
          mode: 'walk',
          ch,
          x: safeStart.x,
          y: gy0,
          z: safeStart.z,
          _prevX: safeStart.x,
          _prevZ: safeStart.z,
          _movedThisFrame: false,
          _vx: 0,
          _vz: 0,
          radius: npcRadius,
          yaw: initYaw,
          pts: safePts,
          idx: targetIdx,
          dir,
          speed: 1.25 + rng() * 0.45,
          phase: rng() * Math.PI * 2,
          idleTime: rng() * 10,
          pauseTimer: 0,
          lateralOffset: (rng() - 0.5) * 1.4,
          avoidTimer: 0,
          avoidSign: (i % 2 === 0) ? 1 : -1,
          avoidNx: 0,
          avoidNz: 0,
          stuckTimer: 0,
          consecutiveUnstucks: 0,
        });
      }
    });

    // 7 Scenic stationary / chatting visitors near the pond boardwalk, creek bridge, plaza & park
    const scenicSpots = [
      { pos: [-7.4, -46], yaw: Math.PI * 0.52 },   // Admiring pond from Q13 boardwalk
      { pos: [-7.4, -44.7], yaw: Math.PI * 0.42 }, // Companion chatting on boardwalk
      { pos: [-6.8, -64], yaw: Math.PI * 0.55 },   // Looking across pond toward Q16
      { pos: [1.5, -81], yaw: 2.6 },               // Chatting near Q13 entrance plaza
      { pos: [2.6, -80.2], yaw: -0.6 },            // Companion facing them
      { pos: [-78, 122], yaw: 1.2 },               // Relaxing in Central Park
      { pos: [-25.5, -86.2], yaw: -1.45 },         // Admiring Q13-Q16 creek & arched footbridge
    ];

    scenicSpots.forEach((sp) => {
      const look = randomLook();
      const npcRadius = 0.36 * look.scale;
      const safe = collision.resolvePosition(sp.pos[0], sp.pos[1], Math.max(0.55, npcRadius + 0.15));
      const ch = window.BeiyanApp.createSmoothCharacter(look);
      const gy = collision.getGroundHeight ? collision.getGroundHeight(safe.x, safe.z) : 0;
      ch.root.position.set(safe.x, gy, safe.z);
      ch.root.rotation.y = sp.yaw;
      root.add(ch.root);
      npcs.push({
        mode: 'idle',
        ch,
        x: safe.x,
        y: gy,
        z: safe.z,
        radius: npcRadius,
        yaw: sp.yaw,
        phase: 0,
        idleTime: rng() * 12,
        lookPhase: rng() * Math.PI * 2,
      });
    });

    scene.add(root);

    function separateNpcPairs() {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < npcs.length; i++) {
          const a = npcs[i];
          for (let j = i + 1; j < npcs.length; j++) {
            const b = npcs[j];
            if (Math.abs(a.y - b.y) > 1.75) continue;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const minDist = a.radius + b.radius + 0.08;
            if (Math.abs(dx) > minDist || Math.abs(dz) > minDist) continue;
            const d2 = dx * dx + dz * dz;
            if (d2 >= minDist * minDist) continue;
            const d = Math.sqrt(d2);
            const nx = d > 1e-4 ? dx / d : 1;
            const nz = d > 1e-4 ? dz / d : 0;
            const overlap = minDist - d + 0.005;
            if (a.mode === 'idle' && b.mode === 'idle') {
              // Keep chatting pairs distinct without drifting off spots
              const half = overlap * 0.5;
              a.x -= nx * half; a.z -= nz * half;
              b.x += nx * half; b.z += nz * half;
            } else if (a.mode === 'idle') {
              const rb = collision.resolvePosition(b.x + nx * overlap, b.z + nz * overlap, b.radius + 0.06, b.x, b.z);
              b.x = rb.x; b.z = rb.z;
            } else if (b.mode === 'idle') {
              const ra = collision.resolvePosition(a.x - nx * overlap, a.z - nz * overlap, a.radius + 0.06, a.x, a.z);
              a.x = ra.x; a.z = ra.z;
            } else {
              const half = overlap * 0.5;
              const ra = collision.resolvePosition(a.x - nx * half, a.z - nz * half, a.radius + 0.06, a.x, a.z);
              const rb = collision.resolvePosition(b.x + nx * half, b.z + nz * half, b.radius + 0.06, b.x, b.z);
              a.x = ra.x; a.z = ra.z;
              b.x = rb.x; b.z = rb.z;
            }
          }
        }
      }
    }

    // Ensure zero initial overlap between any NPCs
    separateNpcPairs();
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      n.y = collision.getGroundHeight ? collision.getGroundHeight(n.x, n.z) : 0;
      n.ch.root.position.set(n.x, n.y, n.z);
      if (n.mode === 'walk') {
        n._prevX = n.x;
        n._prevZ = n.z;
      }
    }

    function update(dt, playerPos) {
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        n.idleTime += dt;

        if (n.mode === 'idle') {
          const headLook = Math.sin(n.idleTime * 0.55 + n.lookPhase) * 0.32;
          n.ch.setPose(0, 0, false, n.idleTime, headLook);
          continue;
        }

        const prevX = n.x;
        const prevZ = n.z;
        n._movedThisFrame = false;

        if (n.pauseTimer > 0) {
          n.pauseTimer -= dt;
          // Even while paused, yield to moving vehicles so cars never pass through paused NPCs
          if (traffic && traffic.resolvePlayerCollision) {
            const vt = traffic.resolvePlayerCollision(n.x, n.z, n.y, n.radius + 0.08, prevX, prevZ);
            if (vt.hit) {
              const safe = collision.resolvePosition(vt.x, vt.z, n.radius + 0.06, prevX, prevZ);
              n.x = safe.x;
              n.z = safe.z;
            }
          }
          n._prevX = n.x;
          n._prevZ = n.z;
          const headLook = Math.sin(n.idleTime * 0.7) * 0.35;
          n.ch.setPose(0, 0, false, n.idleTime, headLook);
          continue;
        }

        let target = n.pts[n.idx];
        let dx = target[0] - n.x;
        let dz = target[1] - n.z;
        let dist = Math.hypot(dx, dz);

        if (dist < 1.6) {
          n.idx = (n.idx + n.dir + n.pts.length) % n.pts.length;
          n.stuckTimer = 0;
          n.avoidTimer = 0;
          n.consecutiveUnstucks = 0;
          if (rng() < 0.08) {
            n.pauseTimer = 2.0 + rng() * 3.0;
            n._prevX = n.x;
            n._prevZ = n.z;
            const headLook = Math.sin(n.idleTime * 0.7) * 0.35;
            n.ch.setPose(0, 0, false, n.idleTime, headLook);
            continue;
          }
          // Continue smoothly toward the newly selected waypoint on this same frame
          target = n.pts[n.idx];
          dx = target[0] - n.x;
          dz = target[1] - n.z;
          dist = Math.hypot(dx, dz);
          if (dist < 1e-4) {
            n._prevX = n.x;
            n._prevZ = n.z;
            continue;
          }
        }

        const dirX = dx / dist;
        const dirZ = dz / dist;
        let vx = dirX * n.speed;
        let vz = dirZ * n.speed;

        // Tangential steering around static obstacles (trees, lamps, columns, walls)
        if (n.avoidTimer > 0) {
          n.avoidTimer = Math.max(0, n.avoidTimer - dt);
          const tx = -n.avoidNz * n.avoidSign;
          const tz = n.avoidNx * n.avoidSign;
          const blend = Math.min(1, 0.55 + n.avoidTimer * 0.65);
          vx = (dirX * (1 - blend * 0.7) + tx * blend + n.avoidNx * 0.18) * n.speed;
          vz = (dirZ * (1 - blend * 0.7) + tz * blend + n.avoidNz * 0.18) * n.speed;
          const vMag = Math.hypot(vx, vz);
          if (vMag > 1e-4) {
            vx = (vx / vMag) * n.speed;
            vz = (vz / vMag) * n.speed;
          }
        }

        // Gentle polite steering around player (same elevation tier only)
        if (playerPos && Math.abs(n.y - playerPos.y) < 1.8) {
          const pdx = n.x - playerPos.x;
          const pdz = n.z - playerPos.z;
          const pDist = Math.hypot(pdx, pdz);
          if (pDist < 2.2 && pDist > 0.05) {
            const push = (2.2 - pDist) * 1.35;
            vx += (pdx / pDist) * push;
            vz += (pdz / pDist) * push;
          }
        }

        // Gentle polite steering around other NPCs so colleagues step around each other
        for (let j = 0; j < npcs.length; j++) {
          if (j === i) continue;
          const o = npcs[j];
          if (Math.abs(n.y - o.y) > 1.75) continue;
          const odx = n.x - o.x;
          const odz = n.z - o.z;
          if (Math.abs(odx) > 1.6 || Math.abs(odz) > 1.6) continue;
          const oDist = Math.hypot(odx, odz);
          if (oDist < 1.6 && oDist > 0.05) {
            const push = (1.6 - oDist) * 1.15;
            vx += (odx / oDist) * push;
            vz += (odz / oDist) * push;
          }
        }

        let next = collision.resolvePosition(n.x + vx * dt, n.z + vz * dt, n.radius + 0.08, prevX, prevZ);
        const staticHit = next.hit;
        const hitNx = next.nx;
        const hitNz = next.nz;
        if (traffic && traffic.resolvePlayerCollision) {
          const vt = traffic.resolvePlayerCollision(next.x, next.z, n.y, n.radius + 0.08, prevX, prevZ);
          if (vt.hit) {
            next = collision.resolvePosition(vt.x, vt.z, n.radius + 0.08, prevX, prevZ);
          }
        }

        // Runtime obstacle-avoidance trigger when colliding with static obstacle & making little forward progress
        const forwardProg = (next.x - prevX) * dirX + (next.z - prevZ) * dirZ;
        if (staticHit && forwardProg < n.speed * dt * 0.45 && (hitNx !== 0 || hitNz !== 0)) {
          if (n.avoidTimer <= 0.12) {
            // Choose tangent (-nz, nx) vs (nz, -nx) aligned toward target (deterministic tie-break)
            const t1Dot = (-hitNz) * dirX + hitNx * dirZ;
            const t2Dot = hitNz * dirX + (-hitNx) * dirZ;
            if (Math.abs(t1Dot - t2Dot) > 0.12) {
              n.avoidSign = t1Dot >= t2Dot ? 1 : -1;
            }
          }
          n.avoidNx = hitNx;
          n.avoidNz = hitNz;
          n.avoidTimer = 0.65;
        }

        // Progress monitor & unstuck recovery (> 2.5s without meaningful progress toward target)
        const newDist = Math.hypot(target[0] - next.x, target[1] - next.z);
        const distReduced = dist - newDist;
        if (distReduced < n.speed * dt * 0.18) {
          n.stuckTimer += dt;
          if (n.stuckTimer > 2.5) {
            n.stuckTimer = 0;
            n.avoidTimer = 0;
            n.consecutiveUnstucks++;
            if (n.consecutiveUnstucks >= 2) {
              n.dir = -n.dir;
              n.consecutiveUnstucks = 0;
            }
            n.idx = (n.idx + n.dir + n.pts.length) % n.pts.length;
          }
        } else {
          n.stuckTimer = Math.max(0, n.stuckTimer - dt * 1.5);
        }

        n.x = next.x;
        n.z = next.z;
        n._prevX = prevX;
        n._prevZ = prevZ;
        n._vx = vx;
        n._vz = vz;
        n._movedThisFrame = true;
      }

      // Hard pairwise separation so NO two people ever pass through each other
      separateNpcPairs();

      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        n.y = collision.getGroundHeight ? collision.getGroundHeight(n.x, n.z) : 0;
        n.ch.root.position.set(n.x, n.y, n.z);
        if (n.mode === 'walk') {
          if (n._movedThisFrame) {
            const stepDx = n.x - n._prevX;
            const stepDz = n.z - n._prevZ;
            const moved = Math.hypot(stepDx, stepDz);
            const actualSpeed = moved / Math.max(dt, 0.001);
            if (actualSpeed > 0.15) {
              const targetYaw = Math.atan2(-(n._vx || stepDx), -(n._vz || stepDz));
              n.yaw += shortestAngleDiff(n.yaw, targetYaw) * (1 - Math.exp(-8 * dt));
              n.phase += dt * (4.6 + actualSpeed * 1.6);
            }
            n.ch.root.rotation.y = n.yaw;
            n.ch.setPose(n.phase, Math.min(1, actualSpeed / 1.5), false, n.idleTime, 0);
          } else {
            // Keep _prev synced while paused / non-stepping so resume never computes a stale jump
            n._prevX = n.x;
            n._prevZ = n.z;
          }
        }
      }
    }

    /* Hard circle-circle collision: prevent player from walking through any walking or stationary pedestrian */
    function resolvePlayerCollision(px, pz, py, radius, prevX, prevZ) {
      let x = px;
      let z = pz;
      let hit = false;
      let nxSum = 0;
      let nzSum = 0;
      const pr = radius || 0.50;
      const hasPrev = typeof prevX === 'number' && typeof prevZ === 'number';

      for (let pass = 0; pass < 2; pass++) {
        let passHit = false;
        for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i];
          if (typeof py === 'number' && Math.abs(py - n.y) > 1.75) continue;
          const minDist = pr + n.radius + 0.06;
          const dx = x - n.x;
          const dz = z - n.z;
          if (Math.abs(dx) > minDist || Math.abs(dz) > minDist) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 >= minDist * minDist) continue;

          const d = Math.sqrt(d2);
          let nx, nz;
          if (d > 1e-5) {
            nx = dx / d;
            nz = dz / d;
          } else if (hasPrev) {
            const pdx = prevX - n.x;
            const pdz = prevZ - n.z;
            const pd = Math.hypot(pdx, pdz);
            nx = pd > 1e-5 ? pdx / pd : 1;
            nz = pd > 1e-5 ? pdz / pd : 0;
          } else {
            nx = 1;
            nz = 0;
          }

          const push = minDist - d + 0.008;
          x += nx * push;
          z += nz * push;
          nxSum += nx;
          nzSum += nz;
          hit = true;
          passHit = true;
        }
        if (!passHit) break;
      }

      const nLen = Math.hypot(nxSum, nzSum);
      return {
        x,
        z,
        hit,
        nx: nLen > 1e-6 ? nxSum / nLen : 0,
        nz: nLen > 1e-6 ? nzSum / nLen : 0,
      };
    }

    return {
      group: root,
      count: npcs.length,
      getActors: () => npcs,
      resolvePlayerCollision,
      update,
    };
  }

  window.BeiyanApp.buildPedestrians = buildPedestrians;
})();
