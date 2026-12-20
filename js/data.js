(function (global) {
  "use strict";

  const COLORS = {
    paperBg: "#F3EFE6",
    paperGrid: "#E4DED2",
    contourA: "#ECE6D9",
    contourB: "#E8E1D2",
    river: "#D7E3EA",
    riverEdge: "#E7EFF2",
    bridge: "#E6DEC9",
    bridgeEdge: "#D5CCB5",

    gold: "#F2B705",
    goldDark: "#C79200",
    goldDeep: "#9E7300",
    goldLight: "#FFE27A",
    comeback: "#F08C2E",
    comebackDark: "#C25E00",
    ready: "#18A874",

    shadow: "rgba(36, 41, 51, 0.11)",
    shadowStrong: "rgba(36, 41, 51, 0.18)",
    text: "#242933",
    textMuted: "#6B7280",
    white: "#FFFFFF",

    blue: {
      main: "#2A6AE4",
      dark: "#1D4FAF",
      tint: "#E4ECFA",
      soft: "rgba(42, 106, 228, 0.12)",
      glow: "rgba(42, 106, 228, 0.28)"
    },
    red: {
      main: "#E05252",
      dark: "#B83838",
      tint: "#FBE6E6",
      soft: "rgba(224, 82, 82, 0.12)",
      glow: "rgba(224, 82, 82, 0.28)"
    }
  };

  const CONST = {
    CASTLE_MAX_HP: 2000,
    COMEBACK_HP: 1000,
    COMEBACK_MULT: 1.3,

    START_GOLD: 45,
    BASE_TAP_INCOME: 3,
    MINE_BASE_COST: 45,
    MINE_COST_MULT: 1.7,
    MINE_INCOME_STEP: 2,
    ROUND_INCOME_STEP: 0.2,
    BONUS_RING_GOLD: 30,

    FLAG_CAPTURE_TIME: 1.8, // seconds to push neutral -> full capture
    FLAG_CAPTURE_RADIUS: 48,
    FLAG_BONUS_CENTER: 40,
    FLAG_BONUS_SIDE: 25,

    TAP_DURATION: 12.0,
    COUNTDOWN_DURATION: 2.1,
    TAP_COUNTDOWN_DURATION: 2.1,
    BATTLE_DURATION: 30.0,
    DASH_DURATION: 5.0,
    WIPE_DASH_DURATION: 6.0,

    GRID_ROWS: 3, // 0:前衛, 1:中衛, 2:後衛
    GRID_COLS: 5,

    MAX_DPR: 3
  };

  // 各兵種のフラット・ピクトグラムSVG＆簡潔ガイド情報
  const UNITS = [
    {
      id: "infantry",
      name: "歩兵",
      role: "やすい前衛・数あわせ",
      preferRow: 0,
      cost: 15,
      hp: 40,
      atk: 9,
      range: 25,
      speed: 65,
      cooldown: 0.88,
      radius: 8.5,
      squadSize: 3,
      flying: false,
      ranged: false,
      aoe: 0,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 0.9,
      projectile: null,
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Helmeted head
        '<path d="M6 17a7 7 0 0 1 14 0v4H6z" fill="currentColor"/>' +
        '<rect x="7" y="15" width="12" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.85"/>' +
        '<rect x="9" y="21" width="8" height="6" rx="2.5" fill="currentColor"/>' +
        // Cross-guard sword
        '<line x1="23.5" y1="22" x2="23.5" y2="5.5" stroke="#242933" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="19.5" y1="18.5" x2="27.5" y2="18.5" stroke="#242933" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="23.5" cy="24.5" r="1.8" fill="#F2B705"/>' +
        "</svg>"
    },
    {
      id: "shield",
      name: "たて",
      role: "かたい盾・騎馬を止める",
      preferRow: 0,
      cost: 45,
      hp: 190,
      atk: 10,
      range: 24,
      speed: 50,
      cooldown: 0.95,
      radius: 9.8,
      squadSize: 3,
      flying: false,
      ranged: false,
      aoe: 0,
      cavResist: 0.45,
      vsRanged: 1,
      castleMult: 0.8,
      projectile: null,
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Crest shield silhouette
        '<path d="M16 4 L27 8 V16.5 C27 22.8 21.8 26.8 16 29 C10.2 26.8 5 22.8 5 16.5 V8 Z" fill="currentColor" stroke="#242933" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M16 7.5 L23.5 10.2 V16.3 C23.5 20.8 19.9 23.8 16 25.5" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.6"/>' +
        '<path d="M16 9.5 V23.5 M10.5 14.8 H21.5" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>' +
        "</svg>"
    },
    {
      id: "archer",
      name: "弓兵",
      role: "うしろから矢・竜にも届く",
      preferRow: 2,
      cost: 30,
      hp: 32,
      atk: 13,
      range: 144,
      speed: 54,
      cooldown: 1.05,
      radius: 8.0,
      squadSize: 3,
      flying: false,
      ranged: true,
      aoe: 0,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 0.8,
      projectile: "arrow",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Curved bow
        '<path d="M11 5 C22 8 22 24 11 27" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>' +
        '<line x1="11" y1="6" x2="11" y2="26" stroke="#242933" stroke-width="1.3"/>' +
        // Arrow + fletching + tip
        '<line x1="5" y1="16" x2="25" y2="16" stroke="#242933" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M22.5 12.2 L28 16 L22.5 19.8 Z" fill="currentColor"/>' +
        '<path d="M5 12.8 L9 16 L5 19.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
        "</svg>"
    },
    {
      id: "cavalry",
      name: "騎馬",
      role: "高速とつげき・遠距離×1.8",
      preferRow: 1,
      cost: 70,
      hp: 118,
      atk: 26,
      range: 29,
      speed: 122,
      cooldown: 0.76,
      radius: 9.4,
      squadSize: 3,
      flying: false,
      ranged: false,
      aoe: 0,
      cavResist: 1,
      vsRanged: 1.8,
      castleMult: 0.9,
      projectile: null,
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Chess knight horse profile
        '<path d="M9 27 L10 18 C10 12 13 7.5 19 6 L18 3.5 L21.5 6.5 C24 8 26 11 26 13.5 C26 15.2 24.4 16 22.8 15.8 L19.5 15 L17.5 19 L21 27 Z" fill="currentColor" stroke="#242933" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<circle cx="20.5" cy="11" r="1.2" fill="#FFFFFF"/>' +
        // Lance
        '<line x1="6" y1="21" x2="29" y2="8" stroke="#242933" stroke-width="2.2" stroke-linecap="round"/>' +
        "</svg>"
    },
    {
      id: "mage",
      name: "魔法",
      role: "集団にきく範囲の光弾",
      preferRow: 2,
      cost: 160,
      hp: 92,
      atk: 38,
      range: 158,
      speed: 52,
      cooldown: 1.35,
      radius: 8.8,
      squadSize: 2,
      flying: false,
      ranged: true,
      aoe: 52,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.0,
      projectile: "orb",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Pointed wizard hat
        '<path d="M12.5 5 L20.5 20 H4.5 Z" fill="currentColor" stroke="#242933" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<ellipse cx="12.5" cy="21" rx="10" ry="3.2" fill="currentColor"/>' +
        '<rect x="7" y="17.2" width="11" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.85"/>' +
        // Staff with star
        '<line x1="25" y1="27" x2="25" y2="11" stroke="#242933" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M25 3.5 L26.6 7.4 L30.8 7.8 L27.6 10.4 L28.6 14.5 L25 12.2 L21.4 14.5 L22.4 10.4 L19.2 7.8 L23.4 7.4 Z" fill="#F2B705"/>' +
        "</svg>"
    },
    {
      id: "catapult",
      name: "投石",
      role: "超長射程の範囲岩・城に強い",
      preferRow: 2,
      cost: 350,
      hp: 215,
      atk: 132,
      range: 258,
      speed: 36,
      cooldown: 2.0,
      radius: 12.0,
      squadSize: 1,
      flying: false,
      ranged: true,
      aoe: 84,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.5,
      projectile: "rock",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Frame + throwing arm + boulder
        '<line x1="16" y1="21" x2="7.5" y2="8.5" stroke="#242933" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="7.5" cy="7.5" r="4" fill="#6B7280" stroke="#242933" stroke-width="1.4"/>' +
        '<rect x="6" y="16" width="20" height="6" rx="2.5" fill="currentColor" stroke="#242933" stroke-width="1.2"/>' +
        // Two wheels
        '<circle cx="10.5" cy="23.5" r="4.5" fill="#FFFFFF" stroke="#242933" stroke-width="2.4"/>' +
        '<circle cx="10.5" cy="23.5" r="1.4" fill="currentColor"/>' +
        '<circle cx="21.5" cy="23.5" r="4.5" fill="#FFFFFF" stroke="#242933" stroke-width="2.4"/>' +
        '<circle cx="21.5" cy="23.5" r="1.4" fill="currentColor"/>' +
        "</svg>"
    },
    {
      id: "dragon",
      name: "竜",
      role: "飛行・近接無効・強炎範囲",
      preferRow: 1,
      cost: 1000,
      hp: 1180,
      atk: 130,
      range: 158,
      speed: 68,
      cooldown: 1.22,
      radius: 16.0,
      squadSize: 1,
      flying: true,
      ranged: true,
      aoe: 64,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.4,
      projectile: "flame",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        // Wings + head + tail
        '<path d="M16 11 L29 5 L25 18 L19 16.5 L20 26 L16 29 L12 26 L13 16.5 L7 18 L3 5 Z" fill="currentColor" stroke="#242933" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M16 3 L19.5 11.5 L16 14 L12.5 11.5 Z" fill="currentColor" stroke="#242933" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="7.5" r="1.7" fill="#F2B705"/>' +
        "</svg>"
    }
  ];

  const UNIT_MAP = {};
  UNITS.forEach(function (u) {
    UNIT_MAP[u.id] = u;
  });

  const CPU_CONFIG = {
    easy: {
      label: "よわい",
      tapRate: 1.8,
      tapJitter: 0.35,
      bonusChance: 0.2,
      mineGoalBase: 1,
      mineChance: 0.25,
      smartOrder: 0.2
    },
    normal: {
      label: "ふつう",
      tapRate: 4.5,
      tapJitter: 0.2,
      bonusChance: 0.65,
      mineGoalBase: 2,
      mineChance: 0.8,
      smartOrder: 0.8
    },
    hard: {
      label: "つよい",
      tapRate: 6.5,
      tapJitter: 0.15,
      bonusChance: 0.9,
      mineGoalBase: 3,
      mineChance: 0.9,
      smartOrder: 0.95
    }
  };

  const MAPS = [
    {
      id: "three",
      name: "3本橋",
      desc: "中央に旗 (+40G)",
      bridges: [
        { id: "left",   xRatio: 0.20, width: 48, flagBonus: 0 },
        { id: "center", xRatio: 0.50, width: 54, flagBonus: CONST.FLAG_BONUS_CENTER },
        { id: "right",  xRatio: 0.80, width: 48, flagBonus: 0 }
      ]
    },
    {
      id: "single",
      name: "中央1本橋",
      desc: "範囲攻撃が熱い (+40G)",
      bridges: [
        { id: "center", xRatio: 0.50, width: 88, flagBonus: CONST.FLAG_BONUS_CENTER }
      ]
    },
    {
      id: "twin",
      name: "左右2本橋",
      desc: "両端に旗 (+25G×2)",
      bridges: [
        { id: "left",  xRatio: 0.24, width: 58, flagBonus: CONST.FLAG_BONUS_SIDE },
        { id: "right", xRatio: 0.76, width: 58, flagBonus: CONST.FLAG_BONUS_SIDE }
      ]
    }
  ];

  const MAP_BY_ID = {};
  MAPS.forEach(function (m) {
    MAP_BY_ID[m.id] = m;
  });

  const SYNERGIES = {
    shieldWall: {
      id: "shieldWall",
      label: "盾の壁",
      shortDesc: "被ダメ-12%",
      damageTakenMult: 0.88
    },
    supportFire: {
      id: "supportFire",
      label: "援護射撃",
      shortDesc: "射程+26",
      rangeBonus: 26
    },
    cavCharge: {
      id: "cavCharge",
      label: "騎馬連携",
      shortDesc: "攻撃速+15%",
      cooldownMult: 0.85
    }
  };

  global.PaperData = {
    COLORS,
    CONST,
    UNITS,
    UNIT_MAP,
    CPU_CONFIG,
    MAPS,
    MAP_BY_ID,
    SYNERGIES,
    getMineCost: function (mineLevel) {
      return Math.round(CONST.MINE_BASE_COST * Math.pow(CONST.MINE_COST_MULT, Math.max(0, mineLevel)));
    },
    getRoundMult: function (round) {
      return 1 + Math.max(0, round - 1) * CONST.ROUND_INCOME_STEP;
    },
    getTapIncome: function (mineLevel, round, castleHp) {
      const base = CONST.BASE_TAP_INCOME + Math.max(0, mineLevel) * CONST.MINE_INCOME_STEP;
      const roundMult = 1 + Math.max(0, round - 1) * CONST.ROUND_INCOME_STEP;
      const comeback = castleHp <= CONST.COMEBACK_HP ? CONST.COMEBACK_MULT : 1;
      return Math.max(1, Math.round(base * roundMult * comeback));
    }
  };
})(window);
