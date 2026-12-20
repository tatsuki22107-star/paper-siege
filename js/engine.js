(function (global) {
  "use strict";

  const { COLORS, CONST, UNITS, UNIT_MAP, CPU_CONFIG, MAPS, MAP_BY_ID, SYNERGIES, getMineCost, getRoundMult, getTapIncome } = global.PaperData;
  const Sound = global.PaperSound;
  const Renderer = global.PaperRenderer;

  let rafId = null;
  let lastTs = 0;
  let onStateChange = null;
  let goldTargetGetter = null;
  let nextUnitUid = 1;
  let uiEmitAccum = 0;
  let lastCountdownShown = 0;

  function makeEmptyGrid() {
    const g = [];
    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      g.push(new Array(CONST.GRID_COLS).fill(null));
    }
    return g;
  }

  function makePlayer(team) {
    return {
      team,
      gold: CONST.START_GOLD,
      castleHp: CONST.CASTLE_MAX_HP,
      castleFlash: 0,
      castleScale: 1,
      castleScaleVel: 0,
      mineLevel: 0,
      mineScale: 1,
      mineScaleVel: 0,
      tapIncome: getTapIncome(0, 1, CONST.CASTLE_MAX_HP),
      selectedUnit: "infantry",
      ready: false,
      grid: makeEmptyGrid(),
      goldPop: 0
    };
  }

  const state = {
    phase: "title", // title | tap_countdown | tap | place | countdown | battle | ko_slow | intermission | result
    mode: "2p",     // 2p | cpu
    difficulty: "normal",
    selectedMap: "random", // random | three | single | twin
    mapId: "three",
    round: 1,
    timer: 0,
    time: 0,
    timeScale: 1,
    hitstop: 0,
    koTimer: 0,
    dashActive: false,
    dashTimer: 0,
    dashBannerAge: 0,
    winner: null,   // p1 | p2 | draw
    intermissionInfo: null,
    bridgeFlags: [],
    synergies: {
      p1: { links: [], cellMap: {}, counts: { shieldWall: 0, supportFire: 0, cavCharge: 0 } },
      p2: { links: [], cellMap: {}, counts: { shieldWall: 0, supportFire: 0, cavCharge: 0 } }
    },
    prevSynergyKeys: { p1: {}, p2: {} },
    synergyPulses: [],
    smokeParticles: [],
    dustParticles: [],
    shatterPieces: [],
    stats: {
      p1: { taps: 0, tapTime: 0, goldEarned: 0, flagGold: 0, damageByUnit: {} },
      p2: { taps: 0, tapTime: 0, goldEarned: 0, flagGold: 0, damageByUnit: {} }
    },
    mineAlpha: 0,
    gridAlpha: 0,
    shake: 0,
    bonusP1: null,
    bonusP2: null,
    bonusSpawnedP1: 0,
    bonusSpawnedP2: 0,
    nextBonusAtP1: 4,
    nextBonusAtP2: 4,
    cpuTapAccum: 0,
    cpuPlacedThisRound: false,
    demoTimer: 0,
    demoEndDelay: 0,
    demoLastMap: null,
    demoLastPair: null,
    players: {
      p1: makePlayer("p1"),
      p2: makePlayer("p2")
    },
    units: [],
    projectiles: [],
    flames: [],
    slashes: [],
    ripples: [],
    coins: [],
    particles: [],
    floats: []
  };

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function getMapDef() {
    return MAP_BY_ID[state.mapId] || MAPS[0];
  }

  function getRiverYAt(L, xRatio) {
    // Gentle sine approximation matching the bezier river curve
    return L.riverY + Math.sin((xRatio - 0.5) * Math.PI * 1.15) * 4.5;
  }

  function getBridgesWorld() {
    const L = Renderer.getLayout();
    const map = getMapDef();
    return map.bridges.map(function (b) {
      return {
        id: b.id,
        xRatio: b.xRatio,
        x: L.width * b.xRatio,
        y: getRiverYAt(L, b.xRatio),
        w: b.width,
        flagBonus: b.flagBonus || 0
      };
    });
  }

  function pickClosestBridge(x, bridges) {
    let best = bridges[0];
    let bestD = Infinity;
    for (let i = 0; i < bridges.length; i++) {
      const d = Math.abs(x - bridges[i].x);
      if (d < bestD) {
        bestD = d;
        best = bridges[i];
      }
    }
    return best;
  }

  function resetBridgeFlags() {
    const map = getMapDef();
    state.bridgeFlags = map.bridges
      .filter(function (b) { return (b.flagBonus || 0) > 0; })
      .map(function (b) {
        return {
          id: b.id,
          xRatio: b.xRatio,
          width: b.width,
          flagBonus: b.flagBonus,
          progress: 0, // -1 (p2 red) .. 0 (neutral) .. +1 (p1 blue)
          owner: null,
          popScale: 1,
          popVel: 0
        };
      });
  }

  function pickRandomMapId() {
    return MAPS[Math.floor(Math.random() * MAPS.length)].id;
  }

  function makeEmptyStats() {
    return { taps: 0, tapTime: 0, goldEarned: 0, flagGold: 0, damageByUnit: {} };
  }

  function setSelectedMap(choice) {
    if (choice === "random" || MAP_BY_ID[choice]) {
      state.selectedMap = choice;
      if (state.phase === "title") {
        initDemoBattle();
      }
      emitUI(true);
    }
  }

  function setMap(mapId) {
    if (MAP_BY_ID[mapId]) {
      state.mapId = mapId;
      resetBridgeFlags();
      emitUI(true);
    }
  }

  function computeGridSynergies(grid) {
    const links = [];
    const cellMap = {};
    const counts = { shieldWall: 0, supportFire: 0, cavCharge: 0 };

    function ensureCell(r, c) {
      const key = r + ":" + c;
      if (!cellMap[key]) cellMap[key] = { shieldWall: false, supportFire: false, cavCharge: false };
      return cellMap[key];
    }

    // 1. 盾の壁: adjacent shields in the same row -> damage taken -20%
    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let c = 0; c < CONST.GRID_COLS - 1; c++) {
        const a = grid[r][c];
        const b = grid[r][c + 1];
        if (a && b && a.type === "shield" && b.type === "shield") {
          ensureCell(r, c).shieldWall = true;
          ensureCell(r, c + 1).shieldWall = true;
          links.push({ kind: "shieldWall", r1: r, c1: c, r2: r, c2: c + 1 });
        }
      }
    }

    // 2. 騎馬連携: adjacent cavalry in the same row -> attack interval -15%
    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let c = 0; c < CONST.GRID_COLS - 1; c++) {
        const a = grid[r][c];
        const b = grid[r][c + 1];
        if (a && b && a.type === "cavalry" && b.type === "cavalry") {
          ensureCell(r, c).cavCharge = true;
          ensureCell(r, c + 1).cavCharge = true;
          links.push({ kind: "cavCharge", r1: r, c1: c, r2: r, c2: c + 1 });
        }
      }
    }

    // 3. 援護射撃: archer/mage behind any melee unit in the same column -> range +26
    for (let r = 1; r < CONST.GRID_ROWS; r++) {
      for (let c = 0; c < CONST.GRID_COLS; c++) {
        const back = grid[r][c];
        if (!back || (back.type !== "archer" && back.type !== "mage")) continue;
        for (let fr = r - 1; fr >= 0; fr--) {
          const front = grid[fr][c];
          if (front && (front.type === "infantry" || front.type === "shield" || front.type === "cavalry")) {
            ensureCell(r, c).supportFire = true;
            links.push({ kind: "supportFire", r1: r, c1: c, r2: fr, c2: c });
            break;
          }
        }
      }
    }

    const keys = Object.keys(cellMap);
    for (let i = 0; i < keys.length; i++) {
      const f = cellMap[keys[i]];
      if (f.shieldWall) counts.shieldWall += 1;
      if (f.supportFire) counts.supportFire += 1;
      if (f.cavCharge) counts.cavCharge += 1;
    }

    return { links, cellMap, counts };
  }

  function refreshSynergies(allowFx) {
    const nextP1 = computeGridSynergies(state.players.p1.grid);
    const nextP2 = computeGridSynergies(state.players.p2.grid);
    if (allowFx && state.phase === "place") {
      let opened = false;
      for (const [team, syn] of [["p1", nextP1], ["p2", nextP2]]) {
        const prev = state.prevSynergyKeys[team] || {};
        const cur = {};
        for (let i = 0; i < syn.links.length; i++) {
          const lk = syn.links[i];
          const k = lk.kind + ":" + lk.r1 + ":" + lk.c1 + ":" + lk.r2 + ":" + lk.c2;
          cur[k] = true;
          if (!prev[k]) {
            opened = true;
            state.synergyPulses.push({
              team,
              kind: lk.kind,
              r1: lk.r1, c1: lk.c1,
              r2: lk.r2, c2: lk.c2,
              age: 0,
              maxAge: 0.42
            });
            const s1 = state.players[team].grid[lk.r1] && state.players[team].grid[lk.r1][lk.c1];
            const s2 = state.players[team].grid[lk.r2] && state.players[team].grid[lk.r2][lk.c2];
            if (s1) s1.bounceAge = 0.06;
            if (s2) s2.bounceAge = 0.06;
          }
        }
        state.prevSynergyKeys[team] = cur;
      }
      if (opened && Sound.playSynergy) {
        Sound.playSynergy();
      }
    } else {
      for (const [team, syn] of [["p1", nextP1], ["p2", nextP2]]) {
        const cur = {};
        for (let i = 0; i < syn.links.length; i++) {
          const lk = syn.links[i];
          cur[lk.kind + ":" + lk.r1 + ":" + lk.c1 + ":" + lk.r2 + ":" + lk.c2] = true;
        }
        state.prevSynergyKeys[team] = cur;
      }
    }
    state.synergies.p1 = nextP1;
    state.synergies.p2 = nextP2;
  }

  function refreshTapIncomes() {
    for (const key of ["p1", "p2"]) {
      const p = state.players[key];
      p.tapIncome = getTapIncome(p.mineLevel, state.round, p.castleHp);
    }
  }

  function clearFx() {
    state.projectiles.length = 0;
    state.flames.length = 0;
    state.slashes.length = 0;
    state.ripples.length = 0;
    state.coins.length = 0;
    state.particles.length = 0;
    state.floats.length = 0;
    state.synergyPulses.length = 0;
    state.smokeParticles.length = 0;
    state.dustParticles.length = 0;
    state.shatterPieces.length = 0;
  }

  const DEMO_THEMES = [
    {
      id: "allstar",
      label: "総力乱戦",
      squads: [
        { type: "shield", count: 2, row: 0 },
        { type: "infantry", count: 2, row: 0 },
        { type: "cavalry", count: 2, row: 0 },
        { type: "archer", count: 2, row: 2 },
        { type: "mage", count: 2, row: 2 },
        { type: "catapult", count: 1, row: 2 },
        { type: "dragon", count: 1, row: 1 }
      ]
    },
    {
      id: "cavalry_rush",
      label: "騎馬突撃",
      squads: [
        { type: "cavalry", count: 3, row: 0 },
        { type: "cavalry", count: 2, row: 0 },
        { type: "cavalry", count: 2, row: 1 },
        { type: "infantry", count: 2, row: 0 },
        { type: "archer", count: 2, row: 2 },
        { type: "archer", count: 2, row: 2 }
      ]
    },
    {
      id: "siege_wall",
      label: "盾壁包囲",
      squads: [
        { type: "shield", count: 3, row: 0 },
        { type: "shield", count: 2, row: 0 },
        { type: "shield", count: 2, row: 0 },
        { type: "catapult", count: 1, row: 2 },
        { type: "catapult", count: 1, row: 2 },
        { type: "mage", count: 2, row: 1 }
      ]
    },
    {
      id: "sky_duel",
      label: "竜と対空弓",
      squads: [
        { type: "dragon", count: 1, row: 1 },
        { type: "dragon", count: 1, row: 1 },
        { type: "archer", count: 3, row: 2 },
        { type: "archer", count: 2, row: 2 },
        { type: "shield", count: 2, row: 0 },
        { type: "infantry", count: 2, row: 0 }
      ]
    },
    {
      id: "swarms",
      label: "歩兵大行進",
      squads: [
        { type: "infantry", count: 3, row: 0 },
        { type: "infantry", count: 3, row: 0 },
        { type: "infantry", count: 2, row: 1 },
        { type: "shield", count: 2, row: 0 },
        { type: "archer", count: 2, row: 2 },
        { type: "archer", count: 2, row: 2 },
        { type: "mage", count: 1, row: 2 }
      ]
    },
    {
      id: "mage_storm",
      label: "魔法陣戦",
      squads: [
        { type: "shield", count: 2, row: 0 },
        { type: "shield", count: 2, row: 0 },
        { type: "mage", count: 2, row: 1 },
        { type: "mage", count: 2, row: 2 },
        { type: "mage", count: 2, row: 2 },
        { type: "catapult", count: 1, row: 2 },
        { type: "cavalry", count: 2, row: 1 }
      ]
    }
  ];

  function shuffleArr(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function pickDemoMapId() {
    if (state.selectedMap && state.selectedMap !== "random") return state.selectedMap;
    const pool = MAPS.filter(function (m) { return m.id !== state.demoLastMap; });
    const src = pool.length > 0 ? pool : MAPS;
    return src[Math.floor(Math.random() * src.length)].id;
  }

  function pickDemoThemePair() {
    const p1Idx = Math.floor(Math.random() * DEMO_THEMES.length);
    let p2Idx;
    // Favor asymmetric matchups (~75%) so every skirmish feels unpredictable
    if (Math.random() < 0.75) {
      const offset = 1 + Math.floor(Math.random() * (DEMO_THEMES.length - 1));
      p2Idx = (p1Idx + offset) % DEMO_THEMES.length;
    } else {
      p2Idx = p1Idx;
    }
    const pairKey = DEMO_THEMES[p1Idx].id + ":" + DEMO_THEMES[p2Idx].id;
    if (pairKey === state.demoLastPair) {
      p2Idx = (p2Idx + 1) % DEMO_THEMES.length;
    }
    state.demoLastPair = DEMO_THEMES[p1Idx].id + ":" + DEMO_THEMES[p2Idx].id;
    return { p1: DEMO_THEMES[p1Idx], p2: DEMO_THEMES[p2Idx] };
  }

  function initDemoBattle() {
    state.units.length = 0;
    clearFx();
    state.mapId = pickDemoMapId();
    state.demoLastMap = state.mapId;
    state.timeScale = 1;
    state.hitstop = 0;
    state.koTimer = 0;
    state.demoEndDelay = 0;
    resetBridgeFlags();
    state.players.p1 = makePlayer("p1");
    state.players.p2 = makePlayer("p2");
    state.players.p1.castleHp = CONST.CASTLE_MAX_HP;
    state.players.p2.castleHp = CONST.CASTLE_MAX_HP;

    const L = Renderer.getLayout();
    const pair = pickDemoThemePair();
    const preferredCols = state.mapId === "single"
      ? [1, 2, 3, 0, 4]
      : state.mapId === "twin"
        ? [0, 1, 3, 4, 2]
        : [0, 1, 2, 3, 4];

    for (const team of ["p1", "p2"]) {
      const theme = pair[team];
      const used = {};
      for (let i = 0; i < theme.squads.length; i++) {
        const sq = theme.squads[i];
        const def = UNIT_MAP[sq.type];
        if (!def) continue;
        // Prefer bridge-aligned columns with randomized order for organic variety
        const colOrder = shuffleArr(preferredCols.slice(0, state.mapId === "three" ? 5 : 4))
          .concat(shuffleArr(preferredCols.slice(state.mapId === "three" ? 5 : 4)));
        let chosenRow = sq.row;
        let chosenCol = colOrder[0];
        let found = false;
        const rowTry = [sq.row, 1, 0, 2];
        for (let ri = 0; ri < rowTry.length && !found; ri++) {
          const r = rowTry[ri];
          for (let ci = 0; ci < colOrder.length; ci++) {
            const c = colOrder[ci];
            const key = r + ":" + c;
            if (!used[key]) {
              used[key] = true;
              chosenRow = r;
              chosenCol = c;
              found = true;
              break;
            }
          }
        }
        const cell = Renderer.getCellCenter(team, chosenRow, chosenCol);
        const jitterX = (Math.random() - 0.5) * 14;
        const jitterY = (Math.random() - 0.5) * 10;
        const count = sq.count;
        for (let k = 0; k < count; k++) {
          const spread = (count === 1) ? 0 : (k - (count - 1) * 0.5) * 15;
          const stagY = (count === 3 && k === 1) ? (team === "p1" ? -9 : 9) : 0;
          state.units.push(createUnitEntity(
            team,
            def,
            cell.x + jitterX + spread,
            cell.y + jitterY + stagY,
            chosenRow,
            chosenCol,
            null
          ));
        }
      }
    }
    state.demoTimer = 0;
    if (L) state.shake = 0;
  }

  function createUnitEntity(team, def, x, y, originRow, originCol, savedHp, synFlags) {
    const sf = synFlags || { shieldWall: false, supportFire: false, cavCharge: false };
    const range = def.range + (sf.supportFire ? SYNERGIES.supportFire.rangeBonus : 0);
    const cooldown = def.cooldown * (sf.cavCharge ? SYNERGIES.cavCharge.cooldownMult : 1);
    const damageTakenMult = sf.shieldWall ? SYNERGIES.shieldWall.damageTakenMult : 1;
    return {
      uid: nextUnitUid++,
      team,
      type: def.id,
      x,
      y,
      originRow,
      originCol,
      hp: savedHp != null ? Math.max(1, Math.min(def.hp, savedHp)) : def.hp,
      maxHp: def.hp,
      atk: def.atk,
      range,
      speed: def.speed,
      cooldown,
      cdLeft: Math.random() * cooldown * 0.45,
      radius: def.radius,
      flying: def.flying,
      ranged: def.ranged,
      aoe: def.aoe,
      cavResist: def.cavResist,
      vsRanged: def.vsRanged,
      castleMult: def.castleMult,
      damageTakenMult,
      synergies: sf,
      projectile: def.projectile,
      walkPhase: Math.random() * Math.PI * 2,
      spawnScale: 0.2,
      spawnAge: 0,
      flash: 0,
      armRecoil: 0,
      chargeRatio: 0,
      dustTimer: Math.random() * 0.14,
      vyKnock: 0
    };
  }

  function emitUI(force) {
    if (!onStateChange) return;
    if (force) {
      uiEmitAccum = 0;
      onStateChange(state);
      return;
    }
    uiEmitAccum = 0;
    onStateChange(state);
  }

  function init(callbacks) {
    onStateChange = callbacks && callbacks.onStateChange ? callbacks.onStateChange : null;
    goldTargetGetter = callbacks && callbacks.getGoldTarget ? callbacks.getGoldTarget : null;
    initDemoBattle();
    emitUI(true);
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function setDifficulty(diff) {
    if (CPU_CONFIG[diff]) {
      state.difficulty = diff;
      emitUI(true);
    }
  }

  function startMatch(mode, forcedMapId) {
    state.mode = mode === "cpu" ? "cpu" : "2p";
    if (forcedMapId && MAP_BY_ID[forcedMapId]) {
      state.mapId = forcedMapId;
    } else if (state.selectedMap && state.selectedMap !== "random" && MAP_BY_ID[state.selectedMap]) {
      state.mapId = state.selectedMap;
    } else {
      state.mapId = pickRandomMapId();
    }
    state.round = 1;
    state.winner = null;
    state.intermissionInfo = null;
    state.timeScale = 1;
    state.hitstop = 0;
    state.koTimer = 0;
    state.stats = { p1: makeEmptyStats(), p2: makeEmptyStats() };
    state.units.length = 0;
    clearFx();
    state.players.p1 = makePlayer("p1");
    state.players.p2 = makePlayer("p2");
    state.stats.p1.goldEarned = CONST.START_GOLD;
    state.stats.p2.goldEarned = CONST.START_GOLD;
    resetBridgeFlags();
    refreshSynergies(false);
    state.shake = 0;
    state.mineAlpha = 0;
    state.gridAlpha = 0;
    enterTapCountdownPhase();
  }

  function enterTapCountdownPhase() {
    state.phase = "tap_countdown";
    state.timer = CONST.TAP_COUNTDOWN_DURATION;
    state.dashActive = false;
    state.dashTimer = 0;
    state.bonusP1 = null;
    state.bonusP2 = null;
    lastCountdownShown = 4;
    refreshTapIncomes();
    emitUI(true);
  }

  function startNextRound() {
    if (state.phase !== "intermission") return false;
    state.round += 1;
    state.intermissionInfo = null;
    enterTapCountdownPhase();
    return true;
  }

  function goToTitle() {
    state.phase = "title";
    state.winner = null;
    state.bonusP1 = null;
    state.bonusP2 = null;
    state.mineAlpha = 0;
    state.gridAlpha = 0;
    initDemoBattle();
    emitUI(true);
  }

  function enterTapPhase() {
    state.phase = "tap";
    state.timer = CONST.TAP_DURATION;
    state.dashActive = false;
    state.dashTimer = 0;
    state.players.p1.ready = false;
    state.players.p2.ready = false;
    state.bonusP1 = null;
    state.bonusP2 = null;
    state.bonusSpawnedP1 = 0;
    state.bonusSpawnedP2 = 0;
    state.nextBonusAtP1 = 3.0 + Math.random() * 2.4;
    state.nextBonusAtP2 = 3.0 + Math.random() * 2.4;
    state.cpuTapAccum = 0;
    state.cpuPlacedThisRound = false;
    refreshTapIncomes();
    emitUI(true);
  }

  function enterPlacePhase() {
    state.phase = "place";
    state.timer = 0;
    state.bonusP1 = null;
    state.bonusP2 = null;
    // Clear lingering +G tap popups so the bridge flag is crisp immediately on entering Phase 2
    state.floats.length = 0;
    state.coins.length = 0;
    state.players.p1.ready = false;
    state.players.p2.ready = false;
    state.cpuPlacedThisRound = false;
    refreshTapIncomes();
    refreshSynergies();
    if (state.mode === "cpu") {
      // CPU builds quietly during Phase 2 so it never slows down the player
      runCpuPlacement();
      refreshSynergies();
      state.players.p2.ready = true;
    }
    emitUI(true);
  }

  function enterCountdownPhase() {
    state.phase = "countdown";
    state.timer = CONST.COUNTDOWN_DURATION;
    lastCountdownShown = 4;
    emitUI(true);
  }

  function enterBattlePhase() {
    state.phase = "battle";
    state.timer = CONST.BATTLE_DURATION;
    state.dashActive = false;
    state.dashTimer = 0;
    state.dashBannerAge = 0;
    state.units.length = 0;
    state.projectiles.length = 0;
    state.flames.length = 0;
    state.slashes.length = 0;
    refreshSynergies();

    // Spawn squads from both grids
    for (const team of ["p1", "p2"]) {
      const p = state.players[team];
      const synMap = state.synergies[team].cellMap;
      for (let r = 0; r < CONST.GRID_ROWS; r++) {
        for (let c = 0; c < CONST.GRID_COLS; c++) {
          const slot = p.grid[r][c];
          if (!slot) continue;
          const def = UNIT_MAP[slot.type];
          if (!def) continue;
          const synFlags = synMap[r + ":" + c] || null;
          const cell = Renderer.getCellCenter(team, r, c);
          if (slot.survivor && slot.savedUnits && slot.savedUnits.length > 0) {
            for (let i = 0; i < slot.savedUnits.length; i++) {
              const sv = slot.savedUnits[i];
              const ox = (i - (slot.savedUnits.length - 1) * 0.5) * 14;
              const oy = ((i % 2) - 0.5) * 8;
              state.units.push(createUnitEntity(team, def, cell.x + ox, cell.y + oy, r, c, sv.hp, synFlags));
            }
          } else {
            const count = def.squadSize;
            for (let i = 0; i < count; i++) {
              let ox = 0;
              let oy = 0;
              if (count === 2) {
                ox = (i === 0 ? -10 : 10);
              } else if (count === 3) {
                if (i === 0) { ox = 0; oy = team === "p1" ? -6 : 6; }
                else if (i === 1) { ox = -10; oy = team === "p1" ? 6 : -6; }
                else { ox = 10; oy = team === "p1" ? 6 : -6; }
              } else if (count === 4) {
                ox = i % 2 === 0 ? -9 : 9;
                oy = i < 2 ? -6 : 6;
              }
              state.units.push(createUnitEntity(team, def, cell.x + ox, cell.y + oy, r, c, null, synFlags));
            }
          }
        }
      }
    }

    // If neither team has any units, skip cleanly to next Phase 1
    if (state.units.length === 0) {
      finishRoundAndAdvance();
      return;
    }

    emitUI(true);
  }

  function finishRoundAndAdvance() {
    // Save surviving units back onto each team's grid
    const aliveCounts = { p1: 0, p2: 0 };
    for (const team of ["p1", "p2"]) {
      const p = state.players[team];
      const nextGrid = makeEmptyGrid();
      const grouped = {};
      for (let i = 0; i < state.units.length; i++) {
        const u = state.units[i];
        if (u.team !== team || u.hp <= 0) continue;
        aliveCounts[team] += 1;
        const key = u.originRow + ":" + u.originCol + ":" + u.type;
        if (!grouped[key]) {
          grouped[key] = { row: u.originRow, col: u.originCol, type: u.type, units: [] };
        }
        grouped[key].units.push({ hp: u.hp, maxHp: u.maxHp });
      }
      const list = Object.values(grouped);
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        const def = UNIT_MAP[g.type];
        if (!def) continue;
        let rr = g.row;
        let cc = g.col;
        if (rr < 0 || rr >= CONST.GRID_ROWS || cc < 0 || cc >= CONST.GRID_COLS || nextGrid[rr][cc]) {
          const empty = findFirstEmptyCell(nextGrid, def.ranged);
          if (!empty) continue;
          rr = empty.row;
          cc = empty.col;
        }
        const totalHp = g.units.reduce(function (s, x) { return s + x.hp; }, 0);
        const totalMax = def.hp * def.squadSize;
        nextGrid[rr][cc] = {
          type: g.type,
          cost: def.cost,
          bounce: 1,
          bounceAge: 1,
          survivor: true,
          count: g.units.length,
          hpRatio: Math.max(0.1, Math.min(1, totalHp / totalMax)),
          savedUnits: g.units
        };
      }
      p.grid = nextGrid;
    }

    state.units.length = 0;
    state.projectiles.length = 0;
    state.flames.length = 0;

    if (state.players.p1.castleHp <= 0 || state.players.p2.castleHp <= 0) {
      enterKoSlow();
      return;
    }

    // Award bridge flag capture bonus gold before intermission
    let flagBonusP1 = 0;
    let flagBonusP2 = 0;
    for (let i = 0; i < state.bridgeFlags.length; i++) {
      const fl = state.bridgeFlags[i];
      if (fl.owner === "p1") {
        flagBonusP1 += fl.flagBonus;
        state.players.p1.gold += fl.flagBonus;
        state.stats.p1.goldEarned += fl.flagBonus;
        state.stats.p1.flagGold += fl.flagBonus;
      } else if (fl.owner === "p2") {
        flagBonusP2 += fl.flagBonus;
        state.players.p2.gold += fl.flagBonus;
        state.stats.p2.goldEarned += fl.flagBonus;
        state.stats.p2.flagGold += fl.flagBonus;
      }
    }
    refreshSynergies(false);

    state.intermissionInfo = {
      finishedRound: state.round,
      nextRound: state.round + 1,
      p1Alive: aliveCounts.p1,
      p2Alive: aliveCounts.p2,
      p1Hp: Math.max(0, Math.round(state.players.p1.castleHp)),
      p2Hp: Math.max(0, Math.round(state.players.p2.castleHp)),
      flagBonusP1,
      flagBonusP2
    };
    resetBridgeFlags();
    state.phase = "intermission";
    state.dashActive = false;
    state.dashTimer = 0;
    Sound.playOk(false);
    emitUI(true);
  }

  function spawnCastleShatter(team) {
    const L = Renderer.getLayout();
    const c = team === "p1" ? L.p1Castle : L.p2Castle;
    const pal = team === "p1" ? COLORS.blue : COLORS.red;
    const palette = [pal.main, pal.dark, COLORS.paperWhite, COLORS.gold, "#9AA3B2"];
    for (let i = 0; i < 34; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
      const spd = 65 + Math.random() * 190;
      state.shatterPieces.push({
        x: c.x + (Math.random() - 0.5) * c.w * 0.72,
        y: c.y + (Math.random() - 0.5) * c.h * 0.65,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * (team === "p1" ? 1 : -1) - 35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        w: 6 + Math.random() * 9,
        h: 5 + Math.random() * 7,
        shape: i % 3, // 0: rect, 1: tri, 2: circle
        color: palette[i % palette.length],
        age: 0,
        maxAge: 1.5 + Math.random() * 0.8
      });
    }
  }

  function enterKoSlow() {
    if (state.phase === "ko_slow" || state.phase === "result") return;
    state.phase = "ko_slow";
    state.koTimer = 1.1;
    state.timeScale = 0.22;
    state.shake = 5.5;
    if (state.players.p1.castleHp <= 0) spawnCastleShatter("p1");
    if (state.players.p2.castleHp <= 0) spawnCastleShatter("p2");
    if (Sound.playCastleFall) Sound.playCastleFall();
    else Sound.playWin();
    emitUI(true);
  }

  function getMatchSummary() {
    function buildSide(team) {
      const st = state.stats[team] || makeEmptyStats();
      const tapRate = st.tapTime > 0.2 ? (st.taps / st.tapTime) : 0;
      let mvpId = null;
      let mvpDmg = 0;
      const keys = Object.keys(st.damageByUnit || {});
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const d = st.damageByUnit[k];
        if (d > mvpDmg) {
          mvpDmg = d;
          mvpId = k;
        }
      }
      const mvpDef = mvpId ? UNIT_MAP[mvpId] : null;
      return {
        taps: st.taps,
        tapRate: Number(tapRate.toFixed(1)),
        goldEarned: Math.round(st.goldEarned),
        flagGold: Math.round(st.flagGold),
        mvpId,
        mvpName: mvpDef ? mvpDef.name : "—",
        mvpSvg: mvpDef ? mvpDef.iconSvg : "",
        mvpDamage: Math.round(mvpDmg)
      };
    }
    const mapDef = getMapDef();
    return {
      round: state.round,
      mapId: state.mapId,
      mapName: mapDef ? mapDef.name : "",
      p1: buildSide("p1"),
      p2: buildSide("p2")
    };
  }

  function declareWinner() {
    state.phase = "result";
    state.timeScale = 1;
    state.koTimer = 0;
    const hp1 = state.players.p1.castleHp;
    const hp2 = state.players.p2.castleHp;
    if (hp1 <= 0 && hp2 <= 0) state.winner = "draw";
    else if (hp2 <= 0) state.winner = "p1";
    else state.winner = "p2";
    if (state.shatterPieces.length === 0) Sound.playWin();

    // Gentle celebratory geometric burst
    const L = Renderer.getLayout();
    const color = state.winner === "p1" ? COLORS.blue.main : state.winner === "p2" ? COLORS.red.main : COLORS.gold;
    for (let i = 0; i < 26; i++) {
      const a = (Math.PI * 2 * i) / 26;
      const spd = 70 + Math.random() * 140;
      state.particles.push({
        x: L.width * 0.5,
        y: L.height * 0.5,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 3.5 + Math.random() * 3.5,
        color: i % 3 === 0 ? COLORS.gold : color,
        age: 0,
        maxAge: 0.9 + Math.random() * 0.45
      });
    }
    emitUI(true);
  }

  function findFirstEmptyCell(grid, preferBack) {
    const rows = preferBack ? [2, 1, 0] : [0, 1, 2];
    const cols = state.mapId === "twin" ? [1, 3, 0, 4, 2] : [2, 1, 3, 0, 4];
    for (const r of rows) {
      for (const c of cols) {
        if (!grid[r][c]) return { row: r, col: c };
      }
    }
    return null;
  }

  // ===== Actions =====
  function spawnCoinFly(team, sx, sy, count) {
    const L = Renderer.getLayout();
    let tx = L.width * 0.72;
    let ty = team === "p1" ? L.height - 26 : 26;
    if (goldTargetGetter) {
      const tgt = goldTargetGetter(team);
      if (tgt) {
        tx = tgt.x;
        ty = tgt.y;
      }
    }
    const n = Math.min(3, count || 1);
    for (let i = 0; i < n; i++) {
      state.coins.push({
        sx,
        sy,
        tx,
        ty,
        curveX: (Math.random() - 0.5) * 80,
        arc: (team === "p1" ? 45 : -45) + (Math.random() - 0.5) * 28,
        age: -i * 0.035,
        maxAge: 0.46
      });
    }
  }

  function tapMine(team, px, py) {
    if (state.phase !== "tap") return false;
    const p = state.players[team];
    const L = Renderer.getLayout();
    const mine = team === "p1" ? L.p1Mine : L.p2Mine;

    // Check bonus ring first
    const bonus = team === "p1" ? state.bonusP1 : state.bonusP2;
    if (bonus && bonus.active && px != null && py != null) {
      const dx = px - bonus.x;
      const dy = py - bonus.y;
      if (dx * dx + dy * dy <= (bonus.r + 14) * (bonus.r + 14)) {
        claimBonus(team);
        return true;
      }
    }

    const income = p.tapIncome;
    p.gold += income;
    state.stats[team].taps += 1;
    state.stats[team].goldEarned += income;
    p.goldPop = 1;

    // Spring impulse on mine node
    p.mineScale = 0.87;
    p.mineScaleVel = 4.2;

    const fxX = px != null ? (mine.x * 0.65 + px * 0.35) : mine.x;
    const fxY = py != null ? (mine.y * 0.65 + py * 0.35) : mine.y;
    const isHiddenCpuTap = state.mode === "cpu" && team === "p2";

    if (!isHiddenCpuTap) {
      state.ripples.push({
        x: mine.x,
        y: mine.y,
        r0: mine.r * 0.72,
        r1: mine.r * 1.48,
        color: p.castleHp <= CONST.COMEBACK_HP ? COLORS.comeback : COLORS.gold,
        lineWidth: 4,
        alpha: 0.58,
        age: 0,
        maxAge: 0.38
      });

      spawnCoinFly(team, fxX, fxY, 1);

      const floatAngle = (team === "p1" ? -Math.PI * 0.5 : Math.PI * 0.5) + (Math.random() - 0.5) * 1.45;
      const floatR = mine.r * (0.98 + Math.random() * 0.22);
      state.floats.push({
        x: mine.x + Math.cos(floatAngle) * floatR,
        y: mine.y + Math.sin(floatAngle) * floatR,
        text: "+" + income + "G",
        color: COLORS.goldDark,
        size: 13,
        rotated: team === "p2" && state.mode === "2p",
        age: 0,
        maxAge: 0.5
      });
    }

    Sound.playTap(team);
    emitUI(true);
    return true;
  }

  function claimBonus(team) {
    const bonus = team === "p1" ? state.bonusP1 : state.bonusP2;
    if (!bonus || !bonus.active) return false;
    const p = state.players[team];
    const val = bonus.value;
    p.gold += val;
    state.stats[team].goldEarned += val;
    p.goldPop = 1;
    bonus.active = false;

    state.ripples.push({
      x: bonus.x,
      y: bonus.y,
      r0: bonus.r * 0.5,
      r1: bonus.r * 2.4,
      color: COLORS.gold,
      lineWidth: 5,
      alpha: 0.85,
      age: 0,
      maxAge: 0.48
    });
    spawnCoinFly(team, bonus.x, bonus.y, 3);
    state.floats.push({
      x: bonus.x,
      y: bonus.y,
      text: "+" + val + "G!",
      color: COLORS.goldDark,
      size: 16,
      rotated: team === "p2" && state.mode === "2p",
      age: 0,
      maxAge: 0.78
    });
    Sound.playBonus();
    emitUI(true);
    return true;
  }

  function selectUnit(team, unitId) {
    if (!UNIT_MAP[unitId]) return;
    state.players[team].selectedUnit = unitId;
    Sound.playPlace();
    emitUI(true);
  }

  function upgradeMine(team) {
    if (state.phase !== "place") return false;
    const p = state.players[team];
    if (p.ready) return false;
    const cost = getMineCost(p.mineLevel);
    if (p.gold < cost) return false;
    p.gold -= cost;
    p.mineLevel += 1;
    refreshTapIncomes();
    p.goldPop = 1;
    const L = Renderer.getLayout();
    const c = team === "p1" ? L.p1Castle : L.p2Castle;
    state.floats.push({
      x: c.x,
      y: c.y + (team === "p1" ? -42 : 42),
      text: "鉱山 Lv" + (p.mineLevel + 1),
      color: COLORS.goldDark,
      size: 14,
      rotated: team === "p2" && state.mode === "2p",
      age: 0,
      maxAge: 0.75
    });
    Sound.playUpgrade();
    emitUI(true);
    return true;
  }

  function handleGridTap(team, row, col) {
    if (state.phase !== "place") return false;
    const p = state.players[team];
    if (p.ready) return false;
    if (row < 0 || row >= CONST.GRID_ROWS || col < 0 || col >= CONST.GRID_COLS) return false;

    const existing = p.grid[row][col];
    const cell = Renderer.getCellCenter(team, row, col);

    if (existing) {
      // Refund full cost and remove unit smoothly
      const refund = existing.cost != null ? existing.cost : (UNIT_MAP[existing.type] ? UNIT_MAP[existing.type].cost : 0);
      p.gold += refund;
      p.grid[row][col] = null;
      p.goldPop = 1;
      refreshSynergies(false);
      state.ripples.push({
        x: cell.x,
        y: cell.y,
        r0: 10,
        r1: 28,
        color: COLORS.gold,
        lineWidth: 2.5,
        alpha: 0.55,
        age: 0,
        maxAge: 0.32
      });
      state.floats.push({
        x: cell.x,
        y: cell.y,
        text: "+" + refund + "G",
        color: COLORS.goldDark,
        size: 12,
        rotated: team === "p2" && state.mode === "2p",
        age: 0,
        maxAge: 0.55
      });
      Sound.playRefund();
      emitUI(true);
      return true;
    }

    const def = UNIT_MAP[p.selectedUnit];
    if (!def || p.gold < def.cost) return false;
    p.gold -= def.cost;
    p.grid[row][col] = {
      type: def.id,
      cost: def.cost,
      bounce: 0.01,
      bounceAge: 0,
      survivor: false,
      count: def.squadSize,
      hpRatio: 1,
      savedUnits: null
    };
    refreshSynergies(true);
    state.ripples.push({
      x: cell.x,
      y: cell.y,
      r0: 8,
      r1: 30,
      color: team === "p1" ? COLORS.blue.main : COLORS.red.main,
      lineWidth: 2.5,
      alpha: 0.45,
      age: 0,
      maxAge: 0.3
    });
    Sound.playPlace();
    emitUI(true);
    return true;
  }

  function toggleReady(team) {
    if (state.phase !== "place") return false;
    const p = state.players[team];
    p.ready = !p.ready;

    if (state.players.p1.ready && state.players.p2.ready) {
      Sound.playOk(true);
      enterCountdownPhase();
    } else {
      Sound.playOk(false);
      emitUI(true);
    }
    return true;
  }

  function handleCanvasTap(px, py) {
    if (state.phase === "title" || state.phase === "result" || state.phase === "countdown" || state.phase === "battle") {
      return false;
    }
    const L = Renderer.getLayout();
    const isP1Side = py >= L.riverY;
    const team = isP1Side ? "p1" : "p2";
    if (state.mode === "cpu" && team === "p2") return false;

    if (state.phase === "tap") {
      return tapMine(team, px, py);
    }
    if (state.phase === "place") {
      const hit = Renderer.hitTestGrid(team, px, py);
      if (hit) return handleGridTap(team, hit.row, hit.col);
    }
    return false;
  }

  // ===== CPU AI =====
  function runCpuTap(dt) {
    if (state.mode !== "cpu" || state.phase !== "tap") return;
    const cfg = CPU_CONFIG[state.difficulty] || CPU_CONFIG.normal;
    state.cpuTapAccum += dt * cfg.tapRate * (1 - cfg.tapJitter * 0.5 + Math.random() * cfg.tapJitter);
    while (state.cpuTapAccum >= 1) {
      state.cpuTapAccum -= 1;
      const L = Renderer.getLayout();
      const ox = (Math.random() - 0.5) * L.p2Mine.r * 0.9;
      const oy = (Math.random() - 0.5) * L.p2Mine.r * 0.9;
      tapMine("p2", L.p2Mine.x + ox, L.p2Mine.y + oy);
    }
    if (state.bonusP2 && state.bonusP2.active && state.bonusP2.ttl < state.bonusP2.maxTtl - 0.7) {
      if (Math.random() < dt * cfg.bonusChance * 2.2) {
        claimBonus("p2");
      }
    }
  }

  function runCpuPlacement() {
    if (state.cpuPlacedThisRound) return;
    state.cpuPlacedThisRound = true;
    const cfg = CPU_CONFIG[state.difficulty] || CPU_CONFIG.normal;
    const p = state.players.p2;

    // Upgrade mine up to round-scaled goal while keeping reserve gold for defense
    const mineTarget = cfg.mineGoalBase + Math.floor((state.round - 1) * 0.65);
    const maxBuyPerRound = state.difficulty === "easy" ? 1 : 2;
    let mineBought = 0;
    while (p.mineLevel < mineTarget && state.round <= 5 && mineBought < maxBuyPerRound) {
      const cost = getMineCost(p.mineLevel);
      const reserve = state.difficulty === "easy" ? 45 : 60;
      if (p.gold >= cost + reserve && Math.random() < cfg.mineChance) {
        p.gold -= cost;
        p.mineLevel += 1;
        mineBought += 1;
        refreshTapIncomes();
      } else {
        break;
      }
    }

    // Track frontline vs backline balance so CPU builds sensible formations
    let frontCount = 0;
    let backCount = 0;
    for (let r = 0; r < CONST.GRID_ROWS; r++) {
      for (let c = 0; c < CONST.GRID_COLS; c++) {
        const sl = p.grid[r][c];
        if (!sl) continue;
        const d = UNIT_MAP[sl.type];
        if (d && d.ranged) backCount += 1;
        else frontCount += 1;
      }
    }

    // Buy units until out of gold or grid full
    let guard = 0;
    while (guard < 24) {
      guard += 1;
      const affordable = UNITS.filter(function (u) { return u.cost <= p.gold; });
      if (affordable.length === 0) break;

      let chosen = null;
      if (Math.random() < cfg.smartOrder) {
        if (state.difficulty !== "easy" && p.gold >= 1000) {
          chosen = UNIT_MAP.dragon;
        } else {
          const wantFront = frontCount <= backCount;
          const rolePool = affordable.filter(function (u) {
            return wantFront ? (!u.ranged || u.id === "dragon") : u.ranged;
          });
          const pool = rolePool.length > 0 ? rolePool : affordable;
          pool.sort(function (a, b) { return b.cost - a.cost; });
          const top = pool.slice(0, Math.min(2, pool.length));
          chosen = top[Math.floor(Math.random() * top.length)];
        }
      } else {
        chosen = affordable[Math.floor(Math.random() * affordable.length)];
      }

      const empty = findFirstEmptyCell(p.grid, chosen.preferRow === 2);
      if (!empty) break;

      p.gold -= chosen.cost;
      p.grid[empty.row][empty.col] = {
        type: chosen.id,
        cost: chosen.cost,
        bounce: 0.01,
        bounceAge: 0,
        survivor: false,
        count: chosen.squadSize,
        hpRatio: 1,
        savedUnits: null
      };
      if (chosen.ranged) backCount += 1;
      else frontCount += 1;
    }
  }

  // ===== Battle Simulation =====
  function canTarget(attacker, defender) {
    if (defender.hp <= 0 || defender.team === attacker.team) return false;
    // Dragons fly: melee units cannot hit them
    if (defender.flying && !attacker.ranged) return false;
    return true;
  }

  function applyDamageToUnit(attacker, target, baseDamage, isDemo) {
    let dmg = baseDamage;
    if (attacker.type === "cavalry" && target.ranged) {
      dmg *= attacker.vsRanged;
    }
    if (attacker.type === "cavalry" && target.type === "shield") {
      dmg *= target.cavResist;
    }
    if (target.damageTakenMult && target.damageTakenMult !== 1) {
      dmg *= target.damageTakenMult;
    }
    const prevHp = target.hp;
    target.hp -= dmg;
    if (!isDemo && state.stats[attacker.team]) {
      const dealt = Math.max(0, Math.min(prevHp, dmg));
      state.stats[attacker.team].damageByUnit[attacker.type] =
        (state.stats[attacker.team].damageByUnit[attacker.type] || 0) + dealt;
    }
    target.flash = 0.06; // 60ms soft white flash
    // Gentle knockback away from attacker
    const dir = attacker.team === "p1" ? -1 : 1;
    target.y += dir * (target.type === "shield" ? 1.5 : 3.2);

    if (!isDemo) Sound.playHit();

    if (target.hp <= 0) {
      const pal = target.team === "p1" ? COLORS.blue : COLORS.red;
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 55;
        state.particles.push({
          x: target.x,
          y: target.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 2.2 + Math.random() * 2.2,
          color: i === 0 ? "#FFFFFF" : pal.main,
          age: 0,
          maxAge: 0.34 + Math.random() * 0.16
        });
      }
    }
  }

  function applyDamageToCastle(attacker, enemyTeam, dmg, isDemo) {
    if (isDemo) return;
    const ep = state.players[enemyTeam];
    if (ep.castleHp <= 0) return;
    const dealt = Math.max(1, Math.round(dmg * attacker.castleMult));
    const prevHp = ep.castleHp;
    ep.castleHp = Math.max(0, ep.castleHp - dealt);
    if (state.stats[attacker.team]) {
      state.stats[attacker.team].damageByUnit[attacker.type] =
        (state.stats[attacker.team].damageByUnit[attacker.type] || 0) + Math.min(prevHp, dealt);
    }
    ep.castleFlash = 0.065;
    ep.castleScale = 0.95;
    ep.castleScaleVel = 2.6;
    const isHeavy = attacker.type === "catapult" || attacker.type === "dragon";
    state.shake = Math.min(5.0, Math.max(state.shake, isHeavy ? 4.4 : 2.3));
    if (isHeavy && state.phase === "battle") {
      state.hitstop = Math.max(state.hitstop, 0.03);
    }
    Sound.playCastleHit();

    const L = Renderer.getLayout();
    const c = enemyTeam === "p1" ? L.p1Castle : L.p2Castle;
    const fxX = c.x + (Math.random() - 0.5) * c.w * 0.4;
    const fxY = c.y + (enemyTeam === "p1" ? -c.h * 0.4 : c.h * 0.4);
    state.ripples.push({
      x: fxX,
      y: fxY,
      r0: 6,
      r1: 28,
      color: enemyTeam === "p1" ? COLORS.blue.main : COLORS.red.main,
      lineWidth: 3,
      alpha: 0.5,
      age: 0,
      maxAge: 0.32
    });
    const spreadX = (Math.random() - 0.5) * 44;
    const spreadY = (Math.random() - 0.5) * 14;
    state.floats.push({
      x: fxX + spreadX,
      y: c.y + (enemyTeam === "p1" ? -c.h * 0.65 : c.h * 0.65) + spreadY,
      text: "-" + dealt,
      color: enemyTeam === "p1" ? COLORS.red.dark : COLORS.blue.dark,
      size: 13.5,
      outline: true,
      rotated: enemyTeam === "p2" && state.mode === "2p",
      age: 0,
      maxAge: 0.56
    });
    emitUI(false);
  }

  function spawnAttack(u, targetX, targetY, targetUnit, enemyTeam, isDemo) {
    u.armRecoil = 1.0;

    if (!u.ranged) {
      // Crisp white melee slash arc toward target
      const ang = Math.atan2(targetY - u.y, targetX - u.x);
      state.slashes.push({
        x: u.x + Math.cos(ang) * 9,
        y: u.y + Math.sin(ang) * 9,
        angle: ang,
        r: u.type === "cavalry" ? 13 : 10,
        age: 0,
        maxAge: 0.16
      });
      if (targetUnit) {
        applyDamageToUnit(u, targetUnit, u.atk, isDemo);
      } else {
        applyDamageToCastle(u, enemyTeam, u.atk, isDemo);
      }
      return;
    }

    if (u.projectile === "flame") {
      state.flames.push({
        team: u.team,
        sx: u.x,
        sy: u.y + (u.team === "p1" ? -10 : 10),
        tx: targetX,
        ty: targetY,
        age: 0,
        maxAge: 0.24
      });
      if (!isDemo) Sound.playFlame();
      applyAoeDamage(u, targetX, targetY, u.aoe, enemyTeam, isDemo);
      return;
    }

    const dist = Math.hypot(targetX - u.x, targetY - u.y);
    const speed = u.projectile === "rock" ? 210 : u.projectile === "orb" ? 240 : 340;
    const duration = Math.max(0.16, Math.min(0.95, dist / speed));
    state.projectiles.push({
      team: u.team,
      kind: u.projectile,
      attackerType: u.type,
      attackerRef: u,
      sx: u.x,
      sy: u.y,
      tx: targetX,
      ty: targetY,
      dist,
      t: 0,
      duration,
      atk: u.atk,
      aoe: u.aoe,
      targetUid: targetUnit ? targetUnit.uid : null,
      hitsCastle: !targetUnit,
      enemyTeam,
      isDemo
    });

    if (!isDemo) {
      if (u.projectile === "arrow") Sound.playArrow();
      else if (u.projectile === "orb") Sound.playMagic();
      else if (u.projectile === "rock") Sound.playRock();
    }
  }

  function applyAoeDamage(attacker, x, y, radius, enemyTeam, isDemo) {
    let hitAnyUnit = false;
    const r2 = radius * radius;
    for (let i = 0; i < state.units.length; i++) {
      const en = state.units[i];
      if (!canTarget(attacker, en)) continue;
      const dx = en.x - x;
      const dy = en.y - y;
      if (dx * dx + dy * dy <= r2) {
        applyDamageToUnit(attacker, en, attacker.atk, isDemo);
        hitAnyUnit = true;
      }
    }
    const L = Renderer.getLayout();
    const c = enemyTeam === "p1" ? L.p1Castle : L.p2Castle;
    const cDistY = Math.abs(y - c.y);
    if (!hitAnyUnit || cDistY <= c.h * 0.5 + radius * 0.7) {
      if (cDistY <= c.h * 0.5 + radius * 0.8) {
        applyDamageToCastle(attacker, enemyTeam, attacker.atk, isDemo);
      }
    }

    state.ripples.push({
      x,
      y,
      r0: 6,
      r1: radius,
      color: attacker.team === "p1" ? COLORS.blue.main : COLORS.red.main,
      lineWidth: attacker.type === "catapult" ? 4.5 : 3.2,
      alpha: 0.52,
      age: 0,
      maxAge: 0.36
    });

    // Extra shockwave ring, paper chips, and light hitstop on catapult impact
    if (attacker.type === "catapult") {
      if (!isDemo && state.phase === "battle") {
        state.hitstop = Math.max(state.hitstop, 0.026);
        state.shake = Math.max(state.shake, 3.0);
      }
      state.ripples.push({
        x,
        y,
        r0: 4,
        r1: radius * 0.65,
        color: "#FFFFFF",
        lineWidth: 3.0,
        alpha: 0.72,
        age: 0,
        maxAge: 0.28
      });
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 35 + Math.random() * 68;
        state.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 2.4 + Math.random() * 2.2,
          color: k % 2 === 0 ? "#9BA1AB" : COLORS.paperBg,
          age: 0,
          maxAge: 0.36 + Math.random() * 0.14
        });
      }
    }
  }

  function updateBridgeFlags(dt, isDemo) {
    if (isDemo || state.bridgeFlags.length === 0) return;
    const L = Renderer.getLayout();
    const rad = CONST.FLAG_CAPTURE_RADIUS;
    const r2 = rad * rad;
    const rate = dt / CONST.FLAG_CAPTURE_TIME;

    for (let i = 0; i < state.bridgeFlags.length; i++) {
      const fl = state.bridgeFlags[i];
      const fx = L.width * fl.xRatio;
      const fy = getRiverYAt(L, fl.xRatio);
      let p1Count = 0;
      let p2Count = 0;
      for (let j = 0; j < state.units.length; j++) {
        const u = state.units[j];
        if (u.hp <= 0) continue;
        const dx = u.x - fx;
        const dy = u.y - fy;
        if (dx * dx + dy * dy <= r2) {
          if (u.team === "p1") p1Count += 1;
          else p2Count += 1;
        }
      }
      const prevOwner = fl.owner;
      if (p1Count > p2Count) {
        const factor = Math.min(2.0, 1 + (p1Count - p2Count - 1) * 0.25);
        fl.progress = Math.min(1, fl.progress + rate * factor);
      } else if (p2Count > p1Count) {
        const factor = Math.min(2.0, 1 + (p2Count - p1Count - 1) * 0.25);
        fl.progress = Math.max(-1, fl.progress - rate * factor);
      }
      if (fl.progress >= 0.999) fl.owner = "p1";
      else if (fl.progress <= -0.999) fl.owner = "p2";
      else if (Math.abs(fl.progress) < 0.15) fl.owner = null;

      if (fl.owner && fl.owner !== prevOwner) {
        fl.popScale = 1.38;
        fl.popVel = 0;
        state.ripples.push({
          x: fx,
          y: fy,
          r0: 10,
          r1: 42,
          color: fl.owner === "p1" ? COLORS.blue.main : COLORS.red.main,
          lineWidth: 3.5,
          alpha: 0.72,
          age: 0,
          maxAge: 0.48
        });
        state.floats.push({
          x: fx,
          y: fy + (fl.owner === "p1" ? 18 : -18),
          text: (fl.owner === "p1" ? "青 +" : "赤 +") + fl.flagBonus + "G",
          color: fl.owner === "p1" ? COLORS.blue.dark : COLORS.red.dark,
          size: 12,
          outline: true,
          rotated: fl.owner === "p2" && state.mode === "2p",
          age: 0,
          maxAge: 0.85
        });
        if (Sound.playFlagCapture) Sound.playFlagCapture();
        else Sound.playOk(false);
      }
    }
  }

  function updateBattle(dt, isDemo) {
    const L = Renderer.getLayout();
    const bridges = getBridgesWorld();

    // Update units
    for (let i = 0; i < state.units.length; i++) {
      const u = state.units[i];
      if (u.hp <= 0) continue;

      u.spawnAge += dt;
      if (u.spawnAge < 0.25) {
        u.spawnScale = Math.max(0.05, easeOutBack(u.spawnAge / 0.25));
      } else {
        u.spawnScale = 1;
      }
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
      if (u.armRecoil > 0) u.armRecoil = Math.max(0, u.armRecoil - dt * 3.5);
      if (u.cdLeft > 0) u.cdLeft -= dt;

      // Subtle wind-up anticipation charge right before firing (catapult / archer / dragon)
      const chargeWin = u.type === "catapult" ? 0.55 : u.type === "dragon" ? 0.34 : 0.24;
      if (u.cdLeft > 0 && u.cdLeft < chargeWin && u.armRecoil <= 0.1) {
        u.chargeRatio = 1 - u.cdLeft / chargeWin;
      } else {
        u.chargeRatio = 0;
      }

      const enemyTeam = u.team === "p1" ? "p2" : "p1";
      const enemyCastle = enemyTeam === "p1" ? L.p1Castle : L.p2Castle;
      const forwardDir = u.team === "p1" ? -1 : 1;

      // Find nearest valid enemy unit (skip during full dash unless already close)
      let bestTarget = null;
      let bestDist = Infinity;
      if (!state.dashActive) {
        for (let j = 0; j < state.units.length; j++) {
          const other = state.units[j];
          if (!canTarget(u, other)) continue;
          const d = Math.hypot(other.x - u.x, other.y - u.y);
          if (d < bestDist) {
            bestDist = d;
            bestTarget = other;
          }
        }
      }

      const castleEdgeY = enemyCastle.y + (enemyTeam === "p1" ? -enemyCastle.h * 0.5 : enemyCastle.h * 0.5);
      const castleDx = Math.max(0, Math.abs(u.x - enemyCastle.x) - enemyCastle.w * 0.42);
      const castleDy = Math.abs(u.y - castleEdgeY);
      const castleDist = Math.hypot(castleDx, castleDy);

      let moveSpeed = u.speed * (state.dashActive ? 2.2 : 1);
      let inRange = false;

      if (bestTarget && (bestDist <= u.range + bestTarget.radius)) {
        inRange = true;
        if (u.cdLeft <= 0) {
          spawnAttack(u, bestTarget.x, bestTarget.y, bestTarget, enemyTeam, isDemo);
          u.cdLeft = u.cooldown;
        }
      } else if (castleDist <= u.range + u.radius * 0.5) {
        inRange = true;
        if (u.cdLeft <= 0) {
          const hitX = Math.max(enemyCastle.x - enemyCastle.w * 0.35, Math.min(enemyCastle.x + enemyCastle.w * 0.35, u.x));
          spawnAttack(u, hitX, castleEdgeY, null, enemyTeam, isDemo);
          u.cdLeft = u.cooldown;
        }
      }

      if (!inRange) {
        let tx = enemyCastle.x;
        let ty = castleEdgeY;
        if (bestTarget && castleDist > bestDist * 0.85) {
          tx = bestTarget.x;
          ty = bestTarget.y;
        }
        // Ground units smoothly route across the closest bridge (dragons fly straight over the river)
        if (!u.flying) {
          const uSide = u.y >= L.riverY ? 1 : -1;
          const tSide = ty >= L.riverY ? 1 : -1;
          if (uSide !== tSide) {
            const br = pickClosestBridge(u.x, bridges);
            const passHalf = br.w * 0.42;
            if (Math.abs(u.x - br.x) > passHalf || Math.abs(u.y - br.y) > 36) {
              const laneSpread = (((u.uid % 5) - 2) / 2) * (br.w * 0.24);
              tx = br.x + laneSpread;
              // Aim slightly past the bridge centerline so units smoothly flow through without hesitating
              ty = br.y - uSide * 10;
            }
          }
        }
        const dx = tx - u.x;
        const dy = ty - u.y;
        const d = Math.hypot(dx, dy) || 1;
        u.x += (dx / d) * moveSpeed * dt;
        u.y += (dy / d) * moveSpeed * dt;
        u.walkPhase += dt * (u.type === "cavalry" ? 13 : u.type === "dragon" ? 5 : 9);

        // Cavalry hoof dust puffs while charging
        if (u.type === "cavalry" && !isDemo) {
          u.dustTimer = (u.dustTimer || 0) - dt;
          if (u.dustTimer <= 0 && state.dustParticles.length < 48) {
            u.dustTimer = 0.09 + Math.random() * 0.06;
            state.dustParticles.push({
              x: u.x - (dx / d) * 6 + (Math.random() - 0.5) * 4,
              y: u.y + 6,
              r: 2.6 + Math.random() * 1.8,
              age: 0,
              maxAge: 0.38
            });
          }
        }
      } else {
        u.walkPhase += dt * (u.type === "dragon" ? 5 : 2.5);
        // tiny bias forward for melee when blocked
        if (bestTarget && Math.abs(bestTarget.y - u.y) > 4) {
          u.y += forwardDir * 2 * dt;
        }
      }

      // Clamp ground units out of open water (only bridges allow crossing)
      if (!u.flying) {
        const riverTop = L.riverY - 12;
        const riverBot = L.riverY + 12;
        if (u.y > riverTop && u.y < riverBot) {
          let onBridge = false;
          for (let k = 0; k < bridges.length; k++) {
            const br = bridges[k];
            if (Math.abs(u.x - br.x) <= br.w * 0.56) {
              onBridge = true;
              break;
            }
          }
          if (!onBridge) {
            u.y = u.y >= L.riverY ? riverBot : riverTop;
          }
        }
      }

      // Clamp horizontally inside canvas margin
      const minX = 16 + u.radius;
      const maxX = L.width - 16 - u.radius;
      if (u.x < minX) u.x = minX;
      if (u.x > maxX) u.x = maxX;
    }

    // Gentle separation (relaxed near bridges so single-bridge fights flow smoothly without jamming)
    for (let i = 0; i < state.units.length; i++) {
      const a = state.units[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < state.units.length; j++) {
        const b = state.units[j];
        if (b.hp <= 0 || a.flying !== b.flying) continue;
        const nearBridge = Math.abs(a.y - L.riverY) < 42 || Math.abs(b.y - L.riverY) < 42;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = (a.radius + b.radius) * (nearBridge ? 0.76 : 0.96);
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.001 && d2 < minD * minD) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * (nearBridge ? 0.14 : 0.22);
          const nx = dx / d;
          const ny = dy / d;
          const yFactor = nearBridge ? 0.45 : 1.0;
          a.x -= nx * push;
          a.y -= ny * push * yFactor;
          b.x += nx * push;
          b.y += ny * push * yFactor;
        }
      }
    }

    updateBridgeFlags(dt, isDemo);

    // Remove dead units
    for (let i = state.units.length - 1; i >= 0; i--) {
      if (state.units[i].hp <= 0) {
        state.units.splice(i, 1);
      }
    }

    // Update projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      pr.t += dt / pr.duration;
      if (pr.t >= 1) {
        if (pr.aoe > 0) {
          applyAoeDamage(pr.attackerRef, pr.tx, pr.ty, pr.aoe, pr.enemyTeam, pr.isDemo);
        } else if (pr.hitsCastle) {
          applyDamageToCastle(pr.attackerRef, pr.enemyTeam, pr.atk, pr.isDemo);
        } else {
          const target = state.units.find(function (x) { return x.uid === pr.targetUid && x.hp > 0; });
          if (target) {
            applyDamageToUnit(pr.attackerRef, target, pr.atk, pr.isDemo);
          } else {
            // Arrow falls gently if target already died
            state.particles.push({
              x: pr.tx, y: pr.ty, vx: 0, vy: 0, r: 2.5,
              color: "#D5CCB5", age: 0, maxAge: 0.22
            });
          }
        }
        state.projectiles.splice(i, 1);
      }
    }

    if (isDemo) {
      state.demoTimer += dt;
      const p1Alive = state.units.some(function (u) { return u.team === "p1"; });
      const p2Alive = state.units.some(function (u) { return u.team === "p2"; });
      if (!p1Alive || !p2Alive) {
        // Brief afterglow pause so winners march on & shards settle before next random skirmish
        state.demoEndDelay = (state.demoEndDelay || 0) + dt;
        if (state.demoEndDelay >= 2.2) {
          initDemoBattle();
        }
      } else if (state.demoTimer > 18) {
        initDemoBattle();
      }
      return;
    }

    // Real battle win/end checks
    if (state.players.p1.castleHp <= 0 || state.players.p2.castleHp <= 0) {
      enterKoSlow();
      return;
    }

    const p1Alive = state.units.some(function (u) { return u.team === "p1"; });
    const p2Alive = state.units.some(function (u) { return u.team === "p2"; });
    if (!p1Alive || !p2Alive) {
      if (!state.dashActive) {
        state.dashActive = true;
        state.dashTimer = CONST.WIPE_DASH_DURATION;
        state.dashBannerAge = 0;
        emitUI(true);
      } else {
        state.dashTimer -= dt;
        state.dashBannerAge += dt;
        if (state.dashTimer <= 0) {
          finishRoundAndAdvance();
        }
      }
      return;
    }

    if (!state.dashActive) {
      state.timer = Math.max(0, state.timer - dt);
      if (state.timer <= 0) {
        state.dashActive = true;
        state.dashTimer = CONST.DASH_DURATION;
        state.dashBannerAge = 0;
        emitUI(true);
      }
    } else {
      state.dashTimer -= dt;
      state.dashBannerAge += dt;
      if (state.dashTimer <= 0) {
        finishRoundAndAdvance();
      }
    }
  }

  function updateBonusRings(dt) {
    if (state.phase !== "tap") return;
    const L = Renderer.getLayout();
    const elapsed = CONST.TAP_DURATION - state.timer;

    for (const team of ["p1", "p2"]) {
      const bonusKey = team === "p1" ? "bonusP1" : "bonusP2";
      const spawnedKey = team === "p1" ? "bonusSpawnedP1" : "bonusSpawnedP2";
      const nextAtKey = team === "p1" ? "nextBonusAtP1" : "nextBonusAtP2";
      const mine = team === "p1" ? L.p1Mine : L.p2Mine;

      const cur = state[bonusKey];
      if (cur && cur.active) {
        cur.ttl -= dt;
        cur.spawnScale = Math.min(1, cur.spawnScale + dt * 5.5);
        if (cur.ttl <= 0) cur.active = false;
      } else if (state[spawnedKey] < 2 && elapsed >= state[nextAtKey] && state.timer > 1.8) {
        const angle = (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.1;
        const dist = mine.r + 36;
        const bx = Math.max(44, Math.min(L.width - 44, mine.x + Math.cos(angle) * dist));
        const by = mine.y + Math.sin(angle) * (mine.r * 0.55);
        state[bonusKey] = {
          active: true,
          team,
          rotated: team === "p2" && state.mode === "2p",
          x: bx,
          y: by,
          r: 21,
          value: Math.round(CONST.BONUS_RING_GOLD * getRoundMult(state.round)),
          ttl: 2.8,
          maxTtl: 2.8,
          spawnScale: 0.2
        };
        state[spawnedKey] += 1;
        state[nextAtKey] = elapsed + 3.6 + Math.random() * 1.8;
      }
    }
  }

  function updateSpringsAndFx(dt) {
    // Springs for mines & castles
    for (const key of ["p1", "p2"]) {
      const p = state.players[key];
      // Damped harmonic spring -> 1.0
      const mk = 240;
      const md = 16;
      const ma = -mk * (p.mineScale - 1) - md * p.mineScaleVel;
      p.mineScaleVel += ma * dt;
      p.mineScale += p.mineScaleVel * dt;

      const ca = -260 * (p.castleScale - 1) - 18 * p.castleScaleVel;
      p.castleScaleVel += ca * dt;
      p.castleScale += p.castleScaleVel * dt;

      if (p.castleFlash > 0) p.castleFlash = Math.max(0, p.castleFlash - dt);
      if (p.goldPop > 0) p.goldPop = Math.max(0, p.goldPop - dt * 5);

      // Placement bounce animation (0 -> 1.15 -> 1.0)
      for (let r = 0; r < CONST.GRID_ROWS; r++) {
        for (let c = 0; c < CONST.GRID_COLS; c++) {
          const sl = p.grid[r][c];
          if (sl && sl.bounceAge != null && sl.bounceAge < 0.26) {
            sl.bounceAge += dt;
            const t = Math.min(1, sl.bounceAge / 0.26);
            sl.bounce = easeOutBack(t);
          } else if (sl) {
            sl.bounce = 1;
          }
        }
      }
    }

    // Spring pop animation on bridge capture flags
    for (let i = 0; i < state.bridgeFlags.length; i++) {
      const fl = state.bridgeFlags[i];
      if (fl.popScale == null) fl.popScale = 1;
      if (fl.popVel == null) fl.popVel = 0;
      const fa = -240 * (fl.popScale - 1) - 16 * fl.popVel;
      fl.popVel += fa * dt;
      fl.popScale += fl.popVel * dt;
    }

    // Subtle rising smoke particles from damaged castles (HP <= 50%)
    if (state.phase === "battle" || state.phase === "place" || state.phase === "ko_slow") {
      const L = Renderer.getLayout();
      for (const team of ["p1", "p2"]) {
        const p = state.players[team];
        if (p.castleHp > 0 && p.castleHp <= CONST.COMEBACK_HP && state.smokeParticles.length < 28) {
          if (Math.random() < dt * 3.8) {
            const c = team === "p1" ? L.p1Castle : L.p2Castle;
            state.smokeParticles.push({
              x: c.x + (Math.random() - 0.5) * c.w * 0.45,
              y: c.y - c.h * 0.25,
              vx: 8 + Math.random() * 10,
              vy: -16 - Math.random() * 14,
              r: 3.5 + Math.random() * 3.5,
              age: 0,
              maxAge: 1.15 + Math.random() * 0.4
            });
          }
        }
      }
    }

    // Fade alphas smoothly
    const targetMine = (state.phase === "tap" || state.phase === "tap_countdown") ? 1 : 0;
    const targetGrid = (state.phase === "place" || state.phase === "countdown") ? 1 : 0;
    state.mineAlpha += (targetMine - state.mineAlpha) * Math.min(1, dt * 11);
    state.gridAlpha += (targetGrid - state.gridAlpha) * Math.min(1, dt * 11);

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 22);
    }

    for (let i = state.synergyPulses.length - 1; i >= 0; i--) {
      state.synergyPulses[i].age += dt;
      if (state.synergyPulses[i].age >= state.synergyPulses[i].maxAge) state.synergyPulses.splice(i, 1);
    }
    for (let i = state.smokeParticles.length - 1; i >= 0; i--) {
      const sm = state.smokeParticles[i];
      sm.age += dt;
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      if (sm.age >= sm.maxAge) state.smokeParticles.splice(i, 1);
    }
    for (let i = state.dustParticles.length - 1; i >= 0; i--) {
      const du = state.dustParticles[i];
      du.age += dt;
      if (du.age >= du.maxAge) state.dustParticles.splice(i, 1);
    }
    for (let i = state.shatterPieces.length - 1; i >= 0; i--) {
      const sh = state.shatterPieces[i];
      sh.age += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vy += 120 * dt;
      sh.vx *= 0.96;
      sh.rot += sh.vrot * dt;
      if (sh.age >= sh.maxAge) state.shatterPieces.splice(i, 1);
    }

    for (let i = state.flames.length - 1; i >= 0; i--) {
      state.flames[i].age += dt;
      if (state.flames[i].age >= state.flames[i].maxAge) state.flames.splice(i, 1);
    }
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      state.slashes[i].age += dt;
      if (state.slashes[i].age >= state.slashes[i].maxAge) state.slashes.splice(i, 1);
    }
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      state.ripples[i].age += dt;
      if (state.ripples[i].age >= state.ripples[i].maxAge) state.ripples.splice(i, 1);
    }
    for (let i = state.coins.length - 1; i >= 0; i--) {
      state.coins[i].age += dt;
      if (state.coins[i].age >= state.coins[i].maxAge) state.coins.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.age >= pt.maxAge) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i--) {
      state.floats[i].age += dt;
      if (state.floats[i].age >= state.floats[i].maxAge) state.floats.splice(i, 1);
    }
  }

  function step(dt) {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    state.time += safeDt;

    if (state.phase === "title") {
      updateBattle(safeDt, true);
    } else if (state.phase === "tap_countdown") {
      state.timer = Math.max(0, state.timer - safeDt);
      const shown = Math.ceil(state.timer / 0.7);
      if (shown !== lastCountdownShown && shown >= 1 && shown <= 3) {
        lastCountdownShown = shown;
        Sound.playCountdown(shown);
      }
      if (state.timer <= 0) {
        Sound.playCountdown(0);
        enterTapPhase();
      }
    } else if (state.phase === "tap") {
      state.stats.p1.tapTime += safeDt;
      state.stats.p2.tapTime += safeDt;
      state.timer = Math.max(0, state.timer - safeDt);
      runCpuTap(safeDt);
      updateBonusRings(safeDt);
      if (state.timer <= 0) {
        enterPlacePhase();
      }
    } else if (state.phase === "countdown") {
      state.timer = Math.max(0, state.timer - safeDt);
      const shown = Math.ceil(state.timer / 0.7);
      if (shown !== lastCountdownShown && shown >= 1 && shown <= 3) {
        lastCountdownShown = shown;
        Sound.playCountdown(shown);
      }
      if (state.timer <= 0) {
        Sound.playCountdown(0);
        enterBattlePhase();
      }
    } else if (state.phase === "battle") {
      if (state.hitstop > 0) {
        state.hitstop = Math.max(0, state.hitstop - safeDt);
      } else {
        updateBattle(safeDt, false);
      }
    } else if (state.phase === "ko_slow") {
      // Smooth 1.1s slow-motion finish before showing the result card
      state.koTimer = Math.max(0, state.koTimer - safeDt);
      updateSpringsAndFx(safeDt * state.timeScale * 1.6);
      if (state.koTimer <= 0) {
        declareWinner();
      }
    }

    if (state.phase !== "ko_slow") {
      updateSpringsAndFx(safeDt);
    }

    if (Sound.setMusicState) {
      const tension = state.players.p1.castleHp <= CONST.COMEBACK_HP || state.players.p2.castleHp <= CONST.COMEBACK_HP;
      const urgent = state.phase === "tap" && state.timer <= 3.0;
      Sound.setMusicState({ phase: state.phase, tension, urgent });
    }

    uiEmitAccum += safeDt;
    if (uiEmitAccum >= 0.08) {
      emitUI(false);
    }
  }

  function loop(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    step(dt);
    Renderer.render(state);
    rafId = requestAnimationFrame(loop);
  }

  global.PaperEngine = {
    state,
    init,
    step,
    startMatch,
    startNextRound,
    goToTitle,
    setDifficulty,
    setSelectedMap,
    setMap,
    getMatchSummary,
    computeGridSynergies,
    handleCanvasTap,
    tapMine,
    selectUnit,
    upgradeMine,
    handleGridTap,
    toggleReady
  };
})(window);
