# Nexxus Infrastructure Handoff

Status: infrastructure prepared; 9Router and Nexxus AI Office are not deployed.

## Paths

- 9Router source and deployment: `/opt/nexxus/9router`
- Nexxus AI Office source and deployment: `/opt/nexxus/nexxus-ai-office`
- Core Compose: `/opt/nexxus/infrastructure/compose.yml`
- Root-only secrets: `/opt/nexxus/secrets`
- Persistent data: Docker named volumes plus `/opt/nexxus/data`
- Backups: `/opt/nexxus/backups`
- Monitoring: `/opt/nexxus/monitoring`

## Existing internal services

The external Docker network `nexxus-core_data` is internal-only. PostgreSQL is reachable at `postgres:5432` and Redis at `redis:6379` only by containers attached to that network. Credentials remain in the root-only infrastructure environment file. Application deployment must use scoped generated environment files and must not expose these ports.

## Initial resource envelope

- OS, Nginx, monitoring and emergency headroom: reserve 4 CPU / 8 GiB RAM.
- PostgreSQL: limit 4 CPU / 6 GiB RAM.
- Redis/BullMQ: limit 2 CPU / 3 GiB RAM.
- 9Router: initial limit 2 CPU / 3 GiB RAM.
- Nexxus API plus workers: initial combined limit 4 CPU / 7 GiB RAM; begin with bounded worker concurrency.
- Nexxus web: initial limit 2 CPU / 2 GiB RAM.
- Browser/Python workers are disabled until separately scoped; do not run local large-model or heavy media inference.

Limits must be measured and adjusted after migration. Do not allocate all limits as guaranteed reservations.

## Migration gate

Before deploying 9Router: create a safety backup, validate its configuration and image digest, connect only required networks, bind administrative ports to loopback, add a real health check, and configure its Nginx upstream. Validate rollback before enabling public traffic.

Before deploying Nexxus AI Office: reconcile its production Compose template with the already-running PostgreSQL/Redis services. Do not start the template's duplicate database services. Inspect migrations and back up the target database before `prisma migrate deploy`.

## Reverse proxy requirements

Prepared public hostnames are `nexxusstudio.my.id`, `www`, `office`, `api`, and `router`. Undeployed hosts must return a restricted response. Real application upstreams must support WebSocket upgrade, SSE without proxy buffering, long AI-stream timeouts, bounded request bodies, rate limiting and secure headers. Never publish monitoring, Docker, workers, PostgreSQL or Redis.

## Rollback

Keep the prior immutable image digest and configuration. Disable the affected Nginx upstream first, stop only the migrated service, restore the previous digest/configuration, and revalidate health. Database rollback requires a compatible application version or a tested backup restore; never reset the production database.
