import type { CvLimits } from "@jobdash/core";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useId, useState } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/ui/field";
import { useToast } from "@/ui/toast";
import { newId, readUrl, shortUrl, type Link } from "../entries";

type Props = {
  links: Link[];
  /** Changes the links as they are now, and saves them. */
  change: (update: (links: Link[]) => Link[]) => void;
  isOpen: boolean;
  onOpen: () => void;
  limits: CvLimits["link"];
  /** While an address is typed, nothing is wrong with it yet. */
  onTyping: (isTyping: boolean) => void;
};

/** The links at the end of the contact line. Pressing one opens a tray under the line, with all of them. */
export function Links({ links, change, isOpen, onOpen, limits, onTyping }: Props) {
  const t = useTranslations("cvs.link");
  const showToast = useToast();
  const id = useId();
  const [typing, setTyping] = useState<string | null>(null);
  const place = (link: string) => `${id}-${link}`;
  const nameOf = ({ label, url }: Link) =>
    label.trim() || (url === null ? t("untitled") : shortUrl(url));
  const isWrong = ({ urlText }: Link) => readUrl(urlText, limits.url) === undefined;

  /** Makes a change, and moves the focus to what is there after it. */
  const changeAndFocus = (makeChange: () => void, target: string) => {
    flushSync(makeChange);
    document.getElementById(target)?.focus();
  };
  const edit = (link: Link, changes: Partial<Link>) => {
    const { urlText = link.urlText } = changes;
    const url = readUrl(urlText, limits.url);
    change((all) =>
      all.map((one) =>
        one.id === link.id ? { ...one, ...changes, ...(url !== undefined && { url }) } : one,
      ),
    );
  };
  const add = () => {
    const link = { id: newId(), label: "", urlText: "", url: null };
    changeAndFocus(() => {
      change((all) => [...all, link]);
      onOpen();
    }, place(link.id));
  };
  const remove = (link: Link) => {
    const index = links.findIndex((one) => one.id === link.id);
    const next = links[index + 1] ?? links[index - 1];
    changeAndFocus(
      () => {
        change((all) => all.filter((one) => one.id !== link.id));
      },
      place(next?.id ?? "add"),
    );
    showToast(t("removed", { link: nameOf(link) }), {
      label: t("undo"),
      run: () => {
        changeAndFocus(() => {
          change((all) =>
            all.some((one) => one.id === link.id) ? all : all.toSpliced(index, 0, link),
          );
          onOpen();
        }, place(link.id));
      },
    });
  };

  return (
    <>
      {links.map((link) => (
        <Fragment key={link.id}>
          <span aria-hidden className="py-0.5 in-data-[template=compact]:hidden">
            ·
          </span>
          <button
            type="button"
            aria-label={t("edit", { link: nameOf(link) })}
            onClick={() => {
              changeAndFocus(onOpen, place(link.id));
            }}
            className={`min-h-6 max-w-full rounded-hair border border-dashed px-1 text-left [overflow-wrap:anywhere] hover:border-mute ${isWrong(link) ? "border-ink" : isOpen ? "border-mute" : "border-transparent"}`}
          >
            {nameOf(link)}
          </button>
        </Fragment>
      ))}
      {links.length < limits.count ? (
        <button
          id={place("add")}
          type="button"
          onClick={add}
          className="ml-1 inline-flex min-h-6 items-center gap-1 rounded-control border border-dashed border-mute px-1.5 font-ui text-meta font-semibold text-mute hover:bg-hover hover:text-ink"
        >
          <Plus aria-hidden size={14} />
          {t("add")}
        </button>
      ) : (
        <span className="px-1 py-0.5 font-ui text-meta text-mute">
          {t("full", { max: limits.count })}
        </span>
      )}
      {isOpen && links.length > 0 && (
        <div
          role="group"
          aria-label={t("links")}
          className="@container mt-1.5 w-full rounded-control border border-line bg-ground p-3 text-left font-ui text-body"
        >
          <ul className="grid gap-3">
            {links.map((link) => (
              <li key={link.id} className="grid gap-x-4 gap-y-2 @md:grid-cols-[1fr_1.6fr_auto]">
                <Field
                  id={place(link.id)}
                  label={t("label")}
                  help={t("labelHelp")}
                  value={link.label}
                  maxLength={limits.label}
                  autoComplete="off"
                  onChange={({ target }) => {
                    edit(link, { label: target.value });
                  }}
                />
                <Field
                  label={t("url")}
                  help={t("urlHelp")}
                  error={typing !== link.id && isWrong(link) ? t("urlWrong") : undefined}
                  value={link.urlText}
                  maxLength={limits.url}
                  inputMode="url"
                  autoComplete="off"
                  onChange={({ target }) => {
                    edit(link, { urlText: target.value });
                  }}
                  onFocus={() => {
                    setTyping(link.id);
                    onTyping(true);
                  }}
                  onBlur={() => {
                    setTyping(null);
                    onTyping(false);
                  }}
                />
                <button
                  type="button"
                  aria-label={t("remove", { link: nameOf(link) })}
                  onClick={() => {
                    remove(link);
                  }}
                  className="grid size-10 @md:mt-6 place-items-center rounded-control text-mute hover:bg-hover hover:text-ink"
                >
                  <Trash2 aria-hidden size={16} />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-meta text-mute">{t("notPrinted")}</p>
        </div>
      )}
    </>
  );
}
