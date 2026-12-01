"use client";

import { useEffect, useState } from "react";
import { Col, Form, Input, InputNumber, Modal, Row, Select, message } from "antd";
import { apiFetch } from "@/lib/api";

export default function EditShipmentModal({ open, shipment, onClose, onSuccess }) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !shipment) return;
    form.setFieldsValue({
      receiver_name: shipment.receiver_name || "",
      receiver_phone: shipment.receiver_phone || "",
      receiver_address: shipment.receiver_address || shipment.delivery_address || "",
      receiver_area: shipment.receiver_area || shipment.delivery_area || "",
      receiver_city: shipment.receiver_city || shipment.delivery_city || "",
      weight: shipment.weight != null ? Number(shipment.weight) : undefined,
      cod_amount: shipment.cod_amount != null ? Number(shipment.cod_amount) : undefined,
      delivery_charge: shipment.delivery_charge != null ? Number(shipment.delivery_charge) : undefined,
      delivery_charge_paid_by: shipment.delivery_charge_paid_by || "merchant",
      package_description: shipment.package_description || "",
      remarks: shipment.remarks || "",
    });
  }, [open, shipment, form]);

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      await apiFetch(`/v1/admin/shipments/${shipment.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...values,
          delivery_address: values.receiver_address,
          delivery_area: values.receiver_area,
          delivery_city: values.receiver_city,
          manual_branch_override: true,
        }),
      });
      message.success(`Shipment #${shipment.tracking_number || shipment.id} updated.`);
      onSuccess?.();
      onClose?.();
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err?.message || "Failed to update shipment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`Edit Shipment #${shipment?.tracking_number || shipment?.id || ""}`}
      onCancel={onClose}
      onOk={handleOk}
      okText="Save Changes"
      confirmLoading={saving}
      width={680}
      destroyOnClose
    >
      <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
        <Row gutter={12}>
          <Col xs={24} md={12}>
            <Form.Item
              name="receiver_name"
              label="Receiver Name"
              rules={[{ required: true, message: "Receiver name is required" }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="receiver_phone"
              label="Receiver Phone"
              rules={[{ required: true, message: "Receiver phone is required" }]}
            >
              <Input />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col xs={24} md={12}>
            <Form.Item name="receiver_area" label="Delivery Area">
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="receiver_city" label="Delivery City">
              <Input />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="receiver_address" label="Delivery Address">
          <Input.TextArea rows={2} />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={24} md={6}>
            <Form.Item name="weight" label="Weight (kg)">
              <InputNumber min={0} step={0.1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="cod_amount" label="COD Amount (Rs)">
              <InputNumber min={0} step={1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="delivery_charge" label="Delivery Charge">
              <InputNumber min={0} step={1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="delivery_charge_paid_by" label="Charge Paid By">
              <Select
                options={[
                  { value: "merchant", label: "Merchant" },
                  { value: "customer", label: "Customer" },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="package_description" label="Package Description">
          <Input />
        </Form.Item>

        <Form.Item name="remarks" label="Remarks">
          <Input.TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
