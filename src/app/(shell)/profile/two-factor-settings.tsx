"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import type { Outcome } from "@/app/outcome";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { TextField } from "@/components/text-field";
import {
  replaceBackupCodes,
  startTwoFactorSetup,
  turnOffTwoFactor,
  turnOnTwoFactor,
} from "./actions";

type Step =
  | { name: "overview" }
  | { name: "setting up"; key: string; uri: string }
  | { name: "making codes" }
  | { name: "turning off" }
  | { name: "saving codes"; backupCodes: string[] };

const overview: Step = { name: "overview" };

export function TwoFactorSettings({ isOn, email }: { isOn: boolean; email: string }) {
  const [step, setStep] = useState<Step>(overview);
  const { isPending, result, change } = useChange();

  const startSetup = () =>
    change(async () => {
      setStep({ name: "setting up", ...(await startTwoFactorSetup()) });
      return {};
    }, "Scan this code with an authenticator app, then enter what it shows.");

  /** For what makes backup codes, which are then shown until they are saved. */
  const makeCodes = (make: () => ReturnType<typeof replaceBackupCodes>, done: string) =>
    change(async () => {
      const { backupCodes, ...outcome } = await make();
      if (backupCodes) setStep({ name: "saving codes", backupCodes });
      return outcome;
    }, done);

  /** Goes back to the start, and says so, because the button that was pressed is gone. */
  const finish = (done: string, work: () => Promise<Outcome> = async () => ({})) =>
    change(work, done, () => setStep(overview));

  const cancel = () => finish("Nothing was changed.");

  return (
    <div className="flex flex-col items-start gap-4">
      <ChangeMessage result={result} />
      {step.name === "overview" && !isOn && (
        <>
          <p className="text-muted-foreground">
            It is off. Turn it on to make signing in ask for a code from an app on your phone as
            well as your password, so that a stolen password is not enough.
          </p>
          <Button disabled={isPending} onClick={startSetup}>
            Set up
          </Button>
        </>
      )}
      {step.name === "overview" && isOn && (
        <>
          <p className="text-muted-foreground">
            It is on. Signing in asks for a code from your authenticator app, or a backup code, as
            well as your password.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => setStep({ name: "making codes" })}
            >
              Make new backup codes
            </Button>
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => setStep({ name: "turning off" })}
            >
              Turn off
            </Button>
          </div>
        </>
      )}
      {step.name === "setting up" && (
        <>
          {/* Black on white in every look, unlike all else, because many apps cannot scan the reverse. */}
          <QRCodeSVG
            value={step.uri}
            size={200}
            marginSize={4}
            title="QR code for your authenticator app"
          />
          <p className="text-muted-foreground">
            If you cannot scan it, enter this key in the app:{" "}
            <span className="font-mono text-foreground">{step.key.match(/.{4}/g)?.join(" ")}</span>
          </p>
          <ConfirmForm
            email={email}
            asksForCode
            submitLabel="Turn on"
            isPending={isPending}
            onCancel={cancel}
            onSubmit={({ code, password }) =>
              makeCodes(
                () => turnOnTwoFactor({ key: step.key, code, password }),
                "Two-factor sign-in is on.",
              )
            }
          />
        </>
      )}
      {step.name === "making codes" && (
        <>
          <p className="text-muted-foreground">Your old backup codes will stop working.</p>
          <ConfirmForm
            email={email}
            submitLabel="Make new backup codes"
            isPending={isPending}
            onCancel={cancel}
            onSubmit={({ password }) =>
              makeCodes(() => replaceBackupCodes(password), "You have new backup codes.")
            }
          />
        </>
      )}
      {step.name === "turning off" && (
        <>
          <p className="text-muted-foreground">Signing in will only ask for your password.</p>
          <ConfirmForm
            email={email}
            submitLabel="Turn off"
            isPending={isPending}
            onCancel={cancel}
            onSubmit={({ password }) =>
              finish("Two-factor sign-in is off.", () => turnOffTwoFactor(password))
            }
          />
        </>
      )}
      {step.name === "saving codes" && (
        <>
          <p>
            Save these backup codes somewhere safe. Each one signs you in once without your app.
            They are not shown again.
          </p>
          <ul className="grid grid-cols-2 gap-x-8 gap-y-2 font-mono">
            {step.backupCodes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
          <Button onClick={() => finish("Your backup codes are no longer shown.")}>
            I have saved them
          </Button>
        </>
      )}
    </div>
  );
}

type ConfirmFormProps = {
  email: string;
  asksForCode?: boolean;
  submitLabel: string;
  isPending: boolean;
  onSubmit: (entered: { code: string; password: string }) => void;
  onCancel: () => void;
};

/** Every change to two-factor sign-in takes the password, so that an unattended device is not enough. */
function ConfirmForm({
  email,
  asksForCode = false,
  submitLabel,
  isPending,
  onSubmit,
  onCancel,
}: ConfirmFormProps) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    onSubmit({ code, password });
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col items-start gap-4">
      {/* Tells password managers whose password this is. */}
      <input type="email" autoComplete="username" readOnly hidden value={email} />
      <div className="flex w-full flex-col gap-4">
        {asksForCode && (
          <TextField
            label="Code from the app"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        )}
        <TextField
          label="Your password"
          type="password"
          autoComplete="current-password"
          required
          // Setting up starts at the QR code instead, further up.
          autoFocus={!asksForCode}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isPending}>
          {submitLabel}
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
