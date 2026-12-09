import { existsSync, readFileSync } from 'node:fs';

// E2E suites exercise the API as a freshly registered user. Disable the
// production email-verification gate so registration -> login works without a
// real mailbox, and keep the rest of the app configuration untouched.
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';

// Keep test data out of the development/demo database. The suites create
// airlines, hotels, posts and accounts, and running them against the app
// database left those fixtures visible in the UI.
function readEnvValue(key: string): string | undefined {
  if (!existsSync('.env')) return undefined;
  const line = readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim().replace(/^["']|["']$/g, '');
}

const uri = process.env.MONGODB_URI ?? readEnvValue('MONGODB_URI');
if (uri && !/-e2e(\?|$)/.test(uri)) {
  const [base, query] = uri.split('?');
  const slash = base.lastIndexOf('/');
  if (slash > -1) {
    const database = base.slice(slash + 1);
    if (database) {
      process.env.MONGODB_URI = `${base.slice(0, slash + 1)}${database}-e2e${query ? `?${query}` : ''}`;
    }
  }
}
