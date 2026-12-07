"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Col,
  Descriptions,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  CarOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  UserSwitchOutlined,
} from "@ant-design/icons";
import {
  assignReturnRunRider,
  closeReturnRun,
  completeAllReturnRunItems,
  createReturnRun,
  getReadyReturnShipments,
  getReturnRun,
  getReturnRunRiders,
  getReturnRuns,
  markReturnRunItemFailed,
  markReturnRunItemReturned,
  startReturnRun,
} from "@/services/admin/returnRunService";
import { refreshMenuBadges } from "@/hooks/useMenuBadges";

const { Text } = Typography;

const RUN_STATUS_META = {
  open: { label: "Open", color: "default" },
  assigned: { label: "Assigned", color: "purple" },
  in_progress: { label: "In Progress", color: "blue" },
  completed: { label: "Completed", color: "green" },
  closed: { label: "Closed", color: "default" },
  cancelled: { label: "Cancelled", color: "red" },
};

const ITEM_STATUS_META = {
  queued: { label: "Queued", color: "default" },
  in_progress: { label: "Out for Return", color: "blue" },
  returned: { label: "Returned to Store", color: "green" },
  failed: { label: "Failed", color: "red" },
  removed: { label: "Removed", color: "default" },
};

export default function ReturnRunBoard({ refreshTick = 0, onRunsChanged = null }) {
  const [runs, setRuns] = useState([]);
  const [stats, setStats] = useState({ ready: 0, by_status: {}, today_returned: 0 });
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("active");
  const [search, setSearch] = useState("");

  // Create RR modal
  const [createOpen, setCreateOpen] = useState(false);
  const [readyList, setReadyList] = useState([]);
  const [readyLoading, setReadyLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [riders, setRiders] = useState([]);
  const [createRiderId, setCreateRiderId] = useState(null);
  const [createVehicleType, setCreateVehicleType] = useState("bike");
  const [createNotes, setCreateNotes] = useState("");
  const [creating, setCreating] = useState(false);

  // Detail modal
  const [detailRun, setDetailRun] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assignRiderId, setAssignRiderId] = useState(null);
  const [failModal, setFailModal] = useState({ open: false, item: null, reason: "" });

  const loadRuns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getReturnRuns({ status: statusFilter, search: search.trim() || undefined });
      const list = res?.runs?.data || [];
      setRuns(Array.isArray(list) ? list : []);
      setStats(res?.stats || { ready: 0, by_status: {}, today_returned: 0 });
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not load Return Runs.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns, refreshTick]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    setSelectedIds([]);
    setCreateRiderId(null);
    setCreateNotes("");
    setReadyLoading(true);
    try {
      const [ready, riderList] = await Promise.all([
        getReadyReturnShipments(),
        getReturnRunRiders(),
      ]);
      setReadyList(Array.isArray(ready) ? ready : []);
      setRiders(Array.isArray(riderList) ? riderList : []);
    } finally {
      setReadyLoading(false);
    }
  };

  const handleCreateRun = async () => {
    if (!selectedIds.length) {
      message.warning("Select at least one Returned-to-Origin parcel.");
      return;
    }
    setCreating(true);
    try {
      const created = await createReturnRun({
        shipment_ids: selectedIds,
        rider_user_id: createRiderId || undefined,
        vehicle_type: createVehicleType,
        notes: createNotes.trim() || undefined,
      });
      message.success(`Return Run ${created?.run_number || ""} created.`);
      setCreateOpen(false);
      loadRuns();
      onRunsChanged?.();
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not create Return Run.");
    } finally {
      setCreating(false);
    }
  };

  const openDetailModal = async (runId) => {
    setDetailLoading(true);
    try {
      const [run, riderList] = await Promise.all([
        getReturnRun(runId),
        riders.length ? Promise.resolve(riders) : getReturnRunRiders(),
      ]);
      setDetailRun(run);
      setAssignRiderId(run?.rider_user_id || null);
      if (!riders.length) setRiders(Array.isArray(riderList) ? riderList : []);
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not load Return Run.");
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    try {
      const updated = await fn();
      setDetailRun(updated);
      message.success(successMsg);
      loadRuns();
      onRunsChanged?.();
      refreshMenuBadges();
    } catch (e) {
      message.error(e?.response?.data?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const activeRunsCount =
    Number(stats?.by_status?.open || 0) +
    Number(stats?.by_status?.assigned || 0) +
    Number(stats?.by_status?.in_progress || 0);

  return (
    <div>
      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        <Col xs={12} md={6}>
          <div className="admin-kpi-tile admin-kpi-tile--info">
            <Statistic title="Ready for Return Run" value={stats.ready ?? 0} />
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="admin-kpi-tile admin-kpi-tile--warning">
            <Statistic title="Active Return Runs" value={activeRunsCount} />
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="admin-kpi-tile admin-kpi-tile--success">
            <Statistic title="Completed Runs" value={Number(stats?.by_status?.completed || 0)} />
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="admin-kpi-tile admin-kpi-tile--success">
            <Statistic title="Today Returned to Store" value={stats.today_returned ?? 0} />
          </div>
        </Col>
      </Row>

      <Card className="admin-card" size="small" style={{ marginBottom: 12 }}>
        <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
          <Space wrap>
            <Radio.Group value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} buttonStyle="solid" size="small">
              <Radio.Button value="active">Active</Radio.Button>
              <Radio.Button value="open">Open</Radio.Button>
              <Radio.Button value="assigned">Assigned</Radio.Button>
              <Radio.Button value="in_progress">In Progress</Radio.Button>
              <Radio.Button value="completed">Completed</Radio.Button>
              <Radio.Button value="closed">Closed</Radio.Button>
              <Radio.Button value="all">All</Radio.Button>
            </Radio.Group>
            <Input
              allowClear
              size="small"
              placeholder="Search RR number or rider..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 220 }}
            />
          </Space>
          <Space size={6}>
            <Button
              size="small"
              type="primary"
              style={{ background: "#0891b2", borderColor: "#0891b2" }}
              icon={<PlusOutlined />}
              onClick={openCreateModal}
            >
              Create Return Run ({stats.ready ?? 0} ready)
            </Button>
            <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={loadRuns}>
              Refresh
            </Button>
          </Space>
        </Space>
      </Card>

      <Card className="admin-card">
        <Table
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={runs}
          pagination={{ pageSize: 15 }}
          columns={[
            {
              title: "Run",
              dataIndex: "run_number",
              render: (v, r) => (
                <Space direction="vertical" size={0}>
                  <a onClick={() => openDetailModal(r.id)} style={{ fontWeight: 700, color: "#0891b2" }}>
                    {v}
                  </a>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {r.branch?.name || "Origin Branch"}
                  </Text>
                </Space>
              ),
            },
            {
              title: "Rider & Vehicle",
              key: "rider",
              render: (_, r) =>
                r.rider ? (
                  <Space direction="vertical" size={0}>
                    <Text strong>{r.rider.name}</Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {r.rider.phone || ""} {r.vehicle_type ? `· ${r.vehicle_type}` : ""}
                    </Text>
                  </Space>
                ) : (
                  <Tag color="warning">Unassigned</Tag>
                ),
            },
            {
              title: "Progress",
              key: "progress",
              render: (_, r) => (
                <Space size={6}>
                  <Tag>{r.expected_count} total</Tag>
                  <Tag color="green">{r.returned_count} returned</Tag>
                  {r.failed_count > 0 && <Tag color="red">{r.failed_count} failed</Tag>}
                </Space>
              ),
            },
            {
              title: "Status",
              dataIndex: "status",
              render: (st) => {
                const m = RUN_STATUS_META[st] || { label: st, color: "default" };
                return <Tag color={m.color}>{m.label}</Tag>;
              },
            },
            {
              title: "Action",
              key: "action",
              align: "right",
              render: (_, r) => (
                <Button size="small" onClick={() => openDetailModal(r.id)}>
                  Manage Run
                </Button>
              ),
            },
          ]}
        />
      </Card>

      {/* Create Return Run Modal */}
      <Modal
        title="Create Return Run (RR)"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={handleCreateRun}
        okText={`Create Return Run (${selectedIds.length})`}
        confirmLoading={creating}
        width={780}
        destroyOnClose
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Row gutter={10}>
            <Col xs={24} md={10}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Assign rider (optional)"
                style={{ width: "100%" }}
                value={createRiderId}
                onChange={setCreateRiderId}
                options={riders.map((r) => ({
                  value: r.id,
                  label: `${r.name}${r.phone ? ` · ${r.phone}` : ""}`,
                }))}
              />
            </Col>
            <Col xs={12} md={6}>
              <Select
                value={createVehicleType}
                onChange={setCreateVehicleType}
                style={{ width: "100%" }}
                options={[
                  { value: "bike", label: "Bike" },
                  { value: "van", label: "Van" },
                  { value: "pickup", label: "Pickup" },
                ]}
              />
            </Col>
            <Col xs={12} md={8}>
              <Input
                placeholder="Notes (optional)"
                value={createNotes}
                onChange={(e) => setCreateNotes(e.target.value)}
              />
            </Col>
          </Row>

          <Table
            rowKey="id"
            size="small"
            loading={readyLoading}
            dataSource={readyList}
            pagination={{ pageSize: 8 }}
            rowSelection={{
              selectedRowKeys: selectedIds,
              onChange: setSelectedIds,
            }}
            columns={[
              { title: "Tracking", dataIndex: "tracking_number", render: (v) => <Text strong>{v}</Text> },
              { title: "Store", key: "merchant", render: (_, r) => r.merchant?.name || "-" },
              { title: "Reason", key: "reason", render: (_, r) => r.return_reason || r.remarks || "Returned to origin" },
            ]}
          />
        </Space>
      </Modal>

      {/* Return Run Detail Modal */}
      <Modal
        title={
          detailRun ? (
            <Space>
              <span>Return Run {detailRun.run_number}</span>
              <Tag color={RUN_STATUS_META[detailRun.status]?.color}>
                {RUN_STATUS_META[detailRun.status]?.label || detailRun.status}
              </Tag>
            </Space>
          ) : (
            "Return Run"
          )
        }
        open={Boolean(detailRun)}
        onCancel={() => setDetailRun(null)}
        footer={null}
        width={860}
      >
        {detailRun && (
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Row gutter={[8, 8]}>
              <Col xs={8}>
                <div className="admin-kpi-tile">
                  <Statistic title="Total Parcels" value={detailRun.expected_count} />
                </div>
              </Col>
              <Col xs={8}>
                <div className="admin-kpi-tile admin-kpi-tile--success">
                  <Statistic title="Returned to Store" value={detailRun.returned_count} />
                </div>
              </Col>
              <Col xs={8}>
                <div className={`admin-kpi-tile ${detailRun.failed_count ? "admin-kpi-tile--danger" : ""}`}>
                  <Statistic title="Failed" value={detailRun.failed_count} />
                </div>
              </Col>
            </Row>

            <Descriptions size="small" bordered column={{ xs: 1, md: 2 }}>
              <Descriptions.Item label="Rider">
                {detailRun.rider ? `${detailRun.rider.name} (${detailRun.rider.phone || "-"})` : "Not assigned"}
              </Descriptions.Item>
              <Descriptions.Item label="Branch">{detailRun.branch?.name || "-"}</Descriptions.Item>
            </Descriptions>

            <Space wrap>
              {["open", "assigned"].includes(detailRun.status) && (
                <>
                  <Select
                    size="small"
                    showSearch
                    optionFilterProp="label"
                    placeholder="Choose rider"
                    style={{ width: 220 }}
                    value={assignRiderId}
                    onChange={setAssignRiderId}
                    options={riders.map((r) => ({ value: r.id, label: r.name }))}
                  />
                  <Button
                    size="small"
                    icon={<UserSwitchOutlined />}
                    disabled={!assignRiderId}
                    loading={busy}
                    onClick={() =>
                      runAction(
                        () => assignReturnRunRider(detailRun.id, { rider_user_id: assignRiderId }),
                        "Rider assigned."
                      )
                    }
                  >
                    Assign Rider
                  </Button>
                </>
              )}
              {detailRun.status === "assigned" && (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  loading={busy}
                  onClick={() => runAction(() => startReturnRun(detailRun.id), "Return Run started.")}
                >
                  Start Run
                </Button>
              )}
              {["assigned", "in_progress"].includes(detailRun.status) && (
                <Popconfirm
                  title="Mark all remaining parcels as returned to store?"
                  onConfirm={() => runAction(() => completeAllReturnRunItems(detailRun.id), "All parcels marked returned.")}
                >
                  <Button
                    size="small"
                    type="primary"
                    style={{ background: "#0891b2", borderColor: "#0891b2" }}
                    icon={<CheckCircleOutlined />}
                    loading={busy}
                  >
                    Mark All Returned to Store
                  </Button>
                </Popconfirm>
              )}
              {detailRun.status === "completed" && (
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={busy}
                  onClick={() => runAction(() => closeReturnRun(detailRun.id), "Return Run closed.")}
                >
                  Close Run
                </Button>
              )}
            </Space>

            <Table
              rowKey="id"
              size="small"
              loading={detailLoading}
              dataSource={detailRun.items || []}
              pagination={{ pageSize: 10 }}
              columns={[
                { title: "#", dataIndex: "sequence", width: 45 },
                {
                  title: "Parcel",
                  key: "parcel",
                  render: (_, item) => (
                    <Space direction="vertical" size={0}>
                      <Text strong>{item.shipment?.tracking_number || `#${item.shipment_id}`}</Text>
                      <Text type="secondary" style={{ fontSize: 11 }}>{item.merchant?.name || "-"}</Text>
                    </Space>
                  ),
                },
                {
                  title: "Status",
                  dataIndex: "status",
                  render: (st) => {
                    const m = ITEM_STATUS_META[st] || { label: st, color: "default" };
                    return <Tag color={m.color}>{m.label}</Tag>;
                  },
                },
                {
                  title: "Action",
                  key: "action",
                  align: "right",
                  render: (_, item) =>
                    ["queued", "in_progress"].includes(item.status) ? (
                      <Space size={6}>
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          loading={busy}
                          onClick={() =>
                            runAction(
                              () => markReturnRunItemReturned(detailRun.id, item.id),
                              "Marked returned to store."
                            )
                          }
                        >
                          Returned
                        </Button>
                        <Button
                          size="small"
                          danger
                          icon={<CloseCircleOutlined />}
                          onClick={() => setFailModal({ open: true, item, reason: "" })}
                        >
                          Fail
                        </Button>
                      </Space>
                    ) : (
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {item.receiver_name ? `By ${item.receiver_name}` : item.reason || "-"}
                      </Text>
                    ),
                },
              ]}
            />
          </Space>
        )}
      </Modal>

      <Modal
        title="Fail Return Stop"
        open={failModal.open}
        onCancel={() => setFailModal({ open: false, item: null, reason: "" })}
        onOk={async () => {
          if (!failModal.reason.trim()) {
            message.warning("Enter a reason.");
            return;
          }
          await runAction(
            () => markReturnRunItemFailed(detailRun.id, failModal.item.id, { reason: failModal.reason.trim() }),
            "Return stop marked failed."
          );
          setFailModal({ open: false, item: null, reason: "" });
        }}
      >
        <Input.TextArea
          rows={3}
          placeholder="e.g. Store closed / manager unavailable"
          value={failModal.reason}
          onChange={(e) => setFailModal((p) => ({ ...p, reason: e.target.value }))}
        />
      </Modal>
    </div>
  );
}
