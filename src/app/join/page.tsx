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
        Register with your work email (we verify ownership), pick a display name and team, then get
        a 6-digit login PIN. Already registered? Log in with email + PIN.
      </p>
      <JoinForm />
    </section>
  );
}
