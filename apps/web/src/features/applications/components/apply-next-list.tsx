"use client";

import type { ApplyNextRow } from "@jobdash/core";
import { ArrowDownWideNarrow, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { usePlace } from "@/features/jobs/components/job-facts";
import { MatchCell } from "@/features/jobs/components/match";
import { SOURCE_LINK, SourceLinks } from "@/features/jobs/components/source-links";
import type { NoCv } from "@/features/jobs/no-cv";
import { formatDay } from "@/i18n/format-date";
import { Button, buttonClass } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { Menu, MenuItem } from "@/ui/menu";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { Tooltip } from "@/ui/tooltip";
import { reorderJobs, resortJobs } from "../actions";
import type { CvChoice } from "./cv-select";
import { EditJob, type JobLimits } from "./external-job";
import { MarkSent } from "./mark-sent";
import { Postmark } from "./postmark";
import { useSaving } from "./saving";

type Props = {
  waiting: ApplyNextRow[];
  gone: ApplyNextRow[];
  /** Why nothing is matched, if nothing is. */
  noCv: NoCv | null;
  /** To say which one was sent. */
  cvs: CvChoice[];
  /** How long the details of an external one may be. */
  limits: JobLimits;
};
type Job = NonNullable<ApplyNextRow["job"]>;

const titleOf = ({ job, external }: ApplyNextRow) => (job ?? external).title;

/** The saved jobs in the user's order, and under them the ones that are no longer listed. */
export function ApplyNextList({ waiting, gone, noCv, cvs, limits }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const { remove } = useSaving();
  const [, start] = useTransition();
  const [ids, showIds] = useOptimistic(waiting.map(({ id }) => id));
  const [moved, setMoved] = useState({ times: 0, text: "" });
  const all = useRef<HTMLDivElement>(null);
  const resortButton = useRef<HTMLButtonElement>(null);

  /** The row to focus once the page has been read again: the one with the focus has gone, or came back. */
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (focusNext.current === null) return;
    const row = all.current?.querySelector<HTMLElement>(`[data-saved="${focusNext.current}"]`);
    focusNext.current = null;
    (row ?? all.current)?.focus();
  }, [waiting, gone]);

  const byId = new Map(waiting.map((row) => [row.id, row]));
  const rows = ids.flatMap((id) => byId.get(id) ?? []);

  const reorder = async (order: string[]) => {
    const result = await reorderJobs({ ids: order }).catch(() => null);
    router.refresh();
    if (!result?.ok) showToast(t(result?.message ?? "errors.unexpected"));
    return result?.ok === true;
  };
  const move = (id: string, by: -1 | 1) => {
    const from = ids.indexOf(id);
    const other = ids[from + by];
    if (other === undefined) return;
    const order = [...ids];
    order[from] = other;
    order[from + by] = id;
    const text = t("applyNext.moved", { position: from + by + 1, count: ids.length });
    setMoved(({ times }) => ({ times: times + 1, text }));
    start(async () => {
      showIds(order);
      await reorder(by === 1 ? [other, id] : [id, other]);
    });
  };
  const resort = () => {
    start(async () => {
      const result = await resortJobs(undefined).catch(() => null);
      router.refresh();
      if (!result?.ok) {
        showToast(t(result?.message ?? "errors.unexpected"));
        return;
      }
      const { previous } = result.value;
      showToast(t("applyNext.resorted"), {
        label: t("applyNext.undo"),
        run: () => {
          resortButton.current?.focus();
          void reorder(previous).then((isDone) => {
            if (isDone) showToast(t("applyNext.undone"));
          });
        },
      });
    });
  };
  const focusAfter = (group: ApplyNextRow[], id: string) => {
    const at = group.findIndex((row) => row.id === id);
    focusNext.current = (group[at + 1] ?? group[at - 1])?.id ?? "";
  };
  const sendFrom = (group: ApplyNextRow[], row: ApplyNextRow) => (
    <MarkSent
      target={{ id: row.id }}
      title={titleOf(row)}
      company={(row.job ?? row.external).company}
      cvs={cvs}
      size="small"
      onSent={() => {
        focusAfter(group, row.id);
      }}
      onUndone={(id) => {
        focusNext.current = id;
      }}
    />
  );
  const removeFrom =
    (group: ApplyNextRow[]) => async (id: string, opener: RefObject<HTMLElement | null>) => {
      focusAfter(group, id);
      // An external one has been asked about already.
      const isAsked = group.some((row) => row.id === id && row.external !== null);
      const isGone = await remove(
        id,
        (newId) => {
          focusNext.current = newId;
        },
        { opener, isAsked },
      );
      if (!isGone) focusNext.current = null;
    };

  return (
    <div ref={all} tabIndex={-1} className="outline-none">
      {waiting.length > 1 && (
        <div className="mb-3.5">
          <Resort ref={resortButton} noCv={noCv} onClick={resort} />
        </div>
      )}
      <p role="status" className="sr-only">
        {/* A new element each time, or a second move to the same place would not be read out. */}
        <span key={moved.times}>{moved.text}</span>
      </p>
      {rows.length > 0 && (
        <ol className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <WaitingItem
              key={row.id}
              row={row}
              position={index + 1}
              isLast={index === rows.length - 1}
              noCv={noCv}
              limits={limits}
              onMove={move}
              send={sendFrom(rows, row)}
              onRemove={removeFrom(rows)}
            />
          ))}
        </ol>
      )}
      {gone.length > 0 && (
        <section aria-labelledby="gone" className={rows.length > 0 ? "mt-8" : ""}>
          <h2 id="gone" className={SECTION_HEADING}>
            {t("applyNext.goneTitle")}{" "}
            <span className="font-ui text-meta font-normal text-mute">{gone.length}</span>
          </h2>
          <p className="mt-0.5 mb-2.5 max-w-[65ch] text-meta text-mute">{t("applyNext.gone")}</p>
          <ul className="flex flex-col gap-2">
            {gone.map((row) => (
              <GoneItem
                key={row.id}
                row={row}
                send={sendFrom(gone, row)}
                onRemove={removeFrom(gone)}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

type ResortProps = Pick<ComponentProps<"button">, "ref" | "onClick"> & { noCv: NoCv | null };

/** Without a CV to match with it does nothing, and says why. */
function Resort({ noCv, onClick, ref }: ResortProps) {
  const t = useTranslations("applyNext");
  const content = (
    <>
      <ArrowDownWideNarrow aria-hidden size={16} />
      {t("resort")}
    </>
  );
  if (!noCv)
    return (
      <Button ref={ref} onClick={onClick}>
        {content}
      </Button>
    );
  const reason = t(`noCv.${noCv.why}`);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Tooltip text={reason} side="top">
        <Button aria-disabled className="cursor-default text-mute">
          {content}
          <span className="sr-only">: {reason}</span>
        </Button>
      </Tooltip>
      {/* A phone has no tooltips. */}
      <Link
        href={noCv.href}
        className="inline-block py-1 text-meta font-semibold underline underline-offset-2"
      >
        {reason}
      </Link>
    </div>
  );
}

type ItemProps = {
  row: ApplyNextRow;
  position: number;
  isLast: boolean;
  noCv: NoCv | null;
  limits: JobLimits;
  onMove: (id: string, by: -1 | 1) => void;
  /** The button that marks it as sent. */
  send: ReactNode;
  onRemove: (id: string, opener: RefObject<HTMLElement | null>) => Promise<void>;
};

const ROW = "scroll-my-3 focus-visible:-outline-offset-2";

function WaitingItem({ row, position, isLast, noCv, limits, onMove, send, onRemove }: ItemProps) {
  const t = useTranslations("applyNext");
  const tJobs = useTranslations("jobs");
  const tApplications = useTranslations("applications");
  const { id, job, external } = row;
  const title = titleOf(row);
  const isFirst = position === 1;
  const url = job ? job.applyUrl : external.url;
  const [isEditing, setIsEditing] = useState(false);
  return (
    <li
      data-saved={id}
      tabIndex={-1}
      className={`grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 rounded-sheet border border-line bg-sheet py-3 pr-3.5 pl-1.5 md:grid-cols-[44px_minmax(0,1fr)_auto_auto_auto] md:gap-x-4 ${ROW}`}
    >
      <span
        className={`self-start text-center font-display text-headline font-bold md:self-center ${isFirst ? "text-ink" : "text-mute"}`}
      >
        {position}
      </span>
      <div className="min-w-0">
        <RowTitle row={row}>
          {isFirst && (
            <>
              {" "}
              <span className="inline-block rounded-tag bg-postal-yellow px-1.5 align-[1px] text-tag font-bold text-on-yellow">
                {t("next")}
              </span>
            </>
          )}
        </RowTitle>
        <RowFacts row={row} />
        {job && !noCv && <Reason job={job} />}
      </div>
      <span className="max-md:hidden">
        <MatchCell match={job?.match ?? null} noCv={noCv} />
      </span>
      <span className="max-md:hidden">
        <Postmark savedAt={row.savedAt} position={position} size="card" />
      </span>
      <span className="flex items-center justify-end gap-1.5 max-md:col-span-2">
        {send}
        <Remove row={row} onRemove={onRemove}>
          {(ask, opener, button) => (
            <>
              <Menu ref={opener} label={t("more", { title })}>
                {url && (
                  <MenuItem asChild>
                    <a
                      href={url}
                      rel={job?.attribution.rel ?? "noopener noreferrer"}
                      target="_blank"
                    >
                      {t("open")}
                      <span className="sr-only"> ({tJobs("newTab")})</span>
                      <ExternalLink aria-hidden size={16} />
                    </a>
                  </MenuItem>
                )}
                <MenuItem asChild>
                  <Link href={`/applications/${id}`}>{t("details")}</Link>
                </MenuItem>
                {external && (
                  <MenuItem
                    onSelect={() => {
                      setIsEditing(true);
                    }}
                  >
                    {tApplications("editDetails")}
                  </MenuItem>
                )}
                <MenuItem onSelect={ask}>{t("remove")}</MenuItem>
              </Menu>
              {external && (
                <EditJob
                  {...{ id, external, limits }}
                  isOpen={isEditing}
                  onOpenChange={setIsEditing}
                  returnTo={button}
                />
              )}
            </>
          )}
        </Remove>
        <span className="flex gap-1.5 md:flex-col md:gap-1">
          <Arrow label={t("up", { title })} isOff={isFirst} onClick={() => onMove(id, -1)}>
            <ChevronUp aria-hidden size={16} />
          </Arrow>
          <Arrow label={t("down", { title })} isOff={isLast} onClick={() => onMove(id, 1)}>
            <ChevronDown aria-hidden size={16} />
          </Arrow>
        </span>
      </span>
    </li>
  );
}

type ArrowProps = { label: string; isOff: boolean; onClick: () => void; children: ReactNode };

/** `aria-disabled` and not `disabled`, which would drop the focus of who has just reached the end. */
function Arrow({ label, isOff, onClick, children }: ArrowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isOff}
      onClick={isOff ? undefined : onClick}
      className="grid h-7 w-8 place-items-center rounded-chip border border-line bg-sheet text-ink not-aria-disabled:hover:bg-hover aria-disabled:cursor-default aria-disabled:opacity-35 phone:size-10"
    >
      {children}
    </button>
  );
}

function GoneItem({ row, send, onRemove }: Pick<ItemProps, "row" | "send" | "onRemove">) {
  const t = useTranslations("applyNext");
  const locale = useLocale();
  return (
    <li
      data-saved={row.id}
      tabIndex={-1}
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-sheet border border-dashed border-mute px-3.5 py-3 ${ROW}`}
    >
      <div className="min-w-0">
        <RowTitle row={row} />
        <RowFacts row={row} />
        {row.closedAt && (
          <p className="text-meta text-mute">
            {t("goneSince", { date: formatDay(row.closedAt, locale) })}
          </p>
        )}
      </div>
      <span className="flex flex-wrap items-center gap-1.5">
        {send}
        <Link
          href={`/applications/${row.id}`}
          className={buttonClass({ size: "small", className: "phone:min-h-10" })}
        >
          <span aria-hidden>{t("details")}</span>
          <span className="sr-only">{t("detailsTitled", { title: titleOf(row) })}</span>
        </Link>
        <Remove row={row} onRemove={onRemove}>
          {(ask, opener) => (
            <Button ref={opener} size="small" onClick={ask} className="phone:min-h-10">
              <span aria-hidden>{t("remove")}</span>
              <span className="sr-only">{t("removeTitled", { title: titleOf(row) })}</span>
            </Button>
          )}
        </Remove>
      </span>
    </li>
  );
}

/** One of our jobs opens in Search, also when it has closed. */
function RowTitle({ row, children }: { row: ApplyNextRow; children?: ReactNode }) {
  const t = useTranslations("applyNext");
  return (
    <p className="text-row-title font-bold break-words">
      {row.job ? (
        <Link href={`/jobs?job=${row.job.id}`} prefetch={false} className="inline-block py-[3px]">
          {row.job.title}
        </Link>
      ) : (
        <>
          {row.external.title}{" "}
          <span className="inline-block rounded-tag border border-line px-1 align-[1px] text-tag font-bold text-mute">
            {t("external")}
          </span>
        </>
      )}
      {children}
    </p>
  );
}

function RowFacts({ row: { job, external } }: { row: ApplyNextRow }) {
  if (job) return <JobFacts job={job} />;
  return <p className="text-meta break-words text-mute">{external.company}</p>;
}

function JobFacts({ job }: { job: Job }) {
  const t = useTranslations("jobs");
  return (
    <>
      <p className="text-meta break-words text-mute">
        {[job.company, usePlace(job)].filter(Boolean).join(" · ")}
      </p>
      <p className="text-meta text-mute">
        <SourceLinks
          job={job}
          link={({ source, url, rel }) => (
            <a href={url} rel={rel} target="_blank" className={SOURCE_LINK}>
              {source}
              <span className="sr-only">
                : {job.title} ({t("newTab")})
              </span>
            </a>
          )}
        />
      </p>
    </>
  );
}

/** Why a job stands where the match puts it. A phone has no match column, so there it begins with the match. */
function Reason({ job: { match } }: { job: Job }) {
  const t = useTranslations("jobs");
  if (!match) return null;
  const { percent, have, of } = match;
  if (percent === null)
    return <p className="text-meta text-mute md:hidden">— · {t("unknownMatch")}</p>;
  return (
    <p className="text-meta">
      <span className="font-bold md:hidden">{t("percent", { percent })} · </span>
      {t("have", { have, of })}
    </p>
  );
}

type RemoveProps = Pick<ItemProps, "row" | "onRemove"> & {
  children: (
    ask: () => void,
    opener: Ref<HTMLButtonElement>,
    button: RefObject<HTMLButtonElement | null>,
  ) => ReactNode;
};

/** Removes one of our jobs at once, with Undo. An external one can't come back, so it asks first. */
function Remove({ row, onRemove, children }: RemoveProps) {
  const t = useTranslations("applyNext");
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const opener = { current: button };
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, start] = useTransition();
  const remove = () => {
    if (isBusy) return;
    setIsOpen(false);
    start(() => onRemove(row.id, opener));
  };
  return (
    <>
      {children(row.external ? () => setIsOpen(true) : remove, setButton, opener)}
      {row.external && (
        <ConfirmDialog
          title={t("externalTitle")}
          text={`${row.external.title}, ${row.external.company}. ${t("externalText")}`}
          cancel={t("cancel")}
          confirm={t("externalConfirm")}
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          returnTo={opener}
          onConfirm={remove}
        />
      )}
    </>
  );
}
