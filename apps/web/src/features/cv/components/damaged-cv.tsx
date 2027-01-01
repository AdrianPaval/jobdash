"use client";

import type { Cv, SkillOption } from "@jobdash/core";
import { CircleAlert, Copy, Download } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { readSaved, toPlainText } from "../saved-data";

type Props = {
  name: string;
  language: "en" | "it";
  damaged: NonNullable<Cv["damaged"]>;
  skills: SkillOption[];
  /** The button that deletes the CV. */
  remove: ReactNode;
};

/** In place of the page of a CV that can't be read: all that is saved, to read, copy and keep. */
export function DamagedCv({ name, language, damaged, skills, remove }: Props) {
  const t = useTranslations("cvs.repair");
  const showToast = useToast();
  const label = (key: string) => {
    const name = `field.${key}` as "field.start";
    return t.has(name) ? t(name) : key;
  };
  const groups = readSaved(damaged.stored, damaged, {
    label,
    skill: (id) => skills.find((one) => one.id === id)?.label[language] ?? String(id),
    yes: t("yes"),
    no: t("no"),
  });
  const reason = t(`reason.${damaged.reason}`, { max: damaged.max ?? 0 });
  const isShown = groups.some(({ rows }) => rows.some(({ isDamaged }) => isDamaged));
  const place = damaged.path
    .map((key) => (typeof key === "number" ? String(key + 1) : label(key)))
    .join(" ");

  const copy = () => {
    navigator.clipboard.writeText(toPlainText(groups)).then(
      () => {
        showToast(t("copied"));
      },
      () => {
        showToast(t("copyFailed"));
      },
    );
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([damaged.stored], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "CV"}-saved-data.json`;
    link.click();
    // The browser has to have read it.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10_000);
  };

  return (
    <div className="max-w-[780px]">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Button size="small" className="phone:min-h-10" onClick={copy}>
          <Copy aria-hidden size={16} />
          {t("copy")}
        </Button>
        <Button size="small" className="phone:min-h-10" onClick={download}>
          <Download aria-hidden size={16} />
          {t("download")}
        </Button>
        {remove}
      </div>
      <div
        role="note"
        className="mb-3.5 flex gap-2.5 rounded-sheet border border-dashed border-mute p-3.5"
      >
        <CircleAlert aria-hidden size={18} className="mt-0.5 flex-none" />
        <div className="min-w-0">
          <p className="font-semibold">{t("title")}</p>
          <p>{t("text")}</p>
          {!isShown && (
            <p className="mt-1 font-semibold [overflow-wrap:anywhere]">
              {place ? t("where", { place, reason }) : reason}
            </p>
          )}
          <p className="mt-1 text-meta text-mute">{t("skills")}</p>
        </div>
      </div>
      <section className="rounded-sheet border border-line bg-sheet p-4 md:p-5">
        <h2 className="font-display text-title font-bold">{t("saved")}</h2>
        {groups.map(({ title, rows }, index) => (
          <div key={index} className="mt-4">
            {title && <h3 className="mb-1 border-b border-line pb-1 font-bold">{title}</h3>}
            <dl>
              {rows.map((row, position) => (
                <div
                  key={position}
                  className="grid gap-x-4 py-1 md:grid-cols-[150px_minmax(0,1fr)]"
                >
                  <dt className="text-mute [overflow-wrap:anywhere]">{row.label}</dt>
                  <dd
                    className={`min-w-0 [overflow-wrap:anywhere] whitespace-pre-wrap ${row.isDamaged ? "rounded-control border-[1.5px] border-dashed border-ink px-2 py-1" : ""}`}
                  >
                    {row.text || "—"}
                    {row.isDamaged && (
                      <span className="mt-1 flex items-start gap-1.5 text-meta font-semibold">
                        <CircleAlert aria-hidden size={14} className="mt-0.5 flex-none" />
                        {reason}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>
    </div>
  );
}
