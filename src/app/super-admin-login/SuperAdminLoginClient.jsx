"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Form,
  Image,
  Input,
  Spin,
  message,
} from "antd";
import {
  KeyOutlined,
  LoginOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import "../auth-pages.css";
import api from "@/lib/api";
import { getToken, getUser, routeForRole, saveAuth } from "@/lib/auth";

function unwrapResponse(response) {
  const body = response?.data ?? {};
  return {
    data: body?.data ?? body,
    message: body?.message ?? null,
  };
}

function getApiErrorMessage(error, fallback) {
  const errors = error?.response?.data?.errors;

  if (errors && typeof errors === "object") {
    const firstError = Object.values(errors).flat().find(Boolean);
    if (firstError) {
      return String(firstError);
    }
  }

  return error?.response?.data?.message || error?.message || fallback;
}

function getSafeRedirect(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//")
  ) {
    return null;
  }

  return value;
}

export default function SuperAdminLoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);

  const requestedRedirect = getSafeRedirect(searchParams.get("redirect"));

  useEffect(() => {
    const token = getToken();
    const user = getUser();

    if (token && user) {
      const destination =
        requestedRedirect || routeForRole(user?.role, user) || "/admin/dashboard";
      router.replace(destination);
      return;
    }

    setChecking(false);
  }, [router, requestedRedirect]);

  async function handleSubmit(values) {
    try {
      setLoading(true);
      const response = await api.post("/auth/super-admin/verify-pin", {
        email: values.email.trim().toLowerCase(),
        pin: values.pin.trim(),
      });

      const result = unwrapResponse(response);
      const token = result?.data?.token;
      const user = result?.data?.user;

      if (!token || !user) {
        throw new Error(
          "The verification response did not include a token and user profile."
        );
      }

      saveAuth(token, user);
      message.success(result.message || "Super admin verified successfully.");

      const destination = requestedRedirect || "/admin/dashboard";
      router.replace(destination);
      router.refresh();
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          "Verification failed. Check your email and PIN and try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f1f7fb",
        }}
      >
        <Spin size="large" tip="Checking authentication..." />
      </div>
    );
  }

  return (
    <main className="auth-page auth-login">
      <section className="auth-story">
        <Link href="/" aria-label="Tukaatu Express home">
          <Image
            src="/images/logo.png"
            alt="Tukaatu Express"
            width={160}
            preview={false}
          />
        </Link>
        <p className="auth-eyebrow">System Administration</p>
        <h1>
          Super Admin
          <br />
          <span>PIN Verification.</span>
        </h1>
        <p>
          Dedicated verification portal for system administrators. Enter your
          registered super admin email and verification PIN to access the admin
          panel.
        </p>
        <div className="auth-story-image">
          <img
            src="/images/experience/nepal-courier.webp"
            alt="Illustration of a courier and delivery vehicles in Nepal"
            width="700"
            height="466"
          />
        </div>
        <div className="auth-trust">
          <SafetyCertificateOutlined /> PIN verification{" "}
          <span>Super Admin Only</span>
        </div>
      </section>

      <section className="auth-form-region">
        <Link href="/login" className="auth-back">
          ← Standard login page
        </Link>

        <div className="auth-form-card">
          <p className="auth-eyebrow">Super Admin Verification</p>
          <h2>Verify your admin identity.</h2>
          <p className="auth-description">
            Enter your super administrator email and verification PIN.
          </p>

          <Form
            layout="vertical"
            size="large"
            onFinish={handleSubmit}
            requiredMark={false}
          >
            <Form.Item
              name="email"
              label="Super Admin Email"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: "Enter your super admin email address.",
                },
                {
                  type: "email",
                  message: "Enter a valid email address.",
                },
              ]}
            >
              <Input
                prefix={<MailOutlined />}
                placeholder="superadmin@example.com"
                autoComplete="email"
                disabled={loading}
              />
            </Form.Item>

            <Form.Item
              name="pin"
              label="Verification PIN"
              rules={[
                {
                  required: true,
                  message: "Enter your verification PIN.",
                },
              ]}
            >
              <Input.Password
                prefix={<KeyOutlined />}
                placeholder="Enter verification PIN"
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={loading}
              />
            </Form.Item>

            <Button
              block
              type="primary"
              htmlType="submit"
              icon={<LoginOutlined />}
              loading={loading}
              style={{
                height: 48,
                borderRadius: 10,
                fontWeight: 700,
                marginTop: 4,
              }}
            >
              Verify &amp; Enter Admin Panel
            </Button>
          </Form>

          <p className="auth-footnote">
            This portal is restricted to verified super administrators. Failed
            verification attempts are rate-limited.
          </p>
        </div>

        <p className="auth-legal">
          <Link href="/privacy-policy">Privacy policy</Link>
          <span>·</span>
          <Link href="/terms-conditions">Terms &amp; conditions</Link>
        </p>
      </section>
    </main>
  );
}
