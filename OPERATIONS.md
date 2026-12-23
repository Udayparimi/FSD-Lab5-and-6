# Operating FSD-Lab5-and-6

[Project guide](README.md)  /  [HTTPS configuration](ops/Caddyfile)  /  [Recovery tool](ops/backup.py)

This is an opt-in configuration. A checkout provisions no DNS, accounts, schedule, secret or backup destination. Rehearse on an isolated host with synthetic data before accepting records. Keep development servers, database ports and local API ports inaccessible from the network. Use a dedicated host or isolated network namespace with trusted local processes.

## Access boundary

This deployment supports **one trusted operator**. Use a private network or VPN and restrict inbound requests to approved devices. Run `caddy hash-password` interactively on a trusted terminal, using a unique long random password. Store only the resulting bcrypt hash as `OPERATOR_HASH` in Caddy's private environment. Preserve literal dollar signs. The login name is `operator`. [Caddy authenticates](https://caddyserver.com/docs/caddyfile/directives/basic_auth) the whole site and strips the Authorization header before forwarding. Browser HTTP authentication may persist until the browser exits. Close the private browser profile after use. Replace the hash and restart Caddy to revoke access. Never share this login. Require an identity gateway with individual accounts, MFA, revocation and audit logs before adding staff.

## Run behind HTTPS

1. Use an exact `SITE_ORIGIN` such as `https://app.example.org` without a path or trailing slash. Substitute a host you control, point DNS at the gateway and arrange certificate issuance on port 443. This configuration assumes direct HTTPS and disables HTTP redirects. Allow for HSTS when choosing the hostname. Test on a dedicated staging hostname.
2. Inject secrets at runtime through a service manager or secret store. Use separate scopes for public builds, the app, Caddy and the backup process. Never use a frontend-prefixed variable, shell argument, public log or Git file for a credential.
3. In `frontend` run `npm ci` and `npm run build` on Node 24 without runtime secrets. Run the API on port 5000 with `NODE_ENV=production`, `SITE_ORIGIN` and a unique `OPERATOR_KEY` of at least 32 random URL-safe characters. Caddy needs the same origin and key. It overwrites any client-supplied operator header. If changing ports, match API `PORT` with gateway `API_PORT`.
4. Give the API a dedicated `MONGODB_URI` with an explicit database name and an authenticated connection to a private MongoDB replica set. Use TLS and limit privileges to that database. Run `npm ci` and `npm start` in `backend`.
5. From the repository root, run the following with Caddy 2.11 configured as an unprivileged service with port binding permission. Provide read access only to necessary resources. Keep certificate storage persistent. Do not export expanded configuration.

```sh
caddy validate --config ops/Caddyfile --adapter caddyfile
caddy run --config ops/Caddyfile --adapter caddyfile
```

Confirm that anonymous requests for the page and data routes return 401. Log in with a clean browser and confirm the expected data loads. Confirm foreign origins are rejected and responses are marked private and no-store. Monitor availability and sanitized status counts separately. The example disables proxy logs and the admin API. Restart to apply changes.

## Encrypted recovery

Use a separate Python 3.12 virtual environment at `.venv`. Run these from the project root using that environment. The isolated test requires `mongod` on PATH or its absolute executable path in `TEST_MONGOD`. It launches a temporary loopback server.

```sh
python -m pip install -r ops/requirements.txt
python ops/test_backup.py
```

Provision a unique 32-byte random key in a secret manager. Mount its 64 hexadecimal characters as an owner-readable file at `BACKUP_KEY_FILE`. Use an existing, owner-only `BACKUP_DIR` on a separate protected off-host volume. Both paths must be absolute and outside Git. Keep the key outside the backup directory, escrow a separate copy and track key versions for older archives. Use file mode 0600 and directory mode 0700 or equivalent private Windows ACLs. Never send keys through chat.

Supply a read-only `MONGODB_URI` for the named source database with collection and index listing permissions. The tool uses a [snapshot session](https://www.mongodb.com/docs/manual/reference/read-concern-snapshot/) for records in `users`, `customers`, `rooms`, `bookings`, `payments`. Avoid schema or index changes during capture. Set `BACKUP_OFFLINE=1` only for a standalone server with all writers stopped. The archive covers existing listed collections and indexes. It excludes session collections and legacy PIN and identity proof fields. Keep archives private even if all records are samples. Set `RESTORE_URI` only for a drill, using a separate isolated server with permission to list databases and create a new database whose name begins with `restore_`. A failed restore can leave partial data. Inspect it in isolation and choose a fresh target for retries. Never point recovery at the production cluster.

```sh
python ops/backup.py create
python ops/backup.py verify /absolute/path/to/archive.enc
python ops/backup.py restore /absolute/path/to/archive.enc
```

Replace the example archive path with the file produced by `create`. The tool uses [AES-256-GCM](https://cryptography.io/en/latest/hazmat/primitives/aead/) and verifies the encrypted output by reading it back. Wrong keys, damaged archives and existing restore targets fail closed. Compare counts, sample records and application behavior in an isolated instance before considering cutover. Keep the original intact. The utility holds records in memory and limits serialized data to 128 MiB. Move to managed backups with point-in-time recovery before approaching that size.

## Scheduling and incident response

The [service](ops/backup.service) and [timer](ops/backup.timer) are inactive Linux systemd examples. Adapt the checkout, Python, user and environment paths to the host. Give `app-backup` read access to the source and key and write access only to backup storage. Require the backup mount to be present and configure an external failure alert. Install both units using the same unique project-specific basename in `/etc/systemd/system`. Run a manual create, verify and restore before enabling the corresponding timer. It runs daily at 02:15 UTC with up to 15 minutes of jitter.

Set recovery objectives and retention with the data owner. Alert on job failures and a missing daily archive. Rehearse restore monthly and after schema or key changes. No automatic deletion is included. If a secret is exposed, restrict access, rotate it and review affected records. Do not remove old escrow keys while retained backups depend on them.
