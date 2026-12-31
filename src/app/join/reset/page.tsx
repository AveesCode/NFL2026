import { redirect } from "next/navigation";
import { ResetPinForm } from "@/components/ResetPinForm";
import { getSessionPlayer } from "@/lib/auth";

export default async function ResetPinPage() {
  const player = await getSessionPlayer();
  if (player) redirect("/games");

  return (
    <section className="panel">
      <h1>Reset PIN</h1>
      <p className="lede">
        Enter the email you registered with. We&apos;ll create a verification code (emailed when
        possible, otherwise shown here), then issue a new 6-digit login PIN.
      </p>
      <ResetPinForm />
    </section>
  );
}
