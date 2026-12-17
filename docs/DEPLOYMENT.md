# iG Study — Vercel deployment

## Interface language\nArabic is the default on first visit. The language switch in the login, setup, invitation, and workspace screens changes between Arabic (RTL) and English (LTR), and saves the selection in the browser.\n\n## 1. Import the repository
- In Vercel, choose **Add New → Project**.
- Import `3laaelghandour-source/ig-study`.
- Keep the repository **Private**.
- Framework preset: Next.js. Node.js runtime: 22.x.

## 2. Create PostgreSQL
- Add a Neon PostgreSQL database from the Vercel Marketplace, or create one in Neon and connect it.
- Add its pooled connection string as `DATABASE_URL` in Vercel Project → Settings → Environment Variables.
- Include Production, Preview, and Development as needed.

## 3. Create private file storage
- In the Vercel project, open Storage → Create Storage → Blob.
- Choose **Private** access. Do not choose Public.
- Connect it to this project.
- Ensure `BLOB_READ_WRITE_TOKEN` is available to the project. This is used only on the server.

## 4. Add application secrets
Generate two different random values (at least 32 bytes each):
- `SESSION_SECRET`: signs session cookies.
- `BOOTSTRAP_SECRET`: one-time secret used to create the first owner.

Also set `NEXT_PUBLIC_APP_URL` to the deployed HTTPS URL after the first deployment.

Never use a `NEXT_PUBLIC_` prefix for secrets.

## 5. Initialize the database
Run `db/schema.sql` and then `db/migrations/001_username_password.sql` in the Neon SQL Editor. Both are safe to run on a database created with the earlier email-based schema. Alternatively, run `npm run db:init` locally after setting `DATABASE_URL`.

## 6. Create the first owner
- Open `https://YOUR-VERCEL-DOMAIN/setup`.
- Enter the exact `BOOTSTRAP_SECRET`, your chosen username, and a strong password (at least 12 characters).
- Usernames must be 3–24 characters using letters, numbers, dot, underscore, or hyphen.
- The endpoint only works while the users table is empty.
- The API checks the users table inside a database transaction; only the first account can become owner. Once created, setup returns `409` and cannot be used again.\n- Remove `BOOTSTRAP_SECRET` from Vercel after the owner is created and redeploy. The owner account remains usable; no public self-registration is enabled.

## 7. Invite the team
Sign in as owner → Members → create an invitation by choosing a unique username. The invited person sets their password using the single-use invitation link. Assign Editor/Viewer and upload rights deliberately. Invitations expire after 72 hours.

## 8. Verify before uploading real study data
- Confirm Blob access is Private.
- Test with two accounts using their usernames: owner and viewer.
- Confirm a viewer cannot upload.
- Confirm private file links require an authenticated session.
- Test notes, subjects, invitations, trash, and a backup/restore procedure.

## Notes and limits
- Vercel Functions are stateless; files are never stored on the local filesystem.
- Large files upload directly from the browser to private Blob using Vercel's token exchange.
- Private Blob delivery goes through the authenticated application route. Very large media files may have higher delivery cost and function-duration constraints.
- Add billing/usage alerts in Vercel and Neon before accumulating a large library.
