"use client";

import type { UserListItem } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/server/define-action";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { CopyLine } from "@/ui/copy-line";
import { banUser, createResetLink, deleteUser, setUserRole, unbanUser } from "../actions";

type Props = Pick<UserListItem, "id" | "email" | "role" | "isBanned"> & {
  /** The list's heading, which takes the focus when this user is gone. */
  headingId: string;
};

/** What the owner can do about one user. */
export function UserActions({ id, email, role, isBanned, headingId }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [isWorking, start] = useTransition();
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string>();
  const [isAsking, setIsAsking] = useState(false);

  function run<T>(action: () => Promise<ActionResult<T>>, onDone: (value: T) => void) {
    if (isWorking) return;
    setMessage("");
    setToken(undefined);
    start(async () => {
      const result = await action().catch(() => null);
      if (result?.ok) {
        onDone(result.value);
        router.refresh();
      } else setMessage(t(result ? result.message : "errors.unexpected"));
    });
  }
  const button = { size: "small", "aria-disabled": isWorking } as const;

  return (
    <div className="mt-2.5">
      <div
        role="group"
        aria-label={t("users.actionsFor", { email })}
        className="flex flex-wrap gap-2"
      >
        <Button
          {...button}
          onClick={() => {
            const other = role === "user" ? "member" : "user";
            run(
              () => setUserRole({ id, role: other }),
              () => {
                setMessage(t("users.roleChanged"));
              },
            );
          }}
        >
          {t(role === "user" ? "users.makeMember" : "users.makeGuest")}
        </Button>
        <Button
          {...button}
          onClick={() => {
            run(
              () => createResetLink({ id }),
              (link) => {
                setToken(link.token);
              },
            );
          }}
        >
          {t("users.resetLink")}
        </Button>
        <Button
          {...button}
          onClick={() => {
            run(
              () => (isBanned ? unbanUser({ id }) : banUser({ id })),
              () => {
                setMessage(t(isBanned ? "users.isUnbanned" : "users.isBanned"));
              },
            );
          }}
        >
          {t(isBanned ? "users.unban" : "users.ban")}
        </Button>
        <ConfirmDialog
          trigger={<Button {...button}>{t("users.delete")}</Button>}
          title={t("users.deleteTitle")}
          text={t("users.deleteText", { email })}
          cancel={t("users.cancel")}
          confirm={t("users.delete")}
          isOpen={isAsking}
          onOpenChange={setIsAsking}
          onConfirm={() => {
            setIsAsking(false);
            run(
              () => deleteUser({ id }),
              () => {
                document.getElementById(headingId)?.focus();
              },
            );
          }}
        />
      </div>
      <p role="status" className="mt-2 text-meta font-semibold empty:hidden">
        {message}
      </p>
      {token && (
        <div className="mt-3">
          <CopyLine
            label={t("users.resetReady")}
            value={`${window.location.origin}/reset-password#${token}`}
            texts={{
              copy: t("admin.copy"),
              copied: t("admin.copied"),
              copyFailed: t("admin.copyFailed"),
            }}
          />
        </div>
      )}
    </div>
  );
}
