"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { downloadFile } from "../download-file";
import type { PrintedCv } from "../print-cv";
import type { PrintWords, Template } from "./paper-page";

type Props = {
  cv: PrintedCv;
  template: Template;
  language: "en" | "it";
  words: PrintWords;
  fileName: string;
};

/** Makes the PDF when it is asked for, and downloads it at once: what it says is already on the page. */
export function DownloadPdf({ fileName, ...cv }: Props) {
  const t = useTranslations("cvs.export");
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const download = () => {
    if (isBusy) return;
    setHasFailed(false);
    start(async () => {
      try {
        const makePdf = await loadMakePdf();
        downloadFile(await makePdf(cv), fileName);
        showToast(t("downloaded", { file: fileName }));
      } catch (error) {
        console.error(error);
        setHasFailed(true);
      }
    });
  };
  return (
    <>
      <Button
        variant="ink"
        aria-disabled={isBusy}
        onClick={download}
        className="w-full phone:min-h-10"
      >
        <Download aria-hidden size={16} />
        {t("download")}
      </Button>
      <p role="status" className="mt-1.5 text-meta text-mute empty:hidden">
        {isBusy && t("preparing")}
      </p>
      <p role="alert" className="mt-1.5 font-semibold empty:hidden">
        {hasFailed && t("failed")}
      </p>
    </>
  );
}

async function loadMakePdf() {
  // The Worker never makes a PDF, so its bundle goes without this code.
  if (typeof window === "undefined") throw new Error("Only in a browser");
  return (await import("../pdf/make-pdf")).makePdf;
}
