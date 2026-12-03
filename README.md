# Server Memory Bot

Server Memory Bot saves useful messages from your Discord server so you can find them later. It only watches channels chosen by an administrator.

A locally trained Naive Bayes classifier looks for decisions, deadlines, solutions, resources and questions in new messages and saves likely matches in SQLite. When you ask a question, the bot searches those saved messages locally and sends only the most relevant ones to Mistral. You get an answer based on those messages, with links back to the original conversation.

## Before you start

- Run `/setup-memory` to choose a channel. The bot only saves new messages from that point on
- Enable Message Content Intent in the Discord Developer Portal
- Keep `.env` out of version control
- Add examples from your community to `training-data.json`, then delete `classifier.json` and restart the bot to retrain it
