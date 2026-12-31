import { redirect } from "next/navigation";
import { JoinForm } from "@/components/JoinForm";
import { getSessionPlayer } from "@/lib/auth";

type SearchParams = Promise<{ mode?: string; email?: string }>;

export default async function JoinPage({ searchParams }: { searchParams: SearchParams }) {
  const player = await getSessionPlayer();
  if (player) redirect("/games");

  const params = await searchParams;
  const initialMode = params.mode === "login" ? "login" : "register";
  const initialEmail = typeof params.email === "string" ? params.email : "";

  return (
    <section className="panel">
      <h1>Join</h1>
      <p className="lede">
        Register with your email, pick a display name and team, verify with a code, then get a
        6-digit login PIN. Codes are emailed when Resend is configured; otherwise they appear on
        screen. Already registered? Log in with the <strong>same email</strong> + login PIN.
      </p>
      <JoinForm initialMode={initialMode} initialEmail={initialEmail} />
    </section>
  );
}
