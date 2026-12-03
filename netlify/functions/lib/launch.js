const LAUNCH_AT = new Date("2026-12-03T13:59:00Z");
const FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLScPEb7JLdR0CjfOxCvoEsIMALDENewJWOg2vwP_P35_XxYCRw/viewform?usp=header";

function isOpen() {
  return Date.now() >= LAUNCH_AT.getTime();
}

module.exports = { LAUNCH_AT, FORM_URL, isOpen };
