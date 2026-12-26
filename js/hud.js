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

    // Full-campus world coordinate window (real OSM bounds spanning M + K + J + south sports/canal & east context, 1200m x 1175m)
    const BIG_BOUNDS = { minX: -700, maxX: 500, minZ: -745, maxZ: 430 };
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

      const scaleX = w / (bounds.maxX - bounds.minX);
      const scaleZ = h / (bounds.maxZ - bounds.minZ);
      const scaleAvg = (scaleX + scaleZ) * 0.5;

      // Helper to trace a world XZ polygon onto the canvas
      const tracePoly = (poly) => {
        ctx.beginPath();
        for (let i = 0; i < poly.length; i++) {
          const [sx, sy] = worldToCanvas(poly[i][0], poly[i][1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
      };

      // Hardscape plazas (J-zone Q9 south, M-zone Q10/Q11 S-courtyard, Q27 surround & roundabout, K-EXH & K-north garden, SE-A/B aprons)
      (data.plazas || []).forEach((pl) => {
        if (!pl.polygon || pl.polygon.length < 3) return;
        tracePoly(pl.polygon);
        ctx.fillStyle = isNight
          ? (isWinter ? '#2b394b' : '#253244')
          : (isWinter ? '#e9eef4' : (pl.color || '#d8d4ca'));
        ctx.fill();
        ctx.strokeStyle = isNight ? 'rgba(110,136,168,0.45)' : 'rgba(130,124,112,0.42)';
        ctx.lineWidth = detailed ? 0.9 : 0.65;
        ctx.stroke();

        // Landscaped center island for Q27 roundabout
        if (pl.style === 'roundabout' && pl.islandRadius && pl.center) {
          const [cx, cy] = worldToCanvas(pl.center[0], pl.center[1], w, h, bounds);
          const rx = pl.islandRadius * scaleX;
          const ry = pl.islandRadius * scaleZ;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1.5, rx), Math.max(1.5, ry), 0, 0, Math.PI * 2);
          ctx.fillStyle = isNight ? (isWinter ? '#25384c' : '#1c3a2b') : (isWinter ? '#e2ecf5' : '#9cc788');
          ctx.fill();
        }
      });

      // M-south Huawei Shuttle Bus Parking Lot & Sports Complex (football / basketball / tennis + SE-B blue court)
      if (data.sportsAndBus) {
        const busLot = data.sportsAndBus.busLot;
        if (busLot && busLot.polygon && busLot.polygon.length >= 3) {
          tracePoly(busLot.polygon);
          ctx.fillStyle = isNight ? '#242d3b' : (isWinter ? '#bcc5cf' : '#9da5ae');
          ctx.fill();
          ctx.strokeStyle = isNight ? '#3c4b61' : '#707882';
          ctx.lineWidth = detailed ? 1.0 : 0.7;
          ctx.stroke();
          // Subtle parked shuttle bus row ticks
          if (busLot.busRows && busLot.busRows.length) {
            ctx.strokeStyle = isNight ? 'rgba(210,224,240,0.45)' : 'rgba(255,255,255,0.72)';
            ctx.lineWidth = detailed ? 1.4 : 1.0;
            busLot.busRows.forEach((row) => {
              const [x1, y1] = worldToCanvas(row.start[0], row.start[1], w, h, bounds);
              const [x2, y2] = worldToCanvas(row.end[0], row.end[1], w, h, bounds);
              ctx.save();
              ctx.setLineDash([detailed ? 2.4 : 1.8, detailed ? 2.2 : 1.8]);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.restore();
            });
          }
        }

        (data.sportsAndBus.courts || []).forEach((ct) => {
          if (!ct.polygon || ct.polygon.length < 3) return;
          tracePoly(ct.polygon);
          if (isNight) {
            ctx.fillStyle = ct.sport === 'tennis'
              ? '#4b335c'
              : (ct.id === 'COURT_SEB_BASKETBALL' ? '#1c4478' : (ct.sport === 'football' ? '#1d542d' : '#295734'));
          } else {
            ctx.fillStyle = ct.color || (ct.sport === 'tennis' ? '#7a528a' : (ct.sport === 'football' ? '#2e8b44' : '#4a8a56'));
          }
          ctx.fill();
          ctx.strokeStyle = isNight ? 'rgba(220,235,248,0.68)' : 'rgba(255,255,255,0.88)';
          ctx.lineWidth = detailed ? 1.0 : 0.8;
          ctx.stroke();

          // Subtle center-line court marking
          if (ct.polygon.length >= 4) {
            const p0 = ct.polygon[0], p1 = ct.polygon[1], p2 = ct.polygon[2], p3 = ct.polygon[3];
            const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
            const ma = d01 >= d12
              ? [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5]
              : [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
            const mb = d01 >= d12
              ? [(p2[0] + p3[0]) * 0.5, (p2[1] + p3[1]) * 0.5]
              : [(p3[0] + p0[0]) * 0.5, (p3[1] + p0[1]) * 0.5];
            const [ax, ay] = worldToCanvas(ma[0], ma[1], w, h, bounds);
            const [bx, by] = worldToCanvas(mb[0], mb[1], w, h, bounds);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.strokeStyle = isNight ? 'rgba(220,235,248,0.42)' : 'rgba(255,255,255,0.62)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        });
      }

      // SE-A / SE-B west roadside surface parking rows
      (data.surfaceParking || []).forEach((sp) => {
        if (!sp.polygon || sp.polygon.length < 3) return;
        tracePoly(sp.polygon);
        ctx.fillStyle = isNight ? '#242d3b' : (isWinter ? '#bcc5cf' : '#9aa3ac');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#3c4b61' : '#707882';
        ctx.lineWidth = detailed ? 0.9 : 0.65;
        ctx.stroke();
        if (sp.stallStart && sp.stallEnd) {
          const [x1, y1] = worldToCanvas(sp.stallStart[0], sp.stallStart[1], w, h, bounds);
          const [x2, y2] = worldToCanvas(sp.stallEnd[0], sp.stallEnd[1], w, h, bounds);
          ctx.save();
          ctx.strokeStyle = isNight ? 'rgba(210,224,240,0.52)' : 'rgba(255,255,255,0.78)';
          ctx.lineWidth = detailed ? 1.1 : 0.8;
          ctx.setLineDash([detailed ? 1.8 : 1.4, detailed ? 2.0 : 1.6]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.restore();
        }
      });

      // Canals & perimeter waterways (Jing-Mi Waterduct & NW Daoxianghu lake corner)
      (data.canals || []).forEach((cn) => {
        if (!cn.polygon || cn.polygon.length < 3) return;
        tracePoly(cn.polygon);
        ctx.fillStyle = isNight ? '#143d59' : (isWinter ? '#84b4cf' : '#52a1c9');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#2a6085' : '#317699';
        ctx.lineWidth = detailed ? 1.3 : 1.0;
        ctx.stroke();
      });

      // Ornamental garden ponds (K-north courtyard water features & East context water garden)
      (data.gardenPonds || []).forEach((gp) => {
        if (!gp.polygon || gp.polygon.length < 3) return;
        tracePoly(gp.polygon);
        ctx.fillStyle = isNight ? '#174566' : (isWinter ? '#8ab5ce' : '#58a3c9');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#2e6488' : '#3b7d9e';
        ctx.lineWidth = detailed ? 0.95 : 0.75;
        ctx.stroke();
      });

      // Central Park S-shaped landscape streams / pebble swales
      (data.parkStreams || []).forEach((st) => {
        if (!st.polygon || st.polygon.length < 3) return;
        tracePoly(st.polygon);
        const isSwale = st.style === 'pebble-swale';
        ctx.fillStyle = isSwale
          ? (isNight ? '#243a47' : (isWinter ? '#cddae3' : '#96c0cc'))
          : (isNight ? '#1b4a68' : (isWinter ? '#9bc2d9' : '#6cb4d4'));
        ctx.fill();
        ctx.strokeStyle = isNight ? 'rgba(65,126,162,0.55)' : 'rgba(61,129,163,0.48)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      });

      // Central pond
      if (data.water) {
        tracePoly(data.water.outer);
        ctx.fillStyle = isNight ? '#1a4c6e' : (isWinter ? '#8bb8d1' : '#63add1');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#356f96' : '#3d81a3';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Q13-Q16 S-shaped creek extending north from the central pond
      if (data.creek && data.creek.outer && data.creek.outer.length >= 3) {
        tracePoly(data.creek.outer);
        ctx.fillStyle = isNight ? '#1a4c6e' : (isWinter ? '#8bb8d1' : '#63add1');
        ctx.fill();
        ctx.strokeStyle = isNight ? '#356f96' : '#3d81a3';
        ctx.lineWidth = detailed ? 0.95 : 0.85;
        ctx.stroke();
      }

      // K-RD interior sunken garden & water courtyard basins
      data.buildings.forEach((b) => {
        (b.courtyardBasins || []).forEach((cb) => {
          if (cb.gardenPolygon && cb.gardenPolygon.length >= 3) {
            tracePoly(cb.gardenPolygon);
            ctx.fillStyle = isNight ? '#1b3529' : (isWinter ? '#dce7f0' : '#a9cf96');
            ctx.fill();
          }
          if (cb.waterPolygon && cb.waterPolygon.length >= 3) {
            tracePoly(cb.waterPolygon);
            ctx.fillStyle = isNight ? '#174566' : (isWinter ? '#8ab5ce' : '#58a3c9');
            ctx.fill();
            ctx.strokeStyle = isNight ? '#2e6488' : '#3b7d9e';
            ctx.lineWidth = 0.65;
            ctx.stroke();
          }
        });
      });

      // Curved stone park footpaths (Q16-bridge-Q13 approaches, Q16-Q14 north path, Central Park paths, K-north garden loop)
      (data.parkPaths || []).forEach((pp) => {
        if (!pp.points || pp.points.length < 2) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pp.points.forEach((p, i) => {
          const [sx, sy] = worldToCanvas(p[0], p[1], w, h, bounds);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.strokeStyle = isNight ? '#3a495c' : (isWinter ? '#d5dde6' : '#e0d9c8');
        ctx.lineWidth = Math.max(detailed ? 1.5 : 1.2, (pp.width || 2.4) * scaleAvg);
        ctx.stroke();
        ctx.restore();
      });

      // Roads (draw internal campus roads first, then external municipal roads with crisp casing)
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

      // Arched footbridges over creek (drawn AFTER creek & roads so they clearly span over water!)
      (data.bridges || []).forEach((br) => {
        const [x1, y1] = worldToCanvas(br.start[0], br.start[1], w, h, bounds);
        const [x2, y2] = worldToCanvas(br.end[0], br.end[1], w, h, bounds);
        const deckW = Math.max(detailed ? 3.4 : 2.8, (br.width || 2.8) * scaleAvg);
        ctx.save();
        ctx.lineCap = 'butt';
        // Dark timber/stone side railing casing
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = isNight ? '#4f3a27' : '#6b4c30';
        ctx.lineWidth = deckW + 2.0;
        ctx.stroke();
        // Warm timber/stone bridge deck
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = isNight ? '#b58b5c' : '#d4a66e';
        ctx.lineWidth = deckW;
        ctx.stroke();
        ctx.restore();
      });

      // Context buildings (faint)
      (data.contextBuildings || []).forEach((cb) => {
        tracePoly(cb.polygon);
        ctx.fillStyle = isNight ? '#1d293b' : '#cbd1d6';
        ctx.fill();
      });

      // Curved translucent glass underground garage ramp canopies
      (data.garageCanopies || []).forEach((gc) => {
        if (!gc.polygon || gc.polygon.length < 3) return;
        tracePoly(gc.polygon);
        ctx.fillStyle = isNight ? 'rgba(62,146,176,0.68)' : 'rgba(84,178,198,0.74)';
        ctx.fill();
        ctx.strokeStyle = isNight ? '#78c9e0' : '#35889c';
        ctx.lineWidth = detailed ? 0.9 : 0.7;
        ctx.stroke();
      });

      // Auxiliary structures (gatehouse, courtyard pavilion, 4-bay substation, utility building, chiller yards)
      (data.auxStructures || []).forEach((aux) => {
        if (!aux.polygon || aux.polygon.length < 3) return;
        tracePoly(aux.polygon);
        if (aux.style === 'pitched-gatehouse' || aux.style === 'pavilion') {
          ctx.fillStyle = isNight ? '#7a4d3c' : '#b87c63';
          ctx.strokeStyle = isNight ? '#a87560' : '#6e4535';
        } else if (aux.style === 'chiller-yard') {
          ctx.fillStyle = isNight ? '#2d3d4e' : '#96a4b0';
          ctx.strokeStyle = isNight ? '#58718a' : '#586775';
        } else {
          ctx.fillStyle = isNight ? '#35485c' : '#aeb9c2';
          ctx.strokeStyle = isNight ? '#607a94' : '#647380';
        }
        ctx.fill();
        ctx.lineWidth = detailed ? 0.95 : 0.75;
        ctx.stroke();
        // Attached covered corridor wings (e.g. Q10/Q11 west entrance gallery)
        (aux.corridors || []).forEach((cr) => {
          if (!cr.polygon || cr.polygon.length < 3) return;
          tracePoly(cr.polygon);
          ctx.fillStyle = isNight ? '#7a4d3c' : '#b87c63';
          ctx.strokeStyle = isNight ? '#a87560' : '#6e4535';
          ctx.fill();
          ctx.lineWidth = detailed ? 0.85 : 0.65;
          ctx.stroke();
        });
      });

      // Core Huawei buildings (supports hollow courtyards including SE-A via evenodd fill rule!)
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
        } else if (b.type === 'garden-hall' || b.type === 'garden-pavilion') {
          ctx.fillStyle = isNight ? '#7d4c3b' : '#b87559';
        } else {
          ctx.fillStyle = isNight ? '#3a5570' : '#6f8ea6';
        }
        ctx.fill('evenodd');
        ctx.strokeStyle = isNight ? '#6e94b8' : '#395266';
        ctx.lineWidth = detailed ? 1.3 : 1.0;
        ctx.stroke();

        // Subtle solar photovoltaic roof hint on SE-B
        if (b.hasSolarRoof && b.solarRoof) {
          const sr = b.solarRoof;
          const [sx1, sy1] = worldToCanvas(sr.minX, sr.minZ, w, h, bounds);
          const [sx2, sy2] = worldToCanvas(sr.maxX, sr.maxZ, w, h, bounds);
          ctx.fillStyle = isNight ? 'rgba(32,68,118,0.65)' : 'rgba(35,76,128,0.42)';
          ctx.fillRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
          ctx.strokeStyle = isNight ? 'rgba(130,178,230,0.45)' : 'rgba(215,232,248,0.55)';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
        }

        // Building label
        const [cx, cy] = worldToCanvas(b.center[0], b.center[1], w, h, bounds);
        if (cx > -20 && cx < w + 20 && cy > -15 && cy < h + 15) {
          ctx.fillStyle = '#ffffff';
          const isSmallGarden = b.type === 'garden-pavilion';
          ctx.font = detailed
            ? (isSmallGarden ? 'bold 9px "Microsoft YaHei", system-ui, sans-serif' : 'bold 10.5px "Microsoft YaHei", system-ui, sans-serif')
            : (isSmallGarden ? 'bold 8px "Microsoft YaHei", system-ui, sans-serif' : 'bold 9.5px "Microsoft YaHei", system-ui, sans-serif');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (b.shortName.length >= 6) {
            const mid = Math.ceil(b.shortName.length / 2);
            const lh = detailed ? 12 : 11;
            ctx.fillText(b.shortName.slice(0, mid), cx, cy - lh * 0.5);
            ctx.fillText(b.shortName.slice(mid), cx, cy + lh * 0.5);
          } else {
            ctx.fillText(b.shortName, cx, cy);
          }
        }
      });

      // Enclosed Skybridges (drawn AFTER buildings so SE-A <-> SE-B glass skybridge clearly spans rooftops!)
      (data.skybridges || []).forEach((sb) => {
        const [x1, y1] = worldToCanvas(sb.start[0], sb.start[1], w, h, bounds);
        const [x2, y2] = worldToCanvas(sb.end[0], sb.end[1], w, h, bounds);
        const sbW = Math.max(detailed ? 3.8 : 2.8, (sb.width || 5.2) * scaleAvg);
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = isNight ? '#1d3952' : '#264f6e';
        ctx.lineWidth = sbW + 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = isNight ? '#63bce8' : '#58a8d6';
        ctx.lineWidth = sbW;
        ctx.stroke();
        ctx.restore();
      });

      // Campus Gate markers (all corrected gates oriented perpendicular to entry roadways)
      (data.gates || []).forEach((gt) => {
        if (!gt.pos) return;
        const [gx, gy] = worldToCanvas(gt.pos[0], gt.pos[1], w, h, bounds);
        if (gx < -12 || gx > w + 12 || gy < -12 || gy > h + 12) return;
        const halfBar = Math.max(detailed ? 4.2 : 3.2, (gt.width || 14) * 0.5 * scaleAvg);
        const ang = -(gt.rotY || 0);
        const dx = Math.cos(ang) * halfBar;
        const dy = Math.sin(ang) * halfBar;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gx - dx, gy - dy);
        ctx.lineTo(gx + dx, gy + dy);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = detailed ? 4.0 : 3.0;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx - dx, gy - dy);
        ctx.lineTo(gx + dx, gy + dy);
        ctx.strokeStyle = '#c7000b';
        ctx.lineWidth = detailed ? 2.4 : 1.8;
        ctx.stroke();
        ctx.restore();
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
          { text: 'M区 · 核心区', pos: [62, 248] },
          { text: '华为北京会展中心 · K区', pos: [236, -646] },
          { text: 'J区 · 研发区', pos: [-355, -726] },
        ];
        ctx.font = '700 11.5px "Microsoft YaHei", system-ui, sans-serif';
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
          { text: '小溪·小桥', pos: [-26, -110], col: '#0f4c66' },
          { text: '中央公园', pos: [-88, 152], col: '#254a1f' },
          { text: 'K北园林', pos: [50, -574], col: '#5c3c28' },
          { text: 'Q9南广场', pos: [-436, -558], col: '#4a4337' },
          { text: '班车停车场', pos: [-265, 255], col: '#2d3745' },
          { text: '南侧运动场', pos: [-96, 345], col: '#184a26' },
          { text: '京密引水渠', pos: [-330, 366], col: '#0b4466', ang: 0.28 },
        ];
        ctx.font = '600 10px "Microsoft YaHei", system-ui, sans-serif';
        labels.forEach((lb) => {
          const [lx, ly] = worldToCanvas(lb.pos[0], lb.pos[1], w, h, bounds);
          ctx.save();
          ctx.translate(lx, ly);
          if (lb.ang) ctx.rotate(lb.ang);
          ctx.lineJoin = 'round';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = isNight ? 'rgba(13,20,32,0.85)' : 'rgba(255,255,255,0.82)';
          ctx.strokeText(lb.text, 0, 0);
          ctx.fillStyle = isNight ? 'rgba(225,238,252,0.92)' : lb.col;
          ctx.fillText(lb.text, 0, 0);
          ctx.restore();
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
            : (zg === 'J' ? 'J区 · 局部地图' : ((zg === 'M' || loc.zone === 'buslot') ? 'M区 · 局部地图' : '外部路网 · 局部')));
      }
      if (loc.zone === 'colonnade') {
        elLocationSub.textContent = zPrefix + '底层架空柱廊 · 可自由穿行';
      } else if (loc.zone === 'courtyard') {
        elLocationSub.textContent = zPrefix + '建筑内庭院 · 绿化休憩区';
      } else if (loc.zone === 'bridge') {
        elLocationSub.textContent = 'M区 · 跨溪拱桥 · 连接 Q16 与 Q13 林荫步道';
      } else if (loc.zone === 'creek') {
        elLocationSub.textContent = 'M区 · Q13-Q16 林荫溪流 · 汇入中央下沉水池';
      } else if (loc.zone === 'skybridge') {
        elLocationSub.textContent = 'M区 · SE-A 与 SE-B 封闭式空中连廊';
      } else if (loc.zone === 'garden') {
        elLocationSub.textContent = 'K区 · 华为北京会展中心北侧园林建筑群';
      } else if (loc.zone === 'sports') {
        elLocationSub.textContent = '华为北京研究所 · 园区户外运动场地';
      } else if (loc.zone === 'buslot') {
        elLocationSub.textContent = 'M区南侧 · 华为通勤班车大巴停车场';
      } else if (loc.zone === 'canal') {
        elLocationSub.textContent = '园区外围 · 京密引水渠滨河水系景观带';
      } else if (loc.zone === 'plaza') {
        elLocationSub.textContent = loc.plazaNote || '华为北京会展中心 · 南侧迎宾广场';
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
