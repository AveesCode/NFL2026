import { redirect } from "next/navigation";
import { JoinForm } from "@/components/JoinForm";
import { getSessionPlayer } from "@/lib/auth";

type SearchParams = Promise<{ mode?: string; email?: string }>;

export default async function JoinPage({ searchParams }: { searchParams: SearchParams }) {
  const player = await getSessionPlayer();
  if (player) redirect("/games");

  const params = await searchParams;
  // Default to Log in; only open Register when explicitly requested.
  const initialMode = params.mode === "register" ? "register" : "login";
  const initialEmail = typeof params.email === "string" ? params.email : "";

  return (
    <section className="panel">
      <h1>Login/Join</h1>
      <p className="lede">
        Log in with your email and 6-digit login PIN. New here? Switch to the{" "}
        <strong>Register</strong> tab to verify your email, pick a name and team, then get a PIN.
        Codes are emailed when Resend is configured; otherwise they appear on screen. Forgot PIN?{" "}
        Use Reset Login PIN.
      </p>
      <JoinForm initialMode={initialMode} initialEmail={initialEmail} />
    </section>
  );
}
