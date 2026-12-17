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

