# Nava Disha Subscriber Registration (Local Windows Build)

A local Node.js website for the ₹100 annual e-paper subscription. It includes subscriber/address/referral fields, a local registration store, optional Google Sheets sync, Razorpay server-side order creation and verification, webhook verification, and admin approval.

**No Razorpay account or keys are assumed to exist.** In its initial configuration the app runs in registration-only mode. It does not fabricate a payment, show a fake success, or activate a subscriber.

## Requirements

- Windows 10/11
- Node.js 20+ (Node 24 is fine)
- Internet access when installing npm packages
- Optional Google Cloud service account for Sheets sync
- Razorpay account and API keys before enabling real checkout

## Run locally

1. Extract this ZIP to a folder such as `C:\NavaDishaRegistration`.
2. Open that folder in Windows CMD or VS Code terminal.
3. Run:

   ```cmd
   npm install
   copy .env.example .env
   notepad .env
   ```

4. In `.env`, set `ADMIN_PASSWORD` to a unique password at least 12 characters long. Leave Razorpay variables blank until you create and activate your Razorpay account.
5. Start the server:

   ```cmd
   npm start
   ```

6. Open `http://localhost:3000` in your browser. Admin approval page: `http://localhost:3000/admin`. Health check: `http://localhost:3000/health`.

Registrations are saved locally in `data\registrations.json`. Keep this file private and backed up. It is excluded from Git by `.gitignore`.

On Vercel, the app uses the function's temporary directory because the deployed project files are read-only. That storage is ephemeral and can be cleared when an instance restarts; do not use it as the durable registration store. Configure persistent storage before accepting live registrations.

## Connect the existing tracking spreadsheet

The configured tracking spreadsheet ID is already in `.env.example`:

`1gRSouCQqy1Ndjd_2dDqDXi5fqL_5-afm6boWSh6NIFg`

The Google Sheet tab defaults to `Registrations`. **Before first use, set `TRACKING_SHEET_TAB` to the exact existing tab name** in the tracking spreadsheet. The server adds missing headers to row 1 without deleting existing headers or records, then appends/updates registration rows by Registration ID.

To enable Google Sheets sync:

1. In Google Cloud Console, create/select a project and enable the Google Sheets API.
2. Create a service account and download its JSON key file.
3. Put the file in the project folder as `service-account.json` (this file is ignored by Git).
4. Share the tracking spreadsheet with the service account's email address as **Editor**.
5. Set `GOOGLE_APPLICATION_CREDENTIALS=./service-account.json` and `TRACKING_SHEET_TAB=the exact tab name` in `.env`.
6. Restart the server.

Do not share the service-account JSON or commit it. This app is configured to touch only the separate registration/tracking spreadsheet ID above. It does not write to the existing subscriber master.

If Sheets is not configured, the app still saves registrations locally; review the server console for sync errors.

## Enable Razorpay when your account is ready

1. Create and complete setup/activation for a Razorpay merchant account.
2. Generate API keys in the Razorpay Dashboard. Start with Test Mode.
3. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env`, then restart the server.
4. Configure a webhook in the Razorpay Dashboard to the public HTTPS URL `https://YOUR-DOMAIN/api/razorpay/webhook`, with at least `payment.captured` and `payment.failed` events. Set the same webhook secret in `RAZORPAY_WEBHOOK_SECRET`.
5. Test with Razorpay Test Mode first. Never put secrets in frontend code or send them in chat.
6. For local webhook testing, localhost is not publicly reachable; use a secure HTTPS tunnel or deploy the backend before configuring the webhook.
7. Switch to live keys only after end-to-end testing and account activation.

The amount is enforced on the server as ₹100 = 10,000 paise, currency INR. The backend creates orders, verifies the Checkout HMAC signature, fetches the payment from Razorpay, checks order/amount/currency, and requires captured payment before marking it Paid/Verified. The webhook independently validates the signature using the raw request body.

## Admin approval

Open `/admin`, enter the password configured as `ADMIN_PASSWORD`, and load registrations. Approval is blocked unless the backend has marked payment as Paid and Verified. Approval sets a 365-day subscription period and marks the local record Active.

This is a local starter, not yet hardened for public production use. Before public deployment, add secure admin authentication and persistent sessions, HTTPS, backups, operational monitoring, and privacy/retention policies. Do not expose the local server directly to the internet.

## Important project boundaries

- Annual plan only: ₹100 for 12 months.
- No UTR or payment screenshot fields.
- No automatic WhatsApp sends.
- No automatic modification of the subscriber master.
- No modification or execution of existing production n8n workflows.
- A subscriber is not activated just because they submitted the form.


## Reporter directory dropdown
The registration form includes a reporter region/district dropdown populated from the supplied Nava Disha contact directory PDF. Selecting a region filters reporter choices; choosing a reporter fills the referral contact number and includes the reporter location in the registration tracking row. The source PDF does not provide separate reporter IDs, so the reporter ID field remains editable and blank unless the operator supplies an actual ID. Crossed-out, unclear, overwritten, and uncertain contacts were excluded from the selectable directory. Verify the directory against the original contact sheets before public launch.
