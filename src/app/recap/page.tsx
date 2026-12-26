import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Legacy recap URL: it is the recap tab of Overview now. */
export default function RecapPage() {
  redirect("/overview?tab=recap");
}
