"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { collectAmount } from "@/lib/collectAmount";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Pagination,
  Radio,
  Row,
  Segmented,
  Space,
  Spin,
  Statistic,
  Steps,
  Tag,
  message,
} from "antd";
import {
  CarOutlined,
  CheckCircleOutlined,
  DollarOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  HomeOutlined,
  MenuOutlined,
  PhoneOutlined,
  ReloadOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import {
  staffAcceptDelivery,
  staffArriveAtDelivery,
  staffCreatePodPayment,
  staffGetDeliveries,
  staffGetPodPayment,
  staffMarkDelivered,
  staffMarkFailed,
  staffOutForDelivery,
} from "@/services/deliveryOperationsApi";
import { QRCodeSVG } from "qrcode.react";
import {
  POD_CHECKOUT_WINDOW,
  podCheckoutPageUrl,
  podCheckoutReady,
  podCheckoutTarget,
  podSessionId,
  submitPodCheckoutForm,
} from "@/lib/podCheckout";
import styles from "./deliveries.module.css";
import StaffRunPanel from "@/components/staff/StaffRunPanel";
import { runErrorText } from "@/services/admin/deliveryRunService";
import { sendCurrentRiderLocation, startBrowserRiderLocation, updateRiderLocation } from "@/services/admin/riderLocationService";

/** Parcel sits on a DR run the rider is still collecting: it leaves via Bag + Start run. */
function onCollectingRun(delivery) {
  const r = delivery?.delivery_run;
  return Boolean(r && r.active !== false && ["open", "assigned"].includes(r.status));
}
import { getUser } from "@/lib/auth";
import { useStaffSocket } from "@/hooks/useStaffSocket";
import { refreshMenuBadges } from "@/hooks/useMenuBadges";

const STATUS_COLORS = {
  assigned: "gold",
  accepted: "blue",
  out_for_delivery: "cyan",
  delivered: "green",
  failed: "red",
  pending: "default",
};

const STATUS_DISPLAY = {
  assigned: "Assigned",
  accepted: "Accepted",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  failed: "Failed",
  pending: "Pending",
};

function paymentTypeOf(delivery) {
  return String(delivery?.shipment?.payment_type || "").toLowerCase();
}


function apiErrorMessage(error, fallback = "Something went wrong.") {
  const data = error?.response?.data;
  if (!data) {
    return error?.message || fallback;
  }

  const bag = data.errors;
  if (bag && typeof bag === "object") {
    const first = Object.values(bag)
      .flat()
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .find(Boolean);
    if (first) return first;
  }

  if (typeof data.message === "string" && data.message.trim()) {
    return data.message.trim();
  }

  return error?.message || fallback;
}

function firstNonEmptyString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

const CHECKOUT_PARAM_KEYS = [
  "merchant_id",
  "session_id",
  "token",
  "merchant_transaction_id",
  "remarks",
  "success_url",
  "failure_url",
];

// HamroPay checkout: payment_url plus params. qr_string is often null.
function paymentCheckoutLink(session) {
  const base = firstNonEmptyString(
    session?.payment_url,
    session?.payment?.checkout_url
  );
  if (!base) return "";

  const params = session?.params;
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    return base;
  }

  let url;
  try {
    url = new URL(base);
  } catch {
    return base;
  }

  for (const key of CHECKOUT_PARAM_KEYS) {
    const value = params[key];
    if (value === null || value === undefined || String(value).trim() === "") {
      continue;
    }
    url.searchParams.set(key, String(value));
  }

  return url.toString();
}


function firstCoordinateValue(values) {
  return values.find(
    (value) =>
      value !== null &&
      value !== undefined &&
      String(value).trim() !== ""
  );
}

function destinationCoordinates(delivery) {
  const shipment = delivery?.shipment || {};
  const latitude = Number(
    firstCoordinateValue([
      shipment.delivery_lat,
      shipment.delivery_latitude,
      shipment.receiver_latitude,
      shipment.latitude,
    ])
  );
  const longitude = Number(
    firstCoordinateValue([
      shipment.delivery_lng,
      shipment.delivery_longitude,
      shipment.receiver_longitude,
      shipment.longitude,
    ])
  );

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  const destination = `${latitude.toFixed(7)},${longitude.toFixed(7)}`;
  const encodedDestination = encodeURIComponent(destination);

  return {
    latitude,
    longitude,
    label: `${latitude.toFixed(7)}, ${longitude.toFixed(7)}`,
    googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodedDestination}`,
    appleMapsUrl: `https://maps.apple.com/?daddr=${encodedDestination}`,
    openStreetMapUrl: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(
      latitude
    )}&mlon=${encodeURIComponent(longitude)}#map=18/${latitude}/${longitude}`,
  };
}

function isPodDelivery(delivery) {
  return ["pod", "cod", "to_pay"].includes(paymentTypeOf(delivery));
}

function collectableAmount(delivery) {
  const shipment = delivery?.shipment || {};
  // Same amount as the shipment drawer (backend collect_amount, pod_amount first).
  return collectAmount({ payment_type: paymentTypeOf(delivery), ...shipment });
}

function isCollectable(delivery) {
  return isPodDelivery(delivery) && collectableAmount(delivery) > 0;
}

function isPrepaidDelivery(delivery) {
  return !isCollectable(delivery);
}

function completionTypeOf(delivery, paymentMethod = "cash") {
  if (!isCollectable(delivery)) return "prepaid";
  return paymentMethod === "online" ? "pod_online" : "pod_cash";
}

function canCompleteDelivery(delivery) {
  return (
    delivery?.status === "out_for_delivery" &&
    !!delivery?.arrived_at
  );
}

function paymentTypeLabel(delivery) {
  const type = paymentTypeOf(delivery);
  if (["pod", "cod", "to_pay"].includes(type)) {
    return collectableAmount(delivery) > 0 ? "POD (collect at door)" : "POD (nothing due)";
  }
  if (["prepaid", "paid", "online"].includes(type) || type === "") {
    return "Prepaid";
  }
  return type || "Prepaid";
}

function deliveryProgressStep(delivery) {
  if (delivery?.status === "delivered") return 4;
  if (delivery?.arrived_at) return 3;
  if (delivery?.status === "out_for_delivery") return 2;
  if (delivery?.status === "accepted") return 1;
  return 0;
}

function SignaturePad({ value, onChange }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 160;
    const ratio = window.devicePixelRatio || 1;
    const context = canvas.getContext("2d");

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.scale(ratio, ratio);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "#111827";
    context.lineWidth = 2;
    context.lineCap = "round";
    context.lineJoin = "round";

    if (value) {
      const image = new Image();
      image.onload = () => context.drawImage(image, 0, 0, width, height);
      image.src = value;
    }
  }, [value]);

  function pointFromEvent(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function startDrawing(event) {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const point = pointFromEvent(event);

    canvas.setPointerCapture?.(event.pointerId);
    drawingRef.current = true;
    context.beginPath();
    context.moveTo(point.x, point.y);
  }

  function draw(event) {
    if (!drawingRef.current) return;

    const context = canvasRef.current.getContext("2d");
    const point = pointFromEvent(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function finishDrawing() {
    if (!drawingRef.current) return;

    drawingRef.current = false;
    onChange?.(canvasRef.current.toDataURL("image/png"));
  }

  function clear() {
    onChange?.("");
  }

  return (
    <div>
      <canvas
        ref={canvasRef}
        aria-label="Customer signature"
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={finishDrawing}
        onPointerCancel={finishDrawing}
        style={{
          display: "block",
          width: "100%",
          height: 160,
          border: "1px dashed #9ca3af",
          borderRadius: 6,
          background: "#ffffff",
          touchAction: "none",
        }}
      />
      <Button type="link" size="small" onClick={clear} style={{ paddingLeft: 0 }}>
        Clear signature
      </Button>
    </div>
  );
}

function CustomerReceiptFields() {
  return (
    <Card size="small" title="Receiver confirmation" style={{ marginBottom: 0 }}>
      <Form.Item
        name="customer_confirmed"
        valuePropName="checked"
        rules={[
          {
            validator: (_, value) =>
              value
                ? Promise.resolve()
                : Promise.reject(
                    new Error("Receiver confirmation is required.")
                  ),
          },
        ]}
      >
        <Checkbox>
          The receiver confirms that the parcel was received in good condition.
        </Checkbox>
      </Form.Item>

      <Form.Item
        name="customer_name"
        label="Received by"
        rules={[
          { required: true, message: "Enter the receiving customer name." },
          { max: 191, message: "The name is too long." },
        ]}
      >
        <Input placeholder="Name of the person receiving the parcel" />
      </Form.Item>

      <Form.Item
        name="customer_signature"
        label="Receiver signature"
        rules={[
          {
            required: true,
            message: "Ask the receiver to sign before completing delivery.",
          },
        ]}
        extra="The signature is stored privately as delivery proof."
      >
        <SignaturePad />
      </Form.Item>
    </Card>
  );
}

function StaffDeliveriesContent() {
  const [rows, setRows] = useState([]);
  const [staffTab, setStaffTab] = useState("runs");
  const [activeRunCount, setActiveRunCount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failedRow, setFailedRow] = useState(null);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [paymentDelivery, setPaymentDelivery] = useState(null);
  const [paymentSession, setPaymentSession] = useState(null);
  const [paymentSessionLoading, setPaymentSessionLoading] = useState(false);
  const [paymentSessionError, setPaymentSessionError] = useState("");
  const [paymentSessionRetry, setPaymentSessionRetry] = useState(0);
  const [busyAction, setBusyAction] = useState("");
  const [form] = Form.useForm();
  const watchedFailedReason = Form.useWatch("reason", form);
  const [paymentForm] = Form.useForm();
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const checkoutLink = paymentCheckoutLink(paymentSession);
  const lastPodLogRef = useRef("");
  // HamroPay checkout tab: opened on the rider's click (popup-safe), then
  // pointed at /pod-checkout?session=... which POSTs payment_url + params.
  const checkoutWindowRef = useRef(null);
  const checkoutWindowSessionRef = useRef(null); // "pending" | session id
  const openedCheckoutSessionsRef = useRef(new Set());
  const [checkoutNeedsClick, setCheckoutNeedsClick] = useState(false);
  const checkoutReady = podCheckoutReady(paymentSession);

  // Live GPS tracking from rider's device to dispatch and run maps
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState(null);
  const [gpsSending, setGpsSending] = useState(false);

  useEffect(() => {
    // Only stream background GPS if the rider has an active run out for delivery
    const activeRun = rows.find(
      (r) => r.delivery_run?.status === "out_for_delivery" || r.delivery_run?.status === "in_progress"
    )?.delivery_run;

    if (!activeRun?.id) {
      setGpsActive(false);
      return;
    }

    const stopTracker = startBrowserRiderLocation({
      runId: activeRun.id,
      intervalMs: 8000,
      onSuccess: (res, payload) => {
        setGpsActive(true);
        setGpsStatus({
          lat: payload.lat,
          lng: payload.lng,
          speed: payload.speed,
          accuracy: payload.accuracy,
          time: new Date().toLocaleTimeString(),
        });
      },
      onError: (err) => {
        console.warn("Rider live GPS error:", err);
      },
    });

    return () => {
      stopTracker?.();
    };
  }, [rows]);

  const [isInsecureOrigin, setIsInsecureOrigin] = useState(false);
  const [customCoordModal, setCustomCoordModal] = useState(false);
  const [customLat, setCustomLat] = useState("27.6915");
  const [customLng, setCustomLng] = useState("85.3420");
  const [customSpeed, setCustomSpeed] = useState("25");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const isSec = window.isSecureContext || window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      setIsInsecureOrigin(!isSec);
    }
  }, []);

  const sendCustomCoordinate = async (lat, lng, speed = 25) => {
    setGpsSending(true);
    try {
      const activeRun = rows.find((r) => r.delivery_run?.id)?.delivery_run;
      const payload = {
        run_id: activeRun?.id || undefined,
        lat: Number(lat),
        lng: Number(lng),
        speed: Number(speed) || 25,
        heading: 120,
      };
      await updateRiderLocation(payload);
      setGpsActive(true);
      setGpsStatus({
        lat: Number(lat),
        lng: Number(lng),
        speed: Number(speed) || 25,
        time: new Date().toLocaleTimeString(),
      });
      message.success(`Sent GPS position (${lat}, ${lng}) to live run map!`);
      setCustomCoordModal(false);
    } catch (err) {
      message.error(`Failed to send location: ${err.message}`);
    } finally {
      setGpsSending(false);
    }
  };

  const pingLocationNow = () => {
    const activeRun = rows.find(
      (r) => r.delivery_run?.status === "out_for_delivery" || r.delivery_run?.status === "in_progress"
    )?.delivery_run;

    setGpsSending(true);
    sendCurrentRiderLocation({
      runId: activeRun?.id,
      onSuccess: (res, payload) => {
        setGpsSending(false);
        setGpsActive(true);
        setGpsStatus({
          lat: payload.lat,
          lng: payload.lng,
          speed: payload.speed,
          accuracy: payload.accuracy,
          time: new Date().toLocaleTimeString(),
        });
        message.success(`Real GPS coordinates sent: (${payload.lat.toFixed(4)}, ${payload.lng.toFixed(4)})`);
      },
      onError: (err) => {
        setGpsSending(false);
        const errMsg = err?.message || "";
        if (errMsg.includes("secure origins") || !window.isSecureContext) {
          message.warning("HTTP Demo Server: Tap '🏢 At KTM Franchise' or 'Send GPS Coords'.");
          setCustomCoordModal(true);
        } else if (err?.code === 3 || errMsg.toLowerCase().includes("timeout")) {
          message.warning("GPS satellite lock timed out indoors. Tap '🏢 At KTM Franchise' while inside the building.");
        } else {
          message.error(`GPS Error: ${errMsg || "Could not access device GPS location"}`);
        }
      },
    });
  };

  // Log which marketplace pod-qr API the payment request used (create, poll,
  // retry). Only when status / api_url / http_status changes, not every 4s poll.
  useEffect(() => {
    if (!paymentSession) return;
    const gateway = paymentSession.gateway || {};
    const sessionId =
      paymentSession.payment_session_id || paymentSession.session_id || null;
    const key = [
      paymentDelivery?.id,
      sessionId,
      paymentSession.status,
      gateway.api_url,
      gateway.http_status,
    ].join("|");
    if (key === lastPodLogRef.current) return;
    lastPodLogRef.current = key;
    console.info("[POD] payment request", {
      delivery_id: paymentDelivery?.id ?? null,
      session_id: sessionId,
      status: paymentSession.status,
      marketplace: gateway.marketplace_name ?? null,
      api_url: gateway.api_url ?? null,
      http_status: gateway.http_status ?? null,
      last_error: paymentSession.last_error ?? gateway.last_error ?? null,
    });
  }, [paymentSession, paymentDelivery?.id]);

  // Must run inside a click handler: browsers only allow window.open then.
  function openCheckoutTabOnClick(deliveryId) {
    if (!deliveryId || typeof window === "undefined") return;
    let tab = null;
    try {
      tab = window.open(podCheckoutPageUrl(deliveryId), POD_CHECKOUT_WINDOW);
    } catch {
      tab = null;
    }
    checkoutWindowRef.current = tab;
    checkoutWindowSessionRef.current = tab ? "pending" : null;
  }

  // "Open payment page" button: POST the checkout straight into the tab.
  function openPaymentPageNow() {
    const checkout = podCheckoutTarget(paymentSession);
    if (!checkout) return;
    let tab = null;
    try {
      tab = window.open("", POD_CHECKOUT_WINDOW);
    } catch {
      tab = null;
    }
    submitPodCheckoutForm(checkout, tab ? POD_CHECKOUT_WINDOW : "_blank");
    checkoutWindowRef.current = tab;
    const sid = podSessionId(paymentSession);
    checkoutWindowSessionRef.current = sid;
    if (sid) openedCheckoutSessionsRef.current.add(sid);
    setCheckoutNeedsClick(false);
  }

  // When a session with payment_url arrives (create, retry or poll), open the
  // real payment page once per session id: reuse the tab opened by the click,
  // otherwise ask the rider to tap "Open payment page".
  useEffect(() => {
    const sid = podSessionId(paymentSession);
    if (!paymentDelivery || paymentMethod !== "online" || !sid || !checkoutReady) {
      return;
    }
    if (openedCheckoutSessionsRef.current.has(sid)) return;

    const tab = checkoutWindowRef.current;
    if (tab && !tab.closed) {
      if (checkoutWindowSessionRef.current !== sid) {
        try {
          tab.location.href = podCheckoutPageUrl(paymentDelivery.id, sid);
        } catch {
          setCheckoutNeedsClick(true);
          return;
        }
        checkoutWindowSessionRef.current = sid;
      }
      openedCheckoutSessionsRef.current.add(sid);
      setCheckoutNeedsClick(false);
      console.info("[POD] opened HamroPay checkout tab", { delivery_id: paymentDelivery.id, session_id: sid });
      return;
    }

    setCheckoutNeedsClick(true);
  }, [paymentSession, paymentDelivery, paymentMethod, checkoutReady]);

  const [filterStatus, setFilterStatus] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  async function load() {
    setLoading(true);
    try {
      // Active work comes first from the API; page through history (max 500 rows).
      let nextRows = [];
      for (let page = 1; page <= 5; page += 1) {
        const batch = await staffGetDeliveries({ per_page: 100, page });
        nextRows = nextRows.concat(batch);
        if (batch.length < 100) break;
      }
      const seen = new Set();
      nextRows = nextRows.filter((row) => (seen.has(row.id) ? false : seen.add(row.id)));
      setRows(nextRows);
      refreshMenuBadges();
      setSelectedDelivery((current) => {
        if (!current) return current;

        return nextRows.find((row) => row.id === current.id) || current;
      });

      return nextRows;
    } catch {
      message.error("Could not load deliveries.");
      return [];
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const [currentUserId, setCurrentUserId] = useState(() => getUser()?.id);
  useEffect(() => {
    const u = getUser();
    if (u?.id) setCurrentUserId(u.id);
  }, []);

  useStaffSocket(currentUserId, {
    onDeliveryAssigned: () => {
      load();
    },
    onDeliveryUpdated: () => {
      load();
    },
  });

  useEffect(() => {
    if (
      !paymentDelivery ||
      !isCollectable(paymentDelivery) ||
      paymentMethod !== "online"
    ) {
      setPaymentSession(null);
      setPaymentSessionError("");
      setPaymentSessionLoading(false);
      return undefined;
    }

    let cancelled = false;
    setPaymentSession(null);
    setPaymentSessionError("");
    setPaymentSessionLoading(true);

    staffCreatePodPayment(paymentDelivery.id)
      .then((session) => {
        if (!cancelled) {
          setPaymentSession(session || null);
          // Setup / provider failures on create are returned as HTTP 422 (catch).
          // If a session still comes back failed, show it once via the failed Alert below.
          setPaymentSessionError("");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setPaymentSession(null);
          setPaymentSessionError(
            apiErrorMessage(
              error,
              "Could not create the online POD payment session."
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPaymentSessionLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [paymentDelivery, paymentMethod, paymentSessionRetry]);

  useEffect(() => {
    if (
      !paymentDelivery ||
      !isCollectable(paymentDelivery) ||
      paymentMethod !== "online" ||
      !(paymentSession?.payment_session_id || paymentSession?.session_id) ||
      !["pending", "ready"].includes(paymentSession.status)
    ) {
      return undefined;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const session = await staffGetPodPayment(
          paymentDelivery.id,
          false
        );

        if (!cancelled && session) {
          setPaymentSession(session);
          // Failed status is shown once by the status Alert (avoid duplicating last_error).
          setPaymentSessionError("");
        }
      } catch (error) {
        if (!cancelled) {
          setPaymentSessionError(
            apiErrorMessage(
              error,
              "Could not refresh the payment status."
            )
          );
        }
      }
    };

    // Poll immediately, then every 4s, so paid status is not delayed one interval.
    poll();
    const interval = setInterval(poll, 4000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    paymentDelivery,
    paymentMethod,
    paymentSession?.payment_session_id,
    paymentSession?.session_id,
    paymentSession?.status,
  ]);

  async function run(action, actionKey = "", successMessage = "") {
    if (actionKey && busyAction) return false;

    if (actionKey) setBusyAction(actionKey);

    try {
      const result = await action();
      message.success(successMessage || "Updated.");
      setFailedRow(null);
      form.resetFields();
      await load();
      return result ?? true;
    } catch (e) {
      message.error(runErrorText(e, "Action failed."), 5);
      return false;
    } finally {
      if (actionKey) setBusyAction("");
    }
  }

  async function arriveAtLocation(delivery) {
    const result = await run(
      () => staffArriveAtDelivery(delivery.id),
      `arrive:${delivery.id}`
    );

    if (!result) return;

    const arrivedDelivery = {
      ...delivery,
      ...(typeof result === "object" ? result : {}),
      arrived_at:
        result?.arrived_at || delivery.arrived_at || new Date().toISOString(),
    };

    setSelectedDelivery(arrivedDelivery);
    openDeliveryConfirmation(arrivedDelivery);
  }

  function openDeliveryConfirmation(delivery) {
    paymentForm.resetFields();
    setPaymentMethod("cash");
    paymentForm.setFieldsValue({
      ...(isCollectable(delivery) ? { payment_method: "cash" } : {}),
      customer_confirmed: false,
      customer_name: "",
      customer_signature: "",
    });
    setPaymentSession(null);
    setPaymentSessionError("");
    setPaymentSessionLoading(false);
    setCheckoutNeedsClick(false);
    setPaymentDelivery(delivery);
  }

  function closePaymentConfirmation() {
    setCheckoutNeedsClick(false);
    setPaymentDelivery(null);
    setPaymentSession(null);
    setPaymentSessionError("");
    setPaymentSessionLoading(false);
    setPaymentMethod("cash");
    paymentForm.resetFields();
  }

  async function retryPaymentSession() {
    if (paymentDelivery) {
      openCheckoutTabOnClick(paymentDelivery.id);
    }
    if (!paymentDelivery) {
      setPaymentSessionRetry((value) => value + 1);
      return;
    }

    setPaymentSessionError("");
    setPaymentSessionLoading(true);
    try {
      const session = await staffGetPodPayment(paymentDelivery.id, true);
      if (session) {
        setPaymentSession(session);
        setPaymentSessionError("");
        return;
      }
    } catch (error) {
      setPaymentSessionError(
        apiErrorMessage(error, "Could not retry the payment session.")
      );
    } finally {
      setPaymentSessionLoading(false);
    }

    setPaymentSession(null);
    setPaymentSessionRetry((value) => value + 1);
  }

  async function submitDeliveryPayment() {
    if (!paymentDelivery) return;

    let values;
    try {
      values = await paymentForm.validateFields();
    } catch {
      return;
    }

    const collectable = isCollectable(paymentDelivery);

    if (
      collectable &&
      values.payment_method === "online" &&
      paymentSession?.status !== "paid"
    ) {
      message.warning(
        "Wait until the online payment is confirmed as paid."
      );
      return;
    }

    if (!canCompleteDelivery(paymentDelivery)) {
      message.warning("Arrive at the delivery location before completing.");
      return;
    }

    const receiptProof = {
      customer_confirmed: true,
      customer_name: String(values.customer_name || "").trim(),
      customer_signature: values.customer_signature,
    };

    if (!values.customer_confirmed) {
      message.warning("Customer confirmation is required.");
      return;
    }

    const payload = collectable
      ? {
          ...receiptProof,
          payment_method: values.payment_method,
          pod_collected_amount: collectableAmount(paymentDelivery),
          ...(values.payment_method === "online" || values.payment_method === "qr"
            ? {
                merchant_txn_id:
                  paymentSession?.merchant_txn_id ||
                  paymentSession?.session_id ||
                  paymentSession?.payment_session_id,
                payment_session_id:
                  paymentSession?.session_id ||
                  paymentSession?.payment_session_id ||
                  paymentSession?.merchant_txn_id,
                payment_reference:
                  paymentSession?.payment_reference ||
                  paymentSession?.transaction_id ||
                  paymentSession?.merchant_txn_id ||
                  paymentSession?.session_id ||
                  paymentSession?.payment_session_id,
                paid: paymentSession?.status === "paid" || paymentSession?.paid === true,
              }
            : {}),
        }
      : receiptProof;

    const success = await run(
      () => staffMarkDelivered(paymentDelivery.id, payload),
      `deliver:${paymentDelivery.id}`
    );

    if (success) {
      closePaymentConfirmation();
      setSelectedDelivery(null);
    }
  }

  const filteredRows = useMemo(() => {
    let result =
      filterStatus === "all"
        ? rows
        : rows.filter((row) => row.status === filterStatus);

    if (searchText) {
      const search = searchText.toLowerCase();
      result = result.filter(
        (row) =>
          row.shipment?.tracking_number?.toLowerCase().includes(search) ||
          row.shipment?.receiver_name?.toLowerCase().includes(search) ||
          row.shipment?.receiver_phone?.includes(search) ||
          row.shipment?.delivery_address?.toLowerCase().includes(search) ||
          row.delivery_run?.run_number?.toLowerCase().includes(search)
      );
    }

    return result;
  }, [rows, filterStatus, searchText]);

  // Stay on a real page when the list shrinks (filter, search, refresh).
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    if (currentPage > lastPage) setCurrentPage(lastPage);
  }, [filteredRows.length, pageSize, currentPage]);

  const paginatedRows =
    viewMode === "list"
      ? filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : filteredRows;

  const statusCounts = useMemo(
    () =>
      rows.reduce(
        (counts, row) => {
          const status = row.status || "unknown";
          counts[status] = (counts[status] || 0) + 1;
          counts.all += 1;
          return counts;
        },
        { all: 0, assigned: 0, accepted: 0, out_for_delivery: 0, delivered: 0, failed: 0 }
      ),
    [rows]
  );

  // Active individual deliveries (not waiting on a DR run that is still collecting).
  const legacyActiveCount = useMemo(
    () => rows.filter((r) => ["assigned", "accepted", "out_for_delivery"].includes(r.status) && !onCollectingRun(r)).length,
    [rows]
  );

  const statusTabs = [
    { label: `All (${statusCounts.all})`, value: "all" },
    {
      label: `Assigned (${statusCounts.assigned})`,
      value: "assigned",
    },
    {
      label: `Accepted (${statusCounts.accepted})`,
      value: "accepted",
    },
    {
      label: `Out for Delivery (${statusCounts.out_for_delivery})`,
      value: "out_for_delivery",
    },
    {
      label: `Delivered (${statusCounts.delivered})`,
      value: "delivered",
    },
    {
      label: `Failed (${statusCounts.failed})`,
      value: "failed",
    },
  ];

  const renderListItem = (delivery) => {
    const shipment = delivery.shipment || {};
    const deliveryIsCollectable = isCollectable(delivery);
    const amount = collectableAmount(delivery);

    return (
      <List.Item
        key={delivery.id}
        className={styles.listItem}
        onClick={() => setSelectedDelivery(delivery)}
        style={{ cursor: "pointer" }}
        extra={
          <Tag color={STATUS_COLORS[delivery.status] || "default"}>
            {STATUS_DISPLAY[delivery.status] || delivery.status || "-"}
          </Tag>
        }
      >
        <List.Item.Meta
          avatar={
            <Badge
              count={deliveryIsCollectable ? `Rs.${amount.toFixed(2)}` : null}
              style={{ backgroundColor: "#faad14" }}
            >
              <Avatar style={{ backgroundColor: "#1890ff" }} size={48}>
                {shipment.receiver_name?.charAt(0) || "?"}
              </Avatar>
            </Badge>
          }
          title={
            <div>
              <div style={{ fontWeight: 600, fontSize: "14px" }}>
                {shipment.tracking_number || "N/A"}
                {delivery.delivery_run ? (
                  <Tag color={delivery.delivery_run.active ? "purple" : "default"} style={{ marginLeft: 8, fontFamily: "monospace" }}>
                    {delivery.delivery_run.run_number}
                    {delivery.delivery_run.sequence ? ` · stop ${delivery.delivery_run.sequence}` : ""}
                    {onCollectingRun(delivery) ? (delivery.delivery_run.item_status === "bagged" ? " · bagged" : " · to bag") : ""}
                  </Tag>
                ) : null}
              </div>
              <div style={{ fontSize: "12px", color: "#666", marginTop: "2px" }}>
                {shipment.receiver_name || "N/A"}
              </div>
            </div>
          }
          description={
            <div style={{ fontSize: "12px", color: "#888", marginTop: "4px" }}>
              <div>
                {(() => {
                  const address = shipment.delivery_address || shipment.receiver_address || "N/A";
                  return address.length > 60 ? `${address.substring(0, 60)}...` : address;
                })()}
              </div>
              <div style={{ marginTop: "4px" }}>
                <PhoneOutlined style={{ marginRight: "4px" }} />
                {shipment.receiver_phone || "N/A"}
              </div>
            </div>
          }
        />
      </List.Item>
    );
  };

  const renderDetailedCard = (delivery) => {
    const shipment = delivery.shipment || {};
    const deliveryIsCollectable = isCollectable(delivery);
    const amount = collectableAmount(delivery);

    return (
      <Card
        key={delivery.id}
        className={styles.deliveryCard}
        style={{ marginBottom: "16px" }}
        title={
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <span style={{ fontSize: "14px", color: "#666" }}>Tracking: </span>
              <span style={{ fontSize: "16px", fontWeight: "bold" }}>
                {shipment.tracking_number || "N/A"}
              </span>
            </div>
            <Tag color={STATUS_COLORS[delivery.status]}>
              {STATUS_DISPLAY[delivery.status]}
            </Tag>
          </div>
        }
        extra={
          <Button
            size="small"
            type="text"
            icon={<FileTextOutlined />}
            onClick={() => setSelectedDelivery(delivery)}
          >
            Details
          </Button>
        }
      >
        <div className={styles.cardContent}>
          <Row gutter={16}>
            <Col xs={24} sm={12} md={6}>
              <Statistic
                title="Customer"
                value={shipment.receiver_name || "N/A"}
                valueStyle={{ fontSize: "12px" }}
              />
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Statistic
                title="Phone"
                value={
                  <a href={`tel:${shipment.receiver_phone}`} style={{ color: "#0066cc" }}>
                    {shipment.receiver_phone || "N/A"}
                  </a>
                }
                valueStyle={{ fontSize: "12px" }}
              />
            </Col>
            {deliveryIsCollectable && (
              <Col xs={24} sm={12} md={6}>
                <Statistic
                  title="POD collection"
                  value={amount}
                  prefix="Rs."
                  precision={2}
                  valueStyle={{ fontSize: "14px", color: "#faad14", fontWeight: "bold" }}
                />
              </Col>
            )}
            <Col xs={24} sm={12} md={6}>
              <Statistic
                title="Items"
                value={shipment.packet_products?.length || 0}
                valueStyle={{ fontSize: "12px" }}
              />
            </Col>
          </Row>

          <div
            style={{
              marginTop: "16px",
              backgroundColor: "#f5f5f5",
              padding: "12px",
              borderRadius: "4px",
              lineHeight: "1.6",
              fontSize: "12px",
            }}
          >
            <EnvironmentOutlined style={{ marginRight: "6px", color: "#ff6b35" }} />
            {shipment.delivery_address || shipment.receiver_address || "N/A"}
          </div>

          <div className={styles.actionSection} style={{ marginTop: "16px" }}>
            <Space wrap size="small">
              <Button
                size="small"
                type="primary"
                disabled={delivery.status !== "assigned" || !!busyAction || onCollectingRun(delivery)}
                loading={busyAction === `accept:${delivery.id}`}
                onClick={() => run(() => staffAcceptDelivery(delivery.id), `accept:${delivery.id}`)}
              >
                Accept
              </Button>
              <Button
                size="small"
                disabled={
                  !!busyAction ||
                  !["accepted", "assigned"].includes(delivery.status) ||
                  onCollectingRun(delivery)
                }
                loading={busyAction === `out:${delivery.id}`}
                onClick={() => run(() => staffOutForDelivery(delivery.id), `out:${delivery.id}`)}
              >
                Out For Delivery
              </Button>
              <Button
                size="small"
                type={delivery.arrived_at ? "default" : "primary"}
                disabled={
                  !!busyAction ||
                  delivery.status !== "out_for_delivery" ||
                  !!delivery.arrived_at
                }
                loading={busyAction === `arrive:${delivery.id}`}
                onClick={() => arriveAtLocation(delivery)}
              >
                {delivery.arrived_at ? "At Location" : "Arrived at Location"}
              </Button>
              <Button
                size="small"
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={
                  !!busyAction ||
                  delivery.status !== "out_for_delivery" ||
                  !canCompleteDelivery(delivery)
                }
                loading={busyAction === `deliver:${delivery.id}`}
                onClick={() => openDeliveryConfirmation(delivery)}
              >
                {canCompleteDelivery(delivery) ? (isCollectable(delivery) ? "Collect & complete" : "Confirm receipt & complete") : "Complete after arrival"}
              </Button>
              <Button
                size="small"
                danger
                disabled={delivery.status !== "out_for_delivery" || !!busyAction}
                onClick={() => setFailedRow(delivery)}
              >
                Failed
              </Button>
            </Space>
          </div>
        </div>
      </Card>
    );
  };

  const renderDetailedDrawer = (delivery) => {
    if (!delivery) return null;

    const shipment = delivery.shipment || {};
    const deliveryIsCollectable = isCollectable(delivery);
    const amount = collectableAmount(delivery);
    const coordinates = destinationCoordinates(delivery);

    return (
      <Drawer
        title={`Delivery Details - ${shipment.tracking_number || "N/A"}`}
        placement="right"
        width={500}
        onClose={() => setSelectedDelivery(null)}
        open={!!selectedDelivery}
      >
        <div className={styles.drawerContent}>
          <Card size="small" style={{ marginBottom: 16 }}>
            <div
              style={{
                fontSize: 12,
                color: "#6b7280",
                marginBottom: 10,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              Delivery progress
            </div>
            <Steps
              size="small"
              current={deliveryProgressStep(delivery)}
              status={delivery.status === "failed" ? "error" : undefined}
              items={[
                { title: "Assigned" },
                { title: "Accepted" },
                { title: "On the way" },
                { title: "At location" },
                { title: "Completed" },
              ]}
            />
          </Card>

          {delivery.arrived_at && delivery.status === "out_for_delivery" && (
            <Alert
              type="success"
              showIcon
              message="You are at the delivery location"
              description={
                deliveryIsCollectable
                  ? "Collect the exact amount directly for the merchant, or verify the online QR payment before completing delivery."
                  : "Prepaid: confirm receiver name and signature only - no cash or QR collection."
              }
              style={{ marginBottom: 16 }}
            />
          )}

          <div className={styles.section}>
            <h4 style={{ marginBottom: "12px", color: "#333", fontWeight: "600" }}>
              Customer Information
            </h4>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <div className={styles.label}>Name</div>
                <div className={styles.value}>{shipment.receiver_name || "N/A"}</div>
              </div>
              <div className={styles.infoItem}>
                <div className={styles.label}>Phone</div>
                <div className={styles.value}>
                  <a href={`tel:${shipment.receiver_phone}`}>
                    {shipment.receiver_phone || "N/A"}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className={styles.section}>
            <h4 style={{ marginBottom: "12px", color: "#333", fontWeight: "600" }}>
              <EnvironmentOutlined style={{ marginRight: "6px", color: "#ff6b35" }} />
              Delivery Address
            </h4>
            <div
              style={{
                backgroundColor: "#f5f5f5",
                padding: "12px",
                borderRadius: "4px",
                lineHeight: "1.6",
              }}
            >
              {shipment.delivery_address || shipment.receiver_address || "N/A"}
            </div>
          </div>

          {coordinates ? (
            <Card size="small" style={{ marginBottom: 16 }}>
              <div
                style={{
                  fontSize: 12,
                  color: "#6b7280",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                Delivery coordinates
              </div>
              <div
                style={{
                  fontFamily: "monospace",
                  fontSize: 13,
                  marginBottom: 10,
                }}
              >
                {coordinates.label}
              </div>
              <Space wrap size="small">
                <Button
                  size="small"
                  type="primary"
                  href={coordinates.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Navigate with Google Maps
                </Button>
                <Button
                  size="small"
                  href={coordinates.appleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Apple Maps
                </Button>
                <Button
                  size="small"
                  type="link"
                  href={coordinates.openStreetMapUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap
                </Button>
              </Space>
            </Card>
          ) : (
            <Alert
              type="warning"
              showIcon
              message="No delivery coordinates saved"
              description="Use the address as a fallback. Ask the branch or merchant to save a map pin for this shipment."
              style={{ marginBottom: 16 }}
            />
          )}

          <div className={styles.section}>
            <h4 style={{ marginBottom: "12px", color: "#333", fontWeight: "600" }}>
              Shipment Details
            </h4>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <div className={styles.label}>Items</div>
                <div className={styles.value}>{shipment.packet_products?.length || 0}</div>
              </div>
              <div className={styles.infoItem}>
                <div className={styles.label}>Type</div>
                <div className={styles.value}>{delivery.delivery_type || "Standard"}</div>
              </div>
            </div>

            {shipment.packet_products && shipment.packet_products.length > 0 && (
              <div style={{ marginTop: "12px" }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: "600",
                    marginBottom: "8px",
                    color: "#666",
                  }}
                >
                  Items:
                </div>
                <ul style={{ margin: "0", paddingLeft: "20px" }}>
                  {shipment.packet_products.map((product, idx) => (
                    <li key={idx} style={{ fontSize: "12px", marginBottom: "4px" }}>
                      {product.name || "Item"} {product.quantity ? `x${product.quantity}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {deliveryIsCollectable && (
            <div
              style={{
                backgroundColor: "#fffacd",
                padding: "12px",
                borderRadius: "4px",
                marginBottom: "16px",
              }}
            >
              <h4 style={{ marginBottom: "8px", color: "#333", fontWeight: "600" }}>
                <DollarOutlined style={{ marginRight: "6px", color: "#faad14" }} />
                POD collection
              </h4>
              <div style={{ fontSize: "24px", fontWeight: "bold", color: "#faad14" }}>
                Rs. {amount.toFixed(2)}
              </div>
              <div style={{ marginTop: "6px", color: "#666" }}>
                The rider collects this amount from the customer for the merchant. Cash
                is collected by the rider on the merchant&apos;s behalf; online payment is
                verified through HamroPay (marketplace HQ credentials + store sub-merchant).
              </div>
            </div>
          )}

          {!deliveryIsCollectable && (
            <Alert
              type="success"
              showIcon
              message="Prepaid - no collection at the door"
              description="Do not collect cash or open online QR. Confirm the receiver, take their name and signature, then complete."
              style={{ marginBottom: 16 }}
            />
          )}

          <div style={{ marginTop: "24px" }}>
            {onCollectingRun(delivery) ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message={`On ${delivery.delivery_run.run_number}: ${
                  delivery.delivery_run.item_status === "bagged" ? "bagged" : "collect and bag it"
                } in My Active Run, then tap Start run.`}
              />
            ) : null}
            <Space direction="vertical" style={{ width: "100%" }}>
              <Button
                block
                size="large"
                type="primary"
                disabled={delivery.status !== "assigned" || !!busyAction || onCollectingRun(delivery)}
                loading={busyAction === `accept:${delivery.id}`}
                onClick={() => run(() => staffAcceptDelivery(delivery.id), `accept:${delivery.id}`)}
              >
                Accept Delivery
              </Button>
              <Button
                block
                size="large"
                disabled={
                  !!busyAction ||
                  !["accepted", "assigned"].includes(delivery.status) ||
                  onCollectingRun(delivery)
                }
                loading={busyAction === `out:${delivery.id}`}
                onClick={() => run(() => staffOutForDelivery(delivery.id), `out:${delivery.id}`)}
              >
                Out For Delivery
              </Button>
              <Button
                block
                size="large"
                type={delivery.arrived_at ? "default" : "primary"}
                disabled={
                  !!busyAction ||
                  delivery.status !== "out_for_delivery" ||
                  !!delivery.arrived_at
                }
                loading={busyAction === `arrive:${delivery.id}`}
                onClick={() => arriveAtLocation(delivery)}
              >
                {delivery.arrived_at ? "At Location" : "Arrived at Location"}
              </Button>
              <Button
                block
                size="large"
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={
                  !!busyAction ||
                  delivery.status !== "out_for_delivery" ||
                  !canCompleteDelivery(delivery)
                }
                loading={busyAction === `deliver:${delivery.id}`}
                onClick={() => openDeliveryConfirmation(delivery)}
              >
                {canCompleteDelivery(delivery) ? (isCollectable(delivery) ? "Collect & complete" : "Confirm receipt & complete") : "Complete after arrival"}
              </Button>
              <Button
                block
                size="large"
                danger
                disabled={delivery.status !== "out_for_delivery" || !!busyAction}
                onClick={() => setFailedRow(delivery)}
              >
                Mark Failed
              </Button>
            </Space>
          </div>
        </div>
      </Drawer>
    );
  };

  const completionIsCollectable = isCollectable(paymentDelivery);

  return (
    <>
      {/* Live GPS Tracking Status for Rider's Device */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          padding: "10px 14px",
          background: gpsActive ? "#f0fdf4" : isInsecureOrigin ? "#fffbeb" : "#f8fafc",
          border: `1px solid ${gpsActive ? "#86efac" : isInsecureOrigin ? "#fde68a" : "#e2e8f0"}`,
          borderRadius: 8,
          marginBottom: 14,
          gap: 10,
        }}
      >
        <Space size={8} wrap>
          <span style={{ fontSize: 16 }}>{gpsActive ? "🟢" : isInsecureOrigin ? "⚠️" : "📡"}</span>
          <span style={{ color: gpsActive ? "#15803d" : isInsecureOrigin ? "#b45309" : "#475569", fontWeight: 700, fontSize: 13 }}>
            {gpsActive
              ? "Live GPS Active · Transmitting to Run Maps & Dispatch"
              : isInsecureOrigin
              ? "HTTP Origin: Browser blocks auto-GPS on plain HTTP IP"
              : "Live GPS Ready"}
          </span>
          {gpsStatus && Number.isFinite(Number(gpsStatus.lat)) && Number.isFinite(Number(gpsStatus.lng)) && (
            <span style={{ fontSize: 12, color: "#64748B" }}>
              ({Number(gpsStatus.lat).toFixed(5)}, {Number(gpsStatus.lng).toFixed(5)})
              {Number.isFinite(Number(gpsStatus.speed)) ? ` • ${Math.round(Number(gpsStatus.speed))} km/h` : ""}
              {Number.isFinite(Number(gpsStatus.accuracy)) ? ` • Acc ±${Math.round(Number(gpsStatus.accuracy))}m` : ""}
              {gpsStatus.time ? ` • ${gpsStatus.time}` : ""}
            </span>
          )}
        </Space>

        <Space size={8} wrap>
          <Button
            size="small"
            icon={<HomeOutlined />}
            loading={gpsSending}
            onClick={() => sendCustomCoordinate(27.6915, 85.3420, 0)}
            style={{ borderColor: "#0284c7", color: "#0284c7", fontWeight: 600 }}
          >
            🏢 At KTM Franchise
          </Button>
          {isInsecureOrigin && (
            <Button
              size="small"
              type="primary"
              onClick={() => setCustomCoordModal(true)}
              style={{ background: "#d97706", borderColor: "#d97706" }}
            >
              Send GPS Coords (HTTP Mode)
            </Button>
          )}
          <Button
            size="small"
            icon={<EnvironmentOutlined />}
            loading={gpsSending}
            onClick={pingLocationNow}
            style={{ borderColor: "#10b981", color: "#047857", fontWeight: 600 }}
          >
            Send Real GPS Ping
          </Button>
        </Space>
      </div>

      {/* Manual / HTTP IP Coordinate Sender Modal */}
      <Modal
        title="Send Rider GPS Location (HTTP IP Testing)"
        open={customCoordModal}
        onCancel={() => setCustomCoordModal(false)}
        footer={null}
        width={520}
      >
        <div style={{ padding: "8px 0" }}>
          <Alert
            type="warning"
            showIcon
            message="Why browser GPS is blocked on HTTP IP"
            description={
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Browsers restrict <code>navigator.geolocation</code> to HTTPS or localhost. To test on <code>http://103.160.22.123</code>, you can:
                <ol style={{ paddingLeft: 18, margin: "6px 0" }}>
                  <li>Use the quick coordinate presets below to test the live delivery run map immediately.</li>
                  <li>Or enable Chrome flag: <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> and add <code>http://103.160.22.123</code>.</li>
                </ol>
              </div>
            }
            style={{ marginBottom: 16 }}
          />

          <div style={{ marginBottom: 12, fontWeight: 600 }}>Quick Kathmandu Route Locations:</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
            <Button size="small" onClick={() => sendCustomCoordinate(27.6915, 85.3420, 24)}>
              🏢 Baneshwor (27.6915, 85.3420)
            </Button>
            <Button size="small" onClick={() => sendCustomCoordinate(27.6792, 85.3494, 28)}>
              🏍️ Koteshwor (27.6792, 85.3494)
            </Button>
            <Button size="small" onClick={() => sendCustomCoordinate(27.6660, 85.3340, 20)}>
              🏍️ Gwarko (27.6660, 85.3340)
            </Button>
            <Button size="small" onClick={() => sendCustomCoordinate(27.6672, 85.3242, 22)}>
              🏍️ Lagankhel (27.6672, 85.3242)
            </Button>
            <Button size="small" onClick={() => sendCustomCoordinate(27.6575, 85.3255, 30)}>
              📍 Satdobato (27.6575, 85.3255)
            </Button>
          </div>

          <div style={{ marginBottom: 12, fontWeight: 600 }}>Or Enter Custom GPS Coordinates:</div>
          <Row gutter={8} style={{ marginBottom: 12 }}>
            <Col span={9}>
              <Input
                addonBefore="Lat"
                placeholder="27.6915"
                value={customLat}
                onChange={(e) => setCustomLat(e.target.value)}
              />
            </Col>
            <Col span={9}>
              <Input
                addonBefore="Lng"
                placeholder="85.3420"
                value={customLng}
                onChange={(e) => setCustomLng(e.target.value)}
              />
            </Col>
            <Col span={6}>
              <Input
                addonBefore="km/h"
                placeholder="25"
                value={customSpeed}
                onChange={(e) => setCustomSpeed(e.target.value)}
              />
            </Col>
          </Row>

          <Button
            type="primary"
            block
            loading={gpsSending}
            onClick={() => sendCustomCoordinate(customLat, customLng, customSpeed)}
            style={{ background: "#0284c7", borderColor: "#0284c7" }}
          >
            Broadcast GPS Coordinate to Live Map
          </Button>
        </div>
      </Modal>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ maxWidth: "100%", overflowX: "auto" }}>
          <Segmented
            value={staffTab}
            onChange={setStaffTab}
            size="middle"
            options={[
              {
                label: (
                  <Space size={6}>
                    <CarOutlined />
                    <span>My runs{activeRunCount ? ` (${activeRunCount})` : ""}</span>
                  </Space>
                ),
                value: "runs",
              },
              {
                label: (
                  <Space size={6}>
                    <UnorderedListOutlined />
                    <span>All deliveries{legacyActiveCount ? ` (${legacyActiveCount} active)` : ""}</span>
                  </Space>
                ),
                value: "list",
              },
            ]}
          />
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
          Refresh
        </Button>
      </div>

      {staffTab === "runs" ? (
        <StaffRunPanel
          deliveries={rows}
          onOpenDelivery={setSelectedDelivery}
          onChanged={load}
          busyAction={busyAction}
          onRunsLoaded={(list) => setActiveRunCount(list.length)}
          legacyActiveCount={legacyActiveCount}
          onShowList={() => {
            setFilterStatus("all");
            setStaffTab("list");
          }}
          onDeliveryAction={(delivery, action) => {
            if (!delivery?.id) return;
            if (action === "accept") {
              run(() => staffAcceptDelivery(delivery.id), `accept:${delivery.id}`, "Delivery accepted.");
            } else if (action === "out") {
              run(() => staffOutForDelivery(delivery.id), `out:${delivery.id}`, "Out for delivery.");
            } else if (action === "arrive") {
              arriveAtLocation(delivery);
            } else if (action === "complete") {
              openDeliveryConfirmation(delivery);
            } else if (action === "fail") {
              setFailedRow(delivery);
            }
          }}
        />
      ) : (
        <>
          <Row gutter={[12, 12]} style={{ marginBottom: "16px" }}>
        {[
          {
            title: "Assigned",
            value: statusCounts.assigned,
            hint: "Awaiting acceptance",
            color: "#722ed1",
          },
          {
            title: "Out for Delivery",
            value: statusCounts.out_for_delivery,
            hint: "On the road",
            color: "#1677ff",
          },
          {
            title: "Delivered",
            value: statusCounts.delivered,
            hint: "Completed",
            color: "#389e0d",
          },
          {
            title: "Failed",
            value: statusCounts.failed,
            hint: "Needs attention",
            color: "#cf1322",
          },
        ].map((summary) => (
          <Col xs={12} md={6} key={summary.title}>
            <Card
              size="small"
              style={{
                borderRadius: 12,
                borderTop: `3px solid ${summary.color}`,
              }}
            >
              <Statistic
                title={summary.title}
                value={summary.value}
                valueStyle={{ color: summary.color, fontWeight: 700 }}
              />
              <div style={{ color: "#8c8c8c", fontSize: 12, marginTop: 4 }}>
                {summary.hint}
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card
        style={{ marginBottom: "24px", borderRadius: 12 }}
        title={
          <div>
            <h2 style={{ margin: 0 }}>Deliveries</h2>
            <p style={{ margin: "4px 0 0 0", color: "#666", fontSize: "12px" }}>
              {statusCounts.all} {statusCounts.all === 1 ? "delivery" : "deliveries"} in your assigned history
            </p>
          </div>
        }
        extra={
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            Refresh
          </Button>
        }
      >
        <div style={{ marginBottom: "16px", maxWidth: "100%", overflowX: "auto" }}>
          <Segmented
            options={statusTabs}
            value={filterStatus}
            onChange={(value) => {
              setFilterStatus(value);
              setCurrentPage(1);
            }}
          />
        </div>

        <Row gutter={16} style={{ marginBottom: "16px" }}>
          <Col xs={24} sm={16}>
            <Input
              placeholder="Search by tracking #, name, phone, address or DR..."
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setCurrentPage(1);
              }}
              allowClear
            />
          </Col>
          <Col xs={24} sm={8}>
            <Segmented
              value={viewMode}
              onChange={setViewMode}
              options={[
                { label: <UnorderedListOutlined title="List View" />, value: "list" },
                { label: <MenuOutlined title="Detailed View" />, value: "detailed" },
              ]}
              block
            />
          </Col>
        </Row>
      </Card>

      <Spin spinning={loading}>
        {filteredRows.length === 0 ? (
          <Empty
            description={filterStatus === "all" ? "No deliveries assigned" : "No deliveries with this status"}
            style={{ marginTop: "50px" }}
          />
        ) : viewMode === "list" ? (
          <>
            <List dataSource={paginatedRows} renderItem={renderListItem} split bordered />
            {filteredRows.length > pageSize && (
              <div style={{ textAlign: "center", marginTop: "24px" }}>
                <Pagination
                  current={currentPage}
                  pageSize={pageSize}
                  total={filteredRows.length}
                  onChange={setCurrentPage}
                  pageSizeOptions={[5, 10, 20, 50]}
                  onShowSizeChange={(_, size) => {
                    setPageSize(size);
                    setCurrentPage(1);
                  }}
                  showSizeChanger
                  showTotal={(total) => `Total ${total} deliveries`}
                />
              </div>
            )}
          </>
        ) : (
          <div>{paginatedRows.map(renderDetailedCard)}</div>
        )}
      </Spin>
        </>
      )}

      {renderDetailedDrawer(selectedDelivery)}

      <Modal
        title={
          completionIsCollectable
            ? paymentMethod === "online"
              ? "Verify payment & receiver proof"
              : "Confirm cash collection & receiver proof"
            : "Confirm customer receipt"
        }
        open={!!paymentDelivery}
        onCancel={closePaymentConfirmation}
        onOk={submitDeliveryPayment}
        okText={
          completionIsCollectable
            ? paymentMethod === "online"
              ? "Verify payment & deliver"
              : "Confirm cash collected & deliver"
            : "Confirm receipt & deliver"
        }
        okButtonProps={{
          disabled:
            completionIsCollectable &&
            paymentMethod === "online" &&
            (paymentSessionLoading || paymentSession?.status !== "paid"),
        }}
        width={540}
        destroyOnHidden
      >
        {completionIsCollectable ? (
          <>
            <Alert
              type="info"
              showIcon
              message={`${paymentTypeLabel(paymentDelivery)} - collect Rs. ${collectableAmount(paymentDelivery).toFixed(2)} for ${
                paymentDelivery?.shipment?.merchant?.name || "the merchant"
              }.`}
              description={
                paymentMethod === "online"
                  ? "Customer pays via the Tukaatu / HamroPay QR (merchant doorstep). After payment is verified, take receiver name and signature, then complete."
                  : "Collect exact cash for the merchant. After delivery, that cash must be deposited at the branch before merchant settlement."
              }
              style={{ marginBottom: 16 }}
            />

              <Form form={paymentForm} layout="vertical">
              <Form.Item
                name="payment_method"
                label="How was the POD amount collected?"
                rules={[{ required: true, message: "Select a payment method." }]}
              >
                <Radio.Group
                  value={paymentMethod}
                  onChange={(event) => {
                    const method = event?.target?.value || "cash";
                    setPaymentMethod(method);
                    paymentForm.setFieldsValue({ payment_method: method });
                    if (method === "online" && paymentDelivery) {
                      openCheckoutTabOnClick(paymentDelivery.id);
                    }
                  }}
                >
                  <Space direction="vertical">
                    <Radio value="cash">Cash collected by rider for the merchant</Radio>
                    <Radio value="online">
                      Online / QR payment (merchant doorstep)
                    </Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>

              {paymentMethod === "online" && (
                <Card
                  size="small"
                  title="POD online payment"
                  style={{ marginBottom: 16 }}
                >
                  {(paymentSessionLoading || (paymentMethod === "online" && paymentSession && ["pending", "ready"].includes(paymentSession.status) && !checkoutLink && !paymentSessionError)) && (
                    <div style={{ textAlign: "center", padding: "16px 0" }}>
                      <Spin />
                      <div style={{ marginTop: 8 }}>
                        Creating online POD payment session...
                      </div>
                    </div>
                  )}

                  {paymentSessionError && (
                    <Alert
                      type="error"
                      showIcon
                      message={paymentSessionError}
                      description={
                        <Button size="small" onClick={retryPaymentSession}>
                          Retry payment session
                        </Button>
                      }
                      style={{ marginBottom: 12 }}
                    />
                  )}

                  {["pending", "ready"].includes(paymentSession?.status) && (
                    <Alert
                      type="warning"
                      showIcon
                      message={checkoutReady ? "Waiting for payment confirmation" : "Requesting the payment page from Tukaatu"}
                      description={checkoutReady ? "The HamroPay payment page opens in a new tab. Let the customer complete the exact amount there; this screen polls until the payment is confirmed." : "Creating the doorstep payment via Tukaatu. The payment page opens in a new tab as soon as it is ready."}
                      style={{ marginBottom: 12 }}
                    />
                  )}

                  {paymentSession?.status === "paid" && (
                    <Alert
                      type="success"
                      showIcon
                      message="Payment verified"
                      description="Online payment confirmed — the merchant received the payment."
                      style={{ marginBottom: 12 }}
                    />
                  )}

                  {paymentSession &&
                    ["failed", "expired", "cancelled", "refunded"].includes(
                      paymentSession.status
                    ) &&
                    !paymentSessionError && (
                      <Alert
                        type="error"
                        showIcon
                        message={
                          paymentSession.last_error ||
                          (paymentSession.status === "failed"
                            ? "Online payment failed. Retry or collect cash."
                            : `Payment session ${paymentSession.status}`)
                        }
                        description={
                          <Button size="small" onClick={retryPaymentSession}>
                            Retry payment
                          </Button>
                        }
                        style={{ marginBottom: 12 }}
                      />
                    )}

                  {paymentSession?.gateway?.api_url ? (
                    <div
                      style={{
                        marginBottom: 12,
                        fontSize: 12,
                        color: "#8c8c8c",
                        wordBreak: "break-all",
                      }}
                    >
                      Gateway: {paymentSession.gateway.marketplace_name || "Marketplace"}
                      {" - "}
                      {paymentSession.gateway.api_url}
                      {paymentSession.gateway.http_status
                        ? ` (HTTP ${paymentSession.gateway.http_status})`
                        : ""}
                    </div>
                  ) : null}

                  {checkoutReady && (
                    <div style={{ textAlign: "center", marginBottom: 12 }}>
                      {checkoutNeedsClick ? (
                        <Alert
                          type="info"
                          showIcon
                          message="Payment page ready"
                          description="Tap the button to open the HamroPay payment page in a new tab."
                          style={{ marginBottom: 8, textAlign: "left" }}
                        />
                      ) : null}
                      <Button
                        type={checkoutNeedsClick ? "primary" : "default"}
                        size="large"
                        block
                        icon={<DollarOutlined />}
                        onClick={openPaymentPageNow}
                        style={{ marginBottom: 12 }}
                      >
                        {checkoutNeedsClick ? "Open payment page" : "Open payment page again"}
                      </Button>
                    </div>
                  )}

                  {checkoutReady && checkoutLink && (
                    <div style={{ textAlign: "center", marginBottom: 12 }}>
                      <div style={{ fontSize: 12, color: "#8c8c8c", marginBottom: 6 }}>
                        Secondary: QR of the checkout link. HamroPay expects a form POST, so this QR
                        may not open the payment page on every phone - prefer the payment page above.
                      </div>
                      <div
                        style={{
                          display: "inline-block",
                          background: "#fff",
                          border: "1px solid #f0f0f0",
                          borderRadius: 8,
                          padding: 8,
                        }}
                      >
                        <QRCodeSVG
                          value={checkoutLink}
                          size={160}
                          level="M"
                          includeMargin
                          title={`Online payment QR for ${
                            paymentDelivery?.shipment?.merchant?.name || "merchant"
                          }`}
                        />
                      </div>
                      <div style={{ marginTop: 8, color: "#666", fontSize: 12 }}>
                        Amount: Rs.{" "}
                        {Number(
                          paymentSession?.amount ||
                            collectableAmount(paymentDelivery)
                        ).toFixed(2)}{" "}
                        {paymentSession?.currency || "NPR"}
                      </div>
                    </div>
                  )}

                  {(paymentSession?.merchant_txn_id ||
                    paymentSession?.payment_session_id) && (
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        color: "#666",
                        wordBreak: "break-all",
                      }}
                    >
                      Txn:{" "}
                      {paymentSession?.merchant_txn_id ||
                        paymentSession?.payment_session_id}
                    </div>
                  )}
                </Card>
              )}

              <CustomerReceiptFields />
            </Form>
          </>
        ) : (
          <>
            <Alert
              type="success"
              showIcon
              message="Prepaid - no collection at the door"
              description="Do not collect cash or open online QR. Confirm the receiver, take their name and signature, then complete."
              style={{ marginBottom: 16 }}
            />

            <Form form={paymentForm} layout="vertical">
              <Form.Item
                name="customer_confirmed"
                valuePropName="checked"
                rules={[
                  {
                    validator: (_, value) =>
                      value
                        ? Promise.resolve()
                        : Promise.reject(
                            new Error("Customer confirmation is required.")
                          ),
                  },
                ]}
              >
                <Checkbox>
                  Customer confirms that the parcel was received in good condition.
                </Checkbox>
              </Form.Item>

              <Form.Item
                name="customer_name"
                label="Received by"
                rules={[
                  { required: true, message: "Enter the receiving customer name." },
                  { max: 191, message: "The name is too long." },
                ]}
              >
                <Input placeholder="Name of the person receiving the parcel" />
              </Form.Item>

              <Form.Item
                name="customer_signature"
                label="Customer signature"
                rules={[
                  {
                    required: true,
                    message: "Ask the customer to sign before completing delivery.",
                  },
                ]}
                extra="The signature is stored privately as delivery proof."
              >
                <SignaturePad />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>

      <Modal
        title="Report Failed Delivery"
        open={!!failedRow}
        onCancel={() => setFailedRow(null)}
        onOk={() => form.validateFields().then((values) => run(() => staffMarkFailed(failedRow.id, values.reason)))}
        width={620}
      >
        {failedRow && (() => {
          const currentAttempt = Number(failedRow?.attempt_no || (failedRow?.shipment?.failed_attempts || 0) + 1);
          const maxAttempts = Number(failedRow?.shipment?.max_delivery_attempts || 3);
          const retriesAfter = Math.max(0, maxAttempts - currentAttempt);

          const presets = [
            { label: "📵 Out of Contact", reason: "Customer Out of Contact: Phone unreachable or switched off after multiple attempts" },
            { label: "📅 Rescheduled", reason: "Customer Requested Reschedule: Customer not available at address today" },
            { label: "📍 Address Incomplete", reason: "Incomplete Address: Cannot locate delivery address with provided details" },
            { label: "🚫 Customer Refused", reason: "Customer Refused: Customer rejected order at delivery" },
            { label: "💵 Cash Not Ready", reason: "Cash Not Ready: Customer does not have COD cash ready today" },
            { label: "⏱️ Insufficient Time", reason: "Insufficient Time: Could not complete delivery within shift; returning to warehouse for reassignment" },
          ];

          const selectedReason = (watchedFailedReason || "").toLowerCase();
          const isInsufficientTime = selectedReason.includes("insufficient time") || selectedReason.includes("time limit");
          const retriesRemainingNow = Math.max(0, maxAttempts - Number(failedRow?.shipment?.failed_attempts || 0));

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ background: "#f8fafc", padding: "10px 14px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontFamily: "monospace", fontSize: 13 }}>{failedRow?.shipment?.tracking_number}</strong>
                  <Tag color={retriesAfter === 0 ? "error" : "warning"}>
                    Attempt {currentAttempt} of {maxAttempts}
                  </Tag>
                </div>
                <div style={{ fontSize: 12, color: "#475569" }}>
                  <strong>Customer:</strong> {failedRow?.shipment?.receiver_name} ({failedRow?.shipment?.receiver_phone})
                  <br />
                  <strong>Address:</strong> {failedRow?.shipment?.delivery_address || failedRow?.shipment?.receiver_address}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
                  Quick Select Reason:
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {presets.map((p) => (
                    <Tag.CheckableTag
                      key={p.label}
                      checked={form.getFieldValue("reason")?.startsWith(p.reason.slice(0, 20))}
                      onChange={() => form.setFieldsValue({ reason: p.reason })}
                      style={{ padding: "4px 8px", fontSize: 12, borderRadius: 6, cursor: "pointer" }}
                    >
                      {p.label}
                    </Tag.CheckableTag>
                  ))}
                </div>
              </div>

              <Form form={form} layout="vertical" style={{ marginTop: 4 }}>
                <Form.Item
                  name="reason"
                  label="Detailed Reason & Remarks"
                  rules={[
                    { required: true, message: "Please select or enter a failure reason" },
                    { min: 10, message: "Please provide a detailed reason (minimum 10 characters)" },
                  ]}
                  style={{ marginBottom: 8 }}
                >
                  <Input.TextArea
                    rows={3}
                    placeholder="Select a reason above or type specific delivery notes..."
                  />
                </Form.Item>
              </Form>

              {isInsufficientTime ? (
                <Alert
                  type="info"
                  showIcon
                  message={`Operational carry-over: parcel returns to warehouse for reassignment with no retry deducted (${retriesRemainingNow} ${retriesRemainingNow === 1 ? "retry" : "retries"} remaining).`}
                />
              ) : retriesAfter === 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  message="Final attempt failed: No retries left. At branch reconciliation, this shipment will be marked for Return to Store (RTO) or Cancel."
                />
              ) : (
                <Alert
                  type="info"
                  showIcon
                  message={`After this failure, parcel returns to branch custody with ${retriesAfter} retry remaining for re-attempt.`}
                />
              )}
            </div>
          );
        })()}
      </Modal>
    </>
  );
}

class StaffErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("StaffDeliveries render error caught:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <Card style={{ margin: 16, borderRadius: 12, borderTop: "3px solid #ef4444" }}>
          <Alert
            type="warning"
            showIcon
            message="Deliveries Panel Notice"
            description={this.state.error?.message || "There was an issue rendering this panel. Please refresh to load the latest run."}
            action={
              <Button size="small" type="primary" onClick={() => window.location.reload()}>
                Refresh
              </Button>
            }
          />
        </Card>
      );
    }
    return this.props.children;
  }
}

export default function StaffDeliveriesPage() {
  return (
    <StaffErrorBoundary>
      <StaffDeliveriesContent />
    </StaffErrorBoundary>
  );
}

