import { redirect } from "next/navigation";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

/** Everything the app holds about whoever is signed in, as a download. A Server Function can't send a file. */
export async function GET() {
  const actor = await getActor();
  if (!actor) redirect("/sign-in");
  const made = await getCore().as(actor).account.exportData();
  if (!made.ok) return new Response(null, { status: 404 });
  const { fileName, zip } = made.value;
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
