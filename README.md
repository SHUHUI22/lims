# Running LIMS with Docker

This guide sets up LIMS on a server (or on a laptop, to test). After setup, the whole system runs with one command.

## How it works

LIMS runs as 3 Docker containers, started together by `docker-compose.yml`:

| Container  | What it is                                                         |
| ---------- | ------------------------------------------------------------------ |
| `frontend` | nginx: serves the web pages and passes `/api/...` to the backend   |
| `backend`  | NestJS API                                                         |
| `db`       | PostgreSQL database                                                |

Only `frontend` is reachable from outside, on the port set in `APP_PORT`. The backend and database stay inside Docker.

Data is kept in 2 Docker volumes, which survive restarts, rebuilds and code updates:

- `lims_db-data`: the database
- `lims_uploads`: uploaded results, equipment images, QR codes and proofs

Each time the backend starts, it applies new database changes (migrations), adds the starting data that is missing (seed), then starts the API. Nothing has to be run by hand.

## 1. Set up and run

Run every command in this guide inside the `lims` folder (the one with `docker-compose.yml`).

### Step 1: Get the code

```bash
git clone https://github.com/SHUHUI22/lims.git
cd lims
```

### Step 2: Create the settings file

```bash
cp .env.example .env
nano .env
```

`.env` holds the server's settings and passwords. It stays on the server and is never committed. Fill in:

| Setting                                    | What to put                                                                                     |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `APP_PORT`                                 | `80` on a server used only by LIMS, or the port the proxy forwards to on a shared server         |
| `FRONTEND_URL`                             | The address users open, without a trailing `/`, e.g. `https://lims-uat.example.com`             |
| `GOOGLE_CALLBACK_URL`                      | `<FRONTEND_URL>/api/auth/google/callback`                                                        |
| `POSTGRES_PASSWORD`                        | A new random value (letters and numbers only). **Choose it before the first start, then keep it.** |
| `JWT_SECRET`                               | Another new random value. Never reuse the one from a laptop.                                     |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google Cloud Console (see section 4).               |
| `MAIL_USER`, `MAIL_PASS`                   | The Gmail account that sends system emails, and its Gmail App Password                           |
| `UAT_MODE`                                 | `true` during UAT (see section 3)                                                                |

Make a random value with:

```bash
openssl rand -hex 32
```

Run it twice: once for `POSTGRES_PASSWORD`, once for `JWT_SECRET`.

> The database reads `POSTGRES_*` only when it is first created. Changing `POSTGRES_PASSWORD` later does not change the database's password, and the backend can no longer connect.

### Step 3: Start

```bash
docker compose up -d --build
```

The first build takes a few minutes. `-d` keeps LIMS running in the background, also after you log out.

### Step 4: Check that it works

```bash
docker compose ps                  # all 3 "Up", db "healthy"
docker compose logs -f backend     # ends with "Nest application successfully started" (Ctrl+C to leave)
```

Open `FRONTEND_URL` in a browser. 

## 2. Daily commands

| Task                              | Command                                         |
| --------------------------------- | ----------------------------------------------- |
| Update to the newest code         | `git pull` then `docker compose up -d --build`  |
| Apply a change made in `.env`     | `docker compose up -d`                          |
| See status                        | `docker compose ps`                             |
| See backend logs                  | `docker compose logs -f backend`                |
| Restart everything                | `docker compose restart`                        |
| Stop (data is kept)               | `docker compose down`                           |
| Start again after stopping        | `docker compose up -d`                          |
| Back up the database              | `mkdir -p backups && docker compose exec -T db pg_dump -U lims -Fc lims > backups/lims-$(date +%Y%m%d-%H%M).dump` |

> ⚠️ **Never run `docker compose down -v`.** The `-v` deletes the volumes: the whole database and every uploaded file.

Back up the database before every update.

## 3. UAT mode (test user login)

When `UAT_MODE=true`, the login page shows the test users (personas), so stakeholders can try each role without a real UM account. Their emails are `<MOCK_USER_EMAIL_BASE>+<name>@gmail.com`, so they all reach one inbox.

- Turn on: set `UAT_MODE=true` in `.env`, then `docker compose up -d`

## 4. SSO login (Google)

"Google sends the user back to `GOOGLE_CALLBACK_URL`, and only accepts that address if it is **`https://` with a domain name** (or `http://localhost`). A plain IP address, or `http://` on a domain, is refused.

1. Open [Google Cloud Console](https://console.cloud.google.com) with the account that owns the LIMS OAuth client, then **APIs & Services > Credentials** and the OAuth client.
2. Under **Authorized redirect URIs**, add `https://<domain>/api/auth/google/callback`. Keep the existing addresses, so the other setups keep working. Save. It can take a few minutes to apply.
3. In `.env`, set `GOOGLE_CALLBACK_URL` to the same address, and fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (shown on the same page).
4. `docker compose up -d`

## 5. Notes for developers

**Changing code after LIMS is live**

- Change code only on your laptop, then: branch → commit → pull request → merge to `main` → on the server `git pull` and `docker compose up -d --build`. Never edit code files on the server: the next `git pull` would conflict or undo the change. The only file edited on the server is `.env`.
- **Database changes must go through migrations.** Change `schema.prisma`, then run `npx prisma migrate dev --name <what-changed>` and commit the new folder in `prisma/migrations`. Never use `prisma db push`: the server builds its database only from the migration files.
- **Keep npm up to date** (`npm install -g npm@latest`). An older npm on Windows can write a `package-lock.json` that the Linux build rejects (`npm ci` fails with "Missing: ... from lock file").
- To empty the laptop's Docker database and start again: `docker compose down -v` then `docker compose up -d`. That is fine on a laptop, **never on a server**.