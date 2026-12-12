# Welcome web app

A small web app with a React frontend (Vite) and a separate Node.js API. Accounts are stored in PostgreSQL, passwords are hashed, and sign-in returns a short-lived bearer token. The frontend has sign-in, account creation, and a welcome screen.

```text
frontend/   React app; `npm run build` creates static files in `frontend/dist/`
backend/    Express API, PostgreSQL schema, and account commands
```

## Run locally

Requirements: Node.js 20.19+ (or 22.12+) and a PostgreSQL database.

1. Create a database named `welcome_app` (or use a database you already have).
2. In `backend/`, install dependencies and create your local environment file:

   ```sh
   cd backend
   npm install
   cp .env.example .env
   ```

3. Set `DATABASE_URL` and a random `JWT_SECRET` of at least 32 characters in `backend/.env`.
4. Create the table and start the API:

   ```sh
   npm run db:migrate
   npm run dev
   ```

5. In a second terminal, start the React frontend:

   ```sh
   cd frontend
   cp .env.example .env.local
   npm install
   npm run dev
   ```

6. Open <http://localhost:5173>.

The login page includes a **Create an account** option. New accounts require a name, email address, and password of at least 12 characters. The API also offers `npm run create-user -- you@example.com` for creating or resetting an account from an interactive terminal.

## Connect the frontend and API

Set `VITE_API_BASE_URL` in `frontend/.env.local` to the API's public origin. Vite embeds this value in the static build, so rebuild after changing it. Set `CORS_ORIGINS` in the backend environment to the exact origin serving the frontend, with no trailing slash. For local use these defaults point to `http://localhost:3000` and `http://localhost:5173`.

Run `npm run build` from `frontend/` to create the deployable static site in `frontend/dist/`; `npm run preview` serves that build locally.

The backend reads its connection string from `DATABASE_URL`, signs tokens with `JWT_SECRET`, and can use PostgreSQL TLS by setting `DATABASE_SSL=true`. It writes request logs to stdout: successful responses at `info`, client errors at `warn`, and server errors at `error`. Logs include the method, path, status, and duration, but not request bodies or credentials. The frontend is static and does not contain database credentials or the token signing key.

## AWS Secrets Manager

When `DATABASE_SECRET_ID` or `APP_SECRET_ID` is set, the backend fetches that secret during startup using the AWS SDK default credential chain. On EKS, associate the pod with an IAM role using EKS Pod Identity or IRSA; grant that role `secretsmanager:GetSecretValue` on only the secret ARNs the app needs. Do not put AWS access keys in the image or pod environment. If a secret uses a customer-managed KMS key, the role also needs `kms:Decrypt` for that key.

- `DATABASE_SECRET_ID` accepts an RDS JSON secret (`host`, `port`, `dbname`, `username`, `password`) or JSON containing `DATABASE_URL`. For an RDS-managed secret that contains only `username` and `password`, set `DATABASE_HOST` to the RDS endpoint and `DATABASE_NAME` to the database name in the backend runtime environment. The Docker image includes the official Amazon RDS CA bundle and verifies the PostgreSQL TLS certificate; `DATABASE_SSL_CA_FILE` can point to a different PEM bundle if needed. If `DATABASE_SSL` is not set, the app enables PostgreSQL TLS when it loads this secret. Example RDS secret:

  ```json
  {"engine":"postgres","host":"db.example.region.rds.amazonaws.com","port":5432,"dbname":"welcome_app","username":"app_user","password":"stored-in-secrets-manager"}
  ```

- `APP_SECRET_ID` should contain JSON with `JWT_SECRET` (at least 32 characters); `JWT_EXPIRES_IN` is optional:

  ```json
  {"JWT_SECRET":"a-long-random-value-of-at-least-32-characters","JWT_EXPIRES_IN":"8h"}
  ```

- Set `AWS_REGION`, `DATABASE_SECRET_ID`, and `APP_SECRET_ID` in the backend runtime environment. The loader defaults `DATABASE_SSL` to `true` for a configured database secret; keep it `true` for RDS. Local `.env` values continue to work when the secret IDs are blank.

Secrets are loaded once when the process starts. After rotating either secret, restart the backend pods so the app reads the current values. The migration and create-user commands use the same secret loading configuration.

## Build the backend Docker image

From the repository root, build a Linux x86_64 image:

```sh
docker build --platform linux/amd64 -t welcome-app-api:local ./backend
```

The image runs as the non-root `node` user and has a `/health` container health check. It does not include `.env`; set the secret IDs and AWS region through the runtime environment, and grant the pod's IAM role access to those secrets.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Process liveness check |
| `GET` | `/ready` | Database readiness check |
| `GET` | `/api/health` | Database health check (kept for compatibility) |
| `POST` | `/api/auth/register` | Create an account and sign in |
| `POST` | `/api/auth/login` | Sign in |
| `GET` | `/api/auth/me` | Get the signed-in account; send `Authorization: Bearer <token>` |
