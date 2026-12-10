import { Suspense } from "react";
import SuperAdminLoginClient from "./SuperAdminLoginClient";

function SuperAdminLoginLoading() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "linear-gradient(135deg, #f3f7fb 0%, #eef3f8 100%)",
        color: "#64748b",
        fontFamily: "Arial, sans-serif",
      }}
    >
      Loading super admin verification...
    </div>
  );
}

export default function SuperAdminLoginPage() {
  return (
    <Suspense fallback={<SuperAdminLoginLoading />}>
      <SuperAdminLoginClient />
    </Suspense>
  );
}
