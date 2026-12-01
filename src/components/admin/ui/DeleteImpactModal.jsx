"use client";

import { useEffect, useState } from "react";
import { Alert, Checkbox, Descriptions, List, Modal, Space, Spin, Tag, Typography, message } from "antd";
import { DeleteOutlined, ExclamationCircleOutlined, WarningOutlined } from "@ant-design/icons";
import api from "@/lib/api";
import { usePermissions } from "@/hooks/usePermission";

const { Text } = Typography;

function normalizePath(url) {
  return typeof url === "string" ? url.replace(/^\/v1(?=\/)/, "") : url;
}

export default function DeleteImpactModal({
  open,
  title = "Confirm Deletion",
  entityLabel = "",
  impactUrl,
  deleteUrl,
  onClose,
  onDeleted,
}) {
  const { isSuperAdmin } = usePermissions();
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [impact, setImpact] = useState(null);
  const [error, setError] = useState(null);
  const [force, setForce] = useState(false);

  useEffect(() => {
    if (!open || !impactUrl) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setForce(false);
    setImpact(null);

    api
      .get(normalizePath(impactUrl))
      .then((res) => {
        if (!cancelled) {
          setImpact(res?.data?.data ?? res?.data ?? res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.response?.data?.message || err?.message || "Failed to analyze deletion impact.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, impactUrl]);

  const handleConfirm = async () => {
    if (!deleteUrl) return;
    try {
      setDeleting(true);
      const separator = deleteUrl.includes("?") ? "&" : "?";
      const url = force ? `${deleteUrl}${separator}force=1` : deleteUrl;
      await api.delete(normalizePath(url), {
        data: { force },
      });
      message.success(`${entityLabel || "Record"} deleted successfully.`);
      onDeleted?.();
      onClose?.();
    } catch (err) {
      message.error(err?.response?.data?.message || err?.message || "Failed to delete record.");
    } finally {
      setDeleting(false);
    }
  };

  const canDelete = Boolean(impact?.can_delete) || (Boolean(force) && isSuperAdmin);
  const blockingReasons = impact?.blocking_reasons || [];
  const warnings = impact?.warnings || [];

  return (
    <Modal
      open={open}
      title={
        <Space>
          <ExclamationCircleOutlined style={{ color: "#ff4d4f" }} />
          <span>{title}</span>
        </Space>
      }
      onCancel={onClose}
      onOk={handleConfirm}
      okText={force ? "Force Delete" : "Confirm Delete"}
      okButtonProps={{
        danger: true,
        icon: <DeleteOutlined />,
        loading: deleting,
        disabled: loading || Boolean(error) || !canDelete,
      }}
      cancelText="Cancel"
      width={620}
      destroyOnClose
    >
      {entityLabel ? (
        <div style={{ marginBottom: 12 }}>
          <Text>
            You are about to delete <Text strong>{entityLabel}</Text>.
          </Text>
        </div>
      ) : null}

      {loading ? (
        <div style={{ textAlign: "center", padding: "28px 0" }}>
          <Spin tip="Checking related pickups, deliveries, invoices & settlements..." />
        </div>
      ) : error ? (
        <Alert type="error" showIcon message={error} />
      ) : impact ? (
        <Space direction="vertical" style={{ width: "100%" }} size={12}>
          {blockingReasons.length > 0 && (
            <Alert
              type="error"
              showIcon
              message="Deletion Blocked by Financial / Operational State"
              description={
                <List
                  size="small"
                  dataSource={blockingReasons}
                  renderItem={(item) => <List.Item style={{ padding: "4px 0" }}>• {item}</List.Item>}
                />
              }
            />
          )}

          {warnings.length > 0 && (
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined />}
              message="Related Records Affected"
              description={
                <List
                  size="small"
                  dataSource={warnings}
                  renderItem={(item) => <List.Item style={{ padding: "4px 0" }}>• {item}</List.Item>}
                />
              }
            />
          )}

          {blockingReasons.length === 0 && warnings.length === 0 && (
            <Alert
              type="info"
              showIcon
              message="No dependent pickups, runs, invoices, or settlements will be affected."
            />
          )}

          {impact.impact && (
            <Descriptions size="small" bordered column={2}>
              {Array.isArray(impact.impact.pickups) && (
                <Descriptions.Item label="Pickups">
                  <Tag>{impact.impact.pickups.length}</Tag>
                </Descriptions.Item>
              )}
              {Array.isArray(impact.impact.delivery_runs) && (
                <Descriptions.Item label="Delivery Runs">
                  <Tag>{impact.impact.delivery_runs.length}</Tag>
                </Descriptions.Item>
              )}
              {Array.isArray(impact.impact.invoices) && (
                <Descriptions.Item label="Invoices">
                  <Tag>{impact.impact.invoices.length}</Tag>
                </Descriptions.Item>
              )}
              {Array.isArray(impact.impact.settlements) && (
                <Descriptions.Item label="Settlements">
                  <Tag>{impact.impact.settlements.length}</Tag>
                </Descriptions.Item>
              )}
              {typeof impact.impact.items_count === "number" && (
                <Descriptions.Item label="Linked Items">
                  <Tag>{impact.impact.items_count}</Tag>
                </Descriptions.Item>
              )}
              {typeof impact.impact.shipments_count === "number" && (
                <Descriptions.Item label="Linked Shipments">
                  <Tag>{impact.impact.shipments_count}</Tag>
                </Descriptions.Item>
              )}
            </Descriptions>
          )}

          {impact.requires_force && isSuperAdmin && (
            <Checkbox checked={force} onChange={(e) => setForce(e.target.checked)}>
              <Text type="danger" strong>
                Force Delete (Super Admin override — bypasses status/financial locks)
              </Text>
            </Checkbox>
          )}
        </Space>
      ) : null}
    </Modal>
  );
}
