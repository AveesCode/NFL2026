import { redirect } from "next/navigation";
import { PinReveal } from "@/components/PinReveal";
import { takePinFlash } from "@/lib/pin-flash";

export const dynamic = "force-dynamic";

/**
 * One-shot PIN reveal after register / self-reset.
 * Register sets a session cookie then redirects here — /join would otherwise
 * redirect logged-in users to /games and skip PinReveal (losing the plaintext PIN).
 */
export default async function JoinPinPage() {
  const flash = await takePinFlash();
  if (!flash) {
    redirect("/join?mode=login");
  }

  return (
    <section className="panel">
      <h1>Save your login PIN</h1>
      <p className="lede">
        This PIN is shown once. Copy it now — you need it with your email to log in later. An admin
        can reset it if you lose it.
      </p>
      <PinReveal
        pin={flash.pin}
        email={flash.email}
        message={flash.message}
        emailDelivered={flash.emailDelivered}
      />
    </section>
  );
}
