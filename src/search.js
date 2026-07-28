const stopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "because", "by", "did",
  "do", "does", "for", "from", "had", "has", "have", "how", "i", "in",
  "is", "it", "of", "on", "or", "our", "that", "the", "their", "this",
  "to", "was", "we", "were", "what", "when", "where", "which", "who",
  "why", "will", "with", "you"
]);

function tokenize(text) {
  return [...new Set(
    text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 1 && !stopWords.has(token))
  )];
}

function recencyBoost(createdAt) {
  const ageInDays = Math.max(
    0,
    (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24)
  );

  return 1 / (1 + ageInDays / 90);
}

export function rankMemories(question, memories, limit = 8) {
  const queryTokens = tokenize(question);

  return memories
    .map((memory) => {
      const memoryTokens = tokenize(
        `${memory.content} ${memory.category} ${memory.channel_name}`
      );

      const memoryTokenSet = new Set(memoryTokens);
      const overlap = queryTokens.filter((token) => memoryTokenSet.has(token)).length;
      const coverage = queryTokens.length > 0 ? overlap / queryTokens.length : 0;
      const phraseBonus = memory.content
        .toLowerCase()
        .includes(question.toLowerCase()) ? 1 : 0;

      const score =
        overlap * 2 +
        coverage * 3 +
        phraseBonus +
        recencyBoost(memory.created_at) * 0.25;

      return { ...memory, searchScore: score };
    })
    .filter((memory) => memory.searchScore > 0.15)
    .sort((first, second) => second.searchScore - first.searchScore)
    .slice(0, limit);
}
