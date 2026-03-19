export const RANK_LABELS = {
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
  15: "2",
  16: "小王",
  17: "大王",
};

export const SUIT_NAMES = {
  "♠": "黑桃",
  "♥": "红桃",
  "♣": "梅花",
  "♦": "方块",
};

const SUITS = ["♠", "♥", "♣", "♦"];

export function createDeck() {
  const deck = [];
  for (let rank = 3; rank <= 15; rank += 1) {
    for (const suit of SUITS) {
      deck.push({
        id: `${rank}-${suit}`,
        rank,
        suit,
        label: `${SUIT_NAMES[suit]}${RANK_LABELS[rank]}`,
        shortLabel: RANK_LABELS[rank],
        color: suit === "♥" || suit === "♦" ? "red" : "black",
      });
    }
  }
  deck.push({ id: "16-joker", rank: 16, suit: "", label: "小王", shortLabel: "SJ", color: "black" });
  deck.push({ id: "17-joker", rank: 17, suit: "", label: "大王", shortLabel: "BJ", color: "red" });
  return deck;
}

export function shuffle(deck, random = Math.random) {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function sortCards(cards) {
  return [...cards].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
}

export function cardsToText(cards) {
  return sortCards(cards).map((card) => card.shortLabel).join(" ");
}
