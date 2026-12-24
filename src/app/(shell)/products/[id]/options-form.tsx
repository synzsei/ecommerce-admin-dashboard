"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { inputStyle, TextField } from "@/components/text-field";
import {
  countCombinations,
  MAX_COMBINATIONS,
  MAX_OPTIONS,
  planVariants,
  type Option,
} from "@/operations/combinations";
import type { Variant } from "@/operations/products";
import { saveOptions } from "./actions";

type OptionsFormProps = { productId: string; saved: Option[]; variants: Variant[] };

/** Adds, renames, reorders and removes the Options of a Product and their values, all in one go. */
export function OptionsForm({ productId, saved, variants }: OptionsFormProps) {
  const { isPending, result, change } = useChange();

  function save(options: Option[]) {
    const oldIds = new Set(saved.flatMap(({ id, values }) => [id, ...values.map(({ id }) => id)]));
    // The ids of new ones are only for this page.
    const keepOld = (id: string) => (oldIds.has(id) ? id : undefined);
    const to = options.map(({ id, name, values }) => ({
      id: keepOld(id),
      name,
      values: values.map(({ id, name }) => ({ id: keepOld(id), name })),
    }));
    change(() => saveOptions(productId, { from: saved, to }), "Saved the Options.");
  }

  return (
    <>
      <ChangeMessage result={result} />
      <OptionFields
        // Starts over whenever others are saved.
        key={JSON.stringify(saved)}
        saved={saved}
        variants={variants}
        isPending={isPending}
        onSave={save}
      />
    </>
  );
}

type OptionFieldsProps = Pick<OptionsFormProps, "saved" | "variants"> & {
  isPending: boolean;
  onSave: (options: Option[]) => void;
};

function OptionFields({ saved, variants, isPending, onSave }: OptionFieldsProps) {
  const [options, setOptions] = useState(saved);
  const [moved, setMoved] = useState("");
  const newId = useNewId();
  const focusOn = useFocusAfterChange();

  const changeOption = (option: Option) =>
    setOptions(options.map((other) => (other.id === option.id ? option : other)));

  function addOption() {
    const option = { id: newId(), name: "", values: [{ id: newId(), name: "" }] };
    setOptions([...options, option]);
    focusOn(option.id);
  }

  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    onSave(options);
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-4">
      {options.length === 0 && (
        <p>
          Does this Product come in several forms, such as sizes or colors? Add an Option for each
          way in which they differ.
        </p>
      )}
      {options.length > 0 && (
        <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
          {options.map((option, index) => (
            <OptionField
              key={option.id}
              option={option}
              number={index + 1}
              onChange={changeOption}
              newId={newId}
              focusOn={focusOn}
              onMoved={setMoved}
              buttons={
                <ItemButtons
                  items={options}
                  index={index}
                  fallbackName={`Option ${index + 1}`}
                  canRemove
                  onChange={setOptions}
                  focusOn={focusOn}
                  onMoved={setMoved}
                />
              }
            />
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {moved}
      </p>
      <Preview saved={saved} options={options} variants={variants} />
      <div className="flex flex-wrap gap-2">
        {(options.length > 0 || saved.length > 0) && (
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save Options"}
          </Button>
        )}
        {options.length < MAX_OPTIONS && (
          <Button id={addOptionId} variant="secondary" onClick={addOption}>
            Add an Option
          </Button>
        )}
      </div>
      <p className="text-muted-foreground">
        At most {MAX_OPTIONS} Options, which make at most {MAX_COMBINATIONS} combinations.
      </p>
    </form>
  );
}

const addOptionId = "add-option";

type OptionFieldProps = {
  option: Option;
  number: number;
  onChange: (option: Option) => void;
  newId: () => string;
  focusOn: (id: string) => void;
  onMoved: (message: string) => void;
  buttons: React.ReactNode;
};

function OptionField({
  option,
  number,
  onChange,
  newId,
  focusOn,
  onMoved,
  buttons,
}: OptionFieldProps) {
  const { id, name, values } = option;
  const title = name.trim() || `Option ${number}`;
  const setValues = (values: Option["values"]) => onChange({ ...option, values });

  function addValue(after = values.length - 1) {
    const value = { id: newId(), name: "" };
    setValues(values.toSpliced(after + 1, 0, value));
    focusOn(value.id);
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="sr-only">Option {number}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span aria-hidden className="font-display text-lg font-medium">
          Option {number}
        </span>
        <span className="flex gap-2">{buttons}</span>
      </div>
      <TextField
        id={id}
        label="Name, such as Size"
        autoComplete="off"
        required
        value={name}
        onChange={(event) => onChange({ ...option, name: event.target.value })}
      />
      <span aria-hidden className="-mb-1.5 font-medium">
        Values
      </span>
      <ul aria-label={`Values of ${title}`} className="flex flex-col gap-2">
        {values.map((value, index) => (
          <li key={value.id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-full sm:basis-28">
              <input
                id={value.id}
                aria-label={`Value ${index + 1} of ${title}`}
                autoComplete="off"
                required
                className={inputStyle}
                value={value.name}
                onChange={(event) =>
                  setValues(values.with(index, { ...value, name: event.target.value }))
                }
                onKeyDown={(event) => {
                  // For typing one after another, rather than saving after the first.
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (value.name.trim()) addValue(index);
                }}
              />
            </span>
            <ItemButtons
              items={values}
              index={index}
              fallbackName={`value ${index + 1}`}
              canRemove={values.length > 1}
              onChange={setValues}
              focusOn={focusOn}
              onMoved={onMoved}
            />
          </li>
        ))}
      </ul>
      <span>
        <Button variant="secondary" onClick={() => addValue()}>
          Add a value <span className="sr-only">to {title}</span>
        </Button>
      </span>
    </fieldset>
  );
}

type ItemButtonsProps<Item> = {
  /** All of the Options, or all values of one. */
  items: Item[];
  index: number;
  /** What to call the item until it has a name. */
  fallbackName: string;
  canRemove: boolean;
  onChange: (items: Item[]) => void;
  focusOn: (id: string) => void;
  /** Says where the item is now, for screen readers. */
  onMoved: (message: string) => void;
};

/** Moves and removes an Option or value. */
function ItemButtons<Item extends { id: string; name: string }>({
  items,
  index,
  fallbackName,
  canRemove,
  onChange,
  focusOn,
  onMoved,
}: ItemButtonsProps<Item>) {
  const item = items[index]!;
  const name = item.name.trim() || fallbackName;
  const last = items.length - 1;
  const idOf = (direction: "up" | "down") => `${item.id}-${direction}`;

  function move(direction: "up" | "down") {
    const place = direction === "up" ? index - 1 : index + 1;
    onChange(items.toSpliced(index, 1).toSpliced(place, 0, item));
    onMoved(`${name} is now ${place + 1} of ${items.length}.`);
    // At either end, the button that was pressed can do no more.
    focusOn(idOf(place === 0 ? "down" : place === last ? "up" : direction));
  }

  function remove() {
    onChange(items.toSpliced(index, 1));
    focusOn((items[index - 1] ?? items[index + 1])?.id ?? addOptionId);
  }

  return (
    <>
      <Button
        id={idOf("up")}
        variant="secondary"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => move("up")}
      >
        <ArrowUp aria-hidden className="size-5" />
      </Button>
      <Button
        id={idOf("down")}
        variant="secondary"
        aria-label={`Move ${name} down`}
        disabled={index === last}
        onClick={() => move("down")}
      >
        <ArrowDown aria-hidden className="size-5" />
      </Button>
      {canRemove && (
        <Button variant="secondary" aria-label={`Remove ${name}`} onClick={remove}>
          <X aria-hidden className="size-5" />
        </Button>
      )}
    </>
  );
}

type PreviewProps = { saved: Option[]; options: Option[]; variants: Variant[] };

/** Says what saving would do to the Variants, before it is done. */
function Preview({ saved, options, variants }: PreviewProps) {
  const count = countCombinations(options);
  if (count > MAX_COMBINATIONS) {
    return (
      <p className="text-error">
        These make {count} combinations, which is more than {MAX_COMBINATIONS}.
      </p>
    );
  }
  const { added, dropped } = planVariants(saved, options, variants);
  if (added.length === 0 && dropped.length === 0) return null;
  const counted = (variants: unknown[]) =>
    variants.length === 1 ? "1 Variant" : `${variants.length} Variants`;
  return (
    <p>
      {added.length > 0 && `Saving adds ${counted(added)}. `}
      {dropped.length > 0 && `Saving removes ${counted(dropped)}, with their SKUs and prices.`}
    </p>
  );
}

/** Makes up ids for what is not saved yet. */
function useNewId() {
  const prefix = useId();
  const count = useRef(0);
  return () => `${prefix}-${++count.current}`;
}

/** Moves the focus to what a change has just added or moved, once it is there. */
function useFocusAfterChange() {
  const target = useRef<string>(undefined);
  useEffect(() => {
    if (!target.current) return;
    document.getElementById(target.current)?.focus();
    target.current = undefined;
  });
  return (id: string) => {
    target.current = id;
  };
}
