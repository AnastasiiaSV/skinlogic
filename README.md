# SkinLogic

Take a photo of a skincare label, get the ingredient list explained, and check your AM/PM routine for conflicts.

Work in progress: the project setup and the database connection are in place, features are not.

## Run locally

Requires Node.js 22.22.1+, pnpm and Docker.

```bash
pnpm install
cp .env.example .env.local
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Documentation

- [Architecture](docs/architecture.md)
- [Architecture decision records](docs/adr)

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
```

The pre-commit hook runs ESLint, Prettier and the type check.
