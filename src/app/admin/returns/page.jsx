"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Button,
  Card,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  CarOutlined,
  ReloadOutlined,
  SearchOutlined,
  RollbackOutlined,
  InboxOutlined,
  ShopOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  StopOutlined,
  SendOutlined,
  UnorderedListOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import AreaAssignmentMap from "@/features/routing/AreaAssignmentMap";
import AdminPageHeader from "@/components/admin/ui/AdminPageHeader";
import StatCard, { StatCardGrid } from "@/components/admin/ui/StatCard";
import ReturnRunBoard from "@/components/admin/return-runs/ReturnRunBoard";
import { useShipmentDrawer } from "@/components/admin/shipments/ShipmentDrawerProvider";
import { getShipments } from "@/services/admin/shipmentService";
import { createReturnRun } from "@/services/admin/returnRunService";
import {
  initiateShipmentReturn,
  markShipmentReturnedToOrigin,
  markShipmentReturnedToMerchant,
} from "@/services/merchant/merchantShipmentService";
import api from "@/lib/api";
import { refreshMenuBadges } from "@/hooks/useMenuBadges";
import { formatMerchantLabel } from "@/lib/merchantLabel";
import { exportToCsv } from "@/utils/csvHelper";
import { parcelTypeColor, parcelWeightKg } from "@/utils/parcelHandling";

const { Text } = Typography;

const ALL_STATUSES = [
  "return_initiated",
  "returned_to_origin",
  "returned_to_merchant",
  "cancelled",
];

const STATUS_TABS = [
  { key: "all", label: "All", statuses: ALL_STATUSES, countKey: "total" },
  { key: "initiated", label: "Return Initiated", statuses: ["return_initiated"], countKey: "initiated" },
  { key: "at_hub", label: "At Branch / Hub", statuses: ["returned_to_origin"], countKey: "atHub" },
  { key: "completed", label: "Returned to Store", statuses: ["returned_to_merchant"], countKey: "completed" },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"], countKey: "cancelled" },
];

const STATUS_META = {
  return_initiated: { label: "Return Initiated", color: "orange", hex: "#d97706" },
  returned_to_origin: { label: "At Branch Hub", color: "cyan", hex: "#0891b2" },
  returned_to_merchant: { label: "Returned to Store", color: "green", hex: "#16a34a" },
  cancelled: { label: "Cancelled", color: "red", hex: "#cf1322" },
};

export default function AdminReturnsPage() {
  const { openShipment } = useShipmentDrawer();
  const [statusTab, setStatusTab] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [viewMode, setViewMode] = useState("list"); // list | runs
  const [runsRefreshTick, setRunsRefreshTick] = useState(0);
  const [selectedReturnIds, setSelectedReturnIds] = useState([]);
  const [creatingBulkRun, setCreatingBulkRun] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [handoverModal, setHandoverModal] = useState({
    open: false,
    shipment: null,
    mode: "pickup_rider",
    receiverName: "",
    remarks: "",
    submitting: false,
  });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 15, total: 0 });
  const [stats, setStats] = useState({
    total: 0,
    initiated: 0,
    atHub: 0,
    completed: 0,
    cancelled: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab && STATUS_TABS.some((t) => t.key === tab)) {
      setStatusTab(tab);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  const loadData = useCallback(
    async (page = 1, pageSize = 15) => {
      setLoading(true);
      try {
        const activeTab = STATUS_TABS.find((t) => t.key === statusTab);
        const statuses = activeTab?.statuses || ALL_STATUSES;
        const res = await getShipments({
          status: statuses.join(","),
          search: debouncedSearch || undefined,
          page,
          per_page: pageSize,
          with_counts: 1,
        });

        const list = res.list || [];
        setRows(list);
        setPagination({
          current: res.currentPage || page,
          pageSize: res.pageSize || pageSize,
          total: res.total ?? list.length,
        });

        const sc = res.statusCounts || {};
        const initiated = Number(sc.return_initiated || 0);
        const atHub = Number(sc.returned_to_origin || 0);
        const completed = Number(sc.returned_to_merchant || 0);
        const cancelled = Number(sc.cancelled || 0);

        setStats({
          total: initiated + atHub + completed + cancelled,
          initiated,
          atHub,
          completed,
          cancelled,
        });
      } catch (e) {
        message.error(e?.response?.data?.message || "Could not load returns & cancellations.");
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [statusTab, debouncedSearch]
  );

  useEffect(() => {
    loadData(1, pagination.pageSize);
  }, [loadData]);

  const handleExport = () => {
    exportToCsv({
      filename: `returns_and_cancellations_${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { key: "tracking_number", header: "Tracking" },
        { key: "merchant_name", header: "Merchant" },
        { key: "receiver_name", header: "Customer" },
        { key: "receiver_phone", header: "Phone" },
        { key: "status", header: "Status" },
        { key: "reason", header: "Reason" },
        { key: "created_at", header: "Date" },
      ],
      data: rows.map((r) => ({
        ...r,
        merchant_name: r.merchant?.name || "",
        reason: r.return_reason || r.cancel_reason || r.failure_reason || r.remarks || "",
      })),
    });
  };

  const handleReceiveAtOrigin = async (record) => {
    setActionBusyId(record.id);
    try {
      await markShipmentReturnedToOrigin(record.id, {
        remarks: "Received back at origin branch.",
      });
      message.success(`${record.tracking_number} marked as received at origin branch.`);
      loadData(pagination.current, pagination.pageSize);
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || e?.message || "Could not mark received at origin.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleInitiateRto = async (record) => {
    setActionBusyId(record.id);
    try {
      await initiateShipmentReturn(record.id, {
        reason: record.cancel_reason || "Cancelled after pickup — return to store.",
      });
      message.success(`Return initiated for ${record.tracking_number}.`);
      loadData(pagination.current, pagination.pageSize);
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || e?.message || "Could not initiate return.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReopenPickup = async (record) => {
    setActionBusyId(record.id);
    try {
      await api.post(`/admin/shipments/${record.id}/reopen-pickup`);
      message.success(`${record.tracking_number} re-opened for pickup.`);
      loadData(pagination.current, pagination.pageSize);
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || e?.message || "Could not re-open for pickup.");
    } finally {
      setActionBusyId(null);
    }
  };

  const openHandoverModal = (record) => {
    setHandoverModal({
      open: true,
      shipment: record,
      mode: "pickup_rider",
      receiverName: record.merchant?.name || record.sender_name || "",
      remarks: "",
      submitting: false,
    });
  };

  const submitHandover = async () => {
    const s = handoverModal.shipment;
    if (!s) return;
    const modeLabel =
      handoverModal.mode === "pickup_rider"
        ? "Returned via next pickup rider"
        : handoverModal.mode === "return_rider"
          ? "Returned via assigned return rider"
          : "Collected at branch by store";
    const fullRemarks = [modeLabel, handoverModal.remarks?.trim()].filter(Boolean).join(" — ");

    setHandoverModal((prev) => ({ ...prev, submitting: true }));
    try {
      await markShipmentReturnedToMerchant(s.id, {
        receiver_name: handoverModal.receiverName?.trim() || s.merchant?.name || "Store staff",
        remarks: fullRemarks,
      });
      message.success(`${s.tracking_number} handed over to store.`);
      setHandoverModal({
        open: false,
        shipment: null,
        mode: "pickup_rider",
        receiverName: "",
        remarks: "",
        submitting: false,
      });
      loadData(pagination.current, pagination.pageSize);
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || e?.message || "Could not complete handover.");
      setHandoverModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const columns = [
    {
      title: "Tracking",
      key: "tracking",
      render: (_, r) => {
        const isCancelled = r.status === "cancelled";
        return (
          <Space direction="vertical" size={2}>
            <a
              onClick={() => openShipment(r.id)}
              style={{
                fontWeight: 700,
                fontFamily: "monospace",
                color: isCancelled ? "#cf1322" : "#0891b2",
              }}
            >
              {r.tracking_number || `#${r.id}`}
            </a>
            <Text type="secondary" style={{ fontSize: 11 }}>
              ID #{r.id} · {r.created_at?.slice(0, 10)}
            </Text>
            {(r.parcel_type || parcelWeightKg(r) > 0) && (
              <Space size={4} wrap>
                {r.parcel_type && (
                  <Tag color={parcelTypeColor(r.parcel_type)} style={{ margin: 0, fontSize: 10.5 }}>
                    {String(r.parcel_type).replace(/_/g, " ")}
                  </Tag>
                )}
                {parcelWeightKg(r) > 0 && (
                  <Tag style={{ margin: 0, fontSize: 10.5 }}>{parcelWeightKg(r)} kg</Tag>
                )}
              </Space>
            )}
          </Space>
        );
      },
    },
    {
      title: "Route & Custody",
      key: "route_custody",
      render: (_, r) => {
        const originName = r.origin_branch?.name || "Origin";
        const destName = r.destination_branch?.name || "Destination";
        const currentName = r.current_branch?.name || null;
        const isTransfer =
          r.origin_branch_id &&
          r.destination_branch_id &&
          Number(r.origin_branch_id) !== Number(r.destination_branch_id);
        const needsReverseTr =
          r.status === "return_initiated" &&
          r.current_branch_id &&
          r.origin_branch_id &&
          Number(r.current_branch_id) !== Number(r.origin_branch_id);

        return (
          <Space direction="vertical" size={2}>
            <Space size={4} wrap>
              <Tag color={isTransfer ? "orange" : "green"} style={{ margin: 0, fontSize: 10.5 }}>
                {isTransfer ? "Inter-Branch Transfer" : "Last-Mile"}
              </Tag>
              {needsReverseTr && (
                <Link href="/admin/transfers">
                  <Tag color="volcano" style={{ margin: 0, fontSize: 10.5, cursor: "pointer" }}>
                    Needs Reverse TR →
                  </Tag>
                </Link>
              )}
            </Space>
            <Text style={{ fontSize: 11.5 }}>
              {originName} → {destName}
            </Text>
            {currentName ? (
              <Text type="secondary" style={{ fontSize: 11 }}>
                At: <strong>{currentName}</strong>
              </Text>
            ) : (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Not at branch
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: "Store / Merchant",
      key: "merchant",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{formatMerchantLabel(r.merchant || r)}</Text>
          {r.merchant?.phone && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              📞 {r.merchant.phone}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Customer & Destination",
      key: "receiver",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text>{r.receiver_name || "Unknown"}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            📍 {r.receiver_area || r.receiver_city || r.delivery_address || "No address"}
          </Text>
        </Space>
      ),
    },
    {
      title: "Reason",
      key: "reason",
      render: (_, r) => {
        const isCancelled = r.status === "cancelled";
        const reason =
          r.return_reason ||
          r.cancel_reason ||
          r.failure_reason ||
          r.remarks ||
          (isCancelled ? "Order cancelled" : "Customer refused / unreachable");
        return (
          <div style={{ maxWidth: 240 }}>
            <Text style={{ fontSize: 12, color: isCancelled ? "#dc2626" : "#991b1b" }}>
              {reason}
            </Text>
          </div>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (st, r) => {
        const meta = STATUS_META[st] || { label: st || "Return", color: "orange" };
        const hasCustody = Boolean(r.current_branch_id || r.picked_up_at);
        const isTransfer =
          r.origin_branch_id &&
          r.destination_branch_id &&
          Number(r.origin_branch_id) !== Number(r.destination_branch_id);
        const needsReverseTr =
          st === "return_initiated" &&
          r.current_branch_id &&
          r.origin_branch_id &&
          Number(r.current_branch_id) !== Number(r.origin_branch_id);

        let stageLabel = meta.label;
        let nextHint = "";
        if (st === "cancelled") {
          stageLabel = hasCustody ? "Cancelled After Pickup" : "Cancelled Before Pickup";
          nextHint = hasCustody
            ? "Physical parcel at branch — click Return to Store"
            : "No physical parcel — record only";
        } else if (st === "return_initiated") {
          nextHint = needsReverseTr
            ? `Dispatch reverse TR to ${r.origin_branch?.name || "origin"}`
            : "Click Receive at Origin when parcel arrives";
        } else if (st === "returned_to_origin") {
          nextHint = "Tick for Return Run (RR) or click Handover to Store";
        } else if (st === "returned_to_merchant") {
          nextHint = "Completed — handed back to store";
        }

        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color} style={{ margin: 0 }}>{stageLabel}</Tag>
            {nextHint && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {nextHint}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, r) => (
        <Space size={6} wrap>
          {r.status === "return_initiated" && (
            <Popconfirm
              title="Mark received at origin branch?"
              description="Confirm this parcel has arrived back at the origin branch."
              onConfirm={() => handleReceiveAtOrigin(r)}
            >
              <Button
                size="small"
                type="primary"
                ghost
                loading={actionBusyId === r.id}
                icon={<InboxOutlined />}
              >
                Receive at Origin
              </Button>
            </Popconfirm>
          )}
          {r.status === "returned_to_origin" && (
            <Button
              size="small"
              type="primary"
              style={{ background: "#0891b2", borderColor: "#0891b2" }}
              icon={<SendOutlined />}
              onClick={() => openHandoverModal(r)}
            >
              Handover to Store
            </Button>
          )}
          {r.status === "cancelled" && (r.current_branch_id || r.picked_up_at) && (
            <Popconfirm
              title="Initiate return to store?"
              description="Queue this cancelled parcel for reverse transit / store handover."
              onConfirm={() => handleInitiateRto(r)}
            >
              <Button
                size="small"
                loading={actionBusyId === r.id}
                icon={<RollbackOutlined />}
              >
                Return to Store
              </Button>
            </Popconfirm>
          )}
          {r.status === "cancelled" && !r.current_branch_id && !r.picked_up_at && (
            <Popconfirm
              title="Re-open for new pickup?"
              description="Moves this cancelled shipment back to Awaiting Pickup."
              onConfirm={() => handleReopenPickup(r)}
            >
              <Button
                size="small"
                type="primary"
                ghost
                loading={actionBusyId === r.id}
                icon={<ReloadOutlined />}
              >
                Re-open for Pickup
              </Button>
            </Popconfirm>
          )}
          <Button size="small" onClick={() => openShipment(r.id)}>
            Open Details
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 16, background: "#f7f8fa", minHeight: "100%" }}>
      <AdminPageHeader
        title="Returns & Cancellations"
        subtitle="Manage reverse logistics (RTO), Return Runs (RR), merchant returns, and cancelled shipments"
        actions={
          <Space wrap size={6}>
            <Segmented
              size="small"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { label: <Space size={4}><EnvironmentOutlined /><span>Routing Map</span></Space>, value: "map" },
                { label: <Space size={4}><UnorderedListOutlined /><span>Returns & Cancellations</span></Space>, value: "list" },
                { label: <Space size={4}><CarOutlined /><span>Return Runs (RR)</span></Space>, value: "runs" },
              ]}
            />
            {selectedReturnIds.length > 0 && viewMode !== "runs" && (
              <Button
                size="small"
                type="primary"
                style={{ background: "#0891b2", borderColor: "#0891b2" }}
                icon={<CarOutlined />}
                loading={creatingBulkRun}
                onClick={async () => {
                  setCreatingBulkRun(true);
                  try {
                    const run = await createReturnRun({ shipment_ids: selectedReturnIds });
                    message.success(`Return Run ${run?.run_number || ""} created with ${selectedReturnIds.length} parcel(s).`);
                    setSelectedReturnIds([]);
                    setViewMode("runs");
                    setRunsRefreshTick((t) => t + 1);
                    refreshMenuBadges();
                  } catch (e) {
                    message.error(e?.response?.data?.message || "Could not create Return Run.");
                  } finally {
                    setCreatingBulkRun(false);
                  }
                }}
              >
                Create Return Run ({selectedReturnIds.length})
              </Button>
            )}
            <Button size="small" icon={<DownloadOutlined />} onClick={handleExport} disabled={!rows.length}>
              Export CSV
            </Button>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              loading={loading}
              onClick={() => {
                loadData(pagination.current, pagination.pageSize);
                setRunsRefreshTick((t) => t + 1);
                refreshMenuBadges();
              }}
            >
              Refresh
            </Button>
          </Space>
        }
      />

      {viewMode === "runs" ? (
        <ReturnRunBoard
          refreshTick={runsRefreshTick}
          onRunsChanged={() => loadData(pagination.current, pagination.pageSize)}
        />
      ) : viewMode === "map" ? (
        <AreaAssignmentMap
          title="Coverage map · returns"
          loading={loading}
          selectedIds={selectedReturnIds}
          onSelectionChange={(ids) => setSelectedReturnIds(ids)}
          onOpenStop={(id) => {
            const row = rows.find((r) => r.id === id);
            if (row) openShipment(row.id);
          }}
          stops={rows.map((row) => ({
            id: row.id,
            title: row.tracking_number || `#${row.id}`,
            merchantName: row.merchant?.name || "",
            merchantPhone: row.merchant?.phone || "",
            subtitle: [row.receiver_name, row.status?.replace(/_/g, " ")].filter(Boolean).join(" · "),
            area: row.merchant?.area || row.receiver_area || row.receiver_city || "Unknown area",
            address: row.merchant?.address || row.delivery_address || row.receiver_address || "",
            lat: row.merchant?.latitude || row.pickup_lat || row.delivery_lat,
            lng: row.merchant?.longitude || row.pickup_lng || row.delivery_lng,
            status: row.status,
            statusLabel: String(row.status || "").replace(/_/g, " "),
            color: row.status === "return_to_merchant" ? "#d97706" : "#0891b2",
          }))}
        />
      ) : (
        <>

      <StatCardGrid columns={5} style={{ marginBottom: 16 }}>
        <StatCard
          label="Total"
          value={stats.total}
          icon={<RollbackOutlined style={{ color: "#d97706" }} />}
          accentColor="#d97706"
        />
        <StatCard
          label="Return Initiated"
          value={stats.initiated}
          icon={<InboxOutlined style={{ color: "#ea580c" }} />}
          accentColor="#ea580c"
        />
        <StatCard
          label="At Branch / Hub"
          value={stats.atHub}
          icon={<ShopOutlined style={{ color: "#0891b2" }} />}
          accentColor="#0891b2"
        />
        <StatCard
          label="Returned to Store"
          value={stats.completed}
          icon={<CheckCircleOutlined style={{ color: "#16a34a" }} />}
          accentColor="#16a34a"
        />
        <StatCard
          label="Cancelled"
          value={stats.cancelled}
          icon={<StopOutlined style={{ color: "#cf1322" }} />}
          accentColor="#cf1322"
        />
      </StatCardGrid>

      <Card className="admin-card" style={{ marginBottom: 12 }}>
        <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
          <Space wrap>
            <Input
              allowClear
              prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
              placeholder="Search tracking, merchant, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 280 }}
            />
          </Space>
          <Space wrap size={6}>
            {STATUS_TABS.map((tab) => {
              const active = statusTab === tab.key;
              const count = stats[tab.countKey] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusTab(tab.key)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 12px",
                    borderRadius: 999,
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    color: active ? "#fff" : "#4b5563",
                    background: active ? (tab.key === "cancelled" ? "#cf1322" : "#0891b2") : "#f5f6f8",
                    border: `1px solid ${active ? (tab.key === "cancelled" ? "#cf1322" : "#0891b2") : "#eef0f2"}`,
                  }}
                >
                  <span>{tab.label}</span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "0 6px",
                      borderRadius: 999,
                      background: active ? "rgba(255,255,255,0.2)" : "#e5e7eb",
                      color: active ? "#fff" : "#374151",
                    }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </Space>
        </Space>
      </Card>

      <Card className="admin-card">
        <Table
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={rows}
          loading={loading}
          rowSelection={{
            selectedRowKeys: selectedReturnIds,
            onChange: setSelectedReturnIds,
            getCheckboxProps: (r) => ({
              disabled: r.status !== "returned_to_origin",
            }),
          }}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            total: pagination.total,
            showSizeChanger: true,
            onChange: (p, ps) => loadData(p, ps),
          }}
        />
      </Card>
      </>
      )}

      <Modal
        title={`Handover Returned Parcel · ${handoverModal.shipment?.tracking_number || ""}`}
        open={handoverModal.open}
        onCancel={() => setHandoverModal((prev) => ({ ...prev, open: false }))}
        onOk={submitHandover}
        okText="Confirm Returned to Store"
        confirmLoading={handoverModal.submitting}
        destroyOnClose
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <div>
            <Text strong style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
              Handover Method
            </Text>
            <Radio.Group
              value={handoverModal.mode}
              onChange={(e) => setHandoverModal((prev) => ({ ...prev, mode: e.target.value }))}
            >
              <Space direction="vertical" size={6}>
                <Radio value="pickup_rider">Next Pickup Rider (deliver during upcoming store pickup)</Radio>
                <Radio value="return_rider">Assigned Return Rider</Radio>
                <Radio value="store_walkin">Store Walk-in Collection at Branch</Radio>
              </Space>
            </Radio.Group>
          </div>
          <div>
            <Text strong style={{ display: "block", marginBottom: 4, fontSize: 12 }}>
              Received By (Store / Rider Name)
            </Text>
            <Input
              placeholder="e.g. Store manager or rider name"
              value={handoverModal.receiverName}
              onChange={(e) => setHandoverModal((prev) => ({ ...prev, receiverName: e.target.value }))}
            />
          </div>
          <div>
            <Text strong style={{ display: "block", marginBottom: 4, fontSize: 12 }}>
              Remarks (optional)
            </Text>
            <Input.TextArea
              rows={2}
              placeholder="Optional handover notes..."
              value={handoverModal.remarks}
              onChange={(e) => setHandoverModal((prev) => ({ ...prev, remarks: e.target.value }))}
            />
          </div>
        </Space>
      </Modal>
    </div>
  );
}
