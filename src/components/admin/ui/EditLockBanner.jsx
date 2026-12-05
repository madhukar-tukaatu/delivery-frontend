"use client";

import { Alert, Button, Space, Typography } from "antd";
import { LockOutlined, SwapOutlined } from "@ant-design/icons";

const { Text } = Typography;

export default function EditLockBanner({
  lockedBy,
  takenOverBy,
  resourceLabel = "record",
  onLeave,
  onTakeOver,
}) {
  if (!lockedBy && !takenOverBy) return null;

  if (takenOverBy) {
    return (
      <Alert
        type="error"
        showIcon
        icon={<LockOutlined />}
        style={{ marginBottom: 12 }}
        message={`${takenOverBy} took over editing this ${resourceLabel}`}
        description={
          <Space wrap size={8} style={{ marginTop: 4 }}>
            <Text style={{ fontSize: 12 }}>
              Your changes may conflict. Leave or take over editing again.
            </Text>
            {onLeave && (
              <Button size="small" onClick={onLeave}>
                Leave
              </Button>
            )}
            {onTakeOver && (
              <Button size="small" type="primary" danger icon={<SwapOutlined />} onClick={onTakeOver}>
                Take Over
              </Button>
            )}
          </Space>
        }
      />
    );
  }

  return (
    <Alert
      type="warning"
      showIcon
      icon={<LockOutlined />}
      style={{ marginBottom: 12 }}
      message={`${lockedBy?.user_name || "Another user"} is currently editing this ${resourceLabel}`}
      description={
        <Space wrap size={8} style={{ marginTop: 4 }}>
          <Text style={{ fontSize: 12 }}>
            To avoid overwriting their changes, you can leave or take over the lock.
          </Text>
          {onLeave && (
            <Button size="small" onClick={onLeave}>
              Leave
            </Button>
          )}
          {onTakeOver && (
            <Button
              size="small"
              type="primary"
              style={{ background: "#0891b2", borderColor: "#0891b2" }}
              icon={<SwapOutlined />}
              onClick={onTakeOver}
            >
              Take Over
            </Button>
          )}
        </Space>
      }
    />
  );
}
