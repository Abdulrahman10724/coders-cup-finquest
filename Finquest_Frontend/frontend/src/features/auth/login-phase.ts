/** Presentation-only signal from the login form to the decorative stage (seal, card). */
export type LoginPhase = "idle" | "submitting" | "success" | "failure";
export const LOGIN_PHASE_EVENT = "finquest:login-phase";

export function emitLoginPhase(phase: LoginPhase): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<LoginPhase>(LOGIN_PHASE_EVENT, { detail: phase }));
}
