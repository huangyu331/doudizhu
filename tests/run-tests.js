import assert from "node:assert/strict";
import { createDeck } from "../src/cards.js";
import { DouDiZhuGame } from "../src/game.js";
import { canBeat, classifyPlay, enumerateValidPlays } from "../src/rules.js";

const deck = createDeck();

function pick(rank, count) {
  return deck.filter((card) => card.rank === rank).slice(0, count).map((card) => ({ ...card }));
}

function pickExact(ranks) {
  const used = new Set();
  return ranks.map((rank) => {
    const card = deck.find((entry) => entry.rank === rank && !used.has(entry.id));
    used.add(card.id);
    return { ...card };
  });
}

function testClassifyPlay() {
  assert.equal(classifyPlay(pickExact([16, 17])).type, "rocket");
  assert.equal(classifyPlay(pick(10, 4)).type, "bomb");
  assert.equal(classifyPlay(pickExact([3, 4, 5, 6, 7])).type, "straight");
  assert.equal(classifyPlay([...pick(7, 3), ...pick(9, 2)]).type, "triplePair");
  assert.equal(classifyPlay([...pick(6, 3), ...pick(7, 3)]).type, "airplane");
  assert.equal(classifyPlay([...pick(8, 4), ...pickExact([3, 4])]).type, "fourTwoSingles");
}

function testCanBeat() {
  const pair10 = classifyPlay(pick(10, 2));
  const pairJ = classifyPlay(pick(11, 2));
  const bomb9 = classifyPlay(pick(9, 4));
  const rocket = classifyPlay(pickExact([16, 17]));
  assert.equal(canBeat(pairJ, pair10), true);
  assert.equal(canBeat(pair10, pairJ), false);
  assert.equal(canBeat(bomb9, pairJ), true);
  assert.equal(canBeat(rocket, bomb9), true);
}

function testEnumerateValidPlays() {
  const hand = [
    ...pick(3, 1),
    ...pick(4, 1),
    ...pick(5, 1),
    ...pick(6, 1),
    ...pick(7, 1),
    ...pick(8, 2),
    ...pick(9, 3),
  ];
  const plays = enumerateValidPlays(hand);
  const types = new Set(plays.map((cards) => classifyPlay(cards).type));
  assert.equal(types.has("straight"), true);
  assert.equal(types.has("pair"), true);
  assert.equal(types.has("triple"), true);
  assert.equal(types.has("tripleSingle"), true);
  assert.equal(types.has("triplePair"), true);
}

function testGameFlow() {
  const game = new DouDiZhuGame(() => 0.5);
  game.phase = "playing";
  game.turnIndex = 0;
  game.landlordIndex = 0;
  game.players[0].role = "landlord";
  game.players[1].role = "farmer";
  game.players[2].role = "farmer";
  game.players[0].hand = pickExact([3, 3]);
  game.players[1].hand = pickExact([4, 4]);
  game.players[2].hand = pickExact([5, 5]);
  game.kitty = pickExact([16, 17, 15]);
  game.currentTrick = null;
  game.currentTrickOwner = null;
  game.passCount = 0;

  let result = game.playCards(0, pickExact([3, 3]));
  assert.equal(result.ok, true);
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 0);

  game.reset();
  game.phase = "playing";
  game.turnIndex = 0;
  game.players[0].hand = pickExact([6, 6, 6, 7, 10]);
  game.players[1].hand = pickExact([8, 8]);
  game.players[2].hand = pickExact([9, 9]);
  result = game.playCards(0, [...pick(6, 3), ...pick(7, 1)]);
  assert.equal(result.ok, true);
  assert.equal(game.currentTrick.type, "tripleSingle");
  assert.equal(game.pass(1).ok, true);
  assert.equal(game.pass(2).ok, true);
  assert.equal(game.currentTrick, null);
  assert.equal(game.turnIndex, 0);
}

function testBiddingPassAfterRaise() {
  const game = new DouDiZhuGame(() => 0.5);
  assert.equal(game.applyBid(0, 1).ok, true);
  assert.equal(game.applyBid(1, 0).ok, true);
  assert.equal(game.applyBid(2, 0).ok, true);
  assert.equal(game.phase, "playing");
  assert.equal(game.landlordIndex, 0);
}

function run() {
  testClassifyPlay();
  testCanBeat();
  testEnumerateValidPlays();
  testGameFlow();
  testBiddingPassAfterRaise();
  console.log("All tests passed.");
}

run();
