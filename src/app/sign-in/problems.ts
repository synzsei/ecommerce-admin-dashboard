type AuthError = { status: number; code?: string };

/** Why the sign-in endpoints refused. What was entered being wrong is for the form to put in words. */
export function describeProblem({ status, code }: AuthError, wrongInput: string) {
  if (code === "DEACTIVATED") return "You no longer have access. Ask an Owner or Admin.";
  if (code === "ACCOUNT_TEMPORARILY_LOCKED") {
    return "Too many wrong codes. Wait 15 minutes, then try again.";
  }
  // 400 is a malformed email or an overlong password, which is no reason to answer differently.
  if (status === 400 || status === 401) return wrongInput;
  if (status === 429) return "Too many attempts. Wait a moment, then try again.";
  return "Signing in did not work. Try again.";
}

/** Why no code will do until the password has been entered again, if that is so. */
export function describeStartOver({ code }: AuthError) {
  switch (code) {
    case "INVALID_TWO_FACTOR_COOKIE":
      return "That took too long. Enter your password again.";
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return "Too many wrong codes. Enter your password again.";
    case "TOTP_NOT_ENABLED":
    case "BACKUP_CODES_NOT_ENABLED":
      return "Two-factor sign-in was just turned off. Enter your password again.";
  }
}
