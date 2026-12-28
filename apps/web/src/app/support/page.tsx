import type { Metadata } from "next";
import { legalInfo } from "@/lib/legal";
import { SupportView } from "./support-view";

export const metadata: Metadata = { robots: { index: true } };
export const dynamic = "force-dynamic";

/** How to reach us, without signing in: the Support URL of the App Store listing, which Apple asks for. */
export default function SupportPage() {
  return <SupportView info={legalInfo()} />;
}
