import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dataDirectory = path.resolve("data");
fs.mkdirSync(dataDirectory, { recursive: true });

const database = new Database(path.join(dataDirectory, "memory.db"));
database.pragma("journal_mode = WAL");

database.exec(`
  CREATE TABLE IF NOT EXISTS monitored_channels (
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, channel_id)
  );

  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    channel_name TEXT NOT NULL,
    message_id TEXT NOT NULL UNIQUE,
    message_url TEXT NOT NULL,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL,
    confidence REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_memories_guild_created
  ON memories(guild_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_memories_author
  ON memories(guild_id, author_id);
`);

const enableChannelStatement = database.prepare(`
  INSERT INTO monitored_channels (guild_id, channel_id, enabled, created_at)
  VALUES (@guildId, @channelId, 1, @createdAt)
  ON CONFLICT(guild_id, channel_id)
  DO UPDATE SET enabled = 1
`);

const disableChannelStatement = database.prepare(`
  UPDATE monitored_channels
  SET enabled = 0
  WHERE guild_id = ? AND channel_id = ?
`);

const isChannelMonitoredStatement = database.prepare(`
  SELECT enabled
  FROM monitored_channels
  WHERE guild_id = ? AND channel_id = ?
`);

const insertMemoryStatement = database.prepare(`
  INSERT OR IGNORE INTO memories (
    guild_id,
    channel_id,
    channel_name,
    message_id,
    message_url,
    author_id,
    author_name,
    content,
    category,
    confidence,
    created_at
  ) VALUES (
    @guildId,
    @channelId,
    @channelName,
    @messageId,
    @messageUrl,
    @authorId,
    @authorName,
    @content,
    @category,
    @confidence,
    @createdAt
  )
`);

export function enableChannel(guildId, channelId) {
  enableChannelStatement.run({
    guildId,
    channelId,
    createdAt: new Date().toISOString()
  });
}

export function disableChannel(guildId, channelId) {
  return disableChannelStatement.run(guildId, channelId).changes > 0;
}

export function isChannelMonitored(guildId, channelId) {
  return isChannelMonitoredStatement.get(guildId, channelId)?.enabled === 1;
}

export function insertMemory(memory) {
  return insertMemoryStatement.run(memory);
}

export function getLatestMemories(guildId, category = null, limit = 10) {
  if (category) {
    return database.prepare(`
      SELECT *
      FROM memories
      WHERE guild_id = ? AND category = ?
      ORDER BY datetime(created_at) DESC
      LIMIT ?
    `).all(guildId, category, limit);
  }

  return database.prepare(`
    SELECT *
    FROM memories
    WHERE guild_id = ?
    ORDER BY datetime(created_at) DESC
    LIMIT ?
  `).all(guildId, limit);
}

export function getAllMemoriesForSearch(guildId, limit = 1000) {
  return database.prepare(`
    SELECT *
    FROM memories
    WHERE guild_id = ?
    ORDER BY datetime(created_at) DESC
    LIMIT ?
  `).all(guildId, limit);
}

export function deleteMemory(guildId, memoryId) {
  return database.prepare(`
    DELETE FROM memories
    WHERE guild_id = ? AND id = ?
  `).run(guildId, memoryId).changes > 0;
}

export function countUserMemories(guildId, authorId) {
  return database.prepare(`
    SELECT COUNT(*) AS count
    FROM memories
    WHERE guild_id = ? AND author_id = ?
  `).get(guildId, authorId).count;
}

export function getUserMemories(guildId, authorId, limit = 10) {
  return database.prepare(`
    SELECT *
    FROM memories
    WHERE guild_id = ? AND author_id = ?
    ORDER BY datetime(created_at) DESC
    LIMIT ?
  `).all(guildId, authorId, limit);
}

export function deleteUserMemories(guildId, authorId) {
  return database.prepare(`
    DELETE FROM memories
    WHERE guild_id = ? AND author_id = ?
  `).run(guildId, authorId).changes;
}
