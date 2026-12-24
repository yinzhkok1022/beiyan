/* Procedural Canvas Texture Factory (zero external assets, offline ready) */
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

  function configureTex(canvas, repeatX, repeatY, maxAniso, srgb) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.anisotropy = Math.min(8, maxAniso || 4);
    if (srgb && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    return tex;
  }

  /* Modern R&D office / amenity / exhibition curtain wall */
  function createFacadeTextures(options, maxAniso) {
    const isAmenity = !!options.isAmenity;
    const isExhibition = !!options.isExhibition;
    const seed = options.seed || 42;
    const rng = seededRandom(seed);

    const w = 512;
    const h = 512;
    const cColor = document.createElement('canvas');
    cColor.width = w;
    cColor.height = h;
    const ctx = cColor.getContext('2d');

    const cEmissive = document.createElement('canvas');
    cEmissive.width = w;
    cEmissive.height = h;
    const ectx = cEmissive.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    const cRough = document.createElement('canvas');
    cRough.width = w;
    cRough.height = h;
    const rctx = cRough.getContext('2d');
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, w, h);

    // Base architectural stone / anodized aluminum tone
    const baseStone = isExhibition ? '#c8cfd6' : (isAmenity ? '#dcd3c6' : '#d6d4ce');
    ctx.fillStyle = baseStone;
    ctx.fillRect(0, 0, w, h);

    // Subtle stone grain noise
    for (let i = 0; i < 1800; i++) {
      const gx = rng() * w;
      const gy = rng() * h;
      const alpha = 0.02 + rng() * 0.035;
      ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(80,82,88,${alpha})`;
      ctx.fillRect(gx, gy, 2 + rng() * 4, 1 + rng() * 3);
    }

    const cols = isExhibition ? 6 : (isAmenity ? 4 : 8);
    const rows = isExhibition ? 2 : (isAmenity ? 2 : 4);
    const cellW = w / cols;
    const cellH = h / rows;
    const padTop = isExhibition ? cellH * 0.09 : (isAmenity ? cellH * 0.14 : cellH * 0.24);
    const padBot = isExhibition ? cellH * 0.06 : (isAmenity ? cellH * 0.08 : cellH * 0.12);
    const padSide = isExhibition ? cellW * 0.03 : (isAmenity ? cellW * 0.04 : cellW * 0.06);

    for (let r = 0; r < rows; r++) {
      const ry = r * cellH;
      // Horizontal cornice shadow line & aluminum trim
      ctx.fillStyle = isAmenity ? '#c2b6a6' : '#bdbbb4';
      ctx.fillRect(0, ry, w, 6);
      ctx.fillStyle = isAmenity ? '#8f8476' : '#94989e';
      ctx.fillRect(0, ry + 6, w, 2);
      // Light drip edge
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(0, ry + padTop - 2, w, 2);

      // Subtle stone seam lines
      ctx.fillStyle = 'rgba(100,98,92,0.18)';
      ctx.fillRect(0, ry + cellH - 3, w, 1.5);

      for (let c = 0; c < cols; c++) {
        const cx = c * cellW;
        const wx = cx + padSide;
        const wy = ry + padTop;
        const ww = cellW - padSide * 2;
        const wh = cellH - padTop - padBot;

        // Vertical stone/metal pilaster joint
        ctx.fillStyle = 'rgba(95,95,98,0.22)';
        ctx.fillRect(cx, ry, 2, cellH);

        // Window recess frame
        ctx.fillStyle = isAmenity ? '#544a42' : '#434d56';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

        // Low-E glass gradient
        const grad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        if (isExhibition) {
          grad.addColorStop(0, '#3a5d78');
          grad.addColorStop(0.5, '#5b84a2');
          grad.addColorStop(1, '#29445a');
        } else if (isAmenity) {
          grad.addColorStop(0, '#4f6d7d');
          grad.addColorStop(0.45, '#6d8b98');
          grad.addColorStop(1, '#3b5260');
        } else {
          const tint = rng();
          if (tint < 0.35) {
            grad.addColorStop(0, '#48687d');
            grad.addColorStop(0.5, '#688ea3');
            grad.addColorStop(1, '#354f63');
          } else {
            grad.addColorStop(0, '#415f74');
            grad.addColorStop(0.55, '#5d8196');
            grad.addColorStop(1, '#2f495c');
          }
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);

        // Soft interior sky/office reflection diagonal streak
        ctx.save();
        ctx.beginPath();
        ctx.rect(wx, wy, ww, wh);
        ctx.clip();
        ctx.fillStyle = 'rgba(220,238,250,0.16)';
        ctx.beginPath();
        ctx.moveTo(wx + ww * 0.12, wy);
        ctx.lineTo(wx + ww * 0.38, wy);
        ctx.lineTo(wx + ww * 0.08, wy + wh);
        ctx.lineTo(wx - ww * 0.15, wy + wh);
        ctx.closePath();
        ctx.fill();

        // Subtle interior blinds / depth shadow at top of glass
        const shade = 0.14 + rng() * 0.24;
        ctx.fillStyle = `rgba(18,28,38,${shade})`;
        ctx.fillRect(wx, wy, ww, wh * (0.2 + rng() * 0.22));
        ctx.restore();

        // Window glossy roughness (dark = shiny)
        rctx.fillStyle = '#242424';
        rctx.fillRect(wx, wy, ww, wh);

        // Slim dark mullions inside window bay
        ctx.fillStyle = isAmenity ? '#5e5348' : '#4a5560';
        ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        if (isAmenity) {
          ctx.fillRect(wx + ww * 0.25 - 0.75, wy, 1.5, wh);
          ctx.fillRect(wx + ww * 0.75 - 0.75, wy, 1.5, wh);
          ctx.fillRect(wx, wy + wh * 0.62, ww, 2);
        } else {
          ctx.fillRect(wx, wy + wh * 0.72, ww, 1.5);
        }

        // Night emissive warm office lighting
        const litProb = isExhibition ? 0.78 : (isAmenity ? 0.82 : 0.44);
        if (rng() < litProb) {
          const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
          const warm = rng();
          if (isExhibition) {
            eg.addColorStop(0, '#eef5ff');
            eg.addColorStop(0.55, '#c7def2');
            eg.addColorStop(1, '#8fb2d1');
          } else if (isAmenity) {
            eg.addColorStop(0, '#ffd89a');
            eg.addColorStop(0.55, '#f2b86d');
            eg.addColorStop(1, '#c98744');
          } else if (warm < 0.55) {
            eg.addColorStop(0, '#ffe4b8');
            eg.addColorStop(1, '#e8bc7e');
          } else {
            eg.addColorStop(0, '#e8f0f6');
            eg.addColorStop(1, '#b8cad9');
          }
          ectx.fillStyle = eg;
          ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          // Re-draw mullions on emissive mask so window frames stay crisp at night
          ectx.fillStyle = '#000000';
          ectx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
          if (isAmenity) {
            ectx.fillRect(wx + ww * 0.25 - 1, wy, 2, wh);
            ectx.fillRect(wx + ww * 0.75 - 1, wy, 2, wh);
            ectx.fillRect(wx, wy + wh * 0.62, ww, 2.5);
          } else {
            ectx.fillRect(wx, wy + wh * 0.72, ww, 2);
          }
        }
      }
    }

    return {
      map: configureTex(cColor, 1, 1, maxAniso, true),
      emissiveMap: configureTex(cEmissive, 1, 1, maxAniso, true),
      roughnessMap: configureTex(cRough, 1, 1, maxAniso, false),
    };
  }

  /* Ground lobby glass wall texture (recessed behind colonnade) */
  function createLobbyTextures(isAmenity, maxAniso) {
    const w = 256, h = 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    const ec = document.createElement('canvas');
    ec.width = w; ec.height = h;
    const ectx = ec.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, isAmenity ? '#54646c' : '#3a5060');
    grad.addColorStop(0.55, isAmenity ? '#6c797f' : '#4a6475');
    grad.addColorStop(1, '#26333d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const egrad = ectx.createLinearGradient(0, 0, 0, h);
    egrad.addColorStop(0, isAmenity ? '#ffdaa0' : '#f4cf98');
    egrad.addColorStop(1, isAmenity ? '#be7c3c' : '#9c784d');
    ectx.fillStyle = egrad;
    ectx.fillRect(0, 0, w, h);

    // Mullions & transom bars
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = '#333b42';
      ctx.fillRect(x, 0, 5, h);
      ectx.fillStyle = '#000000';
      ectx.fillRect(x, 0, 5, h);
    }
    ctx.fillStyle = '#333b42';
    ctx.fillRect(0, 0, w, 8);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillRect(0, h * 0.34, w, 4);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, 8);
    ectx.fillRect(0, h - 10, w, 10);
    ectx.fillRect(0, h * 0.34, w, 4);

    // Diagonal reflection sheen
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(28, 0); ctx.lineTo(62, 0); ctx.lineTo(24, h); ctx.lineTo(-10, h);
    ctx.closePath(); ctx.fill();

    return {
      map: configureTex(c, 1, 1, maxAniso, true),
      emissiveMap: configureTex(ec, 1, 1, maxAniso, true),
    };
  }

  /* Seamless pure asphalt surface texture (world-space XZ tiling; curbs & markings rendered separately so junctions stay spotless!) */
  function createAsphaltBaseTexture(style, maxAniso) {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(style === 'arterial' ? 101 : (style === 'street' ? 151 : 202));

    const baseHex = style === 'arterial'
      ? '#44484e'
      : (style === 'street' ? '#4b4f56' : (style === 'campus_road' ? '#5c6066' : '#686c72'));
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle tileable tonal clouds (wrap across edges so world-space repeat is seamless)
    for (let i = 0; i < 32; i++) {
      const rx = rng() * w, ry = rng() * h, rad = 18 + rng() * 34;
      const light = rng() > 0.5;
      const col0 = light ? 'rgba(255,255,255,0.032)' : 'rgba(15,18,22,0.042)';
      const col1 = light ? 'rgba(255,255,255,0)' : 'rgba(15,18,22,0)';
      for (let ox = -w; ox <= w; ox += w) {
        for (let oy = -h; oy <= h; oy += h) {
          const cx = rx + ox, cy = ry + oy;
          if (cx + rad < 0 || cx - rad > w || cy + rad < 0 || cy - rad > h) continue;
          const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
          g.addColorStop(0, col0);
          g.addColorStop(1, col1);
          ctx.fillStyle = g;
          ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
      }
    }

    // Crisp fine mineral aggregate speckle
    for (let i = 0; i < 5200; i++) {
      const v = rng() > 0.48 ? 245 : 16;
      const a = 0.025 + rng() * 0.055;
      ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 1.8, 1 + rng() * 1.8);
    }

    return configureTex(c, 1, 1, maxAniso, true);
  }

  /* Campus plaza stone paver tile */
  function createPlazaTexture(maxAniso) {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(303);

    ctx.fillStyle = '#cfccc4';
    ctx.fillRect(0, 0, w, h);

    const tile = 32;
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        const tone = 198 + Math.floor((rng() - 0.5) * 16);
        const warm = Math.floor((rng() - 0.5) * 6);
        ctx.fillStyle = `rgb(${tone + warm},${tone},${tone - 6})`;
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    ctx.strokeStyle = 'rgba(130,126,118,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= w; i += tile) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    return configureTex(c, 36, 36, maxAniso, true);
  }

  /* Lush Beijing park grass texture */
  function createGrassTexture(maxAniso) {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(404);

    ctx.fillStyle = '#73985a';
    ctx.fillRect(0, 0, w, h);

    // Broad organic patches
    for (let i = 0; i < 65; i++) {
      const rx = rng() * w, ry = rng() * h, rad = 18 + rng() * 34;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      if (rng() > 0.45) {
        g.addColorStop(0, 'rgba(132,168,94,0.22)');
      } else {
        g.addColorStop(0, 'rgba(84,118,62,0.22)');
      }
      g.addColorStop(1, 'rgba(115,152,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
    }

    // Fine grass blades speckle
    for (let i = 0; i < 3600; i++) {
      const x = rng() * w, y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(160,192,115,0.28)' : 'rgba(68,96,48,0.25)';
      ctx.fillRect(x, y, 1.5, 2.5);
    }

    return configureTex(c, 48, 48, maxAniso, true);
  }

  /* Warm wooden boardwalk deck texture */
  function createWoodTexture(maxAniso) {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(505);

    ctx.fillStyle = '#8b6848';
    ctx.fillRect(0, 0, w, h);

    const planks = 12;
    const ph = h / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const d = Math.floor((rng() - 0.5) * 20);
      ctx.fillStyle = `rgb(${144 + d},${106 + Math.floor(d * 0.7)},${72 + Math.floor(d * 0.5)})`;
      ctx.fillRect(0, y + 1.5, w, ph - 2.5);
      // Grain lines
      ctx.strokeStyle = 'rgba(72,48,28,0.18)';
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        const gy = y + 3 + rng() * (ph - 6);
        ctx.moveTo(0, gy); ctx.lineTo(w, gy + (rng() - 0.5) * 3);
        ctx.stroke();
      }
      ctx.fillStyle = '#4f3822';
      ctx.fillRect(0, y, w, 1.8);
    }
    return configureTex(c, 4, 4, maxAniso, true);
  }

  /* Crisp Building Nameplate Canvas Texture */
  function createBuildingSignTexture(shortName, subtitle, accentHex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 176;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#20262e';
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle brushed border
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, c.width - 12, c.height - 12);

    // Huawei red / accent bar
    ctx.fillStyle = accentHex || '#c7000b';
    ctx.fillRect(6, 6, 18, c.height - 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 68px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortName, 44, subtitle ? 72 : 90, c.width - 68);

    if (subtitle) {
      ctx.fillStyle = 'rgba(230,236,242,0.84)';
      ctx.font = '500 26px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
      ctx.fillText(subtitle, 46, 128, c.width - 68);
    }

    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  /* Realistic Beijing Street Name Sign (Blue = East-West, Green = North-South) */
  function createStreetSignTexture(name, sub, dir) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 180;
    const ctx = c.getContext('2d');
    const isEW = dir === 'ew';
    const bgHex = isEW ? '#12529c' : '#0f5a3e';

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);

    // Classic Beijing top white compass header strip
    ctx.fillStyle = '#f4f7f9';
    ctx.fillRect(0, 0, c.width, 40);
    ctx.fillStyle = bgHex;
    ctx.font = 'bold 20px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEW ? '西  ←   市政道路   →  东' : '北  ←   市政道路   →  南', c.width / 2, 21);

    ctx.strokeStyle = '#f2f5f3';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, c.width / 2, 92, c.width - 48);

    ctx.fillStyle = 'rgba(240,248,244,0.9)';
    ctx.font = '600 23px system-ui, sans-serif';
    ctx.fillText(sub || '', c.width / 2, 148, c.width - 48);

    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  /* Procedural warm library bookshelf wall texture (for Q27 1F Library visible through glass!) */
  function createBookshelfTexture(maxAniso) {
    const w = 512, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = seededRandom(727);

    // Warm oak backing
    ctx.fillStyle = '#5a3e28';
    ctx.fillRect(0, 0, w, h);

    const bookCols = ['#a8383b', '#2f5d7c', '#d4a33b', '#3f6e52', '#dcd4c4', '#7a4b3a', '#485a73', '#c76846', '#e6ded0', '#584b6e'];
    const rows = 6;
    const rowH = h / rows;

    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      // Dark recess shadow inside shelf
      ctx.fillStyle = '#382518';
      ctx.fillRect(0, y + 6, w, rowH - 10);

      // Draw rows of neatly packed books with varied heights & widths
      let bx = 6;
      while (bx < w - 10) {
        if (rng() < 0.08) {
          bx += 8 + rng() * 14; // small decorative gap
          continue;
        }
        const bw = 6 + Math.floor(rng() * 10);
        const bh = (rowH - 12) * (0.68 + rng() * 0.28);
        ctx.fillStyle = bookCols[Math.floor(rng() * bookCols.length)];
        ctx.fillRect(bx, y + rowH - 5 - bh, bw - 1, bh);
        // Subtle gold/white spine label stripe
        if (rng() > 0.45) {
          ctx.fillStyle = 'rgba(255,248,230,0.45)';
          ctx.fillRect(bx + 1, y + rowH - 5 - bh * 0.72, bw - 3, 2);
        }
        bx += bw;
      }

      // Warm oak horizontal shelf plank + subtle under-shelf warm LED strip!
      ctx.fillStyle = '#8b623f';
      ctx.fillRect(0, y + rowH - 5, w, 6);
      ctx.fillStyle = 'rgba(255,224,165,0.48)';
      ctx.fillRect(0, y + 6, w, 2);
    }

    // Vertical oak dividers
    ctx.fillStyle = '#785233';
    for (let x = 0; x <= w; x += 128) {
      ctx.fillRect(x - 3, 0, 6, h);
    }

    return configureTex(c, 2, 1, maxAniso, true);
  }

  /* Procedural warm modern cafe interior backwall & chalkboard menu texture (for Q27 1F Cafe!) */
  function createCafeInteriorTexture(maxAniso) {
    const w = 512, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    // Warm plaster & wood slat backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#5a4230');
    grad.addColorStop(0.45, '#8c6b4e');
    grad.addColorStop(1, '#4c3829');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Vertical warm timber slats
    ctx.fillStyle = 'rgba(42,26,14,0.22)';
    for (let x = 0; x < w; x += 14) {
      ctx.fillRect(x, 0, 4, h);
    }

    // Warm glowing spotlight halos
    [110, 256, 402].forEach((lx) => {
      const rg = ctx.createRadialGradient(lx, 75, 6, lx, 85, 86);
      rg.addColorStop(0, 'rgba(255,226,162,0.52)');
      rg.addColorStop(1, 'rgba(255,210,130,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(lx - 90, 0, 180, 190);
    });

    // Sleek dark coffee chalkboard menu in center
    ctx.fillStyle = '#222629';
    ctx.fillRect(156, 36, 200, 96);
    ctx.strokeStyle = '#c8a67c';
    ctx.lineWidth = 4;
    ctx.strokeRect(156, 36, 200, 96);

    ctx.fillStyle = '#f5dfb8';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Q27 CAFÉ', 256, 70);
    ctx.fillStyle = 'rgba(245,235,215,0.78)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('LATTE · AMERICANO · POUR OVER', 256, 102);

    // Wooden coffee display shelves on left & right
    ctx.fillStyle = '#a87d54';
    ctx.fillRect(36, 110, 96, 7);
    ctx.fillRect(380, 110, 96, 7);

    return configureTex(c, 1, 1, maxAniso, true);
  }

  /* Subtle water bump / normal-like height pattern */
  function createWaterNormalTexture(maxAniso) {
    const w = 256, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x / w) * Math.PI * 2;
        const v = (y / h) * Math.PI * 2;
        const dx = Math.cos(u * 4 + Math.sin(v * 3)) * 0.45 + Math.cos(u * 7 - v * 5) * 0.25;
        const dy = Math.sin(v * 5 + Math.cos(u * 2)) * 0.45 + Math.sin(u * 3 + v * 8) * 0.25;
        const idx = (y * w + x) * 4;
        data[idx] = Math.floor(128 + dx * 60);
        data[idx + 1] = Math.floor(128 + dy * 60);
        data[idx + 2] = 240;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return configureTex(c, 5, 5, maxAniso, false);
  }

  window.BeiyanApp.Textures = {
    createAll: function (renderer) {
      const maxAniso = renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 4;
      return {
        officeFacade: createFacadeTextures({ isAmenity: false, seed: 42 }, maxAniso),
        officeFacadeAlt: createFacadeTextures({ isAmenity: false, seed: 137 }, maxAniso),
        amenityFacade: createFacadeTextures({ isAmenity: true, seed: 88 }, maxAniso),
        exhibitionFacade: createFacadeTextures({ isExhibition: true, seed: 202 }, maxAniso),
        officeLobby: createLobbyTextures(false, maxAniso),
        amenityLobby: createLobbyTextures(true, maxAniso),
        asphaltArterial: createAsphaltBaseTexture('arterial', maxAniso),
        asphaltStreet: createAsphaltBaseTexture('street', maxAniso),
        asphaltCampusRoad: createAsphaltBaseTexture('campus_road', maxAniso),
        asphaltCampusRing: createAsphaltBaseTexture('campus_ring', maxAniso),
        plaza: createPlazaTexture(maxAniso),
        grass: createGrassTexture(maxAniso),
        wood: createWoodTexture(maxAniso),
        waterNormal: createWaterNormalTexture(maxAniso),
        bookshelf: createBookshelfTexture(maxAniso),
        cafeInterior: createCafeInteriorTexture(maxAniso),
        createBuildingSignTexture,
        createStreetSignTexture,
      };
    },
  };
})();
