require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const { google } = require("googleapis");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "nava-disha-data")
  : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "registrations.json");
const PRICE_PAISE = 10000;
const CURRENCY = "INR";
const TRACKING_HEADERS = [
  "Timestamp", "Registration ID", "Full Name", "WhatsApp Mobile Number",
  "Alternate Mobile Number", "House / Flat Number", "Street / Road",
  "Area / Locality / Village", "Mandal / Municipality", "District", "State",
  "PIN Code", "Preferred Language", "Preferred Delivery Time", "Subscription Plan",
  "Subscription Amount", "Referral Source", "Referred By", "Reporter Region / District", "Reporter / Agent Name",
  "Reporter Location", "Reporter / Agent ID", "Referral Contact Number", "WhatsApp Consent",
  "Registration Status", "Payment Status", "Razorpay Order ID", "Razorpay Payment ID",
  "Payment Verification Status", "Payment Verified At", "Payment Verified By",
  "Admin Approval Status", "Subscription Start Date", "Subscription Expiry Date",
  "Subscriber Activation Status", "Admin Notes"
];

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", { mode: 0o600 });

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.static(path.join(ROOT, "public"), { extensions: ["html"] }));

function readAll() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
  catch { return []; }
}
function writeAll(rows) {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(rows, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DATA_FILE);
}
function updateLocal(registrationId, patch) {
  const rows = readAll();
  const i = rows.findIndex(r => r.registrationId === registrationId);
  if (i < 0) return null;
  rows[i] = { ...rows[i], ...patch, updatedAt: new Date().toISOString() };
  writeAll(rows);
  return rows[i];
}
function publicRegistration(r) {
  const { adminNotes, ...safe } = r;
  return safe;
}
function clean(v, max = 200) {
  return String(v ?? "").trim().slice(0, max);
}
function validPhone(v) {
  const digits = String(v || "").replace(/[^\d]/g, "");
  return digits.length >= 10 && digits.length <= 15;
}
function validateRegistration(body) {
  const required = [
    "fullName", "phone", "street", "area", "district", "state", "pinCode",
    "language", "deliveryTime", "referralSource"
  ];
  for (const key of required) {
    if (!clean(body[key])) return `${key} is required.`;
  }
  if (!validPhone(body.phone)) return "Enter a valid WhatsApp mobile number including country code where applicable.";
  if (!/^\d{6}$/.test(clean(body.pinCode))) return "PIN code must contain six digits.";
  if (!["Telugu", "English"].includes(body.language)) return "Choose a valid language.";
  if (!["06:00", "08:00"].includes(body.deliveryTime)) return "Choose a valid delivery time.";
  if (body.consent !== true) return "WhatsApp consent is required.";
  const allowedSources = ["Reporter / Field Agent", "Friend / Family", "WhatsApp", "Social Media", "Newspaper Advertisement", "Other"];
  if (!allowedSources.includes(body.referralSource)) return "Choose a valid referral source.";
  return null;
}

async function sheetsClient() {
  if (!process.env.TRACKING_SPREADSHEET_ID || !process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
  const auth = new google.auth.GoogleAuth({
    keyFile: path.resolve(ROOT, process.env.GOOGLE_APPLICATION_CREDENTIALS),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
  });
  return google.sheets({ version: "v4", auth });
}
function sheetTab() {
  const tab = (process.env.TRACKING_SHEET_TAB || "Registrations").replace(/'/g, "''");
  return `'${tab}'`;
}
async function ensureSheetHeaders(sheets) {
  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const range = `${sheetTab()}!1:1`;
  const result = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  const existing = (result.data.values && result.data.values[0]) || [];
  const headers = existing.slice();
  for (const h of TRACKING_HEADERS) if (!headers.includes(h)) headers.push(h);
  if (headers.length !== existing.length || headers.some((h, i) => h !== existing[i])) {
    await sheets.spreadsheets.values.update({
      spreadsheetId, range, valueInputOption: "RAW",
      requestBody: { values: [headers] }
    });
  }
  return headers;
}
function sheetRow(reg, headers) {
  const amount = PRICE_PAISE / 100;
  const map = {
    "Timestamp": reg.createdAt,
    "Registration ID": reg.registrationId,
    "Full Name": reg.fullName,
    "WhatsApp Mobile Number": reg.phone,
    "Alternate Mobile Number": reg.alternatePhone || "",
    "House / Flat Number": reg.houseNumber || "",
    "Street / Road": reg.street,
    "Area / Locality / Village": reg.area,
    "Mandal / Municipality": reg.mandal || "",
    "District": reg.district,
    "State": reg.state,
    "PIN Code": reg.pinCode,
    "Preferred Language": reg.language,
    "Preferred Delivery Time": reg.deliveryTime === "06:00" ? "6:00 AM IST" : "8:00 AM IST",
    "Subscription Plan": `Annual Subscription — ₹${amount} (12 months)`,
    "Subscription Amount": amount,
    "Referral Source": reg.referralSource,
    "Referred By": reg.referredBy || "",
    "Reporter Region / District": reg.reporterRegion || "",
    "Reporter / Agent Name": reg.reporterName || "",
    "Reporter Location": reg.reporterLocation || "",
    "Reporter / Agent ID": reg.reporterId || "",
    "Referral Contact Number": reg.referralPhone || "",
    "WhatsApp Consent": reg.consent ? "Yes" : "No",
    "Registration Status": reg.registrationStatus,
    "Payment Status": reg.paymentStatus,
    "Razorpay Order ID": reg.razorpayOrderId || "",
    "Razorpay Payment ID": reg.razorpayPaymentId || "",
    "Payment Verification Status": reg.paymentVerificationStatus,
    "Payment Verified At": reg.paymentVerifiedAt || "",
    "Payment Verified By": reg.paymentVerifiedBy || "",
    "Admin Approval Status": reg.adminApprovalStatus,
    "Subscription Start Date": reg.subscriptionStartDate || "",
    "Subscription Expiry Date": reg.subscriptionExpiryDate || "",
    "Subscriber Activation Status": reg.activationStatus,
    "Admin Notes": reg.adminNotes || ""
  };
  return headers.map(h => map[h] === undefined ? "" : map[h]);
}
async function syncToSheet(reg, appendIfMissing = false) {
  let sheets;
  try { sheets = await sheetsClient(); } catch (e) {
    console.error("Google Sheets auth error:", e.message);
    return false;
  }
  if (!sheets) return false;
  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const headers = await ensureSheetHeaders(sheets);
  const valuesResult = await sheets.spreadsheets.values.get({
    spreadsheetId, range: `${sheetTab()}!A:A`
  });
  const ids = (valuesResult.data.values || []).map(r => r[0]);
  const idCol = headers.indexOf("Registration ID");
  let rowIndex = -1;
  if (idCol >= 0) {
    const colLetter = columnLetter(idCol + 1);
    const idResult = await sheets.spreadsheets.values.get({
      spreadsheetId, range: `${sheetTab()}!${colLetter}:${colLetter}`
    });
    const idValues = idResult.data.values || [];
    rowIndex = idValues.findIndex((row, i) => i > 0 && row[0] === reg.registrationId);
  }
  const row = sheetRow(reg, headers);
  if (rowIndex >= 1) {
    await sheets.spreadsheets.values.update({
      spreadsheetId, range: `${sheetTab()}!A${rowIndex + 1}`,
      valueInputOption: "USER_ENTERED", requestBody: { values: [row] }
    });
    return true;
  }
  if (appendIfMissing || !ids.includes(reg.registrationId)) {
    await sheets.spreadsheets.values.append({
      spreadsheetId, range: `${sheetTab()}!A:ZZ`, valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS", requestBody: { values: [row] }
    });
    return true;
  }
  return false;
}
function columnLetter(n) {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function razorpayReady() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}
function razorpayClient() {
  if (!razorpayReady()) return null;
  return new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
}
function signatureMatches(orderId, paymentId, signature) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest();
  let supplied;
  try { supplied = Buffer.from(signature, "hex"); } catch { return false; }
  return supplied.length === expected.length && crypto.timingSafeEqual(expected, supplied);
}
async function verifyAndRecordPayment(registrationId, orderId, paymentId, signature, source = "checkout") {
  const rows = readAll();
  const reg = rows.find(r => r.registrationId === registrationId);
  if (!reg) throw new Error("Registration not found.");
  if (reg.razorpayOrderId !== orderId) throw new Error("Order does not match this registration.");
  if (!signatureMatches(orderId, paymentId, signature)) throw new Error("Payment signature verification failed.");

  const rz = razorpayClient();
  if (!rz) throw new Error("Razorpay is not configured.");
  let payment = await rz.payments.fetch(paymentId);
  if (payment.order_id !== orderId || payment.amount !== PRICE_PAISE || payment.currency !== CURRENCY) {
    throw new Error("Payment order, amount or currency does not match.");
  }
  if (payment.status === "authorized") {
    payment = await rz.payments.capture(paymentId, PRICE_PAISE, CURRENCY);
  }
  if (payment.status !== "captured") throw new Error("Payment is not captured yet. Do not treat it as paid.");
  const updated = updateLocal(registrationId, {
    razorpayPaymentId: paymentId,
    paymentStatus: "Paid",
    paymentVerificationStatus: "Verified",
    paymentVerifiedAt: new Date().toISOString(),
    paymentVerifiedBy: source,
    registrationStatus: "Complete"
  });
  try { await syncToSheet(updated); } catch (e) { console.error("Sheet payment update failed:", e.message); }
  return updated;
}

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: "draft-7", legacyHeaders: false });
app.use("/api", apiLimiter);
app.use("/api/razorpay/webhook", express.raw({ type: "application/json", limit: "1mb" }));
app.use(express.json({ limit: "30kb" }));

app.get("/api/config", (req, res) => {
  res.json({
    razorpayConfigured: razorpayReady(),
    annualAmount: PRICE_PAISE / 100,
    currency: CURRENCY,
    plan: "Annual Subscription — 12 months"
  });
});

app.post("/api/register", async (req, res) => {
  const err = validateRegistration(req.body || {});
  if (err) return res.status(400).json({ error: err });

  const phone = clean(req.body.phone, 30).replace(/\s+/g, "");
  const rows = readAll();
  const duplicate = rows.find(r => r.phone === phone && r.activationStatus === "Active");
  if (duplicate) return res.status(409).json({ error: "An active subscription already exists for this number. Please contact Nava Disha support." });

  const amount = PRICE_PAISE / 100;
  const registrationId = "ND-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  const reg = {
    registrationId, createdAt: new Date().toISOString(),
    fullName: clean(req.body.fullName, 120), phone,
    alternatePhone: clean(req.body.alternatePhone, 30),
    houseNumber: clean(req.body.houseNumber, 100), street: clean(req.body.street, 160),
    area: clean(req.body.area, 160), mandal: clean(req.body.mandal, 120),
    district: clean(req.body.district, 100), state: clean(req.body.state, 80),
    pinCode: clean(req.body.pinCode, 6), language: req.body.language,
    deliveryTime: req.body.deliveryTime, referralSource: req.body.referralSource,
    referredBy: clean(req.body.referredBy, 120), reporterRegion: clean(req.body.reporterRegion, 100),
    reporterName: clean(req.body.reporterName, 120), reporterLocation: clean(req.body.reporterLocation, 160),
    reporterId: clean(req.body.reporterId, 80), referralPhone: clean(req.body.referralPhone, 30),
    consent: true, plan: `Annual Subscription — ₹${amount} (12 months)`, amount,
    registrationStatus: "Pending", paymentStatus: "Pending",
    paymentVerificationStatus: "Pending", razorpayOrderId: "", razorpayPaymentId: "",
    paymentVerifiedAt: "", paymentVerifiedBy: "", adminApprovalStatus: "Pending",
    subscriptionStartDate: "", subscriptionExpiryDate: "", activationStatus: "Inactive",
    adminNotes: ""
  };
  rows.push(reg); writeAll(rows);
  try { await syncToSheet(reg, true); }
  catch (e) { console.error("Google Sheets registration sync failed:", e.message); }
  res.status(201).json({
    registrationId,
    paymentReady: razorpayReady(),
    message: razorpayReady()
      ? "Registration saved. Continue to secure payment."
      : "Registration saved locally. Razorpay is not configured yet; no payment has been taken."
  });
});

app.post("/api/payment/create-order", async (req, res) => {
  const registrationId = clean(req.body?.registrationId, 80);
  const reg = readAll().find(r => r.registrationId === registrationId);
  if (!reg) return res.status(404).json({ error: "Registration not found." });
  if (reg.paymentStatus === "Paid" && reg.paymentVerificationStatus === "Verified") {
    return res.status(409).json({ error: "Payment is already verified for this registration." });
  }
  const rz = razorpayClient();
  if (!rz) return res.status(503).json({ error: "Razorpay is not configured. Create and activate your Razorpay account, then add API keys to .env." });
  try {
    const order = await rz.orders.create({
      amount: PRICE_PAISE, currency: CURRENCY,
      receipt: registrationId,
      notes: { registration_id: registrationId, plan: "Annual Nava Disha E-Paper subscription" }
    });
    const updated = updateLocal(registrationId, { razorpayOrderId: order.id });
    try { await syncToSheet(updated); } catch (e) { console.error("Sheet order update failed:", e.message); }
    res.json({ orderId: order.id, keyId: process.env.RAZORPAY_KEY_ID, amount: PRICE_PAISE, currency: CURRENCY, name: "Nava Disha", description: "Annual E-Paper Subscription (12 months)" });
  } catch (e) {
    console.error("Razorpay order creation failed:", e.message);
    res.status(502).json({ error: "Could not create the payment order. Please try again later." });
  }
});

app.post("/api/payment/verify", async (req, res) => {
  const registrationId = clean(req.body?.registrationId, 80);
  const orderId = clean(req.body?.razorpay_order_id, 100);
  const paymentId = clean(req.body?.razorpay_payment_id, 100);
  const signature = clean(req.body?.razorpay_signature, 256);
  try {
    const updated = await verifyAndRecordPayment(registrationId, orderId, paymentId, signature);
    res.json({ ok: true, registrationId: updated.registrationId, paymentStatus: updated.paymentStatus, adminApprovalStatus: updated.adminApprovalStatus, message: "Payment verified. Your subscription is awaiting administrator approval." });
  } catch (e) {
    console.error("Payment verification failed:", e.message);
    res.status(400).json({ error: e.message });
  }
});

// Razorpay webhooks require the raw request body for signature verification.
app.post("/api/razorpay/webhook", async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).send("Webhook secret is not configured.");
  const signature = req.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", secret).update(req.body).digest();
  let supplied;
  try { supplied = Buffer.from(signature, "hex"); } catch { return res.status(400).send("Invalid signature"); }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) return res.status(400).send("Invalid signature");
  let event;
  try { event = JSON.parse(req.body.toString("utf8")); } catch { return res.status(400).send("Invalid JSON"); }
  try {
    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      const registrationId = payment?.notes?.registration_id || event.payload?.order?.entity?.receipt;
      const rows = readAll();
      const reg = rows.find(r => r.registrationId === registrationId);
      if (reg && payment?.order_id === reg.razorpayOrderId && payment.amount === PRICE_PAISE && payment.currency === CURRENCY) {
        const updated = updateLocal(registrationId, {
          razorpayPaymentId: payment.id, paymentStatus: "Paid",
          paymentVerificationStatus: "Verified", paymentVerifiedAt: new Date().toISOString(),
          paymentVerifiedBy: "Razorpay webhook", registrationStatus: "Complete"
        });
        try { await syncToSheet(updated); } catch (e) { console.error("Webhook sheet update failed:", e.message); }
      }
    } else if (event.event === "payment.failed") {
      const payment = event.payload?.payment?.entity;
      const registrationId = payment?.notes?.registration_id;
      const reg = readAll().find(r => r.registrationId === registrationId);
      if (reg && reg.razorpayOrderId === payment.order_id && reg.paymentStatus !== "Paid") {
        const updated = updateLocal(registrationId, { paymentStatus: "Failed", paymentVerificationStatus: "Failed" });
        try { await syncToSheet(updated); } catch (e) { console.error("Failed-payment sheet update failed:", e.message); }
      }
    }
  } catch (e) { console.error("Webhook processing error:", e.message); return res.status(500).send("Webhook processing failed"); }
  res.status(200).send("ok");
});

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 12) return res.status(503).send("Set ADMIN_PASSWORD to a unique password of at least 12 characters in .env, then restart the server.");
  const supplied = req.get("x-admin-password") || req.query.password || "";
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  if (suppliedBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(suppliedBytes, expectedBytes)) return res.status(401).json({ error: "Invalid admin password." });
  next();
}
app.get("/api/admin/registrations", requireAdmin, (req, res) => {
  res.json(readAll().map(publicRegistration));
});
app.post("/api/admin/registrations/:id/approve", requireAdmin, async (req, res) => {
  const reg = readAll().find(r => r.registrationId === req.params.id);
  if (!reg) return res.status(404).json({ error: "Registration not found." });
  if (reg.paymentStatus !== "Paid" || reg.paymentVerificationStatus !== "Verified") {
    return res.status(400).json({ error: "Cannot approve: Razorpay payment must be verified first." });
  }
  const start = new Date();
  const expiry = new Date(start); expiry.setDate(expiry.getDate() + 365);
  const updated = updateLocal(reg.registrationId, {
    adminApprovalStatus: "Approved", activationStatus: "Active",
    subscriptionStartDate: start.toISOString().slice(0, 10),
    subscriptionExpiryDate: expiry.toISOString().slice(0, 10)
  });
  try { await syncToSheet(updated); } catch (e) { console.error("Sheet approval update failed:", e.message); }
  res.json({ ok: true, registration: publicRegistration(updated) });
});
app.post("/api/admin/registrations/:id/reject", requireAdmin, async (req, res) => {
  const note = clean(req.body?.note, 500);
  const updated = updateLocal(req.params.id, { adminApprovalStatus: "Rejected", activationStatus: "Inactive", adminNotes: note });
  if (!updated) return res.status(404).json({ error: "Registration not found." });
  try { await syncToSheet(updated); } catch (e) { console.error("Sheet rejection update failed:", e.message); }
  res.json({ ok: true, registration: publicRegistration(updated) });
});

app.get("/health", (req, res) => res.json({ ok: true, app: "Nava Disha Registration", razorpayConfigured: razorpayReady() }));
app.get("/admin", (req, res) => res.sendFile(path.join(ROOT, "public", "admin.html")));
app.get("*", (req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

app.listen(PORT, () => {
  console.log(`Nava Disha registration app running at http://localhost:${PORT}`);
  console.log(`Razorpay configured: ${razorpayReady() ? "yes" : "no (registration-only mode)"}`);
});
