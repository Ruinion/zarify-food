"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { user } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (user === undefined) return;
    router.replace(user?.role === "admin" ? "/admin" : user?.role === "store_staff" ? "/partner" : "/login");
  }, [user, router]);
  return null;
}
