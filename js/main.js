/* Main Application Orchestrator */
(function () {
  const App = window.BeiyanApp || {};

  function showInitError(title, message) {
    const splash = document.getElementById('splash-overlay');
    const errBox = document.getElementById('splash-error');
    const errTitle = document.getElementById('splash-error-title');
    const errMsg = document.getElementById('splash-error-msg');
    const btnStart = document.getElementById('btn-start');
    const quickZones = document.querySelector('.splash-quick-zones');
    if (splash) splash.classList.remove('hidden');
    if (btnStart) btnStart.style.display = 'none';
    if (quickZones) quickZones.style.display = 'none';
    if (errBox && errTitle && errMsg) {
      errTitle.textContent = title;
      errMsg.textContent = message;
      errBox.hidden = false;
    } else if (splash) {
      const card = splash.querySelector('.splash-card') || splash;
      const fallback = document.createElement('div');
      fallback.className = 'splash-error-box';
      fallback.innerHTML = `<div class="splash-error-title">${title}</div><p class="splash-error-msg">${message}</p>`;
      card.appendChild(fallback);
    }
  }

  function getTargetPixelRatio() {
    const isLowEnd = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || window.innerWidth <= 780;
    return Math.min(window.devicePixelRatio || 1, isLowEnd ? 1.25 : 2);
  }

  const data = App.CAMPUS_DATA;
  if (!data) {
    console.error('CAMPUS_DATA failed to load.');
    showInitError(
      '园区数据加载失败',
      '未能加载园区基础数据（data/campus-data.js）。请确认项目文件完整后刷新页面重试。'
    );
    return;
  }

  if (typeof THREE === 'undefined') {
    console.error('THREE library failed to load.');
    showInitError(
      '3D 渲染库加载失败',
      '未能加载 Three.js（lib/three.min.js）。请确认项目文件完整后刷新页面重试。'
    );
    return;
  }

  const canvas = document.getElementById('scene-canvas');
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!renderer.getContext()) {
      throw new Error('WebGL context unavailable');
    }
  } catch (err) {
    console.error('WebGLRenderer initialization failed:', err);
    showInitError(
      '浏览器暂不支持 WebGL 3D 渲染',
      '无法初始化 WebGL 图形上下文，暂无法启动 3D 园区漫游。请确认浏览器已开启硬件加速，或使用新版 Chrome / Edge / Safari / Firefox 访问。'
    );
    return;
  }

  renderer.setPixelRatio(getTargetPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  if (THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.22, 1850);

  // Build core subsystems (arch & env register all static colliders BEFORE pedestrians spawn!)
  const textures = App.Textures.createAll(renderer);
  const collision = App.createCollisionSystem(data);
  const arch = App.buildCampusArchitecture(scene, data, textures, collision);
  const env = App.buildEnvironment(scene, data, textures, collision);
  const ducks = App.buildPondDucks(scene, data);
  const traffic = App.buildTraffic(scene, data, collision);
  const pedestrians = App.buildPedestrians(scene, data, collision, traffic);
  const audio = App.createAudioEngine();

  const TIME_MODES = ['day', 'dusk', 'night'];
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  let timeIndex = 0;
  let seasonIndex = 2; // Start in classic golden Beijing autumn
  let hud = null;

  function applyTimeMode(mode) {
    const idx = TIME_MODES.indexOf(mode);
    timeIndex = idx >= 0 ? idx : 0;
    const m = TIME_MODES[timeIndex];
    env.setLightingMode(m, renderer);
    arch.setLightingMode(m);
    traffic.setLightingMode(m);
    if (hud) hud.updateTimeBadge(m);
  }

  function cycleTimeMode() {
    applyTimeMode(TIME_MODES[(timeIndex + 1) % TIME_MODES.length]);
  }

  function applySeason(season) {
    const idx = SEASONS.indexOf(season);
    seasonIndex = idx >= 0 ? idx : 2;
    const s = SEASONS[seasonIndex];
    env.setSeason(s, renderer);
    arch.setSeason(s);
    if (hud) hud.updateSeasonBadge(s);
  }

  function cycleSeason() {
    applySeason(SEASONS[(seasonIndex + 1) % SEASONS.length]);
  }

  const player = App.createPlayerController({
    camera,
    domElement: canvas,
    scene,
    collision,
    traffic,
    pedestrians,
    spawn: data.meta.spawn,
    cameraOccluders: arch.cameraOccluders,
    onModeChange: (mode) => {
      document.body.classList.toggle('mode-1p', mode === '1p');
      if (hud) hud.updateViewBadge(mode);
    },
    onFootstep: (x, z, isRunning) => {
      const surface = collision.getSurfaceType(x, z);
      audio.playFootstep(surface, isRunning);
    },
  });

  hud = App.createHUD({
    data,
    onToggleView: () => player.toggleViewMode(),
    onCycleTime: () => cycleTimeMode(),
    onSetTime: (m) => applyTimeMode(m),
    onSetSeason: (s) => applySeason(s),
    onToggleAudio: () => {
      const on = audio.toggle();
      hud.updateAudioBadge(on);
    },
    onTeleport: (x, z, yaw) => {
      player.teleport(x, z, yaw);
      const loc = collision.getLocationInfo(player.state.pos.x, player.state.pos.z, player.state.pos.y);
      hud.updateLocation(loc);
    },
    onOverlayChange: (isOpen) => {
      player.state.overlayOpen = isOpen;
      if (isOpen) {
        player.clearKeys();
        player.unlockPointer();
      }
    },
    onTouchMove: (fwd, right) => {
      if (player.setTouchMove) player.setTouchMove(fwd, right);
    },
    onTouchSprint: (flag) => {
      if (player.setTouchSprint) player.setTouchSprint(flag);
    },
    onTouchJump: () => {
      if (player.jump) player.jump();
    },
  });

  // Initial UI & lighting sync
  document.body.classList.add('mode-1p');
  hud.updateViewBadge('1p');
  hud.updateAudioBadge(audio.isEnabled());
  applySeason('autumn');
  applyTimeMode('day');
  hud.updateLocation(collision.getLocationInfo(player.state.pos.x, player.state.pos.z, player.state.pos.y));

  // Splash Start button + Quick-Start Zone Buttons (Q / K / J)
  const splash = document.getElementById('splash-overlay');
  const btnStart = document.getElementById('btn-start');
  function enterCampus(zoneKey) {
    if (zoneKey && data.meta.zoneSpawns && data.meta.zoneSpawns[zoneKey]) {
      const sp = data.meta.zoneSpawns[zoneKey];
      player.teleport(sp.x, sp.z, sp.yaw);
      hud.updateLocation(collision.getLocationInfo(player.state.pos.x, player.state.pos.z, player.state.pos.y));
    }
    splash.classList.add('hidden');
    document.body.classList.add('campus-active');
    player.state.active = true;
    audio.init();
  }
  btnStart.addEventListener('click', () => enterCampus('M'));
  Array.from(document.querySelectorAll('[data-spawn-zone]')).forEach((btn) => {
    btn.addEventListener('click', () => enterCampus(btn.dataset.spawnZone));
  });

  // Global shortcut keys
  window.addEventListener('keydown', (e) => {
    if (!player.state.active) {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        btnStart.click();
      }
      return;
    }
    if (e.code === 'KeyV') {
      player.toggleViewMode();
    } else if (e.code === 'KeyC') {
      cycleSeason();
    } else if (e.code === 'KeyT') {
      cycleTimeMode();
    } else if (e.code === 'KeyM') {
      hud.updateAudioBadge(audio.toggle());
    } else if (e.code === 'Tab') {
      e.preventDefault();
      hud.toggleMap();
    } else if (e.code === 'KeyH') {
      hud.toggleHelp();
    } else if (e.code === 'Escape') {
      if (hud.isMapOpen()) hud.setMapOpen(false);
      else if (hud.isHelpOpen()) hud.setHelpOpen(false);
    }
  });

  // Responsive resize
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getTargetPixelRatio());
    renderer.setSize(w, h);
  });

  // Expose lightweight state handle for verification / inspection
  App.instance = {
    scene,
    camera,
    player,
    collision,
    traffic,
    pedestrians,
    setTimeMode: applyTimeMode,
    getTimeMode: () => TIME_MODES[timeIndex],
    setSeason: applySeason,
    getSeason: () => SEASONS[seasonIndex],
    setViewMode: (m) => player.setViewMode(m),
    teleport: (x, z, yaw) => player.teleport(x, z, yaw),
    toggleMap: () => hud.toggleMap(),
    stats: () => ({
      buildings: data.buildings.length,
      skybridges: data.skybridges ? data.skybridges.length : 0,
      trees: env.treeCount,
      lamps: env.lampCount,
      vehicles: traffic.vehicleCount,
      pedestrians: pedestrians.count,
      ducks: ducks.count,
      pos: [
        Number(player.state.pos.x.toFixed(2)),
        Number(player.state.pos.z.toFixed(2)),
      ],
      elevation: Number(player.state.pos.y.toFixed(2)),
      yaw: Number(player.state.yaw.toFixed(3)),
      view: player.state.viewMode,
      time: TIME_MODES[timeIndex],
      season: SEASONS[seasonIndex],
    }),
  };

  // Main render loop with clamped dt to prevent teleporting through walls on tab switch
  let lastTime = performance.now();
  let elapsed = 0;
  let locTimer = 0;
  let miniMapTimer = 0;
  let bigMapTimer = 0.033;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
    lastTime = now;
    elapsed += dt;

    traffic.update(dt, player.state.pos, pedestrians.getActors());
    pedestrians.update(dt, player.state.pos);
    player.update(dt);
    ducks.update(dt, elapsed);
    env.update(dt, elapsed, player.state.pos);

    locTimer += dt;
    if (locTimer >= 0.18) {
      locTimer = 0;
      const loc = collision.getLocationInfo(player.state.pos.x, player.state.pos.z, player.state.pos.y);
      hud.updateLocation(loc);
      audio.update(0.18, !!loc.nearPark, TIME_MODES[timeIndex], loc.zone === 'pond');
    }

    miniMapTimer += dt;
    if (miniMapTimer >= 0.06) {
      miniMapTimer = 0;
      hud.renderMinimap(player.state.pos.x, player.state.pos.z, player.state.yaw);
    }

    if (hud.isMapOpen()) {
      bigMapTimer += dt;
      if (bigMapTimer >= 0.033) {
        bigMapTimer = 0;
        hud.renderBigMap(player.state.pos.x, player.state.pos.z, player.state.yaw);
      }
    } else {
      bigMapTimer = 0.033;
    }

    renderer.render(scene, camera);
  }

  // Render first crisp frame immediately before splash interaction
  env.update(0.016, 0, player.state.pos);
  hud.renderMinimap(player.state.pos.x, player.state.pos.z, player.state.yaw);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
})();
