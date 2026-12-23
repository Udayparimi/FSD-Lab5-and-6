# HotelPay · Labs 5 and 6 · Guest records

**How can reception correct a guest record without exposing identity documents?** The React desk combines guest and payment editing with service status and balance reporting. The lab separates a development-only credential exercise from operator access.

<a href="docs/review/desktop.webp"><img width="75%" src="docs/review/desktop.webp" alt="Guest ledger with paid and pending sample transactions"></a> <a href="docs/review/mobile.webp"><img width="22%" src="docs/review/mobile.webp" alt="Guest ledger with paid and pending sample transactions on a phone"></a>

*Fictional payment records in a local browser demo · [Desktop](docs/review/desktop.webp) · [Mobile](docs/review/mobile.webp)*

## How it works

Vite builds the React client. Express selects specific fields from Mongoose models for reads and restricts writes. Legacy PIN and ID-proof values stay out of new responses and submissions.

**Collected revenue** includes Paid rows only. **Pending** is the outstanding balance. **Billed** is the sum of the two. This project records payments and does not process money.

Development can fall back to a tab-only ledger if the API is offline. Production requires a working API and operator authentication. The local scrypt credential exercise grants no session and is disabled in production. Reset legacy credentials separately. Do not import old user accounts into a demo.

## Run locally

Use Node.js 24, npm and a local MongoDB 8 instance on loopback. Start with a **fresh, dedicated database**. The commands use a POSIX shell from the repository root. On PowerShell, set the same variables in the API process environment. The example URI contains no credentials.

```sh
cd backend
npm ci
export MONGODB_URI=mongodb://127.0.0.1:27017/review_fsd_lab5_and_6
npm start
```

Start the frontend in a second terminal from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173/`. The included API listens on loopback port 5000.

## Try it and verify

1. Register a fictional guest with a room, add a paid payment and a pending one and check the summary.
2. Remove a test entry. Reload the ledger and verify the correction persists.
3. In an isolated production-style test, stop the API. Confirm the desk reports an unavailable service and cannot accept new records.

Run `npm run build` in frontend for the production bundle.

## Access and recovery

Use synthetic data on loopback. Development access is unauthenticated. The private HTTPS configuration supports a single trusted operator. Keep the database private. Follow the [operations guide](OPERATIONS.md) for HTTPS, secret separation, encrypted archives, restore drills and an optional backup timer. Run `python ops/test_backup.py` after installing the recovery dependencies. No live service or backup schedule is enabled by this repository.

**Next step** · Add record-level audit trails and a reviewed migration for legacy credentials.

### Media and license

The screenshots show this project running locally. Dependencies retain their own licenses. No standalone project license is included. Ask the author before redistribution.
