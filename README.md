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
