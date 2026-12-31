import { redirect } from "next/navigation";
import { JoinPinReveal } from "@/components/JoinPinReveal";
import { getPinFlash } from "@/lib/pin-flash";

export const dynamic = "force-dynamic";

/**
 * One-shot PIN reveal after register / self-reset.
 * Flash cookie is read-only here; a client Server Action clears it after paint.
 * (PR #16 used cookies().set during RSC render → production crash on this page.)
 */
export default async function JoinPinPage() {
  const flash = await getPinFlash();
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
      <JoinPinReveal flash={flash} />
    </section>
  );
}
