# HotelPay (Lab-56)

This project has a React frontend and an Express + MongoDB backend.

1. In `backend`, copy `.env.example` as `.env`, then put your MongoDB Atlas URL (or local MongoDB URL) in `MONGODB_URI`.
2. In a terminal: `cd backend`, then run `npm install` and `npm run dev`.
3. In a second terminal: `cd frontend`, then run `npm install` and `npm run dev`.
4. Open the Vite address, normally `http://localhost:5173`.

## Demo accounts

New credentials use salted scrypt hashes. Use a fresh local database. Legacy plaintext credentials cannot sign in and must be reset separately. The credential check does not establish an authenticated session. The CRUD endpoints are for single-user local practice only.

## Local development boundary

This is a single-user demo. Use synthetic data. The API binds to 127.0.0.1, limits request sizes, rejects unrecognized origins and disables response caching. Use a local development server on port 3000, 4173, 5173, 5500, 8000 or 8080. Use the included frontend dev server.

Do not expose this API through a public tunnel. An origin check does not authenticate users. Keep credentials in an untracked environment file.

## Interface notes

The ledger uses aggregate values from the displayed transactions. Pending payments are excluded from collected revenue. The interface uses original CSS and no new third-party artwork.

## Private operator mode

This project is for one trusted operator. Local development is loopback-only and uses demo data. Never expose development servers to the network.

For a private installation use Node 24 and set NODE_ENV=production, SITE_ORIGIN (exact HTTPS origin without a trailing slash), MONGODB_URI (dedicated storage) and OPERATOR_KEY (at least 32 random URL-safe characters) at runtime on the backend. Keep secrets out of client builds, source control, logs and screenshots.

Require authentication at an HTTPS reverse proxy on the same host for every page and API. Replace any incoming X-Operator-Key with the server-side key after authenticating, send Host 127.0.0.1 to Express and preserve Origin. Disable caching and keep the backend on loopback. Serve frontend/dist and forward /api to Express. Demo sign-in is separate from proxy authentication. Verify denied and authorized access before loading records. This is a record tracker, not a payment processor.
