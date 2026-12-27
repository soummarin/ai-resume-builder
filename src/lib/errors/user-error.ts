/** An error whose message is written for the user and safe to show as is. */
export class UserError extends Error {
  override name = "UserError";
}

export const GENERIC_ERROR = "Something went wrong on our end. Please try again.";
export const SESSION_ERROR = "Your session has expired. Please sign in again.";

type ValidationIssue = { path?: PropertyKey[]; message?: string };

function validationIssues(error: Error): ValidationIssue[] | null {
  if (!("issues" in error) || !Array.isArray(error.issues)) return null;
  return error.issues as ValidationIssue[];
}

/** Maps any thrown value to a message for the user, and says whether it needs investigating. */
export function toUserMessage(error: unknown): { message: string; unexpected: boolean } {
  if (error instanceof UserError) return { message: error.message, unexpected: false };
  if (error instanceof Error) {
    if (error.message.startsWith("Unauthorized"))
      return { message: SESSION_ERROR, unexpected: false };
    const issues = validationIssues(error);
    if (issues) {
      const { path = [], message = "Invalid value" } = issues[0] ?? {};
      const field = path
        .filter((part) => typeof part === "string")
        .join(" ")
        .replace(/_/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase();
      return {
        message: field ? `Please check "${field}": ${message}` : message,
        unexpected: false,
      };
    }
  }
  return { message: GENERIC_ERROR, unexpected: true };
}
