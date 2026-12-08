"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Layers,
  PackageCheck,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Store,
  Truck,
  Webhook,
} from "lucide-react";

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function CodeBlock({ title, code, tone = "slate" }) {
  const borderClass =
    tone === "emerald"
      ? "border-emerald-800/60"
      : tone === "rose"
        ? "border-rose-800/60"
        : "border-slate-800";

  return (
    <div
      className={`overflow-hidden rounded-xl border ${borderClass} bg-slate-950 text-slate-100`}
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MethodBadge({ method }) {
  const styles = {
    GET: "bg-sky-100 text-sky-800 border-sky-200",
    POST: "bg-emerald-100 text-emerald-800 border-emerald-200",
    DELETE: "bg-rose-100 text-rose-800 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-bold tracking-wide ${
        styles[method] || "bg-slate-100 text-slate-800 border-slate-200"
      }`}
    >
      {method}
    </span>
  );
}

function EndpointCard({
  id,
  method,
  path,
  title,
  auth,
  rateLimit,
  description,
  fields = [],
  requestExample,
  happyStates = [],
  negativeStates = [],
}) {
  const [tab, setTab] = useState(requestExample ? "request" : "happy");

  return (
    <div
      id={id}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <MethodBadge method={method} />
            <code className="rounded-md bg-slate-100 px-2.5 py-1 text-sm font-semibold text-slate-900">
              {path}
            </code>
          </div>
          <h3 className="mt-3 text-lg font-bold text-slate-900">{title}</h3>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-xs">
          <span className="rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700 border border-indigo-200">
            Auth: {auth}
          </span>
          {rateLimit && (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600">
              Limit: {rateLimit}
            </span>
          )}
        </div>
      </div>

      {fields.length > 0 && (
        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Field</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold">Required</th>
                <th className="px-4 py-2.5 font-semibold">Rules / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {fields.map((f) => (
                <tr key={f.name}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                    {f.name}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{f.type}</td>
                  <td className="px-4 py-2.5">
                    {f.required ? (
                      <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                        Required
                      </span>
                    ) : (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                        Optional
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{f.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {requestExample && (
          <button
            type="button"
            onClick={() => setTab("request")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "request"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Request Payload
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab("happy")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === "happy"
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
          }`}
        >
          Happy Responses ({happyStates.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("negative")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === "negative"
              ? "bg-rose-600 text-white"
              : "bg-rose-50 text-rose-800 hover:bg-rose-100"
          }`}
        >
          Negative / Error States ({negativeStates.length})
        </button>
      </div>

      <div className="mt-4 space-y-4">
        {tab === "request" && requestExample && (
          <CodeBlock
            title="Request Body (application/json)"
            code={requestExample}
          />
        )}
        {tab === "happy" &&
          happyStates.map((s) => (
            <CodeBlock
              key={s.title}
              title={s.title}
              code={s.code}
              tone="emerald"
            />
          ))}
        {tab === "negative" &&
          negativeStates.map((s) => (
            <CodeBlock
              key={s.title}
              title={s.title}
              code={s.code}
              tone="rose"
            />
          ))}
      </div>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "overview", label: "1. Architecture & Connection", icon: Layers },
  {
    id: "implementation",
    label: "2. Marketplace Implementation",
    icon: ShieldAlert,
  },
  {
    id: "delivery-lifecycle",
    label: "3. Full Delivery Lifecycle",
    icon: Truck,
  },
  { id: "auth", label: "4. Auth & HMAC Signing", icon: KeyRound },
  { id: "onboarding", label: "5. Vendor Onboarding", icon: Store },
  { id: "pricing", label: "6. PDP & Checkout Pricing", icon: PackageCheck },
  { id: "shipments", label: "7. Shipments, Cancel & Return", icon: Truck },
  { id: "tracking", label: "8. Tracking", icon: RefreshCw },
  { id: "webhooks", label: "9. Webhooks", icon: Webhook },
  { id: "billing", label: "10. Free-Delivery Billing", icon: Receipt },
];

export default function ApiDocsClient() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="lg:col-span-3">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Integration Guide
            </p>
            <nav className="mt-4 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
                >
                  <Icon className="h-4 w-4 text-indigo-600" />
                  {label}
                </a>
              ))}
            </nav>
            <div className="mt-6 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 border border-slate-200">
              <div className="font-semibold text-slate-900">
                Production Base URL
              </div>
              <code className="mt-1 block break-all text-indigo-700">
                https://tukaatuexpress.com/api
              </code>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="space-y-12 lg:col-span-9">
          {/* 1. Architecture & Connection */}
          <section id="overview" className="scroll-mt-24 space-y-5">
            <h2 className="text-2xl font-bold text-slate-900">
              1. How TukaatuExpress Connects with a Multi-Vendor Marketplace
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              In a multi-vendor marketplace (like Daraz or Sastodeal), there are
              three distinct parties: the <strong>Marketplace Platform</strong>{" "}
              (cart, checkout, customer payments, free-delivery promotions), the{" "}
              <strong>Individual Vendors / Stores</strong> (inventory, pickup
              locations, fulfillment choice), and{" "}
              <strong>TukaatuExpress</strong> (branches, pickup riders, linehaul
              transfers, delivery riders, COD collection, and settlements).
            </p>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Layer 1
                </span>
                <h3 className="mt-1 font-bold text-slate-900">
                  Marketplace Platform
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Registered once by TukaatuExpress. Receives{" "}
                  <code>Public Key</code>, <code>Secret Key</code>,
                  <code>Store Integration Token</code>, and{" "}
                  <code>Webhook Secret</code>. Handles PDP/checkout shipping
                  quotes, multi-store cart splitting, tracking, and
                  free-delivery bill settlement.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                  Layer 2
                </span>
                <h3 className="mt-1 font-bold text-slate-900">
                  Vendors / Stores
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Each vendor is onboarded via API using a unique{" "}
                  <code>external_store_id</code>, KYC documents, bank details,
                  and warehouse GPS coordinates. Once approved, each store
                  receives its own
                  <code>merchant_id</code>, <code>pickup_location_id</code>, and{" "}
                  <code>Merchant API Key</code>.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Layer 3
                </span>
                <h3 className="mt-1 font-bold text-slate-900">
                  TukaatuExpress Network
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Matches each store&apos;s pickup GPS to the nearest origin
                  branch and the customer&apos;s delivery GPS to the nearest
                  destination branch, then dispatches riders, tracks parcels,
                  collects COD, and pushes real-time webhooks.
                </p>
              </div>
            </div>
          </section>

          {/* 2. Marketplace System Implementation */}
          <section id="implementation" className="scroll-mt-24 space-y-5">
            <h2 className="text-2xl font-bold text-slate-900">
              2. What You Must Implement in Your Marketplace System
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h3 className="font-bold text-slate-900">
                  A. Database Schema Additions
                </h3>
                <p className="text-xs text-slate-600">
                  <strong>
                    1. <code>stores</code> / <code>vendors</code> table:
                  </strong>
                </p>
                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                  <li>
                    <code>tukaatu_external_store_id</code> (string, unique —
                    e.g. <code>STORE-9001</code>)
                  </li>
                  <li>
                    <code>tukaatu_application_number</code>,{" "}
                    <code>tukaatu_onboarding_status</code> (
                    <code>pending|approved|rejected</code>)
                  </li>
                  <li>
                    <code>tukaatu_merchant_id</code>,{" "}
                    <code>tukaatu_pickup_location_id</code>
                  </li>
                  <li>
                    <code>tukaatu_merchant_api_key</code> (encrypted)
                  </li>
                </ul>
                <p className="pt-2 text-xs text-slate-600">
                  <strong>
                    2. <code>sub_orders</code> table (per store):
                  </strong>
                </p>
                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                  <li>
                    <code>fulfillment_method</code> (
                    <code>tukaatu_express</code> | <code>self_delivery</code>)
                  </li>
                  <li>
                    <code>tukaatu_checkout_quote_number</code>,{" "}
                    <code>delivery_fee</code>
                  </li>
                  <li>
                    <code>tukaatu_tracking_number</code>,{" "}
                    <code>tukaatu_status</code>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h3 className="font-bold text-slate-900">
                  B. Core Workflows to Build
                </h3>
                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-2">
                  <li>
                    <strong>PDP Shipping Estimator:</strong> When location
                    services are enabled (or user picks a city/area), call{" "}
                    <code>POST /api/v1/pricing/check</code> with the
                    store&apos;s pickup lat/lng and customer&apos;s delivery
                    lat/lng.
                  </li>
                  <li>
                    <strong>Multi-Store & Multi-Item Cart Grouping:</strong>{" "}
                    Group cart items by <code>external_store_id</code>. Multiple
                    items from the same store are combined into one store entry
                    under <code>stores[]</code> and quoted in a single{" "}
                    <code>
                      POST /api/v1/marketplace/pricing/checkout-quotes
                    </code>{" "}
                    call.
                  </li>
                  <li>
                    <strong>Store Fulfillment Switch:</strong> In the Store
                    Dashboard, let the vendor choose
                    <strong> Assign to TukaatuExpress</strong> (calls{" "}
                    <code>POST /api/v1/gateway/shipments</code>) or
                    <strong> Self-Delivery</strong> (no shipment created in
                    TukaatuExpress).
                  </li>
                  <li>
                    <strong>Webhook Receiver:</strong> Expose a{" "}
                    <code>POST</code> endpoint that verifies the webhook
                    signature, updates <code>sub_orders.tukaatu_status</code>,
                    and returns <code>200 OK</code>.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 3. Full Delivery Lifecycle */}
          <section id="delivery-lifecycle" className="scroll-mt-24 space-y-5">
            <h2 className="text-2xl font-bold text-slate-900">
              3. Full Delivery Lifecycle Process (State-by-State)
            </h2>
            <p className="text-sm text-slate-600">
              Once a store assigns a sub-order to TukaatuExpress, the parcel
              moves through the following operational states:
            </p>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Stage</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">What Happens</th>
                    <th className="px-4 py-3 font-semibold">
                      Allowed Actions / Webhook
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      1. Order Booked
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-700">
                      booked / awaiting_pickup
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Store calls <code>POST /v1/gateway/shipments</code>.
                      TukaatuExpress assigns origin branch & generates tracking
                      number.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Store can <strong>Cancel</strong> via <code>/cancel</code>
                      .
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      2. Pickup Assigned
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-700">
                      pickup_assigned
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Origin branch dispatches a pickup rider to the
                      store&apos;s warehouse.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Webhook: <code>pickup.assigned</code>. Store can still{" "}
                      <strong>Cancel</strong>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      3. Pickup Scan / Missing
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-700">
                      picked_up
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Rider collects parcel at store. If parcel is not
                      ready/missing, rider detaches it from the run.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Webhooks: <code>pickup.shipment_collected</code> or{" "}
                      <code>pickup.shipment_detached</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      4. Branch & Linehaul
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-700">
                      in_transit
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Origin branch receives parcel and dispatches it via
                      linehaul to the destination branch.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Webhook: <code>shipment.in_transit</code>. Cancel blocked;
                      use <code>/initiate-return</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      5. Final Mile Delivery
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-700">
                      out_for_delivery
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Destination branch assigns delivery rider to customer
                      address.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Webhook: <code>shipment.out_for_delivery</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      6. Delivered / Failed
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-700">
                      delivered / failed
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Customer receives parcel & pays COD (if <code>pod</code>),
                      or attempt fails.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Webhooks: <code>shipment.delivered</code> or{" "}
                      <code>shipment.failed</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      7. Return & Settlement
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-700">
                      return_initiated → returned
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      If cancelled after pickup or refused by customer, parcel
                      returns to origin/store. COD is settled to store;
                      free-delivery bills are settled by marketplace.
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      Endpoint: <code>/initiate-return</code> &{" "}
                      <code>/v1/marketplace/billing/*</code>.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. Auth */}
          <section id="auth" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">
              4. Authentication & HMAC-SHA256 Signing
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-slate-900">
                  Marketplace API Key (`marketplace.api-key`)
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Required for Pricing, Marketplace Tracking, and Billing
                  endpoints.
                </p>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
                  {`X-Tukaatu-Marketplace-Key: <public_key>
X-Tukaatu-Timestamp: <unix_seconds>
X-Tukaatu-Request-Id: <uuid_v4>
X-Tukaatu-Signature: sha256=<hmac_hex>`}
                </pre>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-slate-900">
                  Token / Gateway Keys
                </h3>
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  <li>
                    <strong>Store Integration Token:</strong>{" "}
                    <code>Authorization: Bearer &lt;token&gt;</code> for
                    <code>/v1/store-integrations/*</code>
                  </li>
                  <li>
                    <strong>Merchant API Key:</strong>{" "}
                    <code>merchant.api-key</code> header for
                    <code>/v1/gateway/shipments/*</code>
                  </li>
                  <li>
                    <strong>Merchant Sanctum Token:</strong>{" "}
                    <code>Authorization: Bearer &lt;token&gt;</code> for
                    <code>/v1/merchant/webhooks</code>
                  </li>
                </ul>
              </div>
            </div>
            <CodeBlock
              title="Node.js HMAC-SHA256 Signing Helper"
              code={`const crypto = require("crypto");

function signTukaatuRequest(secretKey, rawBody = "") {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const requestId = crypto.randomUUID();
  const canonical = \`\${timestamp}.\${requestId}.\${rawBody}\`;
  const signature = "sha256=" + crypto.createHmac("sha256", secretKey).update(canonical).digest("hex");
  return { timestamp, requestId, signature };
}`}
            />
          </section>

          {/* 3. Vendor Onboarding */}
          <section id="onboarding" className="scroll-mt-24 space-y-6">
            <h2 className="text-2xl font-bold text-slate-900">
              5. Vendor (Store) Onboarding & Change Requests
            </h2>

            <EndpointCard
              id="ep-onboard-submit"
              method="POST"
              path="/api/v1/store-integrations/applications/{applicationNumber}/submit"
              title="Submit Vendor Integration Application"
              auth="store.integration.token"
              rateLimit="20 req/min"
              description="Submits a new vendor/store application or resubmits an existing applicationNumber."
              fields={[
                {
                  name: "store.external_store_id",
                  type: "string",
                  required: true,
                  notes: "Max 150 chars, unique store ID",
                },
                {
                  name: "store.name / store.platform",
                  type: "string",
                  required: true,
                  notes: "Store display name & platform (e.g. woocommerce)",
                },
                {
                  name: "business.name / owner_name / pan_vat_number / email / phone / registered_address",
                  type: "string",
                  required: true,
                  notes: "Core KYC business details",
                },
                {
                  name: "pickup_location.phone / latitude / longitude",
                  type: "string / number",
                  required: true,
                  notes: "lat: -90..90, lng: -180..180",
                },
                {
                  name: "documents.pan_vat / documents.owner_id",
                  type: "array (min:1)",
                  required: true,
                  notes: "Each item requires https:// url (max 5000)",
                },
                {
                  name: "requested_services",
                  type: "array (min:1)",
                  required: true,
                  notes:
                    "delivery_pricing, quote_creation, shipment_creation, tracking, webhooks, pod, returns",
                },
                {
                  name: "callback.url / callback.secret",
                  type: "url / string",
                  required: true,
                  notes: "secret min 32 chars",
                },
                {
                  name: "terms_accepted",
                  type: "boolean",
                  required: true,
                  notes: "Must be true (accepted)",
                },
                {
                  name: "store.{url,category,support_email,support_phone}",
                  type: "string",
                  required: false,
                  notes: "Optional store metadata",
                },
                {
                  name: "documents.{business_registration,bank_proof,office_photo}",
                  type: "array",
                  required: false,
                  notes: "Optional supporting docs",
                },
              ]}
              requestExample={`{
  "store": {
    "external_store_id": "STORE-9001",
    "name": "Fashion Wear",
    "url": "https://fashionwear.example.com",
    "platform": "woocommerce",
    "category": "apparel",
    "support_email": "support@fashionwear.example.com",
    "support_phone": "9801234567"
  },
  "business": {
    "name": "Fashion Wear Pvt. Ltd.",
    "owner_name": "Anil Shrestha",
    "contact_person": "Anil Shrestha",
    "type": "private_limited",
    "pan_vat_number": "301234567",
    "registration_number": "123456",
    "email": "biz@fashionwear.example.com",
    "phone": "9814642935",
    "alternative_phone": null,
    "registered_address": "Narayan Chaur, Kathmandu-01"
  },
  "pickup_location": {
    "name": "Fashion Wear Warehouse",
    "contact_person": "Store Ops",
    "phone": "9814642935",
    "country": "Nepal",
    "province": "Bagmati",
    "district": "Kathmandu",
    "city": "Kathmandu",
    "area": "Narayan Chaur",
    "street": "Sama Marg",
    "address": "Sama Marg, Narayan Chaur, Kathmandu-01",
    "landmark": "Near the chowk",
    "latitude": 27.714298,
    "longitude": 85.325514,
    "opening_time": "09:00",
    "closing_time": "18:00",
    "operating_days": ["sunday","monday","tuesday","wednesday","thursday","friday"]
  },
  "documents": {
    "pan_vat": [
      { "url": "https://files.example.com/panvat.pdf", "original_name": "panvat.pdf", "size_bytes": 204800 }
    ],
    "owner_id": [
      { "url": "https://files.example.com/citizenship.jpg", "original_name": "citizenship.jpg" }
    ],
    "business_registration": [
      { "url": "https://files.example.com/registration.pdf" }
    ]
  },
  "requested_services": ["shipment_creation", "tracking", "webhooks", "pod"],
  "callback": {
    "url": "https://your-store.example.com/webhooks/tukaatu",
    "secret": "a-strong-shared-secret-of-at-least-32-characters"
  },
  "terms_accepted": true
}`}
              happyStates={[
                {
                  title:
                    "201 Created (New Application) / 200 OK (Resubmission)",
                  code: `{
  "success": true,
  "message": "Merchant integration application submitted.",
  "data": {
    "application_number": "APP-9001",
    "merchant_application_id": 45,
    "status": "pending",
    "verification_status": "pending",
    "integration_status": "pending",
    "submitted_at": "2026-12-07T10:30:00Z",
    "created": true
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "422 Unprocessable Entity (Validation Failed)",
                  code: `{
  "message": "The callback.secret field must be at least 32 characters.",
  "errors": {
    "callback.secret": ["The callback.secret field must be at least 32 characters."],
    "documents.pan_vat.0.url": ["The documents.pan_vat.0.url field must start with https://."]
  }
}`,
                },
                {
                  title: "401 Unauthorized (Invalid Store Integration Token)",
                  code: `{ "success": false, "message": "Unauthenticated." }`,
                },
              ]}
            />

            <EndpointCard
              id="ep-change-request"
              method="POST"
              path="/api/v1/store-integrations/merchants/{externalStoreId}/change-request/submit"
              title="Submit Vendor Change Request"
              auth="store.integration.token"
              rateLimit="20 req/min"
              description="Submit profile, pickup address, or callback updates for an already approved vendor."
              requestExample={`{
  "application_number": "CR-STORE-9001-01",
  "store": { "external_store_id": "STORE-9001", "name": "Fashion Wear", "platform": "woocommerce" },
  "business": { "...": "same schema as onboarding" },
  "pickup_location": { "phone": "9814642935", "latitude": 27.7215, "longitude": 85.3206 },
  "documents": { "pan_vat": [{ "url": "https://files.example.com/panvat.pdf" }], "owner_id": [{ "url": "https://files.example.com/citizenship.jpg" }] },
  "requested_services": ["shipment_creation", "tracking", "webhooks", "pod"],
  "callback": { "url": "https://your-store.example.com/webhooks/tukaatu", "secret": "a-strong-shared-secret-of-at-least-32-characters" },
  "terms_accepted": true
}`}
              happyStates={[
                {
                  title: "201 Created",
                  code: `{
  "success": true,
  "message": "Change request submitted.",
  "data": {
    "change_request_id": 12,
    "merchant_id": 88,
    "external_store_id": "STORE-9001",
    "change_type": "profile_update",
    "affected_services": ["shipment_creation", "webhooks"],
    "status": "pending",
    "requested_at": "2026-12-07T11:00:00Z"
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "400 Bad Request (Processing Error)",
                  code: `{ "success": false, "message": "Merchant not found for external_store_id STORE-9001." }`,
                },
              ]}
            />
          </section>

          {/* 4. Pricing */}
          <section id="pricing" className="scroll-mt-24 space-y-6">
            <h2 className="text-2xl font-bold text-slate-900">
              6. Pricing Endpoints (PDP & Multi-Store Checkout)
            </h2>

            <EndpointCard
              id="ep-pdp-check"
              method="POST"
              path="/api/v1/pricing/check"
              title="Product Detail Page (PDP) Price Estimate"
              auth="Public / Marketplace"
              description="Estimates delivery charge for a single product using the store pickup coordinates and customer delivery coordinates."
              requestExample={`{
  "pickup_address": "Fashion Hub Nepal",
  "pickup_latitude": 27.4280376,
  "pickup_longitude": 85.0367171,
  "delivery_address": "Current Location",
  "delivery_latitude": 27.695326663144265,
  "delivery_longitude": 85.3408242965639,
  "service_type": "standard",
  "parcel_type": "non_fragile"
}`}
              happyStates={[
                {
                  title: "200 OK (Exact PDP Quote Response)",
                  code: `{
  "success": true,
  "data": {
    "currency": "NPR",
    "price": 209,
    "delivery_charge": 209,
    "pickup_branch": { "id": 16, "name": "Hetauda Main Branch", "distance_from_pickup_location_km": 0.513 },
    "delivery_branch": { "id": 1, "name": "Kathmandu main", "distance_to_delivery_location_km": 0.017 },
    "pickup_serving_branch": { "id": 24, "name": "Hetauda Franchise Branch" },
    "delivery_serving_branch": { "id": 19, "name": "Kathmandu Franchise" },
    "route": { "base_rate": 209, "total_distance_km": 42.214 },
    "chargeable_weight_kg": 2,
    "estimated_delivery_label": "1 day",
    "estimated_delivery_hours": 24,
    "valid_until": "2026-12-07T16:19:46+05:45"
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "422 Unprocessable Entity",
                  code: `{ "success": false, "message": "Delivery coordinates are outside supported service area." }`,
                },
              ]}
            />

            <EndpointCard
              id="ep-checkout-quote"
              method="POST"
              path="/api/v1/marketplace/pricing/checkout-quotes"
              title="Multi-Store & Multi-Item Checkout Quote (Store & Preview)"
              auth="marketplace.api-key + HMAC"
              rateLimit="marketplace-pricing"
              description="Use /check to preview without saving, /checkout-quotes to store, and GET /checkout-quotes/{quoteNumber} to retrieve."
              fields={[
                {
                  name: "delivery_address / delivery_latitude / delivery_longitude",
                  type: "string / number",
                  required: true,
                  notes: "Customer destination",
                },
                {
                  name: "service_type",
                  type: "string",
                  required: true,
                  notes: "standard | express | same_day",
                },
                {
                  name: "payment_type",
                  type: "string",
                  required: true,
                  notes: "prepaid | pod",
                },
                {
                  name: "stores",
                  type: "array (1..50)",
                  required: true,
                  notes:
                    "Must include store_id or external_store_id + pickup coords",
                },
                {
                  name: "stores.*.products / packets / parcel_weight",
                  type: "array / number",
                  required: true,
                  notes:
                    "Provide one of products, packets, or parcel_weight (not both products & packets)",
                },
              ]}
              requestExample={`{
  "delivery_address": "Lakeside, Pokhara",
  "delivery_latitude": 28.2096,
  "delivery_longitude": 83.9595,
  "service_type": "standard",
  "payment_type": "pod",
  "stores": [
    {
      "external_store_id": "STORE-9001",
      "pickup_address": "Narayan Chaur, Kathmandu",
      "pickup_latitude": 27.714298,
      "pickup_longitude": 85.325514,
      "products": [
        { "name": "Cotton Jacket", "quantity": 2, "unit_price": 1500, "unit_weight": 0.6 }
      ]
    }
  ]
}`}
              happyStates={[
                {
                  title:
                    "201 Created (Stored Checkout Quote) / 200 OK (Preview /check)",
                  code: `{
  "success": true,
  "message": "Checkout quote created.",
  "data": {
    "checkout_quote_id": 120,
    "checkout_quote_number": "CQ-20261207-0120",
    "currency": "NPR",
    "store_count": 1,
    "products_total": 3000,
    "delivery_total": 209,
    "pod_total": 3209,
    "grand_total": 3209,
    "status": "active",
    "valid_until": "2026-12-07T17:00:00+05:45",
    "store_quotes": []
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title:
                    "410 Gone (GET /checkout-quotes/{quoteNumber} Expired)",
                  code: `{ "success": false, "message": "Checkout quote has expired." }`,
                },
                {
                  title:
                    "422 Unprocessable Entity (Both products & packets provided)",
                  code: `{ "success": false, "message": "Provide either products or packets for a store, not both." }`,
                },
              ]}
            />
          </section>

          {/* 5. Shipments, Cancel & Return */}
          <section id="shipments" className="scroll-mt-24 space-y-6">
            <h2 className="text-2xl font-bold text-slate-900">
              7. Shipments, Cancellations & Returns (Gateway)
            </h2>

            <EndpointCard
              id="ep-gateway-create"
              method="POST"
              path="/api/v1/gateway/shipments"
              title="Create Shipment (Store Assigns to TukaatuExpress)"
              auth="merchant.api-key"
              description="Called when the store chooses TukaatuExpress instead of Self-Delivery."
              fields={[
                {
                  name: "merchant_order_id",
                  type: "string",
                  required: true,
                  notes: "Max 100 chars, unique per merchant",
                },
                {
                  name: "pickup_location_id",
                  type: "integer",
                  required: true,
                  notes: "Approved store pickup location ID",
                },
                {
                  name: "receiver_name / receiver_phone",
                  type: "string",
                  required: true,
                  notes: "Max 150 / 30 chars",
                },
                {
                  name: "delivery_address / delivery_lat / delivery_lng",
                  type: "string / number",
                  required: true,
                  notes: "Customer destination",
                },
                {
                  name: "service_type",
                  type: "string",
                  required: true,
                  notes: "standard | express | same_day",
                },
                {
                  name: "receiver_email / delivery_city / delivery_area",
                  type: "string",
                  required: false,
                  notes: "Optional customer metadata",
                },
              ]}
              requestExample={`{
  "merchant_order_id": "STORE-ORDER-1055",
  "service_type": "standard",
  "pickup_location_id": 14,
  "receiver_name": "Ram Sharma",
  "receiver_phone": "9800000000",
  "receiver_email": "ram@example.com",
  "delivery_address": "New Baneshwor, Kathmandu",
  "delivery_city": "Kathmandu",
  "delivery_area": "New Baneshwor",
  "delivery_lat": 27.6900,
  "delivery_lng": 85.3420,
  "payment_type": "cod",
  "delivery_charge_paid_by": "customer",
  "self_drop": false,
  "special_instructions": "Call before delivery",
  "remarks": "Online store order",
  "packet": {
    "parcel_type": "parcel",
    "description": "Clothing items",
    "quantity": 1,
    "weight": 1.5,
    "declared_value": 2500,
    "fragile": false,
    "products": [
      {
        "product_id": "SKU-1001",
        "name": "T-Shirt",
        "quantity": 2,
        "unit_price": 1250,
        "unit_weight": 0.75,
        "parcel_type": "parcel"
      }
    ]
  }
}`}
              happyStates={[
                {
                  title: "201 Created",
                  code: `{
  "success": true,
  "message": "Shipment created successfully.",
  "data": {
    "id": 10542,
    "tracking_number": "TEX-20261207-10542",
    "status": "booked"
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "401 Unauthorized / 422 Duplicate Order",
                  code: `{ "success": false, "message": "Duplicate merchant_order_id for this merchant." }`,
                },
              ]}
            />

            <EndpointCard
              id="ep-gateway-cancel"
              method="POST"
              path="/api/v1/gateway/shipments/{trackingNumber}/cancel"
              title="Cancel Shipment (Before Pickup)"
              auth="merchant.api-key"
              description="Cancels a shipment if status is booked, awaiting_pickup, or pickup_assigned."
              requestExample={`{ "reason": "Customer cancelled order before pickup" }`}
              happyStates={[
                {
                  title: "200 OK (Cancelled)",
                  code: `{
  "success": true,
  "message": "Shipment cancelled.",
  "data": { "tracking_number": "TEX-20261207-10542", "status": "cancelled" }
}`,
                },
              ]}
              negativeStates={[
                {
                  title:
                    "422 Unprocessable Entity (Already Picked Up / Dispatched)",
                  code: `{ "success": false, "message": "Shipment cannot be cancelled after pickup or dispatch." }`,
                },
              ]}
            />

            <EndpointCard
              id="ep-gateway-return"
              method="POST"
              path="/api/v1/gateway/shipments/{trackingNumber}/initiate-return"
              title="Initiate Return (After Pickup / Dispatch)"
              auth="merchant.api-key"
              description="Initiates a return back to the vendor's origin branch/store."
              requestExample={`{ "reason": "Customer refused delivery" }`}
              happyStates={[
                {
                  title: "200 OK (Return Initiated)",
                  code: `{
  "success": true,
  "message": "Return initiated.",
  "data": { "tracking_number": "TEX-20261207-10542", "status": "return_initiated" }
}`,
                },
              ]}
              negativeStates={[
                {
                  title:
                    "422 Unprocessable Entity (Already Delivered or Returned)",
                  code: `{ "success": false, "message": "Return cannot be initiated for delivered or already returned shipments." }`,
                },
              ]}
            />
          </section>

          {/* 6. Tracking */}
          <section id="tracking" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">
              8. Tracking Endpoints
            </h2>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-sm text-slate-700 space-y-2">
              <p>
                <strong>Marketplace Tracking</strong> (
                <code>marketplace.api-key:tracking</code>, <code>60/min</code>):
              </p>
              <ul className="list-disc pl-5 space-y-1 font-mono text-xs">
                <li>GET /api/v1/marketplace/tracking/{"{trackingNumber}"}</li>
                <li>
                  GET /api/v1/marketplace/tracking/{"{trackingNumber}"}/live
                </li>
                <li>GET /api/v1/marketplace/tracking/order/{"{orderId}"}</li>
              </ul>
              <p className="pt-2">
                <strong>Public Tracking:</strong>{" "}
                <code>GET /api/v1/public/track/{"{trackingNumber}"}</code>
              </p>
            </div>
          </section>

          {/* 7. Webhooks */}
          <section id="webhooks" className="scroll-mt-24 space-y-6">
            <h2 className="text-2xl font-bold text-slate-900">9. Webhooks</h2>
            <EndpointCard
              id="ep-webhooks"
              method="POST"
              path="/api/v1/merchant/webhooks"
              title="Register Merchant Webhook"
              auth="auth:sanctum (role:merchant)"
              description="List via GET /api/v1/merchant/webhooks and delete via DELETE /api/v1/merchant/webhooks/{webhook}."
              requestExample={`{
  "url": "https://yourmarketplace.com/webhooks/tukaatu",
  "events": [
    "pickup.assigned",
    "pickup.shipment_collected",
    "pickup.shipment_detached",
    "shipment.in_transit",
    "shipment.out_for_delivery",
    "shipment.delivered",
    "shipment.failed",
    "shipment.cancelled"
  ],
  "status": "active"
}`}
              happyStates={[
                {
                  title: "201 Created (Auto-generates 32-char secret)",
                  code: `{
  "success": true,
  "data": {
    "id": 9,
    "url": "https://yourmarketplace.com/webhooks/tukaatu",
    "status": "active",
    "secret": "32-char-random-secret"
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "403 Forbidden (Deleting another merchant's webhook)",
                  code: `{ "success": false, "message": "Forbidden." }`,
                },
              ]}
            />
          </section>

          {/* 8. Billing */}
          <section id="billing" className="scroll-mt-24 space-y-6">
            <h2 className="text-2xl font-bold text-slate-900">
              10. Marketplace Free-Delivery Billing
            </h2>
            <EndpointCard
              id="ep-billing-notice"
              method="POST"
              path="/api/v1/marketplace/billing/bills/{billNumber}/payment-notice"
              title="Submit Free-Delivery Bill Payment Notice"
              auth="marketplace.api-key:billing"
              rateLimit="120 req/min"
              description="Idempotent via X-Tukaatu-Request-Id. Also supports GET /summary, GET /bills, GET /bills/{billNumber}/payable, POST /hamropay, and POST /hamropay/confirm."
              fields={[
                {
                  name: "method",
                  type: "string",
                  required: true,
                  notes: "Max 64 chars (e.g. bank_transfer, ips)",
                },
                {
                  name: "reference",
                  type: "string",
                  required: true,
                  notes: "Max 191 chars (bank/payment reference)",
                },
                {
                  name: "amount",
                  type: "number",
                  required: false,
                  notes: "Optional partial/full amount",
                },
                {
                  name: "paid_at / note",
                  type: "date / string",
                  required: false,
                  notes: "Optional payment date & note (max 500)",
                },
              ]}
              requestExample={`{
  "method": "bank_transfer",
  "reference": "TXN-20261207-8812",
  "amount": 12500,
  "paid_at": "2026-12-07 15:30:00",
  "note": "Settled November free-delivery bill"
}`}
              happyStates={[
                {
                  title:
                    "202 Accepted (New Notice) / 200 OK (Idempotent Replay)",
                  code: `{
  "success": true,
  "message": "Payment notice submitted for verification.",
  "idempotent_replay": false,
  "totals": {
    "currency": "NPR",
    "total_amount": 12500,
    "paid_amount": 0,
    "outstanding_amount": 12500,
    "pending_verification_amount": 12500,
    "status": "sent"
  }
}`,
                },
              ]}
              negativeStates={[
                {
                  title: "409 Conflict / 422 Validation / 404 Bill Not Found",
                  code: `{ "success": false, "message": "Bill not found." }`,
                },
              ]}
            />
          </section>
        </main>
      </div>
    </div>
  );
}
