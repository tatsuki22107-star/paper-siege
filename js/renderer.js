(function (global) {
  "use strict";

  const { COLORS, CONST, UNIT_MAP, MAPS, MAP_BY_ID } = global.PaperData;

  let canvas = null;
  let ctx = null;
  let bgCanvas = null;
  let paperPattern = null;
  let resizeObserver = null;

  function buildPaperGrainPattern(targetCtx) {
    if (paperPattern) return paperPattern;
    const size = 96;
    const gc = document.createElement("canvas");
    gc.width = size;
    gc.height = size;
    const g = gc.getContext("2d");
    // Fine matte construction-paper fiber grain (subtle warm speckles + tiny 1px fibers)
    let seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (let i = 0; i < 420; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const isLight = rand() > 0.45;
      g.fillStyle = isLight ? "rgba(255, 253, 248, 0.72)" : "rgba(120, 108, 88, 0.42)";
      g.fillRect(x, y, rand() > 0.78 ? 2 : 1, 1);
    }
    for (let i = 0; i < 28; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI;
      const len = 3 + rand() * 5;
      g.strokeStyle = rand() > 0.5 ? "rgba(255, 253, 248, 0.45)" : "rgba(130, 118, 96, 0.25)";
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
    paperPattern = targetCtx.createPattern(gc, "repeat");
    return paperPattern;
  }

  let width = 390;
  let height = 844;
  let dpr = 1;

  const insets = {
    topHud: 50,
    botHud: 50,
    topPlaceReserve: 162, // measured outer HUD + shop-p2 height in 2p
    botPlaceReserve: 162  // measured outer HUD + shop-p1 height
  };
  let layout = null;

  function setInsets(next) {
    if (typeof next.topHud === "number") insets.topHud = next.topHud;
    if (typeof next.botHud === "number") insets.botHud = next.botHud;
    if (typeof next.topPlaceReserve === "number") insets.topPlaceReserve = next.topPlaceReserve;
    if (typeof next.botPlaceReserve === "number") insets.botPlaceReserve = next.botPlaceReserve;
    computeLayout();
  }

  function init(el) {
    canvas = el;
    ctx = canvas.getContext("2d", { alpha: false });
    resize();

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(function () {
        resize();
      });
      resizeObserver.observe(canvas.parentElement || canvas);
    } else {
      window.addEventListener("resize", resize);
    }
  }

  function resize() {
    if (!canvas) return;
    const parent = canvas.parentElement || document.body;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(360, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, CONST.MAX_DPR);

    if (w === width && h === height && nextDpr === dpr && bgCanvas) {
      return;
    }
    width = w;
    height = h;
    dpr = nextDpr;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    computeLayout();
    buildBackgroundCache();
  }

  function computeLayout() {
    const W = width;
    const H = height;
    const topSafe = insets.topHud;
    const botSafe = insets.botHud;
    const riverY = H * 0.5;

    const castleH = Math.max(46, Math.min(58, H * 0.068));
    const castleW = Math.min(W * 0.44, 174);

    // Keep castles comfortably framed away from edge HUD bars
    const p2CastleY = topSafe + castleH * 0.5 + 16;
    const p1CastleY = H - botSafe - castleH * 0.5 - 24;

    // Gold mine button centered cleanly between river and each castle (generous clearance from center pill)
    const p2CastleBot = p2CastleY + castleH * 0.5;
    const p1CastleTop = p1CastleY - castleH * 0.5;
    const mineRadius = Math.max(52, Math.min(72, Math.min(W * 0.185, (riverY - p2CastleBot) * 0.34)));
    const p2MineY = p2CastleBot + (riverY - p2CastleBot) * 0.48;
    const p1MineY = riverY + (p1CastleTop - riverY) * 0.52;

    // Placement grid (3 x 5) strictly outside floating shop panels so back row is NEVER hidden
    const padLeft = Math.max(28, W * 0.075); // space for 前 / 中 / 後 labels
    const padRight = Math.max(14, W * 0.04);
    const gridW = W - padLeft - padRight;
    const cellW = gridW / CONST.GRID_COLS;

    const topClear = Math.max(topSafe + 16, insets.topPlaceReserve + 10);
    const botClear = Math.min(H - botSafe - 16, H - insets.botPlaceReserve - 10);

    const p2AvailBot = riverY - 24;
    const p2AvailH = Math.max(96, p2AvailBot - topClear);
    const p2GridH = Math.max(96, Math.min(182, p2AvailH));
    const p2CellH = p2GridH / CONST.GRID_ROWS;
    const p2GridTop = p2AvailBot - p2GridH;

    const p1AvailTop = riverY + 24;
    const p1AvailH = Math.max(96, botClear - p1AvailTop);
    const p1GridH = Math.max(96, Math.min(182, p1AvailH));
    const p1CellH = p1GridH / CONST.GRID_ROWS;
    const p1GridTop = p1AvailTop;

    layout = {
      width: W,
      height: H,
      riverY,
      castleW,
      castleH,
      p2Castle: { x: W * 0.5, y: p2CastleY, w: castleW, h: castleH },
      p1Castle: { x: W * 0.5, y: p1CastleY, w: castleW, h: castleH },
      mineRadius,
      p2Mine: { x: W * 0.5, y: p2MineY, r: mineRadius },
      p1Mine: { x: W * 0.5, y: p1MineY, r: mineRadius },
      grid: {
        left: padLeft,
        width: gridW,
        cellW,
        p2Top: p2GridTop,
        p2Height: p2GridH,
        p2CellH,
        p1Top: p1GridTop,
        p1Height: p1GridH,
        p1CellH
      }
    };
  }

  function getLayout() {
    if (!layout) computeLayout();
    return layout;
  }

  function getCellCenter(team, row, col) {
    const L = getLayout();
    const g = L.grid;
    if (team === "p1") {
      return {
        x: g.left + (col + 0.5) * g.cellW,
        y: g.p1Top + (row + 0.5) * g.p1CellH,
        w: g.cellW,
        h: g.p1CellH
      };
    }
    const visualRow = CONST.GRID_ROWS - 1 - row;
    return {
      x: g.left + (col + 0.5) * g.cellW,
      y: g.p2Top + (visualRow + 0.5) * g.p2CellH,
      w: g.cellW,
      h: g.p2CellH
    };
  }

  function hitTestGrid(team, px, py) {
    const L = getLayout();
    const g = L.grid;
    if (px < g.left || px > g.left + g.width) return null;
    const col = Math.floor((px - g.left) / g.cellW);
    if (col < 0 || col >= CONST.GRID_COLS) return null;

    if (team === "p1") {
      if (py < g.p1Top || py > g.p1Top + g.p1Height) return null;
      const row = Math.floor((py - g.p1Top) / g.p1CellH);
      if (row < 0 || row >= CONST.GRID_ROWS) return null;
      return { row, col };
    }
    if (py < g.p2Top || py > g.p2Top + g.p2Height) return null;
    const visualRow = Math.floor((py - g.p2Top) / g.p2CellH);
    const row = CONST.GRID_ROWS - 1 - visualRow;
    if (row < 0 || row >= CONST.GRID_ROWS) return null;
    return { row, col };
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function drawPaperHill(c, pathFn, fill, shadowOffsetY) {
    c.save();
    c.translate(0, shadowOffsetY || 3);
    c.fillStyle = "rgba(44, 48, 58, 0.085)";
    pathFn();
    c.fill();
    c.restore();

    c.fillStyle = fill;
    pathFn();
    c.fill();
  }

  function drawTreeCluster(c, trees) {
    // Ground shadow pass first so canopies layer softly like stacked paper circles
    c.fillStyle = "rgba(44, 48, 58, 0.095)";
    for (let i = 0; i < trees.length; i++) {
      const [tx, ty, tr] = trees[i];
      c.beginPath();
      c.arc(tx, ty + 3, tr, 0, Math.PI * 2);
      c.fill();
    }
    // Lower darker canopy layer
    for (let i = 0; i < trees.length; i++) {
      const [tx, ty, tr, col] = trees[i];
      c.fillStyle = col || COLORS.treeDark;
      c.beginPath();
      c.arc(tx, ty, tr, 0, Math.PI * 2);
      c.fill();
      // Subtle top-left paper highlight circle
      c.fillStyle = col === COLORS.treeDark ? COLORS.treeMid : COLORS.treeLight;
      c.beginPath();
      c.arc(tx - tr * 0.22, ty - tr * 0.22, tr * 0.62, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(255, 253, 248, 0.34)";
      c.beginPath();
      c.arc(tx - tr * 0.34, ty - tr * 0.34, tr * 0.28, 0, Math.PI * 2);
      c.fill();
    }
  }

  function buildBackgroundCache() {
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = Math.round(width * dpr);
    bgCanvas.height = Math.round(height * dpr);
    const c = bgCanvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = width;
    const H = height;
    const riverY = H * 0.5;

    // Warm matte construction paper base
    c.fillStyle = COLORS.paperBg;
    c.fillRect(0, 0, W, H);

    // Subtle territory washes (European boardgame linen + Prussian/Terracotta washes)
    const topGrad = c.createLinearGradient(0, 0, 0, riverY);
    topGrad.addColorStop(0, "rgba(232, 200, 196, 0.56)");
    topGrad.addColorStop(0.55, "rgba(232, 200, 196, 0.18)");
    topGrad.addColorStop(1, "rgba(232, 200, 196, 0)");
    c.fillStyle = topGrad;
    c.fillRect(0, 0, W, riverY);

    const botGrad = c.createLinearGradient(0, riverY, 0, H);
    botGrad.addColorStop(0, "rgba(206, 219, 235, 0)");
    botGrad.addColorStop(0.45, "rgba(206, 219, 235, 0.20)");
    botGrad.addColorStop(1, "rgba(206, 219, 235, 0.58)");
    c.fillStyle = botGrad;
    c.fillRect(0, riverY, W, H - riverY);

    // 2-tier organic die-cut hill layers with soft one-sided paper thickness shadows
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, -20);
      c.lineTo(W * 0.44, -20);
      c.bezierCurveTo(W * 0.36, H * 0.14, W * 0.14, H * 0.16, -20, H * 0.30);
      c.closePath();
    }, "#E9DCD2", 3.5);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, -20);
      c.lineTo(W * 0.24, -20);
      c.bezierCurveTo(W * 0.20, H * 0.10, W * 0.08, H * 0.12, -20, H * 0.18);
      c.closePath();
    }, "#F1E5DC", 3.0);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, -20);
      c.lineTo(W * 0.62, -20);
      c.bezierCurveTo(W * 0.74, H * 0.14, W * 0.88, H * 0.20, W + 20, H * 0.34);
      c.closePath();
    }, "#E6D9CE", 3.5);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, H + 20);
      c.lineTo(W * 0.56, H + 20);
      c.bezierCurveTo(W * 0.66, H * 0.86, W * 0.86, H * 0.82, W + 20, H * 0.70);
      c.closePath();
    }, "#DAE1E9", 3.5);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, H + 20);
      c.lineTo(W * 0.76, H + 20);
      c.bezierCurveTo(W * 0.82, H * 0.90, W * 0.92, H * 0.88, W + 20, H * 0.82);
      c.closePath();
    }, "#E5EBF1", 3.0);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, H + 20);
      c.lineTo(W * 0.36, H + 20);
      c.bezierCurveTo(W * 0.26, H * 0.88, W * 0.12, H * 0.80, -20, H * 0.68);
      c.closePath();
    }, "#DEE4EB", 3.5);

    // Subtle mid-field paper terrace bands near the river
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, riverY - 62);
      c.bezierCurveTo(W * 0.28, riverY - 46, W * 0.70, riverY - 78, W + 20, riverY - 54);
      c.lineTo(W + 20, riverY + 12);
      c.lineTo(-20, riverY + 12);
      c.closePath();
    }, "rgba(249, 245, 236, 0.38)", 2.0);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, riverY + 62);
      c.bezierCurveTo(W * 0.32, riverY + 76, W * 0.72, riverY + 48, W + 20, riverY + 58);
      c.lineTo(W + 20, riverY - 10);
      c.lineTo(-20, riverY - 10);
      c.closePath();
    }, "rgba(249, 245, 236, 0.36)", -1.5);

    // Gentle meandering recessed river (shore bevel + inner bank shadow + layered water)
    function riverPath(offsetY) {
      const oy = offsetY || 0;
      c.beginPath();
      c.moveTo(-20, riverY + oy);
      c.bezierCurveTo(W * 0.28, riverY - 12 + oy, W * 0.72, riverY + 12 + oy, W + 20, riverY + oy);
    }

    c.lineCap = "round";
    // Outer soft grassy/sand bank lip
    riverPath(0);
    c.strokeStyle = COLORS.riverEdge;
    c.lineWidth = 34;
    c.stroke();

    // Recessed inner bank shadow (makes water feel one paper sheet lower)
    riverPath(2);
    c.strokeStyle = COLORS.riverShadow;
    c.lineWidth = 24;
    c.stroke();

    // Main water sheet
    riverPath(0);
    c.strokeStyle = COLORS.river;
    c.lineWidth = 21;
    c.stroke();

    // Bright center water ribbon
    riverPath(-1);
    c.strokeStyle = COLORS.riverLight;
    c.lineWidth = 10;
    c.stroke();

    // Layered papercraft forest clusters tucked cleanly into corners & riverbanks
    drawTreeCluster(c, [
      [W * 0.05, H * 0.14, 15, COLORS.treeDark],
      [W * 0.11, H * 0.17, 11, COLORS.treeMid],
      [W * 0.04, H * 0.20, 9, COLORS.treeLight]
    ]);
    drawTreeCluster(c, [
      [W * 0.95, H * 0.15, 16, COLORS.treeDark],
      [W * 0.89, H * 0.18, 10, COLORS.treeMid],
      [W * 0.96, H * 0.22, 9.5, COLORS.treeLight]
    ]);
    drawTreeCluster(c, [
      [W * 0.04, H * 0.42, 11, COLORS.treeDark],
      [W * 0.09, H * 0.435, 7.5, COLORS.treeMid]
    ]);
    drawTreeCluster(c, [
      [W * 0.96, H * 0.425, 12, COLORS.treeDark],
      [W * 0.91, H * 0.44, 8, COLORS.treeMid]
    ]);
    drawTreeCluster(c, [
      [W * 0.04, H * 0.58, 11.5, COLORS.treeDark],
      [W * 0.09, H * 0.565, 8, COLORS.treeMid]
    ]);
    drawTreeCluster(c, [
      [W * 0.96, H * 0.575, 11, COLORS.treeDark],
      [W * 0.91, H * 0.56, 7.5, COLORS.treeMid]
    ]);
    drawTreeCluster(c, [
      [W * 0.05, H * 0.82, 15, COLORS.treeDark],
      [W * 0.11, H * 0.79, 10.5, COLORS.treeMid],
      [W * 0.04, H * 0.75, 9, COLORS.treeLight]
    ]);
    drawTreeCluster(c, [
      [W * 0.95, H * 0.81, 16, COLORS.treeDark],
      [W * 0.89, H * 0.78, 11, COLORS.treeMid],
      [W * 0.96, H * 0.74, 9, COLORS.treeLight]
    ]);

    // Overlay ultra-subtle construction paper fiber grain across the entire battlefield
    const pat = buildPaperGrainPattern(c);
    if (pat) {
      c.save();
      c.globalAlpha = 0.045;
      c.fillStyle = pat;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  }

  function getRiverYAt(L, xRatio) {
    return L.riverY + Math.sin((xRatio - 0.5) * Math.PI * 1.15) * 4.5;
  }

  function getMapDef(mapId) {
    return MAP_BY_ID[mapId] || MAPS[0];
  }

  function drawRiverFlow(c, L, time) {
    // Gentle white/pale-blue current streaks slowly drifting across the river
    c.save();
    c.lineCap = "round";
    const streaks = 7;
    for (let i = 0; i < streaks; i++) {
      const speed = 18 + (i % 3) * 6;
      const offset = ((time * speed + i * (L.width / streaks)) % (L.width + 64)) - 32;
      const laneY = (i % 2 === 0 ? -4.2 : 4.2);
      const y = getRiverYAt(L, Math.max(0, Math.min(1, offset / L.width))) + laneY;
      const len = 18 + (i % 3) * 8;
      c.strokeStyle = i % 2 === 0 ? "rgba(255, 255, 255, 0.52)" : "rgba(182, 206, 222, 0.45)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(offset, y);
      c.lineTo(offset + len, y);
      c.stroke();
    }
    c.restore();
  }

  function drawBridges(c, L, state) {
    const map = getMapDef(state.mapId);
    const bh = 42;
    for (let i = 0; i < map.bridges.length; i++) {
      const b = map.bridges[i];
      const bx = L.width * b.xRatio;
      const by = getRiverYAt(L, b.xRatio);
      const bw = b.width;
      const left = bx - bw * 0.5;
      const top = by - bh * 0.5;

      // Cast shadow onto water below
      c.fillStyle = "rgba(44, 62, 78, 0.16)";
      roundRectPath(c, left + 1, top + 5.5, bw - 2, bh - 2, 7);
      c.fill();

      // Bridge abutment paper edge (slightly darker wooden under-lip)
      c.fillStyle = COLORS.bridgeDark;
      roundRectPath(c, left, top + 2, bw, bh, 7);
      c.fill();

      // Main warm wooden deck
      c.fillStyle = COLORS.bridge;
      roundRectPath(c, left, top, bw, bh - 2, 7);
      c.fill();

      // Subtle horizontal plank seam lines
      c.strokeStyle = "rgba(154, 126, 90, 0.28)";
      c.lineWidth = 1.1;
      for (let py = top + 7; py < top + bh - 6; py += 6.5) {
        c.beginPath();
        c.moveTo(left + 5, py);
        c.lineTo(left + bw - 5, py);
        c.stroke();
      }

      // Soft paper edge highlight across top bank entry
      c.fillStyle = "rgba(255, 253, 248, 0.36)";
      roundRectPath(c, left + 5, top + 2, bw - 10, 3.5, 1.8);
      c.fill();

      // Wooden handrails on both sides + crisp post caps (zero black strokes)
      for (const rx of [left + 1.5, left + bw - 5.5]) {
        c.fillStyle = COLORS.bridgeRail;
        roundRectPath(c, rx, top + 2, 4.0, bh - 6, 2);
        c.fill();
        // Rail posts
        c.fillStyle = COLORS.paperWhite;
        for (const py of [top + 5, by - 1, top + bh - 9]) {
          c.beginPath();
          c.arc(rx + 2, py, 1.6, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  function drawBridgeFlags(c, L, state) {
    if (!state.bridgeFlags || state.bridgeFlags.length === 0) return;
    if (state.phase === "title" || state.phase === "tap" || state.phase === "tap_countdown") return;
    // Keep center bridge visually clean while the "ならべて OK" pill sits over it in single/three maps
    const isPlace = state.phase === "place" || state.phase === "countdown";

    for (let i = 0; i < state.bridgeFlags.length; i++) {
      const fl = state.bridgeFlags[i];
      const bx = L.width * fl.xRatio;
      const by = getRiverYAt(L, fl.xRatio);
      // Center the flag puck right on the bridge (shift slightly only in 2P place where split pills occupy center)
      const isCenter2pPlace = isPlace && state.mode === "2p" && Math.abs(fl.xRatio - 0.5) < 0.08;
      const fx = isCenter2pPlace ? (bx + fl.width * 0.5 + 22) : bx;
      const fy = isCenter2pPlace ? by : (by - 2);

      const prog = Math.max(-1, Math.min(1, fl.progress || 0));
      const absP = Math.abs(prog);
      const isBlue = prog > 0.05;
      const ringCol = fl.owner === "p1" ? COLORS.blue.main
        : fl.owner === "p2" ? COLORS.red.main
        : isBlue ? COLORS.blue.main : COLORS.red.main;

      c.save();
      c.translate(fx, fy);
      const pop = Math.max(0.75, Math.min(1.5, fl.popScale || 1));
      c.scale(pop, pop);

      // Base capture zone aura during battle
      if (state.phase === "battle") {
        c.fillStyle = fl.owner === "p1" ? "rgba(47, 94, 158, 0.13)"
          : fl.owner === "p2" ? "rgba(194, 75, 69, 0.13)"
          : "rgba(216, 159, 34, 0.09)";
        c.beginPath();
        c.arc(0, 0, Math.min(38, fl.width * 0.62), 0, Math.PI * 2);
        c.fill();
      }

      // Thick-paper puck base
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.arc(0, 1.5, 11.5, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = COLORS.paperWhite;
      c.beginPath();
      c.arc(0, 0, 11.5, 0, Math.PI * 2);
      c.fill();

      // Ring progress gauge
      c.strokeStyle = "rgba(36, 41, 51, 0.12)";
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(0, 0, 9.2, 0, Math.PI * 2);
      c.stroke();

      if (absP > 0.02) {
        c.strokeStyle = ringCol;
        c.lineWidth = 2.8;
        c.lineCap = "round";
        c.beginPath();
        c.arc(0, 0, 9.2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * absP);
        c.stroke();
      }

      // Mini pennant flag icon (no black pole)
      c.strokeStyle = "#A99375";
      c.lineWidth = 1.8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-2.5, 5);
      c.lineTo(-2.5, -5.0);
      c.stroke();

      const wave = fl.owner ? Math.sin(state.time * 6) * 0.9 : 0;
      c.fillStyle = fl.owner === "p1" ? COLORS.blue.main
        : fl.owner === "p2" ? COLORS.red.main
        : COLORS.gold;
      c.beginPath();
      c.moveTo(-2, -4.5);
      c.lineTo(5.5, -2.2 + wave);
      c.lineTo(-2, 0.5);
      c.closePath();
      c.fill();

      // Tiny bonus tag cleanly inside bridge area during place phase
      if (isPlace) {
        c.font = "800 8.5px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "top";
        c.fillStyle = COLORS.goldDark;
        c.fillText("+" + fl.flagBonus + "G", 0, 10.5);
      }

      c.restore();
    }
  }

  function drawRouteLines(c, L, state, team, playerState, isHiddenOpponent) {
    if (isHiddenOpponent || state.gridAlpha <= 0.05) return;
    const map = getMapDef(state.mapId);
    const bridges = map.bridges.map(function (b) {
      return { x: L.width * b.xRatio, y: getRiverYAt(L, b.xRatio), w: b.width };
    });
    const enemyCastle = team === "p1" ? L.p2Castle : L.p1Castle;
    const castleEdgeY = enemyCastle.y + (team === "p1" ? enemyCastle.h * 0.45 : -enemyCastle.h * 0.45);
    const strokeCol = team === "p1" ? "rgba(47, 94, 158, 0.30)" : "rgba(194, 75, 69, 0.30)";
    const dragonCol = team === "p1" ? "rgba(47, 94, 158, 0.44)" : "rgba(194, 75, 69, 0.44)";

    let drawnAny = false;
    c.save();
    c.globalAlpha = state.gridAlpha;
    c.lineCap = "round";
    c.lineJoin = "round";

    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let col = 0; col < CONST.GRID_COLS; col++) {
        const slot = playerState.grid[r] && playerState.grid[r][col];
        if (!slot) continue;
        drawnAny = true;
        const cell = getCellCenter(team, r, col);
        const isDragon = slot.type === "dragon";
        drawSingleRoute(c, cell.x, cell.y, enemyCastle.x, castleEdgeY, bridges, isDragon, isDragon ? dragonCol : strokeCol);
      }
    }

    // If nothing placed yet, preview route for selected unit from recommended row center
    if (!drawnAny && !playerState.ready) {
      const sel = UNIT_MAP[playerState.selectedUnit];
      if (sel) {
        const pr = sel.preferRow != null ? sel.preferRow : 0;
        const cell = getCellCenter(team, pr, 2);
        const isDragon = sel.id === "dragon";
        drawSingleRoute(c, cell.x, cell.y, enemyCastle.x, castleEdgeY, bridges, isDragon, isDragon ? dragonCol : strokeCol);
      }
    }

    c.restore();
  }

  function drawSingleRoute(c, sx, sy, tx, ty, bridges, isFlying, color) {
    c.strokeStyle = color;
    c.lineWidth = isFlying ? 2.0 : 1.5;
    c.setLineDash(isFlying ? [6, 5] : [3.5, 5]);
    c.beginPath();
    if (isFlying) {
      c.moveTo(sx, sy);
      c.quadraticCurveTo((sx + tx) * 0.5 + (sx < tx ? -18 : 18), (sy + ty) * 0.5, tx, ty);
    } else {
      let best = bridges[0];
      let bestD = Infinity;
      for (let i = 0; i < bridges.length; i++) {
        const d = Math.abs(sx - bridges[i].x);
        if (d < bestD) {
          bestD = d;
          best = bridges[i];
        }
      }
      c.moveTo(sx, sy);
      c.lineTo(best.x, best.y);
      c.lineTo(tx, ty);
    }
    c.stroke();
    c.setLineDash([]);
  }

  function drawSynergyLinks(c, team, synData, alpha, time) {
    if (!synData || !synData.links || synData.links.length === 0 || alpha <= 0.05) return;
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

    c.save();
    c.globalAlpha = alpha * pulse;
    c.lineCap = "round";

    for (let i = 0; i < synData.links.length; i++) {
      const lk = synData.links[i];
      const a = getCellCenter(team, lk.r1, lk.c1);
      const b = getCellCenter(team, lk.r2, lk.c2);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;

      if (lk.kind === "shieldWall") {
        // Solid crisp glow line + small shield diamond
        c.strokeStyle = "#FFFFFF";
        c.lineWidth = 4.6;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();

        c.strokeStyle = pal.main;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();

        c.fillStyle = pal.main;
        c.strokeStyle = "#FFFFFF";
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(mx, my - 5.2);
        c.lineTo(mx + 4.4, my);
        c.lineTo(mx, my + 5.2);
        c.lineTo(mx - 4.4, my);
        c.closePath();
        c.fill();
        c.stroke();
      } else if (lk.kind === "cavCharge") {
        // Warm gold speed link between adjacent cavalry
        c.strokeStyle = "#FFFFFF";
        c.lineWidth = 4.4;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();

        c.strokeStyle = COLORS.goldDark;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();

        c.fillStyle = COLORS.gold;
        c.strokeStyle = "#FFFFFF";
        c.lineWidth = 1.3;
        c.beginPath();
        c.arc(mx, my, 4.2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      } else if (lk.kind === "supportFire") {
        // Clean vertical dashed tether from ranged backline to melee frontline
        c.strokeStyle = pal.main;
        c.lineWidth = 2.0;
        c.setLineDash([3, 3.5]);
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
        c.setLineDash([]);

        c.fillStyle = "#FFFFFF";
        c.strokeStyle = pal.main;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(mx, my, 3.6, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }

    c.restore();
  }

  function drawSynergyPulses(c, state) {
    if (!state.synergyPulses || state.synergyPulses.length === 0) return;
    for (let i = 0; i < state.synergyPulses.length; i++) {
      const sp = state.synergyPulses[i];
      const p = Math.max(0, Math.min(1, sp.age / sp.maxAge));
      const a = getCellCenter(sp.team, sp.r1, sp.c1);
      const b = getCellCenter(sp.team, sp.r2, sp.c2);
      const ease = 1 - Math.pow(1 - p, 2);
      const px = a.x + (b.x - a.x) * ease;
      const py = a.y + (b.y - a.y) * ease;
      const col = sp.kind === "cavCharge" ? COLORS.gold : (sp.team === "p1" ? COLORS.blue.main : COLORS.red.main);
      c.save();
      c.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8));
      c.fillStyle = "#FFFFFF";
      c.strokeStyle = col;
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(px, py, 5.2 * (1 - p * 0.25), 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }
  }

  // ===== Flat Pictogram Castle (crenellated wall + twin triangular-roof towers + arch gate + waving flag) =====
  function drawCastle(c, rect, team, hpRatio, hitFlash, pulseScale, time) {
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const clamped = Math.max(0, Math.min(1, hpRatio));
    const w = rect.w;
    const h = rect.h;
    const x = rect.x;
    const y = rect.y;
    const flash = hitFlash > 0;

    const wallCol = flash ? "#FFFFFF" : pal.main;
    const wallDark = flash ? "#FFFFFF" : pal.dark;
    const cream = flash ? "#FFFFFF" : COLORS.paperWhite;

    c.save();
    c.translate(x, y);
    c.scale(pulseScale, pulseScale);

    // Base shadow
    c.fillStyle = COLORS.shadowStrong;
    roundRectPath(c, -w * 0.48, h * 0.30, w * 0.96, 12, 6);
    c.fill();

    // Central keep wall (battlements along top)
    const wallW = w * 0.62;
    const wallTop = -h * 0.16;
    const wallH = h * 0.54;
    c.fillStyle = wallCol;
    roundRectPath(c, -wallW * 0.5, wallTop, wallW, wallH, 6);
    c.fill();
    // Bottom depth band
    c.fillStyle = wallDark;
    roundRectPath(c, -wallW * 0.5, wallTop + wallH - 9, wallW, 9, 4);
    c.fill();

    // Crenellations (battlements)
    const merlonCount = 5;
    const mw = wallW / (merlonCount * 2 - 1);
    c.fillStyle = wallCol;
    for (let i = 0; i < merlonCount; i++) {
      const mx = -wallW * 0.5 + i * mw * 2;
      roundRectPath(c, mx, wallTop - 7, mw * 1.04, 10, 2.5);
      c.fill();
    }

      // Center white arch gate (soft slate-navy, no harsh black)
      const gw = 22;
      const gh = 20;
      const gy = wallTop + wallH - gh;
      c.fillStyle = flash ? "#FFFFFF" : wallDark;
      c.beginPath();
      c.moveTo(-gw * 0.5, wallTop + wallH);
      c.lineTo(-gw * 0.5, gy + gw * 0.5);
      c.arc(0, gy + gw * 0.5, gw * 0.5, Math.PI, 0);
      c.lineTo(gw * 0.5, wallTop + wallH);
      c.closePath();
      c.fill();
      // Inner arch warm shadow
      c.fillStyle = flash ? "#FFFFFF" : "rgba(44, 48, 58, 0.25)";
      c.beginPath();
      c.moveTo(-gw * 0.34, wallTop + wallH);
      c.lineTo(-gw * 0.34, gy + gw * 0.52);
      c.arc(0, gy + gw * 0.52, gw * 0.34, Math.PI, 0);
      c.lineTo(gw * 0.34, wallTop + wallH);
      c.closePath();
      c.fill();

    // Left & Right Towers with triangular roofs
    const tw = 28;
    const th = h * 0.72;
    const tOffset = wallW * 0.5 + tw * 0.28;
    for (const s of [-1, 1]) {
      const tx = s * tOffset;
      const ty = wallTop + wallH - th;
      c.fillStyle = cream;
      c.strokeStyle = wallDark;
      c.lineWidth = 1.6;
      roundRectPath(c, tx - tw * 0.5, ty, tw, th, 4);
      c.fill();
      c.stroke();

      // Tower slit window
      c.fillStyle = wallDark;
      roundRectPath(c, tx - 2.2, ty + 11, 4.4, 9, 2);
      c.fill();

      // Triangular pitched roof
      c.fillStyle = wallCol;
      c.beginPath();
      c.moveTo(tx - tw * 0.68, ty + 2);
      c.lineTo(tx, ty - 14);
      c.lineTo(tx + tw * 0.68, ty + 2);
      c.closePath();
      c.fill();
      c.strokeStyle = wallDark;
      c.lineWidth = 1.3;
      c.stroke();
    }

    // Center flag pole + waving flag (drops smoothly as HP falls, no black lines)
    const poleX = 0;
    const poleBaseY = wallTop - 6;
    const poleH = 22;
    c.strokeStyle = flash ? "#FFFFFF" : "#C7B299";
    c.lineWidth = 2.4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(poleX, poleBaseY);
    c.lineTo(poleX, poleBaseY - poleH);
    c.stroke();

    const flagDrop = (1 - clamped) * 14;
    const flagY = poleBaseY - poleH + 1 + flagDrop;
    const wave = Math.sin(time * 4.6 + (team === "p1" ? 0 : 1.7)) * 2.1 +
                 Math.sin(time * 8.4 + (team === "p1" ? 0.8 : 2.5)) * 0.85;
    const droop = clamped <= 0.5 ? 2.8 : 0;
    c.fillStyle = wallCol;
    c.beginPath();
    c.moveTo(poleX, flagY);
    c.quadraticCurveTo(poleX + 9, flagY - 1 + wave + droop * 0.4, poleX + 18, flagY + 3 + wave * 0.65 + droop);
    c.lineTo(poleX, flagY + 9);
    c.closePath();
    c.fill();
    // Tiny gold finial dot
    c.fillStyle = flash ? "#FFFFFF" : COLORS.gold;
    c.beginPath();
    c.arc(poleX, poleBaseY - poleH - 1, 2.1, 0, Math.PI * 2);
    c.fill();

    // Wall cracks when damaged (softened to dark team hue, no black)
    if (!flash && clamped < 0.72) {
      c.strokeStyle = wallDark;
      c.lineWidth = 2.0;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(-26, wallTop + 4);
      c.lineTo(-22, wallTop + 12);
      c.lineTo(-27, wallTop + 19);
      c.stroke();
    }
    if (!flash && clamped < 0.42) {
      c.beginPath();
      c.moveTo(25, wallTop + 3);
      c.lineTo(20, wallTop + 13);
      c.lineTo(26, wallTop + 21);
      c.lineTo(21, wallTop + 27);
      c.stroke();
    }

    // Duplicate HP bar under castle removed in v7 (HUD bars already show exact HP)

    c.restore();
  }

  // ===== Tactile 3D-thickness Gold Tap Button =====
  function drawMineNode(c, node, team, playerState, timerRatio, isRotated, time, showHandHint) {
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const comeback = playerState.castleHp <= CONST.COMEBACK_HP;
    const r = node.r;
    const scale = Math.max(0.84, Math.min(1.22, playerState.mineScale || 1));
    const pressDepth = Math.max(0, (1 - scale) * 32); // visually sinks when pressed

    c.save();
    c.translate(node.x, node.y);

    if (comeback) {
      const pulse = 1 + Math.sin(time * 6) * 0.05;
      c.fillStyle = "rgba(240, 140, 46, 0.18)";
      c.beginPath();
      c.arc(0, 0, r * 1.24 * pulse, 0, Math.PI * 2);
      c.fill();
    }

    // Outer timer ring
    const ringR = r + 13;
    c.strokeStyle = "rgba(36, 41, 51, 0.10)";
    c.lineWidth = 7.5;
    c.lineCap = "round";
    c.beginPath();
    c.arc(0, 0, ringR, 0, Math.PI * 2);
    c.stroke();

    const clamped = Math.max(0, Math.min(1, timerRatio));
    if (clamped > 0.001) {
      const startA = isRotated ? Math.PI * 0.5 : -Math.PI * 0.5;
      c.strokeStyle = comeback ? COLORS.comeback : pal.main;
      c.lineWidth = 7.5;
      c.beginPath();
      c.arc(0, 0, ringR, startA, startA + Math.PI * 2 * clamped);
      c.stroke();
    }

    // Ground soft shadow
    c.fillStyle = COLORS.shadowStrong;
    c.beginPath();
    c.ellipse(0, 12, r * 0.94, r * 0.88, 0, 0, Math.PI * 2);
    c.fill();

    // Thick bottom lip (stationary base -> top cap depresses into it)
    c.fillStyle = comeback ? COLORS.comebackDark : COLORS.goldDeep;
    c.beginPath();
    c.arc(0, 9, r * 0.92, 0, Math.PI * 2);
    c.fill();

    // Top button cap
    const capY = pressDepth;
    c.save();
    c.translate(0, capY);
    c.scale(0.96 + (scale - 1) * 0.45, 0.96 + (scale - 1) * 0.45);

    c.fillStyle = COLORS.paperWhite;
    c.beginPath();
    c.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = comeback ? COLORS.comeback : COLORS.gold;
    c.beginPath();
    c.arc(0, 0, r * 0.83, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = "rgba(255, 255, 255, 0.52)";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, r * 0.67, -Math.PI * 0.85, -Math.PI * 0.12);
    c.stroke();

    if (isRotated) c.rotate(Math.PI);

    // Mini coin icon above text
    c.fillStyle = "#FFF8D6";
    c.strokeStyle = comeback ? COLORS.comebackDark : COLORS.goldDark;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, -r * 0.36, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = comeback ? COLORS.comebackDark : COLORS.goldDark;
    c.font = "900 10px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("G", 0, -r * 0.35);

    // Clear action label: 連打！
    c.fillStyle = COLORS.paperWhite;
    c.font = "900 " + Math.round(r * 0.34) + "px 'Hiragino Maru Gothic ProN', system-ui, sans-serif";
    c.fillText("連打！", 0, 2);

    // Clear income label: +3G / タップ
    c.fillStyle = comeback ? "#6B2D00" : "#5E4306";
    c.font = "800 11px system-ui, sans-serif";
    c.fillText("+" + playerState.tapIncome + "G / タップ", 0, r * 0.41);

    if (comeback) {
      c.fillStyle = COLORS.paperWhite;
      c.font = "900 10px system-ui, sans-serif";
      c.fillText("ぎゃくてん ×1.3", 0, -r * 0.62);
    }

    c.restore();

    // Layered emblem coin button: clean die-cut paper look without harsh black TAP badge
    if (showHandHint) {
      const rippleP = (time * 1.45) % 1;
      c.save();
      c.strokeStyle = "rgba(216, 159, 34, " + ((1 - rippleP) * 0.48) + ")";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, r * (1.02 + rippleP * 0.28), 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    c.restore();
  }

  function drawStar(c, rOuter, rInner, points) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (Math.PI * i) / points - Math.PI * 0.5;
      const r = i % 2 === 0 ? rOuter : rInner;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
  }

  function drawBonusRing(c, bonus, time) {
    if (!bonus || !bonus.active) return;
    const pulse = 1 + Math.sin(time * 9) * 0.08;
    const r = bonus.r;
    const lifeRatio = Math.max(0, Math.min(1, bonus.ttl / bonus.maxTtl));

    c.save();
    c.translate(bonus.x, bonus.y);
    c.scale(pulse * bonus.spawnScale, pulse * bonus.spawnScale);

    // Radiating bonus ripple
    const wave = (time * 1.4) % 1;
    c.strokeStyle = "rgba(216, 159, 34, " + (1 - wave) * 0.55 + ")";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, r * (1.0 + wave * 0.75), 0, Math.PI * 2);
    c.stroke();

    c.fillStyle = COLORS.shadowStrong;
    c.beginPath();
    c.arc(0, 4, r, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = COLORS.paperWhite;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = COLORS.gold;
    c.beginPath();
    c.arc(0, 0, r * 0.80, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = COLORS.goldDark;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 0, r * 0.92, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lifeRatio);
    c.stroke();

    c.save();
    if (bonus.team === "p2" && bonus.rotated) c.rotate(Math.PI);

    // Crisp sparkle star on top-right
    c.save();
    c.translate(r * 0.65, -r * 0.62);
    c.rotate(time * 2.5);
    c.fillStyle = "#FFFFFF";
    c.strokeStyle = COLORS.goldDark;
    c.lineWidth = 1.2;
    drawStar(c, 8, 3.2, 4);
    c.fill();
    c.stroke();
    c.restore();

    c.fillStyle = "#FFFFFF";
    c.font = "900 11px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("+" + bonus.value, 0, 1);

    // "ボーナス！" tag below
    c.fillStyle = COLORS.goldDark;
    c.font = "900 9px system-ui, sans-serif";
    c.fillText("ボーナス！", 0, r + 9);
    c.restore();

    c.restore();
  }

  function drawPlacementGrid(c, team, playerState, alpha, time, isHiddenOpponent) {
    if (alpha <= 0.01) return;
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const g = getLayout().grid;
    const selectedDef = UNIT_MAP[playerState.selectedUnit];
    const canAfford = selectedDef && playerState.gold >= selectedDef.cost && !playerState.ready;
    const blink = 0.5 + 0.5 * Math.sin(time * 4.5);

    c.save();
    c.globalAlpha = alpha;

    // Row labels (前 / 中 / 後) along left side
    const rowLabels = ["前", "中", "後"];
    c.font = "800 10px 'Hiragino Maru Gothic ProN', system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      const cell0 = getCellCenter(team, r, 0);
      const isPref = !isHiddenOpponent && canAfford && selectedDef.preferRow === r;
      c.fillStyle = isPref ? pal.main : COLORS.textMuted;
      c.save();
      c.translate(g.left - 12, cell0.y);
      if (team === "p2" && isHiddenOpponent === false) c.rotate(Math.PI);
      c.fillText(rowLabels[r], 0, 0);
      c.restore();
    }

    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let col = 0; col < CONST.GRID_COLS; col++) {
        const cell = getCellCenter(team, r, col);
        const pad = 3.5;
        const x = cell.x - cell.w * 0.5 + pad;
        const y = cell.y - cell.h * 0.5 + pad;
        const w = cell.w - pad * 2;
        const h = cell.h - pad * 2;

        const slot = playerState.grid[r] && playerState.grid[r][col];
        const isPref = !slot && !isHiddenOpponent && canAfford && selectedDef.preferRow === r;

        c.save();
        if (slot) {
          c.fillStyle = isHiddenOpponent ? "rgba(36, 41, 51, 0.06)" : pal.soft;
          c.strokeStyle = isHiddenOpponent ? "rgba(36, 41, 51, 0.16)" : pal.main;
          c.lineWidth = 1.6;
          roundRectPath(c, x, y, w, h, 10);
          c.fill();
          c.stroke();
        } else if (!isHiddenOpponent && canAfford) {
          // Gently pulsing dashed target indicator for valid empty cells
          const baseOp = isPref ? 0.24 + blink * 0.18 : 0.07 + blink * 0.09;
          c.fillStyle = team === "p1"
            ? "rgba(47, 94, 158, " + (baseOp * 0.48) + ")"
            : "rgba(194, 75, 69, " + (baseOp * 0.48) + ")";
          c.strokeStyle = team === "p1"
            ? "rgba(47, 94, 158, " + (isPref ? 0.65 : 0.28) + ")"
            : "rgba(194, 75, 69, " + (isPref ? 0.65 : 0.28) + ")";
          c.lineWidth = isPref ? 1.8 : 1.2;
          c.setLineDash([4, 3]);
          roundRectPath(c, x, y, w, h, 10);
          c.fill();
          c.stroke();
          c.setLineDash([]);
        } else {
          c.fillStyle = "rgba(249, 245, 236, 0.54)";
          c.strokeStyle = "rgba(44, 48, 57, 0.10)";
          c.lineWidth = 1;
          roundRectPath(c, x, y, w, h, 10);
          c.fill();
          c.stroke();
        }
        c.restore();

        if (!slot) continue;

        if (isHiddenOpponent) {
          // Face-down "?" card so neither side can counter-pick during placement
          const bounce = slot.bounce != null ? slot.bounce : 1;
          c.save();
          c.translate(cell.x, cell.y);
          c.scale(bounce, bounce);
          c.fillStyle = pal.main;
          roundRectPath(c, -15, -15, 30, 30, 8);
          c.fill();
          c.fillStyle = "#FFFFFF";
          c.font = "900 17px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("?", 0, 1);
          c.restore();
        } else {
          const bounce = slot.bounce != null ? slot.bounce : 1;
          drawSquadPreview(c, cell.x, cell.y, slot, team, bounce, time, h);

          // Tiny × recall badge in corner (if not ready-locked)
          if (!playerState.ready) {
            const bx = x + w - 8;
            const by = y + 8;
            c.fillStyle = "#FFFFFF";
            c.strokeStyle = "rgba(36, 41, 51, 0.24)";
            c.lineWidth = 1.2;
            c.beginPath();
            c.arc(bx, by, 6.2, 0, Math.PI * 2);
            c.fill();
            c.stroke();
            c.strokeStyle = COLORS.textMuted;
            c.lineWidth = 1.5;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(bx - 2.3, by - 2.3);
            c.lineTo(bx + 2.3, by + 2.3);
            c.moveTo(bx + 2.3, by - 2.3);
            c.lineTo(bx - 2.3, by + 2.3);
            c.stroke();
          }
        }
      }
    }

    c.restore();
  }

  function getSquadOffsets(count) {
    if (count === 1) return [{ x: 0, y: 0 }];
    if (count === 2) return [{ x: -14.5, y: 0 }, { x: 14.5, y: 0 }];
    if (count === 3) return [{ x: 0, y: -12.5 }, { x: -14.5, y: 10.0 }, { x: 14.5, y: 10.0 }];
    return [{ x: -12.5, y: -10.5 }, { x: 12.5, y: -10.5 }, { x: -12.5, y: 10.5 }, { x: 12.5, y: 10.5 }];
  }

  function drawSquadPreview(c, cx, cy, slot, team, bounce, time, cellH) {
    const unitDef = UNIT_MAP[slot.type];
    if (!unitDef) return;
    const count = slot.survivor && slot.count ? slot.count : unitDef.squadSize;
    const offsets = getSquadOffsets(count);
    const dir = team === "p1" ? -1 : 1;
    // Dynamically fit preview tokens cleanly inside shorter cells on compact phones (e.g. 375×667)
    const fit = cellH ? Math.min(1, Math.max(0.58, cellH / 52)) : 1;

    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const oy = (team === "p1" ? o.y : -o.y) * fit;
      drawUnitShape(c, {
        type: unitDef.id,
        team,
        x: cx + o.x * (fit < 0.9 ? Math.max(0.88, fit * 1.18) : 1),
        y: cy + oy,
        dir,
        scale: bounce * fit,
        walkPhase: time * 2.0 + i * 1.1,
        flash: 0,
        armRecoil: 0,
        chargeRatio: 0,
        hpRatio: slot.survivor ? (slot.hpRatio || 1) : 1,
        isPreview: true,
        previewCount: count
      });
    }

    if (slot.survivor) {
      c.fillStyle = COLORS.ready;
      c.beginPath();
      c.arc(cx - 21 * Math.max(0.85, fit), cy + (team === "p1" ? -19 : 19) * fit, 3.4 * Math.max(0.82, fit), 0, Math.PI * 2);
      c.fill();
    }
  }

  // ===== v10 Extruded Boardgame Tokens (6 distinct silhouettes + brass-rimmed dragon wing medallion) =====
  function traceRoundedPoly(c, pts, r) {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const dx1 = prev[0] - curr[0];
      const dy1 = prev[1] - curr[1];
      const dx2 = next[0] - curr[0];
      const dy2 = next[1] - curr[1];
      const len1 = Math.hypot(dx1, dy1) || 1;
      const len2 = Math.hypot(dx2, dy2) || 1;
      const rr = Math.min(r, len1 * 0.42, len2 * 0.42);
      const p1x = curr[0] + (dx1 / len1) * rr;
      const p1y = curr[1] + (dy1 / len1) * rr;
      const p2x = curr[0] + (dx2 / len2) * rr;
      const p2y = curr[1] + (dy2 / len2) * rr;
      if (i === 0) c.moveTo(p1x, p1y);
      else c.lineTo(p1x, p1y);
      c.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
    }
    c.closePath();
  }

  function traceTokenShape(c, type, r, dir) {
    const f = dir || -1;
    switch (type) {
      case "infantry":
        c.beginPath();
        c.arc(0, 0, r * 0.96, 0, Math.PI * 2);
        break;

      case "shield": {
        const s = r * 1.02;
        c.beginPath();
        c.moveTo(-s * 0.88, -s * 0.72);
        c.quadraticCurveTo(0, -s * 1.02, s * 0.88, -s * 0.72);
        c.lineTo(s * 0.84, s * 0.08);
        c.quadraticCurveTo(s * 0.72, s * 0.76, 0, s * 1.04);
        c.quadraticCurveTo(-s * 0.72, s * 0.76, -s * 0.84, s * 0.08);
        c.closePath();
        break;
      }

      case "archer": {
        // Rounded home-base pentagon pointing toward enemy direction
        const s = r * 1.04;
        const pts = f < 0
          ? [[0, -s * 1.06], [s * 0.90, -s * 0.24], [s * 0.80, s * 0.86], [-s * 0.80, s * 0.86], [-s * 0.90, -s * 0.24]]
          : [[0, s * 1.06], [-s * 0.90, s * 0.24], [-s * 0.80, -s * 0.86], [s * 0.80, -s * 0.86], [s * 0.90, s * 0.24]];
        traceRoundedPoly(c, pts, r * 0.28);
        break;
      }

      case "cavalry": {
        const s = r * 1.08;
        const pts = [[0, -s * 1.10], [s * 0.86, 0], [0, s * 1.10], [-s * 0.86, 0]];
        traceRoundedPoly(c, pts, r * 0.28);
        break;
      }

      case "mage": {
        const s = r * 1.04;
        const pts = [];
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          pts.push([Math.cos(a) * s, Math.sin(a) * s]);
        }
        traceRoundedPoly(c, pts, r * 0.20);
        break;
      }

      case "catapult": {
        const s = r * 0.94;
        roundRectPath(c, -s, -s * 0.94, s * 2, s * 1.88, r * 0.34);
        break;
      }

      case "dragon":
      default:
        c.beginPath();
        c.arc(0, 0, r * 1.04, 0, Math.PI * 2);
        break;
    }
  }

  function drawDragonWingTabs(c, r, fill, stroke, thicknessY, flapShift) {
    const fl = flapShift || 0;
    for (const sgn of [-1, 1]) {
      c.save();
      c.scale(sgn, 1);
      c.beginPath();
      c.moveTo(r * 0.72, -r * 0.42 + thicknessY);
      c.lineTo(r * 1.48, -r * 0.78 + thicknessY + fl);
      c.lineTo(r * 1.24, -r * 0.08 + thicknessY + fl * 0.45);
      c.lineTo(r * 1.38, r * 0.26 + thicknessY + fl * 0.25);
      c.lineTo(r * 0.84, r * 0.44 + thicknessY);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = Math.max(1.0, r * 0.085);
        c.lineJoin = "round";
        c.stroke();
      }
      c.restore();
    }
  }

  function drawTokenEmblem(c, type, r, color) {
    const s = r * 0.56;
    c.save();
    c.fillStyle = color;
    c.strokeStyle = color;
    c.lineCap = "round";
    c.lineJoin = "round";

    switch (type) {
      case "infantry": {
        c.rotate(Math.PI * 0.233);
        c.beginPath();
        c.moveTo(0, -s * 1.18);
        c.lineTo(s * 0.28, -s * 0.78);
        c.lineTo(s * 0.22, s * 0.36);
        c.lineTo(-s * 0.22, s * 0.36);
        c.lineTo(-s * 0.28, -s * 0.78);
        c.closePath();
        c.fill();
        c.lineWidth = Math.max(1.5, s * 0.28);
        c.beginPath();
        c.moveTo(-s * 0.62, s * 0.38);
        c.lineTo(s * 0.62, s * 0.38);
        c.stroke();
        c.lineWidth = Math.max(1.4, s * 0.24);
        c.beginPath();
        c.moveTo(0, s * 0.42);
        c.lineTo(0, s * 0.96);
        c.stroke();
        c.beginPath();
        c.arc(0, s * 1.02, Math.max(1.0, s * 0.20), 0, Math.PI * 2);
        c.fill();
        break;
      }

      case "shield": {
        c.translate(0, r * 0.04);
        c.lineWidth = Math.max(1.8, s * 0.42);
        c.beginPath();
        c.moveTo(0, -s * 0.88);
        c.lineTo(0, s * 0.88);
        c.moveTo(-s * 0.68, -s * 0.14);
        c.lineTo(s * 0.68, -s * 0.14);
        c.stroke();
        break;
      }

      case "archer": {
        // 45-degree tilted bow & arrow emblem for maximum legibility at small scale
        c.rotate(Math.PI * 0.25);
        c.lineWidth = Math.max(1.4, s * 0.27);
        c.beginPath();
        c.arc(0, s * 0.28, s * 0.92, -Math.PI * 0.82, -Math.PI * 0.18);
        c.stroke();
        c.lineWidth = Math.max(0.85, s * 0.14);
        c.beginPath();
        c.moveTo(-s * 0.78, -s * 0.22);
        c.lineTo(0, s * 0.12);
        c.lineTo(s * 0.78, -s * 0.22);
        c.stroke();
        c.lineWidth = Math.max(1.25, s * 0.22);
        c.beginPath();
        c.moveTo(0, s * 0.88);
        c.lineTo(0, -s * 0.78);
        c.stroke();
        c.beginPath();
        c.moveTo(0, -s * 1.18);
        c.lineTo(-s * 0.34, -s * 0.62);
        c.lineTo(s * 0.34, -s * 0.62);
        c.closePath();
        c.fill();
        c.lineWidth = Math.max(1.05, s * 0.19);
        c.beginPath();
        c.moveTo(-s * 0.28, s * 0.94);
        c.lineTo(0, s * 0.62);
        c.lineTo(s * 0.28, s * 0.94);
        c.stroke();
        break;
      }

      case "cavalry": {
        c.translate(-s * 0.04, s * 0.06);
        c.beginPath();
        c.moveTo(-s * 0.60, s * 0.88);
        c.lineTo(s * 0.58, s * 0.88);
        c.lineTo(s * 0.42, s * 0.46);
        c.lineTo(s * 0.08, s * 0.08);
        c.quadraticCurveTo(s * 0.48, -s * 0.02, s * 0.70, -s * 0.18);
        c.quadraticCurveTo(s * 0.84, -s * 0.38, s * 0.56, -s * 0.64);
        c.lineTo(s * 0.14, -s * 0.88);
        c.lineTo(-s * 0.08, -s * 1.12);
        c.lineTo(-s * 0.16, -s * 0.76);
        c.quadraticCurveTo(-s * 0.68, -s * 0.48, -s * 0.54, s * 0.26);
        c.closePath();
        c.fill();
        break;
      }

      case "mage": {
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI / 4) * i - Math.PI / 2;
          const rad = i % 2 === 0 ? s * 1.04 : s * 0.34;
          if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(s * 0.74, -s * 0.70, Math.max(1.0, s * 0.18), 0, Math.PI * 2);
        c.fill();
        break;
      }

      case "catapult": {
        c.translate(0, s * 0.12);
        c.lineWidth = Math.max(1.4, s * 0.26);
        c.beginPath();
        c.moveTo(-s * 0.86, s * 0.32);
        c.lineTo(s * 0.86, s * 0.32);
        c.stroke();
        c.lineWidth = Math.max(1.5, s * 0.28);
        c.beginPath();
        c.moveTo(s * 0.32, s * 0.30);
        c.lineTo(-s * 0.54, -s * 0.66);
        c.stroke();
        c.beginPath();
        c.arc(-s * 0.62, -s * 0.82, Math.max(1.6, s * 0.32), 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(-s * 0.52, s * 0.62, Math.max(1.6, s * 0.29), 0, Math.PI * 2);
        c.arc(s * 0.52, s * 0.62, Math.max(1.6, s * 0.29), 0, Math.PI * 2);
        c.fill();
        break;
      }

      case "dragon": {
        // Roaring dragon head matching data.js SVG: 2 thick swept horns + open jaw + dorsal neck spikes
        const dScale = (r * 2.0) / 36;
        c.scale(dScale, dScale);
        c.translate(-18, -16.8);
        c.beginPath();
        c.moveTo(11.6, 23.2);
        c.quadraticCurveTo(11.4, 19.4, 12.6, 17.4);
        c.lineTo(10.6, 16.4);
        c.lineTo(13.4, 15.2);
        c.lineTo(11.8, 13.8);
        c.lineTo(14.8, 13.2);
        c.lineTo(11.4, 9.2);   // rear horn
        c.lineTo(15.6, 11.4);
        c.lineTo(14.2, 8.2);   // front horn
        c.lineTo(18.2, 11.2);
        c.lineTo(20.0, 12.2);
        c.lineTo(25.6, 13.6);  // upper snout
        c.lineTo(21.4, 16.2);  // open mouth notch
        c.lineTo(25.0, 18.6);  // lower jaw
        c.lineTo(19.6, 18.8);
        c.quadraticCurveTo(18.8, 21.4, 17.0, 23.6);
        c.closePath();
        c.fill();
        break;
      }
    }
    c.restore();
  }

  function drawUnitShape(c, u) {
    const pal = u.team === "p1" ? COLORS.blue : COLORS.red;
    const flash = u.flash > 0;
    const isDragon = u.type === "dragon";
    const isShield = u.type === "shield";
    const isCatapult = u.type === "catapult";
    const isCavalry = u.type === "cavalry";
    const isRanged = u.type === "archer" || u.type === "mage" || isCatapult;
    const dir = u.dir || (u.team === "p1" ? -1 : 1);

    let baseR;
    if (u.isPreview) {
      if (isDragon) baseR = 14.8;
      else if (isCatapult) baseR = 17.0;
      else if (u.previewCount === 2) baseR = 10.9;
      else if (isCavalry) baseR = 9.5;
      else baseR = 9.1;
    } else {
      if (isDragon) baseR = 18.2;
      else if (isCatapult) baseR = 15.6;
      else if (u.type === "mage") baseR = 12.2;
      else if (isShield) baseR = 12.0;
      else if (isCavalry) baseR = 11.8;
      else baseR = 11.0;
    }

    const recoil = u.armRecoil || 0;
    const charge = u.chargeRatio || 0;
    let scaleX = u.scale || 1;
    let scaleY = u.scale || 1;
    let bob = 0;
    let tilt = 0;
    let offsetY = 0;
    let flapShift = 0;

    if (!u.isPreview) {
      if (isDragon) {
        bob = 2.6 + Math.sin(u.walkPhase * 2.1) * 2.4;
        tilt = Math.sin(u.walkPhase * 1.1) * 0.055;
        flapShift = Math.sin(u.walkPhase * 2.4) * 2.2;
        if (recoil > 0) {
          offsetY += dir * Math.sin(recoil * Math.PI) * 3.0;
          scaleX *= 1 + recoil * 0.07;
          scaleY *= 1 + recoil * 0.07;
        }
      } else {
        bob = Math.abs(Math.sin(u.walkPhase)) * 1.9;
        tilt = Math.sin(u.walkPhase) * (isCavalry ? 0.11 : 0.08);
        if (isRanged) {
          // Anticipation pull-back / sink then crisp release pop
          offsetY -= dir * charge * (isCatapult ? 3.4 : 2.0);
          scaleX *= 1 + charge * 0.04;
          scaleY *= 1 - charge * 0.05;
          if (recoil > 0) {
            offsetY += dir * recoil * (isCatapult ? 4.2 : 2.6);
            scaleX *= 1 + recoil * 0.11;
            scaleY *= 1 + recoil * 0.11;
          }
        } else {
          // Melee lunge forward & bump tilt
          if (recoil > 0) {
            const kick = Math.sin(recoil * Math.PI);
            offsetY += dir * kick * (isCavalry ? 6.2 : 4.2);
            tilt += recoil * (u.team === "p1" ? 0.13 : -0.13);
            scaleX *= 1 + recoil * 0.08;
            scaleY *= 1 + recoil * 0.08;
          }
        }
      }
    }

    const thick = Math.max(2.1, baseR * (isShield ? 0.28 : isDragon ? 0.24 : 0.21));
    const rimWidth = Math.max(1.15, baseR * (isDragon ? 0.125 : 0.10));
    const faceFill = flash ? "#FFFFFF" : pal.main;
    const sideFill = flash ? "#FFFFFF" : (isDragon ? COLORS.goldDark : pal.dark);
    const rimStroke = isDragon ? COLORS.gold : COLORS.paperWhite;

    c.save();
    c.translate(u.x, u.y + offsetY);

    // Subtle cavalry speed chevron wash behind diamond token
    if (isCavalry && !u.isPreview) {
      c.save();
      c.rotate(dir < 0 ? 0 : Math.PI);
      c.fillStyle = pal.soft;
      c.beginPath();
      c.moveTo(0, baseR * 0.5);
      c.lineTo(-baseR * 0.72, baseR * 1.55);
      c.lineTo(0, baseR * 1.15);
      c.lineTo(baseR * 0.72, baseR * 1.55);
      c.closePath();
      c.fill();
      c.restore();
    }

    // 1. Soft ground shadow (farther below for floating dragon medallion)
    const shY = isDragon ? (thick + baseR * 0.52 + bob * 0.35) : (thick + baseR * 0.14);
    c.fillStyle = isDragon ? "rgba(44, 48, 57, 0.21)" : "rgba(44, 48, 57, 0.16)";
    c.beginPath();
    c.ellipse(0, shY, baseR * (isDragon ? 1.00 : 0.90) * scaleX, baseR * (isDragon ? 0.35 : 0.42), 0, 0, Math.PI * 2);
    c.fill();

    // Move up by bob / hover height & apply tilt + squash/stretch
    c.translate(0, -bob);
    if (tilt) c.rotate(tilt);
    c.scale(scaleX, scaleY);

    // 2. Dragon breath charge glow behind brass medallion rim
    if (isDragon && !u.isPreview && charge > 0.52) {
      const glowP = (charge - 0.52) / 0.48;
      c.fillStyle = u.team === "p1"
        ? "rgba(120, 198, 255, " + (0.28 + glowP * 0.45) + ")"
        : "rgba(255, 214, 102, " + (0.28 + glowP * 0.45) + ")";
      c.beginPath();
      c.arc(0, 0, baseR * (1.22 + glowP * 0.16), 0, Math.PI * 2);
      c.fill();
    }

    // 3. Dragon wing tabs side + top face behind medallion
    if (isDragon) {
      const wingSide = flash ? "#FFFFFF" : COLORS.goldDark;
      const wingTop = flash ? "#FFFFFF" : pal.main;
      drawDragonWingTabs(c, baseR, wingSide, COLORS.gold, thick * 0.72, flapShift);
      drawDragonWingTabs(c, baseR, wingTop, COLORS.gold, 0, flapShift);
    }

    // 4. Extruded bottom cardboard/wood side thickness
    c.save();
    c.translate(0, thick);
    traceTokenShape(c, u.type, baseR, dir);
    c.fillStyle = sideFill;
    c.fill();
    c.restore();

    // 5. Main top enamel face
    traceTokenShape(c, u.type, baseR, dir);
    c.fillStyle = faceFill;
    c.fill();

    // Subtle top bevel sheen
    if (!flash) {
      c.save();
      traceTokenShape(c, u.type, baseR * 0.87, dir);
      c.fillStyle = "rgba(249, 245, 236, 0.22)";
      c.globalAlpha = 0.36;
      c.fill();
      c.restore();
    }

    // Outer rim (brass gold on dragon medallion, thick paper white on others)
    traceTokenShape(c, u.type, baseR, dir);
    c.strokeStyle = rimStroke;
    c.lineWidth = rimWidth;
    c.lineJoin = "round";
    c.stroke();

    // Inner brass ring on dragon medallion
    if (isDragon && !flash) {
      c.beginPath();
      c.arc(0, 0, baseR * 0.84, 0, Math.PI * 2);
      c.strokeStyle = "rgba(232, 195, 103, 0.60)";
      c.lineWidth = Math.max(0.85, baseR * 0.045);
      c.stroke();
    }

    // 6. Crisp single-color emblem
    drawTokenEmblem(c, u.type, isDragon ? baseR * 1.05 : baseR, flash ? pal.main : COLORS.paperWhite);

    c.restore();

    // Slim damage HP bar only when hurt
    if (!u.isPreview && u.hpRatio != null && u.hpRatio < 0.999 && u.hpRatio > 0) {
      const bw = isDragon ? 32 : 20;
      const by = u.y - (isDragon ? 28 : isCatapult ? 23 : 18);
      c.fillStyle = "rgba(44, 48, 57, 0.16)";
      roundRectPath(c, u.x - bw * 0.5, by, bw, 2.8, 1.4);
      c.fill();
      c.fillStyle = pal.main;
      roundRectPath(c, u.x - bw * 0.5, by, bw * Math.max(0, u.hpRatio), 2.8, 1.4);
      c.fill();
    }
  }

  function drawProjectile(c, p) {
    const t = p.t;
    const pal = p.team === "p1" ? COLORS.blue : COLORS.red;

    if (p.kind === "arrow") {
      const x = p.sx + (p.tx - p.sx) * t;
      const y = p.sy + (p.ty - p.sy) * t;
      const dx = p.tx - p.sx;
      const dy = p.ty - p.sy;
      const ang = Math.atan2(dy, dx);

      // Tapered luminous trail line
      const prevT = Math.max(0, t - 0.28);
      const px = p.sx + dx * prevT;
      const py = p.sy + dy * prevT;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      c.fillStyle = "rgba(255, 255, 255, 0.72)";
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(x + nx * 2.2, y + ny * 2.2);
      c.lineTo(x - nx * 2.2, y - ny * 2.2);
      c.closePath();
      c.fill();

      // Clear papercraft arrow silhouette (wooden shaft, white trim, team tip)
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.strokeStyle = COLORS.wood;
      c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(-10, 0);
      c.lineTo(4, 0);
      c.stroke();
      c.fillStyle = COLORS.slate;
      c.strokeStyle = COLORS.slateLight;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(8.5, 0);
      c.lineTo(1.8, -3.4);
      c.lineTo(1.8, 3.4);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = "#FFFDF8";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(-11, -3);
      c.lineTo(-7, 0);
      c.lineTo(-11, 3);
      c.stroke();
      c.restore();
      return;
    }

    if (p.kind === "orb") {
      const x = p.sx + (p.tx - p.sx) * t;
      const y = p.sy + (p.ty - p.sy) * t;
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.ellipse(x, y + 7, 5.5, 2.8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = pal.main;
      c.beginPath();
      c.arc(x, y, 6.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.beginPath();
      c.arc(x, y, 2.9, 0, Math.PI * 2);
      c.fill();
      return;
    }

    if (p.kind === "rock") {
      const x = p.sx + (p.tx - p.sx) * t;
      const groundY = p.sy + (p.ty - p.sy) * t;
      const arcH = Math.max(50, Math.min(96, p.dist * 0.35));
      const lift = Math.sin(t * Math.PI) * arcH;
      const y = groundY - lift;

      const sScale = 1 - Math.sin(t * Math.PI) * 0.38;
      c.fillStyle = "rgba(36, 41, 51, 0.16)";
      c.beginPath();
      c.ellipse(x, groundY, 8.5 * sScale, 4.6 * sScale, 0, 0, Math.PI * 2);
      c.fill();

      const rScale = 1 + Math.sin(t * Math.PI) * 0.38;
      c.fillStyle = COLORS.slate;
      c.strokeStyle = "#FFFDF8";
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(x, y, 6.8 * rScale, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = COLORS.slateLight;
      c.beginPath();
      c.arc(x - 2, y - 2, 2.5 * rScale, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawFlame(c, f) {
    const a = Math.max(0, 1 - f.age / f.maxAge);
    const grad = c.createLinearGradient(f.sx, f.sy, f.tx, f.ty);
    const mainCol = f.team === "p1" ? "rgba(64, 165, 255, " : "rgba(246, 118, 52, ";
    grad.addColorStop(0, "rgba(255, 244, 180, " + (a * 0.95) + ")");
    grad.addColorStop(0.55, mainCol + (a * 0.80) + ")");
    grad.addColorStop(1, mainCol + "0)");

    c.save();
    c.strokeStyle = grad;
    c.lineWidth = (12 + (1 - a) * 16) * a + 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(f.sx, f.sy);
    c.lineTo(f.tx, f.ty);
    c.stroke();
    c.restore();
  }

  function drawSlash(c, s) {
    const p = s.age / s.maxAge;
    const a = Math.max(0, 1 - p);
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.angle);
    c.globalAlpha = a * 0.92;
    c.strokeStyle = "#FFFFFF";
    c.lineWidth = 4.2 * (1 - p * 0.65);
    c.lineCap = "round";
    c.beginPath();
    c.arc(0, 0, s.r + p * 6, -0.95, 0.95);
    c.stroke();
    c.restore();
  }

  function render(state) {
    if (!ctx || !bgCanvas || !layout) return;
    const L = layout;

    ctx.save();
    // Apply micro-shake & gentle KO zoom ONLY in Phase 3 / ko_slow so Phase 1/2 tap coords never drift
    const allowCamFx = state.phase === "battle" || state.phase === "ko_slow";
    if (allowCamFx && state.phase === "ko_slow") {
      const kp = Math.max(0, Math.min(1, 1 - state.koTimer / 1.1));
      const zoom = 1 + Math.sin(kp * Math.PI * 0.5) * 0.032;
      ctx.translate(L.width * 0.5, L.height * 0.5);
      ctx.scale(zoom, zoom);
      ctx.translate(-L.width * 0.5, -L.height * 0.5);
    }
    if (allowCamFx && state.shake > 0.01) {
      ctx.translate((Math.random() * 2 - 1) * state.shake, (Math.random() * 2 - 1) * state.shake);
    }

    ctx.drawImage(bgCanvas, 0, 0, L.width, L.height);

    // Subtle living river current streaks
    drawRiverFlow(ctx, L, state.time);

    // Dynamic bridges (supports random 3-bridge / single / twin maps)
    drawBridges(ctx, L, state);

    // Subtle rising smoke behind/above damaged castles (HP <= 50%)
    if (state.smokeParticles) {
      for (let i = 0; i < state.smokeParticles.length; i++) {
        const sm = state.smokeParticles[i];
        const p = sm.age / sm.maxAge;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - p) * 0.28);
        ctx.fillStyle = "#8C877E";
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.r * (1 + p * 0.85), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Hide collapsed castle silhouette during KO crumble for clean confetti reveal
    const p2AliveCastle = state.phase !== "ko_slow" && state.phase !== "result" || state.players.p2.castleHp > 0;
    const p1AliveCastle = state.phase !== "ko_slow" && state.phase !== "result" || state.players.p1.castleHp > 0;
    if (p2AliveCastle) {
      drawCastle(
        ctx,
        L.p2Castle,
        "p2",
        state.players.p2.castleHp / CONST.CASTLE_MAX_HP,
        state.players.p2.castleFlash,
        state.players.p2.castleScale || 1,
        state.time
      );
    }
    if (p1AliveCastle) {
      drawCastle(
        ctx,
        L.p1Castle,
        "p1",
        state.players.p1.castleHp / CONST.CASTLE_MAX_HP,
        state.players.p1.castleFlash,
        state.players.p1.castleScale || 1,
        state.time
      );
    }

    // Phase 2 Grid (opponent hidden with "?" cards!)
    if (state.gridAlpha > 0.01 && state.phase !== "title") {
      const hideP2 = state.phase === "place" || state.phase === "countdown";
      const hideP1 = state.mode === "2p" && (state.phase === "place" || state.phase === "countdown");
      // Wait: in 2P mode, players share the screen so keep BOTH players' own placed units visible ONLY?
      // Better: hide CPU completely with "?", and in 2P hide opponent side only once a player taps OK? No, prompt says:
      // "配置フェーズ中は相手マスの配置を「？マークの伏せカード」にして、バトル開始時に一斉オープン"
      // In VS CPU: hide P2 (CPU) with "?", show P1 normally!
      // In 2P: both sides sit across the screen, so showing "?" on P2 hides from P1; showing "?" on P1 hides from P2 —
      // wait if both show "?", neither can see their own! So show "?" for CPU mode on P2, and in 2P show own side clearly or show "?" for the one who already pressed OK!
      const maskP2 = state.mode === "cpu" ? hideP2 : (state.players.p2.ready && hideP2);
      const maskP1 = state.mode === "cpu" ? false : (state.players.p1.ready && hideP1);

      // Subtle dashed march routes beneath grid units (only for visible side)
      if (state.phase === "place") {
        drawRouteLines(ctx, L, state, "p2", state.players.p2, maskP2);
        drawRouteLines(ctx, L, state, "p1", state.players.p1, maskP1);
      }

      drawPlacementGrid(ctx, "p2", state.players.p2, state.gridAlpha, state.time, maskP2);
      drawPlacementGrid(ctx, "p1", state.players.p1, state.gridAlpha, state.time, maskP1);

      // Thin glowing synergy connector lines over visible grids
      if (state.synergies) {
        if (!maskP2) drawSynergyLinks(ctx, "p2", state.synergies.p2, state.gridAlpha, state.time);
        if (!maskP1) drawSynergyLinks(ctx, "p1", state.synergies.p1, state.gridAlpha, state.time);
      }
      drawSynergyPulses(ctx, state);
    }

    // Bridge capture flags drawn on top of ground units (elevated semi-transparent puck) during battle
    if (state.phase !== "battle" && state.phase !== "ko_slow") {
      drawBridgeFlags(ctx, L, state);
    }

    // Phase 1 Gold Mines (VS CPU hides huge top CPU button to focus eyes on bottom)
    if (state.mineAlpha > 0.01 && (state.phase === "tap" || state.phase === "tap_countdown")) {
      ctx.save();
      ctx.globalAlpha = state.mineAlpha;
      const timerRatio = state.phase === "tap_countdown" ? 1 : Math.max(0, Math.min(1, state.timer / CONST.TAP_DURATION));
      const showHand = state.round === 1 && state.phase === "tap" && state.timer > CONST.TAP_DURATION - 4.2;

      if (state.mode === "2p") {
        drawMineNode(ctx, L.p2Mine, "p2", state.players.p2, timerRatio, true, state.time, showHand);
      }
      drawMineNode(ctx, L.p1Mine, "p1", state.players.p1, timerRatio, false, state.time, showHand);

      if (state.phase === "tap") {
        if (state.mode === "2p" && state.bonusP2 && state.bonusP2.active) drawBonusRing(ctx, state.bonusP2, state.time);
        if (state.bonusP1 && state.bonusP1.active) drawBonusRing(ctx, state.bonusP1, state.time);
      }
      ctx.restore();
    }

    // Cavalry hoof dust puffs beneath ground units
    if (state.dustParticles) {
      for (let i = 0; i < state.dustParticles.length; i++) {
        const du = state.dustParticles[i];
        const p = du.age / du.maxAge;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - p) * 0.42);
        ctx.fillStyle = "#D4CCB8";
        ctx.beginPath();
        ctx.arc(du.x, du.y, du.r * (1 + p * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Battle Units (ground then flying)
    const groundUnits = [];
    const flyingUnits = [];
    for (let i = 0; i < state.units.length; i++) {
      const u = state.units[i];
      if (u.hp <= 0) continue;
      if (u.type === "dragon") flyingUnits.push(u);
      else groundUnits.push(u);
    }
    groundUnits.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < groundUnits.length; i++) {
      const u = groundUnits[i];
      // Subtle synergy indicator ring under buffed battle units
      if (u.synergies && (u.synergies.shieldWall || u.synergies.supportFire || u.synergies.cavCharge)) {
        ctx.save();
        ctx.strokeStyle = u.synergies.cavCharge ? "rgba(216, 159, 34, 0.60)"
          : u.team === "p1" ? "rgba(47, 94, 158, 0.45)" : "rgba(194, 75, 69, 0.45)";
        ctx.lineWidth = u.synergies.shieldWall ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + 6, u.radius + 4.5, u.radius * 0.50 + 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawUnitShape(ctx, {
        type: u.type,
        team: u.team,
        x: u.x,
        y: u.y,
        dir: u.team === "p1" ? -1 : 1,
        scale: u.spawnScale || 1,
        walkPhase: u.walkPhase,
        flash: u.flash,
        armRecoil: u.armRecoil || 0,
        chargeRatio: u.chargeRatio || 0,
        hpRatio: u.hp / u.maxHp,
        isPreview: false
      });
    }

    // White melee slash arcs
    if (state.slashes) {
      for (let i = 0; i < state.slashes.length; i++) {
        drawSlash(ctx, state.slashes[i]);
      }
    }

    // Flames
    for (let i = 0; i < state.flames.length; i++) {
      drawFlame(ctx, state.flames[i]);
    }

    // Projectiles
    for (let i = 0; i < state.projectiles.length; i++) {
      drawProjectile(ctx, state.projectiles[i]);
    }

    // Elevated translucent bridge capture flags above ground units so melee fights never bury progress
    if (state.phase === "battle" || state.phase === "ko_slow") {
      ctx.save();
      ctx.globalAlpha = 0.92;
      drawBridgeFlags(ctx, L, state);
      ctx.restore();
    }

    // Flying dragons
    for (let i = 0; i < flyingUnits.length; i++) {
      const u = flyingUnits[i];
      drawUnitShape(ctx, {
        type: u.type,
        team: u.team,
        x: u.x,
        y: u.y,
        dir: u.team === "p1" ? -1 : 1,
        scale: u.spawnScale || 1,
        walkPhase: u.walkPhase,
        flash: u.flash,
        armRecoil: u.armRecoil || 0,
        chargeRatio: u.chargeRatio || 0,
        hpRatio: u.hp / u.maxHp,
        isPreview: false
      });
    }

    // Ripples
    for (let i = 0; i < state.ripples.length; i++) {
      const rp = state.ripples[i];
      const p = rp.age / rp.maxAge;
      const eased = 1 - Math.pow(1 - p, 3);
      const rad = rp.r0 + (rp.r1 - rp.r0) * eased;
      ctx.save();
      ctx.globalAlpha = (1 - p) * (rp.alpha || 0.55);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.lineWidth * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Flying coins
    for (let i = 0; i < state.coins.length; i++) {
      const cn = state.coins[i];
      if (cn.age < 0) continue;
      const t = cn.age / cn.maxAge;
      const ease = 1 - Math.pow(1 - t, 3);
      const cx = (cn.sx + cn.tx) * 0.5 + cn.curveX;
      const cy = (cn.sy + cn.ty) * 0.5 - cn.arc;
      const inv = 1 - ease;
      const x = inv * inv * cn.sx + 2 * inv * ease * cx + ease * ease * cn.tx;
      const y = inv * inv * cn.sy + 2 * inv * ease * cy + ease * ease * cn.ty;
      const s = 1 - t * 0.25;

      ctx.fillStyle = COLORS.shadow;
      cArc(ctx, x, y + 2.5, 5.5 * s);
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = COLORS.goldDark;
      ctx.lineWidth = 1.6;
      cArc(ctx, x, y, 5.5 * s, true);
    }

    // Particles
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      const p = pt.age / pt.maxAge;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = pt.color;
      cArc(ctx, pt.x, pt.y, pt.r * (1 - p * 0.4));
      ctx.restore();
    }

    // Flat geometric paper shards for castle KO crumble
    if (state.shatterPieces) {
      for (let i = 0; i < state.shatterPieces.length; i++) {
        const sh = state.shatterPieces[i];
        const p = sh.age / sh.maxAge;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.9));
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.fillStyle = sh.color;
        if (sh.shape === 0) {
          roundRectPath(ctx, -sh.w * 0.5, -sh.h * 0.5, sh.w, sh.h, 1.8);
          ctx.fill();
        } else if (sh.shape === 1) {
          ctx.beginPath();
          ctx.moveTo(0, -sh.h * 0.65);
          ctx.lineTo(sh.w * 0.6, sh.h * 0.55);
          ctx.lineTo(-sh.w * 0.6, sh.h * 0.55);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, sh.w * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Floating +G and -DMG numbers
    for (let i = 0; i < state.floats.length; i++) {
      const fl = state.floats[i];
      const p = fl.age / fl.maxAge;
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8));
      ctx.translate(fl.x, fl.y + (fl.rotated ? 18 * ease : -22 * ease));
      if (fl.rotated) ctx.rotate(Math.PI);
      ctx.font = "900 " + (fl.size || 13) + "px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (fl.outline) {
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3.2;
        ctx.strokeText(fl.text, 0, 0);
      }
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  function cArc(c, x, y, r, stroke) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    if (stroke) c.stroke();
  }

  global.PaperRenderer = {
    init,
    resize,
    setInsets,
    getLayout,
    getCellCenter,
    hitTestGrid,
    render
  };
})(window);
