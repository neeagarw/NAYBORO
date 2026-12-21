import { LoginForm } from "./LoginForm";
import { isBetaSite, publicSiteUrl } from "@/lib/store";
import { siteMode } from "@/lib/landing";

export const metadata = { title: "Log in" };

// The launch state is read on the server (cached), so the heading never flashes between
// "Beta tester sign in" and the launched wording. ?next= and ?error= are read in the browser.
export default async function LoginPage() {
  const mode = await siteMode();
  return <LoginForm joinUrl={isBetaSite() ? publicSiteUrl() : "/"} betaCode={isBetaSite() && !!process.env.BETA_LOGIN_CODE}
    google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "1"} siteMode={mode} />;
}
