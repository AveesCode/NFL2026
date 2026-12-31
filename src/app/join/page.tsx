import { redirect } from "next/navigation";
import { JoinForm } from "@/components/JoinForm";
import { getSessionPlayer } from "@/lib/auth";

export default async function JoinPage() {
  const player = await getSessionPlayer();
  if (player) redirect("/games");

  return (
    <section className="panel">
      <h1>Join</h1>
      <p className="lede">
        Register with your email, pick a display name and team, verify with a code, then get a
        6-digit login PIN. Codes are emailed when Resend is configured; otherwise they appear on
        screen. Already registered? Log in with email + PIN.
      </p>
      <JoinForm />
    </section>
  );
}
