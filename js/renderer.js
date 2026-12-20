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

    // Subtle territory washes (blended smoothly, no grid paper)
    const topGrad = c.createLinearGradient(0, 0, 0, riverY);
    topGrad.addColorStop(0, "rgba(246, 219, 219, 0.72)");
    topGrad.addColorStop(0.55, "rgba(246, 219, 219, 0.24)");
    topGrad.addColorStop(1, "rgba(246, 219, 219, 0)");
    c.fillStyle = topGrad;
    c.fillRect(0, 0, W, riverY);

    const botGrad = c.createLinearGradient(0, riverY, 0, H);
    botGrad.addColorStop(0, "rgba(218, 232, 248, 0)");
    botGrad.addColorStop(0.45, "rgba(218, 232, 248, 0.24)");
    botGrad.addColorStop(1, "rgba(218, 232, 248, 0.72)");
    c.fillStyle = botGrad;
    c.fillRect(0, riverY, W, H - riverY);

    // 2-tier organic die-cut hill layers with soft one-sided paper thickness shadows
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, -20);
      c.lineTo(W * 0.44, -20);
      c.bezierCurveTo(W * 0.36, H * 0.14, W * 0.14, H * 0.16, -20, H * 0.30);
      c.closePath();
    }, "#EFE3DC", 3.5);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, -20);
      c.lineTo(W * 0.24, -20);
      c.bezierCurveTo(W * 0.20, H * 0.10, W * 0.08, H * 0.12, -20, H * 0.18);
      c.closePath();
    }, "#F6ECE6", 3.0);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, -20);
      c.lineTo(W * 0.62, -20);
      c.bezierCurveTo(W * 0.74, H * 0.14, W * 0.88, H * 0.20, W + 20, H * 0.34);
      c.closePath();
    }, "#ECE0D9", 3.5);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, H + 20);
      c.lineTo(W * 0.56, H + 20);
      c.bezierCurveTo(W * 0.66, H * 0.86, W * 0.86, H * 0.82, W + 20, H * 0.70);
      c.closePath();
    }, "#DFE7F1", 3.5);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(W + 20, H + 20);
      c.lineTo(W * 0.76, H + 20);
      c.bezierCurveTo(W * 0.82, H * 0.90, W * 0.92, H * 0.88, W + 20, H * 0.82);
      c.closePath();
    }, "#EBF0F6", 3.0);

    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, H + 20);
      c.lineTo(W * 0.36, H + 20);
      c.bezierCurveTo(W * 0.26, H * 0.88, W * 0.12, H * 0.80, -20, H * 0.68);
      c.closePath();
    }, "#E3E9F0", 3.5);

    // Subtle mid-field paper terrace bands near the river
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, riverY - 62);
      c.bezierCurveTo(W * 0.28, riverY - 46, W * 0.70, riverY - 78, W + 20, riverY - 54);
      c.lineTo(W + 20, riverY + 12);
      c.lineTo(-20, riverY + 12);
      c.closePath();
    }, "rgba(255, 252, 246, 0.36)", 2.0);
    drawPaperHill(c, function () {
      c.beginPath();
      c.moveTo(-20, riverY + 62);
      c.bezierCurveTo(W * 0.32, riverY + 76, W * 0.72, riverY + 48, W + 20, riverY + 58);
      c.lineTo(W + 20, riverY - 10);
      c.lineTo(-20, riverY - 10);
      c.closePath();
    }, "rgba(255, 252, 246, 0.34)", -1.5);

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
        c.fillStyle = "#FFFDF8";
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
        c.fillStyle = fl.owner === "p1" ? "rgba(42, 106, 228, 0.12)"
          : fl.owner === "p2" ? "rgba(224, 82, 82, 0.12)"
          : "rgba(242, 183, 5, 0.08)";
        c.beginPath();
        c.arc(0, 0, Math.min(38, fl.width * 0.62), 0, Math.PI * 2);
        c.fill();
      }

      // White puck base
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.arc(0, 1.5, 11.5, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = "#FFFFFF";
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
    const strokeCol = team === "p1" ? "rgba(42, 106, 228, 0.30)" : "rgba(224, 82, 82, 0.30)";
    const dragonCol = team === "p1" ? "rgba(42, 106, 228, 0.44)" : "rgba(224, 82, 82, 0.44)";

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
    const cream = flash ? "#FFFFFF" : "#FAF8F4";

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

    c.fillStyle = "#FFFFFF";
    c.beginPath();
    c.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = comeback ? "#F6A623" : COLORS.gold;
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
    c.fillStyle = "#FFFFFF";
    c.font = "900 " + Math.round(r * 0.34) + "px 'Hiragino Maru Gothic ProN', system-ui, sans-serif";
    c.fillText("連打！", 0, 2);

    // Clear income label: +3G / タップ
    c.fillStyle = comeback ? "#7C3500" : "#6E5000";
    c.font = "800 11px system-ui, sans-serif";
    c.fillText("+" + playerState.tapIncome + "G / タップ", 0, r * 0.41);

    if (comeback) {
      c.fillStyle = "#FFFFFF";
      c.font = "900 10px system-ui, sans-serif";
      c.fillText("ぎゃくてん ×1.3", 0, -r * 0.62);
    }

    c.restore();

    // Layered emblem coin button: clean die-cut paper look without harsh black TAP badge
    if (showHandHint) {
      const rippleP = (time * 1.45) % 1;
      c.save();
      c.strokeStyle = "rgba(242, 183, 5, " + ((1 - rippleP) * 0.45) + ")";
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
    c.strokeStyle = "rgba(242, 183, 5, " + (1 - wave) * 0.55 + ")";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, r * (1.0 + wave * 0.75), 0, Math.PI * 2);
    c.stroke();

    c.fillStyle = COLORS.shadowStrong;
    c.beginPath();
    c.arc(0, 4, r, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = "#FFFFFF";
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
            ? "rgba(42, 106, 228, " + (baseOp * 0.48) + ")"
            : "rgba(224, 82, 82, " + (baseOp * 0.48) + ")";
          c.strokeStyle = team === "p1"
            ? "rgba(42, 106, 228, " + (isPref ? 0.65 : 0.28) + ")"
            : "rgba(224, 82, 82, " + (isPref ? 0.65 : 0.28) + ")";
          c.lineWidth = isPref ? 1.8 : 1.2;
          c.setLineDash([4, 3]);
          roundRectPath(c, x, y, w, h, 10);
          c.fill();
          c.stroke();
          c.setLineDash([]);
        } else {
          c.fillStyle = "rgba(255, 255, 255, 0.50)";
          c.strokeStyle = "rgba(36, 41, 51, 0.10)";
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
          drawSquadPreview(c, cell.x, cell.y, slot, team, bounce, time);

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
    if (count === 2) return [{ x: -10, y: 0 }, { x: 10, y: 0 }];
    if (count === 3) return [{ x: 0, y: -6.5 }, { x: -10.5, y: 6.5 }, { x: 10.5, y: 6.5 }];
    return [{ x: -9, y: -6.5 }, { x: 9, y: -6.5 }, { x: -9, y: 6.5 }, { x: 9, y: 6.5 }];
  }

  function drawSquadPreview(c, cx, cy, slot, team, bounce, time) {
    const unitDef = UNIT_MAP[slot.type];
    if (!unitDef) return;
    const count = slot.survivor && slot.count ? slot.count : unitDef.squadSize;
    const offsets = getSquadOffsets(count);
    const dir = team === "p1" ? -1 : 1;

    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const oy = team === "p1" ? o.y : -o.y;
      drawUnitShape(c, {
        type: unitDef.id,
        team,
        x: cx + o.x,
        y: cy + oy,
        dir,
        scale: bounce * (count === 1 ? 0.92 : 0.72),
        walkPhase: time * 2.2 + i * 1.1,
        flash: 0,
        armRecoil: 0,
        hpRatio: slot.survivor ? (slot.hpRatio || 1) : 1,
        isPreview: true
      });
    }

    if (slot.survivor) {
      c.fillStyle = COLORS.ready;
      c.beginPath();
      c.arc(cx - 17, cy + (team === "p1" ? -13 : 13), 3.4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // ===== 7 Unified Medieval Miniatures (Matches shop SVGs: slate iron #5B6575 + #CBD5E1, wood #8C5A3C/#B87D56, zero black strokes) =====
  function drawUnitShape(c, u) {
    const pal = u.team === "p1" ? COLORS.blue : COLORS.red;
    const flash = u.flash > 0;
    const main = flash ? "#FFFFFF" : pal.main;
    const dark = flash ? "#FFFFFF" : pal.dark;
    const paperEdge = "#FFFDF8";
    const wood = flash ? "#FFFFFF" : COLORS.wood;          // #8C5A3C
    const woodLight = flash ? "#FFFFFF" : COLORS.woodLight; // #B87D56
    const woodDark = flash ? "#FFFFFF" : "#6E442B";
    const iron = flash ? "#FFFFFF" : COLORS.slate;          // #5B6575
    const ironLight = flash ? "#FFFFFF" : COLORS.slateLight;// #CBD5E1
    const gold = flash ? "#FFFFFF" : COLORS.gold;
    const goldLight = flash ? "#FFFFFF" : COLORS.goldLight;
    const battleScale = u.isPreview ? 1.0 : 1.24;
    const scale = (u.scale || 1) * battleScale;
    const angle = u.dir < 0 ? 0 : Math.PI;
    const faceSign = u.dir > 0 ? -1 : 1; // gentle horizontal facing cue for side-view cavalry/dragon/catapult

    c.save();
    c.translate(u.x, u.y);

    // Soft contact ground shadow
    if (u.type === "dragon") {
      const flap = Math.sin(u.walkPhase * 2.4);
      c.fillStyle = "rgba(44, 48, 58, 0.16)";
      c.beginPath();
      c.ellipse(0, 20 + flap * 1.5, 14 * scale * 0.85, 5.2 * scale * 0.85, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      const rs = u.type === "catapult" ? 13 : (u.type === "cavalry" ? 11.5 : 8.5);
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.ellipse(0, 6.8 * scale, rs * scale, (rs * 0.38) * scale, 0, 0, Math.PI * 2);
      c.fill();
    }

    const bob = u.isPreview ? 0 : Math.abs(Math.sin(u.walkPhase)) * (u.type === "dragon" ? 2.6 : 1.7);
    c.translate(0, -bob);
    // Scale 32x32 shared design space cleanly onto unit footprint (~22px normal, ~30px catapult/dragon)
    const unitFit = u.type === "dragon" ? 1.18 : (u.type === "catapult" ? 0.92 : (u.type === "cavalry" ? 0.88 : 0.72));
    c.scale(scale * unitFit, scale * unitFit);

    // Cavalry motion chevron wash
    if (u.type === "cavalry" && !u.isPreview) {
      c.save();
      c.rotate(angle);
      c.fillStyle = pal.soft;
      c.beginPath();
      c.moveTo(0, 8);
      c.lineTo(-7, 20);
      c.lineTo(0, 15.5);
      c.lineTo(7, 20);
      c.closePath();
      c.fill();
      c.restore();
    }

    // Move origin so the 32x32 SVG coordinates map directly around (0,0)
    c.translate(-16, -16);
    c.lineJoin = "round";
    c.lineCap = "round";

    switch (u.type) {
      case "infantry": {
        // Armored shoulders & trapezoid tunic
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(7.5, 28);
        c.bezierCurveTo(7.5, 21, 9.5, 17, 14, 17);
        c.bezierCurveTo(18.5, 17, 20.5, 21, 20.5, 28);
        c.closePath();
        c.fill();
        c.stroke();

        // Pauldrons + belt
        c.fillStyle = dark;
        c.beginPath();
        c.moveTo(7.2, 19.6);
        c.bezierCurveTo(7.2, 17, 9.6, 15.8, 11.4, 17.2);
        c.bezierCurveTo(10.4, 19.4, 8.6, 20.8, 7.2, 19.6);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(20.8, 19.6);
        c.bezierCurveTo(20.8, 17, 18.4, 15.8, 16.6, 17.2);
        c.bezierCurveTo(17.6, 19.4, 19.4, 20.8, 20.8, 19.6);
        c.closePath();
        c.fill();
        roundRectPath(c, 9.2, 23.2, 9.6, 2.4, 1.1);
        c.fill();

        // Helmet crest + round knight helm + T-visor
        c.beginPath();
        c.moveTo(13.2, 7.2);
        c.bezierCurveTo(12.2, 4.2, 15.8, 3.6, 16.8, 6.8);
        c.lineTo(14, 8.0);
        c.closePath();
        c.fill();

        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(8.6, 13.5);
        c.bezierCurveTo(8.6, 8.2, 11.2, 6.8, 14, 6.8);
        c.bezierCurveTo(16.8, 6.8, 19.4, 8.2, 19.4, 13.5);
        c.bezierCurveTo(19.4, 16.4, 17.2, 18.0, 14, 18.0);
        c.bezierCurveTo(10.8, 18.0, 8.6, 16.4, 8.6, 13.5);
        c.closePath();
        c.fill();
        c.stroke();

        if (!flash) {
          c.strokeStyle = dark;
          c.lineWidth = 1.9;
          c.beginPath();
          c.moveTo(10.4, 12.2);
          c.lineTo(17.6, 12.2);
          c.moveTo(14, 12.2);
          c.lineTo(14, 16.4);
          c.stroke();
        }

        // Broad slate iron sword + highlight + gold crossguard
        c.fillStyle = iron;
        c.strokeStyle = paperEdge;
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(21.4, 19.2);
        c.lineTo(26.6, 5.2);
        c.lineTo(29.2, 4.6);
        c.lineTo(29.0, 7.6);
        c.lineTo(23.6, 20.4);
        c.closePath();
        c.fill();
        c.stroke();
        c.strokeStyle = ironLight;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(22.8, 18.6);
        c.lineTo(27.4, 6.2);
        c.stroke();
        c.strokeStyle = gold;
        c.lineWidth = 2.9;
        c.beginPath();
        c.moveTo(19.0, 18.0);
        c.lineTo(25.8, 20.4);
        c.stroke();
        c.strokeStyle = wood;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(22.4, 19.6);
        c.lineTo(20.6, 24.2);
        c.stroke();
        c.fillStyle = gold;
        c.beginPath();
        c.arc(20.3, 24.6, 1.5, 0, Math.PI * 2);
        c.fill();
        break;
      }

      case "shield": {
        // Soldier head & shoulder clearly behind shield
        c.fillStyle = dark;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(15, 27);
        c.bezierCurveTo(15, 20.5, 17, 16.5, 21, 16.5);
        c.bezierCurveTo(25, 16.5, 27.2, 20.5, 27.2, 27);
        c.closePath();
        c.fill();
        c.stroke();

        c.fillStyle = main;
        c.beginPath();
        c.moveTo(16, 12.2);
        c.bezierCurveTo(16, 7.8, 18.2, 6.0, 21.2, 6.0);
        c.bezierCurveTo(24.2, 6.0, 26.4, 7.8, 26.4, 12.2);
        c.bezierCurveTo(26.4, 15.0, 24.4, 16.8, 21.2, 16.8);
        c.bezierCurveTo(18.0, 16.8, 16, 15.0, 16, 12.2);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.strokeStyle = dark;
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(17.8, 11.4);
          c.lineTo(24.4, 11.4);
          c.stroke();
        }

        // Heavy iron-rimmed heater shield on left front
        c.fillStyle = iron;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(12.5, 8.8);
        c.lineTo(20.4, 11.6);
        c.lineTo(20.4, 18.6);
        c.bezierCurveTo(20.4, 24.2, 16.6, 27.6, 12.5, 29.4);
        c.bezierCurveTo(8.4, 27.6, 4.6, 24.2, 4.6, 18.6);
        c.lineTo(4.6, 11.6);
        c.closePath();
        c.fill();
        c.stroke();

        c.fillStyle = main;
        c.beginPath();
        c.moveTo(12.5, 10.6);
        c.lineTo(18.7, 12.8);
        c.lineTo(18.7, 18.4);
        c.bezierCurveTo(18.7, 22.8, 15.7, 25.7, 12.5, 27.3);
        c.bezierCurveTo(9.3, 25.7, 6.3, 22.8, 6.3, 18.4);
        c.lineTo(6.3, 12.8);
        c.closePath();
        c.fill();

        if (!flash) {
          c.fillStyle = "rgba(44, 48, 58, 0.14)";
          c.beginPath();
          c.moveTo(12.5, 10.6);
          c.lineTo(18.7, 12.8);
          c.lineTo(18.7, 18.4);
          c.bezierCurveTo(18.7, 22.8, 15.7, 25.7, 12.5, 27.3);
          c.closePath();
          c.fill();

          c.strokeStyle = paperEdge;
          c.lineWidth = 2.1;
          c.beginPath();
          c.moveTo(12.5, 13.0);
          c.lineTo(12.5, 24.5);
          c.moveTo(8.5, 17.5);
          c.lineTo(16.5, 17.5);
          c.stroke();

          c.strokeStyle = ironLight;
          c.lineWidth = 1.3;
          c.beginPath();
          c.moveTo(6.4, 12.8);
          c.lineTo(11.4, 10.8);
          c.stroke();
        }
        break;
      }

      case "archer": {
        const pull = (u.chargeRatio || 0) * 2.4;

        // Ranger cloak body
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(4.2, 27.5);
        c.bezierCurveTo(4.8, 20.5, 7.4, 17, 11.4, 17);
        c.bezierCurveTo(14.6, 17, 16.4, 20.2, 16.8, 27.5);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.fillStyle = dark;
          c.beginPath();
          c.moveTo(4.2, 27.5);
          c.lineTo(7.4, 18.2);
          c.lineTo(10.2, 27.5);
          c.closePath();
          c.fill();
        }

        // Pointed back-hooded ranger head
        c.fillStyle = main;
        c.beginPath();
        c.moveTo(2.2, 10.6);
        c.bezierCurveTo(5.0, 7.6, 8.2, 5.6, 11.8, 6.4);
        c.bezierCurveTo(15.2, 7.2, 16.4, 10.8, 15.6, 14.2);
        c.bezierCurveTo(14.8, 16.8, 12.6, 17.6, 9.8, 17.0);
        c.bezierCurveTo(7.2, 16.4, 6.2, 13.6, 2.2, 10.6);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.fillStyle = dark;
          c.beginPath();
          c.moveTo(10.4, 10.4);
          c.bezierCurveTo(13.2, 10.4, 14.6, 12.0, 14.2, 14.4);
          c.bezierCurveTo(12.4, 15.4, 10.4, 14.6, 10.0, 12.6);
          c.closePath();
          c.fill();
        }

        // Large curved wooden bow with clean spacing
        c.strokeStyle = wood;
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(19.8, 5.2);
        c.bezierCurveTo(27.8 - pull * 0.4, 9.8, 27.8 - pull * 0.4, 22.2, 19.8, 26.8);
        c.stroke();
        c.strokeStyle = woodLight;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(20.6, 6.4);
        c.bezierCurveTo(26.6 - pull * 0.4, 10.6, 26.6 - pull * 0.4, 21.4, 20.6, 25.6);
        c.stroke();

        // Drawn bowstring (subtle "<" chevron) + wooden arrow + crisp team fletching + iron tip
        c.strokeStyle = iron;
        c.lineWidth = 1.15;
        c.beginPath();
        c.moveTo(19.6, 6.0);
        c.lineTo(16.8 - pull, 15.8);
        c.lineTo(19.6, 26.0);
        c.stroke();

        c.strokeStyle = wood;
        c.lineWidth = 2.1;
        c.beginPath();
        c.moveTo(15.0 - pull, 16.0);
        c.lineTo(27.2 - pull, 14.6);
        c.stroke();
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(13.6 - pull, 13.6);
        c.lineTo(17.4 - pull, 15.7);
        c.lineTo(14.2 - pull, 18.4);
        c.lineTo(15.2 - pull, 16.0);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = iron;
        c.strokeStyle = ironLight;
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(25.4 - pull, 12.0);
        c.lineTo(30.6 - pull, 14.2);
        c.lineTo(25.8 - pull, 17.0);
        c.closePath();
        c.fill();
        c.stroke();
        break;
      }

      case "cavalry": {
        // Side-profile galloping horse + knight rider + iron lance with team pennant
        c.save();
        c.translate(16, 16);
        c.scale(faceSign, 1);
        c.translate(-16, -16);

        const stride = u.isPreview ? 0 : Math.sin(u.walkPhase * 1.4) * 2.2;

        // Tail
        c.fillStyle = woodDark;
        c.beginPath();
        c.moveTo(6.4, 19.2);
        c.bezierCurveTo(3.4, 18.6, 1.8, 21.2, 2.8, 24.4);
        c.bezierCurveTo(4.4, 22.8, 5.8, 22.0, 7.4, 20.8);
        c.closePath();
        c.fill();

        // 4 tapered galloping legs (thick thigh -> narrow hoof)
        c.fillStyle = wood;
        c.beginPath();
        c.moveTo(7.6, 20.6); c.lineTo(10.2, 21.4); c.lineTo(6.4 - stride, 27.6); c.lineTo(4.6 - stride, 27.0);
        c.closePath(); c.fill();
        c.beginPath();
        c.moveTo(10.4, 21.4); c.lineTo(12.8, 21.8); c.lineTo(11.4 + stride * 0.5, 28.4); c.lineTo(9.6 + stride * 0.5, 28.2);
        c.closePath(); c.fill();
        c.fillStyle = woodLight;
        c.beginPath();
        c.moveTo(16.2, 20.8); c.lineTo(18.8, 20.4); c.lineTo(22.0 + stride, 27.0); c.lineTo(20.2 + stride, 27.6);
        c.closePath(); c.fill();
        c.fillStyle = wood;
        c.beginPath();
        c.moveTo(18.6, 19.8); c.lineTo(21.0, 19.0); c.lineTo(25.6 + stride * 0.6, 23.6); c.lineTo(24.2 + stride * 0.6, 24.8);
        c.closePath(); c.fill();
        // Hooves
        c.fillStyle = "#4E3120";
        for (const [hx, hy] of [
          [5.4 - stride, 27.4],
          [10.4 + stride * 0.5, 28.3],
          [21.2 + stride, 27.3],
          [25.0 + stride * 0.6, 24.2]
        ]) {
          c.beginPath(); c.arc(hx, hy, 1.1, 0, Math.PI * 2); c.fill();
        }

        // Horse body, graceful neck, pointed ear & clear unobstructed muzzle
        c.fillStyle = woodLight;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(6.2, 19.2);
        c.bezierCurveTo(6.4, 15.8, 10.6, 15.4, 15.8, 16.0);
        c.bezierCurveTo(18.2, 13.6, 19.8, 9.8, 21.8, 8.2);
        c.lineTo(22.8, 5.2);
        c.lineTo(24.3, 7.6);
        c.bezierCurveTo(26.2, 8.2, 27.6, 10.4, 28.4, 12.6);
        c.bezierCurveTo(28.6, 13.8, 27.0, 14.8, 25.4, 14.2);
        c.lineTo(23.4, 13.4);
        c.bezierCurveTo(22.4, 16.2, 21.8, 19.6, 19.6, 21.6);
        c.bezierCurveTo(16.6, 23.2, 9.8, 23.6, 6.2, 19.2);
        c.closePath();
        c.fill();
        c.stroke();

        // Mane
        c.fillStyle = woodDark;
        c.beginPath();
        c.moveTo(17.2, 15.2);
        c.bezierCurveTo(18.4, 12.4, 19.8, 9.8, 21.2, 8.6);
        c.bezierCurveTo(20.0, 11.4, 19.4, 13.6, 18.8, 15.4);
        c.closePath();
        c.fill();

        // Saddle cloth
        c.fillStyle = main;
        c.beginPath();
        c.moveTo(9.8, 16.0); c.lineTo(16.6, 16.0); c.lineTo(16.2, 20.6); c.lineTo(10.2, 20.6);
        c.closePath(); c.fill();

        // Knight rider matching infantry (shoulders + crested helm + T-visor)
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.15;
        c.beginPath();
        c.moveTo(9.2, 16.2);
        c.bezierCurveTo(9.2, 11.6, 10.8, 10.0, 13.4, 10.0);
        c.bezierCurveTo(16.0, 10.0, 17.6, 11.6, 17.6, 16.2);
        c.closePath();
        c.fill();
        c.stroke();

        c.fillStyle = dark;
        c.beginPath();
        c.moveTo(12.4, 4.2);
        c.bezierCurveTo(11.8, 2.2, 14.6, 1.8, 15.2, 4.0);
        c.lineTo(13.4, 4.8);
        c.closePath();
        c.fill();

        c.fillStyle = main;
        c.beginPath();
        c.moveTo(10.2, 8.6);
        c.bezierCurveTo(10.2, 5.2, 11.6, 4.2, 13.4, 4.2);
        c.bezierCurveTo(15.2, 4.2, 16.6, 5.2, 16.6, 8.6);
        c.bezierCurveTo(16.6, 10.2, 15.2, 11.2, 13.4, 11.2);
        c.bezierCurveTo(11.6, 11.2, 10.2, 10.2, 10.2, 8.6);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.strokeStyle = dark;
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(11.6, 7.8); c.lineTo(15.2, 7.8);
          c.moveTo(13.4, 7.8); c.lineTo(13.4, 10.2);
          c.stroke();
        }

        // Lance held low across rider's waist -> forward-up clear of horse head & muzzle
        c.strokeStyle = wood;
        c.lineWidth = 2.0;
        c.beginPath();
        c.moveTo(7.4, 18.6);
        c.lineTo(26.4, 15.8);
        c.stroke();
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 0.65;
        c.beginPath();
        c.moveTo(25.4, 16.2); c.lineTo(23.0, 20.6); c.lineTo(22.0, 16.8);
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = iron;
        c.strokeStyle = ironLight;
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(25.6, 14.0); c.lineTo(31.2, 15.0); c.lineTo(26.0, 17.8);
        c.closePath(); c.fill(); c.stroke();
        c.restore();
        break;
      }

      case "mage": {
        // Flowing robe
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(5.6, 28);
        c.bezierCurveTo(6.4, 20.8, 9.2, 17.2, 12.8, 17.2);
        c.bezierCurveTo(16.4, 17.2, 19.2, 20.8, 20.2, 28);
        c.closePath();
        c.fill();
        c.stroke();

        if (!flash) {
          c.fillStyle = dark;
          c.beginPath();
          c.moveTo(12.8, 17.2);
          c.bezierCurveTo(16.4, 17.2, 19.2, 20.8, 20.2, 28);
          c.lineTo(14.8, 28);
          c.closePath();
          c.fill();
        }

        // Shadowed collar under wide brim
        c.fillStyle = dark;
        c.beginPath();
        c.ellipse(12.8, 16.6, 3.4, 2.6, 0, 0, Math.PI * 2);
        c.fill();

        // Bent pointed wizard hat + brim + gold band
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.2;
        c.beginPath();
        c.ellipse(12.8, 14.8, 9.2, 2.7, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.moveTo(6.6, 14.4);
        c.bezierCurveTo(8.2, 9.4, 9.8, 6.4, 13.6, 3.6);
        c.bezierCurveTo(15.2, 2.4, 16.4, 3.4, 14.8, 5.2);
        c.bezierCurveTo(13.8, 6.4, 14.8, 9.4, 18.6, 14.4);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.strokeStyle = gold;
          c.lineWidth = 2.1;
          c.beginPath();
          c.moveTo(8.6, 12.2);
          c.quadraticCurveTo(12.8, 11.2, 16.8, 12.2);
          c.stroke();
        }

        // Long wooden staff + floating gold star
        c.strokeStyle = wood;
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(24.8, 27.8);
        c.lineTo(24.8, 10.2);
        c.stroke();
        c.strokeStyle = woodLight;
        c.lineWidth = 1.0;
        c.beginPath();
        c.moveTo(24.2, 26.5);
        c.lineTo(24.2, 11.0);
        c.stroke();
        c.save();
        c.translate(24.8, 8.4 + Math.sin(u.walkPhase * 2) * 1.1);
        c.fillStyle = gold;
        c.strokeStyle = paperEdge;
        c.lineWidth = 0.9;
        drawStar(c, 5.8, 2.4, 5);
        c.fill();
        c.stroke();
        c.fillStyle = paperEdge;
        c.beginPath();
        c.arc(0, 0, 1.8, 0, Math.PI * 2);
        c.fill();
        c.restore();
        break;
      }

      case "catapult": {
        // Side-profile wooden catapult A-frame + throwing arm + boulder + 2 spoked wheels
        c.save();
        c.translate(16, 16);
        c.scale(faceSign, 1);
        c.translate(-16, -16);

        const charge = (u.chargeRatio || 0);
        const recoil = (u.armRecoil || 0);
        const armTipX = 7.6 - charge * 2.2 + recoil * 18.0;
        const armTipY = 10.8 + charge * 2.8 - recoil * 4.5;

        // A-frame support
        c.strokeStyle = wood;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(15.8, 21.0);
        c.lineTo(21.4, 10.4);
        c.lineTo(24.6, 21.0);
        c.stroke();

        // Throwing arm
        c.strokeStyle = wood;
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(20.4, 21.0);
        c.lineTo(armTipX, armTipY);
        c.stroke();
        c.strokeStyle = woodLight;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(20.0, 20.4);
        c.lineTo(armTipX + 0.4, armTipY);
        c.stroke();

        // Cup + dark slate boulder (hidden immediately after whip recoil)
        c.strokeStyle = wood;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(armTipX - 3.6, armTipY + 0.6);
        c.quadraticCurveTo(armTipX, armTipY + 3.4, armTipX + 3.2, armTipY - 0.2);
        c.stroke();
        if (recoil < 0.25) {
          c.fillStyle = iron;
          c.strokeStyle = paperEdge;
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(armTipX - 0.2, armTipY - 2.6, 4.0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = ironLight;
          c.beginPath();
          c.arc(armTipX - 1.4, armTipY - 4.0, 1.4, 0, Math.PI * 2);
          c.fill();
        }

        // Long horizontal wooden chassis + team banner plate
        c.fillStyle = woodLight;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.2;
        roundRectPath(c, 3.8, 19.6, 24.2, 4.8, 2.0);
        c.fill();
        c.stroke();
        c.fillStyle = main;
        roundRectPath(c, 11.2, 19.8, 9.6, 4.4, 1.0);
        c.fill();

        // Two spoked side-profile wooden wheels
        for (const wx of [9.2, 23.4]) {
          c.fillStyle = wood;
          c.strokeStyle = paperEdge;
          c.lineWidth = 1.3;
          c.beginPath();
          c.arc(wx, 24.4, 4.6, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.fillStyle = COLORS.paperBg;
          c.beginPath();
          c.arc(wx, 24.4, 2.6, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = wood;
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(wx, 21.8);
          c.lineTo(wx, 27.0);
          c.moveTo(wx - 2.6, 24.4);
          c.lineTo(wx + 2.6, 24.4);
          c.stroke();
          c.fillStyle = iron;
          c.beginPath();
          c.arc(wx, 24.4, 1.2, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
        break;
      }

      case "dragon": {
        // Diagonal side-view dragon: scalloped bat wings, S-curved neck, horned head, spear tail
        c.save();
        c.translate(16, 16);
        c.scale(faceSign, 1);
        c.translate(-16, -16);

        const wingLift = Math.sin(u.walkPhase * 2.5) * 3.4;

        // Far mighty bat wing
        c.fillStyle = dark;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.0;
        c.beginPath();
        c.moveTo(12.4, 15.6);
        c.lineTo(4.6, 3.0 + wingLift);
        c.lineTo(10.2, 8.2 + wingLift * 0.65);
        c.lineTo(12.8, 4.2 + wingLift * 0.8);
        c.lineTo(15.8, 10.4 + wingLift * 0.45);
        c.lineTo(19.4, 7.6 + wingLift * 0.5);
        c.lineTo(17.6, 15.8);
        c.closePath();
        c.fill();
        c.stroke();

        // Stout majestic dragon body, thick chest, open-jaw head, twin horns & spear-tipped tail
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.15;
        c.beginPath();
        c.moveTo(2.2, 26.2);
        c.lineTo(4.4, 22.8);
        c.lineTo(6.2, 24.4);
        c.lineTo(7.6, 25.0);
        c.bezierCurveTo(9.6, 23.6, 10.2, 20.6, 11.8, 18.2);
        c.bezierCurveTo(13.8, 15.0, 17.6, 14.0, 20.4, 13.8);
        c.bezierCurveTo(21.8, 12.2, 22.2, 10.2, 23.4, 9.0);
        c.lineTo(21.2, 4.4);
        c.lineTo(24.2, 7.8);
        c.lineTo(25.6, 4.8);
        c.lineTo(26.0, 8.2);
        c.lineTo(30.6, 9.4);
        c.lineTo(27.6, 11.4);
        c.lineTo(30.0, 13.0);
        c.lineTo(25.2, 13.0);
        c.bezierCurveTo(24.6, 15.0, 24.0, 17.6, 22.0, 20.4);
        c.bezierCurveTo(19.8, 23.6, 15.0, 25.0, 10.2, 26.0);
        c.lineTo(7.2, 26.8);
        c.lineTo(5.2, 28.6);
        c.closePath();
        c.fill();
        c.stroke();

        // Chest/belly shading + open-jaw glowing mouth
        if (!flash) {
          c.fillStyle = dark;
          c.globalAlpha = 0.45;
          c.beginPath();
          c.moveTo(14.2, 23.8);
          c.bezierCurveTo(18.2, 22.6, 21.4, 20.2, 22.8, 16.6);
          c.bezierCurveTo(20.8, 18.2, 17.4, 20.4, 13.4, 22.2);
          c.closePath();
          c.fill();
          c.globalAlpha = 1;

          c.fillStyle = goldLight;
          c.beginPath();
          c.moveTo(26.6, 11.2);
          c.lineTo(29.6, 11.2);
          c.lineTo(27.6, 12.4);
          c.closePath();
          c.fill();
        }

        // Powerful broad foreground bat wing with scalloped membrane & rib lines
        c.fillStyle = main;
        c.strokeStyle = paperEdge;
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(13.6, 18.6);
        c.lineTo(5.6, 7.8 - wingLift * 0.8);
        c.lineTo(10.8, 11.4 - wingLift * 0.55);
        c.lineTo(13.4, 7.6 - wingLift * 0.65);
        c.lineTo(16.8, 13.2 - wingLift * 0.35);
        c.lineTo(19.6, 10.8 - wingLift * 0.4);
        c.lineTo(19.0, 19.0);
        c.quadraticCurveTo(16.2, 18.0, 13.6, 18.6);
        c.closePath();
        c.fill();
        c.stroke();
        if (!flash) {
          c.strokeStyle = dark;
          c.lineWidth = 1.05;
          c.beginPath();
          c.moveTo(6.4, 8.6 - wingLift * 0.72);
          c.lineTo(15.2, 17.2);
          c.moveTo(13.4, 8.6 - wingLift * 0.55);
          c.lineTo(16.4, 17.4);
          c.stroke();

          c.fillStyle = goldLight;
          c.beginPath();
          c.arc(25.6, 9.8, 1.25, 0, Math.PI * 2);
          c.fill();
        }
        // Glowing breath telegraph right before firing
        if (!u.isPreview && (u.chargeRatio || 0) > 0.52) {
          const glowP = (u.chargeRatio - 0.52) / 0.48;
          c.fillStyle = u.team === "p1"
            ? "rgba(120, 210, 255, " + (0.4 + glowP * 0.55) + ")"
            : "rgba(255, 226, 122, " + (0.4 + glowP * 0.55) + ")";
          c.beginPath();
          c.arc(30.4, 11.4, 2.2 + glowP * 3.4, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
        break;
      }
    }

    c.restore();

    // Slim damage HP bar only when hurt
    if (!u.isPreview && u.hpRatio != null && u.hpRatio < 0.999 && u.hpRatio > 0) {
      const bw = u.type === "dragon" ? 30 : 18;
      const by = u.y - (u.type === "dragon" ? 26 : 16);
      c.fillStyle = "rgba(44, 48, 58, 0.14)";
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
        ctx.strokeStyle = u.synergies.cavCharge ? "rgba(242, 183, 5, 0.55)"
          : u.team === "p1" ? "rgba(42, 106, 228, 0.42)" : "rgba(224, 82, 82, 0.42)";
        ctx.lineWidth = u.synergies.shieldWall ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + 4, u.radius + 3.5, u.radius * 0.52 + 2.2, 0, 0, Math.PI * 2);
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
        armRecoil: 0,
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
