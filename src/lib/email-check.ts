// Catches mistyped email domains before a sign-up is saved ("gmaip.com", "gmil.com"). Plain .ts: used by the
// waitlist form (to suggest a fix) and by /api/waitlist (to refuse the address).
const COMMON = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "aol.com", "live.com", "msn.com", "me.com", "protonmail.com", "yahoo.co.in", "rediffmail.com"];

function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Real providers that sit one letter away from a common one.
const REAL = new Set(["mail.com", "ymail.com", "gmx.com", "aim.com", "mac.com", "att.net", "live.in", "outlook.in", "email.com", "inbox.com", "zoho.com", "yandex.com"]);

/** "neha@gmil.com" → "neha@gmail.com"; null when the domain looks fine. */
export function emailTypoFix(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const domain = email.slice(at + 1).toLowerCase();
  if (COMMON.includes(domain) || REAL.has(domain)) return null;
  const best = COMMON.map((c) => [c, distance(domain, c)] as const).sort((x, y) => x[1] - y[1])[0];
  return best && best[1] <= 2 ? `${email.slice(0, at)}@${best[0]}` : null;
}
