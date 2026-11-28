# 10 — Exact Google OAuth 2.0 Configuration Guide

## 1. Local Configuration Contract (Derived From Repository)

```text
LOCAL CONFIGURATION

Actual frontend origin:
http://localhost:3000

Actual backend origin:
http://localhost:4000

Actual Google callback URI:
http://localhost:4000/api/v1/auth/google/callback
```
*(Or `http://localhost:3000/api/v1/auth/google/callback` if using Next.js same-origin rewrite locally; the repository `.env` & `doc/auth/GOOGLE_OAUTH_LOCAL_SETUP.md` configure `http://localhost:4000/api/v1/auth/google/callback` directly with `WEB_APP_URL=http://localhost:3000` and `API_BASE_URL=http://localhost:4000`.)*

---

## 2. Hosted Configuration Contract (Vercel Same-Origin Cookie Architecture)

Because `session_token`, `ef_oauth_tx`, and `ef_google_link` are `HttpOnly; SameSite=Lax; Secure` cookies, browser requests MUST hit a single first-party origin (`https://<your-vercel-app>.vercel.app`), with Vercel Next.js rewrites forwarding `/api/*` server-side to Render (`API_URL=https://<your-render-api>.onrender.com`). Setting the OAuth redirect URI on the Vercel origin guarantees `ef_oauth_tx` and `session_token` are both issued on the first-party `.vercel.app` domain (preserving Chrome, Safari ITP, and Private Browsing compatibility).

```text
HOSTED CONFIGURATION

Actual frontend HTTPS origin:
https://<assigned-vercel-domain>.vercel.app

Actual backend HTTPS origin:
https://<assigned-render-domain>.onrender.com

Authorized JavaScript origins:
https://<assigned-vercel-domain>.vercel.app

Authorized redirect URIs:
https://<assigned-vercel-domain>.vercel.app/api/v1/auth/google/callback

Actual client ID variable:
GOOGLE_OAUTH_CLIENT_ID

Actual client secret variable:
GOOGLE_OAUTH_CLIENT_SECRET

Actual callback variable:
GOOGLE_OAUTH_REDIRECT_URI
```

---

## 3. Google Cloud Console Setup Checklist

### Branding
- **Application name:** `EventFlow`
- **User support email:** Project owner support email
- **Developer contact information:** Project owner email
- **Application home page:** `https://<assigned-vercel-domain>.vercel.app/`
- **Application privacy policy link:** `https://<assigned-vercel-domain>.vercel.app/privacy`
- **Application terms of service link:** `https://<assigned-vercel-domain>.vercel.app/terms`
- **Authorized domains:** Only needed when custom domain is added; note `.vercel.app` is a shared platform domain so keep consent screen in **Testing** status for academic demo unless using an owned custom domain.

### Audience (`External` vs `Internal`)
- Choose **External** (EventFlow serves multiple unrelated universities and student accounts).
- **Publishing status — Important Clarification:** Keep status as **Testing** for academic demonstration and explicitly list all evaluator/presenter Google email addresses under **Audience -> Test users** (up to 100 test users). Switching an **External** app to **In Production** without owning the domain & passing Google OAuth brand verification displays an "unverified app" warning or blocks external users.

### Data Access (Minimum Scopes)
Select ONLY:
```text
openid
email
profile
```

### Separate OAuth Web Clients
Create **two separate `Web application` clients** in Google Cloud Console:
1. `EventFlow Local Dev`: origin `http://localhost:3000`, redirect `http://localhost:4000/api/v1/auth/google/callback` -> local `.env` ONLY.
2. `EventFlow Hosted Demo`: origin `https://<assigned-vercel-domain>.vercel.app`, redirect `https://<assigned-vercel-domain>.vercel.app/api/v1/auth/google/callback` -> Render Dashboard ONLY.

Never use wildcard `*` in redirect URIs or authorized origins.
