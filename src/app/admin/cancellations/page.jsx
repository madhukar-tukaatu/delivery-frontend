"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminCancellationsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/returns?tab=cancelled");
  }, [router]);

  return null;
}
