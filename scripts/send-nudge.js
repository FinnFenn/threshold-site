#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const { Resend } = require("resend");
const { nudge } = require("../netlify/functions/lib/emails");
const { withRetry } = require("../netlify/functions/lib/retry");

const ROOT = path.resolve(__dirname, "..");
const RECIPIENTS_FILE = path.join(ROOT, "nudge-recipients.txt");
const SENT_LOG = path.join(ROOT, "nudge-sent.log");
const FAILED_LOG = path.join(ROOT, "nudge-failed.log");

function loadRecipients() {
  if (!fs.existsSync(RECIPIENTS_FILE)) {
    console.error("Missing nudge-recipients.txt in repo root. Add one email per line.");
    process.exit(1);
  }
  const lines = fs.readFileSync(RECIPIENTS_FILE, "utf-8").split("\n");
  const seen = new Set();
  const emails = [];
  for (const raw of lines) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith("#")) continue;
    if (seen.has(line)) continue;
    seen.add(line);
    emails.push(line);
  }
  return emails;
}

function loadSentLog() {
  if (!fs.existsSync(SENT_LOG)) return new Set();
  const lines = fs.readFileSync(SENT_LOG, "utf-8").split("\n");
  const sent = new Set();
  for (const line of lines) {
    const email = line.split("\t")[0].trim().toLowerCase();
    if (email) sent.add(email);
  }
  return sent;
}

function timestamp() {
  return new Date().toLocaleString("en-GB", { timeZone: "Europe/London" }).replace(",", "");
}

async function main() {
  const args = process.argv.slice(2);
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.error("RESEND_API_KEY is not set. Run:\n  export RESEND_API_KEY=$(npx netlify-cli env:get RESEND_API_KEY)");
    process.exit(1);
  }

  const recipients = loadRecipients();
  const alreadySent = loadSentLog();
  const email_template = nudge();
  const client = new Resend(apiKey);

  if (args[0] === "--test" && args[1]) {
    const testAddr = args[1].trim().toLowerCase();
    console.log(`Sending test nudge to ${testAddr}...`);
    const { data, error } = await client.emails.send({
      from: email_template.from,
      replyTo: email_template.replyTo,
      to: testAddr,
      subject: `[TEST] ${email_template.subject}`,
      text: email_template.text,
      html: email_template.html,
    });
    if (error) {
      console.error("Failed:", error.message);
      process.exit(1);
    }
    console.log(`Sent (id: ${data.id})`);
    return;
  }

  if (args[0] === "--send") {
    const toSend = recipients.filter((e) => !alreadySent.has(e));
    const skipped = recipients.length - toSend.length;
    console.log(`Sending to ${toSend.length} recipients (${skipped} already sent, ${recipients.length} total)`);

    let sent = 0;
    let failed = 0;

    for (const email of toSend) {
      try {
        await withRetry(async () => {
          const { data, error } = await client.emails.send({
            from: email_template.from,
            replyTo: email_template.replyTo,
            to: email,
            subject: email_template.subject,
            text: email_template.text,
            html: email_template.html,
            headers: { "Idempotency-Key": "nudge-2026-12-07-" + email },
          });
          if (error) throw new Error(error.message);
          console.log(`  ✓ ${email} (id: ${data.id})`);
        }, 3);
        fs.appendFileSync(SENT_LOG, `${email}\t${timestamp()}\n`);
        sent++;
      } catch (err) {
        console.error(`  ✗ ${email}: ${err.message}`);
        fs.appendFileSync(FAILED_LOG, `${email}\t${timestamp()}\t${err.message}\n`);
        failed++;
      }

      // 700ms between sends
      if (toSend.indexOf(email) < toSend.length - 1) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    console.log(`\nDone: ${sent} sent, ${skipped} skipped, ${failed} failed`);
    return;
  }

  // Default: dry run
  console.log(`DRY RUN — ${recipients.length} recipients:\n`);
  for (const email of recipients) {
    const status = alreadySent.has(email) ? " (already sent)" : "";
    console.log(`  ${email}${status}`);
  }
  console.log(`\nTo send a test:  node scripts/send-nudge.js --test you@example.com`);
  console.log(`To send for real: node scripts/send-nudge.js --send`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
