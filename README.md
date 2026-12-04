# Slesh Music Worldwide

Website for Slesh Music Worldwide (SMW), a record label and entertainment company: artists, music, videos, news, services, a merch shop and contact forms. Built with SvelteKit (Svelte 5). All content is edited in a content manager at `/admin` ([Sveltia CMS](https://github.com/sveltia/sveltia-cms)), which saves changes to this repository.

## Getting started

Requires Node.js 22.12 or newer.

```sh
npm install
cp .env.example .env   # then fill in the values (see below)
npm run dev            # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build |
| `npm run preview` | Serve the production build locally |
| `npm run check` | Type-check Svelte and TypeScript |

The site starts without any settings in `.env`; the contact form, Shop sign-up and `/admin` explain what is missing until they are configured.

## Settings (`.env`)

Server-only settings, declared in `src/env.ts`. Set the same values in the hosting provider's environment variables, then redeploy.

| Variable | Used for |
| --- | --- |
| `RESEND_API_KEY` | Sending e-mail through [Resend](https://resend.com) (contact form, auto-reply, sign-up notices) |
| `CONTACT_TO_EMAIL` | Inbox that receives contact-form messages and Shop sign-up notices |
| `CONTACT_FROM_EMAIL` | Sender, e.g. `SMW Website <website@yourdomain.com>`. Needs a domain verified in Resend. Until it is set, Resend's test sender is used (it only delivers to the Resend account owner) and the visitor auto-reply is not sent |
| `RESEND_SEGMENT_ID` | Resend segment that collects Shop "Get notified" sign-ups (Resend → Audience → Segments; any name, e.g. "LOVE WORLD launch") |
| `ADMIN_HOST` | The admin's own subdomain, e.g. `admin.sleshmusicworldwide.com` (a Netlify domain alias). When set, the admin works only there: pages under `/admin` on the main domain move to it and everything else under `/admin` gets a 404. Set it only once the subdomain's HTTPS works |
| `ADMIN_SETUP_CODE` | One-time code for creating the first admin at `/admin/setup`. Changing it signs everyone out (passkeys keep working) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | [Upstash Redis](https://console.upstash.com) database holding the admin team and passkey public keys. Required on Netlify; locally, `.data/admin-team.json` is used when they are empty |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` | GitHub App the content manager saves through (see below) |

## Project layout

```
src/
  content/            All site content as JSON, edited in the CMS (one file per item)
    news/ releases/ videos/ merch/ artists/ team/ services/   collections
    pages/            text for each page (home, about, shop, …)
    settings/         site-wide settings (logo, phones, socials, menu, forms, e-mails)
  lib/
    content.ts        Loads the JSON into typed data for the pages; live-preview support
    components/       Shared UI (header, footer, cards, e-mail form, …)
    server/
      cms/config.yml  Content manager configuration: sections, fields, labels and hints
      email-templates.ts  Contact enquiry and auto-reply e-mails
      admin-session.ts, github-app.ts   /admin sign-in and GitHub access
  routes/             Pages, the /api endpoints and /admin
static/
  images/             Site images; CMS uploads go to images/uploads/
  admin/framing-field.js   "Photo framing" control for the CMS
```

## Content manager (`/admin`)

- **Address.** On `admin.<domain>` the admin pages sit at the top (`/insights`, `/team`, `/cms`…): `src/hooks.ts` maps them onto the `/admin` routes, and `src/lib/admin-host.ts` writes links for the address in use. Elsewhere (localhost, the main domain until `ADMIN_HOST` is set) they stay under `/admin`. Passkeys belong to the main domain, so one passkey works on both.
- **Sign-in.** Editors sign in at `/admin` with their email by default: they get a one-time link (sent with Resend, valid 15 minutes, used once). On devices that can hold one, a passkey (face, fingerprint or device PIN) is the other option. Email covers computers that can't hold a passkey. Email sign-in needs `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` on a verified domain; without them `/admin` offers passkeys only. Sessions last 12 hours (signed, httpOnly cookie). The first owner is created at `/admin/setup` with `ADMIN_SETUP_CODE`; the owner invites others from `/admin/team`. Only email addresses and passkey *public* keys are stored, in Upstash Redis. `/admin/logout` signs out.
- **Saving.** Sveltia talks to GitHub through `/admin/github`, which checks the session and adds a short-lived key from the GitHub App. Every save is a commit to `main` (by `smw-content-manager[bot]`), and the host rebuilds the site. The GitHub App needs the repository permission *Contents: Read and write* and must be installed on this repo only.
- **Activity.** `/admin/activity` is a timeline of every CMS save, one line per item: who, when, added/updated/deleted, and on click the fields that changed (before → after for short text, labels from the CMS config), pictures, and links to the item in the CMS and on the site. The GitHub proxy records each successful commit, reading the previous version of each file from GitHub to compare (Upstash Redis on the live site, newest 1,000 lines; `.data/admin-activity.json` locally), and adds an `Edited-by:` line to the commit message.
- **The CMS is the source of truth.** Every visible piece of content (text, links, images, phone numbers, socials, buttons) comes from `src/content/` and is editable in the CMS. Don't hard-code content in components; add a field to `config.yml` and read it in `content.ts`.
- **Layout.** The sidebar is ordered everyday → occasional → setup. Long forms are grouped into collapsible sections (`widget: object`). `content.ts` lifts one level of these sections to the top, so the site reads each field by its own name. Field names must stay unique within a file.
- **Live preview.** The preview panel shows the real page with the unsaved draft, as you type. It frames `/admin/preview/<key>`; `applyPreview()` in `content.ts` swaps the draft into the content and the page is drawn again. The preview scrolls to the part you just changed and follows the CMS's light/dark setting. The auto-reply e-mail previews through the real template.
- **Photo framing.** Image fields have a "Photo framing" control (`widget: framing`): tap or drag on the photo to choose the part that stays in view, and zoom with the slider. It is saved as `"zoom x y"` (e.g. `"150 40 20"`); the uploaded file is never changed. Framed images must sit in a box with `overflow: hidden`.
- **Strict settings.** This Sveltia version (0.273.1) rejects unknown keys in `config.yml`. Check new options against its schema before adding them.

### Adding a new collection or page file

1. Add it to `src/lib/server/cms/config.yml`.
2. Load it in `src/lib/content.ts` with `itemList()` (collections) or `fileContent()` (page/settings files), using the CMS name as the key (`"news"`, `"pages/home"`).
3. For the live preview: add the key to `src/routes/admin/preview/[...key]/views.ts`, map it to a page in that folder's `+page.svelte`, and add the name to `names` in the preview script in `src/routes/admin/+server.ts`.

## E-mail

- **Contact form** (`/api/contact`): sends the enquiry to `CONTACT_TO_EMAIL` and, once `CONTACT_FROM_EMAIL` uses a verified domain, an auto-reply to the visitor. The subjects and the auto-reply wording are edited in Site settings.
- **Shop "Get notified"** (`/api/notify`): adds the address as a contact in the `RESEND_SEGMENT_ID` segment and e-mails `CONTACT_TO_EMAIL` about each new sign-up. At launch, send a Broadcast to that segment from Resend, which adds the unsubscribe link.
- **Previewing e-mails locally:** `/email-preview/enquiry` and `/email-preview/reply` (development server only).

Both forms use a hidden honeypot field against spam bots.

## Shop

While the CMS **Merch** collection is empty, `/shop` shows the LOVE WORLD "coming soon" banner with the sign-up form. Once products are added, it shows a product grid. Each product is *For sale*, *Coming soon* or *Sold out*. "Buy now" opens a WhatsApp chat to the number set on the Shop page, with the product and price already typed, unless the product has its own buy link. The coming-soon banner can also be shown under the products to tease the next drop.

## Deploying

The project uses `@sveltejs/adapter-auto`, which picks the right adapter on common hosts (Vercel, Netlify, Cloudflare). Set the environment variables above on the host, and redeploy after changing them. Pushes to `main`, including CMS saves, trigger a rebuild.

After a deploy that changes the CMS, reload any open `/admin` tab so it uses the new configuration.
