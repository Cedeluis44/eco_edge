# Local Postgres And MQTT With Docker

This project is configured to use a local PostgreSQL instance with these backend values:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ecoedge
```

The matching Docker Compose file is:

- `infra/docker-compose.postgres.yml`

The same Compose file also starts a local Mosquitto broker for MQTT at `localhost:1883`.

## Start Postgres And MQTT

Use the Docker Compose command available on your machine.

## Start The Full Demo Stack

From the repository root you can now start everything with one command:

```powershell
yarn demo
```

That command will:

- start PostgreSQL and Mosquitto with Docker
- start the backend watcher if port `4000` is not already in use
- start the frontend dev server if port `5173` is not already in use
- start the simulator in continuous publish mode if it is not already running

To stop the demo stack:

```powershell
yarn demo:stop
```

If your machine has the modern Docker plugin:

```powershell
docker compose -f infra/docker-compose.postgres.yml up -d
```

If your machine has the legacy standalone binary:

```powershell
docker-compose -f infra/docker-compose.postgres.yml up -d
```

## Stop The Local Services

```powershell
docker compose -f infra/docker-compose.postgres.yml down
```

## Reset PostgreSQL Data

```powershell
docker compose -f infra/docker-compose.postgres.yml down -v
```

## Apply Prisma Migration

After PostgreSQL is running:

```powershell
cd backend
yarn prisma migrate dev
```

## Generate Prisma Client

```powershell
cd backend
yarn prisma:generate
```

## Seed Initial Devices And Sensor Types

```powershell
cd backend
yarn seed
```

## Start The Backend

```powershell
cd backend
yarn dev
```

## Start The Simulator

Install the simulator dependency once:

```powershell
pip install -r simulator/requirements.txt
```

Then run the publisher:

```powershell
python simulator/src/publisher.py
```

For a non-publishing preview:

```powershell
python simulator/src/publisher.py --dry-run --count 1
```

## Useful Verification Commands

```powershell
docker compose -f infra/docker-compose.postgres.yml ps
docker compose -f infra/docker-compose.postgres.yml logs postgres
docker compose -f infra/docker-compose.postgres.yml logs mosquitto
```