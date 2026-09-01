@AGENTS.md

## Workflow

1. Work is a GitHub issue, one per phase (`docs/ARCHITECTURE.md` §7) or one per bug.
2. Branch from `main`: `phase-N-slug` for a phase, `fix-slug` for a bug. Never
   commit to `main`, never merge, never push — the orchestrator opens and merges the PR.
3. **Test-driven.** Write the failing test first, run it and see it fail, then
   make it pass. Where practical, commit the test before the implementation.
4. Commit in small steps. Every commit message ends with:

   ```
   Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_01KUtF5gRwBM4TiQ9hJUStNm
   ```

5. Run `./run_all_tests.sh` and see it pass before reporting done. If a phase
   adds a new kind of check, add it to that script — there is no second entry point.
6. Manual checks that need a running VS Code go in the PR body as a checklist
   for the USER; you cannot run them.
