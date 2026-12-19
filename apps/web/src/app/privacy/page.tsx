import type { Metadata } from "next";
import { POLICY } from "@/legal/privacy";
import { legalInfo } from "@/lib/legal";
import { PolicyView } from "./policy-view";

export const metadata: Metadata = { title: POLICY.en.heading, robots: { index: true } };
// The operator and email are read from the server's settings on each request.
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return <PolicyView info={legalInfo()} />;
}
