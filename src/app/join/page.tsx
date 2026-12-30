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
        Pick a display name and a team. If your team already exists, you&apos;ll be added to it.
      </p>
      <JoinForm />
    </section>
  );
}
