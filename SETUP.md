# GTH Trading Academy setup

The site is one Next.js app. Pages, colors, and layout are unchanged. Accounts, courses, payments, and access live in Supabase Postgres. Course videos stay in a private Cloudflare R2 bucket. Logos, thumbnails, and small PDFs use Supabase Storage.

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Open the SQL editor and run `supabase/migrations/0001_init.sql`.
3. In Authentication → Providers → Email, turn off public sign-up if you want only the academy forms to create normal accounts. The database trigger still refuses any self-assigned staff role.
4. Confirm Storage has two buckets after the SQL runs: `images` (public) and `documents` (private).

The SQL creates `profiles`, `courses`, `lessons`, `videos`, `enrollments`, `payments`, `signals`, `progress`, `announcements`, `contacts`, plus `settings`, `coupons`, `reviews`, `faqs`, `webinars`, and `webinar_registrations`. Video rows and webinar links have no client read policy.

## 2. Create the private R2 bucket

1. Create a Cloudflare R2 bucket, for example `gth-private`.
2. Leave public access off.
3. Create an R2 API token that can read and write that bucket.
4. Add a CORS rule that allows `PUT` and `GET` from your site origin.

Do not point a public CDN at this bucket. Thumbnails and the logo are stored in the public Supabase `images` bucket instead.

## 3. Configure the app

```bash
cd web
cp .env.example .env.local
```

Fill every value in `.env.local`. `SUPABASE_SERVICE_ROLE_KEY` and the R2 secret must stay server-only.

## 4. Install, seed, and run

```bash
cd web
npm install
npm run seed
npm run dev
```

Open http://localhost:3000 and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. The seed does not print the password and will not overwrite an existing superadmin.

Sample free and premium courses and one FAQ are inserted by the SQL file.

## 5. How access works

- An empty course package list means any logged-in student can open it.
- Otherwise the student's package (`free`, `smc`, `vip`, `vvip`) must be listed on the course, or staff must activate a row in `enrollments`.
- Staff can assign one course without changing the package:

```http
POST /api/admin/enrollments
{ "userId": "<profile uuid>", "courseId": "<course uuid>", "active": true }
```

The current admin screen still assigns packages with the package checkboxes and the student tier menu. Deactivating a student signs out their sessions.

- Signals stay as they are: free sees free, VIP sees free and VIP, VVIP and staff see all. SMC students see free signals.
- Premium students log in with the GTH Access ID and the one-time password. Their Auth email is `<gthid>@students.gth.academy` (or `STUDENT_EMAIL_DOMAIN`) and is not shown as their contact email.
- Lesson videos upload from the browser with a 10-minute signed PUT. Playback checks the package or enrollment on the server, then returns a 5-minute signed GET. The R2 secret never goes to the browser.

## 6. Deploy

The app root is `web`.

### GitHub

Push the repository. Do not commit `.env`, `.env.local`, or `node_modules`.

### Vercel

- Root directory: `web`
- Framework: Next.js
- Build command: `npm run build`
- Add the same environment variables as `.env.local`
- Set `NEXT_PUBLIC_SITE_URL` to the production origin, for example `https://academy.example.com`

### Netlify

- Base directory: `web`
- Build command: `npm run build`
- Add the official Next.js runtime (`@netlify/plugin-nextjs`)
- Add the same environment variables
- Set `NEXT_PUBLIC_SITE_URL` to the Netlify or custom origin

Cookies are `httpOnly`, `SameSite=Lax`, and `Secure` in production. Keep the site and the API on the same host (`/api` is inside this Next app), so a separate Express service is not required.

## 7. Manual test checklist

- Register a free student, then log out and log in with email.
- Create a premium student, copy the Access ID and password, and log in with that ID.
- Confirm a free student does not see a VIP-only course in the dashboard and gets a lock error on its direct URL.
- Confirm a VIP student, or a student with an active enrollment, can open that course.
- As admin, create a course, add a lesson, upload a thumbnail and a video, and play it while enrolled.
- Confirm a logged-out request to the video URL is rejected.
- Submit a payment as a student and verify it as admin. The package should change. Rejecting a pending payment should not.
- Sign in as superadmin and add an admin. Sign in as that admin and confirm deleting users and adding staff is refused.
- Reset a student password and confirm the old session no longer loads `/api/auth/me`.
