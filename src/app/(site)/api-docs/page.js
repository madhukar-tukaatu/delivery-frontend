import PublicHero from "../components/PublicHero";
import ApiDocsClient from "./ApiDocsClient";

export const metadata = {
  title: "Marketplace & Vendor API Documentation — Tukaatu Express",
  description:
    "Complete API reference, authentication, vendor onboarding, PDP & checkout pricing, shipment gateway, cancellations, returns, webhooks, and billing for Tukaatu Express.",
};

export default function ApiDocsPage() {
  return (
    <main className="public-page bg-slate-50 min-h-screen">
      <PublicHero
        eyebrow="Developer Portal"
        title="Marketplace &"
        accent="Vendor API Docs"
        description="Complete integration guide for multi-vendor marketplaces: key handover, store onboarding, PDP & multi-store checkout pricing, shipment gateway, cancellations, returns, webhooks, and billing."
        primary={{ href: "#onboarding", label: "Explore Endpoints" }}
        secondary={{ href: "/contact", label: "Request API Keys" }}
      />
      <ApiDocsClient />
    </main>
  );
}
