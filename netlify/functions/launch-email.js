const { google } = require("googleapis");
const { sendEmail } = require("./lib/send");
const { waitlistOpen, applyResponse } = require("./lib/emails");
const { isOpen } = require("./lib/launch");
const { withRetry } = require("./lib/retry");

function timestamp() {
  return new Date().toLocaleString("en-GB", { timeZone: "Europe/London" }).replace(",", "");
}

exports.handler = async () => {
  if (!isOpen()) {
    console.log("launch-email: not yet");
    return { statusCode: 200, body: JSON.stringify({ skipped: "not yet" }) };
  }

  if (process.env.LAUNCH_EMAIL_PAUSED === "true") {
    console.log("launch-email: paused");
    return { statusCode: 200, body: JSON.stringify({ skipped: "paused" }) };
  }

  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  const sheetId = process.env.GOOGLE_SHEET_ID;

  const res = await withRetry(() =>
    sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Waitlist!A:F",
    })
  );
  const rows = res.data.values || [];

  const MAX = parseInt(process.env.LAUNCH_BATCH_LIMIT, 10) || 90;
  let totalSent = 0;

  // ── Catch up failed applyResponse sends (E = "Applied via site", F empty) ──
  let catchupSent = 0;
  for (let i = 0; i < rows.length; i++) {
    if (totalSent >= MAX) break;

    const email = (rows[i][1] || "").trim();
    const source = (rows[i][4] || "").trim();
    const formSent = (rows[i][5] || "").trim();

    if (!email || source !== "Applied via site" || formSent) continue;

    try {
      await sendEmail({ to: email, ...applyResponse });
      await withRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: sheetId,
          range: `Waitlist!F${i + 1}`,
          valueInputOption: "USER_ENTERED",
          requestBody: { values: [[timestamp()]] },
        })
      );
      catchupSent++;
      totalSent++;
    } catch (err) {
      console.error(`Failed to send applyResponse catchup to ${email}:`, err);
    }
  }

  // ── Waitlist open emails (need LinkedIn link) ──
  const settingsRes = await withRetry(() =>
    sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Settings!B1",
    })
  );
  const linkedinUrl = ((settingsRes.data.values || [])[0] || [])[0] || "";
  if (!linkedinUrl || !linkedinUrl.startsWith("https://") || !linkedinUrl.includes("linkedin.com")) {
    console.log("launch-email: catchup " + catchupSent + ", waiting for LinkedIn link");
    return { statusCode: 200, body: JSON.stringify({ catchupSent, skipped: "no LinkedIn link" }) };
  }

  const email_template = waitlistOpen(linkedinUrl);

  const seen = new Set();
  let sent = 0;

  const toSend = [];
  for (let i = 0; i < rows.length; i++) {
    const email = (rows[i][1] || "").trim();
    const launchSent = (rows[i][3] || "").trim();
    if (!email || seen.has(email.toLowerCase())) continue;
    seen.add(email.toLowerCase());
    if (!launchSent) toSend.push({ email, row: i + 1 });
  }

  for (const { email, row } of toSend) {
    if (totalSent >= MAX) break;

    try {
      await sendEmail({ to: email, ...email_template });
      await withRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: sheetId,
          range: `Waitlist!D${row}`,
          valueInputOption: "USER_ENTERED",
          requestBody: { values: [[timestamp()]] },
        })
      );
      sent++;
      totalSent++;
    } catch (err) {
      console.error(`Failed to send launch to ${email}:`, err);
    }
  }

  const remaining = toSend.length - sent;

  console.log(`launch-email: sent ${sent}, catchup ${catchupSent}, remaining ${remaining}`);
  return { statusCode: 200, body: JSON.stringify({ sent, catchupSent, remaining }) };
};
