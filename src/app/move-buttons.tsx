"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { Button } from "@/components/button";

const layouts = {
  column: { back: "up", forward: "down", BackIcon: ArrowUp, ForwardIcon: ArrowDown },
  row: { back: "earlier", forward: "later", BackIcon: ArrowLeft, ForwardIcon: ArrowRight },
};

type MoveButtonsProps = {
  /** The item's own, which the ids of the buttons begin with. */
  id: string;
  /** What the item is called, as in "Move value L up". */
  name: string;
  index: number;
  /** How many items there are. */
  count: number;
  /** Whether the items are below or next to each other. */
  layout: keyof typeof layouts;
  disabled?: boolean;
  onMove: (place: number) => void;
  /** From useFocusAfterChange, because the browser takes the focus from what moves. */
  focusOn: (id: string) => void;
};

/** Moves an item to the place before or after, for those who cannot or would rather not drag. */
export function MoveButtons({
  id,
  name,
  index,
  count,
  layout,
  disabled = false,
  onMove,
  focusOn,
}: MoveButtonsProps) {
  const { back, forward, BackIcon, ForwardIcon } = layouts[layout];
  const last = count - 1;
  const ids = { back: `${id}-back`, forward: `${id}-forward` };

  function move(direction: keyof typeof ids) {
    const place = direction === "back" ? index - 1 : index + 1;
    onMove(place);
    // At either end, the button that was pressed can do no more.
    focusOn(ids[place === 0 ? "forward" : place === last ? "back" : direction]);
  }

  return (
    <>
      <Button
        id={ids.back}
        variant="secondary"
        aria-label={`Move ${name} ${back}`}
        disabled={disabled || index === 0}
        onClick={() => move("back")}
      >
        <BackIcon aria-hidden className="size-5" />
      </Button>
      <Button
        id={ids.forward}
        variant="secondary"
        aria-label={`Move ${name} ${forward}`}
        disabled={disabled || index === last}
        onClick={() => move("forward")}
      >
        <ForwardIcon aria-hidden className="size-5" />
      </Button>
    </>
  );
}
