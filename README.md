# iG Study

Private academic workspace for organizing college files, images, audio recordings, notes, and study materials.

## Stack
- Next.js App Router + TypeScript
- PostgreSQL (Neon)
- Vercel Blob **Private** storage
- Invite-only **username + password** authentication with secure HTTP-only sessions
- Responsive UI with Dark / Light themes

## First deployment
1. Import this private repository into Vercel.
2. Use the Next.js framework preset and Node.js 22.x.
3. Add a Neon PostgreSQL database and copy its pooled connection string to `DATABASE_URL`.
4. Create a **Private** Vercel Blob store and connect it to this Vercel project.
5. Add the environment variables listed in `.env.example`.
6. Deploy. Open `/setup` and create the first owner username and password using `BOOTSTRAP_SECRET`.
7. Delete/rotate the bootstrap secret after the owner account is created.

See `docs/DEPLOYMENT.md` for the full guide.

## Security notes
- The repository must remain private.
- Never commit real environment variables or access tokens.
- Blob storage must be Private; uploaded content is streamed only after a server-side session and permission check.
- Configure a strong, random `SESSION_SECRET` and `BOOTSTRAP_SECRET`.

## Status
The app foundation and username/password sign-in are committed. Production use still requires connecting Vercel / Neon / private Blob and following the deployment checklist.
