(function (global) {
  "use strict";

  const COLORS = {
    paperBg: "#F3EDE2",
    paperWhite: "#FFFDF8",
    paperGrid: "#E4DED2",
    contourA: "#EAE2D3",
    contourB: "#E2D8C7",
    riverShadow: "rgba(56, 78, 96, 0.13)",
    river: "#BFD5E2",
    riverLight: "#CEE1EC",
    riverEdge: "#DCE6E4",
    bridge: "#DFCCB0",
    bridgeDark: "#C7AF8D",
    bridgeRail: "#B89B75",
    bridgeEdge: "#CDB798",
    wood: "#B08456",
    woodLight: "#CCA274",
    silver: "#DCE3EC",
    silverLight: "#F2F5F9",
    treeDark: "#9BB38E",
    treeMid: "#B2C7A2",
    treeLight: "#CBE0BA",

    gold: "#F2B705",
    goldDark: "#C79200",
    goldDeep: "#9E7300",
    goldLight: "#FFE27A",
    comeback: "#F08C2E",
    comebackDark: "#C25E00",
    ready: "#18A874",

    shadow: "rgba(44, 48, 58, 0.10)",
    shadowStrong: "rgba(44, 48, 58, 0.15)",
    text: "#353C49",
    textMuted: "#6F7785",
    white: "#FFFDF8",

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
        // Cute die-cut infantry: round helmeted head + tunic body + silver sword (no black lines)
        '<path d="M9 26c0-4 2.8-6.5 6-6.5s6 2.5 6 6.5z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.4"/>' +
        '<circle cx="15" cy="12.5" r="6.2" fill="currentColor" stroke="#FFFDF8" stroke-width="1.4"/>' +
        '<path d="M10.4 10.6a4.8 4.8 0 0 1 7.6-1.8" fill="none" stroke="#FFFDF8" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>' +
        '<rect x="11.5" y="13.5" width="7" height="2.3" rx="1.15" fill="#F6E5D4"/>' +
        // Short silver sword
        '<line x1="24" y1="20" x2="25.8" y2="8.5" stroke="#D8E0EA" stroke-width="3.0" stroke-linecap="round"/>' +
        '<line x1="24" y1="20" x2="25.8" y2="8.5" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>' +
        '<line x1="21.5" y1="18.2" x2="27.2" y2="19.1" stroke="#F2B705" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="23.6" cy="22.8" r="1.8" fill="#B08456"/>' +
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
        // Cute shield bearer: round head peeking + big crest shield (no black lines)
        '<circle cx="16" cy="8.5" r="4.8" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<path d="M16 9 L26.2 12.2 V18.8 C26.2 24 21.4 27.6 16 29.4 C10.6 27.6 5.8 24 5.8 18.8 V12.2 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M16 12.5 V25.2 M10.8 17.8 H21.2" stroke="#FFFDF8" stroke-width="2.6" stroke-linecap="round"/>' +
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
        // Hooded archer chibi + wooden bow + crisp white arrow (unmistakably a person, never an airplane)
        '<path d="M6.5 26.5c0-4 2.5-6.5 5.8-6.5s5.8 2.5 5.8 6.5z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<circle cx="12.3" cy="12.5" r="5.6" fill="currentColor" stroke="#FFFDF8" stroke-width="1.4"/>' +
        '<path d="M12.3 6.8 L6.2 13.2 H18.4 Z" fill="currentColor"/>' +
        '<circle cx="13.5" cy="13.2" r="2.7" fill="#F6E5D4"/>' +
        // Wooden bow
        '<path d="M19.5 6.8 C27.5 10.5 27.5 21.5 19.5 25.2" fill="none" stroke="#B08456" stroke-width="3.2" stroke-linecap="round"/>' +
        '<line x1="19.5" y1="7.5" x2="19.5" y2="24.5" stroke="#E8E1D2" stroke-width="1.2"/>' +
        // White arrow
        '<line x1="15.5" y1="16" x2="27.2" y2="16" stroke="#FFFDF8" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M25.2 13.2 L29.5 16 L25.2 18.8 Z" fill="currentColor"/>' +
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
        // Rounded pony body + rider + forward silver lance (no black lines)
        '<rect x="6" y="16" width="17" height="7.5" rx="3.8" fill="#CCA274" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<path d="M19.5 17.5 L22.5 10.5 Q25 9.2 26.8 11.8 L25.2 14.5 L22.8 19 Z" fill="#CCA274" stroke="#FFFDF8" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<rect x="8.5" y="22.5" width="3.2" height="5.2" rx="1.6" fill="#B08456"/>' +
        '<rect x="18" y="22.5" width="3.2" height="5.2" rx="1.6" fill="#B08456"/>' +
        // Team-colored rider
        '<circle cx="14.2" cy="10.2" r="4.0" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<rect x="10.8" y="13.5" width="6.8" height="5.8" rx="2.4" fill="currentColor"/>' +
        // Silver lance
        '<line x1="9" y1="16.5" x2="29.2" y2="11.5" stroke="#DCE3EC" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M27.2 10 L30.8 11.2 L27.8 13.5 Z" fill="#F2F5F9"/>' +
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
        // Chibi mage: cloak body + pointed hat + wooden staff with glowing gold star (no black lines)
        '<path d="M6.5 27c0-4.2 2.8-7.5 6.5-7.5s6.5 3.3 6.5 7.5z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<circle cx="13" cy="16.8" r="3.6" fill="#F6E5D4"/>' +
        '<path d="M13 4.8 L20.2 15.8 H5.8 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<ellipse cx="13" cy="15.8" rx="9" ry="2.5" fill="currentColor"/>' +
        '<rect x="8.2" y="13.2" width="9.6" height="2" rx="1" fill="#FFFDF8" opacity="0.82"/>' +
        // Wooden staff + gold star
        '<line x1="25" y1="26.8" x2="25" y2="11.5" stroke="#B08456" stroke-width="2.8" stroke-linecap="round"/>' +
        '<path d="M25 3.8 L26.5 7.5 L30.4 7.9 L27.4 10.4 L28.4 14.2 L25 12.1 L21.6 14.2 L22.6 10.4 L19.6 7.9 L23.5 7.5 Z" fill="#F2B705" stroke="#FFFDF8" stroke-width="0.9"/>' +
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
        // Warm wooden catapult + two round wheels + soft boulder (no black lines)
        '<line x1="16" y1="20.5" x2="8.2" y2="9.2" stroke="#B08456" stroke-width="3.6" stroke-linecap="round"/>' +
        '<circle cx="7.8" cy="8.2" r="4.2" fill="#B5BCC6" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<rect x="5.8" y="16.5" width="20.4" height="5.8" rx="2.6" fill="#CCA274" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<rect x="11" y="16.5" width="10" height="5.8" rx="1.2" fill="currentColor" opacity="0.85"/>' +
        '<circle cx="10.2" cy="23.8" r="4.4" fill="#B08456" stroke="#FFFDF8" stroke-width="1.5"/>' +
        '<circle cx="10.2" cy="23.8" r="1.6" fill="#FFFDF8"/>' +
        '<circle cx="21.8" cy="23.8" r="4.4" fill="#B08456" stroke="#FFFDF8" stroke-width="1.5"/>' +
        '<circle cx="21.8" cy="23.8" r="1.6" fill="#FFFDF8"/>' +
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
        // Papercraft dragon silhouette with white die-cut edge (no black lines)
        '<path d="M16 11 L28.5 5.5 L24.5 18 L19 16.5 L19.8 25.5 L16 28.8 L12.2 25.5 L13 16.5 L7.5 18 L3.5 5.5 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M16 3.6 L19.5 11.4 L16 14 L12.5 11.4 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="8.2" r="1.7" fill="#FFE27A"/>' +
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
