# appledger.in - A. Rahman (Md Atiqur Rahman)

Solo freelance portfolio built with zero runtime dependencies, self-hosted typography (`Instrument Serif`, `Manrope`), HTTP `206` range-streamed motion reels, and Vercel serverless API routes (`/api/health`, `/api/contact`).

## Local Preview

```bash
npm start
# Serves at http://127.0.0.1:3000
```

## Vercel Deployment & Contact Form Delivery

`vercel.json` configures static output (`public/`) with Node.js serverless API routes (`api/*.js`), strict security headers (CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy`, COOP/CORP), and immutable asset caching.

Set these optional environment variables in Vercel Project Settings to deliver contact inquiries straight to your inbox:

| Variable | Purpose | Default |
|---|---|---|
| `RESEND_API_KEY` | Resend API key for owner alert + client auto-reply | _(disabled locally)_ |
| `RESEND_FROM_EMAIL` | Verified sender address in Resend | `A. Rahman <support@appledger.in>` |
| `CONTACT_TO_EMAIL` | Primary recipient for project briefs | `shaikhatique693@gmail.com` |
| `SITE_SUPPORT_EMAIL` | Optional secondary recipient address | _(none)_ |
| `INQUIRY_WEBHOOK_URL` | Optional HTTPS webhook fallback when Resend is unset | _(none)_ |

When email env vars are unset, `/api/contact` still validates, rate-limits, and returns an inquiry reference ID, while the UI offers one-click prefilled WhatsApp (`+91 87997 83853`) and email (`mailto:`) links so no brief is lost.
