"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import {
  CarOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DollarOutlined,
  EditOutlined,
  NodeIndexOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
  TeamOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import AdminPageHeader from "@/components/admin/ui/AdminPageHeader";
import StatCard, { StatCardGrid } from "@/components/admin/ui/StatCard";
import api from "@/lib/api";
import {
  assignTransportManifest,
  createTransportFare,
  createTransportVehicle,
  deleteTransportFare,
  deleteTransportVehicle,
  getTransportOverview,
  getTransportRoutes,
  updateTransportFare,
  updateTransportVehicle,
} from "@/services/admin/transportService";

const { Text } = Typography;

const VEHICLE_TYPES = [
  { value: "bike", label: "Bike / Motorcycle", maxParcels: 10, maxKg: 25 },
  { value: "van", label: "Delivery Van / HiAce", maxParcels: 50, maxKg: 250 },
  { value: "pickup", label: "4x4 Cargo Pickup / Bolero", maxParcels: 150, maxKg: 600 },
  { value: "truck", label: "Line-Haul Freight Truck", maxParcels: 800, maxKg: 8000 },
  { value: "bus_cargo", label: "Scheduled Bus Cargo", maxParcels: 40, maxKg: 150 },
  { value: "flight", label: "Domestic Flight Cargo", maxParcels: 60, maxKg: 200 },
  { value: "other", label: "Custom Carrier", maxParcels: 200, maxKg: 1000 },
];

const VEHICLE_STATUS_META = {
  active: { label: "Available", color: "green" },
  on_trip: { label: "On Trip", color: "blue" },
  maintenance: { label: "Maintenance", color: "orange" },
  inactive: { label: "Inactive", color: "default" },
};

const PRICING_MODES = [
  { value: "flat_trip", label: "Flat per Trip" },
  { value: "per_kg", label: "Per Kg" },
  { value: "per_parcel", label: "Per Parcel" },
  { value: "hybrid", label: "Hybrid (Base + Kg + Parcel)" },
];

export default function TransportManagementPage() {
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState({
    stats: {},
    vehicles: [],
    fares: [],
    manifests: [],
    drivers: [],
  });
  const [routeData, setRouteData] = useState({ routes: [], lanes: [] });
  const [branches, setBranches] = useState([]);

  // Vehicle modal
  const [vehicleModal, setVehicleModal] = useState({ open: false, editing: null });
  const [vehicleForm] = Form.useForm();
  const [savingVehicle, setSavingVehicle] = useState(false);

  // Fare modal
  const [fareModal, setFareModal] = useState({ open: false, editing: null });
  const [fareForm] = Form.useForm();
  const [savingFare, setSavingFare] = useState(false);

  // Manifest Assign modal
  const [assignModal, setAssignModal] = useState({ open: false, manifest: null });
  const [assignForm] = Form.useForm();
  const [savingAssign, setSavingAssign] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, rt, br] = await Promise.all([
        getTransportOverview(),
        getTransportRoutes(),
        api.get("/admin/branches", { params: { per_page: 200 } }).catch(() => ({ data: { data: [] } })),
      ]);
      setOverview({
        stats: ov?.stats || {},
        vehicles: Array.isArray(ov?.vehicles) ? ov.vehicles : [],
        fares: Array.isArray(ov?.fares) ? ov.fares : [],
        manifests: Array.isArray(ov?.manifests) ? ov.manifests : [],
        drivers: Array.isArray(ov?.drivers) ? ov.drivers : [],
      });
      setRouteData({
        routes: Array.isArray(rt?.routes) ? rt.routes : [],
        lanes: Array.isArray(rt?.lanes) ? rt.lanes : [],
      });
      const brList = br?.data?.data?.data || br?.data?.data || [];
      setBranches(Array.isArray(brList) ? brList : []);
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not load transport data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const branchOptions = branches.map((b) => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));

  const driverOptions = overview.drivers.map((d) => ({
    value: d.id,
    label: `${d.name}${d.phone ? ` · ${d.phone}` : ""}`,
  }));

  /* -------------------- Vehicle Handlers -------------------- */
  const openVehicleModal = (record = null) => {
    setVehicleModal({ open: true, editing: record });
    vehicleForm.resetFields();
    if (record) {
      vehicleForm.setFieldsValue(record);
    } else {
      vehicleForm.setFieldsValue({
        vehicle_type: "van",
        max_parcels: 50,
        max_weight_kg: 250,
        status: "active",
      });
    }
  };

  const submitVehicle = async (values) => {
    setSavingVehicle(true);
    try {
      if (vehicleModal.editing) {
        await updateTransportVehicle(vehicleModal.editing.id, values);
        message.success("Vehicle updated.");
      } else {
        await createTransportVehicle(values);
        message.success("Vehicle added to fleet.");
      }
      setVehicleModal({ open: false, editing: null });
      loadAll();
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not save vehicle.");
    } finally {
      setSavingVehicle(false);
    }
  };

  /* -------------------- Fare Handlers -------------------- */
  const openFareModal = (record = null) => {
    setFareModal({ open: true, editing: record });
    fareForm.resetFields();
    if (record) {
      fareForm.setFieldsValue(record);
    } else {
      fareForm.setFieldsValue({
        vehicle_type: "van",
        pricing_mode: "flat_trip",
        base_fare: 0,
        per_kg_rate: 0,
        per_parcel_rate: 0,
        fuel_surcharge: 0,
        is_active: true,
      });
    }
  };

  const submitFare = async (values) => {
    setSavingFare(true);
    try {
      if (fareModal.editing) {
        await updateTransportFare(fareModal.editing.id, values);
        message.success("Transport fare updated.");
      } else {
        await createTransportFare(values);
        message.success("Transport fare created.");
      }
      setFareModal({ open: false, editing: null });
      loadAll();
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not save fare.");
    } finally {
      setSavingFare(false);
    }
  };

  /* -------------------- Manifest Assign Handlers -------------------- */
  const openAssignModal = (manifest) => {
    setAssignModal({ open: true, manifest });
    assignForm.resetFields();
    assignForm.setFieldsValue({
      vehicle_number: manifest.vehicle_number || undefined,
      driver_name: manifest.driver_name || undefined,
      driver_phone: manifest.driver_phone || undefined,
      seal_number: manifest.seal_number || undefined,
      transport_cost: manifest.transport_cost ?? undefined,
    });
  };

  const submitAssign = async (values) => {
    if (!assignModal.manifest) return;
    setSavingAssign(true);
    try {
      await assignTransportManifest(assignModal.manifest.id, values);
      message.success("Vehicle, driver, and fare assigned.");
      setAssignModal({ open: false, manifest: null });
      loadAll();
    } catch (e) {
      message.error(e?.response?.data?.message || "Could not assign manifest.");
    } finally {
      setSavingAssign(false);
    }
  };

  const stats = overview.stats || {};

  /* -------------------- Columns -------------------- */
  const manifestColumns = [
    {
      title: "TR / Manifest",
      key: "manifest",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{r.transfer_number || r.manifest_number || `#${r.id}`}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {r.items_count ?? 0} parcel(s)
          </Text>
        </Space>
      ),
    },
    {
      title: "Route",
      key: "route",
      render: (_, r) => (
        <Text style={{ fontSize: 12.5 }}>
          {r.from_branch?.name || `Branch #${r.from_branch_id}`} →{" "}
          {r.to_branch?.name || `Branch #${r.to_branch_id}`}
        </Text>
      ),
    },
    {
      title: "Vehicle & Driver",
      key: "vehicle",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ fontSize: 12.5 }}>
            {r.vehicle_number || <Text type="warning">Unassigned</Text>}
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {r.driver_name || "No driver"} {r.driver_phone ? `· ${r.driver_phone}` : ""}
          </Text>
        </Space>
      ),
    },
    {
      title: "Fare (NPR)",
      dataIndex: "transport_cost",
      render: (v) => (v != null ? `NPR ${Number(v).toLocaleString()}` : "-"),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (st) => {
        const color =
          st === "received"
            ? "green"
            : ["dispatched", "in_transit"].includes(st)
              ? "blue"
              : "orange";
        return <Tag color={color}>{String(st || "open").replace(/_/g, " ").toUpperCase()}</Tag>;
      },
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, r) => (
        <Button
          size="small"
          type="primary"
          style={{ background: "#0891b2", borderColor: "#0891b2" }}
          icon={<SendOutlined />}
          onClick={() => openAssignModal(r)}
        >
          Assign Fleet & Fare
        </Button>
      ),
    },
  ];

  const vehicleColumns = [
    {
      title: "Vehicle",
      key: "name",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>
            {r.name} <Tag style={{ marginLeft: 4 }}>{r.code}</Tag>
          </Text>
          <Text type="secondary" style={{ fontSize: 11.5 }}>
            Plate: <strong>{r.plate_number}</strong> · {r.vehicle_type?.toUpperCase()}
          </Text>
        </Space>
      ),
    },
    {
      title: "Capacity",
      key: "cap",
      render: (_, r) => (
        <Text style={{ fontSize: 12 }}>
          {r.max_parcels} parcels / {r.max_weight_kg} kg
        </Text>
      ),
    },
    {
      title: "Assigned Driver",
      key: "driver",
      render: (_, r) =>
        r.driver ? (
          <Space direction="vertical" size={0}>
            <Text strong style={{ fontSize: 12.5 }}>{r.driver.name}</Text>
            <Text type="secondary" style={{ fontSize: 11 }}>{r.driver.phone || "-"}</Text>
          </Space>
        ) : (
          <Text type="secondary">Unassigned</Text>
        ),
    },
    {
      title: "Home Branch",
      key: "branch",
      render: (_, r) => r.home_branch?.name || "HQ / All",
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (st) => {
        const meta = VEHICLE_STATUS_META[st] || { label: st, color: "default" };
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, r) => (
        <Space size={6}>
          <Button size="small" icon={<EditOutlined />} onClick={() => openVehicleModal(r)}>
            Edit
          </Button>
          <Popconfirm
            title="Remove vehicle from active fleet?"
            onConfirm={async () => {
              await deleteTransportVehicle(r.id);
              message.success("Vehicle removed.");
              loadAll();
            }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const driverColumns = [
    {
      title: "Driver / Rider",
      key: "name",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{r.name}</Text>
          <Text type="secondary" style={{ fontSize: 11.5 }}>{r.phone || r.email || "-"}</Text>
        </Space>
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      render: (role) => <Tag color="blue">{String(role || "staff").replace(/_/g, " ")}</Tag>,
    },
    {
      title: "Assigned Vehicle",
      key: "vehicle",
      render: (_, r) =>
        r.vehicle ? (
          <Space size={6}>
            <Tag color="cyan">{r.vehicle.plate_number}</Tag>
            <Text style={{ fontSize: 12 }}>{r.vehicle.name}</Text>
          </Space>
        ) : (
          <Text type="secondary">No vehicle assigned</Text>
        ),
    },
  ];

  const fareColumns = [
    {
      title: "Fare Name",
      key: "name",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{r.name}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {r.from_branch?.name || "Any Origin"} → {r.to_branch?.name || "Any Destination"}
          </Text>
        </Space>
      ),
    },
    {
      title: "Vehicle Type",
      dataIndex: "vehicle_type",
      render: (v) => <Tag>{String(v || "").toUpperCase()}</Tag>,
    },
    {
      title: "Pricing",
      key: "pricing",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ fontSize: 12.5 }}>Base: NPR {Number(r.base_fare || 0).toLocaleString()}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            Mode: {r.pricing_mode} · +Kg: {r.per_kg_rate} · +Parcel: {r.per_parcel_rate} · Fuel: {r.fuel_surcharge}
          </Text>
        </Space>
      ),
    },
    {
      title: "Status",
      dataIndex: "is_active",
      render: (active) => <Tag color={active ? "green" : "default"}>{active ? "Active" : "Inactive"}</Tag>,
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, r) => (
        <Space size={6}>
          <Button size="small" icon={<EditOutlined />} onClick={() => openFareModal(r)}>
            Edit
          </Button>
          <Popconfirm
            title="Delete this fare?"
            onConfirm={async () => {
              await deleteTransportFare(r.id);
              message.success("Fare deleted.");
              loadAll();
            }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 16, background: "#f7f8fa", minHeight: "100%" }}>
      <AdminPageHeader
        title="Transport Management"
        subtitle="Manage Tukaatu fleet vehicles, drivers/riders, route fares, and inter-branch trip dispatches"
        icon={<CarOutlined />}
        actions={
          <Space wrap size={6}>
            <Button
              size="small"
              type="primary"
              style={{ background: "#0891b2", borderColor: "#0891b2" }}
              icon={<PlusOutlined />}
              onClick={() => openVehicleModal()}
            >
              Add Vehicle
            </Button>
            <Button size="small" icon={<DollarOutlined />} onClick={() => openFareModal()}>
              Add Fare
            </Button>
            <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={loadAll}>
              Refresh
            </Button>
          </Space>
        }
      />

      <StatCardGrid columns={5} style={{ marginBottom: 14 }}>
        <StatCard
          label="Fleet Vehicles"
          value={stats.total_vehicles ?? 0}
          icon={<CarOutlined style={{ color: "#0891b2" }} />}
          accentColor="#0891b2"
          hint={`${stats.active_vehicles ?? 0} available`}
        />
        <StatCard
          label="On Trip"
          value={stats.on_trip_vehicles ?? 0}
          icon={<SendOutlined style={{ color: "#2563eb" }} />}
          accentColor="#2563eb"
          hint={`${stats.maintenance_vehicles ?? 0} maintenance`}
        />
        <StatCard
          label="Drivers & Riders"
          value={stats.drivers_count ?? 0}
          icon={<TeamOutlined style={{ color: "#7c3aed" }} />}
          accentColor="#7c3aed"
        />
        <StatCard
          label="Active Fares"
          value={stats.active_fares ?? 0}
          icon={<DollarOutlined style={{ color: "#16a34a" }} />}
          accentColor="#16a34a"
        />
        <StatCard
          label="Active Routes / Lanes"
          value={`${stats.active_routes ?? 0} / ${stats.active_lanes ?? 0}`}
          icon={<NodeIndexOutlined style={{ color: "#d97706" }} />}
          accentColor="#d97706"
          hint={`${stats.in_transit_manifests ?? 0} TRs in transit`}
        />
      </StatCardGrid>

      <Card className="admin-card">
        <Tabs
          defaultActiveKey="trips"
          items={[
            {
              key: "trips",
              label: `Live Trips & TR Dispatch (${overview.manifests.length})`,
              children: (
                <Table
                  rowKey="id"
                  size="middle"
                  loading={loading}
                  columns={manifestColumns}
                  dataSource={overview.manifests}
                  pagination={{ pageSize: 12 }}
                />
              ),
            },
            {
              key: "vehicles",
              label: `Fleet Vehicles (${overview.vehicles.length})`,
              children: (
                <Table
                  rowKey="id"
                  size="middle"
                  loading={loading}
                  columns={vehicleColumns}
                  dataSource={overview.vehicles}
                  pagination={{ pageSize: 12 }}
                />
              ),
            },
            {
              key: "drivers",
              label: `Drivers & Riders (${overview.drivers.length})`,
              children: (
                <Table
                  rowKey="id"
                  size="middle"
                  loading={loading}
                  columns={driverColumns}
                  dataSource={overview.drivers}
                  pagination={{ pageSize: 15 }}
                />
              ),
            },
            {
              key: "fares",
              label: `Transport Fares (${overview.fares.length})`,
              children: (
                <Table
                  rowKey="id"
                  size="middle"
                  loading={loading}
                  columns={fareColumns}
                  dataSource={overview.fares}
                  pagination={{ pageSize: 12 }}
                />
              ),
            },
            {
              key: "routes",
              label: `Routes & Lanes (${routeData.routes.length + routeData.lanes.length})`,
              children: (
                <Space direction="vertical" size={12} style={{ width: "100%" }}>
                  <Space wrap>
                    <Link href="/admin/branch-transfer-routes">
                      <Button type="primary" ghost icon={<NodeIndexOutlined />}>
                        Manage Transfer Routes ({routeData.routes.length})
                      </Button>
                    </Link>
                    <Link href="/admin/branch-transfer-lanes">
                      <Button icon={<ToolOutlined />}>
                        Manage Transfer Lanes ({routeData.lanes.length})
                      </Button>
                    </Link>
                    <Link href="/admin/transfers">
                      <Button icon={<CheckCircleOutlined />}>Open Transfers Board</Button>
                    </Link>
                  </Space>
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={routeData.routes}
                    pagination={{ pageSize: 10 }}
                    columns={[
                      { title: "Route Name", dataIndex: "name", render: (v, r) => v || `Route #${r.id}` },
                      { title: "Code", dataIndex: "code", render: (v) => v || "-" },
                      {
                        title: "Status",
                        dataIndex: "is_active",
                        render: (v) => <Tag color={v ? "green" : "default"}>{v ? "Active" : "Inactive"}</Tag>,
                      },
                    ]}
                  />
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* Vehicle Create / Edit Modal */}
      <Modal
        title={vehicleModal.editing ? "Edit Fleet Vehicle" : "Add Fleet Vehicle"}
        open={vehicleModal.open}
        onCancel={() => setVehicleModal({ open: false, editing: null })}
        onOk={() => vehicleForm.submit()}
        confirmLoading={savingVehicle}
        destroyOnClose
      >
        <Form form={vehicleForm} layout="vertical" onFinish={submitVehicle}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="name" label="Vehicle Name / Model" rules={[{ required: true }]}>
                <Input placeholder="e.g. Tata Ace Gold" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="plate_number" label="Plate Number" rules={[{ required: true }]}>
                <Input placeholder="e.g. Ba 2 Kha 4412" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="vehicle_type" label="Vehicle Type" rules={[{ required: true }]}>
                <Select
                  options={VEHICLE_TYPES.map((v) => ({ value: v.value, label: v.label }))}
                  onChange={(val) => {
                    const found = VEHICLE_TYPES.find((x) => x.value === val);
                    if (found) {
                      vehicleForm.setFieldsValue({
                        max_parcels: found.maxParcels,
                        max_weight_kg: found.maxKg,
                      });
                    }
                  }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Status">
                <Select
                  options={Object.entries(VEHICLE_STATUS_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="max_parcels" label="Max Parcels">
                <InputNumber min={1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="max_weight_kg" label="Max Weight (kg)">
                <InputNumber min={1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="assigned_driver_id" label="Assigned Driver / Rider">
                <Select allowClear showSearch optionFilterProp="label" options={driverOptions} placeholder="Optional" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="home_branch_id" label="Home Branch">
                <Select allowClear showSearch optionFilterProp="label" options={branchOptions} placeholder="HQ / All" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="Notes">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Fare Create / Edit Modal */}
      <Modal
        title={fareModal.editing ? "Edit Transport Fare" : "Add Transport Fare"}
        open={fareModal.open}
        onCancel={() => setFareModal({ open: false, editing: null })}
        onOk={() => fareForm.submit()}
        confirmLoading={savingFare}
        destroyOnClose
      >
        <Form form={fareForm} layout="vertical" onFinish={submitFare}>
          <Form.Item name="name" label="Fare Rule Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Kathmandu → Pokhara Van Express" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="from_branch_id" label="Origin Branch">
                <Select allowClear showSearch optionFilterProp="label" options={branchOptions} placeholder="Any origin" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="to_branch_id" label="Destination Branch">
                <Select allowClear showSearch optionFilterProp="label" options={branchOptions} placeholder="Any destination" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="vehicle_type" label="Vehicle Type" rules={[{ required: true }]}>
                <Select options={VEHICLE_TYPES.map((v) => ({ value: v.value, label: v.label }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="pricing_mode" label="Pricing Mode" rules={[{ required: true }]}>
                <Select options={PRICING_MODES} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="base_fare" label="Base Fare (NPR)" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="fuel_surcharge" label="Fuel Surcharge (NPR)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="per_kg_rate" label="Per Kg Rate (NPR)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="per_parcel_rate" label="Per Parcel Rate (NPR)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="is_active" label="Active" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      {/* Assign Fleet & Fare to Manifest Modal */}
      <Modal
        title={`Assign Fleet & Fare · ${assignModal.manifest?.transfer_number || assignModal.manifest?.manifest_number || ""}`}
        open={assignModal.open}
        onCancel={() => setAssignModal({ open: false, manifest: null })}
        onOk={() => assignForm.submit()}
        okText="Assign to Trip"
        confirmLoading={savingAssign}
        destroyOnClose
      >
        <Form form={assignForm} layout="vertical" onFinish={submitAssign}>
          <Form.Item name="vehicle_id" label="Select Fleet Vehicle">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Choose from Tukaatu fleet"
              options={overview.vehicles.map((v) => ({
                value: v.id,
                label: `${v.plate_number} · ${v.name} (${v.vehicle_type})`,
              }))}
              onChange={(vid) => {
                const v = overview.vehicles.find((x) => x.id === vid);
                if (v) {
                  assignForm.setFieldsValue({
                    vehicle_number: v.plate_number,
                    driver_id: v.assigned_driver_id || undefined,
                    driver_name: v.driver?.name || undefined,
                    driver_phone: v.driver?.phone || undefined,
                  });
                }
              }}
            />
          </Form.Item>
          <Form.Item name="driver_id" label="Select Driver / Rider">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Choose driver/rider"
              options={driverOptions}
              onChange={(did) => {
                const d = overview.drivers.find((x) => x.id === did);
                if (d) {
                  assignForm.setFieldsValue({
                    driver_name: d.name,
                    driver_phone: d.phone || "",
                  });
                }
              }}
            />
          </Form.Item>
          <Form.Item name="fare_id" label="Apply Transport Fare Rule">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Auto-calculate from fare rule"
              options={overview.fares
                .filter((f) => f.is_active)
                .map((f) => ({
                  value: f.id,
                  label: `${f.name} (Base NPR ${f.base_fare})`,
                }))}
              onChange={(fid) => {
                const f = overview.fares.find((x) => x.id === fid);
                if (f) {
                  const parcels = assignModal.manifest?.items_count || 0;
                  const est =
                    Number(f.base_fare || 0) +
                    Number(f.fuel_surcharge || 0) +
                    (["per_parcel", "hybrid"].includes(f.pricing_mode)
                      ? parcels * Number(f.per_parcel_rate || 0)
                      : 0);
                  assignForm.setFieldsValue({ transport_cost: est });
                }
              }}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="vehicle_number" label="Vehicle Plate">
                <Input placeholder="Ba 2 Kha 4412" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="transport_cost" label="Trip Fare (NPR)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="driver_name" label="Driver Name">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="driver_phone" label="Driver Phone">
                <Input />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
