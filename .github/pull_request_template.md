## Summary

<!-- Describe what this PR changes and why. -->

## Type of change

- [ ] `feat`: new feature
- [ ] `fix`: bug fix
- [ ] `chore` / `docs` / `refactor` / `test` / `ci`

## Performance & Architecture Checklist

- [ ] Route type declared in `apps/storefront/src/lib/route-map.ts` (static, dynamic, or private)
- [ ] Server Components used by default; `"use client"` limited to small leaf components
- [ ] No new dependency over 20 KB compressed without justification below and alternative considered
- [ ] Images use `next/image` with explicit width/height and AVIF/WebP; only above-the-fold hero/product image preloaded
- [ ] Third-party scripts deferred to relevant checkout step or post-consent idle
- [ ] Store API queries indexed, no N+1 queries, list endpoints paginated (max 50)
- [ ] Cache tags / Redis invalidation added for mutated entities
- [ ] Every new function and component has a clear comment
- [ ] Lint, typecheck, build, and tests pass locally

## New dependency justification (if > 20 KB compressed)

<!-- Package name, compressed size, reason, and alternative considered. -->
