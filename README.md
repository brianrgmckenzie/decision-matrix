# Decision Matrix

A facilitated, weighted group-decision tool: set up criteria and options, run
a live session where participants score from their own devices, then reveal
an aggregated impact-vs-sustainability result to the room.

Stack: Next.js (App Router) + Supabase (Postgres, Auth, Realtime), deployed
on Vercel.

## What's here

- `src/app/setup/*` — facilitator builds the decision (criteria, options, split, floors).
- `src/app/join`, `src/app/score/[code]` — participant joins via a code and scores on their own device.
- `src/app/session/[code]` — facilitator's live roster/coverage + reveal gate.
- `src/app/results/[code]` — weighted results, revealed only after the facilitator gates it.
- `supabase/migrations/0001_init.sql` — full schema, RLS policies, and RPCs. This is the source of truth for the data model.

The reveal gate and "facilitator never sees raw scores" guarantee are
enforced in Postgres (RLS + a `SECURITY DEFINER` function checking
`sessions.status = 'revealed'`), not just hidden in the UI — see the
migration file for details.

**Verified**: the full schema, RLS policies, and every RPC in
`0001_init.sql` were applied to a real Postgres instance and exercised
end-to-end (two facilitators, two participants, full score → submit →
reveal → results flow) during development. This confirmed cross-tenant
isolation, the pre-reveal gate, and the aggregation math (hand-verified
against the test data). It does **not** substitute for testing against your
actual Supabase project below — Realtime, Auth (magic link + anonymous
sign-in), and the `supabase_realtime` publication all require a real
Supabase project and were not (and cannot be, from this environment)
exercised.

## First-time setup

### 1. Create a Supabase project

If you don't have one yet: https://supabase.com/dashboard → New project.

### 2. Link the CLI and push the schema

```bash
npm install -g supabase   # if you don't have it
supabase login
supabase link --project-ref <your-project-ref>
supabase db push          # applies supabase/migrations/0001_init.sql
```

### 3. Enable anonymous sign-in (participants) and email magic links (facilitators)

The migration doesn't (and can't) touch project-level Auth settings. In the
Supabase dashboard → Authentication → Providers:

- Enable **Anonymous Sign-Ins**.
- **Email** provider should already be on by default (used for the
  facilitator's magic-link sign-in via `signInWithOtp`). No password auth is
  used anywhere in this app.

`supabase/config.toml` has both of these set for local dev
(`enable_anonymous_sign_ins = true`); if you use `supabase start` for local
development, no dashboard changes are needed for local — only for the
hosted project.

### 4. Environment variables

Copy `.env.local.example` to `.env.local` and fill in Project Settings → API:

```bash
cp .env.local.example .env.local
```

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

No service role key is needed by the app itself — every privileged
operation goes through RLS or a `SECURITY DEFINER` RPC, by design (see
"Drop vs. preserve" in the original plan for why).

### 5. Regenerate types (optional but recommended)

`src/lib/supabase/database.types.ts` is hand-written to match the
migration. Once linked, regenerate it from the real schema so it can never
drift:

```bash
supabase gen types typescript --linked > src/lib/supabase/database.types.ts
```

### 6. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Sign in as a facilitator (magic link), build a
decision, start a session, then open `/join` in another browser/incognito
window to join as a participant.

## Deploying to Vercel

```bash
npm install -g vercel   # if you don't have it
vercel link
vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
# repeat with `preview` / `development` as needed
vercel --prod
```

Or connect the GitHub repo in the Vercel dashboard and set the same two env
vars in Project Settings → Environment Variables — pushes to the default
branch will deploy automatically.

## Local Supabase dev stack (optional)

If you'd rather develop against a local Postgres/Auth/Realtime stack instead
of the hosted project:

```bash
supabase start      # requires Docker
supabase db reset   # applies migrations fresh
```

Then point `.env.local` at the local URL/anon key printed by `supabase
start`.

## Notes on what's intentionally not here

Per the plan, the original design prototype (`.dc.html` files, `support.js`,
`ios-frame.jsx`) was discarded entirely and replaced by this real
implementation — only its UX was carried forward. `public/screenshots/`
keeps the two original mockup screenshots purely as a visual-parity
reference; they aren't used by the app.
