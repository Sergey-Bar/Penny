import { redirect } from "next/navigation";

/**
 * The separate six-question survey is now part of the household step. Old links land in the
 * journey; the answers still exist as optional profile enrichment under Household.
 */
export default function WelcomeRedirect() {
  redirect("/setup?step=profile");
}
