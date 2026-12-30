# Working on this project

- Never commit or push without asking first. Say what would go in the commit, and wait for a yes.
- Discuss and plan bigger changes before making them.
- `docs/config.js` belongs to the owner. Never overwrite it, and never write a Dropbox app secret anywhere.
- No personal data in this folder: the repository is public.
- After a change in `src/`: `node build.mjs`, then `sh tests/run.sh`.
- The app has no dependencies and must keep opening as a single file.
- Data saved by earlier versions must keep opening: keep the storage names in `src/ui.js` and the import code in `src/engine.js`, and raise `VERSION` when the file gains fields.
- The quotes in `src/quotes.js` are scrambled on purpose. The owner doesn't want to see them before their day: never show one in the chat, in a commit message or in a plain file here. To change them, use `tools/quotes.mjs` with a file outside this folder.
