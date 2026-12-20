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
    goldLight: "#FFE27A",
    comeback: "#F08C2E",
    comebackLight: "#FDE2C4",
    ready: "#18A874",

    shadow: "rgba(36, 41, 51, 0.10)",
    shadowStrong: "rgba(36, 41, 51, 0.16)",
    text: "#242933",
    textMuted: "#6B7280",
    white: "#FFFFFF",

    blue: {
      main: "#2A6AE4",
      dark: "#1D4FAF",
      tint: "#E4ECFA",
      soft: "rgba(42, 106, 228, 0.14)",
      glow: "rgba(42, 106, 228, 0.28)"
    },
    red: {
      main: "#E05252",
      dark: "#B83838",
      tint: "#FBE6E6",
      soft: "rgba(224, 82, 82, 0.14)",
      glow: "rgba(224, 82, 82, 0.28)"
    }
  };

  const CONST = {
    CASTLE_MAX_HP: 1000,
    COMEBACK_HP: 500,
    COMEBACK_MULT: 1.3,

    START_GOLD: 45,
    BASE_TAP_INCOME: 3,
    MINE_BASE_COST: 20,
    MINE_COST_MULT: 1.4,
    MINE_INCOME_STEP: 2,
    ROUND_INCOME_STEP: 0.2,
    BONUS_RING_GOLD: 30,

    TAP_DURATION: 12.0,
    COUNTDOWN_DURATION: 2.1,     // 3・2・1 (0.7s each)
    TAP_COUNTDOWN_DURATION: 2.1, // 連打前 3・2・1 (0.7s each)
    BATTLE_DURATION: 30.0,
    DASH_DURATION: 5.0,
    WIPE_DASH_DURATION: 6.0,

    GRID_ROWS: 3, // 0:前衛, 1:中衛, 2:後衛
    GRID_COLS: 5,

    MAX_DPR: 3
  };

  // 各兵種のステータスはカード・仕様書どおりの値。
  // squadSizeは1マス配置時に湧く小隊人数（迫力と視認性を両立）
  const UNITS = [
    {
      id: "infantry",
      name: "歩兵",
      cost: 15,
      hp: 60,
      atk: 12,
      range: 22,
      speed: 62,
      cooldown: 0.85,
      radius: 7.0,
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
        '<ellipse cx="16" cy="24" rx="8" ry="3" fill="rgba(36,41,51,0.12)"/>' +
        '<circle cx="15" cy="17" r="7.5" fill="currentColor"/>' +
        '<circle cx="13" cy="15" r="2.2" fill="#FFFFFF" opacity="0.5"/>' +
        '<line x1="20" y1="20" x2="27" y2="8" stroke="#242933" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="9.5" cy="19" r="3.8" fill="#FFFFFF" stroke="currentColor" stroke-width="2"/>' +
        "</svg>"
    },
    {
      id: "shield",
      name: "たて",
      cost: 45,
      hp: 180,
      atk: 10,
      range: 20,
      speed: 48,
      cooldown: 1.0,
      radius: 8.4,
      squadSize: 3,
      flying: false,
      ranged: false,
      aoe: 0,
      cavResist: 0.5, // 騎馬ダメージ半減
      vsRanged: 1,
      castleMult: 0.85,
      projectile: null,
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="25" rx="9.5" ry="3" fill="rgba(36,41,51,0.12)"/>' +
        '<rect x="7" y="11" width="18" height="12" rx="6" fill="currentColor"/>' +
        '<path d="M8 12 Q16 5 24 12" fill="none" stroke="#242933" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M10 12.2 Q16 7.5 22 12.2" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>' +
        "</svg>"
    },
    {
      id: "archer",
      name: "弓兵",
      cost: 30,
      hp: 40,
      atk: 16,
      range: 132,
      speed: 54,
      cooldown: 1.05,
      radius: 6.4,
      squadSize: 3,
      flying: false,
      ranged: true,
      aoe: 0,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 0.85,
      projectile: "arrow",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="24.5" rx="7.5" ry="2.8" fill="rgba(36,41,51,0.12)"/>' +
        '<circle cx="16" cy="18" r="6.8" fill="currentColor"/>' +
        '<circle cx="14.2" cy="16.2" r="2" fill="#FFFFFF" opacity="0.5"/>' +
        '<path d="M9 12 Q16 4 23 12" fill="none" stroke="#242933" stroke-width="2.4" stroke-linecap="round"/>' +
        '<line x1="16" y1="13" x2="16" y2="5" stroke="#242933" stroke-width="1.8" stroke-linecap="round"/>' +
        "</svg>"
    },
    {
      id: "cavalry",
      name: "騎馬",
      cost: 70,
      hp: 90,
      atk: 28,
      range: 24,
      speed: 108,
      cooldown: 0.78,
      radius: 7.8,
      squadSize: 3,
      flying: false,
      ranged: false,
      aoe: 0,
      cavResist: 1,
      vsRanged: 1.5, // 遠距離兵へ1.5倍
      castleMult: 0.95,
      projectile: null,
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="24.5" rx="8" ry="2.8" fill="rgba(36,41,51,0.12)"/>' +
        '<path d="M16 5 L24 22 L16 18 L8 22 Z" fill="currentColor" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M16 7 L19.5 16 L16 14.5 Z" fill="#FFFFFF" opacity="0.45"/>' +
        "</svg>"
    },
    {
      id: "mage",
      name: "魔法",
      cost: 160,
      hp: 55,
      atk: 24,
      range: 148,
      speed: 52,
      cooldown: 1.35,
      radius: 7.4,
      squadSize: 2,
      flying: false,
      ranged: true,
      aoe: 42,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.0,
      projectile: "orb",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="24.5" rx="8" ry="2.8" fill="rgba(36,41,51,0.12)"/>' +
        '<circle cx="16" cy="16" r="7.5" fill="currentColor"/>' +
        '<circle cx="16" cy="16" r="3.6" fill="none" stroke="#FFFFFF" stroke-width="1.8"/>' +
        '<circle cx="24" cy="9" r="2.6" fill="#F2B705"/>' +
        '<circle cx="8" cy="11" r="2" fill="#FFFFFF" stroke="currentColor" stroke-width="1.2"/>' +
        "</svg>"
    },
    {
      id: "catapult",
      name: "投石",
      cost: 350,
      hp: 80,
      atk: 55,
      range: 225,
      speed: 36,
      cooldown: 2.35,
      radius: 10.5,
      squadSize: 1,
      flying: false,
      ranged: true,
      aoe: 56,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.25,
      projectile: "rock",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="25" rx="11" ry="3" fill="rgba(36,41,51,0.12)"/>' +
        '<rect x="7" y="12" width="18" height="11" rx="4" fill="currentColor"/>' +
        '<rect x="5" y="14" width="3" height="7" rx="1.5" fill="#242933"/>' +
        '<rect x="24" y="14" width="3" height="7" rx="1.5" fill="#242933"/>' +
        '<line x1="16" y1="21" x2="16" y2="8" stroke="#242933" stroke-width="2.8" stroke-linecap="round"/>' +
        '<circle cx="16" cy="7.5" r="3.2" fill="#FFFFFF" stroke="#242933" stroke-width="1.6"/>' +
        "</svg>"
    },
    {
      id: "dragon",
      name: "竜",
      cost: 1000,
      hp: 450,
      atk: 85,
      range: 145,
      speed: 66,
      cooldown: 1.35,
      radius: 14.0,
      squadSize: 1,
      flying: true,
      ranged: true,
      aoe: 48,
      cavResist: 1,
      vsRanged: 1,
      castleMult: 1.35,
      projectile: "flame",
      iconSvg:
        '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<ellipse cx="16" cy="26.5" rx="8" ry="2.4" fill="rgba(36,41,51,0.12)"/>' +
        '<path d="M16 7 L29 19 L21 17.5 L16 22 L11 17.5 L3 19 Z" fill="currentColor"/>' +
        '<path d="M16 7 L20 16 L16 14.5 L12 16 Z" fill="#FFFFFF" opacity="0.45"/>' +
        '<circle cx="16" cy="8.5" r="2.2" fill="#F2B705"/>' +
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
      tapRate: 2.1,
      tapJitter: 0.35,
      bonusChance: 0.35,
      mineGoalBase: 1,
      mineChance: 0.4,
      smartOrder: 0.25
    },
    normal: {
      label: "ふつう",
      tapRate: 4.3,
      tapJitter: 0.25,
      bonusChance: 0.65,
      mineGoalBase: 2,
      mineChance: 0.62,
      smartOrder: 0.65
    },
    hard: {
      label: "つよい",
      tapRate: 6.9,
      tapJitter: 0.18,
      bonusChance: 0.9,
      mineGoalBase: 3,
      mineChance: 0.78,
      smartOrder: 0.95
    }
  };

  global.PaperData = {
    COLORS,
    CONST,
    UNITS,
    UNIT_MAP,
    CPU_CONFIG,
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
