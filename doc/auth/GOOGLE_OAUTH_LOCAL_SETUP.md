# Google OAuth 2.0 & OIDC Local Development Setup Guide

This guide explains how to configure a local Google Cloud OAuth 2.0 Web Application client for EventFlow V3 development (`http://localhost:3000` web frontend and `http://localhost:4000` Express API).

> **Important:** EventFlow cannot create or modify your Google Cloud project automatically. A developer with Google Cloud Console access must perform these steps manually and place the resulting credentials into the local ignored `.env` file. Never commit real credentials or client secrets to Git.

---

## 1. Local Endpoint & Origin Contract

| Setting | Value |
| :--- | :--- |
| **Web Application Origin** | `http://localhost:3000` |
| **API Base URL** | `http://localhost:4000` |
| **Authorized JavaScript Origin** | `http://localhost:3000` (and optionally `http://localhost:4000`) |
| **Authorized Redirect URI** | `http://localhost:4000/api/v1/auth/google/callback` |
| **Requested OIDC Scopes** | `openid`, `email`, `profile` |

---

## 2. Step-by-Step Google Cloud Console Setup

1. **Open Google Cloud Console:**  
   Navigate to [Google Cloud Console](https://console.cloud.google.com/) and sign in with your Google developer account.
2. **Select or Create a Development Project:**  
   Use the top project selector to choose an existing local dev project or click **New Project** (e.g., `eventflow-v3-local-dev`).
3. **Open Google Auth Platform (OAuth Consent Screen):**  
   In the left navigation menu, go to **Google Auth Platform** (or **APIs & Services → OAuth consent screen**).
4. **Configure Branding & Support Email:**  
   - **App name:** `EventFlow V3 (Local Dev)`  
   - **User support email:** Your developer support email address  
   - **Developer contact information:** Your email address
5. **Select Intended Audience:**  
   - Choose **External** for general local testing (including personal `@gmail.com` and institutional accounts), or **Internal** if testing exclusively inside a single Google Workspace organization.
   - While the External app is in **Testing** publishing status, add your test user Google email addresses under **Audience → Test users** so Google permits sign-in during development.
6. **Verify Scopes (Least Privilege):**  
   EventFlow only requests `openid`, `email`, and `profile` (no Gmail, Calendar, Drive, Contacts, or Workspace admin scopes).
7. **Create a Web Application OAuth Client:**  
   Go to **Google Auth Platform → Clients** (or **APIs & Services → Credentials → Create Credentials → OAuth client ID**):
   - **Application type:** `Web application`
   - **Name:** `EventFlow Local Web Client`
   - **Authorized JavaScript origins:**  
     `http://localhost:3000`
   - **Authorized redirect URIs:**  
     `http://localhost:4000/api/v1/auth/google/callback`
8. **Obtain Client ID and Client Secret:**  
   After creation, copy the generated **Client ID** and **Client secret**. Keep the Client Secret strictly on the backend server.

---

## 3. Configure Local Environment (`.env`)

Open the repository-root `.env` file (git-ignored) and set the following variables using your real values from Step 8:

```dotenv
GOOGLE_OAUTH_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_OAUTH_CLIENT_SECRET="your-client-secret"
GOOGLE_OAUTH_REDIRECT_URI="http://localhost:4000/api/v1/auth/google/callback"

WEB_APP_URL="http://localhost:3000"
API_BASE_URL="http://localhost:4000"

# Optional policy controls
AUTH_ALLOW_PUBLIC_REGISTRATION="true"
GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS=""
```

- Set `AUTH_ALLOW_PUBLIC_REGISTRATION="false"` if only pre-existing users or invited recipients (`UserInvitation`) should be permitted to provision accounts via Google.
- Set `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS="iitb.ac.in"` (comma-separated) if you wish to restrict Google sign-in to specific Google Workspace `hd` domains. Leave empty to allow personal Gmail and general accounts.

---

## 4. Restart Local Application & Test Real Browser Sign-In

1. Restart both the Express API and Next.js web servers so the updated `.env` is loaded:
   ```bash
   pnpm dev
   ```
2. Open `http://localhost:3000/login`.
3. Verify the **Continue with Google** button is enabled and clickable.
4. Click **Continue with Google**, select your permitted test Google account, and approve sign-in.
5. Verify redirection back into EventFlow (`/dashboard`, `/select-university`, `/onboarding`, or `/login?googleAction=link_required` if an unlinked EventFlow account already uses that email).

---

## 5. Diagnosing Common Local Configuration Errors

| Symptom / Error | Likely Cause | Resolution |
| :--- | :--- | :--- |
| **Google button disabled with setup notice** | `GOOGLE_OAUTH_CLIENT_ID` or `GOOGLE_OAUTH_CLIENT_SECRET` is missing/empty in `.env`. | Populate both keys in `.env` and restart `@eventflow/api`. |
| **`Error 400: redirect_uri_mismatch`** | Redirect URI in Google Cloud Console does not match `GOOGLE_OAUTH_REDIRECT_URI` character-for-character. | Ensure Google Cloud Console has exact `http://localhost:4000/api/v1/auth/google/callback` (no trailing slash). |
| **`Error 403: access_denied` (App not verified / test user)** | OAuth consent screen is in Testing mode and your Google email is not in **Test users**. | Add your test email under **Google Auth Platform → Audience → Test users**. |
| **Account-linking verification prompt appears** | An EventFlow user with that email already exists without a linked Google identity. | Enter your existing EventFlow password (or OTP) and check the explicit consent box to link safely. |
| **Domain rejected (`GOOGLE_DOMAIN_NOT_ALLOWED`)** | `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS` excludes the signed-in Google account's `hd` claim. | Clear `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS` for general testing or add the target domain. |
