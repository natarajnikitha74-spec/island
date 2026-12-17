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
