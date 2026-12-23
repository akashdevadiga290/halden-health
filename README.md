# Halden Health

Science-led DTC supplements storefront and commerce backend built on **Medusa 2** and **Next.js (App Router)**. All products, ingredients, studies, batch certificates, and reviews are mock demo data.

See [docs/Halden Health — Build Brief.md](docs/Halden%20Health%20%E2%80%94%20Build%20Brief.md) for the full specification.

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
- **Docker Desktop** (for local Redis, Meilisearch, MinIO, and Mailpit)
- **Supabase** PostgreSQL (session pooler) credentials in `apps/backend/.env`

## Localhost Development Start

1. **Install workspace dependencies:**

   ```bash
   pnpm install
   ```

2. **Start local Docker support services (Redis, Meilisearch, MinIO, Mailpit):**

   ```bash
   pnpm stack:up
   ```

   *(Optional: if you ever want an offline local Postgres container instead of Supabase, run `docker compose --profile local-db up -d`.)*

3. **Configure backend env (`apps/backend/.env`):**

   Copy `apps/backend/.env.template` to `apps/backend/.env` and fill in your Supabase `DATABASE_URL` (`DATABASE_SSL=true`), keeping the local Docker `REDIS_URL=redis://localhost:6379` and MinIO/Meilisearch/Mailpit defaults.

4. **Run migrations and seed base regions + publishable key:**

   ```bash
   pnpm --filter @dtc/backend exec medusa db:migrate
   pnpm backend:seed
   ```

   Copy the printed `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` into `apps/storefront/.env.local` (from `apps/storefront/.env.template`).

5. **Start the Medusa backend and Next.js storefront on localhost:**

   ```bash
   pnpm backend:dev
   pnpm storefront:dev
   ```

## Local Service Ports

| Service | URL / Port | Purpose |
| --- | --- | --- |
| Storefront (Next.js) | `http://localhost:8000` | Customer storefront (`/design` for SDK + UI check) |
| Medusa Store/Admin API | `http://localhost:9000` | Backend API (`/health`, `/store/*`) |
| Medusa Admin Dashboard | `http://localhost:9000/app` | Admin UI |
| Redis | `localhost:6379` | Cache, event bus, locking, and workflow engine (Docker) |
| Meilisearch | `http://localhost:7700` | Search engine (Docker) |
| MinIO S3 API | `http://localhost:9002` | S3-compatible object storage (Docker) |
| MinIO Console | `http://localhost:9001` | Storage web UI (`minioadmin` / `minioadmin`) |
| Mailpit Web UI | `http://localhost:8025` | Local email inbox (`SMTP` on `1025`) |

## Useful Commands

```bash
pnpm stack:up        # Start local Redis, Meilisearch, MinIO, and Mailpit
pnpm stack:down      # Stop local Docker services
pnpm stack:reset     # Stop services and wipe local Docker volumes
pnpm backend:seed    # Run base seed script (regions, sales channel, publishable key)
pnpm backend:dev     # Run Medusa backend on http://localhost:9000
pnpm storefront:dev  # Run Next.js storefront on http://localhost:8000
pnpm lint            # Lint all workspace apps
pnpm build           # Build backend and storefront
```
