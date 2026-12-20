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
    wood: "#8C5A3C",
    woodLight: "#B87D56",
    slate: "#5B6575",
    slateLight: "#CBD5E1",
    silver: "#5B6575",
    silverLight: "#CBD5E1",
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
        // Armored shoulders & trapezoid tunic
        '<path d="M7.5 28 C7.5 21 9.5 17 14 17 C18.5 17 20.5 21 20.5 28 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<path d="M7.2 19.6 C7.2 17 9.6 15.8 11.4 17.2 C10.4 19.4 8.6 20.8 7.2 19.6 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M20.8 19.6 C20.8 17 18.4 15.8 16.6 17.2 C17.6 19.4 19.4 20.8 20.8 19.6 Z" fill="var(--team-dark, currentColor)"/>' +
        '<rect x="9.2" y="23.2" width="9.6" height="2.4" rx="1.1" fill="var(--team-dark, currentColor)"/>' +
        // Knight helm crest + round helmet + T-visor shadow
        '<path d="M13.2 7.2 C12.2 4.2 15.8 3.6 16.8 6.8 L14 8.0 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M8.6 13.5 C8.6 8.2 11.2 6.8 14 6.8 C16.8 6.8 19.4 8.2 19.4 13.5 C19.4 16.4 17.2 18.0 14 18.0 C10.8 18.0 8.6 16.4 8.6 13.5 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<path d="M10.4 12.2 H17.6 M14 12.2 V16.4" stroke="var(--team-dark, #334155)" stroke-width="1.9" stroke-linecap="round"/>' +
        // Broad iron sword tilted up + highlight + gold crossguard
        '<path d="M21.4 19.2 L26.6 5.2 L29.2 4.6 L29.0 7.6 L23.6 20.4 Z" fill="#5B6575" stroke="#FFFDF8" stroke-width="0.9" stroke-linejoin="round"/>' +
        '<line x1="22.8" y1="18.6" x2="27.4" y2="6.2" stroke="#CBD5E1" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="M19.0 18.0 L25.8 20.4" stroke="#F2B705" stroke-width="2.9" stroke-linecap="round"/>' +
        '<line x1="22.4" y1="19.6" x2="20.6" y2="24.2" stroke="#8C5A3C" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="20.3" cy="24.6" r="1.5" fill="#F2B705"/>' +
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
        // Soldier head & shoulder clearly behind shield (right side)
        '<path d="M15 27 C15 20.5 17 16.5 21 16.5 C25 16.5 27.2 20.5 27.2 27 Z" fill="var(--team-dark, currentColor)" stroke="#FFFDF8" stroke-width="1.2"/>' +
        '<path d="M16 12.2 C16 7.8 18.2 6.0 21.2 6.0 C24.2 6.0 26.4 7.8 26.4 12.2 C26.4 15.0 24.4 16.8 21.2 16.8 C18.0 16.8 16 15.0 16 12.2 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<path d="M17.8 11.4 H24.4" stroke="var(--team-dark, #334155)" stroke-width="1.8" stroke-linecap="round"/>' +
        // Heavy iron-rimmed heater shield on left front
        '<path d="M12.5 8.8 L20.4 11.6 V18.6 C20.4 24.2 16.6 27.6 12.5 29.4 C8.4 27.6 4.6 24.2 4.6 18.6 V11.6 Z" fill="#5B6575" stroke="#FFFDF8" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M12.5 10.6 L18.7 12.8 V18.4 C18.7 22.8 15.7 25.7 12.5 27.3 C9.3 25.7 6.3 22.8 6.3 18.4 V12.8 Z" fill="currentColor"/>' +
        '<path d="M12.5 10.6 L18.7 12.8 V18.4 C18.7 22.8 15.7 25.7 12.5 27.3 Z" fill="var(--team-dark, currentColor)" opacity="0.35"/>' +
        '<path d="M12.5 13.0 V24.5 M8.5 17.5 H16.5" stroke="#FFFDF8" stroke-width="2.1" stroke-linecap="round"/>' +
        '<path d="M6.4 12.8 L11.4 10.8" stroke="#CBD5E1" stroke-width="1.3" stroke-linecap="round"/>' +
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
        // Ranger cloak body
        '<path d="M4.2 27.5 C4.8 20.5 7.4 17 11.4 17 C14.6 17 16.4 20.2 16.8 27.5 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M4.2 27.5 L7.4 18.2 L10.2 27.5 Z" fill="var(--team-dark, currentColor)" opacity="0.45"/>' +
        // Pointed back-hooded ranger head (no face parts)
        '<path d="M2.2 10.6 C5.0 7.6 8.2 5.6 11.8 6.4 C15.2 7.2 16.4 10.8 15.6 14.2 C14.8 16.8 12.6 17.6 9.8 17.0 C7.2 16.4 6.2 13.6 2.2 10.6 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<path d="M10.4 10.4 C13.2 10.4 14.6 12.0 14.2 14.4 C12.4 15.4 10.4 14.6 10.0 12.6 Z" fill="var(--team-dark, currentColor)"/>' +
        // Large curved wooden bow with clean spacing
        '<path d="M19.8 5.2 C27.8 9.8 27.8 22.2 19.8 26.8" fill="none" stroke="#8C5A3C" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M20.6 6.4 C26.6 10.6 26.6 21.4 20.6 25.6" fill="none" stroke="#B87D56" stroke-width="1.3" stroke-linecap="round"/>' +
        // Drawn bowstring (subtle "<" chevron)
        '<polyline points="19.6,6.0 16.8,15.8 19.6,26.0" fill="none" stroke="#5B6575" stroke-width="1.15" stroke-linejoin="round" opacity="0.72"/>' +
        // Wooden arrow + crisp team-colored fletching + iron arrowhead
        '<line x1="15.0" y1="16.0" x2="27.2" y2="14.6" stroke="#8C5A3C" stroke-width="2.1" stroke-linecap="round"/>' +
        '<path d="M13.6 13.6 L17.4 15.7 L14.2 18.4 L15.2 16.0 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="0.6" stroke-linejoin="round"/>' +
        '<path d="M25.4 12.0 L30.6 14.2 L25.8 17.0 Z" fill="#5B6575" stroke="#CBD5E1" stroke-width="0.6" stroke-linejoin="round"/>' +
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
        // Flowing dark horse tail
        '<path d="M6.4 19.2 C3.4 18.6 1.8 21.2 2.8 24.4 C4.4 22.8 5.8 22.0 7.4 20.8 Z" fill="#6E442B"/>' +
        // 4 tapered galloping legs (thick thigh -> narrow hoof)
        '<path d="M7.6 20.6 L10.2 21.4 L6.4 27.6 L4.6 27.0 Z" fill="#8C5A3C"/>' +
        '<path d="M10.4 21.4 L12.8 21.8 L11.4 28.4 L9.6 28.2 Z" fill="#8C5A3C"/>' +
        '<path d="M16.2 20.8 L18.8 20.4 L22.0 27.0 L20.2 27.6 Z" fill="#B87D56"/>' +
        '<path d="M18.6 19.8 L21.0 19.0 L25.6 23.6 L24.2 24.8 Z" fill="#8C5A3C"/>' +
        // Dark hooves
        '<circle cx="5.4" cy="27.4" r="1.1" fill="#4E3120"/>' +
        '<circle cx="10.4" cy="28.3" r="1.1" fill="#4E3120"/>' +
        '<circle cx="21.2" cy="27.3" r="1.1" fill="#4E3120"/>' +
        '<circle cx="25.0" cy="24.2" r="1.1" fill="#4E3120"/>' +
        // Horse body, graceful neck, pointed ear & clear unobstructed muzzle
        '<path d="M6.2 19.2 C6.4 15.8 10.6 15.4 15.8 16.0 C18.2 13.6 19.8 9.8 21.8 8.2 L22.8 5.2 L24.3 7.6 C26.2 8.2 27.6 10.4 28.4 12.6 C28.6 13.8 27.0 14.8 25.4 14.2 L23.4 13.4 C22.4 16.2 21.8 19.6 19.6 21.6 C16.6 23.2 9.8 23.6 6.2 19.2 Z" fill="#B87D56" stroke="#FFFDF8" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M17.2 15.2 C18.4 12.4 19.8 9.8 21.2 8.6 C20.0 11.4 19.4 13.6 18.8 15.4 Z" fill="#6E442B"/>' +
        // Saddle cloth
        '<path d="M9.8 16.0 H16.6 L16.2 20.6 H10.2 Z" fill="currentColor"/>' +
        // Knight rider matching infantry (crested helm + T-visor + shoulders)
        '<path d="M9.2 16.2 C9.2 11.6 10.8 10.0 13.4 10.0 C16.0 10.0 17.6 11.6 17.6 16.2 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.15"/>' +
        '<path d="M12.4 4.2 C11.8 2.2 14.6 1.8 15.2 4.0 L13.4 4.8 Z" fill="var(--team-dark, currentColor)"/>' +
        '<path d="M10.2 8.6 C10.2 5.2 11.6 4.2 13.4 4.2 C15.2 4.2 16.6 5.2 16.6 8.6 C16.6 10.2 15.2 11.2 13.4 11.2 C11.6 11.2 10.2 10.2 10.2 8.6 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.15"/>' +
        '<path d="M11.6 7.8 H15.2 M13.4 7.8 V10.2" stroke="var(--team-dark, #334155)" stroke-width="1.2" stroke-linecap="round"/>' +
        // Lance held low across rider's waist -> angled slightly forward-up clear of horse face
        '<line x1="7.4" y1="18.6" x2="26.4" y2="15.8" stroke="#8C5A3C" stroke-width="2.0" stroke-linecap="round"/>' +
        '<path d="M25.4 16.2 L23.0 20.6 L22.0 16.8 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="0.65" stroke-linejoin="round"/>' +
        '<path d="M25.6 14.0 L31.2 15.0 L26.0 17.8 Z" fill="#5B6575" stroke="#CBD5E1" stroke-width="0.6" stroke-linejoin="round"/>' +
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
        // Flowing wizard robe
        '<path d="M5.6 28 C6.4 20.8 9.2 17.2 12.8 17.2 C16.4 17.2 19.2 20.8 20.2 28 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<path d="M12.8 17.2 C16.4 17.2 19.2 20.8 20.2 28 H14.8 Z" fill="var(--team-dark, currentColor)" opacity="0.35"/>' +
        // Shadowed collar neck under brim
        '<ellipse cx="12.8" cy="16.6" rx="3.4" ry="2.6" fill="var(--team-dark, #334155)"/>' +
        // Bent pointed wizard hat + wide brim + gold band
        '<ellipse cx="12.8" cy="14.8" rx="9.2" ry="2.7" fill="currentColor" stroke="#FFFDF8" stroke-width="1.2"/>' +
        '<path d="M6.6 14.4 C8.2 9.4 9.8 6.4 13.6 3.6 C15.2 2.4 16.4 3.4 14.8 5.2 C13.8 6.4 14.8 9.4 18.6 14.4 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M8.6 12.2 Q12.8 11.2 16.8 12.2" fill="none" stroke="#F2B705" stroke-width="2.1" stroke-linecap="round"/>' +
        // Long wooden staff + glowing gold star
        '<line x1="24.8" y1="27.8" x2="24.8" y2="10.2" stroke="#8C5A3C" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="24.2" y1="26.5" x2="24.2" y2="11.0" stroke="#B87D56" stroke-width="1.0" stroke-linecap="round"/>' +
        '<path d="M24.8 2.8 L26.5 6.8 L30.6 7.2 L27.4 9.9 L28.4 14.0 L24.8 11.8 L21.2 14.0 L22.2 9.9 L19.0 7.2 L23.1 6.8 Z" fill="#F2B705" stroke="#FFFDF8" stroke-width="0.9"/>' +
        '<circle cx="24.8" cy="8.4" r="1.8" fill="#FFFDF8"/>' +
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
        // Side-profile wooden catapult A-frame
        '<path d="M15.8 21.0 L21.4 10.4 L24.6 21.0" fill="none" stroke="#8C5A3C" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
        // Pulled-back throwing arm + wooden cup + dark slate boulder
        '<line x1="20.4" y1="21.0" x2="7.6" y2="10.8" stroke="#8C5A3C" stroke-width="3.2" stroke-linecap="round"/>' +
        '<line x1="20.0" y1="20.4" x2="8.2" y2="10.8" stroke="#B87D56" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M3.6 11.4 Q7.2 14.4 10.6 10.6" fill="none" stroke="#8C5A3C" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="7.4" cy="8.2" r="4.0" fill="#5B6575" stroke="#FFFDF8" stroke-width="1.2"/>' +
        '<circle cx="6.2" cy="6.8" r="1.4" fill="#CBD5E1"/>' +
        // Long horizontal wooden chassis + team banner plate
        '<rect x="3.8" y="19.6" width="24.2" height="4.8" rx="2.0" fill="#B87D56" stroke="#FFFDF8" stroke-width="1.2"/>' +
        '<rect x="11.2" y="19.8" width="9.6" height="4.4" rx="1.0" fill="currentColor"/>' +
        // Two spoked side-profile wooden wheels
        '<circle cx="9.2" cy="24.4" r="4.6" fill="#8C5A3C" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<circle cx="9.2" cy="24.4" r="2.6" fill="#F3EDE2"/>' +
        '<path d="M9.2 21.8 V27.0 M6.6 24.4 H11.8" stroke="#8C5A3C" stroke-width="1.2"/>' +
        '<circle cx="9.2" cy="24.4" r="1.2" fill="#5B6575"/>' +
        '<circle cx="23.4" cy="24.4" r="4.6" fill="#8C5A3C" stroke="#FFFDF8" stroke-width="1.3"/>' +
        '<circle cx="23.4" cy="24.4" r="2.6" fill="#F3EDE2"/>' +
        '<path d="M23.4 21.8 V27.0 M20.8 24.4 H26.0" stroke="#8C5A3C" stroke-width="1.2"/>' +
        '<circle cx="23.4" cy="24.4" r="1.2" fill="#5B6575"/>' +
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
        // Far mighty bat wing
        '<path d="M12.4 15.6 L4.6 3.0 L10.2 8.2 L12.8 4.2 L15.8 10.4 L19.4 7.6 L17.6 15.8 Z" fill="var(--team-dark, currentColor)" stroke="#FFFDF8" stroke-width="1.0" stroke-linejoin="round"/>' +
        // Stout majestic dragon body, thick chest, open jaw head, twin horns & spear-tipped tail
        '<path d="M2.2 26.2 L4.4 22.8 L6.2 24.4 L7.6 25.0 C9.6 23.6 10.2 20.6 11.8 18.2 C13.8 15.0 17.6 14.0 20.4 13.8 C21.8 12.2 22.2 10.2 23.4 9.0 L21.2 4.4 L24.2 7.8 L25.6 4.8 L26.0 8.2 L30.6 9.4 L27.6 11.4 L30.0 13.0 L25.2 13.0 C24.6 15.0 24.0 17.6 22.0 20.4 C19.8 23.6 15.0 25.0 10.2 26.0 L7.2 26.8 L5.2 28.6 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.15" stroke-linejoin="round"/>' +
        // Warm pale chest/belly plates (gives muscular dragon volume vs seahorse)
        '<path d="M14.2 23.8 C18.2 22.6 21.4 20.2 22.8 16.6 C20.8 18.2 17.4 20.4 13.4 22.2 Z" fill="var(--team-dark, currentColor)" opacity="0.45"/>' +
        // Tiny glowing mouth flame hint inside open jaw
        '<path d="M26.6 11.2 L29.6 11.2 L27.6 12.4 Z" fill="#FFE27A"/>' +
        // Powerful broad foreground bat wing with scalloped membrane & rib lines
        '<path d="M13.6 18.6 L5.6 7.8 L10.8 11.4 L13.4 7.6 L16.8 13.2 L19.6 10.8 L19.0 19.0 Q16.2 18.0 13.6 18.6 Z" fill="currentColor" stroke="#FFFDF8" stroke-width="1.1" stroke-linejoin="round"/>' +
        '<path d="M6.4 8.6 L15.2 17.2 M13.4 8.6 L16.4 17.4" stroke="var(--team-dark, #334155)" stroke-width="1.05" stroke-linecap="round"/>' +
        // Fierce golden eye + two back-swept horns
        '<circle cx="25.6" cy="9.8" r="1.25" fill="#FFE27A"/>' +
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
