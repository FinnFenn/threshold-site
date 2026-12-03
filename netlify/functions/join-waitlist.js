const { google } = require("googleapis");
const { sendEmail } = require("./lib/send");
const { thankYou, applyResponse } = require("./lib/emails");
const { isOpen } = require("./lib/launch");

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

  try {
    const sheets = getSheets();
    const sheetId = process.env.GOOGLE_SHEET_ID;

    if (isOpen()) {
      // ── Applications are open ──
      const existing = await sheets.spreadsheets.values.get({
        spreadsheetId: sheetId,
        range: "Waitlist!A:F",
      });
      const rows = existing.data.values || [];

      // Find existing row by email
      let existingRow = -1;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i][1] && rows[i][1].toLowerCase() === email.toLowerCase()) {
          existingRow = i + 1; // 1-based
          break;
        }
      }

      if (existingRow > 0) {
        // Email already in sheet — send applyResponse and stamp column F
        try {
          await sendEmail({ to: email, ...applyResponse });
          await sheets.spreadsheets.values.update({
            spreadsheetId: sheetId,
            range: `Waitlist!F${existingRow}`,
            valueInputOption: "USER_ENTERED",
            requestBody: { values: [[timestamp()]] },
          });
        } catch (emailErr) {
          console.error("Email send failed:", emailErr);
        }
      } else {
        // New email — append row and send applyResponse
        await sheets.spreadsheets.values.append({
          spreadsheetId: sheetId,
          range: "Waitlist!A:F",
          valueInputOption: "USER_ENTERED",
          requestBody: {
            values: [[timestamp(), email, "", "n/a (applied after launch)", "Applied via site", ""]],
          },
        });

        try {
          await sendEmail({ to: email, ...applyResponse });

          // Find the row we just wrote
          const updated = await sheets.spreadsheets.values.get({
            spreadsheetId: sheetId,
            range: "Waitlist!B:B",
          });
          const allRows = updated.data.values || [];
          let rowIndex = -1;
          for (let i = allRows.length - 1; i >= 0; i--) {
            if (allRows[i][0] && allRows[i][0].toLowerCase() === email.toLowerCase()) {
              rowIndex = i + 1;
              break;
            }
          }
          if (rowIndex > 0) {
            await sheets.spreadsheets.values.update({
              spreadsheetId: sheetId,
              range: `Waitlist!F${rowIndex}`,
              valueInputOption: "USER_ENTERED",
              requestBody: { values: [[timestamp()]] },
            });
          }
        } catch (emailErr) {
          console.error("Email send failed:", emailErr);
        }
      }
    } else {
      // ── Before launch — waitlist mode ──
      const existing = await sheets.spreadsheets.values.get({
        spreadsheetId: sheetId,
        range: "Waitlist!B:B",
      });
      const rows = existing.data.values || [];
      const isDupe = rows.some((r) => r[0] && r[0].toLowerCase() === email.toLowerCase());
      if (isDupe) {
        return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
      }

      await sheets.spreadsheets.values.append({
        spreadsheetId: sheetId,
        range: "Waitlist!A:F",
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [[timestamp(), email, "", "", "", ""]],
        },
      });

      try {
        await sendEmail({ to: email, ...thankYou });

        const updated = await sheets.spreadsheets.values.get({
          spreadsheetId: sheetId,
          range: "Waitlist!B:B",
        });
        const allRows = updated.data.values || [];
        let rowIndex = -1;
        for (let i = allRows.length - 1; i >= 0; i--) {
          if (allRows[i][0] && allRows[i][0].toLowerCase() === email.toLowerCase()) {
            rowIndex = i + 1;
            break;
          }
        }
        if (rowIndex > 0) {
          await sheets.spreadsheets.values.update({
            spreadsheetId: sheetId,
            range: `Waitlist!C${rowIndex}`,
            valueInputOption: "USER_ENTERED",
            requestBody: { values: [[timestamp()]] },
          });
        }
      } catch (emailErr) {
        console.error("Email send failed:", emailErr);
      }
    }
  } catch (err) {
    console.error("Google Sheets error:", err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Failed to save" }) };
  }

  return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
};
