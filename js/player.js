/* 1P / 3P Dual-Perspective Walker Controller, Smooth Avatar Animation & Dual Mouse Look */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function createPlayerController(options) {
    const { camera, domElement, scene, collision, traffic, pedestrians, spawn, cameraOccluders, onModeChange, onFootstep } = options;

    const state = {
      pos: new THREE.Vector3(spawn.x, 0, spawn.z),
      vel: new THREE.Vector3(0, 0, 0),
      yaw: spawn.yaw || 0,       // Look direction yaw (forward = (-sin(yaw), 0, -cos(yaw)))
      pitch: -0.04,              // Slight downward natural eye angle
      avatarYaw: spawn.yaw || 0,
      viewMode: '1p',            // '1p' | '3p'
      radius: 0.50,
      walkSpeed: 4.4,
      runSpeed: 8.6,
      velY: 0,
      airHeight: 0,
      isGrounded: true,
      coyoteTimer: 0,
      jumpSpeed: 5.9,
      gravity: 17.5,
      gaitPhase: 0,
      idleTime: 0,
      stepAccum: 0,
      isLocked: false,
      isDragging: false,
      dragMoved: false,
      lastPointerX: 0,
      lastPointerY: 0,
      camDistCurrent: 4.5,
      active: false,             // True once user dismisses splash overlay
      overlayOpen: false,        // True when expanded map / help modal is open
    };

    const keys = { w: false, a: false, s: false, d: false, shift: false };
    const touchInput = { fwd: 0, right: 0, sprint: false };
    let touchLookId = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    const avatar = window.BeiyanApp.createSmoothCharacter({
      coatColor: 0x2b435c,
      shirtColor: 0xf6f7f9,
      pantsColor: 0x262b33,
      shoeColor: 0xf4f4f0,
      shoeAccent: 0x2b435c,
      hairColor: 0x1c1816,
      bagColor: 0x343c47,
      hairStyle: 'parted',
      hasBag: true,
      hasBadge: true,
      hasGlasses: false,
      scale: 1.0,
    });
    avatar.root.name = 'visitor-avatar';
    avatar.root.visible = false;
    avatar.root.position.copy(state.pos);
    avatar.root.rotation.y = state.avatarYaw;
    scene.add(avatar.root);

    const raycaster = new THREE.Raycaster();
    const camTarget = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const moveDir = new THREE.Vector3();

    function setViewMode(mode) {
      if (mode !== '1p' && mode !== '3p') return;
      state.viewMode = mode;
      avatar.root.visible = (mode === '3p');
      if (onModeChange) onModeChange(mode);
    }

    function toggleViewMode() {
      setViewMode(state.viewMode === '1p' ? '3p' : '1p');
    }

    function resolveAllAt(px, pz, py, prevX, prevZ, stripVel) {
      let x = px;
      let z = pz;
      for (let pass = 0; pass < 2; pass++) {
        let anyHit = false;
        const cRes = collision.resolvePosition(x, z, state.radius, prevX, prevZ, py);
        x = cRes.x;
        z = cRes.z;
        if (cRes.hit) {
          anyHit = true;
          if (stripVel) {
            const vn = state.vel.x * cRes.nx + state.vel.z * cRes.nz;
            if (vn < 0) { state.vel.x -= vn * cRes.nx; state.vel.z -= vn * cRes.nz; }
          }
        }
        if (pedestrians && pedestrians.resolvePlayerCollision) {
          const pRes = pedestrians.resolvePlayerCollision(x, z, py, state.radius, prevX, prevZ);
          if (pRes.hit) {
            x = pRes.x;
            z = pRes.z;
            anyHit = true;
            if (stripVel) {
              const vn = state.vel.x * pRes.nx + state.vel.z * pRes.nz;
              if (vn < 0) { state.vel.x -= vn * pRes.nx; state.vel.z -= vn * pRes.nz; }
            }
          }
        }
        if (traffic && traffic.resolvePlayerCollision) {
          const vRes = traffic.resolvePlayerCollision(x, z, py, state.radius, prevX, prevZ);
          if (vRes.hit) {
            x = vRes.x;
            z = vRes.z;
            anyHit = true;
            if (stripVel) {
              const vn = state.vel.x * vRes.nx + state.vel.z * vRes.nz;
              if (vn < 0) { state.vel.x -= vn * vRes.nx; state.vel.z -= vn * vRes.nz; }
            }
          }
        }
        if (!anyHit) break;
      }
      const finalStatic = collision.resolvePosition(x, z, state.radius, prevX, prevZ, py);
      return { x: finalStatic.x, z: finalStatic.z };
    }

    function teleport(x, z, yaw) {
      const gy0 = collision.getGroundHeight ? collision.getGroundHeight(x, z) : 0;
      const safe = resolveAllAt(x, z, gy0, undefined, undefined, false);
      const gy = collision.getGroundHeight ? collision.getGroundHeight(safe.x, safe.z) : 0;
      state.pos.set(safe.x, gy, safe.z);
      state.vel.set(0, 0, 0);
      state.velY = 0;
      state.airHeight = 0;
      state.isGrounded = true;
      state.coyoteTimer = 0;
      if (typeof yaw === 'number' && !isNaN(yaw)) {
        state.yaw = yaw;
        state.avatarYaw = yaw;
      }
      state.pitch = -0.04;
      avatar.root.position.copy(state.pos);
      avatar.root.rotation.y = state.avatarYaw;
      updateCameraImmediate();
    }

    function updateCameraImmediate() {
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const cosP = Math.cos(state.pitch);
      const sinP = Math.sin(state.pitch);
      const lookDir = new THREE.Vector3(-sinY * cosP, sinP, -cosY * cosP);
      const baseY = state.pos.y;

      if (state.viewMode === '1p') {
        camera.position.set(state.pos.x, baseY + 1.68, state.pos.z);
        camera.lookAt(
          state.pos.x + lookDir.x * 10,
          baseY + 1.68 + lookDir.y * 10,
          state.pos.z + lookDir.z * 10
        );
      } else {
        camTarget.set(state.pos.x, baseY + 1.56, state.pos.z);
        const camX = camTarget.x - lookDir.x * 4.8;
        const camZ = camTarget.z - lookDir.z * 4.8;
        const groundAtCam = (collision && collision.getGroundHeight)
          ? collision.getGroundHeight(camX, camZ)
          : baseY;
        const minCamY = Math.max(baseY + 0.68, groundAtCam + 0.55);
        camera.position.set(
          camX,
          Math.max(minCamY, Math.max(baseY + 0.72, camTarget.y - lookDir.y * 4.8 + 0.55)),
          camZ
        );
        camera.lookAt(camTarget);
      }
    }

    function clampPitch(p) {
      return Math.max(-1.05, Math.min(0.95, p));
    }

    function shortestAngleDiff(a, b) {
      let d = (b - a + Math.PI) % (Math.PI * 2);
      if (d < 0) d += Math.PI * 2;
      return d - Math.PI;
    }

    function triggerJump() {
      if (!state.active || state.overlayOpen) return false;
      if (state.isGrounded || state.coyoteTimer > 0) {
        state.velY = state.jumpSpeed;
        state.isGrounded = false;
        state.coyoteTimer = 0;
        return true;
      }
      return false;
    }

    // Keyboard listeners
    function handleKeyDown(e) {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.w = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.s = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = true;
      if (e.code === 'Space' && state.active && !state.overlayOpen) {
        e.preventDefault();
        triggerJump();
      }
    }

    function handleKeyUp(e) {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.w = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.s = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = false;
    }

    function clearKeys() {
      keys.w = keys.a = keys.s = keys.d = keys.shift = false;
      touchInput.fwd = 0;
      touchInput.right = 0;
      touchLookId = null;
      state.isDragging = false;
    }

    function setTouchMove(fwdVal, rightVal) {
      touchInput.fwd = (typeof fwdVal === 'number' && !Number.isNaN(fwdVal))
        ? Math.max(-1, Math.min(1, fwdVal))
        : 0;
      touchInput.right = (typeof rightVal === 'number' && !Number.isNaN(rightVal))
        ? Math.max(-1, Math.min(1, rightVal))
        : 0;
    }

    function setTouchSprint(flag) {
      touchInput.sprint = !!flag;
    }

    function addLookDelta(dx, dy) {
      if (!state.active || state.overlayOpen) return;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      state.yaw -= dx * 0.0046;
      state.pitch = clampPitch(state.pitch - dy * 0.0038);
    }

    // Single-finger touch drag look on canvas (supports simultaneous HUD joystick on another touch!)
    function handleTouchStart(e) {
      if (!state.active || state.overlayOpen) return;
      if (e.targetTouches && e.targetTouches.length > 1) {
        touchLookId = null;
        return;
      }
      if (touchLookId === null && e.changedTouches && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        touchLookId = t.identifier;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        if (e.cancelable) e.preventDefault();
      }
    }

    function handleTouchMove(e) {
      if (!state.active || state.overlayOpen || touchLookId === null) return;
      if (e.targetTouches && e.targetTouches.length > 1) {
        touchLookId = null;
        return;
      }
      const touches = e.touches || e.changedTouches;
      if (!touches) return;
      for (let i = 0; i < touches.length; i++) {
        const t = touches[i];
        if (t.identifier === touchLookId) {
          if (e.cancelable) e.preventDefault();
          const dx = t.clientX - lastTouchX;
          const dy = t.clientY - lastTouchY;
          lastTouchX = t.clientX;
          lastTouchY = t.clientY;
          addLookDelta(dx, dy);
          break;
        }
      }
    }

    function handleTouchEnd(e) {
      if (touchLookId === null || !e.changedTouches) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === touchLookId) {
          touchLookId = null;
          break;
        }
      }
    }

    // Dual-mode mouse look (Pointer Lock on click OR drag when unlocked)
    function handleMouseDown(e) {
      if (!state.active || state.overlayOpen || e.button !== 0) return;
      state.isDragging = true;
      state.dragMoved = false;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
    }

    function handleMouseMove(e) {
      if (!state.active || state.overlayOpen) return;
      if (state.isLocked) {
        state.yaw -= (e.movementX || 0) * 0.0024;
        state.pitch = clampPitch(state.pitch - (e.movementY || 0) * 0.0022);
      } else if (state.isDragging) {
        const dx = e.clientX - state.lastPointerX;
        const dy = e.clientY - state.lastPointerY;
        if (Math.abs(dx) + Math.abs(dy) > 2) state.dragMoved = true;
        state.lastPointerX = e.clientX;
        state.lastPointerY = e.clientY;
        state.yaw -= dx * 0.0042;
        state.pitch = clampPitch(state.pitch - dy * 0.0036);
      }
    }

    function handleMouseUp() {
      if (!state.active || state.overlayOpen) {
        state.isDragging = false;
        return;
      }
      // Simple click (without dragging) engages Pointer Lock for immersive look
      if (state.isDragging && !state.dragMoved && !state.isLocked && domElement.requestPointerLock) {
        try {
          const p = domElement.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (_) {
          // Pointer lock may be blocked in some sandboxed contexts; drag fallback still works seamlessly
        }
      }
      state.isDragging = false;
    }

    function handlePointerLockChange() {
      state.isLocked = document.pointerLockElement === domElement;
      if (state.isLocked) {
        document.body.classList.add('pointer-locked');
      } else {
        document.body.classList.remove('pointer-locked');
      }
    }

    function unlockPointer() {
      if (document.pointerLockElement && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) {}
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearKeys);
    domElement.addEventListener('mousedown', handleMouseDown);
    domElement.addEventListener('touchstart', handleTouchStart, { passive: false });
    domElement.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    // Initialize camera immediately on load so splash background looks stunning
    updateCameraImmediate();

    function update(dt) {
      let inputFwd = 0;
      let inputRight = 0;
      if (state.active && !state.overlayOpen) {
        if (keys.w) inputFwd += 1;
        if (keys.s) inputFwd -= 1;
        if (keys.d) inputRight += 1;
        if (keys.a) inputRight -= 1;
        inputFwd += touchInput.fwd;
        inputRight += touchInput.right;
      }

      fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
      right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

      const rawInputLen = Math.hypot(inputFwd, inputRight);
      const moveMag = Math.min(1, rawInputLen);
      const isMovingInput = moveMag > 0.01;
      const isSprinting = !!(keys.shift || touchInput.sprint);

      moveDir.set(0, 0, 0);
      if (isMovingInput) {
        moveDir.addScaledVector(fwd, inputFwd / rawInputLen);
        moveDir.addScaledVector(right, inputRight / rawInputLen);
      }

      const targetSpeed = isMovingInput ? (isSprinting ? state.runSpeed : state.walkSpeed) * moveMag : 0;

      const targetVx = moveDir.x * targetSpeed;
      const targetVz = moveDir.z * targetSpeed;
      const accel = isMovingInput ? 11.5 : 13.0;
      const lerpFactor = 1 - Math.exp(-accel * dt);
      state.vel.x += (targetVx - state.vel.x) * lerpFactor;
      state.vel.z += (targetVz - state.vel.z) * lerpFactor;

      const speed = Math.hypot(state.vel.x, state.vel.z);

      if (speed > 0.03) {
        const moveDist = speed * dt;
        const steps = Math.max(1, Math.min(4, Math.ceil(moveDist / 0.22)));
        const subDt = dt / steps;
        for (let s = 0; s < steps; s++) {
          const prevX = state.pos.x;
          const prevZ = state.pos.z;
          const nextX = prevX + state.vel.x * subDt;
          const nextZ = prevZ + state.vel.z * subDt;
          const res = resolveAllAt(nextX, nextZ, state.pos.y, prevX, prevZ, true);
          state.pos.x = res.x;
          state.pos.z = res.z;
        }

        // Smoothly rotate 3P avatar toward travel direction
        const moveYaw = Math.atan2(-state.vel.x, -state.vel.z);
        state.avatarYaw += shortestAngleDiff(state.avatarYaw, moveYaw) * (1 - Math.exp(-12 * dt));
      } else {
        // Still resolve dynamic collisions (vehicles & pedestrians) even while standing still!
        const res = resolveAllAt(state.pos.x, state.pos.z, state.pos.y, state.pos.x, state.pos.z, false);
        state.pos.x = res.x;
        state.pos.z = res.z;
      }

      // Smoothly follow real elevation (DEM slopes & Q13 B1->1F stairs) + Spacebar jump physics!
      const targetGroundY = collision.getGroundHeight ? collision.getGroundHeight(state.pos.x, state.pos.z) : 0;
      if (state.isGrounded) {
        state.coyoteTimer = 0.08;
        state.airHeight = 0;
        state.velY = 0;
        state.pos.y += (targetGroundY - state.pos.y) * (1 - Math.exp(-16 * dt));
      } else {
        state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
        state.velY -= state.gravity * dt;
        const nextY = state.pos.y + state.velY * dt;
        if (nextY <= targetGroundY && state.velY <= 0) {
          state.pos.y = targetGroundY;
          state.velY = 0;
          state.airHeight = 0;
          state.isGrounded = true;
          if (onFootstep) onFootstep(state.pos.x, state.pos.z, true);
        } else {
          state.pos.y = nextY;
          state.airHeight = Math.max(0, state.pos.y - targetGroundY);
        }
      }

      // Gait phase & footstep trigger (only while grounded)
      state.idleTime += dt;
      if (state.isGrounded && speed > 0.25) {
        const freq = isSprinting ? 11.4 : 7.4;
        state.gaitPhase += dt * freq;
        const stepInterval = isSprinting ? 2.5 : 1.95;
        state.stepAccum += speed * dt;
        if (state.stepAccum >= stepInterval) {
          state.stepAccum = 0;
          if (onFootstep) onFootstep(state.pos.x, state.pos.z, isSprinting);
        }
      } else {
        state.stepAccum = 0.9;
      }

      // Animate smooth articulated 3P visitor avatar (natural elbow & knee flex + mid-air jump pose)
      avatar.root.position.copy(state.pos);
      avatar.root.rotation.y = state.avatarYaw;
      const stride = Math.min(1, speed / state.walkSpeed);
      const headLookOffset = Math.max(-0.55, Math.min(0.55, shortestAngleDiff(state.avatarYaw, state.yaw) * 0.45));
      avatar.setPose(state.gaitPhase, stride, isSprinting && speed > state.walkSpeed * 1.15, state.idleTime, headLookOffset, state.airHeight);

      // Update Camera
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const cosP = Math.cos(state.pitch);
      const sinP = Math.sin(state.pitch);
      const lookX = -sinY * cosP;
      const lookY = sinP;
      const lookZ = -cosY * cosP;

      if (state.viewMode === '1p') {
        const headBob = state.isGrounded ? stride * (isSprinting ? 0.055 : 0.028) * Math.sin(state.gaitPhase * 2) : 0;
        const eyeY = state.pos.y + 1.68 + headBob;
        camera.position.set(state.pos.x, eyeY, state.pos.z);
        camera.lookAt(
          state.pos.x + lookX * 12,
          eyeY + lookY * 12,
          state.pos.z + lookZ * 12
        );
      } else {
        // Third-person camera with anti-clipping raycast against buildings, terrain slopes & plinth aprons
        camTarget.set(state.pos.x, state.pos.y + 1.56, state.pos.z);
        const idealDist = isSprinting ? 5.6 : 4.8;
        desiredCamPos.set(
          camTarget.x - lookX * idealDist,
          Math.max(state.pos.y + 0.72, camTarget.y - lookY * idealDist + 0.52),
          camTarget.z - lookZ * idealDist
        );

        rayDir.subVectors(desiredCamPos, camTarget);
        const maxLen = rayDir.length();
        rayDir.normalize();

        let targetDist = maxLen;
        if (cameraOccluders && cameraOccluders.length) {
          raycaster.set(camTarget, rayDir);
          raycaster.near = 0.25;
          raycaster.far = maxLen;
          const hits = raycaster.intersectObjects(cameraOccluders, false);
          if (hits.length > 0) {
            targetDist = Math.max(1.1, hits[0].distance - 0.35);
          }
        }
        // Sample terrain & building apron height along camera ray to pull inward if ground rises above sightline
        if (collision && collision.getGroundHeight) {
          const TERRAIN_SAMPLES = 5;
          const clearance = 0.55;
          const sampleMax = targetDist;
          for (let i = 1; i <= TERRAIN_SAMPLES; i++) {
            const d = sampleMax * (i / TERRAIN_SAMPLES);
            const sx = camTarget.x + rayDir.x * d;
            const sy = camTarget.y + rayDir.y * d;
            const sz = camTarget.z + rayDir.z * d;
            const gY = collision.getGroundHeight(sx, sz);
            if (gY + clearance > sy) {
              const prevD = sampleMax * ((i - 1) / TERRAIN_SAMPLES);
              const prevSy = camTarget.y + rayDir.y * prevD;
              const prevGY = collision.getGroundHeight(
                camTarget.x + rayDir.x * prevD,
                camTarget.z + rayDir.z * prevD
              );
              const marginPrev = prevSy - (prevGY + clearance);
              const marginCurr = sy - (gY + clearance);
              let safeDist = prevD;
              if (marginPrev > 0 && marginPrev > marginCurr) {
                const alpha = marginPrev / (marginPrev - marginCurr);
                safeDist = prevD + (d - prevD) * Math.max(0, Math.min(1, alpha));
              }
              targetDist = Math.min(targetDist, Math.max(1.1, safeDist - 0.15));
              break;
            }
          }
        }
        // Pull forward rapidly on collision, ease back gently when clear
        const smooth = targetDist < state.camDistCurrent ? 18 : 6.5;
        state.camDistCurrent += (targetDist - state.camDistCurrent) * (1 - Math.exp(-smooth * dt));

        camera.position.copy(camTarget).addScaledVector(rayDir, state.camDistCurrent);
        const groundAtCam = (collision && collision.getGroundHeight)
          ? collision.getGroundHeight(camera.position.x, camera.position.z)
          : state.pos.y;
        const minCamY = Math.max(state.pos.y + 0.68, groundAtCam + 0.55);
        if (camera.position.y < minCamY) camera.position.y = minCamY;
        camera.lookAt(camTarget.x + lookX * 2.0, camTarget.y + lookY * 2.0, camTarget.z + lookZ * 2.0);
      }
    }

    return {
      state,
      setViewMode,
      toggleViewMode,
      jump: triggerJump,
      teleport,
      unlockPointer,
      clearKeys,
      setTouchMove,
      setTouchSprint,
      addLookDelta,
      update,
    };
  }

  window.BeiyanApp.createPlayerController = createPlayerController;
})();
