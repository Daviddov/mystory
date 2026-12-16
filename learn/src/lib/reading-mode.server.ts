import "server-only";
import { cookies } from "next/headers";
import { NOT_YET, READING_COOKIE } from "./reading-mode";

/** False when the learner chose "cannot read yet" on the language screen. */
export async function readsYet(): Promise<boolean> {
  return (await cookies()).get(READING_COOKIE)?.value !== NOT_YET;
}
