import "dotenv/config";
import {
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType
} from "discord.js";

function requireEnvironmentVariables() {
  const required = ["DISCORD_TOKEN", "CLIENT_ID", "GUILD_ID"];
  const missing = required.filter((name) => !process.env[name]);

  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }
}

const commands = [
  new SlashCommandBuilder()
    .setName("setup-memory")
    .setDescription("Choose a channel whose important new messages the bot may remember.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("The text channel to monitor.")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("disable-memory")
    .setDescription("Stop monitoring a channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("The monitored channel to disable.")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ask-memory")
    .setDescription("Ask a question using this server's saved memories.")
    .addStringOption((option) =>
      option
        .setName("question")
        .setDescription("Example: Why did we choose PostgreSQL?")
        .setRequired(true)
        .setMaxLength(500)
    ),

  new SlashCommandBuilder()
    .setName("latest-memories")
    .setDescription("Show the newest saved memories.")
    .addStringOption((option) =>
      option
        .setName("type")
        .setDescription("Optional memory category.")
        .setRequired(false)
        .addChoices(
          { name: "Decision", value: "decision" },
          { name: "Deadline", value: "deadline" },
          { name: "Solution", value: "solution" },
          { name: "Resource", value: "resource" },
          { name: "Question", value: "question" }
        )
    ),

  new SlashCommandBuilder()
    .setName("forget-memory")
    .setDescription("Delete one memory by its ID.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((option) =>
      option
        .setName("id")
        .setDescription("The memory ID shown by the bot.")
        .setRequired(true)
        .setMinValue(1)
    ),

  new SlashCommandBuilder()
    .setName("privacy")
    .setDescription("Explain what the bot stores and sends to Mistral."),

  new SlashCommandBuilder()
    .setName("my-data")
    .setDescription("Show how many stored memories came from your messages."),

  new SlashCommandBuilder()
    .setName("delete-my-data")
    .setDescription("Delete stored memories created from your messages.")
    .addBooleanOption((option) =>
      option
        .setName("confirm")
        .setDescription("Choose True to confirm deletion.")
        .setRequired(true)
    )
].map((command) => command.toJSON());

async function deploy() {
  requireEnvironmentVariables();

  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

  console.log(`Registering ${commands.length} commands in test server ${process.env.GUILD_ID}...`);

  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );

  console.log("Commands registered successfully.");
}

deploy().catch((error) => {
  console.error("Command deployment failed:", error);
  process.exit(1);
});
