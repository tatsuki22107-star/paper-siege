(function (global) {
  "use strict";

  const COLORS = {
    paperBg: "#EFE7D8",
    paperWhite: "#F9F5EC",
    paperGrid: "#E2D8C7",
    contourA: "#E7DEC9",
    contourB: "#DDD2BC",
    riverShadow: "rgba(44, 62, 76, 0.13)",
    river: "#B4CAD8",
    riverLight: "#C5D9E5",
    riverEdge: "#DCE3DE",
    bridge: "#DCC7A7",
    bridgeDark: "#C1A882",
    bridgeRail: "#A68962",
    bridgeEdge: "#C7AF8D",
    wood: "#8C5A3C",
    woodLight: "#B87D56",
    slate: "#5B6575",
    slateLight: "#CBD5E1",
    silver: "#5B6575",
    silverLight: "#CBD5E1",
    treeDark: "#8BA37E",
    treeMid: "#A3BA93",
    treeLight: "#BDD2AB",

    gold: "#D89F22",
    goldDark: "#A67511",
    goldDeep: "#80580B",
    goldLight: "#E8C367",
    comeback: "#D97B29",
    comebackDark: "#9F4E0E",
    ready: "#288F6B",

    shadow: "rgba(44, 48, 57, 0.11)",
    shadowStrong: "rgba(44, 48, 57, 0.17)",
    text: "#2C3039",
    textMuted: "#6B6458",
    white: "#F9F5EC",

    blue: {
      main: "#2F5E9E",
      dark: "#1E4170",
      tint: "#E2E9F2",
      soft: "rgba(47, 94, 158, 0.12)",
      glow: "rgba(47, 94, 158, 0.28)"
    },
    red: {
      main: "#C24B45",
      dark: "#8F322E",
      tint: "#F3E2DF",
      soft: "rgba(194, 75, 69, 0.12)",
      glow: "rgba(194, 75, 69, 0.28)"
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Round wooden coin token (extruded bottom + top face + white rim + broadsword emblem)
        '<ellipse cx="18" cy="23.5" rx="11.2" ry="5.0" fill="rgba(44,48,57,0.16)"/>' +
        '<circle cx="18" cy="20.4" r="11.6" fill="var(--team-dark, currentColor)"/>' +
        '<circle cx="18" cy="17.2" r="11.6" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6"/>' +
        '<circle cx="18" cy="17.2" r="9.2" fill="#F9F5EC" opacity="0.14"/>' +
        '<g transform="translate(18,17.2) rotate(42)" fill="#F9F5EC" stroke="#F9F5EC" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M0 -7.6 L1.9 -4.8 L1.5 2.4 L-1.5 2.4 L-1.9 -4.8 Z" stroke-width="0.4"/>' +
        '<line x1="-4.1" y1="2.5" x2="4.1" y2="2.5" stroke-width="2.0"/>' +
        '<line x1="0" y1="2.8" x2="0" y2="6.3" stroke-width="1.8"/>' +
        '<circle cx="0" cy="6.8" r="1.3" stroke="none"/>' +
        '</g></svg>'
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Thick heater-shield token + crisp bold cross emblem
        '<ellipse cx="18" cy="25.0" rx="10.2" ry="4.4" fill="rgba(44,48,57,0.16)"/>' +
        '<path d="M7.2 12.0 Q18 8.4 28.8 12.0 L28.2 21.6 Q26.8 29.4 18 32.8 Q9.2 29.4 7.8 21.6 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M7.2 8.2 Q18 4.6 28.8 8.2 L28.2 17.8 Q26.8 25.6 18 29.0 Q9.2 25.6 7.8 17.8 Z" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M10.4 10.6 Q18 8.0 25.6 10.6 L25.1 17.4 Q24.0 23.0 18 25.6 Q12.0 23.0 10.9 17.4 Z" fill="#F9F5EC" opacity="0.14"/>' +
        '<path d="M18 11.4 V23.4 M13.2 16.4 H22.8" stroke="#F9F5EC" stroke-width="3.0" stroke-linecap="round"/>' +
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Rounded home-base pentagon token + 45-degree tilted bow & arrow emblem
        '<ellipse cx="18" cy="24.2" rx="10.4" ry="4.4" fill="rgba(44,48,57,0.16)"/>' +
        '<path d="M18 7.8 Q20.4 7.8 22.0 9.4 L28.2 15.6 Q29.8 17.2 29.4 19.6 L28.2 27.4 Q27.8 29.8 25.4 29.8 H10.6 Q8.2 29.8 7.8 27.4 L6.6 19.6 Q6.2 17.2 7.8 15.6 L14.0 9.4 Q15.6 7.8 18 7.8 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M18 4.8 Q20.4 4.8 22.0 6.4 L28.2 12.6 Q29.8 14.2 29.4 16.6 L28.2 24.4 Q27.8 26.8 25.4 26.8 H10.6 Q8.2 26.8 7.8 24.4 L6.6 16.6 Q6.2 14.2 7.8 12.6 L14.0 6.4 Q15.6 4.8 18 4.8 Z" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<g transform="translate(18,17.2) rotate(45)" fill="none" stroke="#F9F5EC" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M-5.2 -0.6 A6.2 6.2 0 0 1 5.2 -0.6" stroke-width="2.0"/>' +
        '<polyline points="-5.0,-0.6 0,2.0 5.0,-0.6" stroke-width="1.15"/>' +
        '<line x1="0" y1="6.4" x2="0" y2="-5.4" stroke-width="1.6"/>' +
        '<polygon points="0,-7.8 -2.3,-4.2 2.3,-4.2" fill="#F9F5EC" stroke="none"/>' +
        '<polyline points="-1.9,6.6 0,4.6 1.9,6.6" stroke-width="1.4"/>' +
        '</g></svg>'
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Elongated rounded diamond token + chess knight profile emblem
        '<ellipse cx="18" cy="24.8" rx="9.4" ry="4.2" fill="rgba(44,48,57,0.16)"/>' +
        '<path d="M18 6.4 Q19.8 6.4 21.0 8.0 L28.4 18.0 Q29.6 19.8 28.4 21.6 L21.0 31.6 Q19.8 33.2 18 33.2 Q16.2 33.2 15.0 31.6 L7.6 21.6 Q6.4 19.8 7.6 18.0 L15.0 8.0 Q16.2 6.4 18 6.4 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M18 3.6 Q19.8 3.6 21.0 5.2 L28.4 15.2 Q29.6 17.0 28.4 18.8 L21.0 28.8 Q19.8 30.4 18 30.4 Q16.2 30.4 15.0 28.8 L7.6 18.8 Q6.4 17.0 7.6 15.2 L15.0 5.2 Q16.2 3.6 18 3.6 Z" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M14.4 22.8 H21.6 L20.6 20.2 L18.5 17.8 Q21.2 17.0 22.4 16.0 Q23.2 14.8 21.5 13.0 L19.0 11.4 L17.6 9.6 L17.0 12.0 Q13.8 13.6 14.6 18.6 Z" fill="#F9F5EC"/>' +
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Hexagon tile token + 4-point star sparkle emblem
        '<ellipse cx="18" cy="24.2" rx="10.4" ry="4.4" fill="rgba(44,48,57,0.16)"/>' +
        '<path d="M18 7.8 L28.4 13.8 L28.4 25.8 L18 31.8 L7.6 25.8 L7.6 13.8 Z" fill="var(--team-dark, currentColor)" stroke="var(--team-dark, currentColor)" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M18 5.0 L28.4 11.0 L28.4 23.0 L18 29.0 L7.6 23.0 L7.6 11.0 Z" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M18 10.6 L20.0 15.0 L24.4 17.0 L20.0 19.0 L18 23.4 L16.0 19.0 L11.6 17.0 L16.0 15.0 Z" fill="#F9F5EC"/>' +
        '<circle cx="22.8" cy="12.2" r="1.35" fill="#F9F5EC"/>' +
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Heavy rounded-square siege tile token + catapult emblem
        '<ellipse cx="18" cy="24.6" rx="11.4" ry="4.4" fill="rgba(44,48,57,0.16)"/>' +
        '<rect x="6.0" y="9.2" width="24.0" height="22.4" rx="5.2" fill="var(--team-dark, currentColor)"/>' +
        '<rect x="6.0" y="5.8" width="24.0" height="22.4" rx="5.2" fill="currentColor" stroke="#F9F5EC" stroke-width="1.6"/>' +
        '<g fill="#F9F5EC" stroke="#F9F5EC" stroke-linecap="round">' +
        '<line x1="11.6" y1="19.6" x2="24.4" y2="19.6" stroke-width="2.1"/>' +
        '<line x1="20.4" y1="19.4" x2="14.2" y2="12.6" stroke-width="2.2"/>' +
        '<circle cx="13.4" cy="11.6" r="2.2" stroke="none"/>' +
        '<circle cx="14.0" cy="22.0" r="2.2" stroke="none"/>' +
        '<circle cx="22.0" cy="22.0" r="2.2" stroke="none"/>' +
        '</g></svg>'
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
        '<svg viewBox="0 0 36 36" aria-hidden="true">' +
        // Floating shadow + brass-rimmed wing medallion + roaring dragon emblem (2 swept horns + dorsal spikes + open jaw)
        '<ellipse cx="18" cy="28.4" rx="11.8" ry="3.8" fill="rgba(44,48,57,0.20)"/>' +
        // Wing tabs side + top
        '<path d="M9.5 14.2 L1.6 10.6 L4.2 18.0 L2.6 21.4 L8.6 23.0 Z M26.5 14.2 L34.4 10.6 L31.8 18.0 L33.4 21.4 L27.4 23.0 Z" fill="#A67511" stroke="#D89F22" stroke-width="0.9" stroke-linejoin="round"/>' +
        '<path d="M9.5 12.2 L1.6 8.6 L4.2 16.0 L2.6 19.4 L8.6 21.0 Z M26.5 12.2 L34.4 8.6 L31.8 16.0 L33.4 19.4 L27.4 21.0 Z" fill="currentColor" stroke="#D89F22" stroke-width="1.1" stroke-linejoin="round"/>' +
        // Medallion brass rim
        '<circle cx="18" cy="19.6" r="11.8" fill="#A67511"/>' +
        '<circle cx="18" cy="16.8" r="11.8" fill="currentColor" stroke="#D89F22" stroke-width="1.8"/>' +
        '<circle cx="18" cy="16.8" r="9.8" fill="none" stroke="#E8C367" stroke-width="0.8" opacity="0.65"/>' +
        // Roaring dragon head (2 thick swept horns + open jaw + neck dorsal spikes — unmistakably dragon!)
        '<path d="M11.6 23.2 Q11.4 19.4 12.6 17.4 L10.6 16.4 L13.4 15.2 L11.8 13.8 L14.8 13.2 L11.4 9.2 L15.6 11.4 L14.2 8.2 L18.2 11.2 L20.0 12.2 L25.6 13.6 L21.4 16.2 L25.0 18.6 L19.6 18.8 Q18.8 21.4 17.0 23.6 Z" fill="#F9F5EC"/>' +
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
