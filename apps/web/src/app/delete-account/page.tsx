import type { Metadata } from "next";
import en from "@/i18n/en";
import { legalInfo } from "@/lib/legal";
import { DeleteFlow } from "./delete-flow";

export const metadata: Metadata = { title: en.legal.deleteTitle, robots: { index: true } };
export const dynamic = "force-dynamic";

/** Account deletion without the app, as Google Play asks for: sign in with a code, then confirm. */
export default function DeleteAccountPage() {
  return <DeleteFlow info={legalInfo()} />;
}
