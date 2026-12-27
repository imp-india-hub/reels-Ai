// server-app.ts
import express from "express";
import crypto from "crypto";
import dotenv from "dotenv";
import fs from "fs";
import net from "net";
import path from "path";
import tls from "tls";
import { GoogleGenAI, Type } from "@google/genai";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "inspiring-rite-479609-r8",
  appId: "1:959233333082:web:a0d2fcd693f41d6f4a8563",
  apiKey: "AIzaSyA_Id7urPUHadTG8S08AmWLRx1OW9UsoLw",
  authDomain: "inspiring-rite-479609-r8.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-tubepilotstudio-5d134246-683e-4c66-b38a-2b2add90fc59",
  storageBucket: "inspiring-rite-479609-r8.firebasestorage.app",
  messagingSenderId: "959233333082",
  measurementId: "",
  oAuthClientId: "959233333082-06d6d5uq2qe3n8hq24uu1t3bus6f5raa.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server-app.ts
dotenv.config();
var SUPER_ADMIN_EMAIL = "impressionschoolsindia@gmail.com";
var FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID?.trim() || firebase_applet_config_default.projectId;
var FIREBASE_DATABASE_ID = process.env.FIREBASE_DATABASE_ID?.trim() || firebase_applet_config_default.firestoreDatabaseId || "(default)";
var GOOGLE_SECURETOKEN_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var SAFE_UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
var ISO_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
var cachedGoogleCerts = null;
var cachedGoogleCertsExpiresAt = 0;
var lastForcedCertRefreshAt = 0;
var accountAccessCache = /* @__PURE__ */ new Map();
var ACCOUNT_ACCESS_CACHE_TTL_MS = 5e3;
var adminLoginRateMap = /* @__PURE__ */ new Map();
var ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1e3;
var ADMIN_LOGIN_MAX_ATTEMPTS = 10;
function checkAdminLoginRateLimit(key) {
  const now = Date.now();
  const attempts = (adminLoginRateMap.get(key) ?? []).filter(
    (ts) => now - ts < ADMIN_LOGIN_WINDOW_MS
  );
  if (attempts.length >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    adminLoginRateMap.set(key, attempts);
    return false;
  }
  attempts.push(now);
  adminLoginRateMap.set(key, attempts);
  if (adminLoginRateMap.size > 500) {
    for (const [k, list] of adminLoginRateMap.entries()) {
      if (list.every((ts) => now - ts >= ADMIN_LOGIN_WINDOW_MS)) {
        adminLoginRateMap.delete(k);
      }
    }
  }
  return true;
}
function decodeBase64UrlJson(segment) {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - normalized.length % 4) % 4;
    const raw = Buffer.from(normalized + "=".repeat(padLen), "base64").toString("utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function decodeBase64UrlBuffer(segment) {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - normalized.length % 4) % 4;
    return Buffer.from(normalized + "=".repeat(padLen), "base64");
  } catch {
    return null;
  }
}
async function getGoogleSecureTokenCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCertsExpiresAt) {
    return cachedGoogleCerts;
  }
  if (forceRefresh && cachedGoogleCerts && now - lastForcedCertRefreshAt < 6e4) {
    return cachedGoogleCerts;
  }
  if (forceRefresh) {
    lastForcedCertRefreshAt = now;
  }
  const res = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!res.ok) {
    if (cachedGoogleCerts) return cachedGoogleCerts;
    throw new Error(`Unable to fetch Google auth certificates (HTTP ${res.status}).`);
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(21600, Number.parseInt(maxAgeMatch[1], 10))) : 3600;
  const certs = await res.json();
  const cleanCerts = {};
  for (const [k, v] of Object.entries(certs)) {
    if (typeof v === "string" && v.includes("BEGIN CERTIFICATE")) {
      cleanCerts[k] = v;
    }
  }
  cachedGoogleCerts = cleanCerts;
  cachedGoogleCertsExpiresAt = now + maxAgeSec * 1e3;
  return cleanCerts;
}
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== "string") return null;
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (token.length < 20 || token.length > 16384) return null;
  return token;
}
async function verifyFirebaseIdToken(req) {
  const idToken = extractBearerToken(req);
  if (!idToken) return null;
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson(headerSeg);
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return null;
  }
  const payload = decodeBase64UrlJson(payloadSeg);
  if (!payload) return null;
  const nowSec = Math.floor(Date.now() / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (payload.aud !== FIREBASE_PROJECT_ID || payload.iss !== expectedIssuer) {
    return null;
  }
  if (typeof payload.sub !== "string" || !SAFE_UID_REGEX.test(payload.sub) || typeof payload.exp !== "number" || payload.exp <= nowSec - 30 || typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    return null;
  }
  if (typeof payload.auth_time === "number" && payload.auth_time > nowSec + 300) {
    return null;
  }
  if (payload.email_verified !== true || typeof payload.email !== "string") {
    return null;
  }
  const signature = decodeBase64UrlBuffer(sigSeg);
  if (!signature || signature.length === 0) return null;
  let certs;
  try {
    certs = await getGoogleSecureTokenCerts(false);
    if (!certs[header.kid]) {
      certs = await getGoogleSecureTokenCerts(true);
    }
  } catch {
    return null;
  }
  const certPem = certs[header.kid];
  if (!certPem) return null;
  let verified = false;
  try {
    verified = crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${headerSeg}.${payloadSeg}`, "utf8"),
      certPem,
      signature
    );
  } catch {
    return null;
  }
  if (!verified) return null;
  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: true,
    idToken
  };
}
async function resolveAccountAccess(user, options) {
  if (user.emailVerified && user.email === SUPER_ADMIN_EMAIL) {
    return { isAdmin: true, isActive: true, cachedAt: Date.now() };
  }
  const now = Date.now();
  const cached = !options?.bypassCache ? accountAccessCache.get(user.uid) : void 0;
  if (cached && cached.isActive && now - cached.cachedAt < ACCOUNT_ACCESS_CACHE_TTL_MS) {
    return cached;
  }
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents`;
  const headers = { Authorization: `Bearer ${user.idToken}` };
  let result = {
    isAdmin: false,
    isActive: false,
    status: "pending",
    reason: "Your account is awaiting admin approval.",
    cachedAt: now
  };
  try {
    const adminRes = await fetch(
      `${baseUrl}/admins/${encodeURIComponent(user.uid)}`,
      { headers }
    );
    if (adminRes.ok) {
      result = { isAdmin: true, isActive: true, cachedAt: now };
    } else {
      const userRes = await fetch(
        `${baseUrl}/users/${encodeURIComponent(user.uid)}`,
        { headers }
      );
      if (userRes.ok) {
        const docJson = await userRes.json();
        const status = docJson.fields?.status?.stringValue || "pending";
        const role = docJson.fields?.role?.stringValue || "user";
        const expiresAt = docJson.fields?.expiresAt?.stringValue || "";
        const todayUtc = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
        const expired = role !== "admin" && Boolean(expiresAt) && ISO_DATE_REGEX.test(expiresAt) && expiresAt < todayUtc;
        if (status === "suspended") {
          result = {
            isAdmin: false,
            isActive: false,
            status: "suspended",
            reason: "Your account has been paused by an administrator.",
            cachedAt: now
          };
        } else if (status !== "active") {
          result = {
            isAdmin: false,
            isActive: false,
            status: "pending",
            reason: "Your account is pending admin approval.",
            cachedAt: now
          };
        } else if (expired) {
          result = {
            isAdmin: false,
            isActive: false,
            status: "expired",
            reason: "Your subscription or trial has expired. Contact admin to renew.",
            cachedAt: now
          };
        } else {
          result = { isAdmin: false, isActive: true, status: "active", cachedAt: now };
        }
      }
    }
  } catch {
    result = {
      isAdmin: false,
      isActive: false,
      reason: "Unable to verify account status right now. Please retry.",
      cachedAt: now
    };
  }
  if (result.isActive) {
    accountAccessCache.set(user.uid, result);
  } else {
    accountAccessCache.delete(user.uid);
  }
  if (accountAccessCache.size > 500) {
    for (const [k, val] of accountAccessCache.entries()) {
      if (now - val.cachedAt >= ACCOUNT_ACCESS_CACHE_TTL_MS) {
        accountAccessCache.delete(k);
      }
    }
  }
  return result;
}
var DATA_DIR = path.resolve(process.cwd(), "data");
var WORKSPACES_DIR = path.join(DATA_DIR, "workspaces");
var AUTH_FILE = path.join(DATA_DIR, "app-auth.json");
var userWorkspaces = /* @__PURE__ */ new Map();
var claimedPasswordHashMemory = null;
var setupInProgress = false;
var MAX_STORED_ENQUIRIES = 500;
var memoryEnquiries = [];
var contactRateLimitMap = /* @__PURE__ */ new Map();
var CONTACT_RATE_WINDOW_MS = 15 * 60 * 1e3;
var CONTACT_RATE_MAX_REQUESTS = 10;
var SIMPLE_EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\s@"]+@[^\s@<>()[\]\\,;:\s@"]+\.[^\s@<>()[\]\\,;:\s@"]{2,}$/;
function stripHeaderNewlines(value) {
  return value.replace(/[\r\n]+/g, " ").trim();
}
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function checkContactRateLimit(ip) {
  const now = Date.now();
  const timestamps = (contactRateLimitMap.get(ip) ?? []).filter(
    (ts) => now - ts < CONTACT_RATE_WINDOW_MS
  );
  if (timestamps.length >= CONTACT_RATE_MAX_REQUESTS) {
    contactRateLimitMap.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  contactRateLimitMap.set(ip, timestamps);
  if (contactRateLimitMap.size > 1e3) {
    for (const [key, list] of contactRateLimitMap.entries()) {
      if (list.every((ts) => now - ts >= CONTACT_RATE_WINDOW_MS)) {
        contactRateLimitMap.delete(key);
      }
    }
  }
  return true;
}
function loadEnquiriesFromDisk() {
  try {
    const enquiriesFile = path.resolve(DATA_DIR, "enquiries.json");
    if (fs.existsSync(enquiriesFile)) {
      const raw = fs.readFileSync(enquiriesFile, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
}
function persistEnquiry(enquiry) {
  const existingMemIdx = memoryEnquiries.findIndex((item) => item.id === enquiry.id);
  if (existingMemIdx >= 0) {
    memoryEnquiries[existingMemIdx] = enquiry;
  } else {
    memoryEnquiries.unshift(enquiry);
    if (memoryEnquiries.length > MAX_STORED_ENQUIRIES) {
      memoryEnquiries.length = MAX_STORED_ENQUIRIES;
    }
  }
  try {
    const enquiriesFile = path.resolve(DATA_DIR, "enquiries.json");
    const list = loadEnquiriesFromDisk();
    const existingIdx = list.findIndex((item) => item.id === enquiry.id);
    if (existingIdx >= 0) {
      list[existingIdx] = enquiry;
    } else {
      list.unshift(enquiry);
    }
    if (list.length > MAX_STORED_ENQUIRIES) {
      list.length = MAX_STORED_ENQUIRIES;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(enquiriesFile, JSON.stringify(list, null, 2), "utf-8");
  } catch {
  }
}
var pendingApprovalEmailSentAt = /* @__PURE__ */ new Map();
var PENDING_APPROVAL_EMAIL_COOLDOWN_MS = 12 * 60 * 60 * 1e3;
async function sendAdminNotificationEmail(opts) {
  const targetEmail = stripHeaderNewlines(
    process.env.CONTACT_TO_EMAIL?.trim() || "impressionschoolsindia@gmail.com"
  );
  if (!SIMPLE_EMAIL_REGEX.test(targetEmail)) {
    console.warn(`[${opts.logTag}] Invalid CONTACT_TO_EMAIL configuration.`);
    return false;
  }
  const safeReplyTo = opts.replyTo && SIMPLE_EMAIL_REGEX.test(stripHeaderNewlines(opts.replyTo)) ? stripHeaderNewlines(opts.replyTo) : targetEmail;
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    try {
      const fromAddress = stripHeaderNewlines(
        process.env.CONTACT_FROM_EMAIL?.trim() || "TubeWave Studio <onboarding@resend.dev>"
      );
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [targetEmail],
          reply_to: safeReplyTo,
          subject: opts.subject,
          text: opts.text,
          html: opts.html
        }),
        signal: AbortSignal.timeout(8e3)
      });
      if (response.ok) {
        console.log(`[${opts.logTag}] Email notification sent via Resend.`);
        return true;
      }
      console.warn(`[${opts.logTag}] Resend returned HTTP ${response.status}.`);
    } catch (err) {
      console.warn(
        `[${opts.logTag}] Resend delivery error:`,
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  }
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    try {
      const smtpHost = stripHeaderNewlines(process.env.SMTP_HOST?.trim() || "smtp.gmail.com");
      const parsedPort = Number(process.env.SMTP_PORT?.trim() || "465");
      const smtpPort = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
      const rawFrom = process.env.CONTACT_FROM_EMAIL?.trim() || "";
      const cleanSmtpUser = stripHeaderNewlines(smtpUser).replace(/[<>]/g, "");
      const smtpUserDomain = cleanSmtpUser.split("@")[1]?.toLowerCase() || "";
      const rawFromEmailMatch = rawFrom.match(/<([^>]+)>/)?.[1] || rawFrom;
      const rawFromDomain = rawFromEmailMatch.split("@")[1]?.trim().toLowerCase() || "";
      const alignedFrom = rawFrom && rawFromDomain && rawFromDomain === smtpUserDomain ? stripHeaderNewlines(rawFrom) : `TubeWave Studio <${cleanSmtpUser}>`;
      await sendViaNativeSmtp({
        host: smtpHost,
        port: smtpPort,
        user: stripHeaderNewlines(smtpUser),
        pass: smtpPass,
        fromHeader: alignedFrom,
        envelopeFrom: cleanSmtpUser,
        to: targetEmail,
        replyTo: safeReplyTo,
        subject: opts.subject,
        text: opts.text,
        html: opts.html
      });
      console.log(`[${opts.logTag}] Email notification sent via SMTP.`);
      return true;
    } catch (err) {
      console.warn(
        `[${opts.logTag}] SMTP delivery error:`,
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  }
  if (!resendApiKey && !(smtpUser && smtpPass)) {
    console.info(
      `[${opts.logTag}] Email forwarding is not configured yet. Add RESEND_API_KEY or SMTP_USER + SMTP_PASS in Secrets/Env to forward alerts to your inbox.`
    );
  }
  return false;
}
async function sendEnquiryNotificationEmail(enquiry) {
  const safeNameHeader = stripHeaderNewlines(enquiry.name);
  const subject = `New TubeWave Studio Demo Enquiry \u2014 ${safeNameHeader}`;
  const text = [
    "New demo enquiry received from TubeWave Studio:",
    "",
    `Name: ${enquiry.name}`,
    `Phone Number: ${enquiry.number}`,
    `Email: ${enquiry.email}`,
    `Submitted At: ${enquiry.createdAt}`,
    `Enquiry ID: ${enquiry.id}`
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #bfdbfe;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(90deg,#1d4ed8,#f97316);padding:18px 24px;color:#ffffff;">
        <h2 style="margin:0;font-size:18px;">New TubeWave Studio Enquiry</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#fef3c7;">Captured from your public homepage form</p>
      </div>
      <div style="padding:22px 24px;background:#ffffff;color:#172554;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 10px;"><strong>Name:</strong> ${escapeHtml(enquiry.name)}</p>
        <p style="margin:0 0 10px;"><strong>Phone Number:</strong> ${escapeHtml(enquiry.number)}</p>
        <p style="margin:0 0 10px;"><strong>Email:</strong> ${escapeHtml(enquiry.email)}</p>
        <p style="margin:14px 0 0;font-size:12px;color:#475569;">Submitted: ${escapeHtml(enquiry.createdAt)} \xB7 ID: ${escapeHtml(enquiry.id)}</p>
      </div>
    </div>
  `.trim();
  return sendAdminNotificationEmail({
    subject,
    text,
    html,
    replyTo: enquiry.email,
    logTag: "TubeWave Enquiry"
  });
}
async function sendPendingApprovalNotificationEmail(user, dashboardUrl, displayNameInput) {
  const displayName = stripHeaderNewlines(
    (displayNameInput || "").trim().slice(0, 120) || user.email.split("@")[0] || "New User"
  );
  const safeEmail = stripHeaderNewlines(user.email);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const subject = `Approval Required \u2014 ${displayName} (${safeEmail})`;
  const text = [
    "A new user signed in to TubeWave Studio and is waiting for your approval:",
    "",
    `Name: ${displayName}`,
    `Email: ${safeEmail}`,
    `User ID: ${user.uid}`,
    `Signed In At: ${nowIso}`,
    "",
    `Approve or edit access in Admin User Management: ${dashboardUrl}`
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #bfdbfe;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(90deg,#1d4ed8,#f97316);padding:18px 24px;color:#ffffff;">
        <h2 style="margin:0;font-size:18px;">New User Approval Required</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#fef3c7;">Someone just signed in to TubeWave Studio and is waiting in Pending Approval</p>
      </div>
      <div style="padding:22px 24px;background:#ffffff;color:#172554;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 10px;"><strong>Name:</strong> ${escapeHtml(displayName)}</p>
        <p style="margin:0 0 10px;"><strong>Google Email:</strong> ${escapeHtml(safeEmail)}</p>
        <p style="margin:0 0 14px;font-size:12px;color:#475569;">Signed in: ${escapeHtml(nowIso)} \xB7 UID: ${escapeHtml(user.uid)}</p>
        <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:8px;">
          Open Admin User Management
        </a>
        <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
          Sign in with your admin Google account, open <strong>User Management</strong>, unlock with your admin password, and click <strong>Approve</strong>.
        </p>
      </div>
    </div>
  `.trim();
  return sendAdminNotificationEmail({
    subject,
    text,
    html,
    replyTo: safeEmail,
    logTag: "TubeWave Approval Alert"
  });
}
function wrapBase64(input) {
  const encoded = Buffer.from(input, "utf-8").toString("base64");
  return encoded.match(/.{1,76}/g)?.join("\r\n") ?? "";
}
function encodeRfc2047Subject(subject) {
  return `=?UTF-8?B?${Buffer.from(stripHeaderNewlines(subject), "utf-8").toString("base64")}?=`;
}
async function sendViaNativeSmtp(opts) {
  if (!opts.host || /\s/.test(opts.host)) {
    throw new Error("Invalid SMTP_HOST configuration.");
  }
  const useImplicitTls = opts.port === 465;
  const timeoutMs = 1e4;
  const senderDomain = opts.envelopeFrom.split("@")[1]?.replace(/[^a-zA-Z0-9.-]/g, "") || "gmail.com";
  const ehloHost = senderDomain && senderDomain !== "gmail.com" ? senderDomain : "reels-ai-pink.vercel.app";
  let socket = useImplicitTls ? tls.connect({
    host: opts.host,
    port: opts.port,
    servername: opts.host,
    rejectUnauthorized: true
  }) : net.createConnection({ host: opts.host, port: opts.port });
  const createReader = (sock) => {
    let buffer = "";
    const lineQueue = [];
    let waiter = null;
    let closedError = null;
    const fail = (err) => {
      closedError = err;
      if (waiter) {
        const current = waiter;
        waiter = null;
        current.reject(err);
      }
    };
    sock.setTimeout(timeoutMs, () => fail(new Error("SMTP connection timed out.")));
    sock.on("error", (err) => fail(err));
    sock.on("close", () => fail(new Error("SMTP connection closed unexpectedly.")));
    sock.on("data", (chunk) => {
      buffer += chunk.toString("utf-8");
      let idx = buffer.indexOf("\n");
      while (idx !== -1) {
        const line = buffer.slice(0, idx).replace(/\r$/, "");
        buffer = buffer.slice(idx + 1);
        if (waiter) {
          const current = waiter;
          waiter = null;
          current.resolve(line);
        } else {
          lineQueue.push(line);
        }
        idx = buffer.indexOf("\n");
      }
    });
    const nextLine = () => {
      if (lineQueue.length > 0) return Promise.resolve(lineQueue.shift());
      if (closedError) return Promise.reject(closedError);
      return new Promise((resolve, reject) => {
        waiter = { resolve, reject };
      });
    };
    const readResponse = async () => {
      const lines = [];
      let code = 0;
      while (true) {
        const line = await nextLine();
        lines.push(line);
        const match = /^(\d{3})([ -])/.exec(line);
        if (match) {
          code = Number(match[1]);
          if (match[2] === " ") break;
        }
      }
      return { code, message: lines.join("\n") };
    };
    const sendCommand = async (cmd, expectedCodes) => {
      await new Promise((resolve, reject) => {
        sock.write(`${cmd}\r
`, "utf-8", (err) => err ? reject(err) : resolve());
      });
      const resp = await readResponse();
      if (!expectedCodes.includes(resp.code)) {
        throw new Error(`SMTP error ${resp.code}`);
      }
    };
    return { readResponse, sendCommand };
  };
  try {
    await new Promise((resolve, reject) => {
      const connectEvent = useImplicitTls ? "secureConnect" : "connect";
      socket.once(connectEvent, () => resolve());
      socket.once("error", (err) => reject(err));
      socket.setTimeout(timeoutMs, () => reject(new Error("SMTP handshake timed out.")));
    });
    let io = createReader(socket);
    const greeting = await io.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting rejected (${greeting.code})`);
    }
    await io.sendCommand(`EHLO ${ehloHost}`, [250]);
    if (!useImplicitTls) {
      await io.sendCommand("STARTTLS", [220]);
      socket.removeAllListeners("data");
      socket.removeAllListeners("timeout");
      socket.removeAllListeners("error");
      socket.removeAllListeners("close");
      const upgraded = tls.connect({
        socket,
        servername: opts.host,
        rejectUnauthorized: true
      });
      await new Promise((resolve, reject) => {
        upgraded.once("secureConnect", () => resolve());
        upgraded.once("error", (err) => reject(err));
        upgraded.setTimeout(timeoutMs, () => reject(new Error("STARTTLS handshake timed out.")));
      });
      socket = upgraded;
      io = createReader(socket);
      await io.sendCommand(`EHLO ${ehloHost}`, [250]);
    }
    await io.sendCommand("AUTH LOGIN", [334]);
    await io.sendCommand(Buffer.from(opts.user, "utf-8").toString("base64"), [334]);
    await io.sendCommand(Buffer.from(opts.pass, "utf-8").toString("base64"), [235]);
    await io.sendCommand(`MAIL FROM:<${opts.envelopeFrom}>`, [250]);
    await io.sendCommand(`RCPT TO:<${opts.to.replace(/[<>]/g, "")}>`, [250, 251]);
    await io.sendCommand("DATA", [354]);
    const boundary = `tp_${crypto.randomBytes(12).toString("hex")}`;
    const messageId = `<${crypto.randomBytes(12).toString("hex")}@${senderDomain}>`;
    const mimePayload = [
      `Date: ${(/* @__PURE__ */ new Date()).toUTCString()}`,
      `Message-ID: ${messageId}`,
      `From: ${stripHeaderNewlines(opts.fromHeader)}`,
      `To: <${opts.to.replace(/[<>]/g, "")}>`,
      `Reply-To: <${opts.replyTo.replace(/[<>]/g, "")}>`,
      `Subject: ${encodeRfc2047Subject(opts.subject)}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      wrapBase64(opts.text),
      "",
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      wrapBase64(opts.html),
      "",
      `--${boundary}--`,
      "."
    ].join("\r\n");
    await io.sendCommand(mimePayload, [250]);
    try {
      await io.sendCommand("QUIT", [221, 250]);
    } catch {
    }
  } finally {
    if (!socket.destroyed) {
      socket.destroy();
    }
  }
}
var FALLBACK_SESSION_KEY = crypto.randomBytes(32);
function getSessionSigningKey() {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  const envPass = process.env.APP_PASSWORD?.trim();
  if (envPass) {
    return crypto.createHash("sha256").update(`tubepilot-session:${envPass}`).digest();
  }
  return FALLBACK_SESSION_KEY;
}
function issueClaimedHashToken(passwordHash) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: "claimed-hash",
      hash: passwordHash,
      exp: Date.now() + 365 * 24 * 60 * 60 * 1e3
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSigningKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyClaimedHashToken(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", getSessionSigningKey()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf-8")
    );
    if (typeof parsed.exp === "number" && parsed.exp > Date.now() && typeof parsed.hash === "string") {
      return parsed.hash;
    }
  } catch {
  }
  return null;
}
function extractClaimedHash(req) {
  const custom = req.headers["x-claimed-hash"];
  if (typeof custom === "string" && custom.trim()) {
    return verifyClaimedHashToken(custom.trim());
  }
  return null;
}
function readClaimedHash(req) {
  if (claimedPasswordHashMemory) {
    return claimedPasswordHashMemory;
  }
  if (req) {
    const verified = extractClaimedHash(req);
    if (verified) {
      claimedPasswordHashMemory = verified;
      return verified;
    }
  }
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, "utf-8"));
      if (typeof parsed.passwordHash === "string" && parsed.passwordHash.includes(":")) {
        claimedPasswordHashMemory = parsed.passwordHash;
        return parsed.passwordHash;
      }
    }
  } catch {
  }
  return null;
}
function writeClaimedHash(passwordHash) {
  claimedPasswordHashMemory = passwordHash;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(
      AUTH_FILE,
      JSON.stringify({ passwordHash, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }, null, 2),
      "utf-8"
    );
  } catch {
  }
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyScryptPassword(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function verifyEnvPassword(input, expected) {
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}
function issueSessionToken() {
  const payload = Buffer.from(
    JSON.stringify({
      sub: "studio-admin",
      exp: Date.now() + 12 * 60 * 60 * 1e3
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSigningKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifySessionToken(token) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac("sha256", getSessionSigningKey()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf-8")
    );
    return typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}
function extractAppSessionToken(req) {
  const custom = req.headers["x-app-session"];
  if (typeof custom === "string" && custom.trim()) {
    return custom.trim();
  }
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim() || null;
  }
  return null;
}
function getAuthMode(req) {
  if (process.env.APP_PASSWORD?.trim()) return "env";
  if (readClaimedHash(req)) return "claimed";
  return "setup_required";
}
function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function isTransientGeminiError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand") || msg.includes("overloaded") || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("GEMINI_TIMEOUT") || msg.includes("DEADLINE_EXCEEDED") || msg.includes("504");
}
async function withTimeout(promise, ms, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`GEMINI_TIMEOUT:${label}`)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
    promise.catch(() => {
    });
  }
}
async function generateContentWithFallback(ai, params, options) {
  const perAttemptTimeoutMs = options?.perAttemptTimeoutMs ?? 12e3;
  const maxTotalMs = options?.maxTotalMs ?? 45e3;
  const startedAt = Date.now();
  const attempts = options?.fastFallback ? [
    { model: "gemini-3.5-flash-lite", delayMs: 0 },
    { model: "gemini-helium", delayMs: 150 },
    { model: "gemini-4-hydrogen", delayMs: 150 }
  ] : [
    { model: "gemini-4-hydrogen", delayMs: 0 },
    { model: "gemini-helium", delayMs: 250 },
    { model: "gemini-3.5-flash-lite", delayMs: 250 }
  ];
  let lastErr;
  for (const attempt of attempts) {
    const remainingMs = maxTotalMs - (Date.now() - startedAt);
    if (remainingMs <= 1500) {
      break;
    }
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const attemptMs = Math.max(
        2e3,
        Math.min(perAttemptTimeoutMs, maxTotalMs - (Date.now() - startedAt))
      );
      return await withTimeout(
        ai.models.generateContent({
          ...params,
          model: attempt.model
        }),
        attemptMs,
        attempt.model
      );
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err)) {
        throw err;
      }
    }
  }
  throw lastErr || new Error("AI request timed out. Please try again.");
}
function sanitizeOwnedWorkspace(data) {
  const rawChannels = Array.isArray(data?.channels) ? data.channels : [];
  const ownedChannels = rawChannels.filter(
    (c) => Boolean(
      c && typeof c.id === "string" && c.isAuthorizedOwned === true && typeof c.youtubeChannelId === "string" && c.youtubeChannelId.trim().length > 0 && !c.isTemporaryPreview
    )
  );
  const allowedIds = new Set(ownedChannels.map((c) => c.id));
  const rawPosts = Array.isArray(data?.posts) ? data.posts : [];
  const ownedPosts = rawPosts.filter(
    (p) => Boolean(p && typeof p.id === "string" && allowedIds.has(p.channelId))
  );
  return { channels: ownedChannels, posts: ownedPosts };
}
function getUserWorkspaceFile(uid) {
  if (!SAFE_UID_REGEX.test(uid)) return null;
  return path.join(WORKSPACES_DIR, `${uid}.json`);
}
function readUserDb(uid) {
  if (!SAFE_UID_REGEX.test(uid)) {
    return { channels: [], posts: [] };
  }
  const cached = userWorkspaces.get(uid);
  if (cached) {
    return sanitizeOwnedWorkspace(cached);
  }
  const filePath = getUserWorkspaceFile(uid);
  if (filePath) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf-8");
        const sanitized = sanitizeOwnedWorkspace(JSON.parse(raw));
        userWorkspaces.set(uid, sanitized);
        return sanitized;
      }
    } catch {
    }
  }
  const empty = { channels: [], posts: [] };
  userWorkspaces.set(uid, empty);
  return empty;
}
function writeUserDb(uid, data) {
  if (!SAFE_UID_REGEX.test(uid)) return;
  const sanitized = sanitizeOwnedWorkspace(data);
  userWorkspaces.set(uid, sanitized);
  const filePath = getUserWorkspaceFile(uid);
  if (!filePath) return;
  try {
    if (!fs.existsSync(WORKSPACES_DIR)) {
      fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(sanitized, null, 2), "utf-8");
  } catch {
  }
}
function formatGeminiError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("GEMINI_API_KEY")) {
    return { status: 400, message: msg };
  }
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API key error or permission denied. Please verify your key in Settings > Secrets."
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment or check your billing tier in Settings > Secrets."
    };
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand") || msg.includes("overloaded")) {
    return {
      status: 503,
      message: "The AI service is temporarily busy due to high demand. Please wait a few seconds and try again."
    };
  }
  if (msg.includes("GEMINI_TIMEOUT") || msg.includes("DEADLINE_EXCEEDED")) {
    return {
      status: 504,
      message: "The SEO audit took longer than expected and timed out. Please try again in a few seconds."
    };
  }
  return { status: 500, message: msg || "Unexpected AI service error" };
}
function createApiApp() {
  const app2 = express();
  app2.use(express.json({ limit: "10mb" }));
  async function requireVerifiedAdmin(req, res) {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      res.status(401).json({ error: "Please sign in with your verified Google account." });
      return null;
    }
    if (!user.emailVerified || user.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: "Super Admin access required." });
      return null;
    }
    const access = await resolveAccountAccess(user);
    req.firebaseUser = user;
    req.accountAccess = access;
    return user;
  }
  app2.get("/api/app-auth/status", async (req, res) => {
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;
    const mode = getAuthMode(req);
    const unlocked = mode !== "setup_required" && verifySessionToken(extractAppSessionToken(req));
    res.json({ mode, unlocked });
  });
  app2.post("/api/app-auth/setup", async (req, res) => {
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;
    if (setupInProgress) {
      res.status(409).json({ error: "Admin password setup already in progress." });
      return;
    }
    setupInProgress = true;
    try {
      if (getAuthMode(req) !== "setup_required") {
        res.status(409).json({
          error: "Admin password has already been configured. Please enter it to unlock."
        });
        return;
      }
      const { password } = req.body ?? {};
      if (typeof password !== "string" || password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: "Admin password must be between 6 and 128 characters."
        });
        return;
      }
      const hashed = hashPassword(password);
      writeClaimedHash(hashed);
      const token = issueSessionToken();
      const claimedHashToken = issueClaimedHashToken(hashed);
      res.json({ token, claimedHashToken, mode: "claimed" });
    } finally {
      setupInProgress = false;
    }
  });
  app2.post("/api/app-auth/login", async (req, res) => {
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;
    const rateKey = `admin:${admin.uid}`;
    if (!checkAdminLoginRateLimit(rateKey)) {
      res.status(429).json({
        error: "Too many admin password attempts. Please wait 15 minutes and try again."
      });
      return;
    }
    const mode = getAuthMode(req);
    if (mode === "setup_required") {
      res.status(400).json({ error: "Admin password has not been set yet." });
      return;
    }
    const { password } = req.body ?? {};
    if (typeof password !== "string" || password.length === 0) {
      res.status(400).json({ error: "Enter the admin password." });
      return;
    }
    const envPass = process.env.APP_PASSWORD?.trim();
    const storedHash = readClaimedHash(req);
    const valid = envPass ? verifyEnvPassword(password, envPass) : storedHash ? verifyScryptPassword(password, storedHash) : false;
    if (!valid) {
      res.status(401).json({ error: "Incorrect admin password." });
      return;
    }
    adminLoginRateMap.delete(rateKey);
    const token = issueSessionToken();
    const claimedHashToken = storedHash ? issueClaimedHashToken(storedHash) : void 0;
    res.json({ token, claimedHashToken, mode });
  });
  app2.post("/api/app-auth/change", async (req, res) => {
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;
    if (!verifySessionToken(extractAppSessionToken(req))) {
      res.status(401).json({ error: "Admin password authentication required." });
      return;
    }
    if (process.env.APP_PASSWORD?.trim()) {
      res.status(400).json({
        error: "Admin password is controlled by the APP_PASSWORD environment variable."
      });
      return;
    }
    const stored = readClaimedHash(req);
    const { currentPassword, newPassword } = req.body ?? {};
    if (!stored || typeof currentPassword !== "string" || !verifyScryptPassword(currentPassword, stored)) {
      res.status(401).json({ error: "Current admin password is incorrect." });
      return;
    }
    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: "New password must be between 6 and 128 characters." });
      return;
    }
    const newHashed = hashPassword(newPassword);
    writeClaimedHash(newHashed);
    const token = issueSessionToken();
    const claimedHashToken = issueClaimedHashToken(newHashed);
    res.json({ token, claimedHashToken, mode: "claimed" });
  });
  app2.post("/api/contact", async (req, res) => {
    const clientIp = req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
    if (!checkContactRateLimit(clientIp)) {
      res.status(429).json({ error: "Too many submissions. Please try again in a few minutes." });
      return;
    }
    const body = req.body ?? {};
    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    const rawNumber = typeof body.number === "string" ? body.number.trim() : "";
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    if (!rawName || !rawNumber || !rawEmail) {
      res.status(400).json({ error: "Name, number, and email are required." });
      return;
    }
    if (rawName.length > 120 || rawNumber.length > 40 || rawEmail.length > 200) {
      res.status(400).json({ error: "One or more fields exceed the allowed length." });
      return;
    }
    if (!SIMPLE_EMAIL_REGEX.test(rawEmail)) {
      res.status(400).json({ error: "Please provide a valid email address." });
      return;
    }
    const enquiry = {
      id: `enq-${Date.now()}`,
      name: stripHeaderNewlines(rawName),
      number: stripHeaderNewlines(rawNumber),
      email: stripHeaderNewlines(rawEmail),
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      emailSent: false
    };
    persistEnquiry(enquiry);
    console.log("[TubeWave Enquiry Captured]", {
      id: enquiry.id,
      createdAt: enquiry.createdAt
    });
    const emailSent = await sendEnquiryNotificationEmail(enquiry);
    if (emailSent) {
      enquiry.emailSent = true;
      persistEnquiry(enquiry);
    }
    res.json({ ok: true, message: "Enquiry received successfully." });
  });
  app2.post(
    "/api/admin/notify-pending-approval",
    async (req, res) => {
      const user = await verifyFirebaseIdToken(req);
      if (!user) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const access = await resolveAccountAccess(user, { bypassCache: true });
      if (access.isAdmin || access.isActive || access.status !== "pending") {
        res.json({ ok: true, sent: false, skipped: "not_pending" });
        return;
      }
      const now = Date.now();
      const lastSent = pendingApprovalEmailSentAt.get(user.uid) ?? 0;
      if (now - lastSent < PENDING_APPROVAL_EMAIL_COOLDOWN_MS) {
        res.json({ ok: true, sent: false, skipped: "cooldown" });
        return;
      }
      let dashboardUrl = "https://testdigital.store/login";
      const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : "";
      if (/^https:\/\/(testdigital\.store|www\.testdigital\.store|reels-ai-pink\.vercel\.app|[a-z0-9-]+\.run\.app)$/i.test(
        originHeader
      )) {
        dashboardUrl = `${originHeader}/login`;
      }
      pendingApprovalEmailSentAt.set(user.uid, now);
      if (pendingApprovalEmailSentAt.size > 1e3) {
        for (const [uidKey, ts] of pendingApprovalEmailSentAt.entries()) {
          if (now - ts >= PENDING_APPROVAL_EMAIL_COOLDOWN_MS) {
            pendingApprovalEmailSentAt.delete(uidKey);
          }
        }
      }
      const rawDisplayName = typeof req.body?.displayName === "string" ? (req.body.displayName || "").trim().slice(0, 120) : "";
      const sent = await sendPendingApprovalNotificationEmail(
        user,
        dashboardUrl,
        rawDisplayName
      );
      if (!sent) {
        pendingApprovalEmailSentAt.delete(user.uid);
      }
      res.json({ ok: true, sent });
    }
  );
  app2.use("/api", async (req, res, next) => {
    if (req.path.startsWith("/app-auth/") || req.path === "/contact" && req.method === "POST" || req.path.startsWith("/youtube/search-channels") || req.path.startsWith("/youtube/preview-channel")) {
      const user2 = await verifyFirebaseIdToken(req);
      if (user2) {
        req.firebaseUser = user2;
        const access2 = await resolveAccountAccess(user2);
        req.accountAccess = access2;
      }
      next();
      return;
    }
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      res.status(401).json({ error: "Please sign in with Google to use TubeWave Studio." });
      return;
    }
    const access = await resolveAccountAccess(user);
    if (!access.isActive) {
      res.status(403).json({
        error: access.reason || "Your account does not currently have active access."
      });
      return;
    }
    req.firebaseUser = user;
    req.accountAccess = access;
    next();
  });
  app2.get("/api/contact", (req, res) => {
    if (!req.firebaseUser?.emailVerified || req.firebaseUser.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: "Super Admin access required." });
      return;
    }
    if (!verifySessionToken(extractAppSessionToken(req))) {
      res.status(401).json({ error: "Admin password authentication required." });
      return;
    }
    const diskList = loadEnquiriesFromDisk();
    const seen = /* @__PURE__ */ new Set();
    const merged = [];
    for (const item of [...memoryEnquiries, ...diskList]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    merged.sort((a, b) => b.createdAt > a.createdAt ? 1 : -1);
    res.json({ enquiries: merged });
  });
  app2.get("/api/workspace", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    res.json({ channels: db.channels, posts: db.posts });
  });
  app2.post("/api/channels", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const body = req.body;
    if (!body.youtubeChannelId || !body.isAuthorizedOwned || body.isTemporaryPreview) {
      res.status(403).json({
        error: "Only YouTube channels owned or managed by your Google account can be saved."
      });
      return;
    }
    if (!body.name?.trim()) {
      res.status(400).json({ error: "Channel name is required." });
      return;
    }
    const db = readUserDb(uid);
    const newChannel = {
      id: body.id || `yt-${body.youtubeChannelId}`,
      youtubeChannelId: body.youtubeChannelId,
      isAuthorizedOwned: true,
      name: body.name.trim(),
      handle: body.handle?.trim() || `@${body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "")}`,
      niche: body.niche?.trim() || "Creator & Educational Video",
      targetAudience: body.targetAudience?.trim() || "General YouTube viewers",
      brandVoice: body.brandVoice?.trim() || "Clear, insightful, and engaging",
      avatarUrl: body.avatarUrl || "/src/assets/images/channel_avatar_tech_1795938058741.jpg",
      subscriberCount: body.subscriberCount?.trim() || "New",
      uploadSchedule: body.uploadSchedule?.trim() || "Weekly \xB7 Thursdays 15:00 UTC",
      defaultLinks: body.defaultLinks ?? "",
      defaultHashtags: Array.isArray(body.defaultHashtags) ? body.defaultHashtags : [],
      keywordPillars: Array.isArray(body.keywordPillars) ? body.keywordPillars : [],
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.channels.push(newChannel);
    writeUserDb(uid, db);
    res.status(201).json(newChannel);
  });
  app2.patch("/api/channels/:id", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    const idx = db.channels.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.json({ ...req.body, id: req.params.id });
      return;
    }
    const updated = {
      ...db.channels[idx],
      ...req.body,
      id: db.channels[idx].id,
      youtubeChannelId: db.channels[idx].youtubeChannelId,
      isAuthorizedOwned: true,
      isTemporaryPreview: false
    };
    db.channels[idx] = updated;
    writeUserDb(uid, db);
    res.json(updated);
  });
  app2.delete("/api/channels/:id", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    db.channels = db.channels.filter((c) => c.id !== req.params.id);
    db.posts = db.posts.filter((p) => p.channelId !== req.params.id);
    writeUserDb(uid, db);
    res.json({ ok: true });
  });
  app2.post("/api/posts", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    const body = req.body;
    if (!body.channelId) {
      res.status(400).json({ error: "channelId is required." });
      return;
    }
    if (!db.channels.some((c) => c.id === body.channelId)) {
      res.status(403).json({ error: "Posts can only be saved to your own connected channels." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const isShort = body.format === "short";
    const newPost = {
      id: body.id || `post-${Date.now()}`,
      channelId: body.channelId,
      title: body.title?.trim() || (isShort ? "Untitled YouTube Short Draft" : "Untitled 16:9 Video Draft"),
      altTitles: Array.isArray(body.altTitles) ? body.altTitles : [],
      topicBrief: body.topicBrief ?? "",
      status: body.status ?? "draft",
      format: isShort ? "short" : "long_form",
      scheduledFor: body.scheduledFor || new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16),
      description: body.description ?? "",
      chapters: Array.isArray(body.chapters) ? body.chapters : isShort ? [
        { time: "00:00", label: "Scroll-stop hook (0\u20132s)" },
        { time: "00:05", label: "Core payoff / fast demo" },
        { time: "00:40", label: "Loop ending & comment CTA" }
      ] : [],
      tags: Array.isArray(body.tags) ? body.tags : [],
      hashtags: Array.isArray(body.hashtags) ? body.hashtags : isShort ? ["#Shorts"] : [],
      pinnedComment: body.pinnedComment ?? "",
      thumbnail: body.thumbnail ?? {
        bgImageUrl: "/src/assets/images/thumb_bg_studio_1795938059963.jpg",
        headline: isShort ? "WATCH THIS" : "NEW VIDEO",
        subheadline: isShort ? "IN 45 SECONDS" : "FULL GUIDE",
        kicker: isShort ? "YOUTUBE SHORT" : "16:9 EDITION",
        accentColor: "#DC2626",
        textAlignment: isShort ? "center" : "left",
        scrimOpacity: 58,
        durationLabel: isShort ? "0:45" : "10:00",
        fontScale: 1
      },
      seoNotes: Array.isArray(body.seoNotes) ? body.seoNotes : [],
      updatedAt: now
    };
    db.posts.unshift(newPost);
    writeUserDb(uid, db);
    res.status(201).json(newPost);
  });
  app2.patch("/api/posts/:id", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    const idx = db.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.json({
        ...req.body,
        id: req.params.id,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      return;
    }
    const updated = {
      ...db.posts[idx],
      ...req.body,
      id: db.posts[idx].id,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.posts[idx] = updated;
    writeUserDb(uid, db);
    res.json(updated);
  });
  app2.delete("/api/posts/:id", (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const db = readUserDb(uid);
    db.posts = db.posts.filter((p) => p.id !== req.params.id);
    writeUserDb(uid, db);
    res.json({ ok: true });
  });
  app2.post("/api/ai/optimize-post", async (req, res) => {
    try {
      const { channel, topicBrief, currentTitle, format, targetKeywords } = req.body;
      if (!topicBrief?.trim() && !currentTitle?.trim()) {
        res.status(400).json({ error: "Provide a topic brief or working title to optimize." });
        return;
      }
      const isShort = format === "short";
      const ai = getAiClient();
      const prompt = `You are an elite YouTube growth strategist and SEO copywriter.
Optimize a complete, high-retention YouTube upload package tailored specifically for ${isShort ? "a 9:16 vertical YouTube Short (under 60 seconds)" : "a 16:9 landscape long-form YouTube Video"}.

Channel Name: ${channel?.name || "Creator Channel"} (${channel?.handle || "@creator"})
Channel Niche: ${channel?.niche || "General"}
Target Audience: ${channel?.targetAudience || "YouTube viewers"}
Brand Voice: ${channel?.brandVoice || "Clear and engaging"}
Core Channel Keywords: ${(channel?.keywordPillars || []).join(", ")}
Video Format: ${isShort ? "YouTube Short (9:16 vertical, <= 60s)" : "Long-form YouTube Video (16:9 landscape)"}
Working Title: ${currentTitle || "(none yet)"}
Topic Brief / Script Notes: ${topicBrief || "(none provided)"}
Priority Target Keywords: ${targetKeywords || "(auto-select highest performing)"}

Requirements:
${isShort ? `1. recommendedTitle: Ultra-punchy Shorts feed title strictly <= 50 characters so nothing truncates alongside #Shorts.
2. altTitles: 3 distinct high-curiosity Shorts A/B title variations (each <= 52 chars).
3. seoDescription: Tight, high-impact Shorts description whose first 100 characters pack the primary search keyword and curiosity hook (Shorts feed only displays ~100 chars initially), followed by 1 concise value takeaway paragraph and a replay/comment CTA. Do NOT include timestamps inside seoDescription.
4. chapters: Exactly 3 fast-paced Shorts retention beats starting at 00:00 (e.g., 00:00 2-Second Hook, 00:05 Core Reveal/Action, 00:40 Seamless Loop & CTA).
5. tags: 14 to 18 high-performing Shorts discovery tags (including "shorts", niche short-form queries, and long-tail keywords) keeping comma-joined length between 320 and 480 characters (strictly under 500).
6. hashtags: Exactly 3 hashtags where the FIRST hashtag MUST be "#Shorts" followed by 2 niche discovery hashtags (starting with #).
7. pinnedComment: A short, low-friction poll or 1-word answer prompt designed to keep viewers reading comments while the Short loops for extra watch time.
8. thumbnailHeadline: 1-2 ultra-bold uppercase words (max 14 chars) centered for 9:16 vertical Shorts cover legibility.
9. thumbnailSubheadline: 2 punchy words (max 16 chars) creating tension with the title.
10. thumbnailKicker: Short 2-word vertical badge label (max 14 chars).
11. seoNotes: 3 concise rationales covering 2-second hook retention, Shorts shelf #Shorts indexing, and loop/comment velocity.` : `1. recommendedTitle: High-CTR, natural, curiosity/value-driven 16:9 search & browse title strictly <= 60 characters so it does not truncate in feeds.
2. altTitles: 3 distinct A/B test title variations (each <= 65 chars).
3. seoDescription: A compelling YouTube description whose first 150 characters hook the viewer AND front-load the primary search keyword naturally. Include 2 crisp paragraphs explaining what viewers will gain plus a natural subscribe/comment CTA. Do NOT include chapter timestamps inside seoDescription (return chapters separately).
4. chapters: 5-6 clear timestamp chapters starting at 00:00 that use searchable topic labels.
5. tags: 14 to 18 high-performing YouTube tags mixing broad category terms, mid-tail phrases, and long-tail search queries. Keep total comma-joined character length between 340 and 480 characters (strictly under YouTube's 500-character limit).
6. hashtags: Exactly 3 relevant searchable hashtags (starting with #) to appear above the title.
7. pinnedComment: A conversation-starting pinned comment tailored to spark thoughtful discussion right after publishing.
8. thumbnailHeadline: 2-3 punchy uppercase words (max 18 chars) that complement (never repeat verbatim) the title for a 1280x720 16:9 thumbnail.
9. thumbnailSubheadline: 2-3 supporting words (max 20 chars).
10. thumbnailKicker: Short 2-word context label (max 16 chars).
11. seoNotes: 3 concise, actionable rationales explaining the search keyword placement, 16:9 CTR curiosity gap, and retention chapter flow.`}`;
      const response = await generateContentWithFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedTitle: { type: Type.STRING },
              altTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
              seoDescription: { type: Type.STRING },
              chapters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    label: { type: Type.STRING }
                  },
                  required: ["time", "label"]
                }
              },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
              pinnedComment: { type: Type.STRING },
              thumbnailHeadline: { type: Type.STRING },
              thumbnailSubheadline: { type: Type.STRING },
              thumbnailKicker: { type: Type.STRING },
              seoNotes: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: [
              "recommendedTitle",
              "altTitles",
              "seoDescription",
              "chapters",
              "tags",
              "hashtags",
              "pinnedComment",
              "thumbnailHeadline",
              "thumbnailSubheadline",
              "thumbnailKicker",
              "seoNotes"
            ]
          }
        }
      });
      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  app2.post("/api/ai/trending-tags", async (req, res) => {
    try {
      const { niche, topic, channelName, format } = req.body;
      if (!topic?.trim()) {
        res.status(400).json({ error: "Provide a video topic to research live search trends." });
        return;
      }
      const isShort = format === "short";
      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        contents: `Research current high-performing ${isShort ? "YouTube Shorts (vertical under 60s)" : "16:9 YouTube search & browse"} queries, trending angles, and keyword tags for a video about "${topic}" in the "${niche || "creator"}" niche (channel: ${channelName || "YouTube Creator"}).

Return a JSON object with:
- "summary": A crisp 2-sentence overview of what ${isShort ? "Shorts viewers" : "YouTube viewers"} are actively searching for right now on this topic.
- "suggestions": An array of 12 tag objects, each with:
  - "tag": exact lowercase YouTube search tag (2-5 words)
  - "intent": one of "high_volume", "long_tail", or "trending"
  - "rationale": concise 6-10 word explanation of why this tag captures ${isShort ? "Shorts shelf or search traffic" : "search or suggested video traffic"}`,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    tag: { type: Type.STRING },
                    intent: { type: Type.STRING },
                    rationale: { type: Type.STRING }
                  },
                  required: ["tag", "intent", "rationale"]
                }
              }
            },
            required: ["summary", "suggestions"]
          }
        }
      });
      const parsed = JSON.parse((response.text ?? "{}").trim());
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingSources = chunks.map((c) => c.web).filter((w) => Boolean(w?.uri)).map((w) => ({ uri: w.uri, title: w.title || w.uri })).slice(0, 5);
      res.json({
        summary: parsed.summary || "",
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        groundingSources
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  app2.post("/api/ai/thumbnail-critique", async (req, res) => {
    try {
      const { title, headline, subheadline, kicker, niche, format } = req.body;
      const isShort = format === "short";
      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        contents: `Evaluate this ${isShort ? "9:16 YouTube Short vertical cover" : "16:9 YouTube video thumbnail"} packaging for click-through rate (CTR) and mobile legibility:
Niche: ${niche || "Creator"}
Format: ${isShort ? "9:16 YouTube Short (1080x1920 vertical safe zone)" : "16:9 Landscape Video (1280x720)"}
Video Title: "${title}"
Thumbnail Kicker: "${kicker}"
Thumbnail Headline: "${headline}"
Thumbnail Subheadline: "${subheadline}"

Check whether the cover/thumbnail creates a curiosity gap instead of repeating the title word-for-word, and whether the text is short enough to read ${isShort ? "inside a narrow vertical Shorts shelf card (~120px wide) without colliding with Shorts UI overlays" : "at mobile browse feed width (~160px wide)"}.
Return JSON with:
- "verdict": 2-sentence critique of the title + visual packaging
- "improvements": 3 concrete actionable tweaks
- "variants": 3 punchier 2-3 word headline + subheadline alternatives`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              variants: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    headline: { type: Type.STRING },
                    subheadline: { type: Type.STRING },
                    angle: { type: Type.STRING }
                  },
                  required: ["headline", "subheadline", "angle"]
                }
              }
            },
            required: ["verdict", "improvements", "variants"]
          }
        }
      });
      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  app2.post("/api/ai/agent", async (req, res) => {
    try {
      const {
        message,
        activeChannelId,
        channel: providedChannel,
        posts: providedPosts,
        history
      } = req.body;
      if (!message?.trim()) {
        res.status(400).json({ error: "Message is required." });
        return;
      }
      const uid = req.firebaseUser?.uid || "";
      const db = readUserDb(uid);
      let activeChannel = providedChannel || db.channels.find((c) => c.id === activeChannelId) || db.channels[0];
      if (!activeChannel) {
        res.status(400).json({ error: "Connect an owned channel or preview a channel first." });
        return;
      }
      let channelPosts = Array.isArray(providedPosts) ? [...providedPosts] : db.posts.filter((p) => p.channelId === activeChannel.id);
      const createdPosts = [];
      const updatedPosts = [];
      let updatedChannel = null;
      const createVideoPostDecl = {
        name: "create_video_post",
        description: "Create a new YouTube video post (draft or scheduled) in the active channel with SEO title, description, tags, and thumbnail text.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "SEO-optimized video title (<=60 chars)" },
            topicBrief: { type: Type.STRING, description: "Brief summary of video angle" },
            status: {
              type: Type.STRING,
              description: 'Post status: "draft" or "scheduled"'
            },
            format: {
              type: Type.STRING,
              description: 'Video format: "long_form" or "short"'
            },
            scheduledFor: {
              type: Type.STRING,
              description: "ISO local datetime string YYYY-MM-DDTHH:mm"
            },
            description: {
              type: Type.STRING,
              description: "SEO-optimized video description with strong first 150 chars"
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "10-16 high-performing YouTube tags"
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "3 hashtags starting with #"
            },
            thumbnailHeadline: {
              type: Type.STRING,
              description: "2-3 punchy uppercase words for the thumbnail"
            },
            thumbnailSubheadline: {
              type: Type.STRING,
              description: "2-3 supporting words for the thumbnail"
            }
          },
          required: ["title", "topicBrief", "description", "tags", "thumbnailHeadline"]
        }
      };
      const updateVideoPostDecl = {
        name: "update_video_post",
        description: "Update an existing video post title, description, tags, status, or scheduled date.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            postId: { type: Type.STRING, description: "Exact ID of the video post to update" },
            title: { type: Type.STRING },
            status: { type: Type.STRING, description: '"draft", "scheduled", or "published"' },
            scheduledFor: { type: Type.STRING },
            description: { type: Type.STRING },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            thumbnailHeadline: { type: Type.STRING }
          },
          required: ["postId"]
        }
      };
      const updateChannelStrategyDecl = {
        name: "update_channel_strategy",
        description: "Update the active YouTube channel keyword pillars, upload schedule, or brand voice.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            uploadSchedule: { type: Type.STRING },
            brandVoice: { type: Type.STRING },
            keywordPillars: { type: Type.ARRAY, items: { type: Type.STRING } }
          }
        }
      };
      const ai = getAiClient();
      const systemContext = `You are TubeWave Page Agent, an operational YouTube channel manager and SEO strategist.
Active Channel: ${activeChannel.name} (${activeChannel.handle}) [ID: ${activeChannel.id}]
Niche: ${activeChannel.niche}
Audience: ${activeChannel.targetAudience}
Brand Voice: ${activeChannel.brandVoice}
Upload Schedule: ${activeChannel.uploadSchedule}
Keyword Pillars: ${activeChannel.keywordPillars.join(", ")}

Current Posts in Channel (${channelPosts.length}):
${channelPosts.map(
        (p) => `- [${p.id}] "${p.title}" | status=${p.status} | format=${p.format} | scheduled=${p.scheduledFor} | tags=${p.tags.length} | thumb="${p.thumbnail.headline}"`
      ).join("\n")}

When the user asks you to create videos, schedule posts, rewrite descriptions/tags, or update channel strategy, invoke the provided tools directly so the workspace updates in real time. Use googleSearch when researching current trends or timely topic ideas. Keep replies concise, direct, and actionable.`;
      const conversationContents = [
        ...(history || []).slice(-6).map((h) => ({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.content }]
        })),
        { role: "user", parts: [{ text: message }] }
      ];
      const tools = [
        { googleSearch: {} },
        {
          functionDeclarations: [
            createVideoPostDecl,
            updateVideoPostDecl,
            updateChannelStrategyDecl
          ]
        }
      ];
      const toolConfig = { includeServerSideToolInvocations: true };
      const response1 = await generateContentWithFallback(ai, {
        contents: conversationContents,
        config: {
          systemInstruction: systemContext,
          tools,
          toolConfig
        }
      });
      const actionsPerformed = [];
      const previousContent = response1.candidates?.[0]?.content;
      const functionCalls = response1.functionCalls ?? [];
      let finalReply = response1.text ?? "";
      let allGroundingChunks = response1.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      if (functionCalls.length > 0 && previousContent) {
        const functionResponseParts = functionCalls.map((fc) => {
          const args = fc.args || {};
          if (fc.name === "create_video_post") {
            const isShort = args.format === "short";
            const newPost = {
              id: `post-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
              channelId: activeChannel.id,
              title: String(args.title || "New Video Concept"),
              altTitles: [],
              topicBrief: String(args.topicBrief || ""),
              status: args.status === "scheduled" || args.status === "published" ? args.status : "draft",
              format: isShort ? "short" : "long_form",
              scheduledFor: typeof args.scheduledFor === "string" && args.scheduledFor ? args.scheduledFor : new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 16),
              description: String(args.description || ""),
              chapters: isShort ? [
                { time: "00:00", label: "Scroll-stop hook (0\u20132s)" },
                { time: "00:05", label: "Core payoff" },
                { time: "00:40", label: "Loop ending & CTA" }
              ] : [{ time: "00:00", label: "Intro & Hook" }],
              tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
              hashtags: Array.isArray(args.hashtags) ? args.hashtags.map(String) : isShort ? ["#Shorts", ...activeChannel.defaultHashtags.slice(0, 2)] : activeChannel.defaultHashtags,
              pinnedComment: "",
              thumbnail: {
                bgImageUrl: "/src/assets/images/thumb_bg_studio_1795938059963.jpg",
                headline: String(args.thumbnailHeadline || "NEW VIDEO").toUpperCase(),
                subheadline: String(args.thumbnailSubheadline || "").toUpperCase(),
                kicker: activeChannel.name.toUpperCase(),
                accentColor: "#DC2626",
                textAlignment: isShort ? "center" : "left",
                scrimOpacity: 60,
                durationLabel: isShort ? "0:45" : "11:30",
                fontScale: 1
              },
              seoNotes: ["Created by TubeWave Page Agent"],
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            createdPosts.push(newPost);
            channelPosts.unshift(newPost);
            db.posts.unshift(newPost);
            actionsPerformed.push(`Created ${newPost.status} post: "${newPost.title}"`);
            return {
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { ok: true, createdPostId: newPost.id, title: newPost.title }
              }
            };
          }
          if (fc.name === "update_video_post") {
            const targetId = String(args.postId);
            const existing = channelPosts.find((p) => p.id === targetId) || db.posts.find((p) => p.id === targetId);
            if (!existing) {
              return {
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: { ok: false, error: "Post ID not found" }
                }
              };
            }
            const nextPost = {
              ...existing,
              title: typeof args.title === "string" ? args.title : existing.title,
              status: args.status === "draft" || args.status === "scheduled" || args.status === "published" ? args.status : existing.status,
              scheduledFor: typeof args.scheduledFor === "string" ? args.scheduledFor : existing.scheduledFor,
              description: typeof args.description === "string" ? args.description : existing.description,
              tags: Array.isArray(args.tags) ? args.tags.map(String) : existing.tags,
              thumbnail: typeof args.thumbnailHeadline === "string" ? { ...existing.thumbnail, headline: args.thumbnailHeadline.toUpperCase() } : existing.thumbnail,
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            updatedPosts.push(nextPost);
            channelPosts = channelPosts.map((p) => p.id === nextPost.id ? nextPost : p);
            const dbIdx = db.posts.findIndex((p) => p.id === nextPost.id);
            if (dbIdx !== -1) db.posts[dbIdx] = nextPost;
            actionsPerformed.push(`Updated post: "${nextPost.title}"`);
            return {
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { ok: true, updatedPostId: nextPost.id }
              }
            };
          }
          if (fc.name === "update_channel_strategy") {
            activeChannel = {
              ...activeChannel,
              uploadSchedule: typeof args.uploadSchedule === "string" ? args.uploadSchedule : activeChannel.uploadSchedule,
              brandVoice: typeof args.brandVoice === "string" ? args.brandVoice : activeChannel.brandVoice,
              keywordPillars: Array.isArray(args.keywordPillars) ? args.keywordPillars.map(String) : activeChannel.keywordPillars
            };
            updatedChannel = activeChannel;
            const chIdx = db.channels.findIndex((c) => c.id === activeChannel.id);
            if (chIdx !== -1) {
              db.channels[chIdx] = activeChannel;
            }
            actionsPerformed.push(`Updated strategy for ${activeChannel.name}`);
            return {
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { ok: true }
              }
            };
          }
          return {
            functionResponse: {
              id: fc.id,
              name: fc.name || "unknown",
              response: { ok: false, error: "Unsupported tool" }
            }
          };
        });
        if (!activeChannel.isTemporaryPreview) {
          writeUserDb(uid, db);
        }
        const response2 = await generateContentWithFallback(ai, {
          contents: [
            ...conversationContents,
            previousContent,
            {
              role: "user",
              parts: functionResponseParts
            }
          ],
          config: {
            systemInstruction: systemContext,
            tools,
            toolConfig
          }
        });
        finalReply = response2.text || finalReply || "Workspace updated.";
        const chunks2 = response2.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        if (chunks2.length > 0) {
          allGroundingChunks = [...allGroundingChunks, ...chunks2];
        }
      }
      const groundingSources = allGroundingChunks.map((c) => c.web).filter((w) => Boolean(w?.uri)).map((w) => ({ uri: w.uri, title: w.title || w.uri })).slice(0, 5);
      res.json({
        reply: finalReply,
        actionsPerformed,
        groundingSources,
        createdPosts,
        updatedPosts,
        updatedChannel,
        workspace: db
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  function getYouTubeToken(req) {
    const customToken = req.headers["x-youtube-token"];
    if (typeof customToken === "string" && customToken.trim()) {
      return customToken.trim();
    }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    return authHeader.slice(7).trim() || null;
  }
  function getYouTubeTokens(req) {
    const seen = /* @__PURE__ */ new Set();
    const add = (val) => {
      if (typeof val === "string" && val.trim() && seen.size < 10) {
        seen.add(val.trim());
      }
    };
    add(req.headers["x-youtube-token"]);
    const multiHeader = req.headers["x-youtube-tokens"];
    if (typeof multiHeader === "string" && multiHeader.trim()) {
      try {
        const parsed = JSON.parse(multiHeader);
        if (Array.isArray(parsed)) {
          for (const item of parsed) add(item);
        }
      } catch {
      }
    }
    if (seen.size === 0) {
      const fallback = getYouTubeToken(req);
      if (fallback && !(fallback.startsWith("eyJ") && fallback.split(".").length === 3)) {
        add(fallback);
      }
    }
    return [...seen];
  }
  async function fetchYouTubeChannelPages(baseUrl, token, timeoutMs = 9e3, maxPages = 3) {
    const items = [];
    let pageToken = "";
    for (let page = 0; page < maxPages; page++) {
      const url = pageToken ? `${baseUrl}&pageToken=${encodeURIComponent(pageToken)}` : baseUrl;
      let resp;
      try {
        resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(timeoutMs)
        });
      } catch (err) {
        if (items.length > 0) {
          return { ok: true, status: 200, items };
        }
        return {
          ok: false,
          status: 504,
          items: [],
          errorMessage: err instanceof Error ? err.message : "Network error contacting YouTube API.",
          isTimeoutOrNetwork: true
        };
      }
      const parsed = await safeParseUpstreamJson(resp);
      if (!parsed.ok || !parsed.data) {
        if (items.length > 0) {
          return { ok: true, status: 200, items };
        }
        return {
          ok: false,
          status: parsed.status,
          items: [],
          errorMessage: parsed.errorMessage || "Failed to load YouTube channels."
        };
      }
      if (Array.isArray(parsed.data.items)) {
        items.push(...parsed.data.items);
      }
      pageToken = typeof parsed.data.nextPageToken === "string" ? parsed.data.nextPageToken.trim() : "";
      if (!pageToken) break;
    }
    return { ok: true, status: 200, items };
  }
  function isApiDisabled403(message) {
    if (!message) return false;
    return /accessNotConfigured|has not been used|SERVICE_DISABLED|disabled/i.test(
      message
    );
  }
  async function fetchOwnedChannelIdsForTokens(tokens) {
    const ownedIds = /* @__PURE__ */ new Set();
    const tokenByChannelId = /* @__PURE__ */ new Map();
    let sawSuccess = false;
    let saw401 = false;
    let saw403 = false;
    let sawTimeoutOrNetwork = false;
    let firstError;
    await Promise.all(
      tokens.map(async (tok) => {
        const [mineResult, managedResult] = await Promise.all([
          fetchYouTubeChannelPages(
            "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=50",
            tok,
            9e3,
            3
          ),
          fetchYouTubeChannelPages(
            "https://www.googleapis.com/youtube/v3/channels?part=id&managedByMe=true&maxResults=50",
            tok,
            9e3,
            3
          )
        ]);
        if (mineResult.ok) {
          sawSuccess = true;
          for (const c of mineResult.items) {
            if (!c.id) continue;
            ownedIds.add(c.id);
            if (!tokenByChannelId.has(c.id)) tokenByChannelId.set(c.id, tok);
          }
        } else {
          if (mineResult.status === 401) saw401 = true;
          if (mineResult.status === 403) saw403 = true;
          if (mineResult.isTimeoutOrNetwork) sawTimeoutOrNetwork = true;
          if (!firstError) {
            firstError = {
              status: mineResult.status,
              message: mineResult.errorMessage || "Failed to load YouTube channels."
            };
          }
        }
        if (managedResult.ok) {
          sawSuccess = true;
          for (const c of managedResult.items) {
            if (!c.id) continue;
            ownedIds.add(c.id);
            if (!tokenByChannelId.has(c.id)) tokenByChannelId.set(c.id, tok);
          }
        }
      })
    );
    return {
      ownedIds,
      tokenByChannelId,
      sawSuccess,
      saw401,
      saw403,
      sawTimeoutOrNetwork,
      firstError
    };
  }
  function formatSubscribers(raw) {
    if (!raw) return "Hidden";
    const n = Number(raw);
    if (Number.isNaN(n)) return raw;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(n);
  }
  async function safeParseUpstreamJson(upstreamRes) {
    const rawText = await upstreamRes.text();
    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const titleMatch = rawText.match(/<title>([^<]+)<\/title>/i);
        const hint = titleMatch?.[1]?.trim();
        return {
          ok: false,
          status: upstreamRes.status || 502,
          data: null,
          errorMessage: hint ? `YouTube upstream HTTP ${upstreamRes.status}: ${hint}` : `YouTube upstream returned an unexpected non-JSON response (HTTP ${upstreamRes.status}).`
        };
      }
    }
    if (!upstreamRes.ok) {
      const errObj = parsed;
      return {
        ok: false,
        status: upstreamRes.status,
        data: parsed,
        errorMessage: errObj?.error?.message || errObj?.message || `YouTube API error (HTTP ${upstreamRes.status}).`
      };
    }
    return { ok: true, status: upstreamRes.status, data: parsed };
  }
  const ENABLE_YT_API_URL = "https://console.developers.google.com/apis/api/youtube.googleapis.com/overview?project=959233333082";
  function decodeXmlEntities(str) {
    return str.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
  async function searchPublicYouTubeChannels(query, ownedIds) {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      query
    )}&sp=EgIQAg%3D%3D`;
    const ytPageRes = await fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Accept-Language": "en-US,en;q=0.9"
      },
      signal: AbortSignal.timeout(4500)
    });
    if (!ytPageRes.ok) {
      throw new Error(`YouTube search returned HTTP ${ytPageRes.status}.`);
    }
    const html = await ytPageRes.text();
    const marker = "var ytInitialData = ";
    const start = html.indexOf(marker);
    if (start === -1) {
      return [];
    }
    const afterMarker = html.slice(start + marker.length);
    let end = afterMarker.indexOf(";</script>");
    if (end === -1) {
      end = afterMarker.indexOf("</script>");
    }
    if (end === -1) {
      return [];
    }
    let jsonStr = afterMarker.slice(0, end).trim();
    if (jsonStr.endsWith(";")) {
      jsonStr = jsonStr.slice(0, -1);
    }
    const initialData = JSON.parse(jsonStr);
    const renderers = [];
    const seenIds = /* @__PURE__ */ new Set();
    const walk = (node) => {
      if (!node || typeof node !== "object" || renderers.length >= 15) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const record = node;
      if (record.channelRenderer && typeof record.channelRenderer === "object") {
        const cr = record.channelRenderer;
        if (cr.channelId && !seenIds.has(cr.channelId)) {
          seenIds.add(cr.channelId);
          renderers.push(cr);
        }
        return;
      }
      for (const val of Object.values(record)) {
        walk(val);
      }
    };
    walk(initialData);
    return renderers.map((r) => {
      const channelId = r.channelId || "";
      const name = r.title?.simpleText || r.title?.runs?.map((t) => t.text || "").join("") || "Unnamed Channel";
      const t1 = r.subscriberCountText?.simpleText || "";
      const t2 = r.videoCountText?.simpleText || "";
      const canonical = r.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl || "";
      const handle = t1.startsWith("@") ? t1 : canonical.startsWith("/@") ? canonical.slice(1) : t2.startsWith("@") ? t2 : `@${channelId.slice(0, 8)}`;
      const rawSubs = !t1.startsWith("@") && t1 ? t1 : !t2.startsWith("@") && t2 ? t2 : "";
      const subscriberCount = rawSubs ? rawSubs.replace(/\s*subscribers?/i, "").trim() : "Public";
      const thumbs = r.thumbnail?.thumbnails || [];
      let avatarUrl = thumbs[thumbs.length - 1]?.url || "";
      if (avatarUrl.startsWith("//")) {
        avatarUrl = `https:${avatarUrl}`;
      }
      if (!avatarUrl) {
        avatarUrl = "/src/assets/images/channel_avatar_tech_1795938058741.jpg";
      }
      const description = r.descriptionSnippet?.runs?.map((x) => x.text || "").join("") || "";
      return {
        youtubeChannelId: channelId,
        name,
        handle,
        description,
        avatarUrl,
        subscriberCount,
        videoCount: "Live",
        isOwnedByUser: ownedIds.has(channelId)
      };
    });
  }
  async function fetchPublicChannelVideos(youtubeChannelId) {
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
      youtubeChannelId
    )}`;
    const feedRes = await fetch(feedUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4500)
    });
    if (!feedRes.ok) return [];
    const xml = await feedRes.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 8);
    return entries.map((match) => {
      const body = match[1];
      const id = body.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim() || "";
      const title = decodeXmlEntities(
        body.match(/<title>([^<]+)<\/title>/)?.[1]?.trim() || "YouTube Video"
      );
      const publishedAt = body.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || (/* @__PURE__ */ new Date()).toISOString();
      const thumbUrl = body.match(/<media:thumbnail[^>]+url="([^"]+)"/)?.[1] || "/src/assets/images/thumb_bg_studio_1795938059963.jpg";
      const description = decodeXmlEntities(
        body.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1]?.trim() || ""
      );
      return { id, title, publishedAt, thumbUrl, description };
    }).filter((v) => Boolean(v.id));
  }
  app2.get("/api/youtube/my-channels", async (req, res) => {
    const tokens = getYouTubeTokens(req);
    if (tokens.length === 0) {
      res.status(401).json({ error: "Authorization token required." });
      return;
    }
    try {
      const channelMap = /* @__PURE__ */ new Map();
      let sawSuccess = false;
      let saw403 = false;
      const upstreamErrors = [];
      const addChannelItems = (items, ownershipType) => {
        for (const item of items || []) {
          if (!item.id || channelMap.has(item.id)) continue;
          channelMap.set(item.id, {
            youtubeChannelId: item.id,
            name: item.snippet?.title || "Unnamed Channel",
            handle: item.snippet?.customUrl || `@${item.id.slice(0, 8)}`,
            description: item.snippet?.description || "",
            avatarUrl: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "/src/assets/images/channel_avatar_tech_1795938058741.jpg",
            subscriberCount: formatSubscribers(item.statistics?.subscriberCount),
            videoCount: item.statistics?.videoCount || "0",
            isOwnedByUser: true,
            ownershipType
          });
        }
      };
      await Promise.all(
        tokens.map(async (tok, tokenIdx) => {
          const [initialMineRes, managedRes] = await Promise.all([
            fetchYouTubeChannelPages(
              "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings&mine=true&maxResults=50",
              tok,
              9e3,
              3
            ),
            fetchYouTubeChannelPages(
              "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings&managedByMe=true&maxResults=50",
              tok,
              9e3,
              3
            )
          ]);
          let mineRes = initialMineRes;
          if (!mineRes.ok && (mineRes.status === 400 || mineRes.status === 403) && !isApiDisabled403(mineRes.errorMessage) && !/insufficient|scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(
            mineRes.errorMessage || ""
          )) {
            const fallbackMineRes = await fetchYouTubeChannelPages(
              "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true&maxResults=50",
              tok,
              9e3,
              3
            );
            if (fallbackMineRes.ok) {
              mineRes = fallbackMineRes;
            }
          }
          if (mineRes.ok) {
            sawSuccess = true;
            addChannelItems(mineRes.items, tokenIdx === 0 ? "self" : "managed");
          } else {
            if (mineRes.status === 403) saw403 = true;
            console.warn(
              `[youtube/my-channels] mine=true failed (${mineRes.status}): ${mineRes.errorMessage || "unknown"}`
            );
            upstreamErrors.push({
              status: mineRes.status,
              message: mineRes.errorMessage || "Failed to load your YouTube channels."
            });
          }
          if (managedRes.ok) {
            sawSuccess = true;
            addChannelItems(managedRes.items, "managed");
          }
        })
      );
      if (!sawSuccess) {
        const firstErr = upstreamErrors[0];
        const firstMsg = firstErr?.message || "Failed to load your YouTube channels.";
        if (saw403 && isApiDisabled403(firstMsg)) {
          res.json({
            channels: [],
            apiNotice: "YouTube Data API v3 is not enabled yet on Google Cloud project 959233333082, so private account channel listing is blocked. Enable YouTube Data API v3 in Google Cloud Console for owned channel sync.",
            enableApiUrl: ENABLE_YT_API_URL
          });
          return;
        }
        const isInsufficientScope = /insufficient|scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(
          firstMsg
        );
        const isAuthExpired = firstErr?.status === 401;
        res.status(firstErr?.status || 500).json({
          error: isInsufficientScope ? 'Your Google login is missing YouTube access permissions. Click "Reconnect Google" and make sure all YouTube permission boxes are checked.' : isAuthExpired ? 'Your Google YouTube session expired. Click "Reconnect Google" to refresh access.' : firstMsg,
          authExpired: isAuthExpired,
          insufficientScope: isInsufficientScope
        });
        return;
      }
      res.json({ channels: [...channelMap.values()] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "YouTube API request failed."
      });
    }
  });
  app2.get("/api/youtube/search-channels", async (req, res) => {
    const tokens = getYouTubeTokens(req);
    const primaryToken = tokens[0] || null;
    const query = String(req.query.q || "").trim();
    if (!query) {
      res.status(400).json({ error: "Enter a channel name to search." });
      return;
    }
    try {
      const ownedIds = /* @__PURE__ */ new Set();
      const uid = req.firebaseUser?.uid;
      if (uid) {
        const userWorkspace = readUserDb(uid);
        for (const ch of userWorkspace.channels) {
          if (ch.isAuthorizedOwned && ch.youtubeChannelId) {
            ownedIds.add(ch.youtubeChannelId);
          }
        }
      }
      let apiNotice;
      if (tokens.length > 0 && primaryToken) {
        try {
          const [searchRes, ownership] = await Promise.all([
            fetch(
              `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&maxResults=10&q=${encodeURIComponent(
                query
              )}`,
              {
                headers: { Authorization: `Bearer ${primaryToken}` },
                signal: AbortSignal.timeout(4e3)
              }
            ),
            fetchOwnedChannelIdsForTokens(tokens)
          ]);
          for (const id of ownership.ownedIds) {
            ownedIds.add(id);
          }
          const searchParsed = await safeParseUpstreamJson(searchRes);
          if (searchParsed.ok && searchParsed.data) {
            const channelIds = (searchParsed.data.items || []).map((i) => i.id?.channelId).filter((id) => Boolean(id));
            if (channelIds.length > 0) {
              const detailsRes = await fetch(
                `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings&id=${encodeURIComponent(
                  channelIds.join(",")
                )}`,
                {
                  headers: { Authorization: `Bearer ${primaryToken}` },
                  signal: AbortSignal.timeout(4e3)
                }
              );
              const detailsParsed = await safeParseUpstreamJson(detailsRes);
              if (detailsParsed.ok && detailsParsed.data) {
                const channels = (detailsParsed.data.items || []).map((item) => ({
                  youtubeChannelId: item.id,
                  name: item.snippet?.title || "Unnamed Channel",
                  handle: item.snippet?.customUrl || `@${item.id.slice(0, 8)}`,
                  description: item.snippet?.description || "",
                  avatarUrl: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "/src/assets/images/channel_avatar_tech_1795938058741.jpg",
                  subscriberCount: formatSubscribers(item.statistics?.subscriberCount),
                  videoCount: item.statistics?.videoCount || "0",
                  isOwnedByUser: ownedIds.has(item.id)
                }));
                res.json({ channels });
                return;
              }
            } else {
              res.json({ channels: [] });
              return;
            }
          } else if (searchParsed.status === 403) {
            apiNotice = "YouTube Data API v3 is not enabled yet on Google Cloud project 959233333082. Showing live temporary YouTube channel search results; enable YouTube Data API v3 in Google Cloud Console for direct publishing.";
          }
        } catch {
        }
      }
      const publicChannels = await searchPublicYouTubeChannels(query, ownedIds);
      res.json({
        channels: publicChannels,
        ...apiNotice ? { apiNotice, enableApiUrl: ENABLE_YT_API_URL } : {}
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `YouTube search failed: ${err.message}` : "Unable to search YouTube channels right now."
      });
    }
  });
  app2.post("/api/youtube/preview-channel", async (req, res) => {
    const { channel: incoming } = req.body;
    if (!incoming?.youtubeChannelId || !incoming?.name) {
      res.status(400).json({ error: "Valid YouTube channel metadata is required." });
      return;
    }
    const previewChannel = {
      id: `preview-${incoming.youtubeChannelId}`,
      youtubeChannelId: incoming.youtubeChannelId,
      isAuthorizedOwned: false,
      isTemporaryPreview: true,
      name: incoming.name,
      handle: incoming.handle || `@${incoming.youtubeChannelId.slice(0, 8)}`,
      niche: incoming.description?.split("\n")[0]?.slice(0, 120) || "Temporary YouTube Channel Search Preview",
      targetAudience: "Public YouTube audience",
      brandVoice: "Preview only (not saved to your account)",
      avatarUrl: incoming.avatarUrl || "/src/assets/images/channel_avatar_tech_1795938058741.jpg",
      subscriberCount: incoming.subscriberCount || "Public",
      uploadSchedule: "Temporary preview",
      defaultLinks: "",
      defaultHashtags: [],
      keywordPillars: [],
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const previewPosts = [];
    try {
      const publicVideos = await fetchPublicChannelVideos(incoming.youtubeChannelId);
      for (const vid of publicVideos) {
        const isShortVid = /#shorts\b/i.test(vid.title) || /#shorts\b/i.test(vid.description);
        previewPosts.push({
          id: `preview-vid-${vid.id}`,
          channelId: previewChannel.id,
          youtubeVideoId: vid.id,
          privacyStatus: "public",
          title: vid.title,
          altTitles: [],
          topicBrief: "",
          status: "published",
          format: isShortVid ? "short" : "long_form",
          scheduledFor: vid.publishedAt.slice(0, 16),
          description: vid.description,
          chapters: [],
          tags: [],
          hashtags: isShortVid ? ["#Shorts"] : [],
          pinnedComment: "",
          thumbnail: {
            bgImageUrl: vid.thumbUrl,
            headline: "",
            subheadline: "",
            kicker: "",
            accentColor: "#DC2626",
            textAlignment: isShortVid ? "center" : "left",
            scrimOpacity: 20,
            durationLabel: "",
            fontScale: 1
          },
          seoNotes: ["Temporary search preview \u2014 not saved to your account"],
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
      }
    } catch {
    }
    res.json({ channel: previewChannel, previewPosts, temporary: true });
  });
  app2.post("/api/youtube/import-channel", async (req, res) => {
    const uid = req.firebaseUser?.uid || "";
    const tokens = getYouTubeTokens(req);
    if (tokens.length === 0) {
      res.status(401).json({
        error: "Please sign in with Google to verify channel ownership or management before importing."
      });
      return;
    }
    const {
      channel: incoming,
      importVideos = true,
      ownershipType
    } = req.body;
    if (!incoming?.youtubeChannelId || !incoming?.name) {
      res.status(400).json({ error: "Valid YouTube channel metadata is required." });
      return;
    }
    let token = tokens[0];
    let isManagedOrHeld = false;
    let ownership;
    try {
      ownership = await fetchOwnedChannelIdsForTokens(tokens);
      if (ownership.ownedIds.has(incoming.youtubeChannelId)) {
        isManagedOrHeld = true;
        token = ownership.tokenByChannelId.get(incoming.youtubeChannelId) || tokens[0];
      }
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Could not verify channel ownership with YouTube: ${err.message}` : "Could not verify channel ownership with YouTube. Please try again.",
        retryable: true
      });
      return;
    }
    if (!isManagedOrHeld) {
      if (!ownership.sawSuccess) {
        if (ownership.saw401) {
          res.status(401).json({
            error: "Your Google YouTube session expired. Please sign in again with the channel owner account.",
            authExpired: true
          });
          return;
        }
        if (ownership.saw403) {
          res.status(403).json({
            error: isApiDisabled403(ownership.firstError?.message) ? "YouTube Data API v3 is not enabled yet on this Google Cloud project, so channel ownership cannot be verified right now." : ownership.firstError?.message || "YouTube denied access to verify your channels. Please approve YouTube permissions when signing in.",
            apiError: true
          });
          return;
        }
        if (ownership.sawTimeoutOrNetwork) {
          res.status(504).json({
            error: "Timed out while verifying channel ownership with YouTube. Please try again in a moment.",
            retryable: true
          });
          return;
        }
        res.status(ownership.firstError?.status || 502).json({
          error: ownership.firstError?.message || "Could not verify channel ownership with YouTube. Please try again.",
          retryable: true
        });
        return;
      }
      res.status(422).json({
        error: "This channel is not owned by the signed-in Google account. TubeWave Studio currently supports direct sign-in with the YouTube channel owner account only.",
        notManaged: true,
        ownedChannelCount: ownership.ownedIds.size
      });
      return;
    }
    const db = readUserDb(uid);
    let targetChannel = db.channels.find(
      (c) => c.youtubeChannelId === incoming.youtubeChannelId
    );
    const resolvedOwnership = ownershipType === "managed" || ownershipType === "self" ? ownershipType : targetChannel?.ownershipType || "self";
    if (targetChannel) {
      targetChannel = {
        ...targetChannel,
        name: incoming.name,
        handle: incoming.handle,
        avatarUrl: incoming.avatarUrl,
        subscriberCount: incoming.subscriberCount,
        isAuthorizedOwned: true,
        isTemporaryPreview: false,
        ownershipType: resolvedOwnership
      };
      db.channels = db.channels.map(
        (c) => c.id === targetChannel.id ? targetChannel : c
      );
    } else {
      targetChannel = {
        id: `yt-${incoming.youtubeChannelId}`,
        youtubeChannelId: incoming.youtubeChannelId,
        isAuthorizedOwned: true,
        isTemporaryPreview: false,
        ownershipType: resolvedOwnership,
        name: incoming.name,
        handle: incoming.handle,
        niche: incoming.description?.split("\n")[0]?.slice(0, 120) || "Connected YouTube Channel",
        targetAudience: "Channel subscribers & search discovery audience",
        brandVoice: "Consistent with existing channel uploads",
        avatarUrl: incoming.avatarUrl,
        subscriberCount: incoming.subscriberCount,
        uploadSchedule: "Custom Schedule",
        defaultLinks: "",
        defaultHashtags: [],
        keywordPillars: [],
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.channels.unshift(targetChannel);
    }
    const importedPosts = [];
    if (importVideos) {
      let importedViaApi = false;
      if (token) {
        try {
          const searchVidRes = await fetch(
            `https://www.googleapis.com/youtube/v3/search?part=id&channelId=${encodeURIComponent(
              incoming.youtubeChannelId
            )}&type=video&order=date&maxResults=6`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const searchVidParsed = await safeParseUpstreamJson(searchVidRes);
          const videoIds = (searchVidParsed.data?.items || []).map((i) => i.id?.videoId).filter((id) => Boolean(id));
          if (searchVidParsed.ok && videoIds.length > 0) {
            const videosRes = await fetch(
              `https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${encodeURIComponent(
                videoIds.join(",")
              )}`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            const videosParsed = await safeParseUpstreamJson(videosRes);
            if (videosParsed.ok && (videosParsed.data?.items || []).length > 0) {
              importedViaApi = true;
              for (const item of videosParsed.data?.items || []) {
                const privacy = item.status?.privacyStatus || "public";
                const mappedStatus = privacy === "public" ? "published" : item.status?.publishAt ? "scheduled" : "draft";
                const thumbUrl = item.snippet?.thumbnails?.maxres?.url || item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || "/src/assets/images/thumb_bg_studio_1795938059963.jpg";
                const isShortTitle = /#shorts\b/i.test(item.snippet?.title || "") || /#shorts\b/i.test(item.snippet?.description || "");
                const newVidPost = {
                  id: `ytvid-${item.id}`,
                  channelId: targetChannel.id,
                  youtubeVideoId: item.id,
                  privacyStatus: privacy,
                  title: item.snippet?.title || "YouTube Video",
                  altTitles: [],
                  topicBrief: "",
                  status: mappedStatus,
                  format: isShortTitle ? "short" : "long_form",
                  scheduledFor: (item.status?.publishAt || item.snippet?.publishedAt || (/* @__PURE__ */ new Date()).toISOString()).slice(0, 16),
                  description: item.snippet?.description || "",
                  chapters: [],
                  tags: Array.isArray(item.snippet?.tags) ? item.snippet.tags : [],
                  hashtags: isShortTitle ? ["#Shorts"] : [],
                  pinnedComment: "",
                  thumbnail: {
                    bgImageUrl: thumbUrl,
                    headline: "",
                    subheadline: "",
                    kicker: "",
                    accentColor: "#DC2626",
                    textAlignment: isShortTitle ? "center" : "left",
                    scrimOpacity: 20,
                    durationLabel: "",
                    fontScale: 1
                  },
                  seoNotes: ["Fetched live from connected YouTube channel"],
                  updatedAt: (/* @__PURE__ */ new Date()).toISOString()
                };
                importedPosts.push(newVidPost);
                if (!db.posts.some((p) => p.youtubeVideoId === item.id)) {
                  db.posts.unshift(newVidPost);
                }
              }
            }
          }
        } catch {
        }
      }
      if (!importedViaApi) {
        try {
          const publicVideos = await fetchPublicChannelVideos(incoming.youtubeChannelId);
          for (const vid of publicVideos) {
            const isShortVid = /#shorts\b/i.test(vid.title) || /#shorts\b/i.test(vid.description);
            const newVidPost = {
              id: `ytvid-${vid.id}`,
              channelId: targetChannel.id,
              youtubeVideoId: vid.id,
              privacyStatus: "public",
              title: vid.title,
              altTitles: [],
              topicBrief: "",
              status: "published",
              format: isShortVid ? "short" : "long_form",
              scheduledFor: vid.publishedAt.slice(0, 16),
              description: vid.description,
              chapters: [],
              tags: [],
              hashtags: isShortVid ? ["#Shorts"] : [],
              pinnedComment: "",
              thumbnail: {
                bgImageUrl: vid.thumbUrl,
                headline: "",
                subheadline: "",
                kicker: "",
                accentColor: "#DC2626",
                textAlignment: isShortVid ? "center" : "left",
                scrimOpacity: 20,
                durationLabel: "",
                fontScale: 1
              },
              seoNotes: ["Fetched live from YouTube channel feed"],
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            importedPosts.push(newVidPost);
            if (!db.posts.some((p) => p.youtubeVideoId === vid.id)) {
              db.posts.unshift(newVidPost);
            }
          }
        } catch {
        }
      }
    }
    writeUserDb(uid, db);
    res.json({ channel: targetChannel, importedPosts, workspace: db });
  });
  app2.post("/api/youtube/videos/init-upload", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    try {
      const {
        title,
        description,
        tags,
        privacyStatus,
        publishAt,
        contentType,
        contentLength,
        format
      } = req.body;
      if (!contentLength || contentLength <= 0) {
        res.status(400).json({ error: "Valid video file size is required." });
        return;
      }
      const statusBody = {
        privacyStatus: privacyStatus || "private",
        selfDeclaredMadeForKids: false
      };
      if (privacyStatus === "private" && publishAt) {
        const parsedPublishDate = new Date(publishAt);
        if (Number.isNaN(parsedPublishDate.getTime())) {
          res.status(400).json({ error: "Invalid scheduled publish date/time format." });
          return;
        }
        if (parsedPublishDate.getTime() <= Date.now()) {
          res.status(400).json({
            error: "Scheduled publish time must be in the future. Update the Publish Date & Time (check your timezone) and try again."
          });
          return;
        }
        statusBody.publishAt = parsedPublishDate.toISOString();
      }
      let finalDescription = description || "";
      if (format === "short" && !/#shorts\b/i.test(finalDescription) && !/#shorts\b/i.test(title || "")) {
        finalDescription = `${finalDescription.trim()}

#Shorts`.trim();
      }
      const initRes = await fetch(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Length": String(contentLength),
            "X-Upload-Content-Type": contentType || "video/mp4"
          },
          body: JSON.stringify({
            snippet: {
              title: (title || "Untitled Video").slice(0, 100),
              description: finalDescription,
              tags: Array.isArray(tags) ? tags : [],
              categoryId: "22"
            },
            status: statusBody
          })
        }
      );
      if (!initRes.ok) {
        const parsed = await safeParseUpstreamJson(initRes);
        res.status(parsed.status).json({
          error: parsed.errorMessage || "YouTube rejected upload initialization. Ensure your Google account has an active YouTube channel."
        });
        return;
      }
      const uploadUrl = initRes.headers.get("location");
      if (!uploadUrl) {
        res.status(502).json({ error: "YouTube did not return a resumable upload URL." });
        return;
      }
      res.json({ uploadUrl });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to initialize YouTube upload."
      });
    }
  });
  app2.post(
    "/api/youtube/videos/upload-chunk",
    express.raw({ type: "*/*", limit: "16mb" }),
    async (req, res) => {
      const uploadUrl = req.headers["x-upload-url"];
      const contentRange = req.headers["x-content-range"];
      const postId = req.headers["x-post-id"];
      const privacyStatus = req.headers["x-privacy-status"];
      const isScheduled = req.headers["x-is-scheduled"] === "true";
      if (typeof uploadUrl !== "string" || !uploadUrl.startsWith("https://")) {
        res.status(400).json({ error: "Valid x-upload-url header is required." });
        return;
      }
      if (typeof contentRange !== "string") {
        res.status(400).json({ error: "Missing x-content-range header." });
        return;
      }
      const chunkBuffer = req.body;
      if (!Buffer.isBuffer(chunkBuffer) || chunkBuffer.length === 0) {
        res.status(400).json({ error: "Video chunk payload is empty." });
        return;
      }
      try {
        const chunkRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Length": String(chunkBuffer.length),
            "Content-Range": contentRange,
            "Content-Type": String(req.headers["content-type"] || "video/mp4")
          },
          body: new Uint8Array(chunkBuffer)
        });
        if (chunkRes.status === 308) {
          res.json({ done: false, status: 308 });
          return;
        }
        const parsed = await safeParseUpstreamJson(chunkRes);
        if (!parsed.ok || !parsed.data?.id) {
          res.status(parsed.status).json({
            error: parsed.errorMessage || "Video chunk upload to YouTube failed."
          });
          return;
        }
        const youtubeVideoId = parsed.data.id;
        if (typeof postId === "string" && postId) {
          const uid = req.firebaseUser?.uid || "";
          const db = readUserDb(uid);
          const idx = db.posts.findIndex((p) => p.id === postId);
          if (idx !== -1) {
            const pStatus = privacyStatus === "public" || privacyStatus === "unlisted" || privacyStatus === "private" ? privacyStatus : "private";
            db.posts[idx] = {
              ...db.posts[idx],
              youtubeVideoId,
              privacyStatus: pStatus,
              status: pStatus === "public" ? "published" : isScheduled ? "scheduled" : "draft",
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            };
            writeUserDb(uid, db);
          }
        }
        res.json({ done: true, youtubeVideoId });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Chunk upload failed."
        });
      }
    }
  );
  app2.put("/api/youtube/videos/:youtubeVideoId", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    const { youtubeVideoId } = req.params;
    const { title, description, tags, privacyStatus } = req.body;
    try {
      const getRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${encodeURIComponent(
          youtubeVideoId
        )}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const getParsed = await safeParseUpstreamJson(getRes);
      if (!getParsed.ok || !getParsed.data?.items?.[0]) {
        res.status(getParsed.status || 404).json({
          error: getParsed.errorMessage || "Unable to locate this YouTube video for your authorized channel."
        });
        return;
      }
      const categoryId = getParsed.data.items[0].snippet?.categoryId || "22";
      const existingPrivacy = getParsed.data.items[0].status?.privacyStatus || "private";
      const putRes = await fetch(
        "https://www.googleapis.com/youtube/v3/videos?part=snippet,status",
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            id: youtubeVideoId,
            snippet: {
              title: (title || "Untitled Video").slice(0, 100),
              description: description || "",
              tags: Array.isArray(tags) ? tags : [],
              categoryId
            },
            status: {
              privacyStatus: privacyStatus || existingPrivacy
            }
          })
        }
      );
      const putParsed = await safeParseUpstreamJson(putRes);
      if (!putParsed.ok) {
        res.status(putParsed.status).json({
          error: putParsed.errorMessage || "YouTube metadata update failed."
        });
        return;
      }
      res.json({ ok: true, youtubeVideoId });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to update YouTube video."
      });
    }
  });
  app2.delete("/api/youtube/videos/:youtubeVideoId", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    const { youtubeVideoId } = req.params;
    try {
      const ytRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(
          youtubeVideoId
        )}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (!ytRes.ok) {
        const parsed = await safeParseUpstreamJson(ytRes);
        res.status(parsed.status).json({
          error: parsed.errorMessage || "Failed to delete YouTube video."
        });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "YouTube delete error."
      });
    }
  });
  app2.get("/api/youtube/playlists", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    try {
      const requestedChannelId = typeof req.query.channelId === "string" ? req.query.channelId.trim() : "";
      const params = new URLSearchParams({
        part: "snippet,contentDetails,status",
        maxResults: "50"
      });
      if (requestedChannelId && /^UC[a-zA-Z0-9_-]{20,}$/.test(requestedChannelId)) {
        params.set("channelId", requestedChannelId);
      } else {
        params.set("mine", "true");
      }
      let ytRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlists?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      let parsed = await safeParseUpstreamJson(ytRes);
      if (!parsed.ok && params.has("channelId")) {
        const mineParams = new URLSearchParams({
          part: "snippet,contentDetails,status",
          maxResults: "50",
          mine: "true"
        });
        ytRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlists?${mineParams.toString()}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        parsed = await safeParseUpstreamJson(ytRes);
      }
      if (!parsed.ok) {
        res.status(parsed.status).json({
          error: parsed.errorMessage || "Unable to load YouTube playlists."
        });
        return;
      }
      const playlists = (parsed.data?.items || []).filter((item) => Boolean(item?.id)).map((item) => ({
        id: item.id,
        title: item.snippet?.title || "Untitled Playlist",
        itemCount: item.contentDetails?.itemCount ?? 0,
        privacyStatus: item.status?.privacyStatus || "public",
        thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ""
      }));
      res.json({ playlists });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to fetch playlists."
      });
    }
  });
  app2.post("/api/youtube/playlists/add-video", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    const { playlistId, youtubeVideoId } = req.body;
    const cleanPlaylistId = typeof playlistId === "string" ? playlistId.trim() : "";
    const cleanVideoId = typeof youtubeVideoId === "string" ? youtubeVideoId.trim() : "";
    if (!cleanPlaylistId || !/^[a-zA-Z0-9_-]{8,100}$/.test(cleanPlaylistId)) {
      res.status(400).json({ error: "Valid playlistId is required." });
      return;
    }
    if (!cleanVideoId || !/^[a-zA-Z0-9_-]{6,32}$/.test(cleanVideoId)) {
      res.status(400).json({ error: "Valid youtubeVideoId is required." });
      return;
    }
    try {
      const checkParams = new URLSearchParams({
        part: "id",
        playlistId: cleanPlaylistId,
        videoId: cleanVideoId,
        maxResults: "1"
      });
      const checkRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?${checkParams.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (checkRes.ok) {
        const checkData = await safeParseUpstreamJson(
          checkRes
        );
        const existingId = checkData.data?.items?.[0]?.id;
        if (existingId) {
          res.json({
            ok: true,
            alreadyPresent: true,
            playlistId: cleanPlaylistId,
            playlistItemId: existingId
          });
          return;
        }
      }
      const insertRes = await fetch(
        "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            snippet: {
              playlistId: cleanPlaylistId,
              resourceId: {
                kind: "youtube#video",
                videoId: cleanVideoId
              }
            }
          })
        }
      );
      const insertParsed = await safeParseUpstreamJson(insertRes);
      if (!insertParsed.ok) {
        res.status(insertParsed.status).json({
          error: insertParsed.errorMessage || "Failed to add video to playlist."
        });
        return;
      }
      res.json({
        ok: true,
        alreadyPresent: false,
        playlistId: cleanPlaylistId,
        playlistItemId: insertParsed.data?.id || ""
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Playlist insert error."
      });
    }
  });
  app2.post(
    "/api/youtube/videos/:youtubeVideoId/comment",
    async (req, res) => {
      const token = getYouTubeToken(req);
      if (!token) {
        res.status(401).json({ error: "Authorization Bearer token required." });
        return;
      }
      const youtubeVideoId = String(req.params.youtubeVideoId || "").trim();
      if (!youtubeVideoId || !/^[a-zA-Z0-9_-]{6,32}$/.test(youtubeVideoId)) {
        res.status(400).json({ error: "Valid YouTube Video ID is required." });
        return;
      }
      const rawText = req.body?.text;
      const commentText = typeof rawText === "string" ? rawText.trim() : "";
      if (!commentText) {
        res.status(400).json({ error: "Comment text cannot be empty." });
        return;
      }
      if (commentText.length > 1e4) {
        res.status(400).json({ error: "Comment text exceeds YouTube 10,000 character limit." });
        return;
      }
      try {
        const ytRes = await fetch(
          "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              snippet: {
                videoId: youtubeVideoId,
                topLevelComment: {
                  snippet: {
                    textOriginal: commentText
                  }
                }
              }
            })
          }
        );
        const parsed = await safeParseUpstreamJson(ytRes);
        if (!parsed.ok) {
          const msg = parsed.errorMessage || "Failed to post YouTube comment.";
          const needsCommentScope = parsed.status === 403 && /insufficient|scope|permission|force-ssl/i.test(msg);
          res.status(needsCommentScope ? 422 : parsed.status).json({
            error: needsCommentScope ? "YouTube requires comment permission (youtube.force-ssl) to post comments automatically." : msg,
            needsCommentScope
          });
          return;
        }
        const commentId = parsed.data?.snippet?.topLevelComment?.id || parsed.data?.id || "";
        res.json({
          ok: true,
          commentId,
          youtubeVideoId,
          studioCommentsUrl: `https://studio.youtube.com/video/${encodeURIComponent(
            youtubeVideoId
          )}/comments`
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Comment posting error."
        });
      }
    }
  );
  app2.get(
    "/api/youtube/channels/:youtubeChannelId/branding",
    async (req, res) => {
      const token = getYouTubeToken(req);
      if (!token) {
        res.status(401).json({ error: "Authorization Bearer token required." });
        return;
      }
      const youtubeChannelId = String(req.params.youtubeChannelId || "").trim();
      if (!youtubeChannelId || !/^UC[a-zA-Z0-9_-]{20,}$/.test(youtubeChannelId)) {
        res.status(400).json({ error: "Valid YouTube Channel ID (UC...) is required." });
        return;
      }
      try {
        const ytRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=snippet,brandingSettings,statistics,topicDetails&id=${encodeURIComponent(
            youtubeChannelId
          )}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const parsed = await safeParseUpstreamJson(ytRes);
        if (!parsed.ok) {
          res.status(parsed.status).json({
            error: parsed.errorMessage || "Unable to load channel branding from YouTube."
          });
          return;
        }
        const item = parsed.data?.items?.[0];
        if (!item?.id) {
          res.status(404).json({
            error: "Channel not found or not accessible with the current Google token."
          });
          return;
        }
        const chBrand = item.brandingSettings?.channel || {};
        res.json({
          channel: {
            id: item.id,
            title: item.snippet?.title || chBrand.title || "",
            customUrl: item.snippet?.customUrl || "",
            description: chBrand.description ?? item.snippet?.description ?? "",
            keywords: chBrand.keywords || "",
            defaultLanguage: chBrand.defaultLanguage || item.snippet?.defaultLanguage || "",
            country: chBrand.country || item.snippet?.country || "",
            unsubscribedTrailer: chBrand.unsubscribedTrailer || "",
            bannerImageUrl: item.brandingSettings?.image?.bannerExternalUrl || "",
            avatarUrl: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || "",
            subscriberCount: item.statistics?.subscriberCount || "0",
            videoCount: item.statistics?.videoCount || "0",
            viewCount: item.statistics?.viewCount || "0",
            publishedAt: item.snippet?.publishedAt || ""
          }
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Failed to fetch YouTube channel branding."
        });
      }
    }
  );
  app2.put(
    "/api/youtube/channels/:youtubeChannelId/branding",
    async (req, res) => {
      const token = getYouTubeToken(req);
      if (!token) {
        res.status(401).json({ error: "Authorization Bearer token required." });
        return;
      }
      const youtubeChannelId = String(req.params.youtubeChannelId || "").trim();
      if (!youtubeChannelId || !/^UC[a-zA-Z0-9_-]{20,}$/.test(youtubeChannelId)) {
        res.status(400).json({ error: "Valid YouTube Channel ID (UC...) is required." });
        return;
      }
      const body = req.body;
      const description = typeof body.description === "string" ? body.description.trim() : "";
      const keywords = typeof body.keywords === "string" ? body.keywords.trim() : "";
      const defaultLanguage = typeof body.defaultLanguage === "string" ? body.defaultLanguage.trim() : "";
      const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
      if (description.length > 1e3) {
        res.status(400).json({
          error: "YouTube channel description must be 1,000 characters or fewer."
        });
        return;
      }
      if (/[<>]/.test(description)) {
        res.status(400).json({
          error: 'YouTube channel description cannot contain "<" or ">" characters.'
        });
        return;
      }
      if (keywords.length > 500) {
        res.status(400).json({
          error: "YouTube channel keywords must be 500 characters or fewer."
        });
        return;
      }
      if (defaultLanguage && !/^[a-zA-Z]{2}(-[a-zA-Z]{2})?$/.test(defaultLanguage)) {
        res.status(400).json({
          error: 'Invalid default language code (use ISO-639-1 like "en" or "hi").'
        });
        return;
      }
      if (country && !/^[A-Z]{2}$/.test(country)) {
        res.status(400).json({
          error: 'Invalid country code (use ISO-3166-1 alpha-2 like "IN" or "US").'
        });
        return;
      }
      try {
        const getRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=brandingSettings&id=${encodeURIComponent(
            youtubeChannelId
          )}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const getParsed = await safeParseUpstreamJson(getRes);
        const existingItem = getParsed.data?.items?.[0];
        if (!getParsed.ok || !existingItem?.id) {
          res.status(getParsed.status === 200 ? 404 : getParsed.status).json({
            error: getParsed.errorMessage || "Unable to load existing YouTube channel settings before updating."
          });
          return;
        }
        const existingChannelBranding = existingItem.brandingSettings?.channel || {};
        const mergedChannelBranding = {
          description,
          keywords
        };
        if (typeof existingChannelBranding.unsubscribedTrailer === "string" && existingChannelBranding.unsubscribedTrailer.trim()) {
          mergedChannelBranding.unsubscribedTrailer = existingChannelBranding.unsubscribedTrailer.trim();
        }
        if (typeof existingChannelBranding.trackingAnalyticsAccountId === "string" && existingChannelBranding.trackingAnalyticsAccountId.trim()) {
          mergedChannelBranding.trackingAnalyticsAccountId = existingChannelBranding.trackingAnalyticsAccountId.trim();
        }
        const resolvedLanguage = defaultLanguage || (typeof existingChannelBranding.defaultLanguage === "string" ? existingChannelBranding.defaultLanguage.trim() : "");
        if (resolvedLanguage) {
          mergedChannelBranding.defaultLanguage = resolvedLanguage;
        }
        if (country) {
          mergedChannelBranding.country = country;
        }
        const putRes = await fetch(
          "https://www.googleapis.com/youtube/v3/channels?part=brandingSettings",
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              id: youtubeChannelId,
              brandingSettings: {
                channel: mergedChannelBranding
              }
            })
          }
        );
        const putParsed = await safeParseUpstreamJson(putRes);
        if (!putParsed.ok) {
          res.status(putParsed.status).json({
            error: putParsed.errorMessage || "YouTube rejected the channel branding update."
          });
          return;
        }
        const updatedCh = putParsed.data?.brandingSettings?.channel || {};
        res.json({
          ok: true,
          updated: {
            description: updatedCh.description ?? description,
            keywords: updatedCh.keywords ?? keywords,
            defaultLanguage: updatedCh.defaultLanguage ?? defaultLanguage,
            country: updatedCh.country ?? country,
            unsubscribedTrailer: updatedCh.unsubscribedTrailer || "",
            bannerImageUrl: putParsed.data?.brandingSettings?.image?.bannerExternalUrl || existingItem.brandingSettings?.image?.bannerExternalUrl || ""
          }
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Failed to update YouTube channel branding."
        });
      }
    }
  );
  app2.post(
    "/api/youtube/channels/:youtubeChannelId/banner",
    async (req, res) => {
      const token = getYouTubeToken(req);
      if (!token) {
        res.status(401).json({ error: "Authorization Bearer token required." });
        return;
      }
      const youtubeChannelId = String(req.params.youtubeChannelId || "").trim();
      if (!youtubeChannelId || !/^UC[a-zA-Z0-9_-]{20,}$/.test(youtubeChannelId)) {
        res.status(400).json({ error: "Valid YouTube Channel ID (UC...) is required." });
        return;
      }
      const body = req.body;
      const rawDataUrl = typeof body.imageDataUrl === "string" ? body.imageDataUrl.trim() : "";
      const match = rawDataUrl.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({
          error: "A valid base64 JPEG or PNG image data URL is required."
        });
        return;
      }
      const mimeType = match[1];
      const imageBuffer = Buffer.from(match[2], "base64");
      if (imageBuffer.length === 0 || imageBuffer.length > 6 * 1024 * 1024) {
        res.status(400).json({
          error: "Banner image must be non-empty and under YouTube\u2019s 6 MB limit."
        });
        return;
      }
      try {
        const uploadRes = await fetch(
          "https://www.googleapis.com/upload/youtube/v3/channelBanners/insert?uploadType=media",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": mimeType
            },
            body: imageBuffer
          }
        );
        const uploadParsed = await safeParseUpstreamJson(uploadRes);
        const bannerUrl = uploadParsed.data?.url?.trim() || "";
        if (!uploadParsed.ok || !bannerUrl) {
          res.status(uploadParsed.status === 200 ? 502 : uploadParsed.status).json({
            error: uploadParsed.errorMessage || "YouTube rejected the channel banner upload. You can download the 2560\xD71440 JPEG and upload it manually in YouTube Studio."
          });
          return;
        }
        const getRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=brandingSettings&id=${encodeURIComponent(
            youtubeChannelId
          )}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const getParsed = await safeParseUpstreamJson(getRes);
        const existingChannelBranding = getParsed.data?.items?.[0]?.brandingSettings?.channel || {};
        const preservedChannel = {};
        for (const key of [
          "description",
          "keywords",
          "defaultLanguage",
          "country",
          "unsubscribedTrailer",
          "trackingAnalyticsAccountId"
        ]) {
          const val = existingChannelBranding[key];
          if (typeof val === "string" && val.trim()) {
            preservedChannel[key] = val.trim();
          }
        }
        const putRes = await fetch(
          "https://www.googleapis.com/youtube/v3/channels?part=brandingSettings",
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              id: youtubeChannelId,
              brandingSettings: {
                ...Object.keys(preservedChannel).length > 0 ? { channel: preservedChannel } : {},
                image: {
                  bannerExternalUrl: bannerUrl
                }
              }
            })
          }
        );
        const putParsed = await safeParseUpstreamJson(putRes);
        if (!putParsed.ok) {
          res.status(putParsed.status).json({
            error: putParsed.errorMessage || "YouTube uploaded the image but rejected applying it to this channel. Download the JPEG and set it in YouTube Studio Customization."
          });
          return;
        }
        res.json({
          ok: true,
          bannerImageUrl: putParsed.data?.brandingSettings?.image?.bannerExternalUrl || bannerUrl
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Failed to upload YouTube channel banner."
        });
      }
    }
  );
  app2.post("/api/youtube/check-channels", async (req, res) => {
    const token = getYouTubeToken(req);
    if (!token) {
      res.status(401).json({ error: "Authorization Bearer token required." });
      return;
    }
    const body = req.body;
    const rawIds = Array.isArray(body.channelIds) ? body.channelIds : [];
    const uniqueIds = Array.from(
      new Set(
        rawIds.map((id) => String(id || "").trim()).filter((id) => /^UC[a-zA-Z0-9_-]{20,}$/.test(id))
      )
    ).slice(0, 50);
    if (uniqueIds.length === 0) {
      res.json({ ok: true, existingIds: [], missingIds: [] });
      return;
    }
    try {
      const checkRes = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=id&maxResults=50&id=${encodeURIComponent(
          uniqueIds.join(",")
        )}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const parsed = await safeParseUpstreamJson(checkRes);
      if (!parsed.ok) {
        res.status(parsed.status).json({
          error: parsed.errorMessage || "Unable to verify saved YouTube channels right now."
        });
        return;
      }
      const existingSet = new Set(
        (parsed.data?.items || []).map((item) => typeof item.id === "string" ? item.id.trim() : "").filter(Boolean)
      );
      const existingIds = uniqueIds.filter((id) => existingSet.has(id));
      const missingIds = uniqueIds.filter((id) => !existingSet.has(id));
      res.json({ ok: true, existingIds, missingIds });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to check YouTube channel status."
      });
    }
  });
  app2.post("/api/ai/audit-channel", async (req, res) => {
    try {
      const {
        name,
        handle,
        niche,
        targetAudience,
        brandVoice,
        uploadSchedule,
        keywordPillars,
        currentDescription,
        currentKeywords,
        defaultLanguage,
        country,
        hasBanner,
        hasTrailer,
        videoCount,
        subscriberCount
      } = req.body;
      if (!name?.trim()) {
        res.status(400).json({ error: "Channel name is required for SEO audit." });
        return;
      }
      const ai = getAiClient();
      const prompt = `You are a YouTube channel SEO auditor. Evaluate this YouTube channel's profile and return an actionable SEO audit plus optimized copy ready to publish via YouTube Data API v3 (brandingSettings.channel).

Channel Name: ${name}
Handle: ${handle || "Not provided"}
Niche / Positioning: ${niche || "General creator"}
Target Audience: ${targetAudience || "YouTube viewers"}
Brand Voice: ${brandVoice || "Clear, helpful, trustworthy"}
Upload Schedule: ${uploadSchedule || "Regular uploads"}
SEO Keyword Pillars: ${(keywordPillars || []).join(", ") || "None specified"}
Current Live Description (${(currentDescription || "").length}/1000 chars): ${currentDescription || "(empty)"}
Current Live Keywords (${(currentKeywords || "").length}/500 chars): ${currentKeywords || "(empty)"}
Current Default Language: ${defaultLanguage || "(unset)"}
Current Country: ${country || "(unset)"}
Channel Banner Set: ${hasBanner ? "Yes" : "No"}
Unsubscribed Trailer Set: ${hasTrailer ? "Yes" : "No"}
Published Videos: ${videoCount || "Unknown"}
Subscribers: ${subscriberCount || "Unknown"}

Rules:
- suggestedDescription MUST be <= 950 characters, contain NO "<" or ">" characters, front-load the primary topic keywords in the first 150 characters (shown in YouTube search results), mention who it helps, include upload cadence, and end with a natural subscribe/contact CTA.
- suggestedKeywords MUST be 12 to 20 high-intent channel keyword phrases (short 1-3 word phrases, no quotes, no hashtags) whose combined space-separated quoted length is under 460 characters.
- score MUST be an integer from 0 to 100 based strictly on real completeness and SEO strength.
- Provide 4 to 6 concrete audit checks covering description SEO, keywords, language/country targeting, banner/trailer branding, and upload positioning.
- Provide 3 short reminders for manual YouTube Studio updates (things the API cannot modify like banner image, @handle/links, and channel trailer).`;
      const response = await generateContentWithFallback(
        ai,
        {
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                score: { type: Type.INTEGER },
                summary: { type: Type.STRING },
                checks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      status: { type: Type.STRING },
                      detail: { type: Type.STRING },
                      fix: { type: Type.STRING }
                    },
                    required: ["label", "status", "detail", "fix"]
                  }
                },
                suggestedDescription: { type: Type.STRING },
                suggestedKeywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                suggestedDefaultLanguage: { type: Type.STRING },
                suggestedCountry: { type: Type.STRING },
                manualStudioReminders: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                }
              },
              required: [
                "score",
                "summary",
                "checks",
                "suggestedDescription",
                "suggestedKeywords",
                "suggestedDefaultLanguage",
                "manualStudioReminders"
              ]
            }
          }
        },
        { fastFallback: true, perAttemptTimeoutMs: 7500, maxTotalMs: 24e3 }
      );
      const rawText = response.text || "{}";
      const parsed = JSON.parse(rawText);
      const safeDesc = String(parsed.suggestedDescription || "").replace(/[<>]/g, "").trim().slice(0, 1e3);
      const keywordParts = [];
      let totalLen = 0;
      for (const kw of parsed.suggestedKeywords || []) {
        const clean = String(kw || "").replace(/["'<>#]/g, "").trim();
        if (!clean) continue;
        const formatted = /\s/.test(clean) ? `"${clean}"` : clean;
        const nextLen = totalLen === 0 ? formatted.length : totalLen + 1 + formatted.length;
        if (nextLen <= 500) {
          keywordParts.push(formatted);
          totalLen = nextLen;
        }
      }
      const rawLang = String(parsed.suggestedDefaultLanguage || "").trim();
      const rawCountry = String(parsed.suggestedCountry || "").trim().toUpperCase();
      res.json({
        score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
        summary: String(parsed.summary || ""),
        checks: Array.isArray(parsed.checks) ? parsed.checks.map((c) => ({
          label: String(c.label || ""),
          status: c.status === "pass" || c.status === "fail" ? c.status : "warn",
          detail: String(c.detail || ""),
          fix: String(c.fix || "")
        })) : [],
        suggestedDescription: safeDesc,
        suggestedKeywords: keywordParts.join(" "),
        suggestedDefaultLanguage: /^[a-zA-Z]{2}(-[a-zA-Z]{2})?$/.test(rawLang) ? rawLang : "en",
        suggestedCountry: /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : "",
        manualStudioReminders: Array.isArray(parsed.manualStudioReminders) ? parsed.manualStudioReminders.slice(0, 5).map(String) : []
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  app2.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app2.use((err, req, res, next) => {
    if (req.path.startsWith("/api")) {
      const status = typeof err?.status === "number" ? err.status : 500;
      const message = err instanceof Error ? err.message : "Unexpected server error.";
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  });
  return app2;
}

// vercel-api-entry.ts
var app = createApiApp();
function handler(req, res) {
  return app(
    req,
    res
  );
}
export {
  handler as default
};
