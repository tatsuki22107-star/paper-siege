(function (global) {
  "use strict";

  const { CONST, UNITS, CPU_CONFIG, MAP_BY_ID, getMineCost } = global.PaperData;
  const Sound = global.PaperSound;
  const Renderer = global.PaperRenderer;
  const Engine = global.PaperEngine;

  const SVG_SOUND_ON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>';
  const SVG_SOUND_OFF =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
  const SVG_HOME =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>';

  const dom = {};
  const cardEls = { p1: {}, p2: {} };
  let guardUntil = 0;
  let lastCountdownVal = null;
  let lastRenderedPhase = null;

  function $(id) {
    return document.getElementById(id);
  }

  function cacheDom() {
    dom.stage = $("stage");
    dom.canvas = $("game-canvas");
    dom.hudP1 = $("hud-p1");
    dom.hudP2 = $("hud-p2");
    dom.hudP2Inner = $("hud-p2-inner");
    dom.p1Label = $("p1-label");
    dom.p2Label = $("p2-label");
    dom.p1HpFill = $("p1-hp-fill");
    dom.p2HpFill = $("p2-hp-fill");
    dom.p1HpNum = $("p1-hp-num");
    dom.p2HpNum = $("p2-hp-num");
    dom.p1GoldPill = $("p1-gold-pill");
    dom.p2GoldPill = $("p2-gold-pill");
    dom.p1GoldNum = $("p1-gold-num");
    dom.p2GoldNum = $("p2-gold-num");
    dom.p2RoundChip = $("p2-round-chip");

    dom.shopP1 = $("shop-p1");
    dom.shopP2 = $("shop-p2");
    dom.unitGuideP1 = $("unit-guide-p1");
    dom.unitGuideP2 = $("unit-guide-p2");
    dom.cpuTapBadge = $("cpu-tap-badge");
    dom.cpuTapText = $("cpu-tap-text");
    dom.unitStripP1 = $("unit-strip-p1");
    dom.unitStripP2 = $("unit-strip-p2");
    dom.btnMineP1 = $("btn-mine-p1");
    dom.btnMineP2 = $("btn-mine-p2");
    dom.mineTextP1 = $("mine-text-p1");
    dom.mineTextP2 = $("mine-text-p2");
    dom.mineCostP1 = $("mine-cost-p1");
    dom.mineCostP2 = $("mine-cost-p2");
    dom.btnOkP1 = $("btn-ok-p1");
    dom.btnOkP2 = $("btn-ok-p2");

    dom.btnAudioGame = $("btn-audio-game");
    dom.btnHomeGame = $("btn-home-game");
    dom.btnAudioTitle = $("btn-audio-title");

    dom.centerPill = $("center-pill");
    dom.centerPillText = $("center-pill-text");
    dom.centerPillP2 = $("center-pill-p2");
    dom.centerPillP2Text = $("center-pill-p2-text");

    dom.countdownOverlay = $("countdown-overlay");
    dom.countdownLabel = $("countdown-label");
    dom.countdownNum = $("countdown-num");

    dom.intermissionScreen = $("intermission-screen");
    dom.intermissionTopNote = $("intermission-top-note");
    dom.intermissionTitle = $("intermission-title");
    dom.intermissionSummary = $("intermission-summary");
    dom.intermissionNext = $("intermission-next");
    dom.btnNextRound = $("btn-next-round");

    dom.titleScreen = $("title-screen");
    dom.btnStart2p = $("btn-start-2p");
    dom.btnStartCpu = $("btn-start-cpu");
    dom.diffButtons = Array.prototype.slice.call(document.querySelectorAll(".diff-pill"));
    dom.mapButtons = Array.prototype.slice.call(document.querySelectorAll(".map-pill"));

    dom.resultScreen = $("result-screen");
    dom.resultCard = $("result-card");
    dom.resultBadge = $("result-badge");
    dom.resultTitle = $("result-title");
    dom.resultStats = $("result-stats");
    dom.statsP1Name = $("stats-p1-name");
    dom.statsP2Name = $("stats-p2-name");
    dom.statsP1Tap = $("stats-p1-tap");
    dom.statsP2Tap = $("stats-p2-tap");
    dom.statsP1Gold = $("stats-p1-gold");
    dom.statsP2Gold = $("stats-p2-gold");
    dom.statsP1Mvp = $("stats-p1-mvp");
    dom.statsP2Mvp = $("stats-p2-mvp");
    dom.btnRematch = $("btn-rematch");
    dom.btnToTitle = $("btn-to-title");
  }

  function buildUnitStrip(team, container) {
    container.textContent = "";
    UNITS.forEach(function (u) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "unit-card";
      btn.dataset.unitId = u.id;
      btn.dataset.team = team;
      btn.style.color = team === "p1" ? "#2F5E9E" : "#C24B45";
      btn.innerHTML =
        u.iconSvg +
        '<span class="unit-name">' + u.name + "</span>" +
        '<span class="unit-cost">' + u.cost + "G</span>";
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        e.stopPropagation();
        Sound.unlock();
        if (performance.now() < guardUntil) return;
        Engine.selectUnit(team, u.id);
      });
      container.appendChild(btn);
      cardEls[team][u.id] = btn;
    });
  }

  function updateAudioIcons() {
    const svg = Sound.isEnabled() ? SVG_SOUND_ON : SVG_SOUND_OFF;
    dom.btnAudioGame.innerHTML = svg;
    dom.btnAudioTitle.innerHTML = svg;
  }

  function syncCanvasInsets() {
    const cs = getComputedStyle(document.documentElement);
    const safeTop = parseFloat(cs.getPropertyValue("--safe-top")) || 0;
    const safeBot = parseFloat(cs.getPropertyValue("--safe-bottom")) || 0;
    const baseTop = safeTop + 46;
    const baseBot = safeBot + 46;
    let topReserve = baseTop;
    let botReserve = baseBot;

    if (dom.hudP1 && dom.shopP1 && !dom.shopP1.classList.contains("hidden")) {
      botReserve = Math.max(baseBot, Math.ceil(dom.hudP1.offsetHeight));
    }
    if (dom.hudP2 && dom.shopP2 && !dom.shopP2.classList.contains("hidden")) {
      topReserve = Math.max(baseTop, Math.ceil(dom.hudP2.offsetHeight));
    }
    Renderer.setInsets({
      topHud: baseTop,
      botHud: baseBot,
      topPlaceReserve: topReserve,
      botPlaceReserve: botReserve
    });
  }

  function getGoldTarget(team) {
    if (!dom.stage) return null;
    const stageRect = dom.stage.getBoundingClientRect();
    const pill = team === "p1" ? dom.p1GoldPill : dom.p2GoldPill;
    if (!pill) return null;
    const r = pill.getBoundingClientRect();
    return {
      x: r.left - stageRect.left + r.width * 0.5,
      y: r.top - stageRect.top + r.height * 0.5
    };
  }

  function updateShop(team, p, isVisible) {
    const shopEl = team === "p1" ? dom.shopP1 : dom.shopP2;
    const mineBtn = team === "p1" ? dom.btnMineP1 : dom.btnMineP2;
    const mineText = team === "p1" ? dom.mineTextP1 : dom.mineTextP2;
    const mineCostEl = team === "p1" ? dom.mineCostP1 : dom.mineCostP2;
    const okBtn = team === "p1" ? dom.btnOkP1 : dom.btnOkP2;

    shopEl.classList.toggle("hidden", !isVisible);
    if (!isVisible) return;

    UNITS.forEach(function (u) {
      const btn = cardEls[team][u.id];
      if (!btn) return;
      btn.classList.toggle("selected", p.selectedUnit === u.id);
      btn.classList.toggle("unaffordable", p.gold < u.cost);
    });

    const mCost = getMineCost(p.mineLevel);
    const nextTap = global.PaperData.getTapIncome(p.mineLevel + 1, Engine.state.round, p.castleHp);
    mineText.textContent = "鉱山Lv" + (p.mineLevel + 1) + " (" + mCost + "G)";
    mineCostEl.textContent = "→ 次+" + nextTap + "G";
    mineBtn.classList.toggle("unaffordable", p.gold < mCost || p.ready);

    // 1-line unit guide bar at top of shop (plus compact active synergy indicator)
    const guideEl = team === "p1" ? dom.unitGuideP1 : dom.unitGuideP2;
    const sel = global.PaperData.UNIT_MAP[p.selectedUnit];
    if (guideEl && sel) {
      const syn = Engine.state.synergies && Engine.state.synergies[team];
      const activeTags = [];
      if (syn && syn.counts) {
        if (syn.counts.shieldWall > 0) activeTags.push("盾壁");
        if (syn.counts.supportFire > 0) activeTags.push("援護");
        if (syn.counts.cavCharge > 0) activeTags.push("騎連");
      }
      if (activeTags.length > 0) {
        guideEl.textContent = sel.name + "(" + sel.cost + "G) HP" + sel.hp + " 攻" + sel.atk + "｜✦" + activeTags.join("・");
      } else {
        guideEl.textContent = sel.name + "（" + sel.cost + "G）：" + sel.role + "｜HP" + sel.hp + " 攻" + sel.atk;
      }
    }

    okBtn.classList.toggle("ready", p.ready);
    okBtn.textContent = p.ready ? "じゅんびOK ✓" : "OK";
  }

  function updateUI(st) {
    const inGame = st.phase !== "title";
    dom.titleScreen.classList.toggle("hidden", st.phase !== "title");
    dom.resultScreen.classList.toggle("hidden", st.phase !== "result");
    dom.hudP1.classList.toggle("hidden", !inGame);
    dom.hudP2.classList.toggle("hidden", !inGame);

    const rotated2p = st.mode === "2p";
    dom.hudP2Inner.classList.toggle("rotated", rotated2p);

    const p1 = st.players.p1;
    const p2 = st.players.p2;

    dom.p1Label.textContent = "1P";
    dom.p2Label.textContent = st.mode === "cpu" ? ("CPU " + CPU_CONFIG[st.difficulty].label) : "2P";
    dom.p2RoundChip.textContent = "R" + st.round;

    dom.p1HpNum.textContent = String(Math.max(0, Math.round(p1.castleHp)));
    dom.p2HpNum.textContent = String(Math.max(0, Math.round(p2.castleHp)));
    dom.p1HpFill.style.width = Math.max(0, Math.min(100, (p1.castleHp / CONST.CASTLE_MAX_HP) * 100)) + "%";
    dom.p2HpFill.style.width = Math.max(0, Math.min(100, (p2.castleHp / CONST.CASTLE_MAX_HP) * 100)) + "%";

    dom.p1GoldNum.textContent = String(Math.max(0, Math.floor(p1.gold)));
    dom.p2GoldNum.textContent = String(Math.max(0, Math.floor(p2.gold)));
    dom.p1GoldPill.classList.toggle("pop", p1.goldPop > 0.3);
    dom.p2GoldPill.classList.toggle("pop", p2.goldPop > 0.3);

    // Shops shown only in Phase 2 (CPU never shows top shop)
    updateShop("p1", p1, st.phase === "place");
    updateShop("p2", p2, st.phase === "place" && st.mode === "2p");

    // Compact CPU tapping badge only during VS CPU Phase 1
    const showCpuTap = st.mode === "cpu" && st.phase === "tap";
    dom.cpuTapBadge.classList.toggle("hidden", !showCpuTap);
    if (showCpuTap) {
      dom.cpuTapText.textContent = "CPU 連打中… (+" + p2.tapIncome + "G/回)";
    }

    // Center phase pill (edge-parked during place/battle so bridge capture flags are never covered)
    let showPill = false;
    let pillText = "";
    let pillFade = 1;
    let edgeCorner = false;
    if (st.phase === "tap") {
      showPill = true;
      pillText = "R" + st.round + " · " + st.timer.toFixed(1) + "s";
    } else if (st.phase === "place") {
      showPill = true;
      const mapInfo = MAP_BY_ID[st.mapId];
      const mapShort = mapInfo ? mapInfo.name : "";
      if (st.mode === "cpu") {
        edgeCorner = true;
        pillText = mapShort;
      } else {
        pillText = (mapShort ? mapShort + " · " : "") + "OK!";
      }
    } else if (st.phase === "battle") {
      showPill = true;
      if (st.dashActive) {
        pillText = "とつげき！";
        if (st.dashBannerAge >= 1.0) {
          pillFade = Math.max(0, 1 - (st.dashBannerAge - 1.0) / 0.35);
          if (pillFade <= 0.01) showPill = false;
        }
      } else {
        edgeCorner = true;
        pillText = st.timer.toFixed(1) + "s";
      }
    }
    dom.centerPill.classList.toggle("hidden", !showPill);
    dom.centerPill.classList.toggle("edge-corner", edgeCorner);
    dom.centerPill.style.opacity = String(pillFade);
    if (showPill) dom.centerPillText.textContent = pillText;

    const showP2Pill = showPill && st.mode === "2p";
    dom.centerPill.classList.toggle("split-bottom", showP2Pill && !edgeCorner);
    dom.centerPillP2.classList.toggle("hidden", !showP2Pill);
    dom.centerPillP2.classList.toggle("edge-corner", edgeCorner);
    dom.centerPillP2.style.opacity = String(pillFade);
    if (showP2Pill) dom.centerPillP2Text.textContent = pillText;

    // 3・2・1 Countdown overlay (battle start & tap start)
    const showCd = st.phase === "countdown" || st.phase === "tap_countdown";
    dom.countdownOverlay.classList.toggle("hidden", !showCd);
    if (showCd) {
      const isTapCd = st.phase === "tap_countdown";
      dom.countdownLabel.classList.toggle("hidden", !isTapCd);
      dom.countdownLabel.textContent = isTapCd ? ("R" + st.round + " 連打スタート！") : "";
      const n = Math.max(1, Math.min(3, Math.ceil(st.timer / 0.7)));
      const key = st.phase + ":" + n;
      if (key !== lastCountdownVal) {
        lastCountdownVal = key;
        dom.countdownNum.textContent = String(n);
        dom.countdownNum.style.animation = "none";
        void dom.countdownNum.offsetWidth;
        dom.countdownNum.style.animation = "";
      }
    } else {
      lastCountdownVal = null;
    }

    // Round intermission screen
    const showInter = st.phase === "intermission";
    dom.intermissionScreen.classList.toggle("hidden", !showInter);
    if (showInter && st.intermissionInfo) {
      const info = st.intermissionInfo;
      dom.intermissionTopNote.classList.toggle("hidden", st.mode !== "2p");
      dom.intermissionTopNote.textContent = "R" + info.finishedRound + " おわり · つぎは連打";
      dom.intermissionTitle.textContent = "R" + info.finishedRound + " おわり";
      let bonusTxt = "";
      if (info.flagBonusP1 > 0 || info.flagBonusP2 > 0) {
        const parts = [];
        if (info.flagBonusP1 > 0) parts.push("青+" + info.flagBonusP1 + "G");
        if (info.flagBonusP2 > 0) parts.push("赤+" + info.flagBonusP2 + "G");
        bonusTxt = " · 橋 " + parts.join("/");
      }
      dom.intermissionSummary.textContent = "のこり兵力 青" + info.p1Alive + " / 赤" + info.p2Alive + bonusTxt;
      dom.intermissionNext.textContent = "つぎは R" + info.nextRound + " の 連打タイム！";
    }

    // Difficulty & map pills
    dom.diffButtons.forEach(function (b) {
      b.classList.toggle("active", b.dataset.diff === st.difficulty);
    });
    dom.mapButtons.forEach(function (b) {
      b.classList.toggle("active", b.dataset.map === (st.selectedMap || "random"));
    });

    // Result screen + match stats card
    if (st.phase === "result") {
      dom.resultCard.classList.remove("win-blue", "win-red", "win-draw");
      dom.resultBadge.classList.remove("win-red", "win-draw");
      if (st.winner === "p1") {
        dom.resultCard.classList.add("win-blue");
        dom.resultTitle.textContent = st.mode === "cpu" ? "あなたの勝ち！" : "青軍 (1P) の勝ち！";
      } else if (st.winner === "p2") {
        dom.resultCard.classList.add("win-red");
        dom.resultBadge.classList.add("win-red");
        dom.resultTitle.textContent = st.mode === "cpu" ? "CPUの勝ち" : "赤軍 (2P) の勝ち！";
      } else {
        dom.resultCard.classList.add("win-draw");
        dom.resultBadge.classList.add("win-draw");
        dom.resultTitle.textContent = "ひきわけ";
      }
      const summary = Engine.getMatchSummary ? Engine.getMatchSummary() : null;
      const mapLabel = summary && summary.mapName ? (" · " + summary.mapName) : "";
      dom.resultStats.textContent = "R" + st.round + " 決着" + mapLabel + " · 残HP " +
        Math.max(0, Math.round(p1.castleHp)) + " / " + Math.max(0, Math.round(p2.castleHp));

      if (summary) {
        dom.statsP1Name.textContent = "1P";
        dom.statsP2Name.textContent = st.mode === "cpu" ? ("CPU " + CPU_CONFIG[st.difficulty].label) : "2P";
        dom.statsP1Tap.textContent = summary.p1.tapRate.toFixed(1) + "/秒";
        dom.statsP2Tap.textContent = summary.p2.tapRate.toFixed(1) + "/秒";
        dom.statsP1Gold.innerHTML = summary.p1.goldEarned + "G" +
          (summary.p1.flagGold > 0 ? '<span class="stats-sub">橋 +' + summary.p1.flagGold + "G</span>" : "");
        dom.statsP2Gold.innerHTML = summary.p2.goldEarned + "G" +
          (summary.p2.flagGold > 0 ? '<span class="stats-sub">橋 +' + summary.p2.flagGold + "G</span>" : "");
        dom.statsP1Mvp.innerHTML = summary.p1.mvpSvg
          ? summary.p1.mvpSvg + "<span>" + summary.p1.mvpName + "</span>"
          : "—";
        dom.statsP2Mvp.innerHTML = summary.p2.mvpSvg
          ? summary.p2.mvpSvg + "<span>" + summary.p2.mvpName + "</span>"
          : "—";
      }
    }

    if (st.phase !== lastRenderedPhase) {
      lastRenderedPhase = st.phase;
      syncCanvasInsets();
    }
  }

  function bindEvents() {
    // Multi-touch independent taps on Canvas
    dom.canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Sound.unlock();
      if (performance.now() < guardUntil) return;
      const rect = dom.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      Engine.handleCanvasTap(px, py);
    }, { passive: false });

    // Shop buttons
    ["p1", "p2"].forEach(function (team) {
      const mineBtn = team === "p1" ? dom.btnMineP1 : dom.btnMineP2;
      const okBtn = team === "p1" ? dom.btnOkP1 : dom.btnOkP2;
      mineBtn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        e.stopPropagation();
        Sound.unlock();
        if (performance.now() < guardUntil) return;
        Engine.upgradeMine(team);
      });
      okBtn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        e.stopPropagation();
        Sound.unlock();
        if (performance.now() < guardUntil) return;
        Engine.toggleReady(team);
      });
    });

    // Title buttons
    dom.btnStart2p.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Sound.unlock();
      guardUntil = performance.now() + 280;
      Sound.playOk(true);
      Engine.startMatch("2p");
    });

    dom.btnStartCpu.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Sound.unlock();
      guardUntil = performance.now() + 280;
      Sound.playOk(true);
      Engine.startMatch("cpu");
    });

    dom.diffButtons.forEach(function (btn) {
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        Sound.unlock();
        Sound.playPlace();
        Engine.setDifficulty(btn.dataset.diff);
      });
    });

    dom.mapButtons.forEach(function (btn) {
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        Sound.unlock();
        Sound.playPlace();
        Engine.setSelectedMap(btn.dataset.map);
      });
    });

    // Audio toggles
    function toggleAudio(e) {
      e.preventDefault();
      e.stopPropagation();
      Sound.unlock();
      Sound.setEnabled(!Sound.isEnabled());
      updateAudioIcons();
      if (Sound.isEnabled()) Sound.playPlace();
    }
    dom.btnAudioGame.addEventListener("pointerdown", toggleAudio);
    dom.btnAudioTitle.addEventListener("pointerdown", toggleAudio);

    // Home / Rematch / To title
    dom.btnHomeGame.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      Sound.unlock();
      guardUntil = performance.now() + 260;
      Sound.playRefund();
      Engine.goToTitle();
    });

    dom.btnRematch.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Sound.unlock();
      guardUntil = performance.now() + 280;
      Sound.playOk(true);
      Engine.startMatch(Engine.state.mode);
    });

    dom.btnToTitle.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Sound.unlock();
      guardUntil = performance.now() + 260;
      Sound.playRefund();
      Engine.goToTitle();
    });

    dom.btnNextRound.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      Sound.unlock();
      guardUntil = performance.now() + 300;
      Sound.playOk(true);
      Engine.startNextRound();
    });

    window.addEventListener("resize", syncCanvasInsets);
  }

  function start() {
    cacheDom();
    dom.btnHomeGame.innerHTML = SVG_HOME;
    updateAudioIcons();
    buildUnitStrip("p1", dom.unitStripP1);
    buildUnitStrip("p2", dom.unitStripP2);
    Renderer.init(dom.canvas);
    syncCanvasInsets();
    bindEvents();
    Engine.init({
      onStateChange: updateUI,
      getGoldTarget: getGoldTarget
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})(window);
