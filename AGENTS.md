# FamilyRoots Agent Instructions

## Git & GitHub Workflow

- Commit changes regularly in focused, self-contained steps after relevant verification checks (`npm run typecheck`, `npm run lint`, `npm run format:check`, and applicable tests) pass.
- Always push committed changes to GitHub (`git push origin <branch>`, e.g. `git push origin main`) right after committing—do not leave completed work committed only locally unless the user explicitly asks not to push.
- Never commit or push `.env` files, secrets, tokens, or unverified broken builds.
