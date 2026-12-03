const { google } = require("googleapis");
const { sendEmail } = require("./lib/send");
const { waitlistOpen } = require("./lib/emails");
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

  // Read LinkedIn URL from Settings!B1
  const settingsRes = await withRetry(() =>
    sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Settings!B1",
    })
  );
  const linkedinUrl = ((settingsRes.data.values || [])[0] || [])[0] || "";
  if (!linkedinUrl || !linkedinUrl.startsWith("https://") || !linkedinUrl.includes("linkedin.com")) {
    console.log("launch-email: waiting for LinkedIn link");
    return { statusCode: 200, body: JSON.stringify({ skipped: "no LinkedIn link" }) };
  }

  const email_template = waitlistOpen(linkedinUrl);

  const res = await withRetry(() =>
    sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Waitlist!A:F",
    })
  );
  const rows = res.data.values || [];

  const MAX = parseInt(process.env.LAUNCH_BATCH_LIMIT, 10) || 90;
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
    if (sent >= MAX) break;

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
    } catch (err) {
      console.error(`Failed to send launch to ${email}:`, err);
    }
  }

  const remaining = toSend.length - sent;

  console.log(`launch-email: sent ${sent}, remaining ${remaining}`);
  return { statusCode: 200, body: JSON.stringify({ sent, remaining }) };
};
