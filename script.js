"use strict";

(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const modalLayer = document.getElementById("modal-layer");
  const modalTitle = document.getElementById("modal-title");
  const modalKicker = document.getElementById("modal-kicker");
  const modalCopy = document.getElementById("modal-copy");
  const modalButtons = document.getElementById("modal-buttons");
  const modalFootnote = document.getElementById("modal-footnote");
  const toast = document.getElementById("toast");
  const prompt = document.getElementById("interaction-prompt");
  const hud = {
    level: document.getElementById("level-value"),
    score: document.getElementById("score-value"),
    clues: document.getElementById("clue-value"),
    total: document.getElementById("clue-total"),
    objective: document.getElementById("objective-value"),
    timer: document.getElementById("timer-value"),
    timerCard: document.getElementById("timer-card")
  };

  const WORLD = { width: 960, height: 600 };
  const keys = new Set();
  const state = {
    screen: "start",
    level: 1,
    score: 0,
    clues: [],
    player: { x: 118, y: 306, radius: 13, speed: 205, facing: "down", walk: 0 },
    elapsed: 0,
    remaining: 90,
    time: 0,
    notificationUntil: 0,
    soundOn: false,
    audio: null,
    lastFrame: 0,
    effects: [],
    particles: [],
    platforms: []
  };

  const levels = {
    1: {
      name: "THE SHORELINE",
      total: 3,
      objective: "Find 3 clues to reveal the cave",
      start: { x: 118, y: 306 },
      clues: [
        { x: 287, y: 169, name: "Torn map fragment", detail: "A hand-drawn mark points inland." },
        { x: 548, y: 411, name: "Carved shell", detail: "A spiral symbol is etched into its side." },
        { x: 713, y: 202, name: "Old compass", detail: "Its needle points toward the dark cave." }
      ],
      exit: { x: 827, y: 306, radius: 48, name: "Mysterious cave" },
      obstacles: [
        { x: 213, y: 228, r: 28, type: "tree" }, { x: 365, y: 379, r: 21, type: "rock" },
        { x: 433, y: 179, r: 24, type: "tree" }, { x: 636, y: 330, r: 28, type: "tree" },
        { x: 752, y: 421, r: 20, type: "rock" }, { x: 337, y: 287, r: 15, type: "rock" }
      ]
    },
    2: {
      name: "THE LOST COVE",
      total: 5,
      objective: "Find 5 clues and unlock the treasure",
      start: { x: 117, y: 303 },
      clues: [
        { x: 273, y: 166, name: "Salt-stained journal", detail: "The last page mentions a crescent moon." },
        { x: 433, y: 420, name: "Brass token", detail: "A tiny palm is stamped on the token." },
        { x: 583, y: 172, name: "Glass bottle note", detail: "The message reads: east of the old bridge." },
        { x: 705, y: 385, name: "Pearl pendant", detail: "It glows faintly in the shade." },
        { x: 762, y: 264, name: "Golden compass", detail: "The compass points straight to the chest." }
      ],
      exit: { x: 840, y: 306, radius: 52, name: "Sealed treasure chest" },
      obstacles: [
        { x: 206, y: 211, r: 27, type: "tree" }, { x: 355, y: 328, r: 19, type: "rock" },
        { x: 480, y: 183, r: 25, type: "tree" }, { x: 546, y: 370, r: 18, type: "rock" },
        { x: 662, y: 244, r: 23, type: "tree" }, { x: 728, y: 442, r: 20, type: "rock" },
        { x: 299, y: 439, r: 19, type: "rock" }
      ]
    }
  };

  function showModal(screen, config) {
    state.screen = screen;
    modalLayer.classList.remove("hidden");
    modalTitle.innerHTML = config.title;
    modalKicker.textContent = config.kicker || "";
    modalCopy.innerHTML = config.copy || "";
    modalFootnote.textContent = config.footnote || "";
    modalButtons.replaceChildren();
    (config.buttons || []).forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `action-button${item.secondary ? " secondary" : ""}`;
      button.textContent = item.label;
      button.addEventListener("click", item.action);
      modalButtons.append(button);
    });
  }

  function hideModal() {
    modalLayer.classList.add("hidden");
    state.screen = "playing";
    canvas.focus({ preventScroll: true });
  }

  function showStart() {
    showModal("start", {
      kicker: "A NEW EXPEDITION",
      title: "ISLAND<br><em>MYSTERY</em>",
      copy: "A forgotten island. Three lost clues. One secret waiting beneath the palms.",
      footnote: "A little curiosity goes a long way.",
      buttons: [
        { label: "START EXPLORING", action: () => { beginGame(); } },
        { label: "HOW TO PLAY", secondary: true, action: showInstructions }
      ]
    });
  }

  function showInstructions(returnTo = "start") {
    showModal("instructions", {
      kicker: "YOUR FIELD GUIDE",
      title: "HOW TO<br><em>EXPLORE</em>",
      copy: "<strong>Move</strong> with WASD or the arrow keys. Get close to a glimmering clue and press <strong>E</strong> to collect it. Press <strong>Space</strong> to investigate nearby secrets.<br><br>Find every clue to unlock the cave, then follow the trail to the lost treasure. Level two is timed, so keep moving!",
      footnote: "Tip: trees and rocks block your path. Find a way around.",
      buttons: [
        { label: returnTo === "start" ? "GOT IT" : "RESUME", action: () => {
          if (returnTo === "playing") hideModal();
          else showStart();
        } }
      ]
    });
  }

  function beginGame(keepScore = false) {
    if (!keepScore) state.score = 0;
    state.level = 1;
    state.remaining = 90;
    state.effects.length = 0;
    state.particles.length = 0;
    loadLevel(1);
    hideModal();
    if (!state.audio && !state.soundOn) setSound(true);
    playSound("start");
  }

  function loadLevel(level) {
    state.level = level;
    state.clues = levels[level].clues.map((clue, index) => ({ ...clue, found: false, index }));
    state.player.x = levels[level].start.x;
    state.player.y = levels[level].start.y;
    state.elapsed = 0;
    state.effects.length = 0;
    state.particles.length = 0;
    state.platforms = level === 2 ? [
      { x: 490, y: 284, baseX: 490, baseY: 284, range: 74, speed: .75, phase: 0, width: 74 },
      { x: 626, y: 318, baseX: 626, baseY: 318, range: 52, speed: .95, phase: 2.4, width: 62 },
      { x: 708, y: 348, baseX: 708, baseY: 348, range: 48, speed: .7, phase: 4, width: 58 }
    ] : [];
    refreshHud();
  }

  function refreshHud() {
    const level = levels[state.level];
    const found = state.clues.filter((clue) => clue.found).length;
    hud.level.textContent = `0${state.level} · ${level.name}`;
    hud.score.textContent = String(state.score).padStart(4, "0");
    hud.clues.textContent = String(found);
    hud.total.textContent = String(level.total);
    hud.objective.textContent = found === level.total ? "Return to the marked location" : level.objective;
    hud.timerCard.hidden = state.level !== 2;
    const seconds = Math.max(0, Math.ceil(state.remaining));
    hud.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    hud.timerCard.classList.toggle("urgent", state.level === 2 && state.remaining <= 20);
  }

  let toastTimer;
  function notify(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
  }

  function getExit() {
    const exit = levels[state.level].exit;
    if (state.level === 2) {
      return { ...exit, x: exit.x, y: exit.y };
    }
    return exit;
  }

  function nearestTarget() {
    let best = null;
    let bestDistance = Infinity;
    for (const clue of state.clues) {
      if (clue.found) continue;
      const position = cluePosition(clue);
      const distance = Math.hypot(position.x - state.player.x, position.y - state.player.y);
      if (distance < bestDistance) {
        best = { kind: "clue", item: clue, position, distance };
        bestDistance = distance;
      }
    }
    const exit = getExit();
    const exitDistance = Math.hypot(exit.x - state.player.x, exit.y - state.player.y);
    if (exitDistance < bestDistance) best = { kind: "exit", item: exit, position: exit, distance: exitDistance };
    return best;
  }

  function cluePosition(clue) {
    if (state.level === 2 && clue.index === 3 && state.platforms[2]) {
      return { x: state.platforms[2].x, y: state.platforms[2].y - 31 };
    }
    return { x: clue.x, y: clue.y };
  }

  function investigate() {
    const target = nearestTarget();
    if (!target || target.distance > 76) {
      notify("Nothing nearby... keep exploring.");
      return;
    }
    if (target.kind === "clue") {
      notify(target.item.detail);
      playSound("discover");
    } else if (state.clues.every((clue) => clue.found)) {
      notify(state.level === 1 ? "The cave is open. Press E to enter!" : "The chest is unsealed. Press E to claim the treasure!");
    } else {
      const remaining = state.clues.filter((clue) => !clue.found).length;
      notify(`${target.item.name} is sealed. ${remaining} clue${remaining === 1 ? "" : "s"} still missing.`);
    }
  }

  function interact() {
    const target = nearestTarget();
    if (!target || target.distance > 57) {
      notify("Move closer to investigate.");
      return;
    }
    if (target.kind === "clue") {
      target.item.found = true;
      const position = cluePosition(target.item);
      state.score += 100;
      burst(position.x, position.y, "#ffe09a", 19);
      state.effects.push({ x: position.x, y: position.y, life: .9, maxLife: .9, type: "collect" });
      notify(`Clue found: ${target.item.name}  ·  +100 points`);
      playSound("collect");
      refreshHud();
      if (state.clues.every((clue) => clue.found)) {
        state.score += 100;
        burst(target.position.x, target.position.y, "#b9edc9", 28);
        notify("All clues found! The hidden location is revealed.");
        playSound("unlock");
      }
      return;
    }
    if (!state.clues.every((clue) => clue.found)) {
      notify(`Still locked — find all ${levels[state.level].total} clues first.`);
      playSound("locked");
      return;
    }
    state.score += 200;
    playSound("unlock");
    if (state.level === 1) {
      showModal("levelComplete", {
        kicker: "EXPEDITION COMPLETE",
        title: "THE CAVE<br><em>IS OPEN</em>",
        copy: `You followed every clue to the hidden entrance.<br><br><strong>Current score: ${state.score}</strong>`,
        footnote: "A deeper mystery waits on the far side of the island.",
        buttons: [{ label: "ENTER THE LOST COVE", action: startLevelTwo }]
      });
    } else {
      const timeBonus = Math.ceil(state.remaining) * 5;
      state.score += timeBonus;
      showModal("victory", {
        kicker: "THE ISLAND'S SECRET IS YOURS",
        title: "MYSTERY<br><em>SOLVED!</em>",
        copy: `You uncovered the lost treasure with ${Math.ceil(state.remaining)} seconds to spare.<br><br><strong>Final score: ${state.score}</strong> <span class="bonus-copy">(+${timeBonus} time bonus)</span>`,
        footnote: "Your name will be remembered in the field journal.",
        buttons: [{ label: "PLAY AGAIN", action: () => beginGame(false) }]
      });
    }
    refreshHud();
  }

  function startLevelTwo() {
    state.remaining = 90;
    loadLevel(2);
    hideModal();
    notify("Lost Cove — 90 seconds. Find the five clues!");
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 95;
      state.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .45 + Math.random() * .55, maxLife: .9, color, size: 2 + Math.random() * 3 });
    }
  }

  function movePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("arrowleft") || keys.has("a")) dx--;
    if (keys.has("arrowright") || keys.has("d")) dx++;
    if (keys.has("arrowup") || keys.has("w")) dy--;
    if (keys.has("arrowdown") || keys.has("s")) dy++;
    if (!dx && !dy) return;
    const length = Math.hypot(dx, dy);
    dx = (dx / length) * state.player.speed * dt;
    dy = (dy / length) * state.player.speed * dt;
    if (Math.abs(dx) > Math.abs(dy)) state.player.facing = dx < 0 ? "left" : "right";
    else state.player.facing = dy < 0 ? "up" : "down";
    tryMove(dx, 0);
    tryMove(0, dy);
    state.player.walk += dt * 12;
  }

  function tryMove(dx, dy) {
    const player = state.player;
    const x = player.x + dx;
    const y = player.y + dy;
    if (x < 74 || x > 895 || y < 88 || y > 516) return;
    const solids = levels[state.level].obstacles;
    for (const obstacle of solids) {
      const clearance = obstacle.r + player.radius - 3;
      if (Math.hypot(x - obstacle.x, y - obstacle.y) < clearance) return;
    }
    if (state.level === 2) {
      for (const platform of state.platforms) {
        const clearanceX = platform.width / 2 + player.radius - 5;
        if (Math.abs(x - platform.x) < clearanceX && Math.abs(y - platform.y) < 18) return;
      }
    }
    player.x = x;
    player.y = y;
  }

  function update(dt) {
    state.time += dt;
    if (state.screen !== "playing") return;
    movePlayer(dt);
    if (state.level === 2) {
      state.remaining -= dt;
      if (state.remaining <= 0) {
        state.remaining = 0;
        refreshHud();
        showModal("gameOver", {
          kicker: "THE TIDE HAS TURNED",
          title: "TIME<br><em>RAN OUT</em>",
          copy: `The treasure remains hidden beneath the Lost Cove.<br><br><strong>Score: ${state.score}</strong>`,
          footnote: "The island will be here when you're ready to try again.",
          buttons: [{ label: "RESTART EXPEDITION", action: () => beginGame(false) }]
        });
        return;
      }
    }
    for (const platform of state.platforms) {
      platform.x = platform.baseX + Math.sin(state.time * platform.speed + platform.phase) * platform.range;
      platform.y = platform.baseY + Math.cos(state.time * platform.speed * .7 + platform.phase) * 7;
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const particle = state.particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 48 * dt;
      particle.life -= dt;
      if (particle.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.effects.length - 1; i >= 0; i--) {
      state.effects[i].life -= dt;
      if (state.effects[i].life <= 0) state.effects.splice(i, 1);
    }
    refreshHud();
    updatePrompt();
  }

  function updatePrompt() {
    if (state.screen !== "playing") {
      prompt.classList.remove("visible");
      return;
    }
    const target = nearestTarget();
    if (!target || target.distance > 57) {
      prompt.classList.remove("visible");
      return;
    }
    let text;
    if (target.kind === "clue") text = `E &nbsp; Collect ${target.item.name}`;
    else if (!state.clues.every((clue) => clue.found)) text = `SPACE &nbsp; ${target.item.name} is locked`;
    else text = `E &nbsp; ${state.level === 1 ? "Enter the cave" : "Open the treasure chest"}`;
    prompt.innerHTML = text;
    prompt.classList.add("visible");
  }

  function draw() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    drawWater();
    drawIsland();
    drawDecor();
    drawPlatforms();
    drawExit();
    drawClues();
    drawParticles();
    drawPlayer();
    drawCompass();
  }

  function drawWater() {
    const gradient = ctx.createLinearGradient(0, 0, 960, 600);
    gradient.addColorStop(0, "#17818a");
    gradient.addColorStop(.52, "#1a8990");
    gradient.addColorStop(1, "#116d7a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 960, 600);
    for (let i = 0; i < 38; i++) {
      const x = (i * 127 + Math.sin(state.time * .5 + i) * 24) % 960;
      const y = (i * 83 + Math.cos(state.time * .4 + i * 2) * 18) % 600;
      ctx.globalAlpha = .12 + (Math.sin(state.time * 1.1 + i) + 1) * .07;
      ctx.strokeStyle = "#b9ebd2";
      ctx.lineWidth = i % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.ellipse(x, y, 13 + (i % 5) * 3, 3, -.12, .1, Math.PI - .1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawCloud(125 + Math.sin(state.time * .08) * 16, 72, .72);
    drawCloud(746 + Math.sin(state.time * .06 + 2) * 19, 83, .55);
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.globalAlpha = .12;
    ctx.fillStyle = "#eff6d3";
    ctx.beginPath();
    ctx.ellipse(x, y, 45 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 15 * scale, y - 4 * scale, 18 * scale, 10 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 5 * scale, y - 7 * scale, 22 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIsland() {
    ctx.save();
    ctx.shadowColor = "rgba(7, 45, 37, .35)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#d5b779";
    ctx.beginPath();
    ctx.moveTo(64, 230);
    ctx.bezierCurveTo(93, 127, 220, 91, 337, 105);
    ctx.bezierCurveTo(464, 64, 587, 102, 683, 91);
    ctx.bezierCurveTo(811, 76, 900, 167, 910, 262);
    ctx.bezierCurveTo(942, 374, 853, 473, 743, 490);
    ctx.bezierCurveTo(625, 529, 519, 484, 413, 504);
    ctx.bezierCurveTo(285, 538, 153, 492, 89, 419);
    ctx.bezierCurveTo(41, 363, 35, 286, 64, 230);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#69a65f";
    ctx.beginPath();
    ctx.moveTo(85, 230);
    ctx.bezierCurveTo(110, 150, 224, 120, 335, 128);
    ctx.bezierCurveTo(463, 83, 574, 123, 687, 108);
    ctx.bezierCurveTo(795, 94, 875, 170, 886, 268);
    ctx.bezierCurveTo(912, 363, 837, 445, 734, 465);
    ctx.bezierCurveTo(620, 498, 518, 463, 411, 482);
    ctx.bezierCurveTo(294, 510, 173, 468, 105, 407);
    ctx.bezierCurveTo(62, 360, 57, 286, 85, 230);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = .22;
    ctx.fillStyle = "#a7cb66";
    for (let i = 0; i < 24; i++) {
      const x = 137 + ((i * 103) % 690);
      const y = 146 + ((i * 71) % 302);
      ctx.beginPath();
      ctx.ellipse(x, y, 20 + i % 4 * 3, 5, Math.sin(i) * .4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawBeachDetail(75, 299, -.7);
    drawBeachDetail(860, 224, .3);
    drawBeachDetail(788, 455, .2);
    drawBridge(476, 465);
  }

  function drawBeachDetail(x, y, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = "rgba(255, 233, 176, .55)";
    ctx.fillRect(-18, -2, 36, 4);
    ctx.fillStyle = "rgba(131, 98, 56, .38)";
    ctx.beginPath(); ctx.arc(-7, 1, 2, 0, Math.PI * 2); ctx.arc(8, -1, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBridge(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.05);
    ctx.fillStyle = "rgba(22, 57, 48, .25)";
    ctx.fillRect(-51, 8, 102, 8);
    ctx.fillStyle = "#936744";
    ctx.fillRect(-50, -9, 100, 19);
    ctx.fillStyle = "#c4935b";
    for (let i = -4; i <= 4; i++) {
      ctx.fillRect(i * 11 - 1, -8, 8, 16);
    }
    ctx.fillStyle = "#704c38";
    ctx.fillRect(-52, -13, 104, 3);
    ctx.fillRect(-52, 10, 104, 3);
    ctx.restore();
  }

  function drawDecor() {
    for (const obstacle of levels[state.level].obstacles) {
      if (obstacle.type === "tree") drawPalm(obstacle.x, obstacle.y, obstacle.r / 28);
      else drawRock(obstacle.x, obstacle.y, obstacle.r / 21);
    }
    drawShells();
  }

  function drawPalm(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(26, 61, 43, .23)";
    ctx.beginPath(); ctx.ellipse(6, 8, 35, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#815839";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 1); ctx.quadraticCurveTo(-3, -18, 3, -39); ctx.stroke();
    ctx.strokeStyle = "#aa7b50";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(3, -13); ctx.moveTo(-2, -24); ctx.lineTo(3, -24); ctx.stroke();
    const topX = 3, topY = -40;
    const greens = ["#2f7849", "#438b50", "#5a9a54", "#2d6948"];
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI + i * Math.PI / 3;
      const endX = topX + Math.cos(angle) * 34;
      const endY = topY + Math.sin(angle) * 24 + 6;
      ctx.strokeStyle = greens[i % greens.length];
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.quadraticCurveTo(topX + Math.cos(angle) * 14, topY - 5, endX, endY); ctx.stroke();
      ctx.strokeStyle = "rgba(171, 209, 99, .45)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(endX, endY); ctx.stroke();
    }
    ctx.fillStyle = "#8eb54e";
    ctx.beginPath(); ctx.arc(topX, topY, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawRock(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(28, 60, 45, .2)";
    ctx.beginPath(); ctx.ellipse(2, 5, 21, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#817f66";
    ctx.beginPath();
    ctx.moveTo(-17, 2); ctx.lineTo(-14, -9); ctx.lineTo(-4, -16); ctx.lineTo(8, -13);
    ctx.lineTo(17, -4); ctx.lineTo(15, 5); ctx.lineTo(-11, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#aaa387";
    ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-4, -15); ctx.lineTo(3, -12); ctx.lineTo(-2, -4); ctx.lineTo(-13, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawShells() {
    const shells = [[103, 368], [202, 454], [861, 352], [754, 474], [351, 150], [580, 467]];
    for (const [x, y] of shells) {
      ctx.fillStyle = "#f4d6aa";
      ctx.beginPath(); ctx.arc(x, y, 3, Math.PI, 0); ctx.lineTo(x + 3, y + 2); ctx.lineTo(x - 3, y + 2); ctx.fill();
      ctx.strokeStyle = "rgba(150, 110, 74, .6)";
      ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y + 1); ctx.stroke();
    }
  }

  function drawPlatforms() {
    for (const p of state.platforms) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(state.time + p.phase) * .035);
      ctx.fillStyle = "rgba(21, 55, 48, .25)";
      ctx.beginPath(); ctx.ellipse(0, 9, p.width / 2 + 5, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#956d4a";
      roundRect(-p.width / 2, -8, p.width, 16, 5); ctx.fill();
      ctx.fillStyle = "#c39059";
      for (let x = -p.width / 2 + 10; x < p.width / 2; x += 16) {
        ctx.fillRect(x, -6, 3, 12);
      }
      ctx.strokeStyle = "#e0b276"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-p.width / 2 + 5, -9); ctx.lineTo(p.width / 2 - 5, -9); ctx.stroke();
      ctx.restore();
    }
  }

  function drawExit() {
    const exit = getExit();
    const unlocked = state.clues.length > 0 && state.clues.every((clue) => clue.found);
    const pulse = (Math.sin(state.time * 3) + 1) * .5;
    if (state.level === 1) {
      ctx.save();
      ctx.fillStyle = "rgba(24, 55, 38, .25)";
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y + 24, 47, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#646451";
      ctx.beginPath();
      ctx.moveTo(exit.x - 39, exit.y + 17); ctx.lineTo(exit.x - 34, exit.y - 14);
      ctx.lineTo(exit.x - 17, exit.y - 38); ctx.lineTo(exit.x + 12, exit.y - 42);
      ctx.lineTo(exit.x + 34, exit.y - 21); ctx.lineTo(exit.x + 39, exit.y + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#293d3b";
      ctx.beginPath();
      ctx.moveTo(exit.x - 25, exit.y + 18); ctx.lineTo(exit.x - 21, exit.y - 11);
      ctx.quadraticCurveTo(exit.x, exit.y - 41, exit.x + 22, exit.y - 12);
      ctx.lineTo(exit.x + 27, exit.y + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#4d5545";
      ctx.beginPath(); ctx.ellipse(exit.x - 24, exit.y - 10, 9, 15, -.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(exit.x + 27, exit.y - 8, 9, 17, .5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = unlocked ? `rgba(255, 214, 126, ${.48 + pulse * .48})` : "rgba(34, 51, 44, .6)";
      ctx.lineWidth = unlocked ? 3 : 2;
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y - 3, 34 + pulse * 4, 39 + pulse * 3, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.restore();
      label(exit.x, exit.y + 38, unlocked ? "CAVE OPEN" : "SEALED CAVE", unlocked ? "#fff0bc" : "#c3c4a4");
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(20, 54, 41, .26)";
      ctx.beginPath(); ctx.ellipse(exit.x, exit.y + 18, 41, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#755039";
      roundRect(exit.x - 34, exit.y - 18, 68, 47, 7); ctx.fill();
      ctx.fillStyle = "#bd8a4c";
      roundRect(exit.x - 34, exit.y - 22, 68, 17, 7); ctx.fill();
      ctx.fillStyle = "#d4a660";
      ctx.fillRect(exit.x - 29, exit.y - 10, 58, 3);
      ctx.fillStyle = unlocked ? "#f8d681" : "#97713e";
      roundRect(exit.x - 5, exit.y - 1, 10, 15, 3); ctx.fill();
      ctx.fillStyle = "#4d4934";
      ctx.beginPath(); ctx.arc(exit.x, exit.y + 5, 2, 0, Math.PI * 2); ctx.fill();
      if (unlocked) {
        ctx.strokeStyle = `rgba(255, 221, 136, ${.45 + pulse * .5})`;
        ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(exit.x, exit.y, 47 + pulse * 4, 39 + pulse * 4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      label(exit.x, exit.y + 42, unlocked ? "TREASURE" : "SEALED CHEST", "#fff0bc");
    }
  }

  function drawClues() {
    for (const clue of state.clues) {
      if (clue.found) continue;
      const p = cluePosition(clue);
      const distance = Math.hypot(p.x - state.player.x, p.y - state.player.y);
      const visible = distance < 145;
      const pulse = (Math.sin(state.time * 4 + clue.index) + 1) * .5;
      if (visible) {
        ctx.save();
        ctx.globalAlpha = .25 + pulse * .3;
        ctx.strokeStyle = "#fff1a8";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 12 + pulse * 9, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(p.x, p.y - 3 + Math.sin(state.time * 2.2 + clue.index) * 2);
      ctx.fillStyle = "rgba(28, 60, 40, .23)";
      ctx.beginPath(); ctx.ellipse(0, 8, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (clue.name.toLowerCase().includes("shell") || clue.name.toLowerCase().includes("pearl")) {
        ctx.fillStyle = "#f2ddb0";
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, -.35, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ca9c64"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 4, -.8, 1.5); ctx.stroke();
      } else if (clue.name.toLowerCase().includes("compass") || clue.name.toLowerCase().includes("token")) {
        ctx.fillStyle = clue.name.toLowerCase().includes("token") ? "#c9974e" : "#dcb969";
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff0b5"; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(2, 1); ctx.lineTo(-1, 0); ctx.lineTo(-3, 5); ctx.closePath(); ctx.fill();
      } else if (clue.name.toLowerCase().includes("bottle")) {
        ctx.fillStyle = "#acd3a2"; roundRect(-4, -8, 8, 15, 3); ctx.fill();
        ctx.fillStyle = "#e6d9a1"; ctx.fillRect(-3, 0, 6, 4);
      } else {
        ctx.fillStyle = "#e0c58e";
        ctx.beginPath(); ctx.moveTo(-7, -5); ctx.lineTo(4, -7); ctx.lineTo(7, 4); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#a98b5f"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(3, -3); ctx.moveTo(-3, 2); ctx.lineTo(4, 1); ctx.stroke();
      }
      if (visible) {
        ctx.fillStyle = "#fff0c3"; ctx.font = "700 9px 'DM Sans', sans-serif";
        ctx.textAlign = "center"; ctx.fillText("✦", 0, -12);
      }
      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = state.player;
    const moving = keys.has("w") || keys.has("a") || keys.has("s") || keys.has("d") ||
      keys.has("arrowup") || keys.has("arrowdown") || keys.has("arrowleft") || keys.has("arrowright");
    const bob = moving && state.screen === "playing" ? Math.sin(p.walk) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = "rgba(22, 55, 41, .28)";
    ctx.beginPath(); ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (moving) {
      ctx.fillStyle = "#75533e";
      ctx.fillRect(-7, 6, 5, 8 + Math.sin(p.walk) * 1.5);
      ctx.fillRect(2, 6, 5, 8 - Math.sin(p.walk) * 1.5);
    } else {
      ctx.fillStyle = "#75533e"; ctx.fillRect(-6, 6, 4, 7); ctx.fillRect(2, 6, 4, 7);
    }
    ctx.fillStyle = "#d9794f";
    ctx.beginPath(); ctx.ellipse(0, 1, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f0bf88";
    ctx.beginPath(); ctx.ellipse(0, -9, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ca8751";
    ctx.beginPath(); ctx.ellipse(0, -14, 11, 4, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-9, -15, 18, 3);
    ctx.fillStyle = "#4a4435";
    const eyeOffset = p.facing === "left" ? -3 : p.facing === "right" ? 3 : 0;
    ctx.beginPath();
    ctx.arc(eyeOffset - 2.6, -9, 1, 0, Math.PI * 2);
    ctx.arc(eyeOffset + 2.6, -9, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4ca79";
    ctx.fillRect(-2, -1, 4, 5);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const effect of state.effects) {
      if (effect.type !== "collect") continue;
      const progress = 1 - effect.life / effect.maxLife;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = "#ffe4a0";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(effect.x, effect.y, 10 + progress * 35, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawCompass() {
    ctx.save();
    ctx.globalAlpha = .75;
    ctx.fillStyle = "rgba(9, 48, 51, .42)";
    ctx.beginPath(); ctx.arc(897, 58, 25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(231, 242, 205, .6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(897, 58, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#e6d9ae"; ctx.font = "700 8px 'DM Sans', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("N", 897, 47);
    ctx.fillStyle = "#e8c773";
    ctx.beginPath(); ctx.moveTo(897, 51); ctx.lineTo(901, 62); ctx.lineTo(897, 59); ctx.lineTo(893, 62); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function label(x, y, text, color) {
    ctx.save();
    ctx.font = "700 9px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(27, 49, 41, .64)";
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function roundRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
    draw();
  }

  function setSound(on) {
    state.soundOn = on;
    document.getElementById("sound-button").textContent = on ? "♫" : "♪";
    document.getElementById("sound-button").setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    if (on) startMusic();
    else if (state.audio) {
      state.audio.musicGain.gain.setTargetAtTime(0, state.audio.context.currentTime, .15);
    }
  }

  function startMusic() {
    if (!state.audio) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        notify("Audio is not supported in this browser.");
        state.soundOn = false;
        return;
      }
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = .025;
      gain.connect(context.destination);
      const first = context.createOscillator();
      const second = context.createOscillator();
      first.type = "sine"; first.frequency.value = 110;
      second.type = "sine"; second.frequency.value = 164.81;
      const secondGain = context.createGain(); secondGain.gain.value = .36;
      first.connect(gain); second.connect(secondGain); secondGain.connect(gain);
      first.start(); second.start();
      state.audio = { context, musicGain: gain, notes: [first, second] };
    }
    state.audio.context.resume();
    state.audio.musicGain.gain.setTargetAtTime(.025, state.audio.context.currentTime, .3);
  }

  function playSound(kind) {
    if (!state.soundOn || !state.audio) return;
    const { context } = state.audio;
    const notes = kind === "collect" ? [660, 880] :
      kind === "unlock" ? [392, 523, 784] :
      kind === "discover" ? [440, 554] :
      kind === "locked" ? [180, 145] : [330, 440, 550];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * .085;
      oscillator.type = kind === "locked" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.09, start + .018);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .22);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + .24);
    });
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "escape" && state.screen === "paused") {
      hideModal();
      return;
    }
    if (key === "escape" && state.screen === "playing") {
      showModal("paused", {
        kicker: "TAKE A BREATHER",
        title: "EXPEDITION<br><em>PAUSED</em>",
        copy: "The island can wait. Your progress is safe.",
        footnote: "Press Escape again or choose resume to continue.",
        buttons: [
          { label: "RESUME", action: hideModal },
          { label: "HOW TO PLAY", secondary: true, action: () => showInstructions("playing") }
        ]
      });
      return;
    }
    if (state.screen !== "playing") return;
    if ((key === "e" || key === " ") && !event.repeat) {
      if (key === "e") interact();
      else investigate();
    }
    keys.add(key);
  });
  document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  document.getElementById("pause-button").addEventListener("click", () => {
    if (state.screen === "playing") {
      showModal("paused", {
        kicker: "TAKE A BREATHER",
        title: "EXPEDITION<br><em>PAUSED</em>",
        copy: "The island can wait. Your progress is safe.",
        footnote: "Your expedition timer is paused too.",
        buttons: [{ label: "RESUME", action: hideModal }, { label: "HOW TO PLAY", secondary: true, action: () => showInstructions("playing") }]
      });
    } else if (state.screen === "paused") hideModal();
  });
  document.getElementById("restart-button").addEventListener("click", () => {
    if (state.screen === "playing" || state.screen === "paused" || state.screen === "gameOver") {
      showModal("restartConfirm", {
        kicker: "START FRESH?",
        title: "RESTART<br><em>EXPEDITION</em>",
        copy: "Your current progress and score will be reset.",
        footnote: "Are you sure you want to head back to shore?",
        buttons: [
          { label: "YES, RESTART", action: () => beginGame(false) },
          { label: "KEEP PLAYING", secondary: true, action: () => {
            if (state.level === 1 && state.clues.length === 0) showStart();
            else hideModal();
          } }
        ]
      });
    } else {
      beginGame(false);
    }
  });
  document.getElementById("sound-button").addEventListener("click", () => setSound(!state.soundOn));
  window.addEventListener("resize", resizeCanvas);

  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - (state.lastFrame || timestamp)) / 1000, .04);
    state.lastFrame = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  refreshHud();
  resizeCanvas();
  showStart();
  requestAnimationFrame(gameLoop);
})();
