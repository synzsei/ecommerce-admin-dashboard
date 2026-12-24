"use client";

import { Dialog as RadixDialog } from "radix-ui";
import { useRef } from "react";

type DialogProps = {
  title: string;
  /** The button that opens it. */
  trigger: React.ReactElement;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: React.ReactNode;
};

/** Asks for something without leaving the page. Put a DialogClose in it to call it off. */
export function Dialog({ title, trigger, isOpen, onOpenChange, children }: DialogProps) {
  const isCalledOff = useRef(false);

  return (
    <RadixDialog.Root
      open={isOpen}
      onOpenChange={(opens) => {
        isCalledOff.current = !opens;
        onOpenChange(opens);
      }}
    >
      <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>
      {/* Gone at once when it closes. Radix would hold on to the focus for one render more, and take
          it back from a message that appears just then. */}
      {isOpen && (
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-20 bg-ink/60" />
          <RadixDialog.Content
            // The title and the labels inside say enough.
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              // The button gets the focus back, unless what was asked for is done: then a message
              // that says so takes it.
              if (!isCalledOff.current) event.preventDefault();
            }}
            className="fixed inset-x-3 top-1/2 z-30 mx-auto flex max-h-[calc(100dvh-1.5rem)] max-w-md -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-card border border-border bg-popover p-6 text-foreground shadow-menu"
          >
            <RadixDialog.Title className="font-display text-xl font-medium wrap-anywhere">
              {title}
            </RadixDialog.Title>
            {children}
          </RadixDialog.Content>
        </RadixDialog.Portal>
      )}
    </RadixDialog.Root>
  );
}

/** Turns the button inside it into one that closes the dialog. */
export function DialogClose({ children }: { children: React.ReactElement }) {
  return <RadixDialog.Close asChild>{children}</RadixDialog.Close>;
}
