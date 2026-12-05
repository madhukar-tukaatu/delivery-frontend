'use client';

import { useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, Card, Checkbox, Col, Empty, Input, List, Row, Select, Space, Tag, Typography, message } from 'antd';
import { CarOutlined, CheckSquareOutlined, EnvironmentOutlined, SendOutlined, ShopOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';

const { Text } = Typography;

const PLACES = [
  ['sallaghari', 27.6718, 85.4286],
  ['sanothimi', 27.6812, 85.3705],
  ['thimi', 27.6722, 85.3868],
  ['balkot', 27.6644, 85.3615],
  ['koteshwor', 27.6792, 85.3494],
  ['new baneshwor', 27.6915, 85.342],
  ['old baneshwor', 27.699, 85.333],
  ['baneshwor', 27.6916, 85.3422],
  ['chabahil', 27.7172, 85.3468],
  ['gaushala', 27.707, 85.346],
  ['tinkune', 27.6865, 85.3465],
  ['sinamangal', 27.696, 85.35],
  ['jorpati', 27.72, 85.375],
  ['bouddha', 27.7215, 85.362],
];

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function locate(stop) {
  const lat = num(stop.lat);
  const lng = num(stop.lng);
  if (lat != null && lng != null && !(lat === 0 && lng === 0)) {
    return { lat, lng, guessed: false };
  }
  const hay = `${stop.area || ''} ${stop.address || ''}`.toLowerCase();
  const places = [...PLACES].sort((a, b) => b[0].length - a[0].length);
  for (const [name, placeLat, placeLng] of places) {
    if (hay.includes(name)) return { lat: placeLat, lng: placeLng, guessed: true };
  }
  return null;
}

const GLYPH = {
  bike: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.2" cy="16.5" r="3"/><circle cx="17.8" cy="16.5" r="3"/><path d="M6.2 16.5 10 8.5h4.2l2.2 3.4h3.2M10 8.5 8.2 16.5M14.2 8.5 17.8 16.5"/></svg>',
  van: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 15V8.5h9.2l3.2 3.8H21.5V15"/><path d="M2.5 15h19"/><circle cx="7" cy="17.2" r="1.7"/><circle cx="17" cy="17.2" r="1.7"/></svg>',
};

function vehicleKind(stop) {
  const blob = [stop.vehicle, stop.riderRole, stop.riderName, stop.deliveryType]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/\bvan\b|\btruck\b|\btempo\b|\bcar\b|transfer/.test(blob)) return "van";
  if (/bike|cycle|scooter|motor/.test(blob)) return "bike";
  return null;
}

function canAssign(stop) {
  if (stop.canAssign === false) return false;
  if (stop.isOnRun || stop.isPlanned || stop.runNumber) return false;
  const status = String(stop.status || "").toLowerCase();
  if (["assigned", "accepted", "out_for_delivery", "delivered", "failed", "planned"].includes(status)) {
    return false;
  }
  return status === "pending" || status === "requested";
}

function pinIcon(mode, selected, color, vehicle, locked) {
  const bg = color || "#6B7280";
  const ring = selected ? "0 0 0 3px #d97706" : "0 1px 4px rgba(0,0,0,.35)";
  const Icon = mode === "delivery" ? EnvironmentOutlined : ShopOutlined;
  const glyph = vehicle && GLYPH[vehicle]
    ? GLYPH[vehicle]
    : renderToStaticMarkup(<Icon />);
  const html = `<div style="width:32px;height:32px;border-radius:16px;background:${bg};color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:${ring};font-size:16px;opacity:${locked ? 0.45 : 1};cursor:${locked ? "default" : "pointer"}">${glyph}</div>`;
  return L.divIcon({
    className: "",
    html,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function clusterIcon(count, selectedCount, color, locked) {
  const bg = color || "#0891b2";
  const ring = selectedCount > 0 ? "0 0 0 3px #d97706" : "0 2px 6px rgba(0,0,0,.38)";
  const badgeText = count > 99 ? "99+" : String(count);
  const html = `<div style="min-width:34px;height:34px;padding:0 6px;border-radius:17px;background:${bg};color:#fff;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:${ring};font-size:12px;font-weight:800;opacity:${locked ? 0.65 : 1};cursor:pointer">${badgeText}</div>`;
  return L.divIcon({
    className: "",
    html,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function Fit({ points }) {
  const map = useMap();
  const key = points.map((p) => p.lat.toFixed(5) + "," + p.lng.toFixed(5)).join("|");
  useEffect(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds.pad(0.2), { maxZoom: 14 });
  }, [map, key]);
  return null;
}

async function roadRoute(points) {
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/trip/v1/driving/${coords}?source=any&roundtrip=false&overview=full&geometries=geojson`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Road route unavailable');
  const data = await response.json();
  if (data.code !== 'Ok' || !data.trips?.[0]) throw new Error('Road route unavailable');
  const trip = data.trips[0];
  const positions = trip.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  const order = (data.waypoints || [])
    .map((waypoint, index) => ({ index, at: waypoint.waypoint_index }))
    .sort((a, b) => a.at - b.at)
    .map((item) => item.index);
  return {
    positions,
    order,
    km: Math.round((trip.distance / 1000) * 10) / 10,
    minutes: Math.round(trip.duration / 60),
    road: true,
  };
}

function straightRoute(points) {
  const remaining = points.map((_, index) => index);
  const order = [];
  let current = remaining.shift();
  order.push(current);
  while (remaining.length) {
    let best = 0;
    let bestDist = Infinity;
    const from = points[current];
    remaining.forEach((index, position) => {
      const to = points[index];
      const dist = (from.lat - to.lat) ** 2 + (from.lng - to.lng) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = position;
      }
    });
    current = remaining.splice(best, 1)[0];
    order.push(current);
  }
  return {
    positions: order.map((index) => [points[index].lat, points[index].lng]),
    order,
    km: null,
    minutes: null,
    road: false,
  };
}

export default function AreaAssignmentMapInner({
  mode = 'pickup',
  loading = false,
  stops = [],
  selectedIds = [],
  onSelectedIdsChange,
  onOpen,
  onRetry = null,
  onReturn = null,
  onCancelDelivery = null,
  riders = [],
  ridersLoading = false,
  onLoadRiders,
  onAssign,
  onCreateRun = null,
  // Optional server-side status filter. When onStatusChange is given, the
  // legend / Status select drive the page's filter (lazy fetch per status)
  // instead of filtering the already-loaded pins.
  statusOptions = null,
  statusValue = null,
  onStatusChange = null,
}) {
  const [riderId, setRiderId] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [route, setRoute] = useState(null);
  const [routing, setRouting] = useState(false);
  const [query, setQuery] = useState("");
  const [localStatus, setLocalStatus] = useState(null);
  const controlled = typeof onStatusChange === "function" && Array.isArray(statusOptions);
  const statusFilter = controlled ? null : localStatus;
  const [areaFilter, setAreaFilter] = useState(null);
  const [vehicleFilter, setVehicleFilter] = useState(null);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    if (!selectedIds.length || !onLoadRiders) return;
    onLoadRiders(selectedIds);
  }, [selectedIds.join('|')]);

  const placed = useMemo(() => {
    const seen = {};
    return stops.map((stop) => {
      const point = locate(stop);
      if (!point) return { ...stop, point: null };
      const key = `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
      const n = seen[key] || 0;
      seen[key] = n + 1;
      if (n === 0) {
        return { ...stop, point: { lat: point.lat, lng: point.lng, guessed: point.guessed } };
      }
      // Keep same-store/same-address pins tightly clustered around their true coordinate (~5–20m)
      // instead of drifting diagonally across neighborhoods.
      const angle = n * 2.399963;
      const radius = Math.min(0.00018, 0.000045 * Math.sqrt(n));
      return {
        ...stop,
        point: {
          lat: point.lat + radius * Math.cos(angle),
          lng: point.lng + radius * Math.sin(angle),
          guessed: point.guessed,
        },
      };
    });
  }, [stops]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return placed.filter((stop) => {
      if (statusFilter && (stop.status || "unknown") !== statusFilter) return false;
      const area = (stop.area || "Unknown area").trim() || "Unknown area";
      if (areaFilter && area !== areaFilter) return false;
      if (vehicleFilter && vehicleKind(stop) !== vehicleFilter) return false;
      if (!q) return true;
      const hay = [stop.title, stop.merchantName, stop.subtitle, stop.address, stop.area, stop.statusLabel, stop.riderName, stop.runNumber]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [placed, query, statusFilter, areaFilter, vehicleFilter]);

  const areaOptions = useMemo(() => {
    const names = new Set();
    placed.forEach((stop) => {
      names.add((stop.area || "Unknown area").trim() || "Unknown area");
    });
    return [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name }));
  }, [placed]);

  const [listLimit, setListLimit] = useState(60);
  const placedStops = useMemo(() => visible.filter((stop) => stop.point), [visible]);
  const [plottedCount, setPlottedCount] = useState(1);

  useEffect(() => {
    setListLimit(60);
    setPlottedCount(1);
  }, [query, statusFilter, areaFilter, vehicleFilter]);

  useEffect(() => {
    if (plottedCount >= placedStops.length) return undefined;
    const total = placedStops.length;
    const step = total <= 25 ? 1 : total <= 100 ? 2 : total <= 250 ? 4 : 8;
    const delay = total <= 25 ? 90 : total <= 100 ? 70 : total <= 250 ? 60 : 55;
    const timer = setTimeout(() => {
      setPlottedCount((c) => Math.min(total, c + step));
    }, delay);
    return () => clearTimeout(timer);
  }, [plottedCount, placedStops.length]);

  const assignableVisible = useMemo(() => visible.filter(canAssign), [visible]);
  const allAssignableSelected =
    assignableVisible.length > 0 && assignableVisible.every((s) => selected.has(s.id));

  const selectAllAssignable = () => {
    const next = new Set(selected);
    assignableVisible.forEach((s) => next.add(s.id));
    onSelectedIdsChange?.([...next]);
  };

  const groups = useMemo(() => {
    const map = new Map();
    visible.slice(0, listLimit).forEach((stop) => {
      const area = (stop.area || 'Unknown area').trim() || 'Unknown area';
      if (!map.has(area)) map.set(area, []);
      map.get(area).push(stop);
    });
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [visible, listLimit]);

  const legend = useMemo(() => {
    if (controlled) {
      return statusOptions.map((item) => ({
        key: item.key,
        label: item.count != null ? `${item.label} (${item.count})` : item.label,
        color: item.color || "#6B7280",
      }));
    }
    const seen = new Map();
    placed.forEach((stop) => {
      const key = stop.status || "unknown";
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          label: stop.statusLabel || key,
          color: stop.color || "#6B7280",
        });
      }
    });
    return [...seen.values()];
  }, [placed, controlled, statusOptions]);

  const activeStatus = controlled ? statusValue : localStatus;
  const pickStatus = (key) => {
    onSelectedIdsChange?.([]);
    if (controlled) onStatusChange(key ?? "all");
    else setLocalStatus(key ?? null);
  };

  const points = visible.filter((stop) => stop.point).map((stop) => stop.point);

  function toggle(id) {
    const stop = placed.find((item) => item.id === id);
    if (!stop || !canAssign(stop)) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRoute(null);
    onSelectedIdsChange?.([...next]);
  }

  function toggleArea(areaStops) {
    const ids = areaStops.filter(canAssign).map((stop) => stop.id);
    if (!ids.length) return;
    const allOn = ids.every((id) => selected.has(id));
    const next = new Set(selected);
    ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
    setRoute(null);
    onSelectedIdsChange?.([...next]);
  }

  async function buildRoute() {
    const chosen = placed.filter((stop) => selected.has(stop.id) && canAssign(stop) && stop.point);
    if (chosen.length < 2) {
      message.warning('Select at least two stops that have a location.');
      return;
    }
    setRouting(true);
    try {
      const input = chosen.map((stop) => ({ ...stop.point, id: stop.id, title: stop.title }));
      let result;
      try {
        result = await roadRoute(input);
      } catch {
        result = straightRoute(input);
        message.warning('Road route is unavailable, so this is the shortest stop order in a straight line.');
      }
      setRoute({
        ...result,
        titles: result.order.map((index, step) => `${step + 1}. ${input[index].title}`),
      });
    } finally {
      setRouting(false);
    }
  }

  const assignableSelected = selectedIds.filter((id) => {
    const stop = placed.find((item) => item.id === id);
    return Boolean(stop && canAssign(stop));
  });

  const noun = mode === 'delivery' ? 'deliveries' : 'pickups';

  return (
    <Card title={`Coverage map · ${noun}`} loading={loading && stops.length === 0} style={{ marginBottom: 16 }}>
      {legend.length > 0 && (
        <Space wrap size={[6, 6]} style={{ marginBottom: 12 }}>
          {legend.map((item) => (
            <Tag
              key={item.key}
              onClick={() => pickStatus(activeStatus === item.key && !controlled ? null : item.key)}
              style={{
                margin: 0,
                cursor: "pointer",
                borderColor: item.color,
                color: activeStatus === item.key && controlled ? "#fff" : item.color,
                background: activeStatus === item.key && controlled ? item.color : undefined,
                fontWeight: activeStatus === item.key ? 700 : 400,
              }}
            >
              <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 8, background: activeStatus === item.key && controlled ? "#fff" : item.color, marginRight: 6 }} />
              {item.label}
            </Tag>
          ))}
          {placed.some((stop) => vehicleKind(stop) === "bike") && <Tag style={{ margin: 0 }}>Bike</Tag>}
          {placed.some((stop) => vehicleKind(stop) === "van") && <Tag style={{ margin: 0 }}>Van</Tag>}
        </Space>
      )}
      <Space wrap style={{ width: "100%", marginBottom: 12 }}>
        <Input
          allowClear
          placeholder="Search tracking, store, address"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          style={{ width: 220 }}
        />
        <Select
          allowClear
          placeholder="Status"
          style={{ width: 160 }}
          value={activeStatus}
          onChange={(value) => pickStatus(value ?? null)}
          options={legend.map((item) => ({ value: item.key, label: item.label }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Area"
          style={{ width: 180 }}
          value={areaFilter}
          onChange={(value) => setAreaFilter(value ?? null)}
          options={areaOptions}
        />
        <Select
          allowClear
          placeholder="Rider"
          style={{ width: 120 }}
          value={vehicleFilter}
          onChange={(value) => setVehicleFilter(value ?? null)}
          options={[
            { value: "bike", label: "Bike" },
            { value: "van", label: "Van" },
          ]}
        />
      </Space>
      <Row gutter={16}>
        <Col xs={24} md={8}>
          <Space direction="vertical" style={{ width: '100%' }} size="small">
            <Text type="secondary" style={{ fontSize: 12 }}>
              {visible.length === placed.length
                ? `${placed.length} ${noun} · Click pins, areas, or checkboxes to select unassigned stops.`
                : `${visible.length} of ${placed.length} ${noun} match filters · Select unassigned stops below.`}
            </Text>
            <Space wrap size={6}>
              <Button
                size="small"
                icon={<CheckSquareOutlined />}
                disabled={assignableVisible.length === 0 || allAssignableSelected}
                onClick={selectAllAssignable}
              >
                Select all ready ({assignableVisible.length})
              </Button>
              <Button size="small" type="primary" onClick={buildRoute} loading={routing} disabled={assignableSelected.length < 2}>
                Fastest path
              </Button>
              <Button size="small" disabled={assignableSelected.length === 0 && !route && !riderId} onClick={() => { setRoute(null); setRiderId(null); onSelectedIdsChange?.([]); }}>
                Clear
              </Button>
            </Space>
            {assignableSelected.length > 0 && (
              <Card
                size="small"
                style={{
                  background: '#f0fdf4',
                  borderColor: '#86efac',
                  borderRadius: 8,
                  marginTop: 4,
                }}
              >
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <Text strong style={{ color: '#166534', fontSize: 13 }}>
                      {assignableSelected.length} {noun} selected
                    </Text>
                    <Tag color="green" style={{ margin: 0 }}>Ready to dispatch</Tag>
                  </div>

                  <Select
                    showSearch
                    allowClear
                    size="small"
                    optionFilterProp="label"
                    style={{ width: '100%' }}
                    loading={ridersLoading}
                    placeholder="Choose rider (optional for Run, required for Individual)"
                    value={riderId}
                    onChange={setRiderId}
                    options={riders.map((rider) => ({
                      value: rider.id,
                      label: rider.name + (rider.phone ? ' | ' + rider.phone : ''),
                    }))}
                    notFoundContent={ridersLoading ? 'Loading riders...' : 'No riders for this branch'}
                  />

                  {/* Primary: Create DR / PR Run */}
                  <Button
                    type="primary"
                    block
                    icon={<CarOutlined />}
                    style={{ background: '#0891b2', borderColor: '#0891b2', fontWeight: 600 }}
                    disabled={assignableSelected.length === 0}
                    onClick={() => {
                      if (onCreateRun) {
                        onCreateRun(assignableSelected, riderId);
                      } else if (onAssign && riderId) {
                        onAssign(riderId, assignableSelected);
                      } else {
                        message.info("Select a rider to assign.");
                      }
                    }}
                  >
                    {mode === 'delivery'
                      ? `Create DR-Run (${assignableSelected.length} parcel${assignableSelected.length === 1 ? '' : 's'})`
                      : `Create PR-Run (${assignableSelected.length} stop${assignableSelected.length === 1 ? '' : 's'})`}
                  </Button>

                  {/* Secondary: Assign Individual without creating a Run */}
                  {onAssign && (
                    <Button
                      block
                      size="small"
                      icon={<UserAddOutlined />}
                      disabled={!riderId || assignableSelected.length === 0}
                      loading={assigning}
                      onClick={async () => {
                        if (!riderId || !onAssign) return;
                        setAssigning(true);
                        try {
                          await onAssign(riderId, assignableSelected);
                          setRiderId(null);
                          setRoute(null);
                        } finally {
                          setAssigning(false);
                        }
                      }}
                    >
                      Assign Individual (No Run)
                    </Button>
                  )}
                  <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.3, display: 'block' }}>
                    <strong>Run:</strong> ordered route sheet &amp; reconciliation · <strong>Individual:</strong> direct rider assignment
                  </Text>
                </Space>
              </Card>
            )}
            {route && (
              <div>
                <Text strong>
                  {route.road ? `${route.km} km · about ${route.minutes} min` : 'Straight-line order'}
                </Text>
                <div style={{ marginTop: 6 }}>
                  {route.titles.map((line) => (
                    <div key={line}><Text style={{ fontSize: 12 }}>{line}</Text></div>
                  ))}
                </div>
              </div>
            )}
            <div style={{ maxHeight: 420, overflow: 'auto' }}>
              {groups.length === 0 ? (
                <Empty description={`No open ${noun}`} />
              ) : (
                groups.map(([area, areaStops]) => {
                  const assignableInArea = areaStops.filter(canAssign);
                  const areaCheckedCount = assignableInArea.filter((s) => selected.has(s.id)).length;
                  const areaAllChecked = assignableInArea.length > 0 && areaCheckedCount === assignableInArea.length;
                  const areaIndeterminate = areaCheckedCount > 0 && !areaAllChecked;
                  return (
                  <div key={area} style={{ marginBottom: 10 }}>
                    <Space style={{ cursor: assignableInArea.length ? 'pointer' : 'default' }} onClick={() => toggleArea(areaStops)}>
                      {assignableInArea.length > 0 && (
                        <Checkbox
                          checked={areaAllChecked}
                          indeterminate={areaIndeterminate}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleArea(areaStops);
                          }}
                        />
                      )}
                      <Text strong>{area}</Text>
                      <Tag>{areaStops.length}</Tag>
                    </Space>
                    <List
                      size="small"
                      dataSource={areaStops}
                      renderItem={(stop) => {
                        const isFailed = stop.status === 'failed';
                        const assignable = canAssign(stop);
                        return (
                          <List.Item
                            style={{
                              cursor: assignable ? 'pointer' : isFailed ? 'default' : 'not-allowed',
                              opacity: assignable || isFailed ? 1 : 0.55,
                              background: assignable && selected.has(stop.id) ? '#fff7e6' : isFailed ? '#fef2f2' : 'transparent',
                              borderLeft: isFailed ? '3px solid #ef4444' : 'none',
                              paddingLeft: isFailed ? 8 : undefined,
                              borderRadius: 4,
                            }}
                            onClick={() => { if (assignable) toggle(stop.id); }}
                            actions={[
                              ...(isFailed && onRetry ? [
                                <a
                                  key="retry"
                                  style={{
                                    fontWeight: 600,
                                    color: stop.retriesLeft === 0 ? '#94a3b8' : '#0891b2',
                                    cursor: stop.retriesLeft === 0 ? 'not-allowed' : 'pointer',
                                    pointerEvents: stop.retriesLeft === 0 ? 'none' : 'auto'
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (stop.retriesLeft !== 0) onRetry(stop);
                                  }}
                                >
                                  Re-attempt {typeof stop.retriesLeft === 'number' ? `(${stop.retriesLeft})` : ''}
                                </a>
                              ] : []),
                              ...(isFailed && onReturn ? [
                                <a key="return" style={{ fontWeight: 600, color: '#dc2626' }} onClick={(e) => { e.stopPropagation(); onReturn(stop); }}>
                                  Return
                                </a>
                              ] : []),
                              ...(onOpen ? [
                                <a key="open" onClick={(e) => { e.stopPropagation(); onOpen(stop.id); }}>Open</a>
                              ] : []),
                            ]}
                          >
                            <List.Item.Meta
                              avatar={assignable ? (
                                <Checkbox
                                  checked={selected.has(stop.id)}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggle(stop.id);
                                  }}
                                />
                              ) : null}
                              title={
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 13, fontWeight: 600 }}>{stop.title}</span>
                                  {isFailed && (
                                    <Tag color="red" style={{ margin: 0, fontSize: 10, lineHeight: '18px', padding: '0 5px', fontWeight: 700 }}>
                                      FAILED
                                    </Tag>
                                  )}
                                  {stop.merchantName ? (
                                    <Tag color="cyan" style={{ margin: 0, fontSize: 10, lineHeight: '18px', padding: '0 5px', fontWeight: 600 }}>
                                      🏬 {stop.merchantName}
                                    </Tag>
                                  ) : null}
                                </div>
                              }
                              description={
                                <span style={{ fontSize: 11 }}>
                                  {isFailed && stop.failureReason ? (
                                    <span style={{ color: '#dc2626', fontWeight: 600, display: 'block' }}>
                                      Reason: {stop.failureReason}
                                    </span>
                                  ) : null}
                                  {stop.statusLabel && !isFailed ? stop.statusLabel + " · " : ""}
                                  {stop.subtitle ? stop.subtitle + " · " : ""}
                                  {stop.address || "No address"}
                                  {vehicleKind(stop) === "bike" ? " · bike" : ""}
                                  {vehicleKind(stop) === "van" ? " · van" : ""}
                                  {stop.point?.guessed ? " · area pin" : ""}
                                  {!stop.point ? " · no map location" : ""}
                                </span>
                              }
                            />
                          </List.Item>
                        );
                      }}
                    />
                  </div>
                  );
                })
              )}
              {visible.length > listLimit && (
                <div style={{ textAlign: "center", padding: "8px 0" }}>
                  <Button size="small" onClick={() => setListLimit((n) => n + 60)}>
                    Show more ({visible.length - listLimit} remaining)
                  </Button>
                </div>
              )}
            </div>
          </Space>
        </Col>
        <Col xs={24} md={16}>
          <div style={{ position: 'relative', height: 520, borderRadius: 10, overflow: 'hidden', border: '1px solid #eee' }}>
            {plottedCount < placedStops.length && (
              <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 1000, pointerEvents: 'none' }}>
                <Tag color="processing" style={{ margin: 0, fontWeight: 600, boxShadow: '0 2px 6px rgba(0,0,0,0.12)' }}>
                  Plotting {Math.min(plottedCount, placedStops.length)} / {placedStops.length} pins…
                </Tag>
              </div>
            )}
            <MapContainer center={[27.69, 85.36]} zoom={12} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
              <TileLayer
                attribution='&copy; OpenStreetMap &copy; CARTO'
                url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
              />
              <Fit points={route?.positions?.length ? route.positions.map(([lat, lng]) => ({ lat, lng })) : points} />
              {(() => {
                const clusters = new Map();
                placedStops.slice(0, plottedCount).forEach((stop) => {
                  const k = `${stop.point.lat.toFixed(3)},${stop.point.lng.toFixed(3)}`;
                  if (!clusters.has(k)) clusters.set(k, []);
                  clusters.get(k).push(stop);
                });
                return [...clusters.entries()].map(([clusterKey, group]) => {
                  if (mode === "pickup" && group.length > 1) {
                    const first = group[0];
                    const assignableInCluster = group.filter(canAssign);
                    const selectedInCluster = assignableInCluster.filter((s) => selected.has(s.id)).length;
                    const allLocked = assignableInCluster.length === 0;
                    return (
                      <Marker
                        key={`cluster-${clusterKey}`}
                        position={[first.point.lat, first.point.lng]}
                        icon={clusterIcon(group.length, selectedInCluster, first.color, allLocked)}
                      >
                        <Popup maxWidth={320}>
                          <div style={{ minWidth: 240 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <strong style={{ fontSize: 13 }}>
                                {group.length} {noun} at this location
                              </strong>
                              {assignableInCluster.length > 0 && (
                                <a
                                  style={{ fontSize: 11, fontWeight: 600 }}
                                  onClick={() => toggleArea(assignableInCluster)}
                                >
                                  {selectedInCluster === assignableInCluster.length
                                    ? "Deselect all"
                                    : `Select ${assignableInCluster.length} ready`}
                                </a>
                              )}
                            </div>
                            {first.merchantName && (
                              <div style={{ fontSize: 12, color: "#0891b2", fontWeight: 700, marginBottom: 4 }}>
                                🏬 {first.merchantName}
                              </div>
                            )}
                            <div style={{ maxHeight: 200, overflowY: 'auto', borderTop: '1px solid #f1f5f9', paddingTop: 4 }}>
                              {group.map((s) => (
                                <div
                                  key={s.id}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '4px 0',
                                    borderBottom: '1px solid #f8fafc',
                                    fontSize: 12,
                                  }}
                                >
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 600 }}>{s.title}</div>
                                    <div style={{ fontSize: 11, color: s.color || '#64748b' }}>{s.statusLabel}</div>
                                  </div>
                                  {onOpen && (
                                    <a style={{ fontSize: 11, flexShrink: 0 }} onClick={() => onOpen(s.id)}>
                                      Open &rarr;
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  }
                  const stop = group[0];
                  return (
                <Marker
                  key={stop.id}
                  position={[stop.point.lat, stop.point.lng]}
                  icon={pinIcon(mode, canAssign(stop) && selected.has(stop.id), stop.color, vehicleKind(stop), !canAssign(stop))}
                  eventHandlers={canAssign(stop) ? { click: () => toggle(stop.id) } : undefined}
                >
                  <Popup>
                    <strong>{stop.title}</strong>
                    {stop.merchantName && (
                      <div style={{ fontSize: 12, color: "#0891b2", fontWeight: 700, marginTop: 2 }}>
                        🏬 Store: {stop.merchantName}
                      </div>
                    )}
                    {stop.subtitle && <div style={{ fontSize: 12, color: "#334" }}>👤 {stop.subtitle}</div>}
                    <div>📍 {stop.area}</div>
                    <div style={{ fontSize: 11, color: "#666" }}>{stop.address}</div>
                    {stop.status === 'failed' ? (
                      <div style={{ marginTop: 6, background: '#fef2f2', border: '1px solid #fecaca', padding: '6px 8px', borderRadius: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Tag color="red" style={{ margin: 0, fontWeight: 700 }}>FAILED DELIVERY</Tag>
                          {typeof stop.retriesLeft === 'number' && (
                            <span style={{ fontSize: 11, color: '#991b1b', fontWeight: 600 }}>{stop.retriesLeft} retries left</span>
                          )}
                        </div>
                        {stop.failureReason && (
                          <div style={{ fontSize: 11, color: '#991b1b', marginTop: 3 }}>
                            <strong>Reason:</strong> {stop.failureReason}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                          {onRetry && (
                            <Button
                              size="small"
                              type="primary"
                              disabled={stop.retriesLeft === 0}
                              onClick={() => onRetry(stop)}
                            >
                              Re-attempt {typeof stop.retriesLeft === 'number' ? `(${stop.retriesLeft})` : ''}
                            </Button>
                          )}
                          {onReturn && (
                            <Button size="small" danger onClick={() => onReturn(stop)}>
                              Return to Store (RTO)
                            </Button>
                          )}
                          {onCancelDelivery && (
                            <Button size="small" onClick={() => onCancelDelivery(stop)}>
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : !canAssign(stop) ? (
                      <div style={{ color: "#722ed1", fontWeight: 600, marginTop: 4 }}>
                        {stop.runNumber ? `On ${stop.runNumber}` : stop.statusLabel || "Already assigned"}
                      </div>
                    ) : null}
                    {onOpen && (
                      <div style={{ marginTop: 6, borderTop: '1px solid #f0f0f0', paddingTop: 4 }}>
                        <a onClick={() => onOpen(stop.id)} style={{ fontSize: 12, fontWeight: 600 }}>
                          Open shipment details &rarr;
                        </a>
                      </div>
                    )}
                  </Popup>
                </Marker>
                  );
                });
              })()}
              {route?.positions?.length > 1 && (
                <Polyline positions={route.positions} pathOptions={{ color: '#0891b2', weight: 5 }} />
              )}
            </MapContainer>
          </div>
        </Col>
      </Row>
    </Card>
  );
}
