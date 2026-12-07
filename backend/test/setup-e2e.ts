// E2E suites exercise the API as a freshly registered user. Disable the
// production email-verification gate so registration -> login works without a
// real mailbox, and keep the rest of the app configuration untouched.
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
