import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db";
import { listPlaces } from "./service";

/**
 * Every place the pickers offer (sectors, gates, departments, landmarks). They come from the seed
 * and never change while the site runs, yet the Locations step used to read all of them from the
 * database on every visit. They are kept for an hour instead (and `revalidateTag("places")` clears
 * them at once if a seed ever has to be corrected). Nothing here is about any student.
 */
export async function getPlaces() {
  "use cache";
  cacheLife("hours");
  cacheTag("places");
  return listPlaces(getDb());
}
