import { sortCards } from "./cards.js";

function countByRank(cards) {
  const map = new Map();
  for (const card of cards) {
    map.set(card.rank, (map.get(card.rank) || 0) + 1);
  }
  return map;
}

function toSortedEntries(cards) {
  return [...countByRank(cards).entries()].sort((a, b) => a[0] - b[0]);
}

function isSequential(ranks) {
  for (let i = 0; i < ranks.length; i += 1) {
    if (ranks[i] >= 15) {
      return false;
    }
    if (i > 0 && ranks[i] !== ranks[i - 1] + 1) {
      return false;
    }
  }
  return true;
}

function analyzeAttachments(entries, size) {
  return entries.filter(([, count]) => count === size).map(([rank]) => rank).sort((a, b) => a - b);
}

export function classifyPlay(cards) {
  const sorted = sortCards(cards);
  const total = sorted.length;
  if (total === 0) {
    return null;
  }

  const entries = toSortedEntries(sorted);
  const counts = entries.map(([, count]) => count).sort((a, b) => a - b);
  const ranks = entries.map(([rank]) => rank);

  if (total === 1) {
    return { type: "single", mainRank: sorted[0].rank, length: 1 };
  }

  if (total === 2) {
    if (sorted[0].rank === 16 && sorted[1].rank === 17) {
      return { type: "rocket", mainRank: 17, length: 1 };
    }
    if (entries.length === 1) {
      return { type: "pair", mainRank: sorted[0].rank, length: 1 };
    }
    return null;
  }

  if (entries.length === 1 && total === 3) {
    return { type: "triple", mainRank: sorted[0].rank, length: 1 };
  }

  if (entries.length === 1 && total === 4) {
    return { type: "bomb", mainRank: sorted[0].rank, length: 1 };
  }

  if (entries.length === 2 && counts.join(",") === "1,3") {
    return { type: "tripleSingle", mainRank: entries.find(([, count]) => count === 3)[0], length: 1 };
  }

  if (entries.length === 2 && counts.join(",") === "2,3") {
    return { type: "triplePair", mainRank: entries.find(([, count]) => count === 3)[0], length: 1 };
  }

  if (total >= 5 && entries.every(([, count]) => count === 1) && isSequential(ranks)) {
    return { type: "straight", mainRank: ranks.at(-1), length: total };
  }

  if (total >= 6 && total % 2 === 0 && entries.every(([, count]) => count === 2) && isSequential(ranks)) {
    return { type: "pairStraight", mainRank: ranks.at(-1), length: total / 2 };
  }

  const tripleRanks = analyzeAttachments(entries, 3);
  if (tripleRanks.length >= 2 && isSequential(tripleRanks)) {
    const tripleCount = tripleRanks.length;
    if (total === tripleCount * 3) {
      return { type: "airplane", mainRank: tripleRanks.at(-1), length: tripleCount };
    }
    const singleAttachments = analyzeAttachments(entries, 1);
    if (total === tripleCount * 4 && singleAttachments.length === tripleCount) {
      return { type: "airplaneSingle", mainRank: tripleRanks.at(-1), length: tripleCount };
    }
    const pairAttachments = analyzeAttachments(entries, 2);
    if (total === tripleCount * 5 && pairAttachments.length === tripleCount) {
      return { type: "airplanePair", mainRank: tripleRanks.at(-1), length: tripleCount };
    }
  }

  const quadEntry = entries.find(([, count]) => count === 4);
  if (quadEntry && total === 6 && entries.length === 3) {
    return { type: "fourTwoSingles", mainRank: quadEntry[0], length: 1 };
  }
  if (quadEntry && total === 8) {
    const pairCount = entries.filter(([, count]) => count === 2).length;
    if (pairCount === 2) {
      return { type: "fourTwoPairs", mainRank: quadEntry[0], length: 1 };
    }
  }

  return null;
}

const COMPARABLE_TYPES = new Set([
  "single",
  "pair",
  "triple",
  "tripleSingle",
  "triplePair",
  "straight",
  "pairStraight",
  "airplane",
  "airplaneSingle",
  "airplanePair",
  "bomb",
  "fourTwoSingles",
  "fourTwoPairs",
]);

export function canBeat(nextPlay, currentPlay) {
  if (!nextPlay) {
    return false;
  }
  if (!currentPlay) {
    return true;
  }
  if (nextPlay.type === "rocket") {
    return true;
  }
  if (currentPlay.type === "rocket") {
    return false;
  }
  if (nextPlay.type === "bomb" && currentPlay.type !== "bomb") {
    return true;
  }
  if (nextPlay.type !== currentPlay.type) {
    return false;
  }
  if (!COMPARABLE_TYPES.has(nextPlay.type)) {
    return false;
  }
  if (nextPlay.length !== currentPlay.length) {
    return false;
  }
  return nextPlay.mainRank > currentPlay.mainRank;
}

function combine(groups, pick, start, path, result) {
  if (path.length === pick) {
    result.push([...path]);
    return;
  }
  for (let i = start; i < groups.length; i += 1) {
    path.push(groups[i]);
    combine(groups, pick, i + 1, path, result);
    path.pop();
  }
}

function groupCards(cards) {
  const grouped = new Map();
  for (const card of sortCards(cards)) {
    const list = grouped.get(card.rank) || [];
    list.push(card);
    grouped.set(card.rank, list);
  }
  return [...grouped.entries()].sort((a, b) => a[0] - b[0]);
}

function sequenceSlices(ranks, minLength) {
  const slices = [];
  for (let i = 0; i < ranks.length; i += 1) {
    let end = i;
    while (end + 1 < ranks.length && ranks[end + 1] === ranks[end] + 1 && ranks[end + 1] < 15) {
      end += 1;
    }
    for (let start = i; start <= end; start += 1) {
      for (let finish = start + minLength - 1; finish <= end; finish += 1) {
        slices.push(ranks.slice(start, finish + 1));
      }
    }
    i = end;
  }
  return slices;
}

export function enumerateValidPlays(handCards) {
  const groups = groupCards(handCards);
  const singles = [];
  const pairs = [];
  const triples = [];
  const quads = [];

  for (const [, cards] of groups) {
    singles.push([cards[0]]);
    if (cards.length >= 2) {
      pairs.push(cards.slice(0, 2));
    }
    if (cards.length >= 3) {
      triples.push(cards.slice(0, 3));
    }
    if (cards.length === 4) {
      quads.push(cards.slice(0, 4));
    }
  }

  const plays = [];
  plays.push(...singles, ...pairs, ...triples, ...quads);

  if (groups.some(([rank]) => rank === 16) && groups.some(([rank]) => rank === 17)) {
    const small = groups.find(([rank]) => rank === 16)[1][0];
    const big = groups.find(([rank]) => rank === 17)[1][0];
    plays.push([small, big]);
  }

  for (const triple of triples) {
    const tripleRank = triple[0].rank;
    for (const single of singles) {
      if (single[0].rank !== tripleRank) {
        plays.push([...triple, ...single]);
      }
    }
    for (const pair of pairs) {
      if (pair[0].rank !== tripleRank) {
        plays.push([...triple, ...pair]);
      }
    }
  }

  const straightRanks = groups.filter(([, cards]) => cards.length >= 1).map(([rank]) => rank);
  for (const seq of sequenceSlices(straightRanks, 5)) {
    plays.push(seq.map((rank) => groups.find(([r]) => r === rank)[1][0]));
  }

  const pairRanks = groups.filter(([, cards]) => cards.length >= 2).map(([rank]) => rank);
  for (const seq of sequenceSlices(pairRanks, 3)) {
    plays.push(seq.flatMap((rank) => groups.find(([r]) => r === rank)[1].slice(0, 2)));
  }

  const tripleRanks = groups.filter(([, cards]) => cards.length >= 3).map(([rank]) => rank);
  for (const seq of sequenceSlices(tripleRanks, 2)) {
    const body = seq.flatMap((rank) => groups.find(([r]) => r === rank)[1].slice(0, 3));
    plays.push(body);

    const remainingSingles = singles.filter(([card]) => !seq.includes(card.rank));
    const singleCombos = [];
    combine(remainingSingles, seq.length, 0, [], singleCombos);
    for (const combo of singleCombos) {
      plays.push([...body, ...combo.flat()]);
    }

    const remainingPairs = pairs.filter(([card]) => !seq.includes(card.rank));
    const pairCombos = [];
    combine(remainingPairs, seq.length, 0, [], pairCombos);
    for (const combo of pairCombos) {
      plays.push([...body, ...combo.flat()]);
    }
  }

  for (const quad of quads) {
    const quadRank = quad[0].rank;
    const otherSingles = singles.filter(([card]) => card.rank !== quadRank);
    const singleCombos = [];
    combine(otherSingles, 2, 0, [], singleCombos);
    for (const combo of singleCombos) {
      plays.push([...quad, ...combo.flat()]);
    }

    const otherPairs = pairs.filter(([card]) => card.rank !== quadRank);
    const pairCombos = [];
    combine(otherPairs, 2, 0, [], pairCombos);
    for (const combo of pairCombos) {
      plays.push([...quad, ...combo.flat()]);
    }
  }

  const unique = new Map();
  for (const play of plays) {
    const key = sortCards(play).map((card) => card.id).join("|");
    if (!unique.has(key)) {
      const type = classifyPlay(play);
      if (type) {
        unique.set(key, sortCards(play));
      }
    }
  }
  return [...unique.values()];
}
