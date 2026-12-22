import type { Metadata } from "next";
import { V3Shell } from "@/components/v3/v3-shell";

export const metadata: Metadata = {
  title: {
    default: "Penny v3",
    template: "%s · Penny",
  },
  description: "Personal finance on PostgreSQL with household hubs, PWA install and offline shell.",
};

export default function V3Layout({ children }: { children: React.ReactNode }) {
  return <V3Shell>{children}</V3Shell>;
}
