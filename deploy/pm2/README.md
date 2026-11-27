# GymFlow PM2 production preparation

Configuration prepared only: no installation, build, process start, database access,
Nginx, TLS, DNS, commit or push is performed by this change. The existing
`deploy/linux/` candidates are preserved; their systemd Node-process instructions
do not apply to this PM2 strategy. Do not run duplicate application units.

## Commands and release layout

Use Linux, Node 22, Yarn 1.22.22 for frontend, npm 10.9.2 for backend, and PM2.
Build fresh Linux dependencies at the approved source pair; do not copy local
Windows dependencies or populated environment files. Run these later, not now:

```sh
# Frontend checkout; keep the existing Toast UI postinstall patch enabled.
yarn install --frozen-lockfile --production=false
# Supply the two finalized public HTTPS URLs in the build environment first.
NODE_ENV=production yarn build
# Existing standalone production command (PORT=3000):
yarn start --hostname 127.0.0.1 --port 3000

# Backend checkout; build both applications before packaging.
npm ci --include=dev
npm run build -- gymflow-api
npm run build -- gymflow-batch
# Existing standalone commands; inject the corresponding production environment:
npm run start:prod
npm run start:prod:batch
```

PM2 runs the same Next/Nest entrypoints directly so Node owns the supervised PID;
it does not add Yarn/npm/cross-env wrappers. Runtime paths default to:

```text
/opt/gymflow/current/frontend/  # .next, public, configuration, Linux node_modules
/opt/gymflow/current/backend/   # both dist/apps outputs, Linux node_modules
```

`GYMFLOW_RELEASE_ROOT` may select another absolute Linux paired release root.
The ecosystem file declares exactly three single-instance fork processes:
`gymflow-frontend:3000`, `gymflow-api:3007`, `gymflow-batch:3008`.
There is no Docker or systemd application launch configuration here.

## Production environment contract

Create the following external files later, owned/readable only by the intended
non-root PM2 operator (files 0600, containing directory 0700). Do not commit them,
copy development secrets, print their values, or place secrets in PM2 command
arguments. Node 22 loads them with `--env-file` before application initialization;
missing files fail startup. Keep `NODE_OPTIONS`/`NODE_PATH` out of these files.
The ecosystem filters inherited application credentials and fixes production mode,
ports, upload root and batch deadlines. Do not store populated `.env*` in releases;
the backend's existing ConfigModule otherwise reads `.env` from its CWD.

| File | Required keys and purpose |
| --- | --- |
| `/etc/gymflow/frontend.env` | `REACT_APP_API_URL`: public HTTPS API/media origin; `REACT_APP_API_GRAPHQL_URL`: HTTPS origin plus `/graphql`. Use these identical values at build time. No backend secrets. |
| `/etc/gymflow/api.env` | `MONGO_PROD`: deliberate transaction-capable managed MongoDB application target; `SECRET_TOKEN` and `SECRET_REFRESH_TOKEN`: independent random secrets, each at least 32 UTF-8 bytes; `AUTH_ALLOWED_ORIGINS`: exact canonical HTTPS frontend origin. |
| API file, Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://<domain>/auth/google/callback`, `AUTH_FRONTEND_ORIGIN=https://<domain>`. Required for working Google login. |
| API file, Naver | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `NAVER_CALLBACK_URL=https://<domain>/auth/naver/callback`; reuse `AUTH_FRONTEND_ORIGIN`. Required for working Naver login. |
| `/etc/gymflow/batch.env` | `MONGO_PROD`: same intended application database as API, with suitable grants. No API/provider secrets required. |

Fixed in PM2: `NODE_ENV=production`; frontend `PORT=3000`; API `PORT_API=3007`
and `UPLOAD_ROOT=/var/lib/gymflow/uploads`; batch `PORT_BATCH=3008`,
`BATCH_DRAIN_TIMEOUT_MS=30000`, `BATCH_SHUTDOWN_TIMEOUT_MS=60000`.
Do not configure `MONGO_DEV` or the unused `REACT_APP_API_WS` for production.

WAITING_FOR_VPS_OR_DOMAIN: VPS public IP and Atlas network allowlist; canonical
domain; frontend public URLs; `AUTH_ALLOWED_ORIGINS`; `AUTH_FRONTEND_ORIGIN`;
both callback URLs and provider-console registration. Provider IDs/secrets and
MongoDB credentials must be provisioned separately, not inferred from local files.

The current application requires HTTPS public URLs and Secure cookies. Plain HTTP
on a public VPS IP is not a supported production-auth substitute. Nginx, routing
for `/auth/google` and `/auth/naver`, certificates and DNS are later work.

## Uploads and future start order

Plan one retained filesystem at `/var/lib/gymflow/uploads`, writable by the API
process user, containing `.tmp`, `member`, `article`, `program`, and `gym`.
Temporary decoded files and final uploads must not use separate mounts: publication
uses hard links. Storage provisioning/permissions and persistence remain unverified.

After a separate deployment instruction, finalized environment files, fresh builds,
protected internal ports and verified storage/database target, start individually:

```sh
pm2 start /opt/gymflow/current/frontend/deploy/pm2/ecosystem.config.js --only gymflow-api
# Require successful http://127.0.0.1:3007/ready before proceeding.
pm2 start /opt/gymflow/current/frontend/deploy/pm2/ecosystem.config.js --only gymflow-batch
pm2 start /opt/gymflow/current/frontend/deploy/pm2/ecosystem.config.js --only gymflow-frontend
```

PM2 `online` is not application readiness. No IPC `wait_ready` is assumed. Nest
already handles SIGINT/SIGTERM. The configured 90-second kill timeout exceeds
batch's fixed 60-second watchdog; actual Linux drain time remains to be measured.
Never scale/cluster/rolling-reload batch. Stop the old batch and confirm its exit
before switching releases and starting its replacement. API/batch currently bind
all interfaces, so ports 3007/3008 must remain externally blocked.

API/batch startup may create missing critical indexes; API can initialize missing
program revisions and probe upload storage. Do not start them merely to inspect
configuration. PM2 logs/saved process metadata need private ownership/retention;
native startup persistence and log rotation are later host tasks.

References: [PM2 ecosystem options](https://pm2.keymetrics.io/docs/usage/application-declaration/),
[PM2 shutdown](https://pm2.keymetrics.io/docs/usage/signals-clean-restart/),
[Node 22 env-file](https://nodejs.org/download/release/v22.14.0/docs/api/cli.html#--env-filefile).
