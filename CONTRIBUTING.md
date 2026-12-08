# Contributing to Halden Health

## Branching and Workflow

- This repository uses **trunk-based development**.
- Keep `main` always deployable; do not commit directly to `main`.
- Create short-lived branches from `main` (for example `feat/science-module`, `fix/cart-drawer-focus`), open a pull request, and merge after CI checks pass and review is complete.

## Commit and PR Naming (Conventional Commits)

Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages and pull request titles:

```text
<type>(optional scope): <short imperative description>
```

Allowed types:

- `feat`: new feature or capability
- `fix`: bug fix
- `docs`: documentation-only changes
- `style`: formatting changes with no code behavior change
- `refactor`: code restructuring without changing behavior
- `perf`: performance improvement
- `test`: adding or updating tests
- `build`: build system or dependency changes
- `ci`: CI/CD workflow changes
- `chore`: maintenance tasks

Examples:

- `feat(storefront): add clinical design system primitives`
- `fix(backend): enable SSL driver options for Supabase pooler`
- `chore(docker): configure local MinIO and Mailpit services`

## Code Standards

- **Package manager:** `pnpm` only. Never create `package-lock.json` or `yarn.lock`.
- **Comments:** Add a clear comment/docstring for every function and React component.
- **Style:** No semicolons, double quotes, 2-space indentation, kebab-case filenames, and no emojis in code, comments, or commit messages.
- **Medusa rules:** Backend code must pass `@medusajs/eslint-plugin` without disabling framework rules.
