"use client";

import Link from "next/link";

type Props = {
  pin: string;
  message?: string;
  continueHref?: string;
};

export function PinReveal({ pin, message, continueHref = "/games" }: Props) {
  return (
    <div className="pin-reveal" role="status">
      <p className="form-ok">{message ?? "Save this PIN — you will need it to log in later."}</p>
      <p className="pin-reveal__code" aria-label="Your login PIN">
        {pin}
      </p>
      <p className="hint">It was also sent to your email. You can copy it now; it will not be shown again here.</p>
      <Link href={continueHref} className="btn-primary pin-reveal__cta">
        Continue to games
      </Link>
    </div>
  );
}
