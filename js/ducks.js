/* Swimming Ducks & Duckling Family in Central Landscape Pond (way/433824146) */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function createDuckMesh(variant) {
    // variant: 'mallard' (emerald head male), 'hen' (warm brown mother), 'duckling' (fluffy yellow chick)
    const g = new THREE.Group();
    const isBaby = variant === 'duckling';
    const scale = isBaby ? 0.46 : (variant === 'mallard' ? 1.05 : 0.96);

    let bodyCol = 0x8f775c;
    let wingCol = 0x6f5a44;
    let headCol = 0x8a7054;
    let chestCol = 0xa89278;
    let beakCol = 0xe08d28;
    if (variant === 'mallard') {
      bodyCol = 0xc8c3ba;
      wingCol = 0x6b6760;
      headCol = 0x165b3c; // Classic iridescent mallard green head
      chestCol = 0x6b3b28;
      beakCol = 0xebb628;
    } else if (variant === 'duckling') {
      bodyCol = 0xf4cf4e;
      wingCol = 0xe8bc38;
      headCol = 0xf7d65c;
      chestCol = 0xf9de73;
      beakCol = 0xe87d24;
    }

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.78, metalness: 0.02 });
    const wingMat = new THREE.MeshStandardMaterial({ color: wingCol, roughness: 0.82 });
    const headMat = new THREE.MeshStandardMaterial({
      color: headCol,
      roughness: variant === 'mallard' ? 0.38 : 0.78,
      metalness: variant === 'mallard' ? 0.25 : 0.02,
    });
    const chestMat = new THREE.MeshStandardMaterial({ color: chestCol, roughness: 0.8 });
    const beakMat = new THREE.MeshStandardMaterial({ color: beakCol, roughness: 0.5 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.15, metalness: 0.2 });

    // Smooth buoyant oval body (aligned along +Z forward)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), bodyMat);
    body.scale.set(0.86, 0.72, 1.38);
    body.position.set(0, 0.11, 0);
    body.castShadow = true;
    g.add(body);

    // Chest cushion
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), chestMat);
    chest.scale.set(0.9, 0.84, 0.95);
    chest.position.set(0, 0.13, 0.2);
    g.add(chest);

    // Folded sleek wings on sides
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), wingMat);
      wing.scale.set(0.32, 0.62, 1.48);
      wing.position.set(side * 0.18, 0.14, -0.04);
      wing.rotation.y = side * 0.12;
      g.add(wing);
    });

    // Cute upturned tail feathers (-Z)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 10), wingMat);
    tail.rotation.x = -1.15;
    tail.position.set(0, 0.19, -0.34);
    g.add(tail);

    // Articulated neck + head pivot (allows gentle bobbing & pecking water!)
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.18, 0.24);
    g.add(neckPivot);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.13, 8, 12), headMat);
    neck.position.set(0, 0.1, 0.02);
    neck.rotation.x = 0.15;
    neckPivot.add(neck);

    if (variant === 'mallard') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.07, 0.014, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.75 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.06, 0.015);
      neckPivot.add(ring);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), headMat);
    head.scale.set(0.92, 0.92, 1.08);
    head.position.set(0, 0.23, 0.055);
    head.castShadow = true;
    neckPivot.add(head);

    // Flat rounded orange duck bill
    const bill = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.085, 6, 10), beakMat);
    bill.rotation.x = Math.PI / 2;
    bill.scale.set(1.25, 0.55, 1.0);
    bill.position.set(0, 0.205, 0.195);
    neckPivot.add(bill);

    // Shiny dark little eyes
    const eyeGeo = new THREE.SphereGeometry(0.018, 8, 8);
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.086, 0.252, 0.11);
      neckPivot.add(eye);
    });

    // Soft V-wake ripple rings trailing behind duck on the water surface
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xeef9ff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const wake1 = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.30, 20), wakeMat);
    wake1.rotation.x = -Math.PI / 2;
    wake1.position.set(0, 0.02, -0.06);
    g.add(wake1);

    const wake2 = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.19, 16), wakeMat.clone());
    wake2.rotation.x = -Math.PI / 2;
    wake2.position.set(0, 0.02, -0.44);
    g.add(wake2);

    g.scale.setScalar(scale);
    return { group: g, neckPivot, wake1, wake2 };
  }

  function buildPondDucks(scene, data) {
    const root = new THREE.Group();
    root.name = 'pond-ducks';
    if (!data.water || !data.water.center) {
      return { group: root, count: 0, update: function () {} };
    }

    // Strictly verified interior water loops inside way/433824146 water.inner (zero land crossing, clear of center fountain!)
    const familyLoopPts = [
      [-16.2, -59.5],
      [-16.0, -51.5],
      [-16.4, -42.0],
      [-22.5, -40.5],
      [-26.5, -46.0],
      [-25.0, -54.5],
      [-19.8, -59.8],
    ];
    const soloLoopPts = [
      [-34.5, -55.8],
      [-43.2, -52.2],
      [-46.2, -42.5],
      [-51.8, -34.8],
      [-45.0, -33.0],
      [-36.5, -37.2],
      [-31.2, -41.0],
      [-29.0, -51.5],
    ];

    const SINK_WATER_Y = -2.2 + 0.28; // Real sunken B1 waterside basin surface!

    function makeCatmullCurve(pts) {
      const vecs = pts.map((p) => new THREE.Vector3(p[0], SINK_WATER_Y, p[1]));
      return new THREE.CatmullRomCurve3(vecs, true, 'catmullrom', 0.5);
    }

    const familyCurve = makeCatmullCurve(familyLoopPts);
    const soloCurve = makeCatmullCurve(soloLoopPts);

    const ducks = [];

    // 1. Mother duck + 4 cute yellow ducklings swimming in a neat line right near Q13 boardwalk!
    const familySpec = [
      { variant: 'hen', tOffset: 0.0, swayAmp: 0.0, speed: 0.015 },
      { variant: 'duckling', tOffset: -0.020, swayAmp: 0.14, speed: 0.015 },
      { variant: 'duckling', tOffset: -0.036, swayAmp: -0.16, speed: 0.015 },
      { variant: 'duckling', tOffset: -0.052, swayAmp: 0.13, speed: 0.015 },
      { variant: 'duckling', tOffset: -0.068, swayAmp: -0.14, speed: 0.015 },
    ];
    familySpec.forEach((sp, idx) => {
      const d = createDuckMesh(sp.variant);
      root.add(d.group);
      ducks.push({
        ...d,
        curve: familyCurve,
        t: (0.14 + sp.tOffset + 1) % 1,
        speed: sp.speed,
        swayAmp: sp.swayAmp,
        phase: idx * 1.15,
        isBaby: sp.variant === 'duckling',
        peckTimer: 4 + idx * 2.1,
        peckDur: 0,
      });
    });

    // 2. Two mallards, a hen & a duckling gliding gracefully across the western half of the pond
    const soloSpec = [
      { variant: 'mallard', t: 0.08, speed: 0.018, sway: 0.4 },
      { variant: 'mallard', t: 0.52, speed: 0.016, sway: -0.5 },
      { variant: 'hen', t: 0.32, speed: 0.014, sway: 0.35 },
      { variant: 'duckling', t: 0.295, speed: 0.014, sway: 0.5 },
    ];
    soloSpec.forEach((sp, idx) => {
      const d = createDuckMesh(sp.variant);
      root.add(d.group);
      ducks.push({
        ...d,
        curve: soloCurve,
        t: sp.t,
        speed: sp.speed,
        swayAmp: sp.sway,
        phase: idx * 1.7 + 0.5,
        isBaby: sp.variant === 'duckling',
        peckTimer: 3 + idx * 2.5,
        peckDur: 0,
      });
    });

    scene.add(root);

    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();

    function update(dt, elapsed) {
      for (let i = 0; i < ducks.length; i++) {
        const d = ducks[i];
        d.t = (d.t + d.speed * dt) % 1;
        d.curve.getPointAt(d.t, tmpPos);
        d.curve.getTangentAt(d.t, tmpTan);

        // Gentle side-to-side waddle weave
        const rightX = -tmpTan.z;
        const rightZ = tmpTan.x;
        const weave = Math.sin(elapsed * 1.8 + d.phase) * d.swayAmp;

        const bob = Math.sin(elapsed * (d.isBaby ? 4.6 : 3.2) + d.phase) * 0.014;
        d.group.position.set(tmpPos.x + rightX * weave, SINK_WATER_Y - 0.005 + bob, tmpPos.z + rightZ * weave);
        d.group.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
        d.group.rotation.z = Math.sin(elapsed * (d.isBaby ? 5.2 : 3.4) + d.phase) * 0.065;

        // Occasional cute head dip to peck at the water
        d.peckTimer -= dt;
        if (d.peckTimer <= 0) {
          d.peckDur = 0.85;
          d.peckTimer = 6.5 + ((i * 3.17) % 6.0);
        }
        if (d.peckDur > 0) {
          d.peckDur -= dt;
          const p = Math.sin((1 - Math.max(0, d.peckDur) / 0.85) * Math.PI);
          d.neckPivot.rotation.x = p * 0.78;
        } else {
          d.neckPivot.rotation.x = Math.sin(elapsed * 2.4 + d.phase) * 0.06;
        }

        // Animated water wake rings
        const wPhase = (elapsed * 0.7 + d.phase * 0.25) % 1;
        const s1 = 0.85 + wPhase * 0.9;
        d.wake1.scale.set(s1, s1, 1);
        d.wake1.material.opacity = (1 - wPhase) * 0.34;
        const wPhase2 = (wPhase + 0.5) % 1;
        const s2 = 0.8 + wPhase2 * 1.1;
        d.wake2.scale.set(s2, s2, 1);
        d.wake2.material.opacity = (1 - wPhase2) * 0.28;
      }
    }

    return {
      group: root,
      count: ducks.length,
      update,
    };
  }

  window.BeiyanApp.buildPondDucks = buildPondDucks;
})();
