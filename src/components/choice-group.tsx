"use client";

import { useId } from "react";

type ChoiceGroupProps<Value extends string> = {
  label: string;
  /** For when a heading right above it already says the same. */
  isLabelHidden?: boolean;
  /** What a form around it calls the choice. */
  name?: string;
  /** In order. A sample stands before the label and is decoration. */
  choices: { value: Value; label: string; sample: React.ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
};

/** A few choices that are all in view, of which one is chosen. */
export function ChoiceGroup<Value extends string>({
  label,
  isLabelHidden = false,
  name,
  choices,
  value,
  onChange,
}: ChoiceGroupProps<Value>) {
  const ownName = useId();

  return (
    <fieldset>
      <legend className={isLabelHidden ? "sr-only" : "pb-2 font-medium"}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-input bg-card py-2 pr-5 pl-4 font-medium text-foreground hover:bg-muted has-checked:border-foreground has-checked:bg-tint"
          >
            <input
              type="radio"
              name={name ?? ownName}
              value={choice.value}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-input checked:border-6 checked:border-foreground"
            />
            <span aria-hidden className="contents">
              {choice.sample}
            </span>
            <span className="min-w-0 wrap-anywhere">{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
