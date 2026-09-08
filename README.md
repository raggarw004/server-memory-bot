# Server Memory Bot

A Discord bot that:

1. Watches only administrator selected channels.
2. Runs a locally trained Naive Bayes classifier on new messages.
3. Saves likely decisions, deadlines, solutions, resources, and questions in SQLite.
4. Searches saved memories locally.
5. Sends only the most relevant memories to Mistral.
6. Returns a grounded answer with links to the original Discord messages.

## Important

- This starter stores **new messages only** after `/setup-memory`.
- Enable **Message Content Intent** in the Discord Developer Portal.
- Never commit `.env`.
- Expand `training-data.json` with examples from your intended community, then delete `classifier.json` and restart to retrain.
