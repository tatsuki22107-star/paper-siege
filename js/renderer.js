(function (global) {
  "use strict";

  const { COLORS, CONST } = global.PaperData;

  let canvas = null;
  let ctx = null;
  let bgCanvas = null;
  let resizeObserver = null;

  let width = 390;
  let height = 844;
  let dpr = 1;

  const insets = { topHud: 52, botHud: 52 };
  let layout = null;

  function setInsets(next) {
    if (typeof next.topHud === "number") insets.topHud = next.topHud;
    if (typeof next.botHud === "number") insets.botHud = next.botHud;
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

    const castleH = Math.max(32, Math.min(44, H * 0.052));
    const castleW = Math.min(W * 0.44, 176);

    const p2CastleY = topSafe + castleH * 0.5 + 10;
    const p1CastleY = H - botSafe - castleH * 0.5 - 10;

    // Mine node centered in each half (between castle and river)
    const mineRadius = Math.max(46, Math.min(68, Math.min(W * 0.165, (riverY - p2CastleY - castleH) * 0.34)));
    const p2MineY = (p2CastleY + castleH * 0.5 + riverY) * 0.52;
    const p1MineY = (riverY + p1CastleY - castleH * 0.5) * 0.48;

    // Placement grid 3 x 5 inside each half, with space for floating shop bar and center river pills
    const shopReserveP2 = 104;
    const shopReserveP1 = 104;
    const padX = Math.max(18, W * 0.055);
    const gridW = W - padX * 2;
    const cellW = gridW / CONST.GRID_COLS;

    const p2AvailTop = Math.max(p2CastleY + castleH * 0.5 + 12, topSafe + shopReserveP2);
    const p2AvailBot = riverY - 32;
    const p2GridH = Math.max(96, Math.min(180, p2AvailBot - p2AvailTop));
    const p2CellH = p2GridH / CONST.GRID_ROWS;
    const p2GridTop = p2AvailBot - p2GridH;

    const p1AvailTop = riverY + 32;
    const p1AvailBot = Math.min(p1CastleY - castleH * 0.5 - 12, H - botSafe - shopReserveP1);
    const p1GridH = Math.max(96, Math.min(180, p1AvailBot - p1AvailTop));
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
        left: padX,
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

  // Row 0 = 前衛（川寄り）, Row 2 = 後衛（自城寄り）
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
    // 2P: row 0 is closest to river (bottom row of upper grid)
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

  function buildBackgroundCache() {
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = Math.round(width * dpr);
    bgCanvas.height = Math.round(height * dpr);
    const c = bgCanvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = width;
    const H = height;
    const riverY = H * 0.5;

    // 1. Matte paper base
    c.fillStyle = COLORS.paperBg;
    c.fillRect(0, 0, W, H);

    // 2. Soft territory tints (top red, bottom blue)
    const topGrad = c.createLinearGradient(0, 0, 0, riverY);
    topGrad.addColorStop(0, "rgba(251, 230, 230, 0.72)");
    topGrad.addColorStop(0.55, "rgba(251, 230, 230, 0.22)");
    topGrad.addColorStop(1, "rgba(251, 230, 230, 0)");
    c.fillStyle = topGrad;
    c.fillRect(0, 0, W, riverY);

    const botGrad = c.createLinearGradient(0, riverY, 0, H);
    botGrad.addColorStop(0, "rgba(228, 236, 250, 0)");
    botGrad.addColorStop(0.45, "rgba(228, 236, 250, 0.24)");
    botGrad.addColorStop(1, "rgba(228, 236, 250, 0.72)");
    c.fillStyle = botGrad;
    c.fillRect(0, riverY, W, H - riverY);

    // 3. Minimal contour shapes (Mini Motorways vibe)
    c.fillStyle = COLORS.contourA;
    c.beginPath();
    c.ellipse(W * 0.14, H * 0.22, W * 0.28, H * 0.08, -0.22, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(W * 0.88, H * 0.78, W * 0.30, H * 0.085, -0.18, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = COLORS.contourB;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(W * 0.85, H * 0.18, W * 0.24, H * 0.065, 0.16, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(W * 0.16, H * 0.80, W * 0.22, H * 0.06, 0.2, 0, Math.PI * 2);
    c.stroke();

    // 4. Subtle paper grid
    const step = 32;
    c.strokeStyle = COLORS.paperGrid;
    c.lineWidth = 1;
    c.globalAlpha = 0.65;
    c.beginPath();
    for (let x = step; x < W; x += step) {
      c.moveTo(x + 0.5, 0);
      c.lineTo(x + 0.5, H);
    }
    for (let y = step; y < H; y += step) {
      c.moveTo(0, y + 0.5);
      c.lineTo(W, y + 0.5);
    }
    c.stroke();
    c.globalAlpha = 1;

    // 5. Gentle meandering river divider
    function riverPath(offsetY) {
      c.beginPath();
      c.moveTo(-20, riverY + offsetY);
      c.bezierCurveTo(
        W * 0.28, riverY - 14 + offsetY,
        W * 0.72, riverY + 14 + offsetY,
        W + 20, riverY + offsetY
      );
    }

    c.lineCap = "round";
    riverPath(0);
    c.strokeStyle = COLORS.riverEdge;
    c.lineWidth = 30;
    c.stroke();

    riverPath(0);
    c.strokeStyle = COLORS.river;
    c.lineWidth = 22;
    c.stroke();

    // 6. Minimal matte bridges across river (left, center, right)
    const bridgeXs = [W * 0.21, W * 0.5, W * 0.79];
    const bw = Math.min(46, W * 0.125);
    const bh = 38;
    for (let i = 0; i < bridgeXs.length; i++) {
      const bx = bridgeXs[i];
      const by = riverY + (i === 0 ? -4 : i === 2 ? 4 : 0);
      c.fillStyle = COLORS.shadow;
      roundRectPath(c, bx - bw * 0.5, by - bh * 0.5 + 3, bw, bh, 8);
      c.fill();

      c.fillStyle = COLORS.bridge;
      c.strokeStyle = COLORS.bridgeEdge;
      c.lineWidth = 1.5;
      roundRectPath(c, bx - bw * 0.5, by - bh * 0.5, bw, bh, 8);
      c.fill();
      c.stroke();
    }

    // 7. Tiny matte trees/pebbles along outer edges (purely decorative)
    const deco = [
      [W * 0.08, H * 0.37, 8, "#C9D4BA"],
      [W * 0.92, H * 0.35, 9, "#D2DBBE"],
      [W * 0.07, H * 0.64, 9, "#C9D4BA"],
      [W * 0.93, H * 0.62, 7.5, "#D2DBBE"],
      [W * 0.12, H * 0.42, 5.5, "#DCE3CE"],
      [W * 0.89, H * 0.57, 6, "#DCE3CE"]
    ];
    for (let i = 0; i < deco.length; i++) {
      const [tx, ty, tr, col] = deco[i];
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.arc(tx, ty + 2.5, tr, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.arc(tx, ty, tr, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawCastle(c, rect, team, hpRatio, hitFlash, pulseScale) {
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const w = rect.w;
    const h = rect.h;
    const x = rect.x;
    const y = rect.y;

    c.save();
    c.translate(x, y);
    c.scale(pulseScale, pulseScale);

    // Ground shadow
    c.fillStyle = COLORS.shadowStrong;
    roundRectPath(c, -w * 0.5, -h * 0.5 + 5, w, h, 14);
    c.fill();

    // Main wall body
    c.fillStyle = hitFlash > 0 ? "#FFFFFF" : pal.main;
    roundRectPath(c, -w * 0.5, -h * 0.5, w, h, 14);
    c.fill();

    // Inner bevel strip
    c.fillStyle = hitFlash > 0 ? "rgba(255,255,255,0.9)" : pal.dark;
    const bandY = team === "p1" ? h * 0.12 : -h * 0.5;
    roundRectPath(c, -w * 0.44, bandY, w * 0.88, h * 0.34, 9);
    c.fill();

    // Side turret circles
    const tx = w * 0.36;
    const ty = team === "p1" ? -h * 0.08 : h * 0.08;
    for (const s of [-1, 1]) {
      c.fillStyle = hitFlash > 0 ? "#FFFFFF" : "#FFFFFF";
      c.beginPath();
      c.arc(s * tx, ty, h * 0.24, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = hitFlash > 0 ? "#FFFFFF" : pal.dark;
      c.beginPath();
      c.arc(s * tx, ty, h * 0.12, 0, Math.PI * 2);
      c.fill();
    }

    // Center diamond emblem
    c.save();
    c.rotate(Math.PI * 0.25);
    c.fillStyle = hitFlash > 0 ? "#FFFFFF" : "rgba(255,255,255,0.92)";
    const es = h * 0.28;
    roundRectPath(c, -es * 0.5, -es * 0.5, es, es, 4);
    c.fill();
    c.restore();

    // Subtle slim HP bar along river-facing edge
    const bw = w * 0.72;
    const bh = 4.5;
    const by = team === "p1" ? -h * 0.5 - 8 : h * 0.5 + 3.5;
    c.fillStyle = "rgba(36, 41, 51, 0.10)";
    roundRectPath(c, -bw * 0.5, by, bw, bh, 3);
    c.fill();
    const clamped = Math.max(0, Math.min(1, hpRatio));
    if (clamped > 0) {
      c.fillStyle = pal.main;
      roundRectPath(c, -bw * 0.5, by, bw * clamped, bh, 3);
      c.fill();
    }

    c.restore();
  }

  function drawMineNode(c, node, team, playerState, timerRatio, isRotated, time) {
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const comeback = playerState.castleHp <= CONST.COMEBACK_HP;
    const r = node.r;
    const scale = Math.max(0.75, Math.min(1.28, playerState.mineScale || 1));

    c.save();
    c.translate(node.x, node.y);

    // Comeback soft aura
    if (comeback) {
      const pulse = 1 + Math.sin(time * 6) * 0.05;
      c.fillStyle = "rgba(240, 140, 46, 0.18)";
      c.beginPath();
      c.arc(0, 0, r * 1.24 * pulse, 0, Math.PI * 2);
      c.fill();
    }

    // Timer outer track
    const ringR = r + 11;
    c.strokeStyle = "rgba(36, 41, 51, 0.10)";
    c.lineWidth = 7;
    c.lineCap = "round";
    c.beginPath();
    c.arc(0, 0, ringR, 0, Math.PI * 2);
    c.stroke();

    // Timer active arc (smooth 60fps interpolation)
    const clamped = Math.max(0, Math.min(1, timerRatio));
    if (clamped > 0.001) {
      const startA = isRotated ? Math.PI * 0.5 : -Math.PI * 0.5;
      c.strokeStyle = comeback ? COLORS.comeback : pal.main;
      c.lineWidth = 7;
      c.beginPath();
      c.arc(0, 0, ringR, startA, startA + Math.PI * 2 * clamped);
      c.stroke();
    }

    // Spring-bouncing gold node
    c.scale(scale, scale);

    // Ground shadow
    c.fillStyle = COLORS.shadowStrong;
    c.beginPath();
    c.ellipse(0, 7, r * 0.96, r * 0.92, 0, 0, Math.PI * 2);
    c.fill();

    // Outer white cushion ring
    c.fillStyle = "#FFFFFF";
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();

    // Gold disc
    c.fillStyle = comeback ? "#F6A623" : COLORS.gold;
    c.beginPath();
    c.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    c.fill();

    // Soft highlight ring
    c.strokeStyle = "rgba(255, 255, 255, 0.55)";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, r * 0.67, -Math.PI * 0.85, Math.PI * 0.15);
    c.stroke();

    // Center diamond icon
    c.save();
    if (isRotated) c.rotate(Math.PI);
    c.fillStyle = comeback ? "#C25E00" : COLORS.goldDark;
    c.beginPath();
    c.moveTo(0, -r * 0.28);
    c.lineTo(r * 0.22, 0);
    c.lineTo(0, r * 0.28);
    c.lineTo(-r * 0.22, 0);
    c.closePath();
    c.fill();

    c.fillStyle = "#FFFFFF";
    c.font = "900 12px system-ui, -apple-system, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const incomeLabel = "+" + playerState.tapIncome + "G";
    c.fillText(incomeLabel, 0, r * 0.44);

    if (comeback) {
      c.fillStyle = "#C25E00";
      c.font = "900 10px system-ui, -apple-system, sans-serif";
      c.fillText("×1.3", 0, -r * 0.44);
    }
    c.restore();

    c.restore();
  }

  function drawBonusRing(c, bonus, time) {
    if (!bonus || !bonus.active) return;
    const pulse = 1 + Math.sin(time * 9) * 0.08;
    const r = bonus.r;
    const lifeRatio = Math.max(0, Math.min(1, bonus.ttl / bonus.maxTtl));

    c.save();
    c.translate(bonus.x, bonus.y);
    c.scale(pulse * bonus.spawnScale, pulse * bonus.spawnScale);

    // Expanding outer ring
    c.strokeStyle = "rgba(242, 183, 5, 0.35)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, r * (1.28 + Math.sin(time * 6) * 0.08), 0, Math.PI * 2);
    c.stroke();

    // Shadow
    c.fillStyle = COLORS.shadowStrong;
    c.beginPath();
    c.arc(0, 3, r, 0, Math.PI * 2);
    c.fill();

    // White + Gold ring
    c.fillStyle = "#FFFFFF";
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = COLORS.gold;
    c.beginPath();
    c.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = COLORS.goldDark;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, r * 0.92, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lifeRatio);
    c.stroke();

    c.fillStyle = "#FFFFFF";
    c.font = "900 10px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    if (bonus.team === "p2" && bonus.rotated) c.rotate(Math.PI);
    c.fillText("+" + bonus.value, 0, 0.5);

    c.restore();
  }

  function drawPlacementGrid(c, team, gridSlots, alpha, time, isCpu) {
    if (alpha <= 0.01) return;
    const pal = team === "p1" ? COLORS.blue : COLORS.red;

    c.save();
    c.globalAlpha = alpha;

    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let col = 0; col < CONST.GRID_COLS; col++) {
        const cell = getCellCenter(team, r, col);
        const pad = 3.5;
        const x = cell.x - cell.w * 0.5 + pad;
        const y = cell.y - cell.h * 0.5 + pad;
        const w = cell.w - pad * 2;
        const h = cell.h - pad * 2;

        const slot = gridSlots[r] && gridSlots[r][col];
        c.fillStyle = slot ? pal.soft : "rgba(255, 255, 255, 0.55)";
        c.strokeStyle = slot ? pal.main : "rgba(36, 41, 51, 0.10)";
        c.lineWidth = slot ? 1.5 : 1;
        roundRectPath(c, x, y, w, h, 10);
        c.fill();
        c.stroke();

        // Subtle front-row indicator line
        if (r === 0 && !slot) {
          c.fillStyle = pal.soft;
          const barY = team === "p1" ? y + 3 : y + h - 5;
          roundRectPath(c, x + w * 0.3, barY, w * 0.4, 2.5, 2);
          c.fill();
        }

        if (slot && !isCpu) {
          const bounce = slot.bounce != null ? slot.bounce : 1;
          drawSquadPreview(c, cell.x, cell.y, slot, team, bounce, time);
        } else if (slot && isCpu) {
          const bounce = slot.bounce != null ? slot.bounce : 1;
          drawSquadPreview(c, cell.x, cell.y, slot, team, bounce, time);
        }
      }
    }

    c.restore();
  }

  function getSquadOffsets(count, unitId) {
    if (count === 1) return [{ x: 0, y: 0 }];
    if (count === 2) return [{ x: -9, y: 0 }, { x: 9, y: 0 }];
    if (count === 3) {
      const spread = unitId === "shield" ? 9.5 : 9;
      return [{ x: 0, y: -5.5 }, { x: -spread, y: 6 }, { x: spread, y: 6 }];
    }
    return [
      { x: -8, y: -6 },
      { x: 8, y: -6 },
      { x: -8, y: 6 },
      { x: 8, y: 6 }
    ];
  }

  function drawSquadPreview(c, cx, cy, slot, team, bounce, time) {
    const unitDef = global.PaperData.UNIT_MAP[slot.type];
    if (!unitDef) return;
    const count = slot.survivor && slot.count ? slot.count : unitDef.squadSize;
    const offsets = getSquadOffsets(count, unitDef.id);
    const dir = team === "p1" ? -1 : 1; // face toward enemy

    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const oy = team === "p1" ? o.y : -o.y;
      drawUnitShape(c, {
        type: unitDef.id,
        team,
        x: cx + o.x,
        y: cy + oy,
        dir,
        scale: bounce * 0.86,
        walkPhase: time * 2.2 + i * 1.1,
        flash: 0,
        armRecoil: 0,
        hpRatio: slot.survivor ? (slot.hpRatio || 1) : 1,
        isPreview: true
      });
    }

    if (slot.survivor) {
      // Tiny green survival dot indicator
      c.fillStyle = COLORS.ready;
      c.beginPath();
      c.arc(cx + 18, cy - (team === "p1" ? 13 : -13), 3.2, 0, Math.PI * 2);
      c.fill();
    }
  }

  // ===== 7 Geometric Vector Units =====
  function drawUnitShape(c, u) {
    const pal = u.team === "p1" ? COLORS.blue : COLORS.red;
    const flash = u.flash > 0;
    const main = flash ? "#FFFFFF" : pal.main;
    const dark = flash ? "#FFFFFF" : pal.dark;
    const white = "#FFFFFF";
    const strokeDark = flash ? "#FFFFFF" : COLORS.text;
    const scale = u.scale || 1;
    const angle = u.dir < 0 ? 0 : Math.PI; // local -Y is forward (toward opponent)

    c.save();
    c.translate(u.x, u.y);

    // 1. Ground shadow (detached lower for flying dragon)
    if (u.type === "dragon") {
      const flap = Math.sin(u.walkPhase * 2.4);
      c.fillStyle = "rgba(36, 41, 51, 0.14)";
      c.beginPath();
      c.ellipse(0, 18 + flap * 1.5, 13 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      const rShadow = u.type === "catapult" ? 12 : u.type === "shield" ? 9.5 : 7.5;
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.ellipse(0, 4.5 * scale, rShadow * scale, (rShadow * 0.48) * scale, 0, 0, Math.PI * 2);
      c.fill();
    }

    // Subtle waddle bob while walking
    const bob = u.isPreview ? 0 : Math.abs(Math.sin(u.walkPhase)) * (u.type === "dragon" ? 2.5 : 1.8);
    c.translate(0, -bob);
    c.scale(scale, scale);

    // Cavalry motion trail behind body
    if (u.type === "cavalry" && !u.isPreview) {
      c.save();
      c.rotate(angle);
      c.fillStyle = pal.soft;
      c.beginPath();
      c.moveTo(0, 4);
      c.lineTo(-6, 17);
      c.lineTo(0, 13);
      c.lineTo(6, 17);
      c.closePath();
      c.fill();
      c.restore();
    }

    c.rotate(angle);

    switch (u.type) {
      case "infantry": {
        // Diagonal sword line
        c.strokeStyle = strokeDark;
        c.lineWidth = 2.2;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(4.5, 2.5);
        c.lineTo(9.5, -8.5);
        c.stroke();

        // Body circle
        c.fillStyle = main;
        c.beginPath();
        c.arc(0, 0, 6.8, 0, Math.PI * 2);
        c.fill();

        // Highlight dot
        if (!flash) {
          c.fillStyle = "rgba(255,255,255,0.48)";
          c.beginPath();
          c.arc(-2.1, -2.2, 2.1, 0, Math.PI * 2);
          c.fill();
        }

        // Small round shield
        c.fillStyle = white;
        c.strokeStyle = main;
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(-5.6, -1.8, 3.3, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      case "shield": {
        // Larger rounded capsule body
        c.fillStyle = main;
        roundRectPath(c, -8.2, -5.2, 16.4, 10.6, 5.2);
        c.fill();

        // Inner highlight
        if (!flash) {
          c.fillStyle = "rgba(255,255,255,0.34)";
          roundRectPath(c, -5.4, -2.2, 6, 3.2, 1.6);
          c.fill();
        }

        // Thick curved front shield arc
        c.strokeStyle = strokeDark;
        c.lineWidth = 3.2;
        c.lineCap = "round";
        c.beginPath();
        c.arc(0, 2.5, 11.2, -Math.PI * 0.78, -Math.PI * 0.22);
        c.stroke();

        c.strokeStyle = white;
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(0, 2.5, 11.2, -Math.PI * 0.73, -Math.PI * 0.27);
        c.stroke();
        break;
      }

      case "archer": {
        // Front bow arc
        c.strokeStyle = strokeDark;
        c.lineWidth = 2.0;
        c.lineCap = "round";
        c.beginPath();
        c.arc(0, 0.5, 9.2, -Math.PI * 0.76, -Math.PI * 0.24);
        c.stroke();

        // Bowstring
        c.strokeStyle = "rgba(36, 41, 51, 0.35)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-6.2, -5.8);
        c.lineTo(6.2, -5.8);
        c.stroke();

        // Body circle
        c.fillStyle = main;
        c.beginPath();
        c.arc(0, 0, 6.2, 0, Math.PI * 2);
        c.fill();

        if (!flash) {
          c.fillStyle = "rgba(255,255,255,0.45)";
          c.beginPath();
          c.arc(-1.8, -1.8, 1.8, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      case "cavalry": {
        // Streamlined chevron / teardrop spearhead
        c.fillStyle = main;
        c.beginPath();
        c.moveTo(0, -11.5);
        c.quadraticCurveTo(8.5, -1, 7.2, 8.2);
        c.lineTo(0, 4.2);
        c.lineTo(-7.2, 8.2);
        c.quadraticCurveTo(-8.5, -1, 0, -11.5);
        c.closePath();
        c.fill();

        if (!flash) {
          c.fillStyle = "rgba(255,255,255,0.45)";
          c.beginPath();
          c.moveTo(0, -8.5);
          c.lineTo(3.2, 1.5);
          c.lineTo(0, -0.5);
          c.lineTo(-3.2, 1.5);
          c.closePath();
          c.fill();
        }
        break;
      }

      case "mage": {
        // Body circle
        c.fillStyle = main;
        c.beginPath();
        c.arc(0, 0, 7.2, 0, Math.PI * 2);
        c.fill();

        // Inner white ring
        c.strokeStyle = white;
        c.lineWidth = 1.9;
        c.beginPath();
        c.arc(0, 0, 3.6, 0, Math.PI * 2);
        c.stroke();

        // Orbiting light orb
        const oa = u.walkPhase * 1.9;
        const ox = Math.cos(oa) * 10.2;
        const oy = Math.sin(oa) * 10.2;
        c.fillStyle = COLORS.gold;
        c.beginPath();
        c.arc(ox, oy, 2.7, 0, Math.PI * 2);
        c.fill();

        const ox2 = Math.cos(oa + Math.PI) * 9.5;
        const oy2 = Math.sin(oa + Math.PI) * 9.5;
        c.fillStyle = white;
        c.strokeStyle = main;
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(ox2, oy2, 2.0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      case "catapult": {
        // Side wheels
        c.fillStyle = strokeDark;
        roundRectPath(c, -11.5, -5.5, 3.4, 11, 1.6);
        c.fill();
        roundRectPath(c, 8.1, -5.5, 3.4, 11, 1.6);
        c.fill();

        // Rounded cart body
        c.fillStyle = main;
        roundRectPath(c, -8.5, -7.2, 17, 14.4, 4.5);
        c.fill();

        // Flexing arm line
        const flex = (u.armRecoil || 0) * 6;
        c.strokeStyle = strokeDark;
        c.lineWidth = 3.0;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(0, 6);
        c.quadraticCurveTo(0, -1, 0, -10.5 + flex);
        c.stroke();

        // Stone cup
        c.fillStyle = white;
        c.strokeStyle = strokeDark;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(0, -10.5 + flex, 3.5, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        break;
      }

      case "dragon": {
        const wing = Math.sin(u.walkPhase * 2.5) * 4.5;
        // Smooth flapping triangle wings
        c.fillStyle = main;
        c.beginPath();
        c.moveTo(0, -13);
        c.lineTo(18, 2 + wing);
        c.lineTo(7, 4.5 + wing * 0.4);
        c.lineTo(0, 12);
        c.lineTo(-7, 4.5 + wing * 0.4);
        c.lineTo(-18, 2 + wing);
        c.closePath();
        c.fill();

        // Darker wing tips
        c.fillStyle = dark;
        c.beginPath();
        c.moveTo(10, -2 + wing * 0.3);
        c.lineTo(18, 2 + wing);
        c.lineTo(8.5, 4 + wing * 0.4);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(-10, -2 + wing * 0.3);
        c.lineTo(-18, 2 + wing);
        c.lineTo(-8.5, 4 + wing * 0.4);
        c.closePath();
        c.fill();

        // Inner crest highlight
        if (!flash) {
          c.fillStyle = "rgba(255,255,255,0.45)";
          c.beginPath();
          c.moveTo(0, -10);
          c.lineTo(5, 1.5);
          c.lineTo(0, -1);
          c.lineTo(-5, 1.5);
          c.closePath();
          c.fill();
        }

        // Golden head jewel
        c.fillStyle = COLORS.gold;
        c.beginPath();
        c.arc(0, -10.5, 2.8, 0, Math.PI * 2);
        c.fill();
        break;
      }
    }

    c.restore();

    // Very slim damage bar only when damaged in battle
    if (!u.isPreview && u.hpRatio != null && u.hpRatio < 0.999 && u.hpRatio > 0) {
      const bw = u.type === "dragon" ? 26 : 14;
      const by = u.y - (u.type === "dragon" ? 20 : 12);
      c.fillStyle = "rgba(36, 41, 51, 0.16)";
      roundRectPath(c, u.x - bw * 0.5, by, bw, 2.5, 1.5);
      c.fill();
      c.fillStyle = pal.main;
      roundRectPath(c, u.x - bw * 0.5, by, bw * Math.max(0, u.hpRatio), 2.5, 1.5);
      c.fill();
    }
  }

  function drawProjectile(c, p) {
    const t = p.t; // 0 -> 1
    const pal = p.team === "p1" ? COLORS.blue : COLORS.red;

    if (p.kind === "arrow") {
      const x = p.sx + (p.tx - p.sx) * t;
      const y = p.sy + (p.ty - p.sy) * t;
      const prevT = Math.max(0, t - 0.22);
      const px = p.sx + (p.tx - p.sx) * prevT;
      const py = p.sy + (p.ty - p.sy) * prevT;

      // Ground shadow
      c.strokeStyle = COLORS.shadow;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(px, py + 5);
      c.lineTo(x, y + 5);
      c.stroke();

      // White trail
      c.strokeStyle = "rgba(255,255,255,0.82)";
      c.lineWidth = 2.4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(x, y);
      c.stroke();

      // Tiny colored tip
      c.fillStyle = pal.dark;
      c.beginPath();
      c.arc(x, y, 2.2, 0, Math.PI * 2);
      c.fill();
      return;
    }

    if (p.kind === "orb") {
      const x = p.sx + (p.tx - p.sx) * t;
      const y = p.sy + (p.ty - p.sy) * t;
      c.fillStyle = COLORS.shadow;
      c.beginPath();
      c.ellipse(x, y + 6, 4.5, 2.5, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = pal.main;
      c.beginPath();
      c.arc(x, y, 5.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.beginPath();
      c.arc(x, y, 2.4, 0, Math.PI * 2);
      c.fill();
      return;
    }

    if (p.kind === "rock") {
      const x = p.sx + (p.tx - p.sx) * t;
      const groundY = p.sy + (p.ty - p.sy) * t;
      const arcH = Math.max(46, Math.min(92, p.dist * 0.34));
      const lift = Math.sin(t * Math.PI) * arcH;
      const y = groundY - lift;

      // Detached ground shadow
      const sScale = 1 - Math.sin(t * Math.PI) * 0.38;
      c.fillStyle = "rgba(36, 41, 51, 0.16)";
      c.beginPath();
      c.ellipse(x, groundY, 7.5 * sScale, 4.2 * sScale, 0, 0, Math.PI * 2);
      c.fill();

      // Flying boulder
      const rScale = 1 + Math.sin(t * Math.PI) * 0.35;
      c.fillStyle = "#5B606A";
      c.beginPath();
      c.arc(x, y, 6.2 * rScale, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#8C919B";
      c.beginPath();
      c.arc(x - 1.8, y - 1.8, 2.6 * rScale, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawFlame(c, f) {
    const a = Math.max(0, 1 - f.age / f.maxAge);
    const grad = c.createLinearGradient(f.sx, f.sy, f.tx, f.ty);
    const mainCol = f.team === "p1" ? "rgba(64, 165, 255, " : "rgba(246, 118, 52, ";
    grad.addColorStop(0, "rgba(255, 244, 180, " + (a * 0.95) + ")");
    grad.addColorStop(0.55, mainCol + (a * 0.78) + ")");
    grad.addColorStop(1, mainCol + "0)");

    c.save();
    c.strokeStyle = grad;
    c.lineWidth = (10 + (1 - a) * 14) * a + 3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(f.sx, f.sy);
    c.lineTo(f.tx, f.ty);
    c.stroke();
    c.restore();
  }

  function render(state) {
    if (!ctx || !bgCanvas || !layout) return;
    const L = layout;

    ctx.save();
    // Micro-shake only when castle is hit
    if (state.shake > 0.01) {
      const sx = (Math.random() * 2 - 1) * state.shake;
      const sy = (Math.random() * 2 - 1) * state.shake;
      ctx.translate(sx, sy);
    }

    // Cached paper background
    ctx.drawImage(bgCanvas, 0, 0, L.width, L.height);

    // Castles
    drawCastle(
      ctx,
      L.p2Castle,
      "p2",
      state.players.p2.castleHp / CONST.CASTLE_MAX_HP,
      state.players.p2.castleFlash,
      state.players.p2.castleScale || 1
    );
    drawCastle(
      ctx,
      L.p1Castle,
      "p1",
      state.players.p1.castleHp / CONST.CASTLE_MAX_HP,
      state.players.p1.castleFlash,
      state.players.p1.castleScale || 1
    );

    // Phase 2 Grid (fade in/out smoothly)
    if (state.gridAlpha > 0.01 && state.phase !== "title") {
      drawPlacementGrid(ctx, "p2", state.players.p2.grid, state.gridAlpha, state.time, state.mode === "cpu");
      drawPlacementGrid(ctx, "p1", state.players.p1.grid, state.gridAlpha, state.time, false);
    }

    // Phase 1 Gold Mines (also visible during tap_countdown so players can aim)
    if (state.mineAlpha > 0.01 && (state.phase === "tap" || state.phase === "tap_countdown")) {
      ctx.save();
      ctx.globalAlpha = state.mineAlpha;
      const timerRatio = state.phase === "tap_countdown" ? 1 : Math.max(0, Math.min(1, state.timer / CONST.TAP_DURATION));
      drawMineNode(ctx, L.p2Mine, "p2", state.players.p2, timerRatio, state.mode === "2p", state.time);
      drawMineNode(ctx, L.p1Mine, "p1", state.players.p1, timerRatio, false, state.time);
      if (state.phase === "tap") {
        if (state.bonusP2 && state.bonusP2.active) drawBonusRing(ctx, state.bonusP2, state.time);
        if (state.bonusP1 && state.bonusP1.active) drawBonusRing(ctx, state.bonusP1, state.time);
      }
      ctx.restore();
    }

    // Battle / Demo Units (ground first, then flying dragons)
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
        hpRatio: u.hp / u.maxHp,
        isPreview: false
      });
    }

    // Flame beams
    for (let i = 0; i < state.flames.length; i++) {
      drawFlame(ctx, state.flames[i]);
    }

    // Projectiles
    for (let i = 0; i < state.projectiles.length; i++) {
      drawProjectile(ctx, state.projectiles[i]);
    }

    // Flying dragons above projectiles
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
        hpRatio: u.hp / u.maxHp,
        isPreview: false
      });
    }

    // Ripples & Shockwaves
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

    // Flying coins to gold pill
    for (let i = 0; i < state.coins.length; i++) {
      const cn = state.coins[i];
      const t = cn.age / cn.maxAge;
      const ease = 1 - Math.pow(1 - t, 3);
      const cx = (cn.sx + cn.tx) * 0.5 + cn.curveX;
      const cy = (cn.sy + cn.ty) * 0.5 - cn.arc;
      const inv = 1 - ease;
      const x = inv * inv * cn.sx + 2 * inv * ease * cx + ease * ease * cn.tx;
      const y = inv * inv * cn.sy + 2 * inv * ease * cy + ease * ease * cn.ty;
      const s = 1 - t * 0.25;

      ctx.fillStyle = COLORS.shadow;
      ctx.beginPath();
      ctx.arc(x, y + 2.5, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = COLORS.goldDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Soft floating particles (minimal geometric dots)
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      const p = pt.age / pt.maxAge;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating +G texts
    for (let i = 0; i < state.floats.length; i++) {
      const fl = state.floats[i];
      const p = fl.age / fl.maxAge;
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8));
      ctx.translate(fl.x, fl.y + (fl.rotated ? 16 * ease : -20 * ease));
      if (fl.rotated) ctx.rotate(Math.PI);
      ctx.font = "900 " + (fl.size || 13) + "px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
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
