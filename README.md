# ResumeCraft AI

A Next.js and TypeScript resume editor. The root URL opens an editable fictional example. Visit `/home` for the public-facing landing page or choose **My resumes → New resume** to start empty.

## Run locally

Use Node 24 and npm. From the directory containing package.json, run

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No credentials are necessary. The install step copies the matching PDF.js worker into public/. For production, run `npm run build` followed by `npm start`. If port 3000 is occupied, specify `npm start -- --port 3100`. Use HTTPS when accessing a non-localhost host so the browser has access to crypto.randomUUID.

- **Content** edits personal information, a photo and reorderable sections. Drag the dotted handle or use the move buttons. A blank section only appears on the CV when filled in. Undo and redo apply to the current editing session.
- **Templates** has 12 layouts. ATS, Academic and Minimalist omit photos. **Design** adjusts spacing, color, fonts and A4 or Letter sizing. The heading language option replaces standard headings, including any manual changes to them. It leaves custom sections and body text alone. Use the language selector in Career hub or on /home for English, French or Arabic. This translates the main editor and career tools. Some help text, checkout, generated text and the admin area remain in English.
- **AI Tools** uses local writing templates without configuration. The job match check is a local keyword comparison. Writing suggestions always need review and explicit application. Resume strength measures completeness.
- **My resumes** has guest drafts, import, export history, dark mode and optional accounts. Drafts are stored in localStorage and accessible to anyone using the same browser profile. Avoid concurrent edits in multiple tabs. Keep JSON backups, especially before clearing site data or changing hostnames.
- **Download** supports a server-rendered selectable PDF, browser print, simplified editable DOCX and a JSON backup. PDF rendering uses CHROMIUM_PATH, then the Linux system Chromium path, then the bundled Linux Chromium. Use Print on unsupported platforms. PDF downloads send the current draft to the app server for transient processing. For a local PDF, select Print and disable browser headers and footers. Check page breaks and glyph coverage before submitting.
- PDF and DOCX import is local text extraction. The first line may be used as the name. Review the Imported text section, copy the relevant lines to the structured fields and remove the original section. No OCR or layout reconstruction. Use JSON for full fidelity. Accept only trusted files.

## Administrator access

The application tables are in the separate `resumecraft` schema. No legacy project tables are needed. The app uses the project's shared Supabase Auth service. ResumeCraft does not enumerate unrelated Supabase accounts.

1. Open `/admin`. For first-time access, select **First time here? Create an account**, enter the owner email configured during setup, choose a unique password, and follow Supabase's verification email. Return to `/admin` and sign in. If that address already has a verified account, use its existing credentials.
2. Only a confirmed, active account with the designated email can bind the administrator ID. The database checks both that ID and the verified email on every admin request. Do not disable email confirmation. The app does not trust editable profile metadata. No users, passwords, or test sales were provisioned in the project.
3. The existing project's email provider, redirect allowlist and delivery policies still apply. If a confirmation redirects to a different app, return to ResumeCraft and sign in with the password. Supabase default email delivery may be limited to team addresses. Check project SMTP settings and redirect URLs if needed. Use a trusted HTTPS redirect for the deployment. Do not replace another app's site URL.
4. Use `/admin?demo=1` for a sample dashboard. Its changes affect only local sample records. The Database panel can reset those records. Sample users and transactions are fictional.
5. In **Users**, edit display names, manual plan assignments, credits or cloud suspension. A suspension affects ResumeCraft cloud actions only. Login email changes and account-wide bans are outside the app. Stripe-managed plans remain controlled through the billing portal. The console has no access to CV contents.
6. **Plans** changes names, visibility, prices in USD, initial or renewal credits and storage limits for the four tiers. The pricing page loads the public catalog from Supabase and refreshes on focus. New Stripe checkouts use the current price. Existing subscriptions keep their payment terms. **Activity log** shows the latest 200 admin and account events.
7. **Payment methods** adds or configures Stripe, PayPal and manual transfers. The provider label and enable switch are stored in Supabase. Private keys belong in server environment variables. **Transactions** shows payment receipts, status and manual approval controls. The date filter on Overview affects revenue, the graph, new user count and CSV. User totals reflect current accounts. The small-installation console loads one snapshot for client-side charts and pagination.

## Connecting another installation

Copy .env.example to .env.local. The source archive excludes .env.local. Copy the project's URL and publishable key into NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY. These are the only parameters needed for cloud drafts, sign-in, pricing, user controls and the admin console. Rebuild after changes to NEXT_PUBLIC variables. Keep private credentials off the client.

For a separate fresh project, enable Supabase Vault and apply all SQL files in `supabase/migrations` in filename order. Keep the resumecraft schema private and the public Data API enabled. Clients have direct read access only to enabled plan rows. All other access is through restricted RPC functions. The legacy schema in `supabase/legacy` is for reference and regression tests only.

In the project's SQL editor, initialize the owner once. Replace the example with an address you control. Only do this for a fresh installation. The private preview's account is already designated.

```sql
insert into resumecraft.owners(email) values (lower('owner@example.com'));
```

Under **My resumes → Account**, backup and restore are manual. Removing ResumeCraft cloud data leaves the shared Supabase identity, local drafts, audit history and de-identified payment records in place.

## AI providers and plan access

Open **Admin → AI providers** to manage models. In sample mode, try `/admin?demo=1#ai-providers`. The sample dashboard stores only fictional model configurations and disables key entry.

1. Choose **Add provider** and select OpenAI, Anthropic, Google Gemini, Groq, Mistral AI or DeepSeek. Each row is one model. Use the exact model ID your account can access. The suggested IDs are examples.
2. Enter a provider API key in the real admin panel. Select the plans that may use the model and set an integer credit cost between 1 and 1,000. New models default to Pro, Premium and Lifetime. Disabled configurations remain private to admins. Additional models may use the same provider.
3. **Plans** sets the included credits. **Users** adjusts an individual balance. Enabling AI can incur real costs with the chosen provider even while checkout runs in test mode. Set provider spending limits before enabling access. Free-plan AI is optional. Check sign-up abuse controls before granting free credits.
4. Members open **AI Tools** in the editor, choose an eligible model and consent before each generation. Local drafts and job keyword checks stay available at no cost. Review suggestions before applying them.
5. Edit a model to replace its key. An empty key field preserves the current one. Removing a model deletes its Vault entry. Revoke the original provider key separately if needed.

For a new deployment run `supabase functions deploy resumecraft-ai --project-ref YOUR_PROJECT_REF` using the Supabase CLI from this directory. The Edge Function uses the server-provided Supabase environment variables. No provider keys or Supabase service credentials are needed in the Next.js app for AI. The function validates each bearer token with Supabase Auth, including projects using asymmetric signing keys. It denies unverified requests before using the service role.

The database checks membership, subscription expiry, suspension, model version, plan access, credit balance and request frequency when reserving credits. A successful draft finalizes the deduction. Provider failures release the reservation. An interrupted worker's reservation is reconciled on the next job after three minutes. The usage table stores identifiers, time, model, cost and outcome without resume text. The writing request includes the role, section text, selected field and job description. Never include secrets in resume fields.

## Career tools and paid features

- **Career hub** opens the application tracker. Applications, dates and notes stay in the current browser. Share creates an independent read-only copy under /share/ with an unpredictable link. Contact fields and photo are excluded by default. All section text remains visible. Revoke the link to remove access. Publishing a portfolio requires Premium or Lifetime. Private preview URLs still require access to the preview host.
- **AI Tools** has job targeting for summaries, skills, projects and experience, seven translation languages, LinkedIn drafts, a cover-letter writer and interview practice. Structured results require confirmation before they change the draft. Full-resume tools have a 12,000-character payload limit. The job-match report runs locally and is a heuristic. AI cover letters require paid access and interview practice requires Premium or Lifetime. A backup model runs only if selected, allowed, and the first reservation has been refunded.
- **AI costs** tracks successful generations, credits and refunds. Enter estimated average USD per completed draft for each provider. Pricing applies to subsequent generations. Contribution is gross receipts minus estimated AI spend and affiliate commissions. It excludes other costs. Configure fallback on this screen.
- **Offers** sets optional card-free Premium trials and Stripe first-invoice coupon codes. Trial access expires automatically. **Affiliates** controls first-payment referral credits and commission percentages. Members share and claim codes under Rewards. Verify referrals, arrange payments outside the app, then mark them paid. No external payouts are initiated.
- **Branding** accepts a short display name, accent and small PNG or JPEG. **Blog** publishes plain-text articles with SEO descriptions. Configure an HTTPS APP_URL for sitemap.xml. **Support** lets members see admin replies in Career hub. **Campaigns** requires opt-in under Support. Set RESEND_API_KEY, CAMPAIGN_FROM (a verified sender), APP_URL and the server Supabase secret to enable manually confirmed batches of up to 25 recipients. Test with a controlled audience before launch. Review provider logs on delivery errors. Only accepted deliveries are recorded.
- Enable Google in Supabase Auth with your Google OAuth credentials, add the Supabase callback to Google and allow your app's /?account and /admin redirects in Supabase. The sign-in form checks whether Google is enabled. Preserve existing settings used by other apps.
- Serve over HTTPS to install the web app from Chrome or Add to Home Screen in Safari. The offline fallback stores only a connection notice and logo. Loading the editor requires connectivity.

### Upgrading from the AI providers release

Apply only the outstanding migration in supabase/migrations ending in _career_suite.sql to the intended project, then deploy the updated resumecraft-ai function. Check all four plans via /api/catalog. Keep the schema private. The migration changes the original $4.99 unlimited Pro default to $9.99 for 10 cloud resumes, adds Premium at $19.99 and retains Lifetime. A new annual subscription charges ten monthly prices and grants 12 months of credits up front. Trial days default to zero. Test migration scripts on isolated PostgreSQL with npm run test:db.

## Test payments

- Set RESUMECRAFT_BANK_TEST=true to allow simulated manual transfer requests without gating PDF or DOCX exports. This switch is on in the private preview. Add a bank transfer method in the dashboard with test instructions. The customer requests a simulated Lifetime payment in Account. Approve or decline it under Transactions. Never enter real bank credentials.
- Provider tests require NEXT_PUBLIC_BILLING_TEST=true, APP_URL matching the app origin without a trailing slash, and SUPABASE_SECRET_KEY on the server. This privileged key has project-wide access and is never included in the archive. Test mode gates premium PDF templates and Word downloads on the server. Browser printing remains available. Enable the desired provider under Payment methods as well.
- For PayPal, use PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET from a sandbox REST app. The API creates a one-time USD Lifetime order and checks the buyer, price and completed capture before granting access. In test mode the API uses api-m.sandbox.paypal.com. Keep the same browser session through the return to the app.
- For Stripe, set STRIPE_SECRET_KEY to an sk_test_ key and STRIPE_WEBHOOK_SECRET to the test endpoint secret. Configure the customer portal and optional STRIPE_CREDITS_PRICE for a pack of 100 credits. Send signed checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid and customer.subscription.deleted events to /api/webhook. Use the installed SDK's API version. Dynamic prices come from the plan settings. The private preview is not a public webhook endpoint.
- Set NEXT_PUBLIC_CONTACT_EMAIL for the landing page contact link.

## Live checkout configuration

Keep NEXT_PUBLIC_BILLING_LIVE=false during setup. For live processing use a clean production billing database, a public HTTPS APP_URL, production Stripe and PayPal credentials, the matching signed webhook endpoint and live Stripe price ID for credit packs. Set NEXT_PUBLIC_BILLING_TEST=false, RESUMECRAFT_BANK_TEST=false and NEXT_PUBLIC_BILLING_LIVE=true, then rebuild. Never mix test customer IDs and live ones. Enable each desired method explicitly. Stripe supports subscriptions and one-time purchases. PayPal and bank transfers support Lifetime. Verify manual transfers independently before approval. No live billing credentials are shipped. Handle disputes, chargebacks and refunds with your provider and reconcile entitlements manually. Validate the flows in a sandbox before accepting real money.

## Verification and hosting

Run `npm run test:db` for isolated PostgreSQL tests with mock Supabase roles. With the app running, use `npm test`, `npm run test:responsive`, `npm run test:admin` `npm run test:ai` and `npm run test:studio`. The AI tests use simulated provider responses. The authenticated editor check needs the Supabase public configuration and uses an isolated test session. Set URL to override localhost:3000. The browser tests use Chromium, unzip and Poppler tools, with screenshots saved in ../scratch. Admin browser tests use fictional sample data and the read-only plan catalog. No payment provider is contacted.

For Vercel, use this directory as a Next.js project with Node 24, npm ci and npm run build. Validate PDF bundle limits and Chromium in a separate preview first. On the Cloud computer use Node's --use-env-proxy flag for outbound Supabase requests. A normal Linux Node server with Chromium installed is also supported.

This is a private test release. Live billing is disabled. Verify real email delivery and sandbox checkout end to end before launch. Review refunds, dispute and cancellation handling, webhook recovery, rate limits, data retention and legal policies before accepting money.
