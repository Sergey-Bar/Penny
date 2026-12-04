import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Subscriptions and recurring payments are the same view; keep the old URL working. */
export default function SubscriptionsPage() {
  redirect("/recurring");
}
