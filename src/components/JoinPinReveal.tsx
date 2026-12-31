"use client";

import { useEffect } from "react";
import { clearPinFlashAction } from "@/app/actions";
import type { PinFlashPayload } from "@/lib/pin-flash";
import { PinReveal } from "./PinReveal";

/**
 * Shows PinReveal and clears the httpOnly flash cookie via a Server Action.
 * Clearing must not happen in the Server Component (Next forbids cookies().set in RSC).
 */
export function JoinPinReveal({ flash }: { flash: PinFlashPayload }) {
  useEffect(() => {
    void clearPinFlashAction();
  }, []);

  return (
    <PinReveal
      pin={flash.pin}
      email={flash.email}
      message={flash.message}
      emailDelivered={flash.emailDelivered}
    />
  );
}
