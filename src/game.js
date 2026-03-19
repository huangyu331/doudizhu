import { chooseBid, choosePlay } from "./ai.js";
import { cardsToText, createDeck, shuffle, sortCards } from "./cards.js";
import { canBeat, classifyPlay } from "./rules.js";

const AI_NAME_POOL = [
  "孙悟空",
  "猪八戒",
  "沙悟净",
  "林黛玉",
  "贾宝玉",
  "薛宝钗",
  "武松",
  "宋江",
  "鲁智深",
  "林冲",
  "诸葛亮",
  "赵云",
  "周瑜",
  "关羽",
];

function nextIndex(index) {
  return (index + 1) % 3;
}

function cloneCards(cards) {
  return cards.map((card) => ({ ...card }));
}

export class DouDiZhuGame {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }

  pickAiNames() {
    const pool = [...AI_NAME_POOL];
    const names = [];
    for (let i = 0; i < 2; i += 1) {
      const index = Math.floor(this.random() * pool.length);
      names.push(pool.splice(index, 1)[0]);
    }
    return names;
  }

  reset() {
    const [leftName, rightName] = this.pickAiNames();
    const playerNames = ["你", leftName, rightName];
    this.players = playerNames.map((name, index) => ({
      id: index,
      name,
      hand: [],
      role: "farmer",
      lastPlayedCards: [],
      lastAction: "idle",
    }));
    this.kitty = [];
    this.logs = [];
    this.phase = "bidding";
    this.turnIndex = 0;
    this.landlordIndex = null;
    this.highestBid = 0;
    this.highestBidder = null;
    this.bidTurnIndex = 0;
    this.passCount = 0;
    this.currentTrick = null;
    this.currentTrickOwner = null;
    this.winner = null;
    this.deal();
  }

  deal() {
    const deck = shuffle(createDeck(), this.random);
    this.players.forEach((player) => {
      player.hand = [];
      player.lastPlayedCards = [];
      player.role = "farmer";
      player.lastAction = "idle";
    });
    for (let i = 0; i < 51; i += 1) {
      this.players[i % 3].hand.push(deck[i]);
    }
    this.kitty = deck.slice(51);
    this.players.forEach((player) => {
      player.hand = sortCards(player.hand);
    });
    this.log("已发牌，开始叫分。");
  }

  getState() {
    return {
      phase: this.phase,
      turnIndex: this.turnIndex,
      bidTurnIndex: this.bidTurnIndex,
      landlordIndex: this.landlordIndex,
      highestBid: this.highestBid,
      currentTrick: this.currentTrick,
      currentTrickOwner: this.currentTrickOwner,
      kitty: cloneCards(this.kitty),
      players: this.players.map((player) => ({
        id: player.id,
        name: player.name,
        hand: cloneCards(player.hand),
        handCount: player.hand.length,
        role: player.role,
        lastPlayedCards: cloneCards(player.lastPlayedCards),
        lastAction: player.lastAction,
      })),
      logs: [...this.logs],
      winner: this.winner,
    };
  }

  log(message) {
    this.logs.unshift(message);
    this.logs = this.logs.slice(0, 16);
  }

  applyBid(playerIndex, bid) {
    if (this.phase !== "bidding" || this.bidTurnIndex !== playerIndex) {
      return { ok: false, message: "当前不能叫分。" };
    }
    if (![0, 1, 2, 3].includes(bid) || (bid !== 0 && bid < this.highestBid)) {
      return { ok: false, message: "叫分无效。" };
    }

    const player = this.players[playerIndex];
    if (bid > this.highestBid) {
      this.highestBid = bid;
      this.highestBidder = playerIndex;
    }
    this.log(`${player.name}${bid === 0 ? "不叫" : `叫 ${bid} 分`}`);

    if (bid === 3 || playerIndex === 2) {
      this.finishBidding();
      return { ok: true };
    }

    this.bidTurnIndex = nextIndex(this.bidTurnIndex);
    return { ok: true };
  }

  finishBidding() {
    if (this.highestBidder === null) {
      this.highestBidder = 0;
      this.highestBid = 1;
      this.log("无人叫分，系统默认你为 1 分地主。");
    }
    this.landlordIndex = this.highestBidder;
    const landlord = this.players[this.landlordIndex];
    landlord.role = "landlord";
    landlord.hand = sortCards([...landlord.hand, ...this.kitty]);
    this.phase = "playing";
    this.turnIndex = this.landlordIndex;
    this.currentTrick = null;
    this.currentTrickOwner = null;
    this.passCount = 0;
    this.log(`${landlord.name}成为地主，拿到底牌 ${cardsToText(this.kitty)}`);
  }

  removeCards(player, cards) {
    const ids = new Set(cards.map((card) => card.id));
    player.hand = player.hand.filter((card) => !ids.has(card.id));
  }

  playCards(playerIndex, cards) {
    if (this.phase !== "playing" || this.turnIndex !== playerIndex) {
      return { ok: false, message: "当前不能出牌。" };
    }

    const player = this.players[playerIndex];
    const ids = new Set(player.hand.map((card) => card.id));
    if (!cards.every((card) => ids.has(card.id))) {
      return { ok: false, message: "存在不属于你的牌。" };
    }

    const play = classifyPlay(cards);
    if (!play) {
      return { ok: false, message: "牌型不合法。" };
    }
    if (!canBeat(play, this.currentTrick)) {
      return { ok: false, message: "这手牌压不住。" };
    }

    this.removeCards(player, cards);
    player.lastPlayedCards = sortCards(cards);
    player.lastAction = "played";
    this.currentTrick = play;
    this.currentTrickOwner = playerIndex;
    this.passCount = 0;
    this.log(`${player.name}出牌：${cardsToText(cards)}`);

    if (player.hand.length === 0) {
      this.phase = "finished";
      this.winner = playerIndex;
      this.log(`${player.name}获胜。`);
      return { ok: true };
    }

    this.turnIndex = nextIndex(playerIndex);
    return { ok: true };
  }

  pass(playerIndex) {
    if (this.phase !== "playing" || this.turnIndex !== playerIndex) {
      return { ok: false, message: "当前不能不出。" };
    }
    if (!this.currentTrick || this.currentTrickOwner === playerIndex) {
      return { ok: false, message: "当前不能不出。" };
    }

    const player = this.players[playerIndex];
    player.lastPlayedCards = [];
    player.lastAction = "pass";
    this.passCount += 1;
    this.log(`${player.name}不出`);

    if (this.passCount >= 2) {
      this.turnIndex = this.currentTrickOwner;
      this.currentTrick = null;
      this.currentTrickOwner = null;
      this.passCount = 0;
      this.log("两家都不出，重新由上一手玩家领出。");
      return { ok: true, cleared: true };
    }

    this.turnIndex = nextIndex(playerIndex);
    return { ok: true };
  }

  runAiTurn() {
    if (this.phase === "bidding") {
      const player = this.players[this.bidTurnIndex];
      if (player.id === 0) {
        return null;
      }
      const bid = chooseBid(player, this.highestBid);
      this.applyBid(player.id, bid);
      return { type: "bid", player: player.id, bid };
    }

    if (this.phase === "playing") {
      const player = this.players[this.turnIndex];
      if (player.id === 0) {
        return null;
      }
      const cards = choosePlay(player, this.currentTrick);
      if (!cards) {
        this.pass(player.id);
        return { type: "pass", player: player.id };
      }
      this.playCards(player.id, cards);
      return { type: "play", player: player.id, cards };
    }

    return null;
  }
}
