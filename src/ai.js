import { cardsToText, sortCards } from "./cards.js";
import { canBeat, classifyPlay, enumerateValidPlays } from "./rules.js";

function playWeight(cards) {
  const play = classifyPlay(cards);
  if (!play) {
    return Number.POSITIVE_INFINITY;
  }

  const sizeBias = cards.length;
  const rankBias = play.mainRank / 100;
  const bombPenalty = play.type === "bomb" ? 100 : 0;
  const rocketPenalty = play.type === "rocket" ? 150 : 0;
  return sizeBias + rankBias + bombPenalty + rocketPenalty;
}

export function chooseBid(player, highestBid) {
  const highCards = player.hand.filter((card) => card.rank >= 15).length;
  const bombs = enumerateValidPlays(player.hand).filter((cards) => {
    const play = classifyPlay(cards);
    return play && (play.type === "bomb" || play.type === "rocket");
  }).length;

  if (highCards >= 5 || bombs >= 2) {
    return Math.min(3, Math.max(highestBid + 1, 3));
  }
  if (highCards >= 3 || bombs >= 1) {
    return highestBid < 2 ? 2 : 0;
  }
  return highestBid === 0 && highCards >= 2 ? 1 : 0;
}

export function choosePlay(player, currentPlay) {
  const plays = enumerateValidPlays(player.hand);
  const candidates = plays
    .map((cards) => ({ cards: sortCards(cards), play: classifyPlay(cards) }))
    .filter(({ play }) => canBeat(play, currentPlay))
    .sort((a, b) => playWeight(a.cards) - playWeight(b.cards));

  return candidates[0]?.cards || null;
}

export function describeChoice(cards) {
  return cards ? cardsToText(cards) : "不出";
}
