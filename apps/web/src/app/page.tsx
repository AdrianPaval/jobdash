import { redirect } from "next/navigation";

/** Without a session, `/jobs` goes on to the sign-in page. */
export default function HomePage() {
  redirect("/jobs");
}
