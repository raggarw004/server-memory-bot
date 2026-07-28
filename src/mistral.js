import { Mistral } from "@mistralai/mistralai";

function normalizeContent(content) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((chunk) => {
        if (typeof chunk === "string") return chunk;
        if (chunk && typeof chunk.text === "string") return chunk.text;
        return "";
      })
      .join("");
  }

  return "";
}

export async function answerWithMistral(question, memories) {
  if (!process.env.MISTRAL_API_KEY) {
    throw new Error("MISTRAL_API_KEY is missing.");
  }

  const client = new Mistral({
    apiKey: process.env.MISTRAL_API_KEY
  });

  const context = memories
    .map(
      (memory, index) =>
        `[Source ${index + 1}]
Memory ID: ${memory.id}
Type: ${memory.category}
Channel: #${memory.channel_name}
Author: ${memory.author_name}
Date: ${memory.created_at}
Text: ${memory.content}`
    )
    .join("\n\n");

  const response = await client.chat.complete({
    model: process.env.MISTRAL_MODEL || "mistral-small-latest",
    temperature: 0,
    messages: [
      {
        role: "system",
        content:
          "You answer questions about a Discord server using only the supplied " +
          "saved memories. Never use outside knowledge or invent details. " +
          "If the memories do not answer the question, clearly say so. " +
          "Cite supporting items as [Source 1], [Source 2], and so on. " +
          "Keep the answer under 250 words."
      },
      {
        role: "user",
        content: `Question:\n${question}\n\nSaved memories:\n${context}`
      }
    ]
  });

  const answer = normalizeContent(response.choices?.[0]?.message?.content);

  if (!answer) {
    throw new Error("Mistral returned an empty answer.");
  }

  return answer;
}
