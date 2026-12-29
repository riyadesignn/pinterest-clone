# Tessel

An installable web app for collecting images and videos on boards. React and Vite on the front, Supabase for the database, sign-in and file storage, hosted on Vercel.

## Run it locally

```sh
npm install
cp .env.example .env.local   # fill in the two Supabase values
npm run dev
```

`npm run build` type-checks and builds to `dist/`. `npm run icons` redraws the app icons from `scripts/icons.mjs`.

## Database

The schema lives in `supabase/migrations`. For a new Supabase project, link it with the Supabase CLI and run `supabase db push`.

| Table | Holds |
| --- | --- |
| `profiles` | One row per account, created automatically at sign-up |
| `tiles` | Image and video posts, with dominant colour, tags, search text and counters |
| `boards`, `board_tiles` | Boards (public or private) and the tiles saved on them |
| `likes`, `follows`, `comments` | Social activity |

Row level security is on for every table. Everyone can read tiles, public boards, profiles, follows and comments. People can only write their own rows, and private boards are visible to their owner alone. Counters are maintained by database triggers.

Files go in two public buckets: `media` (50 MB limit) and `avatars` (2 MB limit). People can only upload to a folder named after their own user id.

## Supabase settings the app relies on

In **Authentication > URL Configuration**, set the Site URL to the deployed address and add `https://your-domain/**` to the redirect URLs. Email confirmation and password reset links need this.

Supabase's built-in email sender is only meant for testing. Set up custom SMTP under **Authentication > Emails** before inviting people.

## Deploying

Vercel builds every push to `main`. It needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as environment variables.
