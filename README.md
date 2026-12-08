# Halden Health

Science-led DTC supplements storefront and commerce backend built on **Medusa 2** and **Next.js (App Router)**. All products, ingredients, studies, batch certificates, and reviews are mock demo data.

See [docs/Halden Health — Build Brief.md](docs/Halden%20Health%20%E2%80%94%20Build%20Brief.md) for the full specification and [docs/adr/0001-hosting.md](docs/adr/0001-hosting.md) for the hosting architecture decision.

## Workspace Layout

```text
apps/
  backend/      Medusa 2.23.2 backend, Admin dashboard, custom modules (@dtc/backend)
  storefront/   Next.js 16 App Router storefront (@dtc/storefront)
docs/           Build brief and architecture decision records
```

## Prerequisites

- **Node.js** >= 22.23.4
- **pnpm** 12.21.0 (`corepack enable`)
- **Docker Desktop** (for local PostgreSQL, Redis, Meilisearch, MinIO, Mailpit, and Medusa)

## One-Command Local Start

1. **Install workspace dependencies:**

   ```bash
   pnpm install
   ```

2. **Start the local backend stack (Docker Compose):**

   ```bash
   pnpm stack:up
   ```

   This starts PostgreSQL, Redis, Meilisearch, MinIO (creating the `halden-media` bucket automatically), Mailpit, and the Medusa backend (running migrations before starting `medusa develop`).

3. **Seed base regions, sales channel, and publishable API key:**

   ```bash
   pnpm backend:seed
   ```

   Copy the printed `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` into `apps/storefront/.env.local` (copied from `apps/storefront/.env.template`):

   ```bash
   cp apps/storefront/.env.template apps/storefront/.env.local
   ```

4. **Start the Next.js storefront:**

   ```bash
   pnpm storefront:dev
   ```

## Local Service Ports

| Service | URL / Port | Purpose |
| --- | --- | --- |
| Storefront (Next.js) | `http://localhost:8000` | Customer storefront |
| Medusa Store/Admin API | `http://localhost:9000` | Backend API (`/health`, `/store/*`) |
| Medusa Admin Dashboard | `http://localhost:9000/app` | Admin UI |
| Meilisearch | `http://localhost:7700` | Search engine |
| MinIO S3 API | `http://localhost:9002` | S3-compatible object storage |
| MinIO Console | `http://localhost:9001` | Storage web UI (`minioadmin` / `minioadmin`) |
| Mailpit Web UI | `http://localhost:8025` | Local email inbox (`SMTP` on `1025`) |
| PostgreSQL | `localhost:5432` | Primary database (`halden_health`) |
| Redis | `localhost:6379` | Event bus, cache, workflow engine, locking |

## Useful Commands

```bash
pnpm stack:up        # Start local Docker services in the background
pnpm stack:down      # Stop local Docker services
pnpm stack:reset     # Stop services and wipe local Docker volumes
pnpm backend:seed    # Run base seed script (regions, sales channel, publishable key)
pnpm storefront:dev  # Run Next.js dev server on port 8000
pnpm lint            # Lint all workspace apps
pnpm build           # Build backend and storefront
```
