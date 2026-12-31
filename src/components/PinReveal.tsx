"use client";

import Link from "next/link";

type Props = {
  pin: string;
  message?: string;
  emailDelivered?: boolean;
  continueHref?: string;
};

export function PinReveal({
  pin,
  message,
  emailDelivered = false,
  continueHref = "/games",
}: Props) {
  return (
    <div className="pin-reveal" role="status">
      <p className={emailDelivered ? "form-ok" : "form-warn"}>
        {message ??
          (emailDelivered
            ? "Save this PIN — you will need it to log in later."
            : "Email not sent — copy and save this PIN.")}
      </p>
      <p className="pin-reveal__code" aria-label="Your login PIN">
        {pin}
      </p>
      <p className="hint">
        {emailDelivered
          ? "It was also sent to your email. You can copy it now; it will not be shown again here."
          : "Copy it now — it will not be shown again here. Use email + this PIN to log in later."}
      </p>
      <Link href={continueHref} className="btn-primary pin-reveal__cta">
        Continue to games
      </Link>
    </div>
  );
}
