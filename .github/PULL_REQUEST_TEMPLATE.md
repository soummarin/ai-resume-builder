## Summary

<!-- Briefly describe what changed and why. -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Refactor / cleanup
- [ ] Documentation
- [ ] Database migration (`supabase/migrations/`)

## Checklist

- [ ] `npm run format:check` passes
- [ ] `npm run check` passes (`typecheck`, `lint`, `test:unit`, `test:db`, `build`)
- [ ] `npm run test:e2e` passes (if UI or user flows changed)
- [ ] New database tables enable RLS and have policies (if schema changed)
- [ ] AI calls go through `src/lib/ai/client.server.ts` with schema validation and quota checks (if AI code changed)
- [ ] Generated career documents pass through `src/lib/ai/grounding.ts` before saving (if applicable)
- [ ] No secrets or private keys committed
- [ ] Docs updated if setup, environment variables, or migrations changed

## Screenshots / Notes

<!-- Optional: add before/after screenshots for UI changes or extra reviewer context. -->
