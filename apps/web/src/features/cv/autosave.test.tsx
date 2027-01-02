import type { CvChanges } from "@jobdash/core/schemas";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { SaveStatus } from "@/features/autosave/saver";
import { createAutosave } from "./autosave";

type Answer = Awaited<ReturnType<Parameters<typeof createAutosave>[0]["save"]>>;
const OK: Answer = { ok: true, value: {} };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setUp() {
  const save = vi.fn<(changes: CvChanges) => Promise<Answer>>().mockResolvedValue(OK);
  const statuses: SaveStatus["is"][] = [];
  const onSaved = vi.fn();
  const autosave = createAutosave({
    id: "cv-1",
    save,
    onStatus: ({ is }) => statuses.push(is),
    onSaved,
  });
  return {
    save,
    statuses,
    autosave,
    onSaved,
    saves: () => save.mock.calls.map(([changes]) => changes),
  };
}
const skill = (skillId: number, years: number | null = null) =>
  new Map([[skillId, { skillId, years, level: null }]]);

test("edits go together, 700ms after the last one", async () => {
  const { autosave, saves, statuses } = setUp();
  autosave.edit({ name: "A" });
  await vi.advanceTimersByTimeAsync(600);
  autosave.edit({ name: "Ab", skills: skill(1, 2) });
  autosave.edit({ skills: new Map([...skill(2), [3, null]]) });
  autosave.edit({ skills: new Map([[2, null]]) });
  await vi.advanceTimersByTimeAsync(699);
  expect(saves()).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(saves()).toEqual([
    {
      id: "cv-1",
      name: "Ab",
      setSkills: [{ skillId: 1, years: 2, level: null }],
      removeSkills: [2, 3],
    },
  ]);
  expect(statuses).toEqual(["saving", "saved"]);
  expect(autosave.hasUnsaved()).toBe(false);
});

test("a save that fails goes again, later each time, and a newer edit wins", async () => {
  const { autosave, save, saves, statuses } = setUp();
  save.mockRejectedValueOnce(new Error("offline"));
  save.mockResolvedValueOnce({ ok: false, message: "errors.unexpected" });
  autosave.edit({ name: "Old", language: "it" });
  await vi.advanceTimersByTimeAsync(700);
  expect(statuses).toEqual(["saving", "retrying"]);
  autosave.edit({ name: "New" });
  await vi.advanceTimersByTimeAsync(700);
  await vi.advanceTimersByTimeAsync(3999);
  expect(saves()).toHaveLength(2);
  expect(autosave.hasUnsaved()).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(saves().slice(1)).toEqual([
    { id: "cv-1", name: "New", language: "it" },
    { id: "cv-1", name: "New", language: "it" },
  ]);
  expect(statuses.at(-1)).toBe("saved");
});

test("what the server refuses waits for the next edit, and is never called saved", async () => {
  const { autosave, save, saves, statuses } = setUp();
  save.mockResolvedValueOnce({ ok: false, message: "errors.not_found" });
  autosave.edit({ skills: skill(1) });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(save, "not sent again by itself").toHaveBeenCalledOnce();
  expect(statuses.at(-1)).toBe("refused");
  expect(autosave.hasUnsaved()).toBe(true);
  autosave.edit({ name: "New" });
  await vi.advanceTimersByTimeAsync(700);
  expect(saves()[1]).toEqual({
    id: "cv-1",
    name: "New",
    setSkills: [{ skillId: 1, years: null, level: null }],
  });
  expect(statuses.at(-1)).toBe("saved");
  expect(autosave.hasUnsaved()).toBe(false);
});

test("an edit during a save waits for it, and leaving waits for both", async () => {
  const { autosave, save, saves } = setUp();
  let answer: (value: Answer) => void = () => undefined;
  save.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  autosave.edit({ name: "One" });
  const left = autosave.flush();
  autosave.edit({ name: "Two" });
  await vi.advanceTimersByTimeAsync(5000);
  expect(saves()).toEqual([{ id: "cv-1", name: "One" }]);
  answer(OK);
  expect(await left).toBe(true);
  expect(saves()).toEqual([
    { id: "cv-1", name: "One" },
    { id: "cv-1", name: "Two" },
  ]);
});

test("each field of the text is saved once, as it was last typed", async () => {
  const { autosave, save, saves } = setUp();
  save.mockRejectedValueOnce(new Error("offline"));
  autosave.edit({ text: { fullName: "Al", summary: "Builds boats." } });
  await vi.advanceTimersByTimeAsync(700);
  autosave.edit({ text: { fullName: "Alex" } });
  await vi.advanceTimersByTimeAsync(700);
  expect(saves()[1]).toEqual({ id: "cv-1", text: { fullName: "Alex", summary: "Builds boats." } });
  expect(autosave.hasUnsaved()).toBe(false);
});

test("a headline typed during a save isn't replaced by the one that followed the role", async () => {
  const { autosave, save, onSaved } = setUp();
  const answer: Answer = { ok: true, value: { newHeadline: "Data Analyst" } };
  save.mockResolvedValueOnce(answer).mockImplementationOnce(() => {
    autosave.edit({ text: { headline: "Mine" } });
    return Promise.resolve(answer);
  });
  const sent = expect.objectContaining({ targetRoleId: 8 }) as object;
  autosave.edit({ targetRoleId: 8 });
  await autosave.flush();
  expect(onSaved).toHaveBeenLastCalledWith(sent, { newHeadline: "Data Analyst" });
  autosave.edit({ targetRoleId: 8 });
  await autosave.flush();
  expect(onSaved).toHaveBeenNthCalledWith(2, sent, {});
});

test("what can't be saved as it is stays unsaved, and holds up nothing else", async () => {
  const { autosave, saves } = setUp();
  autosave.hold(true);
  autosave.edit({ name: "New" });
  expect(await autosave.flush()).toBe(false);
  expect(saves()).toEqual([{ id: "cv-1", name: "New" }]);
  expect(autosave.hasUnsaved()).toBe(true);
  autosave.hold(false);
  expect(await autosave.flush()).toBe(true);
  expect(autosave.hasUnsaved()).toBe(false);
});
