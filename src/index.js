import "dotenv/config";
import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits
} from "discord.js";

import {
  enableChannel,
  disableChannel,
  isChannelMonitored,
  insertMemory,
  getLatestMemories,
  getAllMemoriesForSearch,
  deleteMemory,
  countUserMemories,
  getUserMemories,
  deleteUserMemories
} from "./database.js";

import { loadClassifier, classifyMessage } from "./classifier.js";
import { rankMemories } from "./search.js";
import { looksSensitive } from "./privacy-filter.js";
import { answerWithMistral } from "./mistral.js";

function requireEnvironmentVariables() {
  const required = ["DISCORD_TOKEN"];
  const missing = required.filter((name) => !process.env[name]);

  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }
}

function truncate(text, maximumLength = 350) {
  return text.length <= maximumLength
    ? text
    : `${text.slice(0, maximumLength - 3)}...`;
}

function formatMemory(memory) {
  return (
    `**#${memory.id} · ${memory.category.toUpperCase()} · #${memory.channel_name}**\n` +
    `${truncate(memory.content)}\n` +
    `[Open original message](${memory.message_url})`
  );
}

async function replyError(interaction, error) {
  console.error(error);

  const response = {
    content: "Something went wrong. Check the bot terminal for the full error.",
    flags: MessageFlags.Ephemeral
  };

  if (interaction.replied || interaction.deferred) {
    await interaction.followUp(response);
  } else {
    await interaction.reply(response);
  }
}

requireEnvironmentVariables();
await loadClassifier();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once(Events.ClientReady, (readyClient) => {
  console.log("------------------------------------------");
  console.log(`Server Memory Bot is online as ${readyClient.user.tag}`);
  console.log(`Connected to ${readyClient.guilds.cache.size} server(s).`);
  console.log("------------------------------------------");
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (!message.guild || message.author.bot) return;
    if (!isChannelMonitored(message.guild.id, message.channel.id)) return;

    const content = message.content.trim();

    if (content.length < 12) return;
    if (looksSensitive(content)) {
      console.log(`Skipped sensitive-looking message ${message.id}.`);
      return;
    }

    const classification = classifyMessage(content);

    // Change this threshold after testing with your own server messages.
    if (classification.label === "normal" || classification.confidence < 0.36) {
      return;
    }

    const result = insertMemory({
      guildId: message.guild.id,
      channelId: message.channel.id,
      channelName: message.channel.name ?? "unknown-channel",
      messageId: message.id,
      messageUrl: message.url,
      authorId: message.author.id,
      authorName: message.author.username,
      content,
      category: classification.label,
      confidence: classification.confidence,
      createdAt: message.createdAt.toISOString()
    });

    if (result.changes > 0) {
      console.log(
        `Saved memory #${result.lastInsertRowid}: ` +
        `${classification.label} (${classification.confidence.toFixed(2)})`
      );
    }
  } catch (error) {
    console.error("Message processing failed:", error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || !interaction.guildId) return;

  try {
    if (interaction.commandName === "setup-memory") {
      const channel = interaction.options.getChannel("channel", true);

      enableChannel(interaction.guildId, channel.id);

      await interaction.reply({
        content:
          `Memory is now enabled for ${channel}. Only **new messages** will be classified. ` +
          "The bot does not backfill old history in this starter version.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "disable-memory") {
      const channel = interaction.options.getChannel("channel", true);
      const changed = disableChannel(interaction.guildId, channel.id);

      await interaction.reply({
        content: changed
          ? `Memory monitoring is disabled for ${channel}. Existing saved memories remain stored.`
          : `${channel} was not configured as a monitored channel.`,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "ask-memory") {
      const question = interaction.options.getString("question", true).trim();

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral
      });

      const candidates = getAllMemoriesForSearch(interaction.guildId, 1000);
      const relevantMemories = rankMemories(question, candidates, 8);

      if (relevantMemories.length === 0) {
        await interaction.editReply(
          "I could not find a relevant saved memory for that question."
        );
        return;
      }

      let answer;

      try {
        answer = await answerWithMistral(question, relevantMemories);
      } catch (mistralError) {
        console.error("Mistral request failed:", mistralError);
        answer =
          "Mistral is unavailable, so here are the most relevant saved messages instead.";
      }

      const sources = relevantMemories
        .map(
          (memory, index) =>
            `[Source ${index + 1}: #${memory.channel_name}, memory #${memory.id}](${memory.message_url})`
        )
        .join("\n");

      await interaction.editReply(
        `${answer}\n\n**Sources**\n${sources}`.slice(0, 1950)
      );
      return;
    }

    if (interaction.commandName === "latest-memories") {
      const category = interaction.options.getString("type");
      const memories = getLatestMemories(interaction.guildId, category, 8);

      if (memories.length === 0) {
        await interaction.reply({
          content: "No matching memories have been saved yet.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        content: memories.map(formatMemory).join("\n\n").slice(0, 1950),
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "forget-memory") {
      const memoryId = interaction.options.getInteger("id", true);
      const removed = deleteMemory(interaction.guildId, memoryId);

      await interaction.reply({
        content: removed
          ? `Memory #${memoryId} was deleted.`
          : `Memory #${memoryId} was not found in this server.`,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "privacy") {
      await interaction.reply({
        content:
          "**What this bot stores**\n" +
          "For important messages in administrator-selected channels, it may store the message text, " +
          "author ID/name, channel, timestamp, classification, and original-message link in local SQLite.\n\n" +
          "**What is sent to Mistral**\n" +
          "When someone uses `/ask-memory`, only the small set of locally retrieved memories relevant " +
          "to that question is sent to Mistral to create the answer.\n\n" +
          "**Controls**\n" +
          "Administrators can disable channels and delete memories. Users can inspect their stored count " +
          "with `/my-data` and delete memories originating from their messages with `/delete-my-data`.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "my-data") {
      const count = countUserMemories(interaction.guildId, interaction.user.id);
      const memories = getUserMemories(interaction.guildId, interaction.user.id, 5);

      const preview = memories.length > 0
        ? `\n\n**Latest items**\n${memories.map(formatMemory).join("\n\n")}`
        : "";

      await interaction.reply({
        content:
          `This server currently stores **${count}** memories originating from your messages.` +
          preview.slice(0, 1600),
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.commandName === "delete-my-data") {
      const confirmed = interaction.options.getBoolean("confirm", true);

      if (!confirmed) {
        await interaction.reply({
          content: "Nothing was deleted because confirmation was set to False.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const deletedCount = deleteUserMemories(
        interaction.guildId,
        interaction.user.id
      );

      await interaction.reply({
        content: `Deleted **${deletedCount}** stored memories originating from your messages in this server.`,
        flags: MessageFlags.Ephemeral
      });
    }
  } catch (error) {
    await replyError(interaction, error);
  }
});

client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error("Discord login failed:", error);
  process.exit(1);
});
