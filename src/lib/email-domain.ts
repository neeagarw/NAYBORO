import "server-only";
import { promises as dns } from "node:dns";

/** False only when DNS says the domain can't receive mail (no MX and no address). A slow or failing lookup counts
 *  as fine: we never turn a real person away because DNS hiccupped. */
export async function domainTakesMail(email: string): Promise<boolean> {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  const lookup = (async () => {
    try { return (await dns.resolveMx(domain)).length > 0; }
    catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== "ENOTFOUND" && code !== "ENODATA") return true;
      try { return (await dns.resolve4(domain)).length > 0; } catch { /* fall through */ }
      // Only believe "no such domain" if DNS can see a domain we know is real; otherwise DNS itself is down.
      try { await dns.resolveMx("gmail.com"); return false; } catch { return true; }
    }
  })();
  return Promise.race([lookup, new Promise<boolean>((r) => setTimeout(() => r(true), 1500))]);
}
