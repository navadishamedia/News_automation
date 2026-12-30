require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { Readable } = require("stream");
const Razorpay = require("razorpay");
const { google } = require("googleapis");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), "nava-disha-data")
  : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "registrations.json");
const CONFIG_FILE = path.join(DATA_DIR, "studio-config.json");
const UPLOAD_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), "nava-disha-uploads")
  : path.join(ROOT, "public", "uploads");

const DEFAULT_PRICE_PAISE = 10000;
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

const DEFAULT_THEMES = [
  {
    id: "default",
    name: "Nava Disha Navy",
 shivaBadri-patch-2
    bg: "#f4f6fa",
    surface: "#ffffff",
    text: "#172033",
    accent: "#0B2E63",
    accent2: "#F97316",
    logoBg: "#ffffff"

    bg: "#e5f6fc",
    surface: "#fafdff",
    text: "#303568",
    accent: "#303568",
    accent2: "#e52e32",
    logoBg: "transparent"
main
  },
  {
    id: "editorial-warm",
    name: "Editorial Warm",
    bg: "#faf7f2",
    surface: "#ffffff",
    text: "#1f1b18",
    accent: "#7c2d12",
    accent2: "#d97706",
    logoBg: "#fffbeb"
  }
];

const DEFAULT_FIELDS = [
  { key: "fullName", label: "Full Name", type: "text", options: [], required: true, showInForm: true, order: 0 },
  { key: "phone", label: "WhatsApp Mobile Number", type: "tel", options: [], required: true, showInForm: true, order: 1 },
   shivaBadri-patch-2
  { key: "district", label: "District", type: "select", options: ["Hyderabad", "Rangareddy", "Medchal-Malkajgiri", "Nalgonda", "Warangal"], required: true, showInForm: true, order: 2 },
  { key: "language", label: "Preferred Language", type: "select", options: ["Telugu", "English"], required: true, showInForm: true, order: 3 },
  { key: "deliveryTime", label: "Preferred Delivery Time", type: "select", options: ["06:00", "08:00"], required: true, showInForm: true, order: 4 },

  { key: "district", label: "District", type: "select", options: ["Hyderabad", "Rangareddy", "Medchal–Malkajgiri", "Yadadri Bhuvanagiri", "Nalgonda", "Warangal", "Other"], required: true, showInForm: true, order: 2 },
  { key: "language", label: "Preferred Language", type: "select", options: ["Telugu", "English"], required: true, showInForm: true, order: 3 },
  { key: "deliveryTime", label: "Preferred Delivery Time", type: "select", options: ["05:00", "06:00"], required: true, showInForm: true, order: 4 },
 main
  { key: "referralSource", label: "Referral Source", type: "select", options: ["Reporter / Field Agent", "Friend / Family", "WhatsApp", "Social Media", "Newspaper Advertisement", "Other"], required: true, showInForm: true, order: 5 }
];

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", { mode: 0o600 });

function defaultStudioConfig() {
  return {
    siteConfig: {
      planLabel: "Annual E-Paper Subscription",
      pricePaise: DEFAULT_PRICE_PAISE,
      currency: CURRENCY,
      trackingSheetTab: process.env.TRACKING_SHEET_TAB || "Registrations",
      configSheetTab: "SiteConfig",
      activeThemeId: "default",
      assets: {
        logo: "/navadisha-logo.png",
        banner: "",
        custom: ""
      }
    },
    fields: DEFAULT_FIELDS,
    themes: DEFAULT_THEMES
  };
}

shivaBadri-patch-2
function writeJsonAtomic(filePath, data) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}


 main
function readStudioConfig() {
  const fallback = defaultStudioConfig();
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      writeJsonAtomic(CONFIG_FILE, fallback);
      return fallback;
    }
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    return {
      siteConfig: {
        ...fallback.siteConfig,
        ...(parsed.siteConfig || {}),
        assets: { ...fallback.siteConfig.assets, ...(parsed.siteConfig?.assets || {}) }
      },
      fields: Array.isArray(parsed.fields) && parsed.fields.length ? parsed.fields : fallback.fields,
      themes: Array.isArray(parsed.themes) && parsed.themes.length ? parsed.themes : fallback.themes
    };
  } catch {
    return fallback;
  }
}

function writeStudioConfig(cfg) {
  writeJsonAtomic(CONFIG_FILE, cfg);
  return cfg;
}

 shivaBadri-patch-2

if (!fs.existsSync(CONFIG_FILE)) writeJsonAtomic(CONFIG_FILE, defaultStudioConfig());

 main
function getPricePaise() {
  const raw = Number(readStudioConfig().siteConfig?.pricePaise);
  if (!Number.isFinite(raw) || raw < 100 || raw > 10000000) return DEFAULT_PRICE_PAISE;
  return Math.round(raw);
}

 shivaBadri-patch-2
if (!fs.existsSync(CONFIG_FILE)) writeJsonAtomic(CONFIG_FILE, defaultStudioConfig());

 main
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.static(path.join(ROOT, "public"), { extensions: ["html"] }));
if (!IS_VERCEL) {
  app.use("/uploads", express.static(UPLOAD_DIR));
}

function readAll() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
  catch { return []; }
}
function writeAll(rows) {
  writeJsonAtomic(DATA_FILE, rows);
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
function normalizeExtraFields(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, val] of Object.entries(raw)) {
    const cleanKey = clean(key, 80);
    if (!cleanKey) continue;
    if (typeof val === "boolean") out[cleanKey] = val ? "Yes" : "No";
    else out[cleanKey] = clean(val, 300);
  }
  return out;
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
  if (!["05:00", "06:00", "08:00"].includes(body.deliveryTime)) return "Choose a valid delivery time.";
  if (body.consent !== true) return "WhatsApp consent is required.";
  const allowedSources = ["Reporter / Field Agent", "Friend / Family", "WhatsApp", "Social Media", "Newspaper Advertisement", "Other"];
  if (!allowedSources.includes(body.referralSource)) return "Choose a valid referral source.";
  return null;
}

function googleAuthClient(scopes) {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
  return new google.auth.GoogleAuth({
    keyFile: path.resolve(ROOT, process.env.GOOGLE_APPLICATION_CREDENTIALS),
    scopes
  });
}
 shivaBadri-patch-2
 main
async function sheetsClient() {
  if (!process.env.TRACKING_SPREADSHEET_ID || !process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
  const auth = googleAuthClient(["https://www.googleapis.com/auth/spreadsheets"]);
  return google.sheets({ version: "v4", auth });
}
shivaBadri-patch-2

 main
async function driveClient() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
  const auth = googleAuthClient(["https://www.googleapis.com/auth/drive.file"]);
  return google.drive({ version: "v3", auth });
}
 shivaBadri-patch-2

 main
function sheetTab(overrideTab) {
  const cfg = readStudioConfig();
  const tab = String(overrideTab || cfg.siteConfig?.trackingSheetTab || process.env.TRACKING_SHEET_TAB || "Registrations")
    .replace(/'/g, "''");
  return `'${tab}'`;
}
 shivaBadri-patch-2

 main
function colIndexToLetter(index) {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
   shivaBadri-patch-2
 main
function sanitizeSheetValue(val) {
  const str = String(val ?? "");
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}
 shivaBadri-patch-2

async function ensureSheetHeaders(sheets) {

async function ensureSheetHeaders(sheets, extraKeys = []) {
 main
  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const range = `${sheetTab()}!1:1`;
  const result = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  const existing = (result.data.values && result.data.values[0]) || [];
  const headers = existing.slice();

  const cfg = readStudioConfig();
  const configuredKeys = (cfg.fields || [])
    .filter(f => f && f.showInForm !== false && f.key)
    .map(f => clean(f.key, 80));

  for (const h of [...TRACKING_HEADERS, ...configuredKeys, ...extraKeys]) {
    if (h && !headers.includes(h)) headers.push(h);
  }

  if (headers.length !== existing.length || headers.some((h, i) => h !== existing[i])) {
    await sheets.spreadsheets.values.update({
      spreadsheetId, range, valueInputOption: "RAW",
      requestBody: { values: [headers] }
    });
  }
  return headers;
}

function sheetRow(reg, headers) {
  const pricePaise = getPricePaise();
  const amount = pricePaise / 100;
 shivaBadri-patch-2

  const extra = normalizeExtraFields(reg.extraFields);
  const deliveryLabel = reg.deliveryTime === "05:00"
    ? "5:00 AM IST"
    : reg.deliveryTime === "06:00"
      ? "6:00 AM IST"
      : "8:00 AM IST";

 main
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
    "Preferred Delivery Time": deliveryLabel,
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
    "Admin Notes": reg.adminNotes || "",
    ...extra
  };
  return headers.map(h => map[h] === undefined ? "" : sanitizeSheetValue(map[h]));
}

async function syncToSheet(reg, appendIfMissing = false) {
  let sheets;
  try { sheets = await sheetsClient(); } catch (e) {
    console.error("Google Sheets auth error:", e.message);
    return false;
  }
  if (!sheets) return false;
  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const extraKeys = Object.keys(normalizeExtraFields(reg.extraFields));
  const headers = await ensureSheetHeaders(sheets, extraKeys);
  const valuesResult = await sheets.spreadsheets.values.get({
    spreadsheetId, range: `${sheetTab()}!A:A`
  });
  const ids = (valuesResult.data.values || []).map(r => r[0]);
  const idCol = headers.indexOf("Registration ID");
  let rowIndex = -1;
  if (idCol >= 0) {
    const colLetter = colIndexToLetter(idCol);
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
  const pricePaise = getPricePaise();
  const rows = readAll();
  const reg = rows.find(r => r.registrationId === registrationId);
  if (!reg) throw new Error("Registration not found.");
  if (reg.razorpayOrderId !== orderId) throw new Error("Order does not match this registration.");
  if (!signatureMatches(orderId, paymentId, signature)) throw new Error("Payment signature verification failed.");

  const rz = razorpayClient();
  if (!rz) throw new Error("Razorpay is not configured.");
  let payment = await rz.payments.fetch(paymentId);
  if (payment.order_id !== orderId || payment.amount !== pricePaise || payment.currency !== CURRENCY) {
    throw new Error("Payment order, amount or currency does not match.");
  }
  if (payment.status === "authorized") {
    payment = await rz.payments.capture(paymentId, pricePaise, CURRENCY);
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

 shivaBadri-patch-2
// Lightweight multipart/form-data parser for single image upload (no extra npm dependency)
 main
function parseMultipartSingleFile(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const contentType = req.get("content-type") || "";
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) return reject(new Error("Expected multipart/form-data upload."));
    const boundary = Buffer.from(`--${match[1] || match[2]}`);
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes + 16384) {
        reject(new Error("Uploaded file exceeds size limit."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const parts = [];
      let pos = buf.indexOf(boundary);
      while (pos !== -1) {
        const next = buf.indexOf(boundary, pos + boundary.length);
        if (next === -1) break;
        parts.push(buf.slice(pos + boundary.length, next));
        pos = next;
      }
      let slot = "custom";
      let file = null;
      for (const part of parts) {
        const headerEnd = part.indexOf("\r\n\r\n");
        if (headerEnd === -1) continue;
        const headerText = part.slice(0, headerEnd).toString("utf8");
        let body = part.slice(headerEnd + 4);
        if (body.slice(-2).equals(Buffer.from("\r\n"))) body = body.slice(0, -2);
        const nameMatch = headerText.match(/name="([^"]+)"/i);
        const filenameMatch = headerText.match(/filename="([^"]*)"/i);
        const mimeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);
        if (!nameMatch) continue;
        if (filenameMatch && filenameMatch[1]) {
          file = {
            fieldName: nameMatch[1],
            fileName: path.basename(filenameMatch[1]),
            mimeType: (mimeMatch?.[1] || "application/octet-stream").trim(),
            buffer: body
          };
        } else if (nameMatch[1] === "slot") {
          slot = body.toString("utf8").trim() || "custom";
        }
      }
      if (!file || !file.buffer.length) return reject(new Error("No image file found in upload."));
      resolve({ slot, file });
    });
    req.on("error", reject);
  });
}

function isHexColor(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || "").trim());
}

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false });
app.use("/api", apiLimiter);
app.use("/api/razorpay/webhook", express.raw({ type: "application/json", limit: "1mb" }));
 shivaBadri-patch-2


app.post("/api/admin/assets/upload", (req, res) => {
  requireAdmin(req, res, async () => {
    try {
      if (!(req.get("content-type") || "").includes("multipart/form-data")) {
        return res.status(400).json({ error: "Send image as multipart/form-data." });
      }
      const parsed = await parseMultipartSingleFile(req);
      const slot = ["logo", "banner", "custom"].includes(parsed.slot) ? parsed.slot : "custom";
      const allowed = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif" };
      const ext = allowed[parsed.file.mimeType];
      if (!ext) return res.status(400).json({ error: "Unsupported image type. Use PNG, JPG, WEBP, or GIF." });

      let url = "";
      const drive = await driveClient().catch(() => null);
      if (drive && process.env.ASSETS_DRIVE_FOLDER_ID) {
        const fileName = `navadisha-${slot}-${Date.now()}${ext}`;
        const created = await drive.files.create({
          requestBody: { name: fileName, parents: [process.env.ASSETS_DRIVE_FOLDER_ID] },
          media: { mimeType: parsed.file.mimeType, body: Readable.from(parsed.file.buffer) },
          fields: "id"
        });
        await drive.permissions.create({
          fileId: created.data.id,
          requestBody: { role: "reader", type: "anyone" }
        });
        url = `https://drive.google.com/uc?export=view&id=${created.data.id}`;
      } else {
        const fileName = `navadisha-${slot}-${Date.now()}${ext}`;
        fs.writeFileSync(path.join(UPLOAD_DIR, fileName), parsed.file.buffer);
        url = IS_VERCEL ? `/api/assets/${encodeURIComponent(fileName)}` : `/uploads/${encodeURIComponent(fileName)}`;
      }

      const cfg = readStudioConfig();
      cfg.siteConfig.assets = { ...cfg.siteConfig.assets, [slot]: url };
      writeStudioConfig(cfg);
      res.json({ ok: true, slot, url });
    } catch (e) {
      console.error("Asset upload failed:", e.message);
      res.status(400).json({ error: e.message || "Upload failed." });
    }
  });
});

app.get("/api/assets/:filename", (req, res) => {
  const safeName = path.basename(req.params.filename || "");
  const full = path.join(UPLOAD_DIR, safeName);
  if (!fs.existsSync(full)) return res.status(404).send("Not found");
  res.sendFile(full);
});

app.use(express.json({ limit: "64kb" }));
 main

// Multipart upload route must read raw stream before express.json()
app.post("/api/admin/assets/upload", (req, res, next) => {
  requireAdmin(req, res, async () => {
    try {
      let slot = "custom";
      let mimeType = "image/png";
      let ext = ".png";
      let buffer;

      if ((req.get("content-type") || "").includes("multipart/form-data")) {
        const parsed = await parseMultipartSingleFile(req);
        slot = ["logo", "banner", "custom"].includes(parsed.slot) ? parsed.slot : "custom";
        mimeType = parsed.file.mimeType;
        const allowed = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif" };
        ext = allowed[mimeType];
        if (!ext) return res.status(400).json({ error: "Unsupported image type. Use PNG, JPG, WEBP, or GIF." });
        buffer = parsed.file.buffer;
      } else {
        return res.status(400).json({ error: "Send image as multipart/form-data." });
      }

      let url = "";
      const drive = await driveClient().catch(() => null);
      if (drive && process.env.ASSETS_DRIVE_FOLDER_ID) {
        const fileName = `navadisha-${slot}-${Date.now()}${ext}`;
        const created = await drive.files.create({
          requestBody: {
            name: fileName,
            parents: [process.env.ASSETS_DRIVE_FOLDER_ID]
          },
          media: { mimeType, body: Readable.from(buffer) },
          fields: "id, webViewLink"
        });
        await drive.permissions.create({
          fileId: created.data.id,
          requestBody: { role: "reader", type: "anyone" }
        });
        url = `https://drive.google.com/uc?export=view&id=${created.data.id}`;
      } else {
        const fileName = `navadisha-${slot}-${Date.now()}${ext}`;
        const outPath = path.join(UPLOAD_DIR, fileName);
        fs.writeFileSync(outPath, buffer);
        url = IS_VERCEL
          ? `/api/assets/${encodeURIComponent(fileName)}`
          : `/uploads/${encodeURIComponent(fileName)}`;
      }

      const cfg = readStudioConfig();
      cfg.siteConfig.assets = { ...cfg.siteConfig.assets, [slot]: url };
      writeStudioConfig(cfg);
      res.json({ ok: true, slot, url });
    } catch (e) {
      console.error("Asset upload failed:", e.message);
      res.status(400).json({ error: e.message || "Upload failed." });
    }
  });
});

app.get("/api/assets/:filename", (req, res) => {
  const safeName = path.basename(req.params.filename || "");
  const full = path.join(UPLOAD_DIR, safeName);
  if (!fs.existsSync(full)) return res.status(404).send("Not found");
  res.sendFile(full);
});

app.use(express.json({ limit: "64kb" }));

// Public config for registration page
app.get("/api/config", (req, res) => {
  const cfg = readStudioConfig();
  const pricePaise = getPricePaise();
  const activeTheme = cfg.themes.find(t => t.id === cfg.siteConfig.activeThemeId) || cfg.themes[0];
  res.json({
    razorpayConfigured: razorpayReady(),
    annualAmount: pricePaise / 100,
    pricePaise,
    currency: CURRENCY,
    plan: cfg.siteConfig.planLabel || "Annual Subscription — 12 months",
    fields: cfg.fields.filter(f => f.showInForm !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    activeTheme,
    assets: cfg.siteConfig.assets
 shivaBadri-patch-2
  });
});

app.get("/api/site-config", (req, res) => {
  const cfg = readStudioConfig();
  const activeTheme = cfg.themes.find(t => t.id === cfg.siteConfig.activeThemeId) || cfg.themes[0];
  res.json({
    siteConfig: cfg.siteConfig,
    fields: cfg.fields,
    activeTheme
 main
  });
});

app.get("/api/site-config", (req, res) => {
  const cfg = readStudioConfig();
  const activeTheme = cfg.themes.find(t => t.id === cfg.siteConfig.activeThemeId) || cfg.themes[0];
  res.json({ siteConfig: cfg.siteConfig, fields: cfg.fields, activeTheme });
});

app.post("/api/register", async (req, res) => {
  const err = validateRegistration(req.body || {});
  if (err) return res.status(400).json({ error: err });

  const phone = clean(req.body.phone, 30).replace(/\s+/g, "");
  const rows = readAll();
  const duplicate = rows.find(r => r.phone === phone && r.activationStatus === "Active");
  if (duplicate) return res.status(409).json({ error: "An active subscription already exists for this number. Please contact Nava Disha support." });

  const pricePaise = getPricePaise();
  const amount = pricePaise / 100;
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
    extraFields: normalizeExtraFields(req.body.extraFields),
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
  const pricePaise = getPricePaise();
  try {
    const order = await rz.orders.create({
      amount: pricePaise, currency: CURRENCY,
      receipt: registrationId,
      notes: { registration_id: registrationId, plan: "Annual Nava Disha E-Paper subscription" }
    });
    const updated = updateLocal(registrationId, { razorpayOrderId: order.id });
    try { await syncToSheet(updated); } catch (e) { console.error("Sheet order update failed:", e.message); }
    res.json({ orderId: order.id, keyId: process.env.RAZORPAY_KEY_ID, amount: pricePaise, currency: CURRENCY, name: "Nava Disha", description: "Annual E-Paper Subscription (12 months)" });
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
  const pricePaise = getPricePaise();
  try {
    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      const registrationId = payment?.notes?.registration_id || event.payload?.order?.entity?.receipt;
      const rows = readAll();
      const reg = rows.find(r => r.registrationId === registrationId);
      if (reg && payment?.order_id === reg.razorpayOrderId && payment.amount === pricePaise && payment.currency === CURRENCY) {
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
  if (!expected || expected.length < 12) {
    return res.status(503).json({ error: "Set ADMIN_PASSWORD to at least 12 characters in Vercel/env and redeploy." });
  }
  const supplied = req.get("x-admin-password") || "";
  const suppliedBytes = Buffer.from(supplied, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  if (suppliedBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(suppliedBytes, expectedBytes)) {
    return res.status(401).json({ error: "Invalid admin password." });
  }
  next();
}

app.get("/api/admin/registrations", requireAdmin, (req, res) => {
  res.json(readAll());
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
  res.json({ ok: true, registration: updated });
});
app.post("/api/admin/registrations/:id/reject", requireAdmin, async (req, res) => {
  const note = clean(req.body?.note, 500);
  const updated = updateLocal(req.params.id, { adminApprovalStatus: "Rejected", activationStatus: "Inactive", adminNotes: note });
  if (!updated) return res.status(404).json({ error: "Registration not found." });
  try { await syncToSheet(updated); } catch (e) { console.error("Sheet rejection update failed:", e.message); }
  res.json({ ok: true, registration: updated });
});

 shivaBadri-patch-2
// Admin Sheet Grid Editor
 main
app.get("/api/admin/sheet", requireAdmin, async (req, res) => {
  const cfg = readStudioConfig();
  const tabName = cfg.siteConfig.trackingSheetTab || "Registrations";
  const sheets = await sheetsClient().catch(() => null);
  if (!sheets) {
    const rows = readAll().map((r, idx) => ({
      rowNumber: idx + 2,
      cells: TRACKING_HEADERS.map((h, colIndex) => ({ header: h, colIndex, value: sheetRow(r, [h])[0] ?? "" }))
    }));
    return res.json({ tab: `${tabName} (local fallback)`, headers: TRACKING_HEADERS, rows });
  }
  const { data } = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.TRACKING_SPREADSHEET_ID,
    range: `${sheetTab(tabName)}!A1:ZZ`
  });
  const values = data.values || [];
  const headers = values[0] || [];
  const rows = values.slice(1).map((r, idx) => ({
    rowNumber: idx + 2,
    cells: headers.map((h, colIndex) => ({ header: h, colIndex, value: r[colIndex] ?? "" }))
  }));
  res.json({ tab: tabName, headers, rows });
});

app.patch("/api/admin/sheet/cell", requireAdmin, async (req, res) => {
  const rowNumber = Number(req.body?.rowNumber);
  const colIndex = Number(req.body?.colIndex);
  const value = sanitizeSheetValue(req.body?.value ?? "");
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || !Number.isInteger(colIndex) || colIndex < 0) {
    return res.status(400).json({ error: "Invalid rowNumber or colIndex." });
  }
  const sheets = await sheetsClient().catch(() => null);
  if (!sheets) return res.status(503).json({ error: "Google Sheets is not configured." });
  const range = `${sheetTab()}!${colIndexToLetter(colIndex)}${rowNumber}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId: process.env.TRACKING_SPREADSHEET_ID,
    range,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[value]] }
  });
  res.json({ ok: true, range });
});

app.post("/api/admin/sheet/columns", requireAdmin, async (req, res) => {
  const header = clean(req.body?.header, 100);
  if (!header) return res.status(400).json({ error: "Column header is required." });
  const sheets = await sheetsClient().catch(() => null);
  if (!sheets) return res.status(503).json({ error: "Google Sheets is not configured." });

  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const meta = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetTab()}!1:1` });
  const headers = meta.data.values?.[0] || [];
  if (headers.includes(header)) return res.status(409).json({ error: "Column already exists." });

  const nextCol = colIndexToLetter(headers.length);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetTab()}!${nextCol}1`,
    valueInputOption: "RAW",
    requestBody: { values: [[header]] }
  });

  if (req.body?.addToForm) {
    const cfg = readStudioConfig();
    cfg.fields.push({
      key: header,
      label: header,
      type: ["text", "select", "number", "boolean"].includes(req.body.fieldType) ? req.body.fieldType : "text",
      options: Array.isArray(req.body.options) ? req.body.options : [],
      required: false,
      showInForm: true,
      order: cfg.fields.length
    });
    writeStudioConfig(cfg);
  }
  res.json({ ok: true, header, colIndex: headers.length });
});

app.post("/api/admin/sheet/rows", requireAdmin, async (req, res) => {
  const sheets = await sheetsClient().catch(() => null);
  if (!sheets) return res.status(503).json({ error: "Google Sheets is not configured." });
  const spreadsheetId = process.env.TRACKING_SPREADSHEET_ID;
  const meta = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetTab()}!1:1` });
  const headers = meta.data.values?.[0] || TRACKING_HEADERS;
  const map = req.body?.values && typeof req.body.values === "object" ? req.body.values : {};
  const row = headers.map(h => sanitizeSheetValue(map[h] ?? ""));
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${sheetTab()}!A:ZZ`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [row] }
  });
  res.json({ ok: true });
});

 shivaBadri-patch-2
// Admin Config & Themes
main
app.get("/api/admin/config", requireAdmin, (req, res) => {
  res.json(readStudioConfig());
});

app.put("/api/admin/config/site", requireAdmin, (req, res) => {
  const cfg = readStudioConfig();
  const body = req.body || {};
 shivaBadri-patch-2
  if (typeof body.planLabel === "string" && body.planLabel.trim()) {
    cfg.siteConfig.planLabel = clean(body.planLabel, 120);
  }

 main
  if (body.pricePaise !== undefined) {
    const p = Number(body.pricePaise);
    if (!Number.isFinite(p) || p < 100 || p > 10000000) {
      return res.status(400).json({ error: "pricePaise must be between 100 (₹1) and 10000000 (₹1,00,000)." });
    }
    cfg.siteConfig.pricePaise = Math.round(p);
  }
 shivaBadri-patch-2
  if (typeof body.trackingSheetTab === "string" && body.trackingSheetTab.trim()) {
    cfg.siteConfig.trackingSheetTab = clean(body.trackingSheetTab, 80);
  }
  if (typeof body.configSheetTab === "string" && body.configSheetTab.trim()) {
    cfg.siteConfig.configSheetTab = clean(body.configSheetTab, 80);
  }
  if (typeof body.activeThemeId === "string" && body.activeThemeId.trim()) {
    cfg.siteConfig.activeThemeId = clean(body.activeThemeId, 60);
  }

  if (typeof body.trackingSheetTab === "string" && body.trackingSheetTab.trim()) cfg.siteConfig.trackingSheetTab = clean(body.trackingSheetTab, 80);
  if (typeof body.configSheetTab === "string" && body.configSheetTab.trim()) cfg.siteConfig.configSheetTab = clean(body.configSheetTab, 80);
  if (typeof body.activeThemeId === "string" && body.activeThemeId.trim()) cfg.siteConfig.activeThemeId = clean(body.activeThemeId, 60);
 main
  writeStudioConfig(cfg);
  res.json({ ok: true, siteConfig: cfg.siteConfig });
});

app.put("/api/admin/config/fields", requireAdmin, (req, res) => {
  const fields = Array.isArray(req.body?.fields) ? req.body.fields : null;
  if (!fields) return res.status(400).json({ error: "fields array is required." });
  const cfg = readStudioConfig();
  cfg.fields = fields.slice(0, 100).map((f, idx) => ({
    order: idx,
 shivaBadri-patch-2
    key: clean(f.key, 60).replace(/[^a-zA-Z0-9_ -]/g, ""),
    label: clean(f.label, 100) || clean(f.key, 60),

    key: clean(f.key, 80).replace(/[^a-zA-Z0-9_ -]/g, ""),
    label: clean(f.label, 100) || clean(f.key, 80),
 main
    type: ["text", "select", "number", "tel", "email", "boolean"].includes(f.type) ? f.type : "text",
    options: Array.isArray(f.options) ? f.options.map(o => clean(o, 80)).filter(Boolean) : [],
    required: Boolean(f.required),
    showInForm: f.showInForm !== false
  })).filter(f => f.key);
  writeStudioConfig(cfg);
  res.json({ ok: true, fields: cfg.fields });
});

app.post("/api/admin/config/themes", requireAdmin, (req, res) => {
  const t = req.body || {};
  const id = clean(t.id || t.name, 60).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (!id) return res.status(400).json({ error: "Theme name or id is required." });
 shivaBadri-patch-2
  const colors = {
    bg: isHexColor(t.bg) ? t.bg : "#f4f6fa",
    surface: isHexColor(t.surface) ? t.surface : "#ffffff",
    text: isHexColor(t.text) ? t.text : "#172033",
    accent: isHexColor(t.accent) ? t.accent : "#0B2E63",
    accent2: isHexColor(t.accent2) ? t.accent2 : "#F97316",
    logoBg: isHexColor(t.logoBg) ? t.logoBg : "#ffffff"
  };
  const theme = { id, name: clean(t.name, 80) || id, ...colors };

  const theme = {
    id,
    name: clean(t.name, 80) || id,
    bg: isHexColor(t.bg) ? t.bg : "#e5f6fc",
    surface: isHexColor(t.surface) ? t.surface : "#fafdff",
    text: isHexColor(t.text) ? t.text : "#303568",
    accent: isHexColor(t.accent) ? t.accent : "#303568",
    accent2: isHexColor(t.accent2) ? t.accent2 : "#e52e32",
    logoBg: isHexColor(t.logoBg) ? t.logoBg : "transparent"
  };
 main
  const cfg = readStudioConfig();
  const idx = cfg.themes.findIndex(x => x.id === id);
  if (idx >= 0) cfg.themes[idx] = theme;
  else cfg.themes.push(theme);
  writeStudioConfig(cfg);
  res.json({ ok: true, theme });
});

app.get("/health", (req, res) => res.json({ ok: true, app: "Nava Disha Registration", razorpayConfigured: razorpayReady() }));
app.get("/admin", (req, res) => res.sendFile(path.join(ROOT, "public", "admin.html")));
app.get("*", (req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

app.listen(PORT, () => {
  console.log(`Nava Disha registration app running at http://localhost:${PORT}`);
  console.log(`Razorpay configured: ${razorpayReady() ? "yes" : "no (registration-only mode)"}`);
});
