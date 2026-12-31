"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, type ReactNode, type RefObject } from "react";
import { Button } from "./button";
import { SECTION_HEADING } from "./section-heading";

type Props = {
  /** Left out when something else opens it, such as a menu. */
  trigger?: ReactNode;
  /** Gets the focus back when there is no trigger to give it to. */
  returnTo?: RefObject<HTMLElement | null>;
  title: string;
  text: string;
  cancel: string;
  confirm: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => void;
};

/** Asks before something that can't be undone. The focus starts on Cancel. */
export function ConfirmDialog(props: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog.Root open={props.isOpen} onOpenChange={props.onOpenChange}>
      {props.trigger && <Dialog.Trigger asChild>{props.trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          role="alertdialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={() => props.returnTo?.current?.focus()}
          className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
        >
          <Dialog.Title className={`${SECTION_HEADING} mb-2`}>{props.title}</Dialog.Title>
          <Dialog.Description className="mb-4 [overflow-wrap:anywhere]">
            {props.text}
          </Dialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button ref={cancel}>{props.cancel}</Button>
            </Dialog.Close>
            <Button variant="ink" onClick={props.onConfirm}>
              {props.confirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
