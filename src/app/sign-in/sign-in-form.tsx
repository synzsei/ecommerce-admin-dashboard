"use client";

import { useState } from "react";
import { CodeForm } from "./code-form";
import { PasswordForm } from "./password-form";

/** Asks for the password, and then for a code from whoever turned on two-factor sign-in. */
export function SignInForm() {
  const [start, setStart] = useState<{ email: string; problem?: string }>({ email: "" });
  const [isCodeNeeded, setIsCodeNeeded] = useState(false);

  if (!isCodeNeeded) {
    return (
      <PasswordForm
        start={start}
        onCodeNeeded={(email) => {
          setStart({ email });
          setIsCodeNeeded(true);
        }}
      />
    );
  }
  return (
    <CodeForm
      onStartOver={(problem) => {
        setStart({ ...start, problem });
        setIsCodeNeeded(false);
      }}
    />
  );
}
