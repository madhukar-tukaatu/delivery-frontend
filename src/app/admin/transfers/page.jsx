"use client";

import AdminPageHeader from "@/components/admin/ui/AdminPageHeader";
import { useAdminRealtime, RealtimeStatusBadge } from "@/hooks/useAdminRealtime";
import Link from "next/link";

import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Input,
  Modal,
  Row,
  Space,
  Table,
  Tag,
  Timeline,
  Typography,
  message,
  Tabs,
  Select,
  Collapse,
  Divider,
  Tooltip,
  Pagination,
  Segmented,
  Statistic,
} from "antd";
import {
  ReloadOutlined,
  BarChartOutlined,
  SearchOutlined,
  SwapOutlined,
  SendOutlined,
  InboxOutlined,
  ArrowRightOutlined,
  PhoneOutlined,
  DollarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CarOutlined,
  HomeOutlined,
  HistoryOutlined,
  FilterOutlined,
  GlobalOutlined,
  OrderedListOutlined,
  PrinterOutlined,
  PlusOutlined,
  EditOutlined,
  SyncOutlined,
  CompassOutlined,
} from "@ant-design/icons";
import { usePermissions } from "@/hooks/usePermission";
import api from "@/lib/api";
import { formatMerchantLabel } from "@/lib/merchantLabel";
import TransferDispatchModal, { splitByFinal, trHeadline } from "@/components/admin/transfers/TransferDispatchModal";
import AssignTransferRouteModal from "@/components/admin/transfers/AssignTransferRouteModal";
import TransferContainerBoard from "@/components/admin/transfers/TransferContainerBoard";
import {
  getTransfers,
  getTransferStats,
  getAvailableTransferRoutes,
  dispatchTransfers,
  dispatchToNextHop,
  receiveTransfer,
  getReceivedTransfers,
  getCompletedTransfers,
  getTransferHistory,
  getContainer,
  dispatchContainer,
  addContainerItems,
  openTrPrint,
  reconcileTransfers,
  assignTransferRoute,
} from "@/services/admin/transferService";
import OpenTrManager from "@/components/admin/transfers/OpenTrManager";
import NetworkFlowDashboard from "@/components/admin/transfers/NetworkFlowDashboard";
import { parcelTypeColor, parcelWeightKg } from "@/utils/parcelHandling";

const { Text, Title } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;
const { Panel } = Collapse;

const SERVICE_TYPE_META = {
  standard: { color: "default", label: "STANDARD" },
  express: { color: "orange", label: "EXPRESS" },
  same_day: { color: "magenta", label: "SAME DAY" },
  flight: { color: "purple", label: "FLIGHT" },
  mixed: { color: "cyan", label: "MIXED" },
};

function ServiceTypeTag({ value }) {
  if (!value) return null;
  const key = String(value).toLowerCase();
  const meta = SERVICE_TYPE_META[key] || { color: "default", label: String(value).toUpperCase() };
  return <Tag color={meta.color} style={{ margin: 0, fontSize: 11, lineHeight: "18px", padding: "0 6px" }}>{meta.label}</Tag>;
}

function hopLabel(shipment) {
  const hop = shipment?.hop_meta;
  if (!hop) return null;
  const bits = [];
  if (hop.path_text) bits.push(hop.path_text);
  if (hop.next_hop_name) bits.push(`Next: ${hop.next_hop_name}`);
  if (hop.transfer_leg_index != null) bits.push(`Leg ${(Number(hop.transfer_leg_index) || 0) + 1}`);
  return bits.length ? bits.join(" | ") : null;
}


function money(v) {
  const n = Number(v || 0);
  return `NPR ${n.toLocaleString("en-NP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleString("en-NP", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Full hop trail for a shipment from hop_meta.path_text ("A -> B -> C").
 * Done stops = before current, current = where the parcel is now,
 * next = immediate next hop, then remaining stops. Final stop is the destination.
 */
function hopStops(shipment) {
  const meta = shipment?.hop_meta || {};
  const raw = String(meta.path_text || shipment?.path_text || "").trim();
  if (!raw) return [];
  const names = raw.split(/\s*(?:->|\u2192)\s*/).map((n) => n.trim()).filter(Boolean);
  if (names.length < 2) return [];
  const norm = (v) => String(v || "").trim().toLowerCase();
  let current = Number.isInteger(meta.transfer_leg_index) ? meta.transfer_leg_index : -1;
  if (current < 0 || current >= names.length) {
    const cur = norm(meta.current_name || shipment?.current_branch?.name);
    current = cur ? names.findIndex((n) => norm(n) === cur) : -1;
  }
  const nextName = norm(meta.next_hop_name);
  let next = current >= 0 && current < names.length - 1 ? current + 1 : -1;
  if (nextName) {
    const idx = names.findIndex((n, i) => i > current && norm(n) === nextName);
    if (idx >= 0) next = idx;
  }
  return names.map((name, i) => ({
    name,
    state: i === current ? "current" : i === next ? "next" : current >= 0 && i < current ? "done" : "upcoming",
    isFinal: i === names.length - 1,
  }));
}

const HOP_COLORS = { done: "success", current: "processing", next: "orange", upcoming: "default" };

function HopsTrail({ shipment, compact = false }) {
  const stops = hopStops(shipment);
  if (!stops.length) {
    return <Text type="secondary" style={{ fontSize: 11 }}>{shipment?.hop_meta?.next_hop_name ? `Next: ${shipment.hop_meta.next_hop_name}` : "Direct"}</Text>;
  }
  const transits = Math.max(0, stops.length - 2);
  return (
    <Space direction="vertical" size={2} style={{ maxWidth: compact ? 320 : 460 }}>
      <Space size={2} wrap style={{ rowGap: 2 }}>
        {stops.map((stop, i) => (
          <span key={`${stop.name}-${i}`} style={{ display: "inline-flex", alignItems: "center" }}>
            {i > 0 ? <ArrowRightOutlined style={{ color: "#bfbfbf", fontSize: 10, margin: "0 2px" }} /> : null}
            <Tooltip title={`${stop.name}${stop.state === "current" ? " (here now)" : stop.state === "next" ? " (next hop)" : stop.state === "done" ? " (passed)" : ""}${stop.isFinal ? " - final" : ""}`}>
              <Tag
                color={HOP_COLORS[stop.state]}
                style={{ margin: 0, fontSize: 11, maxWidth: compact ? 110 : 150, overflow: "hidden", textOverflow: "ellipsis", fontWeight: stop.state === "next" ? 600 : 400 }}
              >
                {stop.name}
              </Tag>
            </Tooltip>
          </span>
        ))}
      </Space>
      <Text type="secondary" style={{ fontSize: 10 }}>
        {transits === 0 ? "Direct" : `${transits} transit${transits > 1 ? "s" : ""}`}
        {shipment?.hop_meta?.route_code ? ` | ${shipment.hop_meta.route_code}` : ""}
      </Text>
    </Space>
  );
}

function routeLabel(branch, subBranch, fallback) {
  const branchName = branch?.name || branch?.code;
  const subBranchName = subBranch?.name || subBranch?.code;

  if (subBranchName && branchName && Number(branch?.id) !== Number(subBranch?.id)) {
    const parentName = subBranch?.parent?.name || branchName;
    return `${parentName} / ${subBranchName}`;
  }

  return subBranchName || branchName || fallback;
}

/**
 * Get the origin/destination key for a shipment
 * Used for grouping shipments by route
 */
function getRouteKey(shipment) {
  const originId = shipment.origin_sub_branch_id || shipment.origin_branch_id;
  const destId = shipment.destination_sub_branch_id || shipment.destination_branch_id;
  return `${originId}-${destId}`;
}

/**
 * Get route display name for a shipment
 */
function getRouteDisplayName(shipment) {
  const origin = routeLabel(shipment.origin_branch, shipment.origin_sub_branch, "Origin");
  const destination = routeLabel(shipment.destination_branch, shipment.destination_sub_branch, "Destination");
  return `${origin} → ${destination}`;
}


/**
 * Match a shipment to a transfer route using OPERATIONAL branch IDs
 * (backend maps coverage_locations <-> branches for us).
 */
function shipmentMatchesRoute(shipment, route) {
  if (!shipment || !route) return false;
  const svc = String(shipment.service_type || shipment.hop_meta?.service_type || "standard").toLowerCase();
  const routeSvc = String(route.service_type || "standard").toLowerCase();
  if (!(svc === routeSvc || routeSvc === "all")) return false;

  // Assigned snapshot route always matches its configured card.
  const assigned = Number(
    shipment.transfer_route_id || shipment.hop_meta?.transfer_route_id || 0
  );
  const routeId = Number(route.route_id ?? route.id ?? 0);
  if (assigned > 0 && routeId > 0 && assigned === routeId) return true;

  const destId = Number(shipment.destination_sub_branch_id || shipment.destination_branch_id || 0);
  const routeDest = Number(route.destination_branch_id || 0);
  const routeDestCov = Number(route.destination_coverage_id || 0);
  // Operational branch match (preferred) OR coverage-id match (legacy/AUTO payloads).
  return (
    (destId > 0 && routeDest > 0 && destId === routeDest) ||
    (destId > 0 && routeDestCov > 0 && destId === routeDestCov)
  );
}

function filterRoutesForShipments(availableRoutes, selectedShipments) {
  if (!selectedShipments.length) return availableRoutes;
  return availableRoutes.filter((route) =>
    selectedShipments.some((s) => shipmentMatchesRoute(s, route))
  );
}

function countParcelsForRoute(route, shipments) {
  return (shipments || []).filter((s) => shipmentMatchesRoute(s, route)).length;
}

function RoutePathChips({ route }) {
  const path = Array.isArray(route?.path) ? route.path : [];
  const nextId = Number(route?.next_hop_coverage_id || route?.next_hop_branch_id || 0);
  if (!path.length) {
    return <Text type="secondary">{route?.path_text || route?.route_name || "—"}</Text>;
  }
  return (
    <Space size={4} wrap>
      {path.map((node, idx) => {
        const id = Number(node.branch_id || node.id || 0);
        const isNext = nextId && id === nextId;
        const isLast = idx === path.length - 1;
        return (
          <span key={`${id}-${idx}`} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Tag
              color={isNext ? "processing" : isLast ? "purple" : "default"}
              style={{ marginInlineEnd: 0, fontWeight: isNext ? 700 : 500 }}
            >
              {isNext ? `NEXT: ${node.branch_name || node.name}` : (node.branch_name || node.name || `#${id}`)}
            </Tag>
            {!isLast ? <ArrowRightOutlined style={{ fontSize: 10, color: "#999" }} /> : null}
          </span>
        );
      })}
    </Space>
  );
}

function RoutePickerCards({
  routes,
  shipments,
  selectedRouteId,
  onSelect,
  loading,
  serviceTypeFilter,
}) {
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const cards = useMemo(() => {
    const all = (routes || [])
      .map((route) => {
        const id = Number(route.route_id ?? route.id);
        const count = countParcelsForRoute(route, shipments);
        return { route, id, count };
      })
      .filter((c) => !Number.isNaN(c.id))
      .sort((a, b) => b.count - a.count || String(a.route.route_code || "").localeCompare(String(b.route.route_code || "")));
    if (showAllRoutes) return all;
    const withParcels = all.filter((c) => c.count > 0);
    // If nothing matches ready parcels, still show a short list so BM can inspect config.
    return withParcels.length ? withParcels : all.slice(0, 8);
  }, [routes, shipments, showAllRoutes]);

  if (loading) {
    return <Card loading style={{ borderRadius: 12 }} />;
  }

  if (!cards.length) {
    return (
      <Alert
        type="warning"
        showIcon
        message="No transfer routes available for this branch / service type"
        description={
          <span>
            Configure an active route from this branch&apos;s coverage under{" "}
            <Link href="/admin/branch-transfer-routes">Admin → Transfer Routes</Link>
            {serviceTypeFilter && serviceTypeFilter !== "all"
              ? ` (filter: ${String(serviceTypeFilter).toUpperCase()})`
              : ""}
            . Destinations without a matching route cannot be dispatched.
          </span>
        }
        style={{ borderRadius: 12 }}
      />
    );
  }

  const totalRoutes = (routes || []).length;
  const hiddenCount = Math.max(0, totalRoutes - cards.length);

  return (
    <Space direction="vertical" size={8} style={{ width: "100%" }}>
      {hiddenCount > 0 && !showAllRoutes ? (
        <Button type="link" onClick={() => setShowAllRoutes(true)} style={{ paddingInline: 0 }}>
          Showing routes with ready parcels — show all {totalRoutes} routes
        </Button>
      ) : null}
      {showAllRoutes && totalRoutes > 8 ? (
        <Button type="link" onClick={() => setShowAllRoutes(false)} style={{ paddingInline: 0 }}>
          Show only routes with ready parcels
        </Button>
      ) : null}
    <Row gutter={[8, 8]}>
      {cards.map(({ route, id, count }) => {
        const selected = Number(selectedRouteId) === id;
        return (
          <Col xs={24} md={12} xl={8} key={id}>
            <Card
              size="small"
              hoverable
              onClick={() => onSelect(selected ? null : id)}
              styles={{ body: { padding: 10 } }}
              style={{
                borderRadius: 8,
                borderColor: selected ? "#1677ff" : undefined,
                boxShadow: selected ? "0 0 0 1px rgba(22,119,255,.35)" : undefined,
                cursor: "pointer",
                height: "100%",
              }}
            >
              <Space direction="vertical" size={6} style={{ width: "100%" }}>
                <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
                  <Space wrap>
                    <Text strong>{route.route_code || `Route #${id}`}</Text>
                    <ServiceTypeTag value={route.service_type} />
                    {route.is_default ? <Tag color="gold">Default</Tag> : null}
                  </Space>
                  <Badge
                    count={count}
                    showZero
                    overflowCount={999}
                    style={{ backgroundColor: count ? "#1677ff" : "#d9d9d9" }}
                    title="Matching ready parcels"
                  />
                </Space>
                <RoutePathChips route={route} />
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Next hop: <Text strong>{route.next_hop_name || "Final destination"}</Text>
                  {" · "}
                  Final: {route.destination_branch_name || "—"}
                </Text>
                {selected ? <Tag color="blue">Selected for dispatch</Tag> : <Tag>Click to select</Tag>}
              </Space>
            </Card>
          </Col>
        );
      })}
    </Row>
    </Space>
  );
}


/**
 * Prefer live/_routeGroup (board grouping / API next-hop) over stale hop_meta.
 * hop_meta.next_hop can lag after transit receive until progress is recalculated.
 */
function resolveShipmentNextHop(shipment, availableRoutes = []) {
  const fromGroup = Number(shipment?._routeGroup?.next_hop_branch_id || 0);
  if (fromGroup > 0) {
    return {
      id: fromGroup,
      name: shipment?._routeGroup?.next_hop_name || `Branch #${fromGroup}`,
      service: String(shipment?._routeGroup?.service_type || shipment?.service_type || "standard").toLowerCase(),
      route: shipment?._routeGroup || null,
      // HQ all-branches groups: one bag per sending branch + next hop.
      fromId: Number(shipment?._routeGroup?.from_branch_id || 0) || null,
      fromName: shipment?._routeGroup?.from_branch_name || null,
    };
  }
  const fromMeta = Number(shipment?.hop_meta?.next_hop_branch_id || 0);
  if (fromMeta > 0) {
    return {
      id: fromMeta,
      name: shipment?.hop_meta?.next_hop_name || `Branch #${fromMeta}`,
      service: String(shipment?.hop_meta?.service_type || shipment?.service_type || "standard").toLowerCase(),
      route: shipment?._routeGroup || null,
    };
  }
  const match = (availableRoutes || []).find((r) => shipmentMatchesRoute(shipment, r));
  if (match) {
    return {
      id: Number(match.next_hop_branch_id || 0),
      name: match.next_hop_name || "Next hop",
      service: String(match.service_type || shipment?.service_type || "standard").toLowerCase(),
      route: match,
    };
  }
  return { id: 0, name: null, service: String(shipment?.service_type || "standard").toLowerCase(), route: null };
}

function buildNextHopGroups(routes, shipments, { includeEmptyFromRoutes = false } = {}) {
  const map = {};
  const ensureGroup = (key, seed) => {
    if (!map[key]) {
      map[key] = {
        key,
        fromId: seed.fromId || null,
        fromName: seed.fromName || null,
        nextHopId: seed.nextHopId,
        nextHopName: seed.nextHopName,
        serviceType: seed.serviceType,
        services: new Set(seed.serviceType ? [seed.serviceType] : []),
        lastMileCount: 0,
        routes: [],
        routeIds: new Set(),
        finalCounts: new Map(), // destKey -> { key, name, count }
        count: 0,
        shipmentIds: [],
      };
    }
    return map[key];
  };

  // Master-detail board must NOT seed from the full availableRoutes catalog by
  // default — that repopulates empty bags after Outbound↔In Transit tab switches.
  // Seed only from outbound shipments / group_by_next_hop; routes are still used
  // by resolveShipmentNextHop for matching. Opt in via includeEmptyFromRoutes.
  if (includeEmptyFromRoutes) {
    (routes || []).forEach((route) => {
      const hopId = Number(route.next_hop_branch_id || 0);
      if (!hopId) return;
      const svc = String(route.service_type || "standard").toLowerCase();
      const key = String(hopId);
      const g = ensureGroup(key, {
        nextHopId: hopId,
        nextHopName: route.next_hop_name || `Branch #${hopId}`,
        serviceType: svc,
      });
      const id = Number(route.route_id ?? route.id);
      if (!g.routeIds.has(id)) {
        g.routeIds.add(id);
        g.routes.push(route);
      }
    });
  }

  (shipments || []).forEach((s) => {
    const hop = resolveShipmentNextHop(s, routes);
    if (!hop.id) return;
    // One TR per next hop: every service type rides the same trip.
    // HQ (all branches): separate bag per sending branch.
    const key = hop.fromId ? `${hop.fromId}:${hop.id}` : String(hop.id);
    const g = ensureGroup(key, {
      fromId: hop.fromId,
      fromName: hop.fromName,
      nextHopId: hop.id,
      nextHopName: hop.name || `Branch #${hop.id}`,
      serviceType: hop.service,
    });
    if (hop.service) g.services.add(hop.service);
    if (Number(s.destination_branch_id || 0) === Number(hop.id)) g.lastMileCount += 1;
    g.count += 1;
    g.shipmentIds.push(s.id);
    const dest = routeLabel(
      s.destination_branch,
      s.destination_sub_branch,
      s.hop_meta?.destination_name || "Final"
    );
    const destKey = String(s.destination_sub_branch_id || s.destination_branch_id || dest);
    const existing = g.finalCounts.get(destKey);
    if (existing) existing.count += 1;
    else g.finalCounts.set(destKey, { key: destKey, name: dest, count: 1 });
    if (hop.route) {
      const rid = Number(hop.route.route_id ?? hop.route.id);
      if (rid && !g.routeIds.has(rid)) {
        g.routeIds.add(rid);
        g.routes.push(hop.route);
      }
    }
  });

  return Object.values(map)
    .map((g) => {
      const finalBreakdown = Array.from(g.finalCounts.values()).sort(
        (a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name))
      );
      const services = Array.from(g.services || []);
      const onwardBreakdown = finalBreakdown.filter((f) => String(f.key) !== String(g.nextHopId));
      return {
        ...g,
        services,
        serviceType: services.length > 1 ? "mixed" : services[0] || g.serviceType,
        onwardCount: Math.max(0, g.count - g.lastMileCount),
        onwardBreakdown,
        routeIds: Array.from(g.routeIds).filter(Boolean),
        finalBreakdown,
        finalNames: finalBreakdown.map((f) => f.name),
        routeCodes: (g.routes || []).map((r) => r.route_code || r.route_name).filter(Boolean),
      };
    })
    .filter((g) => includeEmptyFromRoutes || g.count > 0)
    .sort(
      (a, b) =>
        String(a.fromName || "").localeCompare(String(b.fromName || "")) ||
        b.count - a.count ||
        String(a.nextHopName).localeCompare(String(b.nextHopName))
    );
}

function TruncatedSummary({ label, items, max = 3 }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) {
    return (
      <Text type="secondary" style={{ fontSize: 11 }}>
        {label}: —
      </Text>
    );
  }
  const shown = list.slice(0, max);
  const rest = list.length - shown.length;
  const full = list.join(", ");
  return (
    <Tooltip title={full}>
      <Text
        type="secondary"
        style={{
          fontSize: 11,
          display: "block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
        }}
      >
        {label}: {shown.join(", ")}
        {rest > 0 ? ` +${rest}` : ""}
      </Text>
    </Tooltip>
  );
}

/** Stable accent palette hashed from next-hop branch id. */
const HOP_ACCENT_PALETTE = [
  { border: "#1677ff", badge: "#1677ff", soft: "#e6f4ff", selectedBg: "rgba(22,119,255,0.12)", chip: "blue" },
  { border: "#13c2c2", badge: "#13c2c2", soft: "#e6fffb", selectedBg: "rgba(19,194,194,0.12)", chip: "cyan" },
  { border: "#722ed1", badge: "#722ed1", soft: "#f9f0ff", selectedBg: "rgba(114,46,209,0.12)", chip: "purple" },
  { border: "#eb2f96", badge: "#eb2f96", soft: "#fff0f6", selectedBg: "rgba(235,47,150,0.12)", chip: "magenta" },
  { border: "#fa8c16", badge: "#fa8c16", soft: "#fff7e6", selectedBg: "rgba(250,140,22,0.12)", chip: "orange" },
  { border: "#52c41a", badge: "#52c41a", soft: "#f6ffed", selectedBg: "rgba(82,196,26,0.12)", chip: "green" },
  { border: "#2f54eb", badge: "#2f54eb", soft: "#f0f5ff", selectedBg: "rgba(47,84,235,0.12)", chip: "geekblue" },
  { border: "#a0d911", badge: "#7cb305", soft: "#fcffe6", selectedBg: "rgba(160,217,17,0.14)", chip: "lime" },
];

function hopAccent(nextHopId) {
  const id = Math.abs(Number(nextHopId) || 0);
  return HOP_ACCENT_PALETTE[id % HOP_ACCENT_PALETTE.length];
}

const FINAL_CHIP_COLORS = [
  "purple", "geekblue", "cyan", "magenta", "orange", "green", "blue", "volcano", "gold", "lime",
];

function finalChipColor(key) {
  const s = String(key || "");
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return FINAL_CHIP_COLORS[h % FINAL_CHIP_COLORS.length];
}

function FinalBreakdownChips({ items, max = 6, size = "default" }) {
  const list = Array.isArray(items) ? items.filter((f) => f && f.name) : [];
  if (!list.length) return null;
  const shown = list.slice(0, max);
  const rest = list.slice(max);
  const tagStyle =
    size === "small"
      ? { margin: 0, fontSize: 11, lineHeight: "18px", padding: "0 6px" }
      : { margin: 0 };
  return (
    <Space size={4} wrap>
      {shown.map((f) => (
        <Tooltip key={f.key || f.name} title={`${f.name}: ${f.count} parcel${f.count === 1 ? "" : "s"}`}>
          <Tag color={finalChipColor(f.key || f.name)} style={tagStyle}>
            {f.name} <Text strong style={{ fontSize: size === "small" ? 11 : 12 }}>{f.count}</Text>
          </Tag>
        </Tooltip>
      ))}
      {rest.length > 0 ? (
        <Tooltip title={rest.map((f) => `${f.name} ${f.count}`).join(", ")}>
          <Tag style={tagStyle}>+{rest.length}</Tag>
        </Tooltip>
      ) : null}
    </Space>
  );
}

/**
 * Collapsible unmatched-parcels notice — softer when other hops already match.
 */
function UnmatchedParcelsAlert({ unmatched, hasMatchedHops, onAssignRoute }) {
  const [open, setOpen] = useState(false);
  const list = Array.isArray(unmatched) ? unmatched : [];
  if (!list.length) return null;

  const tracking = list
    .map((s) => s.tracking_number || (s.id != null ? `#${s.id}` : null))
    .filter(Boolean);
  const shown = tracking.slice(0, 12);
  const rest = tracking.length - shown.length;
  const alertType = hasMatchedHops ? "warning" : "error";
  const title = hasMatchedHops
    ? `${list.length} ready parcel${list.length === 1 ? "" : "s"} need a transfer route`
    : `${list.length} ready parcel${list.length === 1 ? "" : "s"} have no matching active route`;
  const reason = hasMatchedHops
    ? "These destinations/service types are not covered yet — assign a route directly or configure new routes in Admin → Transfer Routes."
    : "No active transfer route matches their destination and service type, so they cannot be bagged yet.";

  return (
    <Alert
      type={alertType}
      showIcon
      style={{ padding: "8px 12px", borderRadius: 8 }}
      message={
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, width: "100%", justifyContent: "space-between", alignItems: "center" }}>
          <Space size={8}>
            <Text strong style={{ fontSize: 13 }}>
              {title}
            </Text>
            {onAssignRoute && (
              <Button
                type="primary"
                size="small"
                icon={<CompassOutlined />}
                onClick={() => onAssignRoute(list)}
                style={{ backgroundColor: "#fa8c16", borderColor: "#fa8c16", fontWeight: 600 }}
              >
                Assign Route ({list.length})
              </Button>
            )}
          </Space>
          <Button
            type="link"
            size="small"
            style={{ padding: 0, height: "auto" }}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Hide details" : "Show details"}
          </Button>
        </div>
      }
      description={
        open ? (
          <Space direction="vertical" size={6} style={{ width: "100%", marginTop: 4 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {reason}
            </Text>
            {shown.length > 0 ? (
              <div>
                <Text type="secondary" style={{ fontSize: 11, marginRight: 6 }}>
                  Tracking:
                </Text>
                <Space size={4} wrap>
                  {shown.map((t) => (
                    <Tag key={t} style={{ margin: 0, fontFamily: "monospace", fontSize: 11 }}>
                      {t}
                    </Tag>
                  ))}
                  {rest > 0 ? <Tag style={{ margin: 0 }}>+{rest} more</Tag> : null}
                </Space>
              </div>
            ) : null}
            <Space size={10} style={{ marginTop: 4 }}>
              {onAssignRoute && (
                <Button
                  type="primary"
                  size="small"
                  icon={<CompassOutlined />}
                  onClick={() => onAssignRoute(list)}
                >
                  Assign Route
                </Button>
              )}
              <Link href="/admin/branch-transfer-routes">
                <Button size="small">
                  Configure Routes
                </Button>
              </Link>
            </Space>
          </Space>
        ) : (
          <div style={{ fontSize: 12, marginTop: 2, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              {hasMatchedHops ? "Other parcels already match a next hop. " : ""}
              Assign route directly or configure under{" "}
              <Link href="/admin/branch-transfer-routes">Transfer Routes</Link>.
            </span>
          </div>
        )
      }
    />
  );
}

/**
 * Master-detail next-hop bagging board:
 * left = all next hops, right = selected hop detail + shipment table.
 */
function NextHopMasterDetail({
  routes,
  shipments,
  selectedNextHopKey,
  onSelect,
  onDispatch,
  onAssignRoute,
  loading,
  dispatching,
  canDispatch,
  selectedRowKeys,
  onSelectionChange,
  openTrByHop = {},
  onAddToOpen,
  onManageOpen,
}) {
  const [hopSearch, setHopSearch] = useState("");
  const [listPage, setListPage] = useState(1);
  // Default: hide empty hops. Only seed catalog empties when user toggles show.
  const [showEmptyHops, setShowEmptyHops] = useState(false);

  const unroutedShipments = useMemo(
    () => (shipments || []).filter((s) => !Number(resolveShipmentNextHop(s, routes)?.id || 0)),
    [shipments, routes]
  );

  const baseGroups = useMemo(
    () => buildNextHopGroups(routes, shipments, { includeEmptyFromRoutes: showEmptyHops }),
    [routes, shipments, showEmptyHops]
  );

  const groups = useMemo(() => {
    if (!unroutedShipments.length) return baseGroups;
    const unroutedGroup = {
      key: "__unrouted__",
      fromId: null,
      fromName: null,
      nextHopId: 0,
      nextHopName: "Needs Route Assignment",
      serviceType: "unrouted",
      services: new Set(["unrouted"]),
      lastMileCount: 0,
      onwardCount: 0,
      routes: [],
      routeIds: new Set(),
      finalCounts: new Map(),
      count: unroutedShipments.length,
      shipmentIds: unroutedShipments.map((s) => s.id),
      isUnrouted: true,
    };
    return [unroutedGroup, ...baseGroups];
  }, [baseGroups, unroutedShipments]);

  const emptyHopCount = useMemo(() => {
    if (showEmptyHops) return 0;
    const all = buildNextHopGroups(routes, shipments, { includeEmptyFromRoutes: true });
    return all.filter((g) => !(g.count > 0)).length;
  }, [routes, shipments, showEmptyHops]);

  const filteredGroups = useMemo(() => {
    const q = hopSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => {
      const hay = [
        g.fromName,
        g.nextHopName,
        g.serviceType,
        ...(g.finalNames || []),
        ...(g.routeCodes || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [groups, hopSearch]);

  const LIST_PAGE_SIZE = 15;
  const useListPagination = filteredGroups.length > 20;
  const pageCount = Math.max(1, Math.ceil(filteredGroups.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(listPage, pageCount);
  const visibleGroups = useListPagination
    ? filteredGroups.slice((safeListPage - 1) * LIST_PAGE_SIZE, safeListPage * LIST_PAGE_SIZE)
    : filteredGroups;

  useEffect(() => {
    setListPage(1);
  }, [hopSearch]);

  const selected = useMemo(
    () => groups.find((g) => g.key === selectedNextHopKey) || null,
    [groups, selectedNextHopKey]
  );

  const detailShipments = useMemo(() => {
    if (!selected) return [];
    const idSet = new Set(selected.shipmentIds || []);
    return (shipments || []).filter((s) => idSet.has(s.id));
  }, [selected, shipments]);

  const selectedInHop = useMemo(
    () => detailShipments.filter((s) => (selectedRowKeys || []).includes(s.id)),
    [detailShipments, selectedRowKeys]
  );
  // Open (loaded, not dispatched) TR for this next hop, if any.
  const openTr = selected
    ? openTrByHop?.[selected.fromId ? `${selected.fromId}:${selected.nextHopId}` : selected.nextHopId] || null
    : null;
  const notOnOpenTr = useMemo(
    () => selectedInHop.filter((s) => !s.open_tr_number),
    [selectedInHop]
  );
  const trHeader = useMemo(
    () => (selected ? trHeadline(selected.nextHopName, splitByFinal(detailShipments, selected.nextHopId)) : ""),
    [selected, detailShipments]
  );

  const fromLabel = useMemo(() => {
    if (selected?.fromName) return selected.fromName;
    if (!detailShipments.length) return "This branch";
    const s = detailShipments[0];
    return (
      routeLabel(s.current_branch, s.current_sub_branch, null) ||
      routeLabel(s.origin_branch, s.origin_sub_branch, "Origin") ||
      "This branch"
    );
  }, [detailShipments, selected]);

  const detailColumns = useMemo(
    () => [
      {
        title: "Shipment",
        key: "shipment",
        width: 160,
        render: (_, s) => (
          <Space direction="vertical" size={2}>
            <Text strong style={{ fontSize: 12 }}>
              {s.tracking_number || `#${s.id}`}
            </Text>
            <Space size={4} wrap>
              <TransferStageTag shipment={s} />
              <ServiceTypeTag value={s.hop_meta?.service_type || s.service_type} />
              {s.parcel_type && (
                <Tag color={parcelTypeColor(s.parcel_type)} style={{ margin: 0, fontSize: 11 }}>
                  {String(s.parcel_type).replace(/_/g, " ")}
                </Tag>
              )}
              {parcelWeightKg(s) > 0 && (
                <Tag style={{ margin: 0, fontSize: 11 }}>{parcelWeightKg(s)} kg</Tag>
              )}
              {s.open_tr_number ? (
                <Tooltip title="Loaded on this open TR (not dispatched yet)">
                  <Tag color="blue" style={{ margin: 0 }}>On {s.open_tr_number}</Tag>
                </Tooltip>
              ) : null}
            </Space>
          </Space>
        ),
      },
      {
        title: "Merchant",
        key: "merchant",
        width: 160,
        ellipsis: true,
        render: (_, s) => (
          <Text ellipsis style={{ fontSize: 11 }} title={formatMerchantLabel(s.merchant || s)}>
            {formatMerchantLabel(s.merchant || s)}
          </Text>
        ),
      },
      {
        title: "Final destination",
        key: "final_dest",
        width: 160,
        ellipsis: true,
        render: (_, s) => {
          const dest = routeLabel(
            s.destination_branch,
            s.destination_sub_branch,
            s.hop_meta?.destination_name || "Final"
          );
          const destKey = String(
            s.destination_sub_branch_id || s.destination_branch_id || dest
          );
          return (
            <Tooltip title={dest}>
              <Tag
                color={finalChipColor(destKey)}
                style={{
                  margin: 0,
                  maxWidth: 150,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  fontSize: 11,
                }}
              >
                {dest}
              </Tag>
            </Tooltip>
          );
        },
      },      {
        title: "Hops",
        key: "hops",
        width: 300,
        render: (_, s) => <HopsTrail shipment={s} compact />,
      },
      {
        title: "Receiver",
        key: "receiver",
        width: 140,
        render: (_, s) => (
          <Space direction="vertical" size={0}>
            <Text style={{ fontSize: 12 }}>{s.receiver_name || "-"}</Text>
            <Text type="secondary" style={{ fontSize: 10 }}>
              {s.receiver_phone ? (
                <Space size={4}>
                  <PhoneOutlined />
                  {s.receiver_phone}
                </Space>
              ) : (
                "-"
              )}
            </Text>
          </Space>
        ),
      },
      {
        title: "Payment",
        key: "payment",
        width: 110,
        render: (_, s) =>
          ["pod", "cod", "to_pay"].includes(String(s.payment_type || "").toLowerCase()) ? (
            <Space direction="vertical" size={0}>
              <Tag color="volcano" style={{ margin: 0 }}>
                <DollarOutlined /> POD
              </Tag>
              <Text strong style={{ fontSize: 11 }}>
                {money(s.total_collectable_amount || s.pod_amount)}
              </Text>
            </Space>
          ) : (
            <Tag color="green" style={{ margin: 0 }}>
              Prepaid
            </Tag>
          ),
      },
    ],
    []
  );

  if (loading) {
    return <Card size="small" loading style={{ borderRadius: 8, minHeight: 320 }} />;
  }

  if (!groups.length) {
    const hasRoutes = (routes || []).some((r) => Number(r.next_hop_branch_id || 0) > 0);
    return (
      <Alert
        type={hasRoutes ? "info" : "warning"}
        showIcon
        style={{ borderRadius: 8, padding: "6px 10px" }}
        message={hasRoutes ? "No ready parcels to dispatch" : "No next-hop bags available"}
        description={
          hasRoutes ? (
            <Space direction="vertical" size={4}>
              <span>
                Outbound next hops appear here only when there are shipments ready to
                dispatch.
              </span>
              {!showEmptyHops ? (
                <Button type="link" size="small" onClick={() => setShowEmptyHops(true)} style={{ paddingInline: 0 }}>
                  Show empty hops (configured routes with zero bags)
                </Button>
              ) : null}
            </Space>
          ) : (
            <span>
              Configure active routes under{" "}
              <Link href="/admin/branch-transfer-routes">Transfer Routes</Link>.
            </span>
          )
        }
      />
    );
  }

  const selectGroup = (g) => {
    if (!g) {
      onSelect?.(null);
      return;
    }
    onSelect?.(selectedNextHopKey === g.key ? null : g);
  };

  return (
    <Row gutter={[10, 10]} style={{ minHeight: 420 }}>
      {/* Left: next-hop list (~38–42%) */}
      <Col xs={24} lg={9} xl={9} style={{ display: "flex", flexDirection: "column" }}>
        <Card
          size="small"
          title={
            <Space size={6}>
              <Text strong style={{ fontSize: 13 }}>
                Next hops
              </Text>
              <Badge
                count={groups.length}
                overflowCount={999}
                style={{ backgroundColor: "#1677ff" }}
                title={showEmptyHops ? "All next-hop destinations (incl. empty)" : "Next hops with ready parcels"}
              />
            </Space>
          }
          styles={{
            body: {
              padding: 8,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              maxHeight: 560,
              minHeight: 320,
            },
          }}
          style={{ borderRadius: 8, height: "100%" }}
        >
          <Input
            allowClear
            size="small"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            placeholder="Search next hop, final, route…"
            value={hopSearch}
            onChange={(e) => setHopSearch(e.target.value)}
          />
          {emptyHopCount > 0 && !showEmptyHops ? (
            <Button
              type="link"
              size="small"
              onClick={() => setShowEmptyHops(true)}
              style={{ paddingInline: 0, height: "auto", alignSelf: "flex-start" }}
            >
              Showing hops with ready parcels — show {emptyHopCount} empty
            </Button>
          ) : null}
          {showEmptyHops ? (
            <Button
              type="link"
              size="small"
              onClick={() => setShowEmptyHops(false)}
              style={{ paddingInline: 0, height: "auto", alignSelf: "flex-start" }}
            >
              Hide empty hops
            </Button>
          ) : null}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              paddingRight: 2,
            }}
            role="listbox"
            aria-label="Next hop destinations"
          >
            {visibleGroups.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No next hops match"
                style={{ margin: "24px 0" }}
              />
            ) : (
              visibleGroups.map((g) => {
                const isSelected = selectedNextHopKey === g.key;
                const accent = g.isUnrouted
                  ? { border: "#fa8c16", badge: "#fa8c16", selectedBg: "rgba(250,140,22,0.12)", chip: "orange" }
                  : hopAccent(g.nextHopId);
                return (
                  <div
                    key={g.key}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    onClick={() => selectGroup(g)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectGroup(g);
                      }
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-1px)";
                      e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.08)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "none";
                      e.currentTarget.style.boxShadow = isSelected
                        ? `0 0 0 1px ${accent.border}33`
                        : "none";
                    }}
                    style={{
                      cursor: "pointer",
                      borderRadius: 8,
                      border: `1px solid ${isSelected ? accent.border : "#f0f0f0"}`,
                      borderLeft: `4px solid ${accent.border}`,
                      background: isSelected ? accent.selectedBg : "#fff",
                      boxShadow: isSelected ? `0 0 0 1px ${accent.border}33` : "none",
                      padding: "8px 10px",
                      outline: "none",
                      transition: "border-color .15s, background .15s, box-shadow .15s, transform .15s",
                    }}
                  >
                    <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                      <div style={{ flex: "0 0 auto", textAlign: "center", minWidth: 36 }}>
                        <div
                          style={{
                            fontSize: 22,
                            fontWeight: 700,
                            lineHeight: 1.1,
                            color: accent.badge,
                          }}
                          title={g.isUnrouted ? "Parcels needing route assignment" : "Ready parcels to this next hop"}
                        >
                          {g.count}
                        </div>
                        <Text type="secondary" style={{ fontSize: 10 }}>
                          total
                        </Text>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Space size={4} wrap style={{ marginBottom: 4 }}>
                          {g.fromName ? (
                            <Text strong style={{ fontSize: 13 }}>{g.fromName}</Text>
                          ) : null}
                          <Text strong style={{ fontSize: 13, color: g.isUnrouted ? "#c2410c" : undefined }}>
                            {g.isUnrouted ? "⚠️ Needs Route" : `→ ${g.nextHopName}`}
                          </Text>
                          <Tag
                            color={accent.chip}
                            style={{ margin: 0, fontSize: 11, lineHeight: "18px", padding: "0 6px" }}
                          >
                            {g.isUnrouted ? "unrouted" : "next"}
                          </Tag>
                          {!g.isUnrouted && <ServiceTypeTag value={g.serviceType} />}
                        </Space>
                        {g.count > 0 ? (
                          <Text style={{ fontSize: 11, display: "block", marginBottom: 2 }}>
                            <Text type="success" style={{ fontSize: 11 }}>{g.lastMileCount} last mile</Text>
                            {g.onwardCount ? (
                              <Text type="secondary" style={{ fontSize: 11 }}> · {g.onwardCount} onward</Text>
                            ) : null}
                          </Text>
                        ) : null}
                        {(g.finalBreakdown || []).length > 0 ? (
                          <div style={{ marginBottom: 2 }}>
                            <FinalBreakdownChips items={g.finalBreakdown} max={4} size="small" />
                          </div>
                        ) : (
                          <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                            No ready parcels yet
                          </Text>
                        )}
                        {(g.routeCodes || []).length > 0 ? (
                          <Text
                            type="secondary"
                            style={{
                              fontSize: 10,
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              opacity: 0.75,
                            }}
                            title={(g.routeCodes || []).join(", ")}
                          >
                            {(g.routeCodes || []).slice(0, 3).join(" · ")}
                            {(g.routeCodes || []).length > 3
                              ? ` +${g.routeCodes.length - 3}`
                              : ""}
                          </Text>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {useListPagination ? (
            <div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
              <Pagination
                size="small"
                current={safeListPage}
                pageSize={LIST_PAGE_SIZE}
                total={filteredGroups.length}
                onChange={setListPage}
                showSizeChanger={false}
                showTotal={(t) => `${t} hops`}
              />
            </div>
          ) : null}
        </Card>
      </Col>

      {/* Right: detail (~58–62%) */}
      <Col xs={24} lg={15} xl={15} style={{ display: "flex", flexDirection: "column" }}>
        <Card
          size="small"
          styles={{
            body: {
              padding: 10,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              maxHeight: 560,
              minHeight: 320,
              overflow: "hidden",
            },
          }}
          style={{ borderRadius: 8, height: "100%" }}
        >
          {!selected ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Select a next hop on the left to build its TR"
              style={{ margin: "48px 0" }}
            />
          ) : (
            <>
              {(() => {
                if (selected.isUnrouted) {
                  return (
                    <div
                      style={{
                        padding: "10px 14px",
                        borderRadius: 8,
                        borderLeft: "4px solid #fa8c16",
                        background: "#fffaf0",
                        border: "1px solid #fed7aa",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <Space direction="vertical" size={2}>
                        <Space size={6} align="center">
                          <CompassOutlined style={{ color: "#fa8c16", fontSize: 16 }} />
                          <Text strong style={{ fontSize: 14, color: "#c2410c" }}>
                            {selected.count} Ready Parcel(s) Need Transfer Route
                          </Text>
                          <Badge count={selected.count} style={{ backgroundColor: "#fa8c16" }} />
                        </Space>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          No active transfer route currently resolves for these destinations. Assign a transfer route to enable dispatching.
                        </Text>
                      </Space>
                      {canDispatch && (
                        <Button
                          type="primary"
                          icon={<CompassOutlined />}
                          style={{ backgroundColor: "#fa8c16", borderColor: "#fa8c16", fontWeight: 600 }}
                          onClick={() => onAssignRoute?.(selectedInHop.length ? selectedInHop : detailShipments)}
                        >
                          Assign Route ({selectedInHop.length || selected.count})
                        </Button>
                      )}
                    </div>
                  );
                }

                const accent = hopAccent(selected.nextHopId);
                return (
              <Space
                wrap
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  borderRadius: 8,
                  borderLeft: `4px solid ${accent.border}`,
                  background: accent.soft,
                }}
                size={[8, 6]}
              >
                <Space direction="vertical" size={4} style={{ minWidth: 0, flex: 1 }}>
                  <Space size={6} wrap align="center">
                    <Text strong style={{ fontSize: 14 }}>
                      {fromLabel}
                    </Text>
                    <ArrowRightOutlined style={{ color: accent.badge }} />
                    <Text strong style={{ fontSize: 14, color: accent.badge }}>
                      {selected.nextHopName}
                    </Text>
                    <ServiceTypeTag value={selected.serviceType} />
                    <Badge
                      count={selected.count}
                      overflowCount={999}
                      style={{ backgroundColor: accent.badge }}
                      title="Total parcels to this next hop"
                    />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      total
                    </Text>
                  </Space>
                  <Text strong style={{ fontSize: 13 }}>{trHeader}</Text>
                  {(selected.finalBreakdown || []).length > 0 ? (
                    <div>
                      <Text type="secondary" style={{ fontSize: 11, marginRight: 6 }}>
                        By final:
                      </Text>
                      <FinalBreakdownChips items={selected.finalBreakdown} max={8} size="small" />
                    </div>
                  ) : null}
                  {(selected.routeCodes || []).length > 0 ? (
                    <Text type="secondary" style={{ fontSize: 11, opacity: 0.8 }}>
                      Routes: {(selected.routeCodes || []).slice(0, 5).join(" · ")}
                      {(selected.routeCodes || []).length > 5
                        ? ` +${selected.routeCodes.length - 5}`
                        : ""}
                    </Text>
                  ) : null}
                </Space>
                {canDispatch ? (
                  <Space direction="vertical" size={4} align="end">
                    {openTr ? (
                      <Space size={4} wrap style={{ justifyContent: "flex-end" }}>
                        <Tag color="blue" style={{ margin: 0 }}>
                          Open {openTr.transfer_number}: {openTr.loaded_count} loaded{openTr.auto_append ? " · auto-add on" : ""}
                        </Tag>
                        <Tooltip title={`Load the ticked parcels on ${openTr.transfer_number} without dispatching`}>
                          <Button
                            size="small"
                            icon={<PlusOutlined />}
                            disabled={!notOnOpenTr.length || dispatching}
                            onClick={() => onAddToOpen?.(selected, openTr, notOnOpenTr.map((s) => s.id))}
                          >
                            Add to {openTr.transfer_number} ({notOnOpenTr.length})
                          </Button>
                        </Tooltip>
                        <Button size="small" icon={<EditOutlined />} onClick={() => onManageOpen?.(openTr)}>
                          Edit TR
                        </Button>
                      </Space>
                    ) : null}
                    <Space size={6} wrap style={{ justifyContent: "flex-end" }}>
                      <Button
                        size="small"
                        icon={<CompassOutlined />}
                        disabled={!selectedInHop.length}
                        onClick={() => onAssignRoute?.(selectedInHop)}
                        title="Reassign or change route for selected parcels"
                      >
                        Change Route
                      </Button>
                      <Button
                        type="primary"
                        size="small"
                        icon={<SendOutlined />}
                        disabled={!selected.count || !selectedInHop.length || dispatching}
                        loading={dispatching}
                        onClick={() => onDispatch?.(selected)}
                        style={{ backgroundColor: accent.badge, borderColor: accent.badge }}
                      >
                        {openTr ? `Dispatch ${openTr.transfer_number} (${selectedInHop.length} + loaded)` : `Create TR (${selectedInHop.length})`}
                      </Button>
                    </Space>
                  </Space>
                ) : null}
              </Space>
                );
              })()}

              <div style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
                <Table
                  rowKey="id"
                  size="small"
                  loading={loading}
                  dataSource={detailShipments}
                  columns={detailColumns}
                  rowSelection={
                    canDispatch
                      ? {
                          selectedRowKeys: (selectedRowKeys || []).filter((id) =>
                            detailShipments.some((s) => s.id === id)
                          ),
                          onChange: (keys) => onSelectionChange?.(keys),
                          selections: [
                            Table.SELECTION_ALL,
                            Table.SELECTION_INVERT,
                            Table.SELECTION_NONE,
                          ],
                        }
                      : undefined
                  }
                  pagination={{
                    pageSize: 10,
                    showSizeChanger: true,
                    pageSizeOptions: ["10", "20"],
                    showTotal: (t) => `${t} shipment${t === 1 ? "" : "s"}`,
                    size: "small",
                  }}
                  scroll={{ x: 640 }}
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="No ready parcels for this next hop"
                      />
                    ),
                  }}
                />
              </div>
            </>
          )}
        </Card>
      </Col>
    </Row>
  );
}


/**
 * Group shipments by origin-destination route
 */
function groupShipmentsByRoute(shipments) {
  const groups = {};
  shipments.forEach(shipment => {
    const key = getRouteKey(shipment);
    if (!groups[key]) {
      groups[key] = {
        key,
        origin: routeLabel(shipment.origin_branch, shipment.origin_sub_branch, "Origin"),
        destination: routeLabel(shipment.destination_branch, shipment.destination_sub_branch, "Destination"),
        originId: shipment.origin_sub_branch_id || shipment.origin_branch_id,
        destinationId: shipment.destination_sub_branch_id || shipment.destination_branch_id,
        shipments: [],
        count: 0,
      };
    }
    groups[key].shipments.push(shipment);
    groups[key].count++;
  });
  return Object.values(groups);
}

const TRANSFER_STAGE_META = {
  ready_to_dispatch: { color: "orange", icon: <SendOutlined />, text: "Ready to Dispatch" },
  in_transit: { color: "processing", icon: <CarOutlined />, text: "In Transit" },
  received: { color: "cyan", icon: <InboxOutlined />, text: "Received at Destination" },
  out_for_delivery: { color: "geekblue", icon: <HomeOutlined />, text: "Out for Delivery" },
  delivered: { color: "success", icon: <CheckCircleOutlined />, text: "Delivered" },
  returning: { color: "warning", icon: <SwapOutlined />, text: "Returning" },
  cancelled: { color: "default", icon: null, text: "Cancelled" },
};

// Single source of truth for the transfer status chip. Uses the backend
// transfer_stage/transfer_stage_label so every tab shows the same wording.
function TransferStageTag({ shipment }) {
  const stage = shipment?.transfer_stage;
  const meta = TRANSFER_STAGE_META[stage];

  if (!meta) {
    const fallback = shipment?.transfer_stage_label || shipment?.status || "-";
    return <Tag>{String(fallback).replaceAll("_", " ")}</Tag>;
  }

  return (
    <Tag color={meta.color} icon={meta.icon}>
      {meta.text}
    </Tag>
  );
}

// One-line instruction shown at the top of each tab so the operation flow is
// obvious: dispatch -> in transit -> receive -> sorted for delivery -> done.
function TabGuide({ type, message: msg }) {
  return (
    <Alert
      type={type}
      showIcon
      message={msg}
      style={{ borderRadius: "8px 8px 0 0", padding: "6px 10px", fontSize: 12 }}
    />
  );
}

const statusText = (status) =>
  status ? String(status).replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "-";

const TRANSFER_EVENT_LABEL = {
  sorted_for_transfer: "Sorted for transfer",
  dispatched: "Dispatched",
  received: "Received",
  sorted_for_delivery: "Sorted for delivery",
  last_mile: "Last mile",
  delivered: "Delivered",
  delivery_failed: "Delivery failed",
  returning: "Returning",
};

// Current status of the parcel (as of now), with the branch it is at.
function CurrentStatusCell({ shipment }) {
  const info = shipment?.transfer_info || {};
  return (
    <Space direction="vertical" size={2}>
      <TransferStageTag shipment={shipment} />
      <Text type="secondary" style={{ fontSize: 11 }}>
        {info.current_status_label || statusText(shipment?.status)}
        {info.current_branch_name ? ` at ${info.current_branch_name}` : ""}
      </Text>
      <DataGapTag info={info} />
    </Space>
  );
}

function DataGapTag({ info }) {
  const gaps = info?.data_gaps || [];
  if (!gaps.length) return null;
  return (
    <Tooltip title={gaps.join(" ")}>
      <Tag color="warning" style={{ margin: 0, fontSize: 11 }}>Data note</Tag>
    </Tooltip>
  );
}

// "Sent" (dispatch from the selected branch) or "Received" (arrival at it).
function TransferLegCell({ leg, kind, fallbackAt }) {
  if (!leg && !fallbackAt) {
    return <Text type="secondary" style={{ fontSize: 12 }}>Not recorded</Text>;
  }
  const at = leg?.at || fallbackAt;
  const other = kind === "sent" ? leg?.to_branch_name : leg?.from_branch_name;
  return (
    <Space direction="vertical" size={0}>
      <Text style={{ fontSize: 13 }}>{formatDate(at)}</Text>
      {other ? (
        <Text type="secondary" style={{ fontSize: 11 }}>
          {kind === "sent" ? `To ${other}` : `From ${other}`}
        </Text>
      ) : null}
      <Text type="secondary" style={{ fontSize: 11 }}>
        {leg?.by ? `By ${leg.by}` : "User not recorded"}
        {leg?.manifest_number ? ` | ${leg.manifest_number}` : ""}
      </Text>
    </Space>
  );
}

// The selected branch's own transfer events for this parcel.
function BranchEventsCell({ shipment }) {
  const events = (shipment?.branch_events?.length ? shipment.branch_events : shipment?.timeline) || [];
  if (!events.length) {
    return <Text type="secondary" style={{ fontSize: 12 }}>No transfer events recorded</Text>;
  }
  return (
    <Space direction="vertical" size={0}>
      {events.slice(-5).map((e, i) => {
        const where = e.type === "dispatched" && e.from_branch_name
          ? `${e.from_branch_name} -> ${e.to_branch_name || "?"}`
          : e.branch_name;
        return (
          <Text key={`${e.status}-${e.at}-${i}`} style={{ fontSize: 12 }}>
            <Text strong style={{ fontSize: 12 }}>{TRANSFER_EVENT_LABEL[e.type] || statusText(e.status)}</Text>
            {where ? ` ${where}` : ""}
            <Text type="secondary" style={{ fontSize: 11 }}>
              {` | ${formatDate(e.at)}${e.by ? ` | ${e.by}` : ""}`}
            </Text>
          </Text>
        );
      })}
    </Space>
  );
}

function TransferInfoSummary({ info }) {
  const roleText = { origin: "Origin branch", destination: "Destination branch", transit: "Transit hub" };
  return (
    <Card size="small" style={{ marginBottom: 16 }}>
      <Space direction="vertical" size={4} style={{ width: "100%" }}>
        {info.branch_name ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {info.branch_name}{info.role ? ` (${roleText[info.role] || info.role})` : ""}
          </Text>
        ) : null}
        {info.sent ? (
          <Text style={{ fontSize: 12 }}>
            <Text strong style={{ fontSize: 12 }}>Sent</Text>
            {` from ${info.sent.branch_name || "-"}${info.sent.to_branch_name ? ` to ${info.sent.to_branch_name}` : ""} | ${formatDate(info.sent.at)}${info.sent.by ? ` | by ${info.sent.by}` : ""}${info.sent.manifest_number ? ` | ${info.sent.manifest_number}` : ""}`}
          </Text>
        ) : null}
        {info.received ? (
          <Text style={{ fontSize: 12 }}>
            <Text strong style={{ fontSize: 12 }}>Received</Text>
            {` at ${info.received.branch_name || "-"} | ${formatDate(info.received.at)}${info.received.by ? ` | by ${info.received.by}` : ""}`}
          </Text>
        ) : null}
        <Text style={{ fontSize: 12 }}>
          <Text strong style={{ fontSize: 12 }}>Now</Text>
          {` ${info.current_status_label || statusText(info.current_status)}${info.current_branch_name ? ` at ${info.current_branch_name}` : ""}`}
        </Text>
        {(info.data_gaps || []).map((g) => (
          <Alert key={g} type="warning" showIcon message={g} style={{ padding: "2px 8px", fontSize: 12 }} />
        ))}
      </Space>
    </Card>
  );
}

function TimelineModal({ open, shipment, onClose }) {
  if (!shipment) return null;

  const timeline = shipment.timeline || [];

  const getTimelineIcon = (status) => {
    const icons = {
      sorted_for_transfer: <SendOutlined style={{ color: "#fa8c16" }} />,
      in_transit: <CarOutlined style={{ color: "#1677ff" }} />,
      dispatched_to_destination_branch: <CarOutlined style={{ color: "#1677ff" }} />,
      received_at_transit_hub: <InboxOutlined style={{ color: "#13c2c2" }} />,
      received_at_destination_branch: <InboxOutlined style={{ color: "#13c2c2" }} />,
      received_at_destination_sub_branch: <InboxOutlined style={{ color: "#13c2c2" }} />,
      sorted_for_delivery: <HomeOutlined style={{ color: "#722ed1" }} />,
      assigned_to_rider: <HomeOutlined style={{ color: "#2f54eb" }} />,
      out_for_delivery: <CarOutlined style={{ color: "#2f54eb" }} />,
      delivered: <CheckCircleOutlined style={{ color: "#52c41a" }} />,
    };
    return icons[status] || <ClockCircleOutlined />;
  };

  const getTimelineColor = (status) => {
    const colors = {
      sorted_for_transfer: "orange",
      in_transit: "blue",
      dispatched_to_destination_branch: "blue",
      received_at_transit_hub: "cyan",
      received_at_destination_branch: "cyan",
      received_at_destination_sub_branch: "cyan",
      sorted_for_delivery: "purple",
      assigned_to_rider: "geekblue",
      out_for_delivery: "geekblue",
      delivered: "green",
      delivery_failed: "red",
    };
    return colors[status] || "gray";
  };

  return (
    <Modal
      open={open}
      title={
        <Space>
          <SwapOutlined />
          Transfer Timeline - {shipment.tracking_number || `#${shipment.id}`}
        </Space>
      }
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>Close</Button>,
      ]}
      width={700}
    >
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <Card size="small" style={{ marginBottom: 16 }}>
            <Space size={24}>
              <div>
                <Text type="secondary">Origin</Text>
                <br />
                <Text strong>
                  {shipment.transfer_summary?.origin
                    || shipment.hop_meta?.origin_name
                    || shipment.origin_branch?.name
                    || shipment.originBranch?.name
                    || "Unknown"}
                </Text>
              </div>
              <ArrowRightOutlined style={{ fontSize: 20, color: "#bfbfbf" }} />
              <div>
                <Text type="secondary">Destination</Text>
                <br />
                <Text strong>
                  {shipment.transfer_summary?.destination
                    || shipment.hop_meta?.destination_name
                    || shipment.destination_branch?.name
                    || shipment.destinationBranch?.name
                    || "Unknown"}
                </Text>
              </div>
              {(shipment.hop_meta?.next_hop_name || shipment.transfer_summary?.next_hop) ? (
                <>
                  <ArrowRightOutlined style={{ fontSize: 20, color: "#bfbfbf" }} />
                  <div>
                    <Text type="secondary">Next hop</Text>
                    <br />
                    <Text strong>
                      {shipment.hop_meta?.next_hop_name || shipment.transfer_summary?.next_hop}
                    </Text>
                  </div>
                </>
              ) : null}
            </Space>
            {(shipment.hop_meta?.path_text || shipment.transfer_summary?.path_text || shipment.hop_meta?.in_transit_label) ? (
              <div style={{ marginTop: 12 }}>
                {shipment.hop_meta?.path_text || shipment.transfer_summary?.path_text ? (
                  <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                    Path: {shipment.hop_meta?.path_text || shipment.transfer_summary?.path_text}
                  </Text>
                ) : null}
                {shipment.hop_meta?.in_transit_label ? (
                  <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                    {shipment.hop_meta.in_transit_label}
                  </Text>
                ) : null}
                {shipment.hop_meta?.route_code ? (
                  <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                    Route {shipment.hop_meta.route_code}
                    {shipment.hop_meta.route_name ? ` · ${shipment.hop_meta.route_name}` : ""}
                  </Text>
                ) : null}
              </div>
            ) : null}
          </Card>
          {shipment.transfer_info ? <TransferInfoSummary info={shipment.transfer_info} /> : null}
        </Col>
        <Col span={24}>
          {timeline.length > 0 ? (
            <Timeline
              mode="left"
              items={timeline.map((event, index) => ({
                key: index,
                color: getTimelineColor(event.status),
                dot: getTimelineIcon(event.status),
                children: (
                  <div>
                    <Text strong>{event.description || statusText(event.status)}</Text>
                    {(event.next_hop || event.path_text || event.branch_name || event.to_branch_name) ? (
                      <>
                        <br />
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {[
                            event.from_branch_name && event.to_branch_name
                              ? `${event.from_branch_name} -> ${event.to_branch_name}`
                              : event.branch_name,
                            event.manifest_number ? `TR ${event.manifest_number}` : null,
                            event.next_hop ? `Next: ${event.next_hop}` : null,
                            event.path_text,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </>
                    ) : null}
                    <br />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {formatDate(event.at)}
                      {event.by ? ` | by ${event.by}` : ""}
                    </Text>
                  </div>
                ),
              }))}
            />
          ) : (
            <Empty description="No timeline events found" />
          )}
        </Col>
      </Row>
    </Modal>
  );
}

/**
 * Grouped Outbound View - Shows shipments grouped by origin-destination route
 * with expandable sections for each route group
 */
function GroupedOutboundView({ rows, selectedRowKeys, onSelectionChange, loading, pagination, onDispatchGroup, onAssignRoute }) {
  // Group by route using the _routeGroup attached by the backend
  const groups = useMemo(() => {
    const routeGroups = {};
    rows.forEach((shipment) => {
      const route = shipment._routeGroup || {
        id: null,
        route_code: "UNMATCHED",
        route_name: "No configured route",
        is_configured: false,
        path_text: "Create a transfer route for this destination / service",
        destination_branch_id: shipment.destination_branch_id,
        service_type: shipment.service_type,
      };

      const routeKey =
        route.id ||
        route.route_id ||
        `fallback-${shipment.destination_sub_branch_id || shipment.destination_branch_id || shipment.id}`;
      if (!routeGroups[routeKey]) {
        routeGroups[routeKey] = {
          key: String(routeKey),
          route,
          origin: routeLabel(
            route.origin_branch || shipment.origin_branch,
            route.origin_sub_branch || shipment.origin_sub_branch,
            "Origin"
          ),
          destination: routeLabel(
            route.destination_branch || shipment.destination_branch,
            route.destination_sub_branch || shipment.destination_sub_branch,
            "Destination"
          ),
          transitBranches: route.transit_branches || [],
          pathText: route.path_text,
          shipments: [],
          count: 0,
        };
      }
      routeGroups[routeKey].shipments.push(shipment);
      routeGroups[routeKey].count++;
    });
    return Object.values(routeGroups);
  }, [rows]);
  
  // Flatten selected keys for the parent component
  const handleGroupSelectionChange = (groupKey, selectedKeys) => {
    const newSelected = new Set(selectedRowKeys);
    selectedKeys.forEach(key => newSelected.add(key));
    // Remove keys from other groups that are not in this group's selection
    groups.forEach(g => {
      if (g.key !== groupKey) {
        g.shipments.forEach(s => newSelected.delete(s.id));
      }
    });
    onSelectionChange(Array.from(newSelected));
  };

  const handleDispatchGroup = (group) => {
    if (onDispatchGroup) {
      onDispatchGroup(group);
    }
  };

  return (
    <div style={{ padding: 8 }}>
      {groups.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing to dispatch. Ready parcels appear here after Sort for Transfer." />
      ) : (
        <Collapse
          activeKey={groups.map(g => g.key)}
          bordered={false}
          ghost
        >
          {groups.map((group, index) => (
            <Panel
              key={group.key}
              header={
                <Space size={12} style={{ width: "100%", justifyContent: "space-between" }}>
                  <Space>
                    <OrderedListOutlined />
                    <Text strong>{group.origin}</Text>
                    {group.transitBranches.length > 0 ? (
                      <>
                        <ArrowRightOutlined style={{ color: "#bfbfbf", fontSize: 16 }} />
                        {group.transitBranches.map((tb, i) => (
                          <Space key={i} size={4}>
                            <Text strong style={{ color: "#fa8c16" }}>{tb.name}</Text>
                            {i < group.transitBranches.length - 1 && <ArrowRightOutlined style={{ color: "#bfbfbf", fontSize: 16 }} />}
                          </Space>
                        ))}
                        <ArrowRightOutlined style={{ color: "#bfbfbf", fontSize: 16 }} />
                      </>
                    ) : (
                      <ArrowRightOutlined style={{ color: "#bfbfbf", fontSize: 16 }} />
                    )}
                    <Text strong style={{ color: "#1677ff" }}>{group.destination}</Text>
                  </Space>
                  <Space size={8}>
                    <Badge count={group.count} color="blue" />
                    <Tag color="green">{group.route?.service_type?.toUpperCase() || "STANDARD"}</Tag>
                    {group.pathText && (
                      <Tooltip title={group.pathText}>
                        <Tag color="orange"><GlobalOutlined /> {group.pathText.substring(0, 40)}...</Tag>
                      </Tooltip>
                    )}
                    <Tag color="purple">Route: {group.route?.route_code || group.route?.route_name || 'Auto'}</Tag>
                  </Space>
                </Space>
              }
              showArrow={false}
            >
              <div style={{ padding: "8px 0" }}>
                <Space style={{ marginBottom: 8, justifyContent: "space-between" }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {group.count} shipment{group.count !== 1 ? 's' : ''} • {group.route?.transfer_count || 1} hop{group.route?.transfer_count > 1 ? 's' : ''}
                    {group.transitBranches.length > 0 && ` • Transit: ${group.transitBranches.map(t => t.name).join(' → ')}`}
                  </Text>
                  <Space>
                    {group.route?.id ? (
                      <Button
                        type="primary"
                        size="small"
                        icon={<SendOutlined />}
                        onClick={() => handleDispatchGroup(group)}
                        disabled={loading}
                      >
                        Dispatch Group
                      </Button>
                    ) : (
                      <Button
                        type="primary"
                        size="small"
                        icon={<CompassOutlined />}
                        style={{ backgroundColor: "#fa8c16", borderColor: "#fa8c16" }}
                        onClick={() => onAssignRoute?.(group.shipments)}
                        disabled={loading}
                      >
                        Assign Route ({group.count})
                      </Button>
                    )}
                  </Space>
                </Space>
                <Table
                  rowKey="id"
                  size="small"
                  rowSelection={{
                    selectedRowKeys: selectedRowKeys.filter(key => 
                      group.shipments.some(s => s.id === key)
                    ),
                    onChange: (keys) => handleGroupSelectionChange(group.key, keys),
                    columnWidth: "40px",
                  }}
                  columns={[
                    {
                      title: "Shipment",
                      key: "shipment",
                      render: (_, s) => (
                        <Space direction="vertical" size={2}>
                          <Text strong style={{ fontSize: 12 }}>{s.tracking_number || `#${s.id}`}</Text>
                          <Space size={4} wrap>
                            <TransferStageTag shipment={s} />
                            <ServiceTypeTag value={s.hop_meta?.service_type || s.service_type} />
                          </Space>
                        </Space>
                      ),
                    },
                    {
                      title: "Receiver",
                      key: "receiver",
                      render: (_, s) => (
                        <Space direction="vertical" size={0}>
                          <Text style={{ fontSize: 12 }}>{s.receiver_name || "-"}</Text>
                          <Text type="secondary" style={{ fontSize: 10 }}>
                            {s.receiver_phone ? <Space size={4}><PhoneOutlined />{s.receiver_phone}</Space> : "-"}
                          </Text>
                        </Space>
                      ),
                    },
                    {
                      title: "Payment",
                      key: "payment",
                      render: (_, s) =>
                        ["pod", "cod", "to_pay"].includes(String(s.payment_type || "").toLowerCase()) ? (
                          <Space direction="vertical" size={0}>
                            <Tag color="volcano" style={{ margin: 0 }}><DollarOutlined /> POD</Tag>
                            <Text strong style={{ fontSize: 11 }}>{money(s.total_collectable_amount || s.pod_amount)}</Text>
                          </Space>
                        ) : (
                          <Tag color="green" style={{ margin: 0 }}>Prepaid</Tag>
                        ),
                    },
                    {
                      title: "Hops",
                      key: "next_hop",
                      render: (_, s) => <HopsTrail shipment={s} compact />,
                    },
                  ]}
                  dataSource={group.shipments}
                  scroll={{ x: 800 }}
                  locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No shipments in this group" /> }}
                  pagination={false}
                />
              </div>
            </Panel>
          ))}
        </Collapse>
      )}
      {/* Pagination at bottom */}
      <div style={{ marginTop: 16, display: "flex", justifyContent: "center" }}>
        <Pagination
          current={pagination.current}
          pageSize={pagination.pageSize}
          total={pagination.total}
          showSizeChanger={true}
          showTotal={(t) => `${t} shipment${t === 1 ? "" : "s"}`}
          onChange={(p, ps) => pagination.onChange(p, ps)}
        />
      </div>
    </div>
  );
}

/** "2 TRs", "1 parcel": badge counts always carry their unit. */
function countLabel(n, unit) {
  const v = Number(n || 0);
  return `${v} ${unit}${v === 1 ? "" : "s"}`;
}

const DIRECTION_META = {
  out: { color: "blue", label: "Out", tip: "This branch sent the parcel on a TR" },
  in: { color: "green", label: "In", tip: "This branch received the parcel on a TR" },
  in_out: { color: "purple", label: "In + Out", tip: "Received here and sent on (transit hub)" },
  out_pending: { color: "orange", label: "Out (to send)", tip: "Waiting here to be sent on a TR" },
};

function DirectionTag({ direction }) {
  const m = DIRECTION_META[direction];
  if (!m) return <Text type="secondary">-</Text>;
  return (
    <Tooltip title={m.tip}>
      <Tag color={m.color} style={{ margin: 0 }}>{m.label}</Tag>
    </Tooltip>
  );
}

export default function TransfersPage() {
  const { can, isSuperAdmin, roles } = usePermissions();
  // HQ (super admin / main admin / admin) sees every branch's transfers.
  const isHq = !!isSuperAdmin || (roles || []).includes("main_admin");

  // Tab management - New structure: Transfer Ins / Transfer Outs / History with sub-tabs
  const [activeParentTab, setActiveParentTab] = useState("transferOut"); // "transferIn", "transferOut", "history"
  const [activeSubTab, setActiveSubTab] = useState("process"); // "process", "received", "completed"
  
  // Map parent tab + sub tab to the actual data tab
  const getActiveTab = useCallback(() => {
    switch (activeParentTab) {
      case "transferIn":
        return activeSubTab === "received" ? "received" : "inbound";
      case "transferOut":
        if (activeSubTab === "completed") return "completed";
        if (activeSubTab === "in_transit") return "outbound_in_transit";
        return "outbound";
      case "history":
        return "history";
      default:
        return "outbound";
    }
  }, [activeParentTab, activeSubTab]);
  
  const activeTab = getActiveTab();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [serviceTypeFilter, setServiceTypeFilter] = useState("all");

  // Data states
  const [stats, setStats] = useState({
    outbound: 0,
    sent: 0,
    in_transit: 0,
    outbound_in_transit_trs: 0,
    received: 0,
    completed: 0,
    total_value: 0,
    pod_amount: 0,
  });
  const [outboundRows, setOutboundRows] = useState([]);
  const [sentRows, setSentRows] = useState([]);
  const [historyDirection, setHistoryDirection] = useState("all");
  const [inboundRows, setInboundRows] = useState([]);
  const [receivedRows, setReceivedRows] = useState([]);
  const [completedRows, setCompletedRows] = useState([]);
  const [historyRows, setHistoryRows] = useState([]);

  // Loading states
  const [loading, setLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receivingId, setReceivingId] = useState(null);

  // Selection states
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  // TR dispatch dialog: vehicle, rider / driver, trip cost (split per parcel).
  const [dispatchDlg, setDispatchDlg] = useState({ open: false, shipments: [] });
  const dispatchResolver = useRef(null);
  const askDispatch = useCallback((cfg) => {
    setDispatchDlg({ open: true, allowHold: true, transferNumber: null, ...cfg });
    return new Promise((resolve) => {
      dispatchResolver.current = resolve;
    });
  }, []);
  const closeDispatch = useCallback((value) => {
    setDispatchDlg((d) => ({ ...d, open: false }));
    const r = dispatchResolver.current;
    dispatchResolver.current = null;
    if (r) r(value);
  }, []);

  // TR lists reload trigger
  // Open TR per next hop (from Outbound) + the open-TR editor.
  const [openTrByHop, setOpenTrByHop] = useState({});
  const [trManager, setTrManager] = useState({ open: false, id: null });
  const [assignRouteModal, setAssignRouteModal] = useState({ open: false, shipments: [] });
  const [trReloadKey, setTrReloadKey] = useState(0);
  const [inboundView, setInboundView] = useState("tr");
  const [sentView, setSentView] = useState("tr");
  const [historyView, setHistoryView] = useState("tr");
  const [receivedView, setReceivedView] = useState("tr");
  const [completedView, setCompletedView] = useState("tr");
  const [deepLinkTr, setDeepLinkTr] = useState(null);

  // Deep link: /admin/transfers?tab=inbound&tr=<id> opens that TR's check-in.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get("tab");
    const tr = Number(sp.get("tr") || 0);
    const OLD_TABS = ["outbound", "sent", "inbound", "received", "completed", "history", "in_transit", "outbound_in_transit"];
    let last = null;
    try {
      last = window.sessionStorage.getItem("transfers:last-tab");
    } catch {
      last = null;
    }
    
    // Map old tab names to new parent/sub-tab structure
    if (tab && OLD_TABS.includes(tab)) {
      switch (tab) {
        case "outbound":
          setActiveParentTab("transferOut");
          setActiveSubTab("process");
          break;
        case "sent":
          setActiveParentTab("transferOut");
          setActiveSubTab("completed");
          break;
        case "inbound":
          setActiveParentTab("transferIn");
          setActiveSubTab("process");
          break;
        case "received":
          setActiveParentTab("transferIn");
          setActiveSubTab("received");
          break;
        case "completed":
          setActiveParentTab("transferOut");
          setActiveSubTab("completed");
          break;
        case "history":
          setActiveParentTab("history");
          setActiveSubTab("process"); // default sub-tab for history
          break;
        case "in_transit":
        case "outbound_in_transit":
          setActiveParentTab("transferOut");
          setActiveSubTab("in_transit");
          break;
      }
    } else if (last && OLD_TABS.includes(last)) {
      // Fallback to last tab
      switch (last) {
        case "outbound":
          setActiveParentTab("transferOut");
          setActiveSubTab("process");
          break;
        case "sent":
          setActiveParentTab("transferOut");
          setActiveSubTab("completed");
          break;
        case "inbound":
          setActiveParentTab("transferIn");
          setActiveSubTab("process");
          break;
        case "received":
          setActiveParentTab("transferIn");
          setActiveSubTab("received");
          break;
        case "completed":
          setActiveParentTab("transferOut");
          setActiveSubTab("completed");
          break;
        case "history":
          setActiveParentTab("history");
          setActiveSubTab("process");
          break;
      }
    }
    // The TR board of that tab selects the TR (receive flow opens in its detail).
    if (tr > 0) setDeepLinkTr(tr);
  }, []);

  // Remember the last tab (each TR board remembers its own selection).
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const lastTab = getActiveTab();
      window.sessionStorage.setItem("transfers:last-tab", lastTab);
    } catch {
      // storage unavailable
    }
  }, [activeParentTab, activeSubTab]);

  // Configured transfer route selection (required for outbound dispatch)
  const [availableRoutes, setAvailableRoutes] = useState([]);
  const [routesLoading, setRoutesLoading] = useState(false);
  const [selectedTransferRouteId, setSelectedTransferRouteId] = useState(null);

  // Pagination
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });

  // Timeline modal state
  const [timelineModal, setTimelineModal] = useState({ open: false, shipment: null });

  // View mode for outbound tab (next_hop | grouped/route | flat)
  const [viewMode, setViewMode] = useState("next_hop");
  const [selectedNextHopKey, setSelectedNextHopKey] = useState(null);
  const [selectedNextHop, setSelectedNextHop] = useState(null);

  // Selected branch ID for admin users to override branch scope
  const [selectedBranchId, setSelectedBranchId] = useState(null);

  // Branches list for admin branch selector
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  // HQ on "All branches" is view-only; picking a branch lets HQ act as that branch.
  const hqAll = isHq && !selectedBranchId;
  const scopeName = selectedBranchId
    ? branches.find((b) => Number(b.id) === Number(selectedBranchId))?.name || `Branch #${selectedBranchId}`
    : "All branches";

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  // Load stats
  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const statsData = await getTransferStats(selectedBranchId);
      setStats(statsData);
    } catch (e) {
      message.error("Failed to load transfer statistics");
    } finally {
      setStatsLoading(false);
    }
  }, [selectedBranchId]);

  // Load configured transfer routes for this branch
  const loadAvailableRoutes = useCallback(async () => {
    setRoutesLoading(true);
    try {
      const params = {};
      if (serviceTypeFilter && serviceTypeFilter !== "all") {
        params.service_type = serviceTypeFilter;
      }
      if (selectedBranchId) {
        params.branch_id = selectedBranchId;
      }
      const res = await getAvailableTransferRoutes(params);
      // Branch-scoped API returns flat route cards. Admin (no branch_id) may
      // return origin groups { origin_branch_id, routes: [...] } — flatten.
      const raw = Array.isArray(res.routes) ? res.routes : [];
      const routes = raw.some((r) => Array.isArray(r?.routes))
        ? raw.flatMap((g) => (Array.isArray(g.routes) ? g.routes : []))
        : raw;
      setAvailableRoutes(routes);
      setSelectedTransferRouteId((prev) => {
        if (prev && routes.some((r) => Number(r.route_id || r.id) === Number(prev))) {
          return prev;
        }
        return null;
      });
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load transfer routes");
      setAvailableRoutes([]);
    } finally {
      setRoutesLoading(false);
    }
  }, [serviceTypeFilter, selectedBranchId]);

  // Computed: Filter routes that match selected shipments
  const filteredRoutesForSelection = useMemo(() => {
    if (!selectedRowKeys.length) return availableRoutes;
    const selectedShipments = outboundRows.filter((s) => selectedRowKeys.includes(s.id));
    if (!selectedShipments.length) return availableRoutes;
    return filterRoutesForShipments(availableRoutes, selectedShipments);
  }, [availableRoutes, selectedRowKeys, outboundRows]);

  const routesForCards = useMemo(() => {
    return selectedRowKeys.length ? filteredRoutesForSelection : availableRoutes;
  }, [selectedRowKeys, filteredRoutesForSelection, availableRoutes]);

  // Unmatched = no resolved next hop (same rule as next-hop groups).
  // Do NOT use shipmentMatchesRoute alone: hop_meta.next_hop can place a
  // parcel in a Ready-to-Dispatch hop while availableRoutes shape/keys fail
  // a dest-only compare (false "no matching active route" double-count).
  const unmatchedOutbound = useMemo(() => {
    return outboundRows.filter((s) => {
      const hop = resolveShipmentNextHop(s, availableRoutes);
      return !Number(hop?.id || 0);
    });
  }, [outboundRows, availableRoutes]);

  // When a route card is selected, show only parcels that match that route.
  // Card badge counts always use full outboundRows (see RoutePickerCards).
  const displayedOutbound = useMemo(() => {
    let rows = outboundRows;
    if (selectedTransferRouteId) {
      const route = availableRoutes.find(
        (r) => Number(r.route_id ?? r.id) === Number(selectedTransferRouteId)
      );
      if (route) rows = rows.filter((s) => shipmentMatchesRoute(s, route));
    }
    if (selectedNextHop && viewMode === "next_hop") {
      rows = rows.filter((s) => {
        const hop = resolveShipmentNextHop(s, availableRoutes);
        if (selectedNextHop.isUnrouted) {
          return !Number(hop?.id || 0);
        }
        return (
          Number(hop.id) === Number(selectedNextHop.nextHopId) &&
          (!selectedNextHop.fromId || Number(hop.fromId) === Number(selectedNextHop.fromId))
        );
      });
    }
    return rows;
  }, [outboundRows, availableRoutes, selectedTransferRouteId, selectedNextHop, viewMode]);

  // Auto-select first next-hop with shipments when none selected (ops speed).
  // Also refresh the selected hop object after outbound reload.
  useEffect(() => {
    // Only apply to Transfer Outs -> Process tab
    if (viewMode !== "next_hop" || activeParentTab !== "transferOut" || activeSubTab !== "process") return;
    // Shipment-driven groups only (no empty catalog seeds) so tab switches
    // cannot reselect / re-show empty hops.
    const baseGroups = buildNextHopGroups(availableRoutes, outboundRows);
    const unrouted = (outboundRows || []).filter(
      (s) => !Number(resolveShipmentNextHop(s, availableRoutes)?.id || 0)
    );
    const groups = unrouted.length
      ? [
          {
            key: "__unrouted__",
            fromId: null,
            fromName: null,
            nextHopId: 0,
            nextHopName: "Needs Route Assignment",
            serviceType: "unrouted",
            services: new Set(["unrouted"]),
            lastMileCount: 0,
            onwardCount: 0,
            routes: [],
            routeIds: new Set(),
            finalCounts: new Map(),
            count: unrouted.length,
            shipmentIds: unrouted.map((s) => s.id),
            isUnrouted: true,
          },
          ...baseGroups,
        ]
      : baseGroups;

    if (!groups.length) {
      if (selectedNextHopKey) {
        setSelectedNextHopKey(null);
        setSelectedNextHop(null);
      }
      return;
    }
    if (selectedNextHopKey) {
      const match = groups.find((g) => g.key === selectedNextHopKey && g.count > 0);
      if (match) {
        setSelectedNextHop(match);
        setSelectedRowKeys((prev) => {
          const ids = new Set(match.shipmentIds || []);
          // Preserve user checkbox edits; only drop ids that left this hop.
          return (prev || []).filter((id) => ids.has(id));
        });
        return;
      }
      // Previous selection gone or emptied — fall through to auto-pick
    }
    if (!outboundRows.length) return;
    const first = groups.find((g) => g.count > 0);
    if (!first) return;
    setSelectedNextHopKey(first.key);
    setSelectedNextHop(first);
    setSelectedRowKeys(first.shipmentIds || []);
  }, [outboundRows, availableRoutes, viewMode, activeParentTab, activeSubTab, selectedNextHopKey]);

  // Load outbound (optionally filtered by selected transfer route)
  const silentRefreshRef = useRef(false);
  const outboundLoadingRef = useRef(false);
  const loadOutbound = useCallback(async (page = 1, pageSize = 20) => {
    if (outboundLoadingRef.current) return;
    outboundLoadingRef.current = true;
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const baseParams = {
        page,
        per_page: pageSize,
        direction: "outbound",
        search: debouncedSearch || undefined,
      };
      if (selectedBranchId) {
        baseParams.branch_id = selectedBranchId;
      }
      if (serviceTypeFilter && serviceTypeFilter !== "all") {
        baseParams.service_type = serviceTypeFilter;
      }

      const flattenGrouped = (res) => {
        const allShipments = [];
        (res.routes || []).forEach((routeGroup) => {
          (routeGroup.shipments || []).forEach((shipment) => {
            allShipments.push({
              ...shipment,
              _routeGroup: routeGroup.route,
            });
          });
        });
        // Keep unmatched ready parcels visible with a clear CTA group.
        (res.unmatched || []).forEach((shipment) => {
          allShipments.push({
            ...shipment,
            _routeGroup: {
              id: null,
              route_id: null,
              route_code: "UNMATCHED",
              route_name: "No configured route",
              is_configured: false,
              destination_branch_id:
                shipment.destination_sub_branch_id || shipment.destination_branch_id,
              service_type: shipment.service_type || "standard",
              path_text: "Configure a transfer route for this destination",
            },
          });
        });
        return allShipments;
      };

      let allShipments = [];
      let total = 0;

      if (viewMode === "next_hop") {
        const groupedRes = await getTransfers({ ...baseParams, group_by_next_hop: true });
        const openMap = {};
        // HQ all-branches groups come keyed "fromBranch:nextHop".
        const isPairKey = (hop) => String(hop.group_key || "").includes(":");
        (groupedRes?.next_hops || []).forEach((hop) => {
          if (hop.open_container) openMap[isPairKey(hop) ? hop.group_key : hop.next_hop_branch_id] = hop.open_container;
        });
        setOpenTrByHop(openMap);
        if (Array.isArray(groupedRes?.next_hops) && groupedRes.next_hops.length) {
          const all = [];
          groupedRes.next_hops.forEach((hop) => {
            (hop.shipments || []).forEach((shipment) => {
              all.push({
                ...shipment,
                _routeGroup: {
                  id: hop.next_hop_branch_id,
                  from_branch_id: isPairKey(hop) ? hop.from_branch_id : null,
                  from_branch_name: isPairKey(hop) ? hop.from_branch_name : null,
                  next_hop_branch_id: hop.next_hop_branch_id,
                  next_hop_name: hop.next_hop_name,
                  next_hop_coverage_id: hop.next_hop_coverage_id,
                  service_type: hop.service_type,
                  destination_branch_name: (hop.finals || []).map((f) => f.destination_name).join(", "),
                  route_code: (hop.route_codes || [])[0] || null,
                  is_configured: true,
                },
              });
            });
          });
          (groupedRes.unmatched || []).forEach((shipment) => {
            all.push({
              ...shipment,
              _routeGroup: {
                id: null,
                route_code: "UNMATCHED",
                route_name: "No next hop resolved",
                is_configured: false,
              },
            });
          });
          allShipments = all;
          total = Number(groupedRes.total_shipments ?? all.length);
        } else if (!groupedRes || (!Array.isArray(groupedRes.next_hops) && !Array.isArray(groupedRes.unmatched))) {
          // Fall back only if grouped response completely failed or returned invalid format
          const routeRes = await getTransfers({ ...baseParams, group_by_route: true });
          if (Array.isArray(routeRes?.routes)) {
            allShipments = flattenGrouped(routeRes);
            total = Number(routeRes.total_shipments ?? allShipments.length);
          } else {
            const flatRes = await getTransfers(baseParams);
            allShipments = flatRes.list || [];
            total = Number(flatRes.total ?? allShipments.length);
          }
        }
      } else if (viewMode === "grouped") {
        const groupedRes = await getTransfers({ ...baseParams, group_by_route: true });
        if (Array.isArray(groupedRes?.routes)) {
          allShipments = flattenGrouped(groupedRes);
          total = Number(groupedRes.total_shipments ?? allShipments.length);
        }
        // Safety net: if grouped parse yielded nothing, fall back to flat list
        // so route-card counts and the board never go blank while stats > 0.
        if (allShipments.length === 0) {
          const flatRes = await getTransfers(baseParams);
          allShipments = flatRes.list || [];
          total = Number(flatRes.total ?? allShipments.length);
        }
      } else {
        const flatRes = await getTransfers(baseParams);
        allShipments = flatRes.list || [];
        total = Number(flatRes.total ?? allShipments.length);
      }

      setOutboundRows(allShipments);
      setPagination((p) => ({ ...p, current: page, total }));
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load outbound transfers");
    } finally {
      outboundLoadingRef.current = false;
      setLoading(false);
    }
  }, [debouncedSearch, serviceTypeFilter, selectedBranchId, viewMode]);

  // Load inbound
  const loadInbound = useCallback(async (page = 1, pageSize = 20) => {
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const inboundParams = { page, per_page: pageSize, direction: "inbound", search: debouncedSearch || undefined };
      if (selectedBranchId) {
        inboundParams.branch_id = selectedBranchId;
      }
      if (serviceTypeFilter && serviceTypeFilter !== "all") inboundParams.service_type = serviceTypeFilter;
      const res = await getTransfers(inboundParams);
      setInboundRows(res.list);
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load inbound transfers");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, serviceTypeFilter, selectedBranchId]);

  // Load sent (outbounded): everything the branch dispatched, any later state
  const loadSent = useCallback(async (page = 1, pageSize = 20) => {
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const params = { page, per_page: pageSize, direction: "sent", search: debouncedSearch || undefined };
      if (selectedBranchId) params.branch_id = selectedBranchId;
      if (serviceTypeFilter && serviceTypeFilter !== "all") params.service_type = serviceTypeFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      const res = await getTransfers(params);
      setSentRows(res.list || []);
      setPagination((p) => ({ ...p, current: res.currentPage || page, pageSize, total: Number(res.total ?? 0) }));
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load sent transfers");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, serviceTypeFilter, statusFilter, selectedBranchId]);

  // Load received: everything that arrived at the branch, any later state
  const loadReceived = useCallback(async (page = 1, pageSize = 20) => {
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const receivedParams = { page, per_page: pageSize, search: debouncedSearch || undefined };
      if (selectedBranchId) {
        receivedParams.branch_id = selectedBranchId;
      }
      if (serviceTypeFilter && serviceTypeFilter !== "all") receivedParams.service_type = serviceTypeFilter;
      if (statusFilter !== "all") receivedParams.status = statusFilter;
      if (dateRange?.length === 2) {
        receivedParams.date_from = dateRange[0].format("YYYY-MM-DD");
        receivedParams.date_to = dateRange[1].format("YYYY-MM-DD");
      }
      const res = await getReceivedTransfers(receivedParams);
      setReceivedRows(res.list || []);
      setPagination((p) => ({ ...p, current: res.currentPage || page, pageSize, total: Number(res.total ?? 0) }));
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load received transfers");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, serviceTypeFilter, statusFilter, dateRange, selectedBranchId]);

  // Load completed
  const loadCompleted = useCallback(async (page = 1, pageSize = 20) => {
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const params = { page, per_page: pageSize, search: debouncedSearch || undefined };
      if (selectedBranchId) {
        params.branch_id = selectedBranchId;
      }
      if (serviceTypeFilter && serviceTypeFilter !== "all") params.service_type = serviceTypeFilter;
      if (dateRange?.length === 2) {
        params.date_from = dateRange[0].format("YYYY-MM-DD");
        params.date_to = dateRange[1].format("YYYY-MM-DD");
      }
      const res = await getCompletedTransfers(params);
      setCompletedRows(res.list);
      setPagination((p) => ({ ...p, current: res.currentPage, total: res.total }));
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load completed transfers");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, dateRange, serviceTypeFilter, selectedBranchId]);

  // Load history
  const loadHistory = useCallback(async (page = 1, pageSize = 20) => {
    if (!silentRefreshRef.current) setLoading(true);
    try {
      const params = { page, per_page: pageSize, search: debouncedSearch || undefined };
      if (selectedBranchId) {
        params.branch_id = selectedBranchId;
      }
      if (statusFilter !== "all") {
        params.status = statusFilter;
      }
      if (historyDirection !== "all") {
        params.direction = historyDirection;
      }
      if (serviceTypeFilter && serviceTypeFilter !== "all") params.service_type = serviceTypeFilter;
      if (dateRange?.length === 2) {
        params.date_from = dateRange[0].format("YYYY-MM-DD");
        params.date_to = dateRange[1].format("YYYY-MM-DD");
      }
      const res = await getTransferHistory(params);
      setHistoryRows(res.list);
      setPagination((p) => ({ ...p, current: res.currentPage, total: res.total }));
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to load transfer history");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, dateRange, statusFilter, historyDirection, serviceTypeFilter, selectedBranchId]);

  // Load data based on active tab
  const pageCurrent = pagination.current;
  const pageSizeNow = pagination.pageSize;
  const loadData = useCallback(async () => {
    const isSilent = silentRefreshRef.current;
    if (!isSilent) setSelectedRowKeys([]);
    // Map parent/sub tabs to actual data tabs
    const actualTab = getActiveTab();
    try {
      switch (actualTab) {
        case "outbound":
          await loadOutbound(pageCurrent, pageSizeNow);
          break;
        case "sent":
          await loadSent();
          break;
        case "inbound":
          await loadInbound();
          break;
        case "received":
          await loadReceived();
          break;
        case "completed":
          await loadCompleted();
          break;
        case "history":
          await loadHistory();
          break;
        default:
          break;
      }
    } finally {
      silentRefreshRef.current = false;
    }
  }, [activeParentTab, activeSubTab, pageCurrent, pageSizeNow, loadOutbound, loadSent, loadInbound, loadReceived, loadCompleted, loadHistory]);

  // Latest loadData for effects that must run only on their own triggers
  // (loadData changes after every page load; depending on it would loop).
  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  }, [loadData]);

  // Load branches for admin branch selector
  const loadBranches = useCallback(async () => {
    setBranchesLoading(true);
    try {
      const response = await api.get("/admin/branches", {
        params: { per_page: 100, status: "active" },
      });
      const payload = response?.data?.data ?? response?.data ?? [];
      const branchesList = Array.isArray(payload) ? payload : (payload?.data || []);
      setBranches(branchesList);
    } catch (e) {
      console.error("Failed to load branches:", e);
      setBranches([]);
    } finally {
      setBranchesLoading(false);
    }
  }, []);

  // Load stats + configured routes + branches on mount / when service type filter changes
  useEffect(() => {
    loadStats();
    loadAvailableRoutes();
    loadBranches();
  }, [loadStats, loadAvailableRoutes, loadBranches]);

  // Reload lists when service type filter changes
  useEffect(() => {
    setPagination((p) => ({ ...p, current: 1 }));
    setSelectedRowKeys([]);
    setSelectedNextHopKey(null);
    setSelectedNextHop(null);
    // loadData runs via activeTab/debouncedSearch effect; trigger explicitly
    loadDataRef.current();
  }, [serviceTypeFilter]);

  // Reload outbound when the selected transfer route changes (skip initial mount to avoid duplicate load)
  // Only applies to Transfer Outs -> Process tab
  const routeFilterMounted = useRef(false);
  useEffect(() => {
    if (!routeFilterMounted.current) {
      routeFilterMounted.current = true;
      return;
    }
    if (activeParentTab !== "transferOut" || activeSubTab !== "process") return;
    setPagination((p) => ({ ...p, current: 1 }));
    loadOutbound(1, pagination.pageSize);
    setSelectedRowKeys([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTransferRouteId]);

  // Reload data when tab or search changes
  useEffect(() => {
    setPagination((p) => ({ ...p, current: 1 }));
    loadDataRef.current();
  }, [activeParentTab, activeSubTab, debouncedSearch]);

  // Reload the open tab when the branch or a history filter changes
  // (skipped on first render: the tab/search effect above already loads).
  const filtersMounted = useRef(false);
  useEffect(() => {
    if (!filtersMounted.current) {
      filtersMounted.current = true;
      return;
    }
    setPagination((p) => ({ ...p, current: 1 }));
    setSelectedRowKeys([]);
    loadDataRef.current();
  }, [selectedBranchId, statusFilter, dateRange, historyDirection]);

  // Refresh all data
  const refresh = useCallback(async () => {
    await Promise.all([loadStats(), loadData()]);
  }, [loadStats, loadData]);

  const { realtimeConnected } = useAdminRealtime({
    channelName: "admin.transfers",
    onRefresh: () => {
      silentRefreshRef.current = true;
      refresh();
    },
  });

  const [reconciling, setReconciling] = useState(false);
  const handleReconcile = useCallback(async () => {
    setReconciling(true);
    try {
      const res = await reconcileTransfers({
        ...(selectedBranchId ? { branch_id: selectedBranchId } : {}),
        ...(debouncedSearch ? { tracking: debouncedSearch } : {}),
      });
      message.success(`Reconciled ${res.reconciled_shipments_count || 0} shipment(s) and ${res.reconciled_manifests_count || 0} TR(s)`);
      setTrReloadKey((k) => k + 1);
      await Promise.all([loadStats(), loadData()]);
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to reconcile transfers");
    } finally {
      setReconciling(false);
    }
  }, [selectedBranchId, loadStats, loadData]);

  const branchExtra = selectedBranchId ? { branch_id: selectedBranchId } : {};

  // Shared props for every TR board (same filters on every tab).
  const trBoardProps = {
    branchId: selectedBranchId,
    search: debouncedSearch,
    dateFrom: dateRange?.length === 2 ? dateRange[0].format("YYYY-MM-DD") : null,
    dateTo: dateRange?.length === 2 ? dateRange[1].format("YYYY-MM-DD") : null,
    serviceType: serviceTypeFilter && serviceTypeFilter !== "all" ? serviceTypeFilter : null,
    reloadKey: trReloadKey,
    canReceive: !!can?.("transfers.receive") && !hqAll,
    canDispatch: !!can?.("transfers.dispatch") && !hqAll,
    onDispatchOpen: (c) => handleDispatchOpenTr(c),
    onChanged: () => loadStats(),
  };
  const viewToggle = (value, onChange, parcelLabel = "By parcel", trCount = null, parcelCount = null) => (
    <Space size={6} style={{ padding: "8px 8px 0" }}>
      <Segmented
        size="small"
        value={value}
        onChange={onChange}
        options={[
          { value: "tr", label: trCount == null ? "By TR" : `By TR (${trCount})` },
          { value: "parcel", label: parcelCount == null ? parcelLabel : `${parcelLabel} (${parcelCount})` },
        ]}
      />
    </Space>
  );

  const dispatchedText = (res, fallbackTarget) => {
    const ok = res?.dispatched?.length ?? res?.dispatched_count ?? 0;
    const skip = res?.skipped ? Object.keys(res.skipped).length : 0;
    const trs = (res?.transfer_numbers || []).join(", ");
    const verb = res?.containers?.some?.((c) => c.status === "open") ? "loaded on" : "dispatched on";
    const base = trs ? `${ok} parcel(s) ${verb} ${trs}` : `${ok} dispatched to ${fallbackTarget}`;
    return skip === 0 ? `${base}.` : `${base}, ${skip} skipped.`;
  };

  const parseErrorMessage = (err, fallback = "An error occurred") => {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (Array.isArray(err)) return parseErrorMessage(err[0], fallback);
    if (typeof err === "object") {
      const vals = Object.values(err);
      if (vals.length) return parseErrorMessage(vals[0], fallback);
    }
    return fallback;
  };

  const showDispatchError = (e, fallback) => {
    const data = e?.response?.data;
    const errors = data?.errors;
    const skipped = errors?.skipped;

    // If specific shipments were skipped (e.g. no next hop / route)
    if (skipped && typeof skipped === "object" && Object.keys(skipped).length > 0) {
      const skippedEntries = Object.entries(skipped);
      Modal.error({
        title: "Dispatch Blocked for Some Parcels",
        width: 580,
        content: (
          <Space direction="vertical" size={8} style={{ width: "100%", marginTop: 8 }}>
            <Text type="secondary">
              {data?.message || "The following parcel(s) could not be dispatched:"}
            </Text>
            <div style={{ maxHeight: 220, overflowY: "auto", border: "1px solid #fed7aa", borderRadius: 8, padding: 8, background: "#fffaf0" }}>
              {skippedEntries.map(([shipmentId, reason]) => {
                const s = outboundRows.find((row) => String(row.id) === String(shipmentId));
                const tracking = s?.tracking_number || `#${shipmentId}`;
                const dest = routeLabel(s?.destination_branch, s?.destination_sub_branch, "Destination");
                return (
                  <div key={shipmentId} style={{ marginBottom: 6, paddingBottom: 6, borderBottom: "1px dashed #fde68a" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Text strong style={{ fontSize: 12 }}>{tracking}</Text>
                      <Tag color="purple" style={{ margin: 0, fontSize: 10 }}>To: {dest}</Tag>
                    </div>
                    <Text type="danger" style={{ fontSize: 11 }}>
                      {typeof reason === "string" ? reason : parseErrorMessage(reason)}
                    </Text>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
              <Text type="secondary" style={{ fontSize: 11 }}>
                Tip: Assign an active transfer route to resolve next-hop routing.
              </Text>
              <Button
                type="primary"
                size="small"
                icon={<CompassOutlined />}
                onClick={() => {
                  Modal.destroyAll();
                  const targetShipments = outboundRows.filter((r) => Object.keys(skipped).includes(String(r.id)));
                  setAssignRouteModal({
                    open: true,
                    shipments: targetShipments.length ? targetShipments : Object.keys(skipped).map((id) => ({ id: Number(id) })),
                  });
                }}
              >
                Assign Route Now
              </Button>
            </div>
          </Space>
        ),
      });
      return;
    }

    const firstError = errors ? parseErrorMessage(errors, null) : null;
    message.error(firstError || data?.message || e?.message || fallback);
  };

  // After a TR leaves: offer the bag label + manifest sheet.
  const promptPrint = (containers = []) => {
    const list = (containers || []).filter((c) => c?.id);
    if (!list.length) return;
    Modal.success({
      title: list.length === 1 ? `Print ${list[0].display_number || list[0].transfer_number}` : "Print TR documents",
      width: 460,
      okText: "Done",
      content: (
        <Space direction="vertical" size={6} style={{ width: "100%" }}>
          {list.map((c) => (
            <Space key={c.id} wrap>
              <Text strong>{c.display_number || c.transfer_number}</Text>
              <Button size="small" icon={<PrinterOutlined />} onClick={() => openTrPrint(c.id, "label", selectedBranchId)}>
                Bag label
              </Button>
              <Button size="small" icon={<PrinterOutlined />} onClick={() => openTrPrint(c.id, "manifest", selectedBranchId)}>
                Manifest
              </Button>
            </Space>
          ))}
        </Space>
      ),
    });
  };

  // Outbound: load ticked parcels on the open TR of this next hop (no dispatch).
  const handleAddToOpen = async (group, openTr, ids) => {
    if (!openTr?.id || !ids?.length) return;
    setSubmitting(true);
    try {
      const res = await addContainerItems(openTr.id, ids, branchExtra);
      const skipped = Object.values(res?.skipped || {});
      message.success(res?.message || `Added to ${openTr.transfer_number}.`);
      if (skipped.length) message.warning(skipped.slice(0, 3).join(" "));
      setSelectedRowKeys([]);
      setTrReloadKey((k) => k + 1);
      await refresh();
    } catch (e) {
      showDispatchError(e, `Failed to add to ${openTr.transfer_number}.`);
    } finally {
      setSubmitting(false);
    }
  };

  // Send an open (held) TR from the Sent tab
  const handleDispatchOpenTr = async (container) => {
    let items = [];
    try {
      const full = await getContainer(container.id, branchExtra);
      items = (full?.items || []).filter((i) => i.status === "added");
    } catch (e) {
      showDispatchError(e, "Failed to load TR");
      return;
    }
    if (!items.length) {
      message.warning(`${container.display_number} has no loaded parcels. Cancel it instead.`);
      return;
    }
    const meta = await askDispatch({
      transferNumber: container.display_number,
      allowHold: false,
      nextHopName: container.to_branch?.name,
      nextHopId: container.to_branch?.id,
      fromLabel: container.from_branch?.name,
      shipments: items.map((i) => ({
        id: i.shipment_id,
        tracking_number: i.tracking_number,
        weight: i.weight,
        destination_branch_id: i.destination_branch_id,
        destination_name: i.destination_name,
      })),
    });
    if (!meta) return;
    setSubmitting(true);
    try {
      await dispatchContainer(container.id, meta, branchExtra);
      message.success(`${container.display_number} dispatched to ${container.to_branch?.name || "next hop"}.`);
      setTrReloadKey((k) => k + 1);
      promptPrint([container]);
      await refresh();
    } catch (e) {
      showDispatchError(e, "Failed to dispatch TR.");
    } finally {
      setSubmitting(false);
    }
  };

  // Bulk dispatch (requires a configured transfer route)
  const handleBulkDispatch = async () => {
    if (selectedRowKeys.length === 0) return;
    if (!selectedTransferRouteId) {
      message.warning("Select a transfer route before dispatching.");
      return;
    }
    const route = availableRoutes.find(
      (r) => Number(r.route_id ?? r.id) === Number(selectedTransferRouteId)
    );
    const cost = await askDispatch({
      nextHopName: route?.next_hop_name || "next hop",
      nextHopId: route?.next_hop_branch_id,
      shipments: outboundRows.filter((s) => selectedRowKeys.includes(s.id)),
    });
    if (!cost) return;
    setSubmitting(true);
    try {
      const res = await dispatchTransfers(selectedRowKeys, selectedTransferRouteId, { ...cost, ...branchExtra });
      message.success(dispatchedText(res, route?.next_hop_name || "next hop"));
      setSelectedRowKeys([]);
      setTrReloadKey((k) => k + 1);
      await refresh();
    } catch (e) {
      showDispatchError(e, "Failed to dispatch.");
    } finally {
      setSubmitting(false);
    }
  };

  // Hub bagging: dispatch all ready parcels that share the same next hop
  const handleDispatchNextHop = async (group) => {
    if (!group?.nextHopId) {
      message.warning("Select a next hop first.");
      return;
    }
    const hopIds = (group.shipmentIds && group.shipmentIds.length)
      ? group.shipmentIds
      : outboundRows
          .filter((s) => Number(resolveShipmentNextHop(s, availableRoutes).id) === Number(group.nextHopId))
          .map((s) => s.id);
    // Only the ticked parcels ride this TR (all of the hop when none ticked).
    const ticked = hopIds.filter((id) => selectedRowKeys.includes(id));
    const ids = ticked.length ? ticked : hopIds;
    if (!ids.length) {
      message.warning("No ready parcels for this next hop.");
      return;
    }
    // Parcels already loaded on this hop's open TR leave with it, so the
    // cost preview covers them too (the server splits over the final list).
    const openTr = openTrByHop?.[group.nextHopId] || null;
    let parcels = outboundRows.filter((s) => ids.includes(s.id));
    if (openTr) {
      try {
        const full = await getContainer(openTr.id, branchExtra);
        const loaded = (full?.items || [])
          .filter((i) => i.status === "added" && !ids.includes(i.shipment_id))
          .map((i) => ({
            id: i.shipment_id,
            tracking_number: i.tracking_number,
            weight: i.weight,
            destination_branch_id: i.destination_branch_id,
            destination_name: i.destination_name,
          }));
        parcels = parcels.concat(loaded);
      } catch (e) {
        // preview only
      }
    }
    const meta = await askDispatch({
      nextHopName: group.nextHopName || "next hop",
      nextHopId: group.nextHopId,
      shipments: parcels.length ? parcels : ids.map((id) => ({ id })),
    });
    if (!meta) return;

    const shipmentRoutes = {};
    parcels.forEach((s) => {
      const hop = resolveShipmentNextHop(s, availableRoutes);
      const rId = s.transfer_route_id || s.hop_meta?.transfer_route_id || hop?.route?.route_id || hop?.route?.id;
      if (rId) {
        shipmentRoutes[s.id] = Number(rId);
      }
    });

    setSubmitting(true);
    try {
      const res = await dispatchToNextHop(ids, group.nextHopId, {
        ...meta,
        ...branchExtra,
        shipment_routes: shipmentRoutes,
      });
      message.success(dispatchedText(res, group.nextHopName));
      if (!meta.hold) promptPrint(res?.containers);
      setSelectedRowKeys([]);
      setSelectedNextHopKey(null);
      setSelectedNextHop(null);
      setTrReloadKey((k) => k + 1);
      await refresh();
    } catch (e) {
      showDispatchError(e, "Failed to dispatch to next hop.");
    } finally {
      setSubmitting(false);
    }
  };

  // Dispatch a group of shipments by route (for grouped view)
  const handleDispatchGroup = async (group) => {
    if (!group || !group.shipments || group.shipments.length === 0) {
      message.warning("No shipments in this group to dispatch.");
      return;
    }
    const transferRouteId = group.route?.id || group.route?.route_id;
    if (!transferRouteId) {
      setAssignRouteModal({ open: true, shipments: group.shipments });
      return;
    }
    
    const shipmentIds = group.shipments.map(s => s.id);
    const groupCost = await askDispatch({
      nextHopName: group.route.next_hop_name || "next hop",
      nextHopId: group.route.next_hop_branch_id,
      shipments: group.shipments,
    });
    if (!groupCost) return;

    setSubmitting(true);
    try {
      const res = await dispatchTransfers(shipmentIds, transferRouteId, { ...groupCost, ...branchExtra });
      message.success(dispatchedText(res, group.route.next_hop_name || "next hop"));
      setSelectedRowKeys([]);
      setTrReloadKey((k) => k + 1);
      await refresh();
    } catch (e) {
      showDispatchError(e, "Failed to dispatch group.");
    } finally {
      setSubmitting(false);
    }
  };

  // Individual receive
  const handleReceive = async (shipmentId) => {
    setReceivingId(shipmentId);
    try {
      await receiveTransfer(shipmentId);
      message.success("Received at this hop. Transit parcels go to Outbound for onward dispatch; final destination goes to Received for last-mile.");
      await refresh();
    } catch (e) {
      message.error(e?.response?.data?.message || "Failed to receive.");
    } finally {
      setReceivingId(null);
    }
  };

  // Show timeline modal
  const showTimelineModal = (shipment) => {
    setTimelineModal({ open: true, shipment });
  };

  // Common columns
  const shipmentColumn = {
    title: "Shipment",
    key: "shipment",
    render: (_, s) => (
      <Space direction="vertical" size={2}>
        <Text strong style={{ fontSize: 13 }}>{s.tracking_number || `#${s.id}`}</Text>
        <Space size={4} wrap>
          <TransferStageTag shipment={s} />
          <ServiceTypeTag value={s.hop_meta?.service_type || s.service_type} />
          {s.parcel_type && (
            <Tag color={parcelTypeColor(s.parcel_type)} style={{ margin: 0, fontSize: 11 }}>
              {String(s.parcel_type).replace(/_/g, " ")}
            </Tag>
          )}
          {parcelWeightKg(s) > 0 && (
            <Tag style={{ margin: 0, fontSize: 11 }}>{parcelWeightKg(s)} kg</Tag>
          )}
        </Space>
      </Space>
    ),
  };

  const routeColumn = {
    title: "Route",
    key: "route",
    render: (_, s) => {
      const origin = routeLabel(s.origin_branch, s.origin_sub_branch, "Origin");
      const destination = routeLabel(s.destination_branch, s.destination_sub_branch, "Destination");
      const current = routeLabel(s.current_branch, s.current_sub_branch, origin);

      // Prefer the backend-computed transfer stage so every tab/view agrees.
      const nextHop = s.hop_meta?.next_hop_name;
      const pathText = s.hop_meta?.path_text;
      const stageHint = {
        ready_to_dispatch: nextHop ? `Ready at ${current} -> next ${nextHop}` : `Ready at ${current}`,
        in_transit: nextHop ? `In transit to ${nextHop}` : `In transit to ${destination}`,
        received: `Arrived at ${destination}`,
        out_for_delivery: `Out for delivery at ${destination}`,
        delivered: `Delivered to ${destination}`,
        returning: "Returning to origin",
        cancelled: "Cancelled",
      };
      const hint = stageHint[s.transfer_stage] || `Current: ${current}`;

      return (
        <Space direction="vertical" size={2}>
          {s.tr_number ? (
            <Tooltip title={`${s.tr_from_name || "-"} -> ${s.tr_to_name || "-"}${s.tr_status ? ` | ${s.tr_status}` : ""}`}>
              <Space size={4} wrap>
                <Tag color="geekblue" style={{ margin: 0, fontWeight: 600, fontFamily: "monospace" }}>{s.tr_number}</Tag>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {s.tr_from_name || "-"} {"->"} {s.tr_to_name || "-"}
                </Text>
              </Space>
            </Tooltip>
          ) : null}
          <Space size={6} style={{ fontSize: 12 }} wrap>
            <Tag style={{ margin: 0, maxWidth: 160 }}>{origin}</Tag>
            <ArrowRightOutlined style={{ color: "#bfbfbf" }} />
            {nextHop ? (
              <Tag color="processing" style={{ margin: 0, maxWidth: 180 }}>Next: {nextHop}</Tag>
            ) : null}
            {nextHop ? <ArrowRightOutlined style={{ color: "#bfbfbf" }} /> : null}
            <Tag color="purple" style={{ margin: 0, maxWidth: 180 }}>Final: {destination}</Tag>
          </Space>
          {pathText ? <HopsTrail shipment={s} /> : null}
          <Text type="secondary" style={{ fontSize: 11 }}>
            {hint}
          </Text>
        </Space>
      );
    },
  };

  const receiverColumn = {
    title: "Receiver",
    key: "receiver",
    render: (_, s) => (
      <Space direction="vertical" size={0}>
        <Text style={{ fontSize: 13 }}>{s.receiver_name || "-"}</Text>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {s.receiver_phone ? <Space size={4}><PhoneOutlined />{s.receiver_phone}</Space> : "-"}
        </Text>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {s.delivery_address || s.receiver_address || s.receiver_city || "-"}
        </Text>
      </Space>
    ),
  };

  const paymentColumn = {
    title: "Payment",
    key: "payment",
    render: (_, s) =>
      ["pod", "cod", "to_pay"].includes(String(s.payment_type || "").toLowerCase()) ? (
        <Space direction="vertical" size={0}>
          <Tag color="volcano" style={{ margin: 0 }}><DollarOutlined /> POD</Tag>
          <Text strong style={{ fontSize: 12 }}>{money(s.total_collectable_amount || s.pod_amount)}</Text>
        </Space>
      ) : (
        <Tag color="green" style={{ margin: 0 }}>Prepaid</Tag>
      ),
  };

  // HQ all-branches: which branch sent / holds the parcel and which receives it.
  const branchColumn = {
    title: "Branch",
    key: "hq_branch",
    width: 220,
    render: (_, s) => {
      const holder =
        routeLabel(s.current_branch, s.current_sub_branch, null) ||
        routeLabel(s.origin_branch, s.origin_sub_branch, "-");
      const from = s.tr_from_name || holder;
      const to =
        s.tr_to_name ||
        s.hop_meta?.next_hop_name ||
        routeLabel(s.destination_branch, s.destination_sub_branch, "-");
      return (
        <Space direction="vertical" size={2}>
          <Space size={4} wrap>
            <Tooltip title="Sending / current branch">
              <Tag color="blue" style={{ margin: 0, maxWidth: 170 }}>{from}</Tag>
            </Tooltip>
            <ArrowRightOutlined style={{ color: "#bfbfbf" }} />
            <Tooltip title="Receiving branch (next hop)">
              <Tag color="orange" style={{ margin: 0, maxWidth: 170 }}>{to}</Tag>
            </Tooltip>
          </Space>
          {s.tr_number ? (
            <Tag color="geekblue" style={{ margin: 0, fontWeight: 600, fontFamily: "monospace" }}>{s.tr_number}</Tag>
          ) : (
            <Text type="secondary" style={{ fontSize: 11 }}>No TR yet</Text>
          )}
          {holder && holder !== from ? (
            <Text type="secondary" style={{ fontSize: 11 }}>Now at {holder}</Text>
          ) : null}
        </Space>
      );
    },
  };
  const withHq = (cols) => (hqAll ? [cols[0], branchColumn, ...cols.slice(1)] : cols);

  // Outbound columns
  const outboundColumns = withHq([shipmentColumn, routeColumn, receiverColumn, paymentColumn]);

  // Inbound columns
  const inboundColumns = withHq([
    shipmentColumn,
    routeColumn,
    receiverColumn,
    paymentColumn,
    {
      title: "",
      key: "actions",
      render: (_, s) =>
        can?.("transfers.receive") && !hqAll ? (
          <Button
            type="primary"
            size="small"
            icon={<InboxOutlined />}
            loading={receivingId === s.id}
            onClick={() => handleReceive(s.id)}
          >
            Receive
          </Button>
        ) : null,
    },
  ]);

  const timelineColumn = {
    title: "Timeline",
    key: "timeline",
    render: (_, s) => (
      <Button type="link" size="small" onClick={() => showTimelineModal(s)}>
        View Timeline
      </Button>
    ),
  };

  const currentStatusColumn = {
    title: "Current Status",
    key: "current_status",
    render: (_, s) => <CurrentStatusCell shipment={s} />,
  };

  // Sent columns: dispatched FROM the branch, any later state
  const sentColumns = withHq([
    shipmentColumn,
    routeColumn,
    {
      title: "Sent",
      key: "sent",
      render: (_, s) => (
        <TransferLegCell leg={s.transfer_info?.sent} kind="sent" fallbackAt={s.dispatched_at} />
      ),
    },
    currentStatusColumn,
    receiverColumn,
    timelineColumn,
  ]);

  // Received columns: arrived AT the branch, any later state
  const receivedColumns = withHq([
    shipmentColumn,
    routeColumn,
    {
      title: "Received",
      key: "received_at",
      render: (_, s) => (
        <TransferLegCell
          leg={s.transfer_info?.received}
          kind="received"
          fallbackAt={s.transfer_info ? null : s.received_at_destination_at}
        />
      ),
    },
    currentStatusColumn,
    receiverColumn,
    paymentColumn,
    timelineColumn,
  ]);

  // Completed columns
  const completedColumns = withHq([
    shipmentColumn,
    routeColumn,
    {
      title: "Delivered At",
      key: "delivered_at",
      render: (_, s) => formatDate(s.delivered_at),
    },
    receiverColumn,
    {
      title: "Transfer Time",
      key: "transfer_time",
      render: (_, s) =>
        s.transfer_details?.transfer_duration ? (
          <Tag color="green">{s.transfer_details.transfer_duration}</Tag>
        ) : (
          "-"
        ),
    },
  ]);

  // History columns: the branch's transfer events + current status
  const historyColumns = withHq([
    shipmentColumn,
    {
      title: "In / Out",
      key: "direction",
      width: 110,
      render: (_, s) => <DirectionTag direction={s.transfer_info?.direction} />,
    },
    routeColumn,
    {
      title: "Branch Transfer Events",
      key: "branch_events",
      render: (_, s) => <BranchEventsCell shipment={s} />,
    },
    currentStatusColumn,
    {
      title: "Updated",
      key: "updated",
      render: (_, s) => formatDate(s.updated_at),
    },
    timelineColumn,
  ]);

  // Row selection for outbound (only in Transfer Outs -> Process tab)
  const rowSelection =
    activeParentTab === "transferOut" && activeSubTab === "process" && can?.("transfers.dispatch") && !hqAll
      ? { selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys) }
      : undefined;

  // Get current data and columns based on tab
  const getCurrentData = () => {
    // Map parent/sub tabs to actual data tabs
    const actualTab = getActiveTab();
    switch (actualTab) {
      case "outbound":
        return { rows: outboundRows, columns: outboundColumns, count: stats.outbound };
      case "sent":
        return { rows: sentRows, columns: sentColumns, count: pagination.total };
      case "inbound":
        return { rows: inboundRows, columns: inboundColumns, count: stats.in_transit };
      case "received":
        return { rows: receivedRows, columns: receivedColumns, count: pagination.total };
      case "completed":
        return { rows: completedRows, columns: completedColumns, count: pagination.total };
      case "history":
        return { rows: historyRows, columns: historyColumns, count: pagination.total };
      default:
        return { rows: [], columns: [], count: 0 };
    }
  };

  const { rows: currentRows, columns: currentColumns, count: currentCount } = getCurrentData();

  // Tab items configuration - Control Tower / Transfer Ins / Transfer Outs / History
  const tabItems = [
    {
      key: "networkFlow",
      label: (
        <span>
          <CompassOutlined /> Transport Management
        </span>
      ),
      children: (
        <NetworkFlowDashboard
          branchId={selectedBranchId}
          onSelectTr={(tr) => {
            setActiveParentTab("transferOut");
            setActiveSubTab("in_transit");
            setDeepLinkTr(tr.id);
          }}
        />
      ),
    },
    {
      key: "transferIn",
      label: (
        <span>
          <InboxOutlined /> Transfer Ins
        </span>
      ),
      children: (
        <Tabs
          activeKey={activeSubTab}
          destroyInactiveTabPane={true}
          onChange={setActiveSubTab}
          items={[
            {
              key: "process",
              label: (
                <span>
                  <CarOutlined /> Process ({countLabel(stats.in_transit_trs ?? stats.in_transit, "TR")})
                </span>
              ),
              children: (
                <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 14 }}>
                  <TabGuide
                    type="info"
                    message="TRs arriving at this branch. Scan the TR label (or pick a TR), inspect the container seal, verify parcels (Intact, Damaged, or Missing), then Confirm intake: last-mile terminating parcels are sorted directly for local delivery riders, onward parcels move to Outbound for the next hub leg, and missing/damaged parcels are recorded with instant branch alerts."
                  />
                  {viewToggle(inboundView, setInboundView, "Single parcels", stats.in_transit_trs, stats.in_transit)}
                  {inboundView === "tr" ? (
                    <TransferContainerBoard
                      {...trBoardProps}
                      tabKey="inbound"
                      direction="inbound"
                      scanLookup
                      highlightId={activeParentTab === "transferIn" && activeSubTab === "process" ? deepLinkTr : null}
                      defaultStatuses="dispatched,in_transit,partially_received"
                      statusOptions={[
                        { value: "", label: "Arriving + received with missing" },
                        { value: "dispatched,in_transit", label: "Arriving" },
                        { value: "partially_received", label: "Received with missing shipments" },
                      ]}
                      emptyText="No TRs arriving"
                    />
                  ) : (
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={loading && activeParentTab === "transferIn" && activeSubTab === "process"}
                    columns={currentColumns}
                    dataSource={currentRows}
                    scroll={{ x: 900 }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing arriving" /> }}
                    pagination={{ pageSize: 20 }}
                  />
                  )}
                </Card>
              ),
            },
            {
              key: "received",
              label: (
                <span>
                  <InboxOutlined /> Received ({countLabel(stats.received_trs ?? stats.received, "TR")})
                </span>
              ),
              children: (
                <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 14 }}>
                  <TabGuide
                    type="success"
                    message="TRs checked in at this branch with their counts and seal result; resolve missing parcels (Found / Lost) from the TR. By parcel shows each received parcel's current status: sorted, assigned to rider, out for delivery, delivered."
                  />
                  {viewToggle(receivedView, setReceivedView, "By parcel", stats.received_trs, stats.received)}
                  {receivedView === "tr" ? (
                    <TransferContainerBoard
                      {...trBoardProps}
                      tabKey="received"
                      direction="inbound_all"
                      highlightId={activeParentTab === "transferIn" && activeSubTab === "received" ? deepLinkTr : null}
                      defaultStatuses="received,partially_received"
                      statusOptions={[
                        { value: "", label: "Received (all present + with missing)" },
                        { value: "partially_received", label: "Received with missing shipments" },
                        { value: "received", label: "Fully received" },
                      ]}
                      emptyText="No TRs received yet"
                    />
                  ) : (
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={loading && activeParentTab === "transferIn" && activeSubTab === "received"}
                    columns={currentColumns}
                    dataSource={currentRows}
                    scroll={{ x: 1100 }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No received transfers" /> }}
                    pagination={{
                      current: pagination.current,
                      pageSize: pagination.pageSize,
                      total: currentCount,
                      showSizeChanger: true,
                      showTotal: (t) => `${t} transfer${t === 1 ? "" : "s"}`,
                      onChange: (p, ps) => loadReceived(p, ps),
                    }}
                  />
                  )}
                </Card>
              ),
            },
          ]}
        />
      ),
    },
    {
      key: "transferOut",
      label: (
        <span>
          <SendOutlined /> Transfer Outs
        </span>
      ),
      children: (
        <Tabs
          activeKey={activeSubTab}
          destroyInactiveTabPane={true}
          onChange={setActiveSubTab}
          items={[
            {
              key: "process",
              label: (
                <span>
                  <SendOutlined /> Process ({countLabel(stats.outbound, "parcel")})
                </span>
              ),
              children: (
                <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 10 }}>
                  <TabGuide
                    type="info"
                    message="One TR per trip: every parcel whose NEXT hop is the same branch (last mile there + onward beyond it, any service) goes on one TR with the selected branch vehicle and assigned rider. Line-haul transport and fleet costs are 100% financed by HQ Pool (Rs 0 branch cost). The receiving branch checks the TR in, audits condition (intact/damaged/missing), and sorts it automatically."
                  />

                  <Card size="small" style={{ margin: 8, borderRadius: 8 }} styles={{ body: { padding: 10 } }}>
                    <Space direction="vertical" size={8} style={{ width: "100%" }}>
                      <Space wrap size={[8, 6]} style={{ width: "100%", justifyContent: "space-between" }}>
                        <Space wrap size={6}>
                          <Text strong style={{ fontSize: 12 }}>Service</Text>
                          <Select
                            size="small"
                            value={serviceTypeFilter}
                            onChange={setServiceTypeFilter}
                            style={{ minWidth: 130 }}
                            options={[
                              { value: "all", label: "All services" },
                              { value: "standard", label: "Standard" },
                              { value: "express", label: "Express" },
                              { value: "same_day", label: "Same day" },
                              { value: "flight", label: "Flight" },
                            ]}
                          />
                          <Text strong style={{ fontSize: 12 }}>View</Text>
                          <Select
                            size="small"
                            value={viewMode}
                            onChange={(v) => {
                              setViewMode(v);
                              setSelectedNextHopKey(null);
                              setSelectedNextHop(null);
                              if (v === "next_hop") setSelectedTransferRouteId(null);
                            }}
                            style={{ minWidth: 160 }}
                            options={[
                              { value: "next_hop", label: "By next hop" },
                              { value: "grouped", label: "By route" },
                              { value: "flat", label: "Flat list" },
                            ]}
                          />
                          <Badge
                            count={viewMode === "next_hop" ? undefined : routesForCards.length}
                            overflowCount={999}
                            style={{ backgroundColor: "#1677ff" }}
                            title="Routes from this branch"
                          />
                          <Button size="small" icon={<ReloadOutlined />} onClick={loadAvailableRoutes} loading={routesLoading}>
                            Refresh
                          </Button>
                        </Space>
                      </Space>

                      {viewMode === "next_hop" ? null : (
                        <RoutePickerCards
                          routes={routesForCards}
                          shipments={outboundRows}
                          selectedRouteId={selectedTransferRouteId}
                          onSelect={(id) => {
                            setSelectedTransferRouteId(id);
                            setSelectedNextHopKey(null);
                            setSelectedNextHop(null);
                          }}
                          loading={routesLoading}
                          serviceTypeFilter={serviceTypeFilter}
                        />
                      )}

                      {unmatchedOutbound.length > 0 && (
                        <UnmatchedParcelsAlert
                          unmatched={unmatchedOutbound}
                          hasMatchedHops={outboundRows.some((s) =>
                            Number(resolveShipmentNextHop(s, availableRoutes)?.id || 0) > 0
                          )}
                          onAssignRoute={(items) => setAssignRouteModal({ open: true, shipments: items })}
                        />
                      )}

                      {viewMode !== "next_hop" ? (
                        selectedTransferRouteId ? (
                          <Tag color="blue" style={{ margin: 0 }}>
                            Filtering / dispatch locked to route #{selectedTransferRouteId}
                          </Tag>
                        ) : (
                          <Tag color="orange" style={{ margin: 0 }}>Select a route card before dispatching</Tag>
                        )
                      ) : null}
                    </Space>
                  </Card>

                  {viewMode === "next_hop" ? (
                    <div style={{ padding: "0 8px 8px" }}>
                      <NextHopMasterDetail
                        routes={availableRoutes}
                        shipments={outboundRows}
                        selectedNextHopKey={selectedNextHopKey}
                        loading={routesLoading || loading}
                        dispatching={submitting}
                        canDispatch={!!can?.("transfers.dispatch") && !hqAll}
                        selectedRowKeys={selectedRowKeys}
                        onSelectionChange={setSelectedRowKeys}
                        onSelect={(group) => {
                          if (!group) {
                            setSelectedNextHopKey(null);
                            setSelectedNextHop(null);
                            setSelectedRowKeys([]);
                            return;
                          }
                          setSelectedNextHopKey(group.key);
                          setSelectedNextHop(group);
                          setSelectedTransferRouteId(null);
                          setSelectedRowKeys(group.shipmentIds || []);
                        }}
                        onDispatch={(group) => handleDispatchNextHop(group)}
                        onAssignRoute={(items) => setAssignRouteModal({ open: true, shipments: items })}
                        openTrByHop={openTrByHop}
                        onAddToOpen={handleAddToOpen}
                        onManageOpen={(tr) => setTrManager({ open: true, id: tr.id })}
                      />
                    </div>
                  ) : viewMode === "flat" ? (
                    <Table
                      rowKey="id"
                      size="small"
                      loading={loading && activeParentTab === "transferOut" && activeSubTab === "process"}
                      dataSource={displayedOutbound}
                      columns={outboundColumns}
                      rowSelection={hqAll ? undefined : {
                        selectedRowKeys,
                        onChange: setSelectedRowKeys,
                        getCheckboxProps: (record) => {
                          if (!selectedTransferRouteId) {
                            return { disabled: true, title: "Select a transfer route first" };
                          }
                          const route = availableRoutes.find(
                            (r) => Number(r.route_id ?? r.id) === Number(selectedTransferRouteId)
                          );
                          const ok = route ? shipmentMatchesRoute(record, route) : false;
                          return {
                            disabled: !ok,
                            title: ok ? undefined : "Parcel does not match selected route / service",
                          };
                        },
                      }}
                      pagination={{
                        current: pagination.current,
                        pageSize: pagination.pageSize,
                        total: pagination.total,
                        showSizeChanger: true,
                        onChange: (page, pageSize) => loadOutbound(page, pageSize),
                      }}
                      scroll={{ x: 1100 }}
                    />
                  ) : (
                    <GroupedOutboundView
                      rows={displayedOutbound}
                      selectedRowKeys={selectedRowKeys}
                      onSelectionChange={setSelectedRowKeys}
                      loading={loading && activeParentTab === "transferOut" && activeSubTab === "process"}
                      pagination={{
                        current: pagination.current,
                        pageSize: pagination.pageSize,
                        total: pagination.total,
                        onChange: (page, pageSize) => loadOutbound(page, pageSize),
                      }}
                      onDispatchGroup={(group) => {
                        const routeId = group?.route?.id || group?.route?.route_id;
                        if (routeId) setSelectedTransferRouteId(Number(routeId));
                        const ids = (group?.shipments || []).map((s) => s.id);
                        setSelectedRowKeys(ids);
                      }}
                      onAssignRoute={(items) => setAssignRouteModal({ open: true, shipments: items })}
                    />
                  )}
                </Card>
              ),
            },
            {
              key: "in_transit",
              label: (
                <span>
                  <CarOutlined /> In Transit ({countLabel(stats.outbound_in_transit_trs ?? stats.in_transit, "TR")})
                </span>
              ),
              children: (
                <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 14 }}>
                  <TabGuide
                    type="info"
                    message="TRs sent from this branch that are currently in transit on the road toward the next transit hub or destination branch."
                  />
                  <TransferContainerBoard
                    {...trBoardProps}
                    tabKey="outbound-intransit"
                    direction="outbound"
                    highlightId={activeParentTab === "transferOut" && activeSubTab === "in_transit" ? deepLinkTr : null}
                    defaultStatuses="dispatched,in_transit"
                    statusOptions={[
                      { value: "dispatched,in_transit", label: "On the way (Dispatched / In Transit)" },
                      { value: "partially_received", label: "Partially received at destination" },
                    ]}
                    emptyText="No TRs currently in transit from this branch"
                  />
                </Card>
              ),
            },
            {
              key: "completed",
              label: (
                <span>
                  <CheckCircleOutlined /> Completed ({countLabel(stats.completed_trs ?? stats.completed, "TR")})
                </span>
              ),
              children: (
                <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 14 }}>
                  <TabGuide
                    type="success"
                    message="TRs this branch SENT that the next hop has checked in (fully, or with missing parcels). Delivered parcels lists parcels this branch sent on a TR that were later delivered at another branch. Parcels received here are under Transfer Ins > Received."
                  />
                  {viewToggle(completedView, setCompletedView, "Delivered parcels", stats.completed_trs, stats.completed_parcels ?? stats.completed)}
                  {completedView === "tr" ? (
                    <TransferContainerBoard
                      {...trBoardProps}
                      tabKey="completed-out"
                      direction="outbound"
                      highlightId={activeParentTab === "transferOut" && activeSubTab === "completed" ? deepLinkTr : null}
                      defaultStatuses="received,partially_received"
                      statusOptions={[
                        { value: "", label: "Checked in (all present + with missing)" },
                        { value: "received", label: "Fully received" },
                        { value: "partially_received", label: "Received with missing shipments" },
                      ]}
                      emptyText="No TRs sent from this branch have been checked in yet"
                    />
                  ) : (
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={loading && activeParentTab === "transferOut" && activeSubTab === "completed"}
                    columns={currentColumns}
                    dataSource={currentRows}
                    scroll={{ x: 900 }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No parcels sent from this branch have been delivered yet" /> }}
                    pagination={{
                      current: pagination.current,
                      pageSize: pagination.pageSize,
                      total: currentCount,
                      showSizeChanger: true,
                      showTotal: (t) => `${t} transfer${t === 1 ? "" : "s"}`,
                      onChange: (p, ps) => {
                        setPagination((prev) => ({ ...prev, current: p, pageSize: ps }));
                        loadCompleted(p, ps);
                      },
                    }}
                  />
                  )}
                </Card>
              ),
            },
          ]}
        />
      ),
    },
    {
      key: "history",
      label: (
        <span>
          <HistoryOutlined /> History
        </span>
      ),
      children: (
        <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 14 }}>
          <TabGuide
            type="info"
            message="Closed TRs this branch sent (Out) or received (In): counts, seal result and missing-parcel resolution (Found / Lost) per TR, or each parcel's transfer events and current status (By parcel). Use the Sent / Received filter to see one direction."
          />
          {viewToggle(historyView, setHistoryView)}
          {historyView === "tr" ? (
            <TransferContainerBoard
              {...trBoardProps}
              key={`history-${historyDirection}`}
              tabKey={`history-${historyDirection}`}
              direction={historyDirection === "sent" ? "outbound" : historyDirection === "received" ? "inbound_all" : "all"}
              highlightId={activeParentTab === "history" ? deepLinkTr : null}
              defaultStatuses="received,partially_received,cancelled"
              statusOptions={[
                { value: "", label: "Closed TRs (received / partial / cancelled)" },
                { value: "partially_received", label: "Received with missing shipments" },
                { value: "received", label: "Received" },
                { value: "cancelled", label: "Cancelled" },
                { value: "all", label: "All TR statuses" },
              ]}
              emptyText="No TR history"
            />
          ) : (
          <Table
            rowKey="id"
            size="middle"
            loading={loading && activeParentTab === "history"}
            columns={currentColumns}
            dataSource={currentRows}
            scroll={{ x: 1000 }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No transfer history" /> }}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              total: currentCount,
              showSizeChanger: true,
              showTotal: (t) => `${t} transfer${t === 1 ? "" : "s"}`,
              onChange: (p, ps) => {
                setPagination((prev) => ({ ...prev, current: p, pageSize: ps }));
                loadHistory(p, ps);
              },
            }}
          />
          )}
        </Card>
      ),
    },
  ];

  return (
    <div style={{ padding: 12, background: "#f7f8fa", minHeight: "100%" }}>
      {/* Header */}
      <AdminPageHeader
        title="Transfers"
        subtitle="Hop-by-hop branch handoffs - organized by service type"
        icon={<SwapOutlined />}
        tags={<RealtimeStatusBadge connected={realtimeConnected} />}
        actions={
          <Space wrap size={6}>
            <Link href="/admin/transfers/dashboard">
              <Button size="small" icon={<BarChartOutlined />}>
                Reports &amp; Flow
              </Button>
            </Link>
            <Link href="/admin/transport">
              <Button size="small" icon={<CarOutlined />}>
                Fleet &amp; Fares
              </Button>
            </Link>
            <Button size="small" icon={<ReloadOutlined />} onClick={refresh}>Refresh</Button>
          </Space>
        }
      />
      <Card className="admin-card" size="small" style={{ marginBottom: 8 }} styles={{ body: { padding: 10 } }}>
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            placeholder="Search tracking, TR no., receiver, phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 260 }}
          />
          <Select
            value={serviceTypeFilter}
            onChange={setServiceTypeFilter}
            style={{ width: 180 }}
            options={[
              { value: "all", label: "All service types" },
              { value: "standard", label: "STANDARD" },
              { value: "express", label: "EXPRESS" },
              { value: "same_day", label: "SAME DAY" },
              { value: "flight", label: "FLIGHT" },
            ]}
          />
        </Space>
      </Card>

      {/* Summary strip: counts for the selected scope (visible to HQ, Branch Managers & Transport Managers) */}
      <Row gutter={[8, 8]} style={{ marginBottom: 10 }}>
        {[
          { key: "outbound", title: "Outbound (Ready)", value: stats.outbound ?? 0, tone: "admin-kpi-tile--warning" },
          { key: "open_trs", title: "Open TRs (Loading)", value: stats.open_trs ?? 0, tone: "admin-kpi-tile--info" },
          { key: "in_transit", title: "In Transit", value: stats.in_transit ?? 0, tone: "admin-kpi-tile--info" },
          { key: "inbound", title: "Incoming to Receive", value: stats.inbound ?? 0, tone: "admin-kpi-tile--warning" },
          { key: "received", title: "Received / Completed", value: stats.received ?? 0, tone: "admin-kpi-tile--success" },
        ].map((kpi) => (
          <Col xs={12} sm={8} md={4} lg={4} key={kpi.key} style={{ flex: "1 1 0" }}>
            <div className={`admin-kpi-tile ${kpi.tone}`}>
              <Statistic title={kpi.title} value={kpi.value} />
            </div>
          </Col>
        ))}
      </Row>
      {false && isHq ? (
        <Card size="small" style={{ marginBottom: 8, borderRadius: 10 }} styles={{ body: { padding: "8px 12px" } }}>
          <Row gutter={[16, 8]} align="middle">
            <Col xs={24} md={5}>
              <Space direction="vertical" size={0}>
                <Text type="secondary" style={{ fontSize: 11 }}>Scope</Text>
                <Space size={4} wrap>
                  <GlobalOutlined style={{ color: "#1677ff" }} />
                  <Text strong>{scopeName}</Text>
                </Space>
                <Tag color={hqAll ? "default" : "blue"} style={{ margin: 0, marginTop: 2 }}>
                  {hqAll ? "View only" : "Acting as this branch"}
                </Tag>
              </Space>
            </Col>
            {[
              { key: "outbound", title: "Outbound (ready)", value: stats.outbound, color: "#fa8c16" },
              { key: "open_trs", title: "Open TRs (loading)", value: stats.open_trs ?? 0, color: "#1677ff" },
              { key: "in_transit", title: "In transit", value: stats.in_transit, color: "#722ed1" },
              {
                key: "dispatched_today",
                title: "TRs sent today",
                value: stats.dispatched_today ?? 0,
                suffix: stats.dispatched_today_parcels ? `/ ${stats.dispatched_today_parcels} pcs` : null,
                color: "#13c2c2",
              },
              {
                key: "received_today",
                title: "TRs received today",
                value: stats.received_today ?? 0,
                suffix: stats.received_today_parcels ? `/ ${stats.received_today_parcels} pcs` : null,
                color: "#52c41a",
              },
            ].map((item) => (
              <Col key={item.key} xs={12} sm={8} md={{ flex: "1 1 0" }}>
                <Statistic
                  title={<Text type="secondary" style={{ fontSize: 11 }}>{item.title}</Text>}
                  value={item.value}
                  suffix={item.suffix ? <span style={{ fontSize: 12, color: "#8c8c8c" }}>{item.suffix}</span> : null}
                  loading={statsLoading}
                  valueStyle={{ fontSize: 20, fontWeight: 600, color: item.color }}
                />
              </Col>
            ))}
          </Row>
          {hqAll ? (
            <Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 4 }}>
              Viewing every branch. Outbound is grouped by sending branch and next hop. Pick a branch to create, dispatch or receive TRs as that branch.
            </Text>
          ) : null}
        </Card>
      ) : null}

      {/* Filters Row */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 12 }} gutter={[12, 12]}>
        <Col>
          {/* Date Range Filter (for Completed and History) */}
          {!(activeParentTab === "transferOut" && activeSubTab === "process") && (
            <RangePicker
              value={dateRange}
              onChange={setDateRange}
              placeholder={["From date", "To date"]}
            />
          )}
        </Col>
        <Col>
          {/* Branch Selector (for Admin users to override branch scope) */}
          {isHq ? (
            <Space size={6}>
              <Text strong style={{ fontSize: 12 }}>Branch</Text>
              <Select
                value={selectedBranchId ?? "all"}
                onChange={(value) => setSelectedBranchId(!value || value === "all" ? null : value)}
                style={{ width: 280 }}
                showSearch
                optionFilterProp="label"
                loading={branchesLoading}
                options={[
                  { value: "all", label: "All branches" },
                  ...branches.map((branch) => ({
                    value: branch.id,
                    label: `${branch.name} (${branch.code || branch.id})`,
                  })),
                ]}
              />
            </Space>
          ) : branches.length > 0 && (
            <Select
              value={selectedBranchId}
              onChange={(value) => setSelectedBranchId(value || null)}
              style={{ width: 220 }}
              placeholder="Select branch to manage"
              allowClear
              loading={branchesLoading}
              options={branches.map((branch) => ({
                value: branch.id,
                label: `${branch.name} (${branch.code || branch.id})`,
              }))}
            />
          )}
        </Col>
        <Col>
          {/* Current-status filter (Received / History) */}
          {(((activeParentTab === "transferIn" && activeSubTab === "received") && receivedView === "parcel") ||
            activeParentTab === "history") && (
            <Space wrap>
              {activeParentTab === "history" && (
                <Select
                  value={historyDirection}
                  onChange={setHistoryDirection}
                  style={{ width: 160 }}
                  options={[
                    { value: "all", label: "Sent + Received" },
                    { value: "sent", label: "Sent only" },
                    { value: "received", label: "Received only" },
                  ]}
                />
              )}
              {(!((activeParentTab === "history" && historyView === "tr"))) && (
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
                style={{ width: 200 }}
              >
                <Option value="all">All current statuses</Option>
                <Option value="sorted_for_transfer">Ready to dispatch</Option>
                <Option value="in_transit">In Transit</Option>
                <Option value="received_at_transit_hub">At transit hub</Option>
                <Option value="received_at_destination_branch">Received at destination</Option>
                <Option value="sorted_for_delivery">Sorted for delivery</Option>
                <Option value="assigned_to_rider">Assigned to rider</Option>
                <Option value="out_for_delivery">Out for delivery</Option>
                <Option value="delivered">Delivered</Option>
                <Option value="delivery_failed">Delivery failed</Option>
              </Select>
              )}
            </Space>
          )}
        </Col>
      </Row>

      {/* Bulk Action Bar (Outbound) */}
      {(activeParentTab === "transferOut" && activeSubTab === "process") && can?.("transfers.dispatch") && !hqAll && selectedRowKeys.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            background: "#fff7e6",
            border: "1px solid #ffd591",
            borderRadius: 8,
            padding: "8px 12px",
            marginBottom: 8,
          }}
        >
          <Space size={8}>
            <Badge count={selectedRowKeys.length} style={{ background: "#fa8c16" }} />
            <Text strong style={{ fontSize: 13 }}>{selectedRowKeys.length} selected</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {viewMode === "next_hop"
                ? (selectedNextHop ? `One TR → ${selectedNextHop.nextHopName}` : "Create TR to next hop")
                : "Dispatch on selected transfer route"}
            </Text>
          </Space>
          <Space>
            <Button size="small" onClick={() => setSelectedRowKeys([])}>Clear</Button>
            <Button
              size="small"
              icon={<CompassOutlined />}
              onClick={() => {
                const selected = outboundRows.filter((s) => selectedRowKeys.includes(s.id));
                setAssignRouteModal({
                  open: true,
                  shipments: selected.length ? selected : selectedRowKeys.map((id) => ({ id })),
                });
              }}
            >
              Assign Route
            </Button>
            {viewMode === "next_hop" ? (
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                loading={submitting}
                onClick={() => handleDispatchNextHop(selectedNextHop)}
                disabled={!selectedNextHop || selectedRowKeys.length === 0}
              >
                {selectedNextHop ? `Create TR to ${selectedNextHop.nextHopName}` : "Create TR"}
              </Button>
            ) : (
              <Tooltip
                title={
                  !selectedTransferRouteId
                    ? "Select a transfer route card first"
                    : "Dispatch selected parcels to the route NEXT hop"
                }
              >
                <Button
                  type="primary"
                  size="small"
                  icon={<SendOutlined />}
                  loading={submitting}
                  onClick={handleBulkDispatch}
                  disabled={!selectedTransferRouteId || selectedRowKeys.length === 0}
                >
                  Dispatch selected
                </Button>
              </Tooltip>
            )}
          </Space>
        </div>
      )}

      {/* Tabs */}
      <Tabs
        activeKey={activeParentTab}
        destroyInactiveTabPane={true}
        onChange={(k) => {
          setActiveParentTab(k);
          setActiveSubTab("process");
        }}
        items={tabItems}
      />

      {/* Timeline Modal */}
      <TimelineModal
        open={timelineModal.open}
        shipment={timelineModal.shipment}
        onClose={() => setTimelineModal({ open: false, shipment: null })}
      />

      <TransferDispatchModal
        open={dispatchDlg.open}
        nextHopName={dispatchDlg.nextHopName}
        nextHopId={dispatchDlg.nextHopId}
        fromLabel={dispatchDlg.fromLabel}
        shipments={dispatchDlg.shipments}
        transferNumber={dispatchDlg.transferNumber}
        allowHold={dispatchDlg.allowHold}
        branchId={selectedBranchId}
        submitting={submitting}
        onCancel={() => closeDispatch(null)}
        onSubmit={(meta) => closeDispatch(meta)}
      />

      <OpenTrManager
        open={trManager.open}
        containerId={trManager.id}
        branchId={selectedBranchId}
        onClose={() => setTrManager({ open: false, id: null })}
        onChanged={() => {
          setTrReloadKey((k) => k + 1);
          loadData();
        }}
        onDispatch={(c) => {
          setTrManager({ open: false, id: null });
          if (c) handleDispatchOpenTr(c);
        }}
      />

      <AssignTransferRouteModal
        open={assignRouteModal.open}
        shipments={assignRouteModal.shipments}
        availableRoutes={availableRoutes}
        branchId={selectedBranchId}
        onCancel={() => setAssignRouteModal({ open: false, shipments: [] })}
        onSuccess={async () => {
          setSelectedRowKeys([]);
          setTrReloadKey((k) => k + 1);
          await refresh();
        }}
      />

    </div>
  );
}


