/* Minimalist HUD: Location Capsule, Subtle Controls & Expandable Teleport 2D Minimap */
window.BeiyanApp = window.BeiyanApp || {};

(function () {
  function createHUD(options) {
    const {
      data,
      onToggleView,
      onCycleTime,
      onSetTime,
      onSetSeason,
      onToggleAudio,
      onTeleport,
      onOverlayChange,
      onTouchMove,
      onTouchSprint,
      onTouchJump,
    } = options;

    const elLocation = document.getElementById('hud-location');
    const elLocationSub = document.getElementById('hud-location-sub');
    const elMinimapZone = document.getElementById('minimap-zone-label');
    const btnView = document.getElementById('btn-view');
    const btnTime = document.getElementById('btn-time');
    const btnAudio = document.getElementById('btn-audio');
    const btnHelp = document.getElementById('btn-help');
    const seasonBtns = Array.from(document.querySelectorAll('#season-group .seg-btn'));
    const miniWrap = document.getElementById('minimap-wrap');
    const miniCanvas = document.getElementById('minimap-canvas');
    const miniCtx = miniCanvas.getContext('2d');

    const mapModal = document.getElementById('map-modal');
    const bigCanvas = document.getElementById('bigmap-canvas');
    const bigCtx = bigCanvas.getContext('2d');
    const landmarkList = document.getElementById('landmark-list');
    const zoneTabBtns = Array.from(document.querySelectorAll('#zone-filter-group .zone-tab'));
    const btnCloseMap = document.getElementById('btn-close-map');

    const helpModal = document.getElementById('help-modal');
    const btnCloseHelp = document.getElementById('btn-close-help');

    const touchJoystick = document.getElementById('touch-joystick');
    const touchKnob = document.getElementById('touch-joystick-knob');
    const btnTouchSprint = document.getElementById('btn-touch-sprint');
    const btnTouchJump = document.getElementById('btn-touch-jump');

    // Offscreen static cache for expanded 720x694 2D map (rebuilt only on time/season/filter change)
    const bigStaticCanvas = document.createElement('canvas');
    bigStaticCanvas.width = bigCanvas.width;
    bigStaticCanvas.height = bigCanvas.height;
    const bigStaticCtx = bigStaticCanvas.getContext('2d');
    let bigCacheKey = '';

    let mapOpen = false;
    let helpOpen = false;
    let lastLocationKey = '';
    let currentView = '1p';
    let currentTime = 'day';
    let currentSeason = 'autumn';
    let activeZoneFilter = 'ALL';
    let lastPx = (data.meta && data.meta.spawn) ? data.meta.spawn.x : 0;
    let lastPz = (data.meta && data.meta.spawn) ? data.meta.spawn.z : 0;
    let lastPyaw = (data.meta && data.meta.spawn) ? (data.meta.spawn.yaw || 0) : 0;

    // Full-campus world coordinate window (real OSM bounds spanning Q + K + J zones, ~1120m x 1080m)
    const BIG_BOUNDS = { minX: -685, maxX: 435, minZ: -755, maxZ: 325 };
    // Local player-following minimap window (440m x 330m, crisp 4:3 radar clarity!)
    const MINI_HALF_W = 220;
    const MINI_HALF_H = 165;
    const TIME_LABELS = { day: '晴朗白天', dusk: '金色黄昏', night: '静谧夜景' };
    const ZONE_SUB_LABELS = {
      M: '华为北京研究所 · M区（环保园核心区）',
      K: '华为北京研究所 · 华为北京会展中心 / K区',
      J: '华为北京研究所 · J区（北研所研发区）',
      outer: '华为北京研究所 · 园区周边路网',
    };

    function worldToCanvas(x, z, w, h, bounds) {
      const u = (x - bounds.minX) / (bounds.maxX - bounds.minX);
      const v = (z - bounds.minZ) / (bounds.maxZ - bounds.minZ);
      return [u * w, v * h];
    }

    function canvasToWorld(cx, cy, w, h, bounds) {
      const x = bounds.minX + (cx / w) * (bounds.maxX - bounds.minX);
      const z = bounds.minZ + (cy / h) * (bounds.maxZ - bounds.minZ);
      return [x, z];
    }

    function drawCampusStaticLayers(ctx, w, h, bounds, detailed) {
      const isNight = currentTime === 'night';
      const isWinter = currentSeason === 'winter';
      ctx.clearRect(0, 0, w, h);

      // Background
      ctx.fillStyle = isNight ? '#101826' : (isWinter ? '#edf2f7' : '#e6ece2');
      ctx.fillRect(0, 0, w, h);

      // All campus parcels (M / K / J)
      const parcelList = (data.parcels && data.parcels.length)
        ? data.parcels
        : [{ id: 'M', polygon: data.parcel }];
      parcelList.forEach((pc) => {
        ctx.beginPath();
        pc.polygon.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = isNight ? (isWinter ? '#1e2c3e' : '#172335') : (isWinter ? '#f3f7fb' : '#dce6d4');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#2d415c' : (isWinter ? '#b7c7d8' : '#a4ba94');
        ctx.lineWidth = detailed ? 1.8 : 1.1;
        ctx.stroke();
      });

      // Parks & greenbelts (Q Central Park + J-zone greenbelts)
      (data.parks || []).forEach((pk) => {
        ctx.beginPath();
        pk.polygon.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = isNight ? (isWinter ? '#25384c' : '#1c3a2b') : (isWinter ? '#e2ecf5' : '#b2d49f');
        ctx.fill();
      });

      // Central pond
      if (data.water) {
        ctx.beginPath();
        data.water.outer.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = isNight ? '#1a4c6e' : '#63add1';
        ctx.fill();
        ctx.strokeStyle = isNight ? '#356f96' : '#3d81a3';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Roads (draw internal campus roads first, then external municipal roads with crisp casing)
      const scaleX = w / (bounds.maxX - bounds.minX);
      const internalRoads = [];
      const externalRoads = [];
      data.roads.forEach((r) => {
        if (r.type === 'arterial' || r.type === 'street') externalRoads.push(r);
        else internalRoads.push(r);
      });

      const strokeRoadList = (list, widthAdd, colorFn, minW) => {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        list.forEach((r) => {
          ctx.beginPath();
          r.points.forEach((p, i) => {
            const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.strokeStyle = colorFn(r);
          ctx.lineWidth = Math.max(minW, r.width * scaleX + widthAdd);
          ctx.stroke();
        });
      };

      // 1) Internal campus roads & footways (subtle)
      strokeRoadList(internalRoads, 0, (r) => {
        if (r.type === 'footway') return isNight ? '#263140' : '#cfc9bc';
        return isNight ? '#2b3647' : '#bcc2c7';
      }, detailed ? 1.1 : 0.85);

      // 2) External municipal roads: outer casing + bright carriageway fill
      strokeRoadList(externalRoads, detailed ? 2.4 : 2.0, () => (
        isNight ? '#233246' : (isWinter ? '#8a98a8' : '#7b848e')
      ), detailed ? 3.8 : 3.2);
      strokeRoadList(externalRoads, 0, (r) => {
        if (r.type === 'arterial') return isNight ? '#536d91' : '#f5cf76';
        return isNight ? '#3d5575' : '#fffdf4';
      }, detailed ? 2.2 : 1.8);

      // Context buildings (faint)
      (data.contextBuildings || []).forEach((cb) => {
        ctx.beginPath();
        cb.polygon.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = isNight ? '#1d293b' : '#cbd1d6';
        ctx.fill();
      });

      // Skybridges
      (data.skybridges || []).forEach((sb) => {
        const [x1, y1] = worldToCanvas(sb.start[0], sb.start[1], w, h, bounds);
        const [x2, y2] = worldToCanvas(sb.end[0], sb.end[1], w, h, bounds);
        ctx.strokeStyle = isNight ? '#4fa2d4' : '#3a7da6';
        ctx.lineWidth = detailed ? 3.5 : 2.2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      });

      // Core Huawei buildings (supports hollow courtyards via evenodd fill rule!)
      data.buildings.forEach((b) => {
        ctx.beginPath();
        b.polygon.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        (b.holes || []).forEach((hp) => {
          hp.forEach((p, i) => {
            const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
        });

        if (b.type === 'amenity') {
          ctx.fillStyle = isNight ? '#87513c' : '#c98a6f';
        } else if (b.type === 'exhibition') {
          ctx.fillStyle = isNight ? '#2f5a7a' : '#4a7596';
        } else {
          ctx.fillStyle = isNight ? '#3a5570' : '#6f8ea6';
        }
        ctx.fill('evenodd');
        ctx.strokeStyle = isNight ? '#6e94b8' : '#395266';
        ctx.lineWidth = detailed ? 1.3 : 1.0;
        ctx.stroke();

        // Building label
        const [cx, cy] = worldToCanvas(b.center[0], b.center[1], w, h, bounds);
        if (cx > -20 && cx < w + 20 && cy > -15 && cy < h + 15) {
          ctx.fillStyle = '#ffffff';
          ctx.font = detailed
            ? 'bold 11px "Microsoft YaHei", system-ui, sans-serif'
            : 'bold 9.5px "Microsoft YaHei", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (b.shortName.length >= 6) {
            const mid = Math.ceil(b.shortName.length / 2);
            const lh = detailed ? 13 : 11;
            ctx.fillText(b.shortName.slice(0, mid), cx, cy - lh * 0.5);
            ctx.fillText(b.shortName.slice(mid), cx, cy + lh * 0.5);
          } else {
            ctx.fillText(b.shortName, cx, cy);
          }
        }
      });

      // External municipal road name labels (shown on BOTH expanded map and local minimap!)
      const roadLabels = [
        { text: '地锦路', pos: [112, -269], ang: 0.035, ext: true },
        { text: '地锦路', pos: [-415, -301], ang: 0.04, ext: true },
        { text: '景天路', pos: [-118, -468], ang: -1.18, ext: true },
        { text: '景天路', pos: [-324, -108], ang: -1.12, ext: true },
        { text: '稻香湖路', pos: [371, -465], ang: -Math.PI / 2, ext: true },
        { text: '稻香湖路辅路', pos: [368, -75], ang: -Math.PI / 2, ext: true },
        { text: '文松路', pos: [-355, -708], ang: -0.015, ext: true },
        { text: '文松路', pos: [140, -709], ang: 0.02, ext: true },
        { text: '紫雀路', pos: [-638, -540], ang: -Math.PI / 2, ext: true },
        { text: '紫雀路', pos: [-641, -185], ang: -Math.PI / 2, ext: true },
        { text: '文竹路', pos: [-362, -405], ang: -Math.PI / 2, ext: true },
        { text: '银桦路', pos: [-495, -66], ang: 0.18, ext: true },
        { text: '跃进路', pos: [412, -267], ang: 0, ext: true },
        { text: '东埠头路', pos: [406, 89], ang: 0, ext: true },
        { text: '木荷路', pos: [150, -738], ang: -Math.PI / 2, ext: true },
        { text: '温北路', pos: [-515, 316], ang: 0.36, ext: true },
        { text: '包必达小道', pos: [-465, -496], ang: 0.06, ext: false },
      ];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      roadLabels.forEach((rl) => {
        if (!detailed && !rl.ext) return;
        const [lx, ly] = worldToCanvas(rl.pos[0], rl.pos[1], w, h, bounds);
        if (lx < -32 || lx > w + 32 || ly < -20 || ly > h + 20) return;
        ctx.save();
        ctx.translate(lx, ly);
        if (rl.ang) ctx.rotate(rl.ang);
        ctx.font = rl.ext
          ? (detailed ? '700 10.5px "Microsoft YaHei", system-ui, sans-serif' : '700 9px "Microsoft YaHei", system-ui, sans-serif')
          : '600 9px "Microsoft YaHei", system-ui, sans-serif';
        ctx.lineJoin = 'round';
        ctx.lineWidth = detailed ? 3.4 : 2.8;
        ctx.strokeStyle = isNight ? 'rgba(13,20,32,0.92)' : 'rgba(255,255,255,0.92)';
        ctx.strokeText(rl.text, 0, 0);
        ctx.fillStyle = rl.ext
          ? (isNight ? '#e6f0ff' : '#1b3554')
          : (isNight ? 'rgba(205,218,232,0.8)' : '#4e5d6c');
        ctx.fillText(rl.text, 0, 0);
        ctx.restore();
      });

      // Detailed map labels for zones, water & park
      if (detailed) {
        // Subtle Zone Badges (M / K / J)
        const zoneBadges = [
          { text: 'M区 · 核心区', pos: [-30, 256] },
          { text: '华为北京会展中心 · K区', pos: [148, -648] },
          { text: 'J区 · 研发区', pos: [-355, -736] },
        ];
        ctx.font = '700 12px "Microsoft YaHei", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        zoneBadges.forEach((zb) => {
          const [zx, zy] = worldToCanvas(zb.pos[0], zb.pos[1], w, h, bounds);
          const tw = ctx.measureText(zb.text).width + 14;
          ctx.fillStyle = isNight ? 'rgba(199,0,11,0.78)' : 'rgba(199,0,11,0.86)';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(zx - tw * 0.5, zy - 10, tw, 20, 6) : ctx.rect(zx - tw * 0.5, zy - 10, tw, 20);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillText(zb.text, zx, zy);
        });

        const labels = [
          { text: '中央水池', pos: [-36, -16], col: '#0f3c57' },
          { text: '中央公园', pos: [-88, 152], col: '#254a1f' },
        ];
        ctx.font = '600 10.5px "Microsoft YaHei", system-ui, sans-serif';
        labels.forEach((lb) => {
          const [lx, ly] = worldToCanvas(lb.pos[0], lb.pos[1], w, h, bounds);
          ctx.fillStyle = isNight ? 'rgba(225,235,248,0.86)' : lb.col;
          ctx.fillText(lb.text, lx, ly);
        });

        // Clickable landmark dots (highlight active filter zone)
        data.landmarks.forEach((lm) => {
          const inFilter = activeZoneFilter === 'ALL' || (lm.zone || 'M') === activeZoneFilter;
          const [lx, ly] = worldToCanvas(lm.pos[0], lm.pos[1], w, h, bounds);
          ctx.beginPath();
          ctx.arc(lx, ly, inFilter ? 4.0 : 2.6, 0, Math.PI * 2);
          ctx.fillStyle = !inFilter
            ? 'rgba(150,165,180,0.4)'
            : (lm.category === 'gate' ? '#c7000b' : (lm.category === 'scenic' ? '#2e8b57' : '#ffffff'));
          ctx.fill();
          ctx.strokeStyle = inFilter ? '#1f2d3b' : 'rgba(60,70,80,0.3)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        });
      }
    }

    function drawPlayerOverlay(ctx, w, h, bounds, playerX, playerZ, playerYaw, detailed) {
      const [px, py] = worldToCanvas(playerX, playerZ, w, h, bounds);
      const fwdX = -Math.sin(playerYaw);
      const fwdZ = -Math.cos(playerYaw);
      const ang = Math.atan2(fwdZ, fwdX);
      const coneLen = detailed ? 34 : 24;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, coneLen, ang - 0.5, ang + 0.5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(199, 0, 11, 0.24)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, detailed ? 6.0 : 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#c7000b';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = detailed ? 2.1 : 1.7;
      ctx.stroke();
    }

    function ensureBigStaticCache() {
      const key = `${currentTime}|${currentSeason}|${activeZoneFilter}`;
      if (bigCacheKey === key) return;
      bigCacheKey = key;
      drawCampusStaticLayers(bigStaticCtx, bigStaticCanvas.width, bigStaticCanvas.height, BIG_BOUNDS, true);
    }

    function renderMinimap(px, pz, pyaw) {
      lastPx = px;
      lastPz = pz;
      lastPyaw = pyaw;
      const bounds = {
        minX: px - MINI_HALF_W,
        maxX: px + MINI_HALF_W,
        minZ: pz - MINI_HALF_H,
        maxZ: pz + MINI_HALF_H,
      };
      drawCampusStaticLayers(miniCtx, miniCanvas.width, miniCanvas.height, bounds, false);
      drawPlayerOverlay(miniCtx, miniCanvas.width, miniCanvas.height, bounds, px, pz, pyaw, false);
    }

    function renderBigMap(px, pz, pyaw) {
      lastPx = px;
      lastPz = pz;
      lastPyaw = pyaw;
      ensureBigStaticCache();
      bigCtx.clearRect(0, 0, bigCanvas.width, bigCanvas.height);
      bigCtx.drawImage(bigStaticCanvas, 0, 0);
      drawPlayerOverlay(bigCtx, bigCanvas.width, bigCanvas.height, BIG_BOUNDS, px, pz, pyaw, true);
    }

    // Build landmark teleport buttons inside expanded map modal (filterable by ALL / Q / K / J)
    const catLabels = {
      scenic: '景观',
      amenity: '综合配套',
      office: '研发楼',
      landmark: '地标',
      gate: '出入口',
    };
    function renderLandmarkSidebar() {
      landmarkList.innerHTML = '';
      data.landmarks.forEach((lm) => {
        const z = lm.zone || 'M';
        if (activeZoneFilter !== 'ALL' && z !== activeZoneFilter) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'landmark-btn';
        const tag = activeZoneFilter === 'ALL' ? (z + '区 · ' + (catLabels[lm.category] || '点位')) : (catLabels[lm.category] || '点位');
        btn.innerHTML = `<span class="lm-name">${lm.name}</span><span class="lm-cat">${tag}</span>`;
        btn.addEventListener('click', () => {
          if (onTeleport) onTeleport(lm.pos[0], lm.pos[1], lm.yaw);
          setMapOpen(false);
        });
        landmarkList.appendChild(btn);
      });
    }
    renderLandmarkSidebar();

    zoneTabBtns.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        e.stopPropagation();
        activeZoneFilter = tab.dataset.zone || 'ALL';
        zoneTabBtns.forEach((t) => t.classList.toggle('active', t === tab));
        renderLandmarkSidebar();
        if (mapOpen) renderBigMap(lastPx, lastPz, lastPyaw);
      });
    });

    // Touch capability detection (touch-primary media queries upfront; hybrid laptops opt-in on first touch)
    const isTouchPrimary = !!(window.matchMedia && (
      window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches
    ));
    if (isTouchPrimary) {
      document.body.classList.add('touch-device');
    } else {
      window.addEventListener('touchstart', () => {
        document.body.classList.add('touch-device');
      }, { once: true, passive: true });
    }

    // Mobile virtual joystick & action buttons
    let joyPointerId = null;
    let touchSprint = false;
    const JOY_MAX_RADIUS = 36;
    const JOY_DEADZONE = 0.10;

    function resetJoystick() {
      joyPointerId = null;
      if (touchKnob) touchKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      if (onTouchMove) onTouchMove(0, 0);
    }

    function setTouchSprintUI(flag) {
      touchSprint = !!flag;
      if (btnTouchSprint) {
        btnTouchSprint.classList.toggle('active', touchSprint);
        btnTouchSprint.setAttribute('aria-pressed', touchSprint ? 'true' : 'false');
      }
      if (onTouchSprint) onTouchSprint(touchSprint);
    }

    function resetTouchControls() {
      resetJoystick();
      if (touchSprint) setTouchSprintUI(false);
    }

    if (touchJoystick && touchKnob) {
      const updateJoyFromPoint = (clientX, clientY) => {
        const rect = touchJoystick.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > JOY_MAX_RADIUS) {
          const s = JOY_MAX_RADIUS / dist;
          dx *= s;
          dy *= s;
        }
        touchKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
        const normDist = Math.min(1, dist / JOY_MAX_RADIUS);
        if (normDist < JOY_DEADZONE) {
          if (onTouchMove) onTouchMove(0, 0);
        } else {
          const scaled = (normDist - JOY_DEADZONE) / (1 - JOY_DEADZONE);
          const ux = dx / (dist || 1);
          const uy = dy / (dist || 1);
          // Up (-y) = forward (+1), right (+x) = right (+1)
          if (onTouchMove) onTouchMove(-uy * scaled, ux * scaled);
        }
      };

      const stopTouchBubble = (e) => { e.stopPropagation(); };
      touchJoystick.addEventListener('touchstart', stopTouchBubble, { passive: true });
      touchJoystick.addEventListener('touchmove', stopTouchBubble, { passive: true });
      touchJoystick.addEventListener('touchend', stopTouchBubble, { passive: true });

      touchJoystick.addEventListener('pointerdown', (e) => {
        if (joyPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        joyPointerId = e.pointerId;
        if (touchJoystick.setPointerCapture) {
          try { touchJoystick.setPointerCapture(e.pointerId); } catch (_) {}
        }
        updateJoyFromPoint(e.clientX, e.clientY);
      });

      touchJoystick.addEventListener('pointermove', (e) => {
        if (e.pointerId !== joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateJoyFromPoint(e.clientX, e.clientY);
      });

      const endJoy = (e) => {
        if (e.pointerId !== joyPointerId) return;
        e.stopPropagation();
        resetJoystick();
      };
      touchJoystick.addEventListener('pointerup', endJoy);
      touchJoystick.addEventListener('pointercancel', endJoy);
      touchJoystick.addEventListener('lostpointercapture', endJoy);
    }

    if (btnTouchSprint) {
      btnTouchSprint.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      btnTouchSprint.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setTouchSprintUI(!touchSprint);
      });
    }

    if (btnTouchJump) {
      btnTouchJump.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      btnTouchJump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btnTouchJump.classList.add('pressed');
        if (onTouchJump) onTouchJump();
      });
      const releaseJump = () => btnTouchJump.classList.remove('pressed');
      btnTouchJump.addEventListener('pointerup', releaseJump);
      btnTouchJump.addEventListener('pointercancel', releaseJump);
      btnTouchJump.addEventListener('pointerleave', releaseJump);
    }

    window.addEventListener('blur', resetTouchControls);

    function notifyOverlay() {
      const isOpen = mapOpen || helpOpen;
      document.body.classList.toggle('overlay-open', isOpen);
      if (isOpen) resetTouchControls();
      if (onOverlayChange) onOverlayChange(isOpen);
    }

    function setMapOpen(flag) {
      mapOpen = !!flag;
      if (mapOpen) helpOpen = false;
      mapModal.classList.toggle('open', mapOpen);
      helpModal.classList.toggle('open', helpOpen);
      if (mapOpen) renderBigMap(lastPx, lastPz, lastPyaw);
      notifyOverlay();
    }

    function setHelpOpen(flag) {
      helpOpen = !!flag;
      if (helpOpen) mapOpen = false;
      helpModal.classList.toggle('open', helpOpen);
      mapModal.classList.toggle('open', mapOpen);
      notifyOverlay();
    }

    function updateViewBadge(mode) {
      currentView = mode;
      btnView.textContent = mode === '1p' ? '第一人称 (V)' : '第三人称 (V)';
    }

    function updateTimeBadge(mode) {
      currentTime = mode;
      btnTime.textContent = TIME_LABELS[mode] || '晴朗白天';
      document.body.dataset.theme = mode;
      if (mapOpen) renderBigMap(lastPx, lastPz, lastPyaw);
    }

    function updateSeasonBadge(season) {
      currentSeason = season;
      seasonBtns.forEach((b) => {
        b.classList.toggle('active', b.dataset.season === season);
      });
      if (mapOpen) renderBigMap(lastPx, lastPz, lastPyaw);
    }

    function updateAudioBadge(isOn) {
      btnAudio.textContent = isOn ? '音效：开 (M)' : '音效：关 (M)';
      btnAudio.classList.toggle('muted', !isOn);
    }

    function updateLocation(loc) {
      if (!loc) return;
      const zg = loc.zoneGroup || 'M';
      const locKey = loc.title + '|' + zg + '|' + loc.zone;
      if (locKey === lastLocationKey) return;
      lastLocationKey = locKey;
      elLocation.textContent = loc.title;
      const zPrefix = zg === 'K' ? 'K区 · ' : (zg === 'J' ? 'J区 · ' : (zg === 'M' ? 'M区 · ' : ''));
      if (elMinimapZone) {
        elMinimapZone.textContent = loc.zone === 'street'
          ? ('外部道路 · ' + loc.title)
          : (zg === 'K'
            ? 'K区 · 局部地图'
            : (zg === 'J' ? 'J区 · 局部地图' : (zg === 'M' ? 'M区 · 局部地图' : '外部路网 · 局部')));
      }
      if (loc.zone === 'colonnade') {
        elLocationSub.textContent = zPrefix + '底层架空柱廊 · 可自由穿行';
      } else if (loc.zone === 'courtyard') {
        elLocationSub.textContent = zPrefix + '建筑内庭院 · 绿化休憩区';
      } else if (loc.zone === 'plaza') {
        elLocationSub.textContent = '华为北京会展中心 · 南侧迎宾广场';
      } else if (loc.zone === 'stairs') {
        elLocationSub.textContent = 'M区 · 连通下沉 B1 滨水区与 1F 平地广场';
      } else if (loc.zone === 'terrace') {
        elLocationSub.textContent = 'M区 · Q13 一楼平地正门 · 无台阶直入';
      } else if (loc.zone === 'q27cafe') {
        elLocationSub.textContent = 'M区 · 7层综合楼 · 精品咖啡与户外外摆';
      } else if (loc.zone === 'q27lib') {
        elLocationSub.textContent = 'M区 · 7层综合楼 · 一层全景阅览图书馆';
      } else if (loc.zone === 'pond') {
        elLocationSub.textContent = 'M区 · 下沉 B1 亲水区 · 水池与小鸭子';
      } else if (loc.zone === 'park') {
        elLocationSub.textContent = zPrefix + '中关村环保科技示范园 · 绿地';
      } else if (loc.zone === 'street') {
        elLocationSub.textContent = loc.roadNote || '外部市政道路 · 公共车行道';
      } else {
        elLocationSub.textContent = ZONE_SUB_LABELS[zg] || ZONE_SUB_LABELS.M;
      }
    }

    // Wire UI Events
    btnView.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onToggleView) onToggleView();
    });
    btnTime.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onCycleTime) onCycleTime();
    });
    seasonBtns.forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onSetSeason) onSetSeason(b.dataset.season);
      });
    });
    btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onToggleAudio) onToggleAudio();
    });
    btnHelp.addEventListener('click', (e) => {
      e.stopPropagation();
      setHelpOpen(!helpOpen);
    });
    miniWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      setMapOpen(true);
    });
    btnCloseMap.addEventListener('click', () => setMapOpen(false));
    btnCloseHelp.addEventListener('click', () => setHelpOpen(false));
    mapModal.addEventListener('click', (e) => {
      if (e.target === mapModal) setMapOpen(false);
    });
    helpModal.addEventListener('click', (e) => {
      if (e.target === helpModal) setHelpOpen(false);
    });

    // Click anywhere on the expanded map to teleport directly!
    bigCanvas.addEventListener('click', (e) => {
      const rect = bigCanvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (bigCanvas.width / rect.width);
      const cy = (e.clientY - rect.top) * (bigCanvas.height / rect.height);
      const [wx, wz] = canvasToWorld(cx, cy, bigCanvas.width, bigCanvas.height, BIG_BOUNDS);
      if (onTeleport) onTeleport(wx, wz);
      setMapOpen(false);
    });

    function renderMaps(px, pz, pyaw) {
      renderMinimap(px, pz, pyaw);
      if (mapOpen) {
        renderBigMap(px, pz, pyaw);
      }
    }

    return {
      updateLocation,
      updateViewBadge,
      updateTimeBadge,
      updateSeasonBadge,
      updateAudioBadge,
      renderMinimap,
      renderBigMap,
      renderMaps,
      resetTouchControls,
      setMapOpen,
      setHelpOpen,
      isMapOpen: () => mapOpen,
      isHelpOpen: () => helpOpen,
      toggleMap: () => setMapOpen(!mapOpen),
      toggleHelp: () => setHelpOpen(!helpOpen),
    };
  }

  window.BeiyanApp.createHUD = createHUD;
})();
