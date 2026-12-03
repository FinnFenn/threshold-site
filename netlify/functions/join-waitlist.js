const { google } = require("googleapis");
const { sendEmail } = require("./lib/send");
const { thankYou, applyResponse } = require("./lib/emails");
const { isOpen } = require("./lib/launch");
const { withRetry } = require("./lib/retry");

function getSheets() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

function timestamp() {
  return new Date().toLocaleString("en-GB", { timeZone: "Europe/London" }).replace(",", "");
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const headers = { "Content-Type": "application/json" };

  let data;
  try {
    data = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid request" }) };
  }

  if (data._hp) {
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid email" }) };
  }

  const sheets = getSheets();
  const sheetId = process.env.GOOGLE_SHEET_ID;

  if (isOpen()) {
    // ── Applications are open ──

    // Send email FIRST
    let sendTime;
    let emailSent = false;
    try {
      await withRetry(async () => sendEmail({ to: email, ...applyResponse }), 3);
      sendTime = timestamp();
      emailSent = true;
    } catch (emailErr) {
      console.error("Email send failed after retries:", emailErr);
    }

    // Update the sheet — save the row regardless of email outcome
    try {
      const existing = await withRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: sheetId,
          range: "Waitlist!B:B",
        })
      );
      const rows = existing.data.values || [];

      let existingRow = -1;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i][0] && rows[i][0].toLowerCase() === email.toLowerCase()) {
          existingRow = i + 1;
          break;
        }
      }

      if (existingRow > 0) {
        if (emailSent) {
          await withRetry(() =>
            sheets.spreadsheets.values.update({
              spreadsheetId: sheetId,
              range: `Waitlist!F${existingRow}`,
              valueInputOption: "USER_ENTERED",
              requestBody: { values: [[sendTime]] },
            })
          );
        }
      } else {
        await withRetry(() =>
          sheets.spreadsheets.values.append({
            spreadsheetId: sheetId,
            range: "Waitlist!A:F",
            valueInputOption: "USER_ENTERED",
            requestBody: {
              values: [[timestamp(), email, "", "n/a (applied after launch)", "Applied via site", emailSent ? sendTime : ""]],
            },
          })
        );
      }
    } catch (sheetErr) {
      console.error(`SHEET_WRITE_FAILED ${email} ${timestamp()}`, sheetErr);
    }

    // If email failed, return 500 so the person sees "press Apply again"
    if (!emailSent) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: "Email failed" }) };
    }
  } else {
    // ── Before launch — waitlist mode ──
    try {
      const existing = await withRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: sheetId,
          range: "Waitlist!B:B",
        })
      );
      const rows = existing.data.values || [];
      const isDupe = rows.some((r) => r[0] && r[0].toLowerCase() === email.toLowerCase());
      if (isDupe) {
        return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
      }

      await withRetry(() =>
        sheets.spreadsheets.values.append({
          spreadsheetId: sheetId,
          range: "Waitlist!A:F",
          valueInputOption: "USER_ENTERED",
          requestBody: {
            values: [[timestamp(), email, "", "", "", ""]],
          },
        })
      );

      try {
        await withRetry(async () => sendEmail({ to: email, ...thankYou }), 3);

        const updated = await withRetry(() =>
          sheets.spreadsheets.values.get({
            spreadsheetId: sheetId,
            range: "Waitlist!B:B",
          })
        );
        const allRows = updated.data.values || [];
        let rowIndex = -1;
        for (let i = allRows.length - 1; i >= 0; i--) {
          if (allRows[i][0] && allRows[i][0].toLowerCase() === email.toLowerCase()) {
            rowIndex = i + 1;
            break;
          }
        }
        if (rowIndex > 0) {
          await withRetry(() =>
            sheets.spreadsheets.values.update({
              spreadsheetId: sheetId,
              range: `Waitlist!C${rowIndex}`,
              valueInputOption: "USER_ENTERED",
              requestBody: { values: [[timestamp()]] },
            })
          );
        }
      } catch (emailErr) {
        console.error("Email send failed:", emailErr);
      }
    } catch (err) {
      console.error("Google Sheets error:", err);
      return { statusCode: 500, headers, body: JSON.stringify({ error: "Failed to save" }) };
    }
  }

  return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
};
