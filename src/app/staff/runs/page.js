"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Empty, Segmented, Space, Spin, Tag, Typography, message } from "antd";
import {
  CarOutlined,
  CompassOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  ReloadOutlined,
  RollbackOutlined,
  ShoppingOutlined,
} from "@ant-design/icons";
import api from "@/lib/api";
import AreaAssignmentMap from "@/features/routing/AreaAssignmentMap";

const { Title, Text } = Typography;

const RUN_COLORS = {
  PR: "#0891b2",
  DR: "#2563eb",
  RR: "#d97706",
};

export default function StaffUnifiedRunsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState("ALL");
  const [pickupRuns, setPickupRuns] = useState([]);
  const [deliveryRuns, setDeliveryRuns] = useState([]);
  const [returnRuns, setReturnRuns] = useState([]);

  const loadAllRuns = useCallback(async () => {
    setLoading(true);
    try {
      const [prRes, drRes, rrRes] = await Promise.allSettled([
        api.get("/staff/pickup-runs"),
        api.get("/staff/delivery-runs"),
        api.get("/staff/return-runs"),
      ]);

      const extract = (res) => {
        if (res.status !== "fulfilled") return [];
        const d = res.value?.data?.data ?? res.value?.data;
        return Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
      };

      setPickupRuns(extract(prRes));
      setDeliveryRuns(extract(drRes));
      setReturnRuns(extract(rrRes));
    } catch {
      message.error("Could not load combined runs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllRuns();
  }, [loadAllRuns]);

  const unifiedStops = useMemo(() => {
    const stops = [];

    pickupRuns.forEach((run) => {
      (run.items || []).forEach((item, idx) => {
        const pr = item.pickup_request || {};
        stops.push({
          id: `PR-${run.id}-${item.id || idx}`,
          runType: "PR",
          runNumber: run.run_number || `PR-${run.id}`,
          runStatus: run.status,
          stopStatus: item.status || pr.status,
          title: pr.request_number || `PR #${item.pickup_request_id || idx + 1}`,
          merchantName: pr.pickup_name || pr.merchant?.name || "",
          phone: pr.pickup_phone || pr.merchant?.phone || "",
          area: pr.pickup_area || pr.pickup_city || "Pickup",
          address: pr.pickup_address || "",
          lat: pr.pickup_lat,
          lng: pr.pickup_lng,
          targetUrl: "/staff/pickups",
        });
      });
    });

    deliveryRuns.forEach((run) => {
      (run.items || []).forEach((item, idx) => {
        const s = item.shipment || {};
        stops.push({
          id: `DR-${run.id}-${item.id || idx}`,
          runType: "DR",
          runNumber: run.run_number || `DR-${run.id}`,
          runStatus: run.status,
          stopStatus: item.status || s.status,
          title: s.tracking_number || `Stop #${idx + 1}`,
          merchantName: s.receiver_name || "",
          phone: s.receiver_phone || "",
          area: s.receiver_area || s.receiver_city || "Delivery",
          address: s.delivery_address || s.receiver_address || "",
          lat: s.delivery_lat,
          lng: s.delivery_lng,
          targetUrl: "/staff/deliveries",
        });
      });
    });

    returnRuns.forEach((run) => {
      (run.items || []).forEach((item, idx) => {
        const s = item.shipment || {};
        stops.push({
          id: `RR-${run.id}-${item.id || idx}`,
          runType: "RR",
          runNumber: run.run_number || `RR-${run.id}`,
          runStatus: run.status,
          stopStatus: item.status || s.status,
          title: s.tracking_number || `Return #${idx + 1}`,
          merchantName: s.merchant?.name || "",
          phone: s.merchant?.phone || "",
          area: s.merchant?.area || "Return",
          address: s.merchant?.address || "",
          lat: s.merchant?.latitude || s.pickup_lat,
          lng: s.merchant?.longitude || s.pickup_lng,
          targetUrl: "/staff/deliveries",
        });
      });
    });

    return stops;
  }, [pickupRuns, deliveryRuns, returnRuns]);

  const filteredStops = useMemo(() => {
    if (filterType === "ALL") return unifiedStops;
    return unifiedStops.filter((s) => s.runType === filterType);
  }, [unifiedStops, filterType]);

  return (
    <div style={{ padding: 16, background: "#f8fafc", minHeight: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>All Assigned Runs (Unified Map)</Title>
          <Text type="secondary">Pickup Runs (PR), Delivery Runs (DR), and Return Runs (RR) in one view</Text>
        </div>
        <Space wrap>
          <Segmented
            value={filterType}
            onChange={setFilterType}
            options={[
              { label: `All (${unifiedStops.length})`, value: "ALL" },
              { label: <Space size={4}><ShoppingOutlined /><span>PR ({unifiedStops.filter((s) => s.runType === "PR").length})</span></Space>, value: "PR" },
              { label: <Space size={4}><CarOutlined /><span>DR ({unifiedStops.filter((s) => s.runType === "DR").length})</span></Space>, value: "DR" },
              { label: <Space size={4}><RollbackOutlined /><span>RR ({unifiedStops.filter((s) => s.runType === "RR").length})</span></Space>, value: "RR" },
            ]}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={loadAllRuns}>
            Refresh
          </Button>
        </Space>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Click any stop on the map or list below to navigate, call, or open its run action panel."
      />

      {loading ? (
        <div style={{ textAlign: "center", padding: 48 }}><Spin size="large" /></div>
      ) : filteredStops.length === 0 ? (
        <Card><Empty description="No active runs assigned." /></Card>
      ) : (
        <>
          <div style={{ marginBottom: 16 }}>
            <AreaAssignmentMap
              title="Unified Rider Route Map"
              loading={loading}
              selectedIds={[]}
              onSelectionChange={() => {}}
              stops={filteredStops.map((s) => ({
                id: s.id,
                title: `[${s.runType}] ${s.title}`,
                merchantName: s.merchantName,
                merchantPhone: s.phone,
                subtitle: `${s.runNumber} · ${s.stopStatus || ""}`,
                area: s.area,
                address: s.address,
                lat: s.lat,
                lng: s.lng,
                status: s.stopStatus,
                statusLabel: `${s.runType} · ${s.runNumber}`,
                color: RUN_COLORS[s.runType] || "#2563eb",
              }))}
              onOpenStop={(id) => {
                const stop = filteredStops.find((s) => s.id === id);
                if (stop?.targetUrl) router.push(stop.targetUrl);
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
            {filteredStops.map((s) => (
              <Card key={s.id} size="small" style={{ borderLeft: `4px solid ${RUN_COLORS[s.runType]}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <Space size={6}>
                    <Tag color={RUN_COLORS[s.runType]}>{s.runType}</Tag>
                    <Text strong>{s.title}</Text>
                  </Space>
                  <Tag>{s.runNumber}</Tag>
                </div>
                <div style={{ fontSize: 12, color: "#475569", marginBottom: 8 }}>
                  <div><strong>{s.merchantName || "Customer"}</strong></div>
                  <div><EnvironmentOutlined /> {s.address || s.area}</div>
                </div>
                <Space size={6} wrap>
                  {s.lat && s.lng && (
                    <Button
                      size="small"
                      icon={<CompassOutlined />}
                      href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
                      target="_blank"
                    >
                      Navigate
                    </Button>
                  )}
                  {s.phone && (
                    <Button size="small" icon={<PhoneOutlined />} href={`tel:${s.phone}`}>
                      Call
                    </Button>
                  )}
                  <Button size="small" type="primary" onClick={() => router.push(s.targetUrl)}>
                    Open Run
                  </Button>
                </Space>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
