@AGENTS.md

## Workflow

1. Sizeable work gets a GitHub issue first (`gh issue create`); a one-file fix does not.
2. Subagents branch from `main` (`phase-N-slug` or `fix-slug`) and never merge or push;
   the orchestrating session merges to `main`. Push to `origin` only when the USER asks.
   Every phase to date (0–7) was built this way.
3. **Test-driven.** Write the failing test first, run it and see it fail, then
   make it pass. Where practical, commit the test before the implementation.
4. Commit in small steps. Every commit message ends with:

   ```
   Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_01KUtF5gRwBM4TiQ9hJUStNm
   ```

5. Run `./run_all_tests.sh` and see it pass before reporting done. If a phase
   adds a new kind of check, add it to that script — there is no second entry point.
6. Manual checks that need a running VS Code go in the final report as a checklist
   for the USER; you cannot run them. The USER installs the rebuilt `.vsix` and reloads.
