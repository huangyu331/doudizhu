import { cardsToText } from "./cards.js";
import { DouDiZhuGame } from "./game.js";
import { canBeat, classifyPlay, enumerateValidPlays } from "./rules.js";

const game = new DouDiZhuGame();
let selectedIds = new Set();
let dragSelecting = false;
let dragMode = "add";
let dragVisitedIds = new Set();
let turnTimerId = null;
let timerTickId = null;
let trackedTurnKey = "";
let turnDeadline = 0;
const TURN_LIMIT_MS = 15000;
let aiDelayTimerId = null;
let suppressCardClick = false;

const els = {
  phase: document.querySelector("#phase-text"),
  turn: document.querySelector("#turn-text"),
  turnBanner: document.querySelector("#turn-banner"),
  lastPlay: document.querySelector("#last-play-text"),
  landlord: document.querySelector("#landlord-text"),
  kitty: document.querySelector("#kitty-text"),
  log: document.querySelector("#log-text"),
  centerPlay: document.querySelector("#center-play"),
  bidControls: document.querySelector("#bid-controls"),
  hand: document.querySelector("#hand"),
  playBtn: document.querySelector("#play-btn"),
  passBtn: document.querySelector("#pass-btn"),
  hintBtn: document.querySelector("#hint-btn"),
  restartBtn: document.querySelector("#restart-btn"),
  leftCount: document.querySelector("#left-card-count"),
  rightCount: document.querySelector("#right-card-count"),
  humanCount: document.querySelector("#human-card-count"),
  leftPlayed: document.querySelector("#left-played-cards"),
  rightPlayed: document.querySelector("#right-played-cards"),
  humanPlayed: document.querySelector("#human-played-cards"),
  leftRole: document.querySelector("#left-role"),
  rightRole: document.querySelector("#right-role"),
  humanRole: document.querySelector("#human-role"),
  leftName: document.querySelector("#left-player-name"),
  rightName: document.querySelector("#right-player-name"),
  leftTableName: document.querySelector("#left-table-name"),
  humanTableName: document.querySelector("#human-table-name"),
  rightTableName: document.querySelector("#right-table-name"),
  leftPanel: document.querySelector("#left-player-panel"),
  rightPanel: document.querySelector("#right-player-panel"),
  humanPanel: document.querySelector("#human-player-panel"),
  statusPanel: document.querySelector(".status-panel"),
  centerStage: document.querySelector(".center-stage"),
  leftTurnIndicator: document.querySelector("#left-turn-indicator"),
  rightTurnIndicator: document.querySelector("#right-turn-indicator"),
  humanTurnIndicator: document.querySelector("#human-turn-indicator"),
};

function state() {
  return game.getState();
}

function setText(element, value) {
  if (element) {
    element.textContent = value;
  }
}

function makeCard(card) {
  const div = document.createElement("div");
  div.className = `card ${card.color}${card.rank >= 16 ? " card-joker" : ""}`;

  if (card.rank >= 16) {
    const rank = document.createElement("div");
    rank.className = "card-rank";
    rank.textContent = card.rank === 17 ? "大王" : "小王";
    const name = document.createElement("div");
    name.className = "card-name";
    name.textContent = card.rank === 17 ? "JOKER" : "joker";
    div.append(rank, name);
    return div;
  }

  const rankTop = document.createElement("div");
  rankTop.className = "card-rank";
  rankTop.textContent = card.shortLabel;

  const suit = document.createElement("div");
  suit.className = "card-suit";
  suit.textContent = card.suit;

  const name = document.createElement("div");
  name.className = "card-name";
  name.textContent = card.label;

  div.append(rankTop, suit, name);
  return div;
}

function renderCards(target, cards) {
  if (!target) {
    return;
  }
  target.replaceChildren(...cards.map(makeCard));
}

function renderTableSlot(target, player) {
  if (!target) {
    return;
  }
  if (player.lastAction === "pass") {
    const note = document.createElement("div");
    note.className = "action-note";
    note.textContent = "不出";
    target.replaceChildren(note);
    return;
  }
  if (!player.lastPlayedCards.length) {
    const note = document.createElement("div");
    note.className = "action-note";
    note.textContent = "等待出牌";
    target.replaceChildren(note);
    return;
  }
  renderCards(target, player.lastPlayedCards);
}

function activeTurnIndex(current) {
  if (current.phase === "bidding") {
    return current.bidTurnIndex;
  }
  if (current.phase === "playing") {
    return current.turnIndex;
  }
  return current.winner;
}

function getTurnKey(current) {
  return `${current.phase}-${current.bidTurnIndex}-${current.turnIndex}-${current.currentTrickOwner}-${current.winner}-${current.players.map((player) => player.handCount).join(",")}`;
}

function updateTimerIndicator(current) {
  const activeId = activeTurnIndex(current);
  const countdown = current.phase === "playing" ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)) : null;
  const text = current.phase === "playing" ? `⏰ ${countdown}s` : "⏰";

  setText(els.humanTurnIndicator, text);
  setText(els.leftTurnIndicator, text);
  setText(els.rightTurnIndicator, text);

  if (els.humanTurnIndicator) {
    els.humanTurnIndicator.style.display = activeId === 0 && current.phase !== "finished" ? "inline" : "none";
  }
  if (els.leftTurnIndicator) {
    els.leftTurnIndicator.style.display = activeId === 1 && current.phase !== "finished" ? "inline" : "none";
  }
  if (els.rightTurnIndicator) {
    els.rightTurnIndicator.style.display = activeId === 2 && current.phase !== "finished" ? "inline" : "none";
  }
}

function clearTurnTimers() {
  if (turnTimerId) {
    window.clearTimeout(turnTimerId);
    turnTimerId = null;
  }
  if (timerTickId) {
    window.clearInterval(timerTickId);
    timerTickId = null;
  }
}

function clearAiDelay() {
  if (aiDelayTimerId) {
    window.clearTimeout(aiDelayTimerId);
    aiDelayTimerId = null;
  }
}

function handleTurnTimeout() {
  const current = state();
  if (current.phase !== "playing" || current.turnIndex !== 0) {
    return;
  }

  const plays = enumerateValidPlays(current.players[0].hand).sort((a, b) => a.length - b.length || a[0].rank - b[0].rank);
  if (current.currentTrick && current.currentTrickOwner !== 0) {
    game.pass(0);
  } else if (plays.length) {
    game.playCards(0, plays[0]);
  }

  selectedIds.clear();
  render();
  processAiTurns();
}

function syncTurnTimer(current) {
  const nextKey = getTurnKey(current);
  if (trackedTurnKey === nextKey) {
    updateTimerIndicator(current);
    return;
  }

  trackedTurnKey = nextKey;
  clearTurnTimers();
  if (current.phase !== "playing" || current.winner !== null) {
    updateTimerIndicator(current);
    return;
  }

  turnDeadline = Date.now() + TURN_LIMIT_MS;
  updateTimerIndicator(current);
  timerTickId = window.setInterval(() => updateTimerIndicator(state()), 250);

  if (current.turnIndex === 0) {
    turnTimerId = window.setTimeout(handleTurnTimeout, TURN_LIMIT_MS);
  }
}

function syncRoles(current) {
  const showRoles = current.phase !== "bidding" && current.landlordIndex !== null;
  const humanRole = current.landlordIndex === 0 ? "地主" : "农民";
  const leftRole = current.landlordIndex === 1 ? "地主" : "农民";
  const rightRole = current.landlordIndex === 2 ? "地主" : "农民";

  setText(els.humanRole, showRoles ? humanRole : "");
  setText(els.leftRole, showRoles ? leftRole : "");
  setText(els.rightRole, showRoles ? rightRole : "");
  setText(els.leftName, current.players[1].name);
  setText(els.rightName, current.players[2].name);
  setText(els.leftTableName, showRoles ? `${current.players[1].name}（${leftRole}）` : current.players[1].name);
  setText(els.rightTableName, showRoles ? `${current.players[2].name}（${rightRole}）` : current.players[2].name);
  setText(els.humanTableName, showRoles ? `我（${humanRole}）` : "我");
}

function renderBidControls(current) {
  els.bidControls.replaceChildren();
  if (current.phase !== "bidding" || current.bidTurnIndex !== 0) {
    return;
  }
  for (const bid of [0, 1, 2, 3]) {
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = bid !== 0 && bid < current.highestBid;
    button.textContent = bid === 0 ? "不抢" : bid === 1 ? "抢地主" : `叫 ${bid} 分`;
    button.addEventListener("click", () => {
      game.applyBid(0, bid);
      render();
      processAiTurns();
    });
    els.bidControls.appendChild(button);
  }
}

function toggleCardSelection(cardId) {
  if (selectedIds.has(cardId)) {
    selectedIds.delete(cardId);
  } else {
    selectedIds.add(cardId);
  }
}

function renderHand(current) {
  const hand = current.players[0].hand;
  els.hand.replaceChildren();
  for (const card of hand) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `card ${card.color}${card.rank >= 16 ? " card-joker" : ""}${selectedIds.has(card.id) ? " selected" : ""}`;
    button.dataset.cardId = card.id;
    button.addEventListener("click", () => {
      if (suppressCardClick) {
        return;
      }
      toggleCardSelection(card.id);
      renderHand(state());
    });
    button.addEventListener("mousedown", (event) => {
      if (event.button !== 0) {
        return;
      }
      suppressCardClick = true;
      dragSelecting = true;
      dragVisitedIds = new Set();
      dragMode = selectedIds.has(card.id) ? "remove" : "add";
      applyDragSelection(card.id, button);
      button.classList.add("dragging");
      event.preventDefault();
    });
    button.addEventListener("mouseenter", () => {
      if (!dragSelecting) {
        return;
      }
      applyDragSelection(card.id, button);
    });
    button.append(...makeCard(card).childNodes);
    els.hand.appendChild(button);
  }
}

function selectedCards(current) {
  return current.players[0].hand.filter((card) => selectedIds.has(card.id));
}

function currentLastPlay(current) {
  if (current.currentTrickOwner === null) {
    return "暂无";
  }
  const player = current.players[current.currentTrickOwner];
  return `${player.name}：${cardsToText(player.lastPlayedCards)}`;
}

function renderStatus() {
  const current = state();
  const activePlayerName =
    current.phase === "bidding"
      ? current.players[current.bidTurnIndex].name
      : current.phase === "playing"
        ? current.players[current.turnIndex].name
        : current.winner !== null ? current.players[current.winner].name : "-";

  els.phase.textContent =
    current.phase === "bidding" ? "叫分阶段" :
    current.phase === "playing" ? "出牌阶段" : "对局结束";
  els.turn.textContent = current.phase === "finished" ? `${activePlayerName} 获胜` : activePlayerName;
  els.turnBanner.textContent =
    current.phase === "finished"
      ? `${activePlayerName} 获胜`
      : current.phase === "bidding"
        ? `当前叫分：${activePlayerName}`
        : current.turnIndex === 0
          ? "轮到你出牌"
          : `轮到 ${activePlayerName} 出牌`;
  els.lastPlay.textContent = currentLastPlay(current);
  els.landlord.textContent = current.landlordIndex === null ? "待定" : current.players[current.landlordIndex].name;
  els.kitty.textContent = current.landlordIndex === null ? "?? ?? ??" : cardsToText(current.kitty);
  els.log.replaceChildren(...current.logs.map((line) => {
    const div = document.createElement("div");
    div.textContent = line;
    return div;
  }));
  els.centerPlay.textContent = current.currentTrickOwner === null
    ? "等待领出"
    : `${current.players[current.currentTrickOwner].name} 当前台面：${cardsToText(current.players[current.currentTrickOwner].lastPlayedCards)}`;
}

function renderPlayers() {
  const current = state();
  els.humanCount.textContent = `${current.players[0].handCount}`;
  els.leftCount.textContent = `${current.players[1].handCount}`;
  els.rightCount.textContent = `${current.players[2].handCount}`;
  renderTableSlot(els.humanPlayed, current.players[0]);
  renderTableSlot(els.leftPlayed, current.players[1]);
  renderTableSlot(els.rightPlayed, current.players[2]);
  syncRoles(current);

  const activeId = activeTurnIndex(current);
  els.humanPanel.classList.toggle("current-turn", current.phase !== "finished" && activeId === 0);
  els.leftPanel.classList.toggle("current-turn", current.phase !== "finished" && activeId === 1);
  els.rightPanel.classList.toggle("current-turn", current.phase !== "finished" && activeId === 2);
  els.statusPanel.classList.toggle("current-turn", current.phase !== "finished");
  els.centerStage.classList.toggle("current-turn", current.phase === "playing");
}

function renderControls() {
  const current = state();
  const isHumanTurn = current.phase === "playing" && current.turnIndex === 0;
  els.playBtn.disabled = !isHumanTurn;
  els.hintBtn.disabled = !isHumanTurn;
  els.passBtn.disabled = !isHumanTurn || current.currentTrickOwner === 0 || current.currentTrickOwner === null;
}

function render() {
  const current = state();
  const validIds = new Set(current.players[0].hand.map((card) => card.id));
  selectedIds = new Set([...selectedIds].filter((id) => validIds.has(id)));
  syncTurnTimer(current);
  renderStatus();
  renderPlayers();
  renderBidControls(current);
  renderHand(current);
  renderControls();
}

function applyDragSelection(cardId, element) {
  if (dragVisitedIds.has(cardId)) {
    return;
  }
  dragVisitedIds.add(cardId);
  if (dragMode === "add") {
    selectedIds.add(cardId);
    element.classList.add("selected");
  } else {
    selectedIds.delete(cardId);
    element.classList.remove("selected");
  }
}

function stopDragSelection() {
  if (!dragSelecting) {
    return;
  }
  dragSelecting = false;
  dragVisitedIds.clear();
  for (const card of els.hand.querySelectorAll(".card.dragging")) {
    card.classList.remove("dragging");
  }
  window.setTimeout(() => {
    suppressCardClick = false;
  }, 0);
}

function processAiTurns() {
  clearAiDelay();
  const current = state();
  if (current.phase === "finished") {
    render();
    return;
  }
  if (current.phase === "bidding" && current.bidTurnIndex !== 0) {
    const delay = 800 + Math.floor(Math.random() * 1400);
    aiDelayTimerId = window.setTimeout(() => {
      game.runAiTurn();
      render();
      processAiTurns();
    }, delay);
    return;
  }
  if (current.phase === "playing" && current.turnIndex !== 0) {
    const delay = 1200 + Math.floor(Math.random() * 2400);
    aiDelayTimerId = window.setTimeout(() => {
      game.runAiTurn();
      render();
      processAiTurns();
    }, delay);
    return;
  }
  render();
}

els.playBtn.addEventListener("click", () => {
  const current = state();
  const cards = selectedCards(current);
  const result = game.playCards(0, cards);
  if (!result.ok) {
    window.alert(result.message);
    return;
  }
  selectedIds.clear();
  render();
  processAiTurns();
});

els.passBtn.addEventListener("click", () => {
  const result = game.pass(0);
  if (!result.ok) {
    window.alert(result.message);
    return;
  }
  selectedIds.clear();
  render();
  processAiTurns();
});

els.hintBtn.addEventListener("click", () => {
  const current = state();
  const candidates = enumerateValidPlays(current.players[0].hand).filter((cards) => {
    const play = classifyPlay(cards);
    return current.currentTrick ? canBeat(play, current.currentTrick) : Boolean(play);
  });

  const choice = candidates.sort((a, b) => a.length - b.length || a[0].rank - b[0].rank)[0];
  if (!choice) {
    window.alert("当前无可压制牌。");
    return;
  }
  selectedIds = new Set(choice.map((card) => card.id));
  render();
});

els.restartBtn.addEventListener("click", () => {
  game.reset();
  selectedIds.clear();
  render();
  processAiTurns();
});

window.addEventListener("mouseup", stopDragSelection);
window.addEventListener("mouseleave", stopDragSelection);

render();
processAiTurns();
