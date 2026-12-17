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
