import { trackEvent } from "./analytics.functions";

type SignInMethod = "email" | "google";
export type FileMethod = "pdf" | "docx" | "txt" | "scan";

/** Fire and forget: analytics must never interrupt the user. */
export const trackSignIn = (method: SignInMethod) =>
  void trackEvent({ data: { event: "signin_completed", method } }).catch(() => {});

export const trackUpload = (method: FileMethod) =>
  void trackEvent({ data: { event: "resume_upload", method } }).catch(() => {});
