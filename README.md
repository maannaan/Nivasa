# Nivasa

Family household money platform for monthly electricity, water, gas, tenant rent, and shared expenses.

Repository: [https://github.com/maannaan/Nivasa](https://github.com/maannaan/Nivasa)

## Stack

- Frontend: Vite, React, TypeScript, Tailwind CSS
- Backend / database: Supabase Auth, Postgres, Row Level Security
- Files: self-hosted SeaweedFS (S3-compatible) with a small files API for presigned URLs

## Local setup

Docker must be running.

```bash
npm install
npm install --prefix server
npm run setup
npm run dev
```

Then seed the demo household and open [http://127.0.0.1:5173](http://127.0.0.1:5173).

```bash
npm run seed:demo
```

Demo logins:

- Owner: `demo@gharkhata.app` / `Demo@1234`
- Family member: `family@gharkhata.app` / `Demo@1234`

`npm run setup` starts local Supabase, writes `.env`, starts SeaweedFS, and creates the private `ghar-khata` bucket.

## First use

1. Create an account.
2. Create the household.
3. Add tenants, units, and family members in Settings / Tenants.
4. Enter this month’s bills, review the split, attach the bill photo, then copy the tenant statement.

Invite mom or brother from Settings with an invite code.

## Notes

- Tenants do not log in. Statements are copied or opened in WhatsApp.
- Bill photos stay in a private SeaweedFS bucket. The browser only receives short-lived presigned URLs.
- Change the local S3 keys in `.env` and `docker/seaweedfs/s3.json` before hosting this outside your machine.
