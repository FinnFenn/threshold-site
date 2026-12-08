const FROM = "Threshold <info@thresholdresidency.org>";
const REPLY_TO = "info@thresholdresidency.org";
const FOOTER = "You joined the waitlist at thresholdresidency.co.uk. Reply to be removed.";
const APPLY_FOOTER = "You applied at thresholdresidency.co.uk. Reply to be removed.";

function wrap(body, footer) {
  return `<!doctype html><html><body style="margin:0;padding:24px;font-family:Georgia,serif;font-size:16px;line-height:1.7;color:#080808;background:#ffffff;">${body}<p style="margin-top:40px;font-size:12px;color:#888;">${footer}</p></body></html>`;
}

const thankYou = {
  subject: "Expedition I",
  text: [
    "You\u2019re on the waitlist for Expedition I.",
    "",
    "Applications open on 2 December.",
    "",
    "Threshold",
    "",
    FOOTER,
  ].join("\n"),
  html: wrap(
    `<p>You\u2019re on the waitlist for Expedition I.</p>
<p>Applications open on 2 December.</p>
<p>Threshold</p>`,
    FOOTER
  ),
};

const EARLIER_FOOTER = "You registered interest in Threshold earlier this year. Reply to be removed.";

const earlierInterest = {
  subject: "Threshold",
  text: [
    "Earlier this year you registered interest in Threshold. We have been quiet while we built it.",
    "",
    "Expedition I begins on 29 December. Fifteen people, one month, in a secluded sanctuary, just north of London. No fees, no equity.",
    "",
    "Applications open on 2 December. You will be among the first to receive the link.",
    "",
    "Threshold",
    "",
    EARLIER_FOOTER,
  ].join("\n"),
  html: wrap(
    `<p>Earlier this year you registered interest in Threshold. We have been quiet while we built it.</p>
<p>Expedition I begins on 29 December. Fifteen people, one month, in a secluded sanctuary, just north of London. No fees, no equity.</p>
<p>Applications open on 2 December. You will be among the first to receive the link.</p>
<p>Threshold</p>`,
    EARLIER_FOOTER
  ),
};

function waitlistOpen(linkedinUrl) {
  return {
    subject: "Threshold Expedition I - Applications Open",
    text: [
      "Thank you for waiting.",
      "",
      "Applications are open now.",
      "",
      "We recommend you read over what we stand for as the secrets we have shared have changed over time.",
      "",
      linkedinUrl,
      "",
      "Threshold",
      "",
      FOOTER,
    ].join("\n"),
    html: wrap(
      `<p>Thank you for waiting.</p>
<p>Applications are open now.</p>
<p>We recommend you read over what we stand for as the secrets we have shared have changed over time.</p>
<p><a href="${linkedinUrl}" style="color:#1155CC;text-decoration:underline;">${linkedinUrl}</a></p>
<p>Threshold</p>`,
      FOOTER
    ),
  };
}

const applyResponse = {
  subject: "Threshold Expedition I - Applications Open",
  text: [
    "You\u2019ve taken the first step.",
    "",
    "We want to know more about you. Please fill in this form.",
    "https://thresholdresidency.org/form",
    "",
    "We will get back promptly with our response.",
    "",
    "The arc of application is: the form, a first interview with the team, a technical interview, and final round.",
    "",
    "Threshold",
    "",
    APPLY_FOOTER,
  ].join("\n"),
  html: wrap(
    `<p>You\u2019ve taken the first step.</p>
<p>We want to know more about you. Please fill in <a href="https://thresholdresidency.org/form" style="color:#1155CC;text-decoration:underline;">this form</a>.</p>
<p>We will get back promptly with our response.</p>
<p>The arc of application is: the form, a first interview with the team, a technical interview, and final round.</p>
<p>Threshold</p>`,
    APPLY_FOOTER
  ),
};

function nudge() {
  return {
    from: "Threshold <finn@thresholdresidency.org>",
    replyTo: "finn@thresholdresidency.org",
    subject: "Half the places on Expedition I Filled",
    text: [
      "Half the places on Expedition I are filled.",
      "",
      "We\u2019d still love to hear from you. There\u2019s no time to waste.",
      "",
      "Apply here: https://thresholdresidency.org/form",
      "",
      "Threshold",
      "",
      FOOTER,
    ].join("\n"),
    html: wrap(
      `<p>Half the places on Expedition I are filled.</p>
<p>We\u2019d still love to hear from you. There\u2019s no time to waste.</p>
<p><a href="https://thresholdresidency.org/form" style="color:#1155CC;text-decoration:underline;">Apply here.</a></p>
<p>Threshold</p>`,
      FOOTER
    ),
  };
}

module.exports = { FROM, REPLY_TO, thankYou, earlierInterest, waitlistOpen, applyResponse, nudge };
