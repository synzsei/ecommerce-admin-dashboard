import { StatusDot } from "./status-dot";

export type Saving = "not started" | "under way" | "done" | "failed";

type SaveOutcomeProps = {
  saving: Saving;
  hasUnsaved: boolean;
  /** What to say once it is saved, and when that failed. */
  done: string;
  failed: string;
};

/** Says next to a Save button how things stand, also to screen readers. */
export function SaveOutcome({ saving, hasUnsaved, done, failed }: SaveOutcomeProps) {
  return (
    <>
      <p role="status" className="flex items-center gap-2">
        {saving === "under way" && "Saving…"}
        {saving === "done" && (
          <>
            <StatusDot tone="success" />
            {done}
          </>
        )}
        {saving === "not started" && hasUnsaved && (
          <>
            <StatusDot tone="warning" />
            Not saved yet
          </>
        )}
      </p>
      <p role="alert" className="rounded-control bg-error-soft px-5 py-2.5 text-error empty:hidden">
        {saving === "failed" && failed}
      </p>
    </>
  );
}
