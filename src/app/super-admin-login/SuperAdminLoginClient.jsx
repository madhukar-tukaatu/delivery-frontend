"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Button,
  Form,
  Image,
  Input,
  Space,
  Spin,
  Typography,
  message,
} from "antd";
import {
  KeyOutlined,
  LoginOutlined,
  MailOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import "../auth-pages.css";
import api from "@/lib/api";
import { getToken, getUser, routeForRole, saveAuth } from "@/lib/auth";

const { Text } = Typography;

const RESEND_COOLDOWN_SECONDS = 60;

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
  const [step, setStep] = useState("request");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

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

  useEffect(() => {
    if (resendCooldown <= 0) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [resendCooldown]);

  async function requestVerificationCode(targetEmail) {
    const normalizedEmail = targetEmail.trim().toLowerCase();

    try {
      setLoading(true);
      const response = await api.post("/auth/super-admin/request-code", {
        email: normalizedEmail,
      });
      const result = unwrapResponse(response);

      setEmail(normalizedEmail);
      setStep("verify");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      message.success(
        result.message ||
          "Verification code sent if an active super admin account matches."
      );
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          "Could not send verification code. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestSubmit(values) {
    await requestVerificationCode(values.email);
  }

  async function handleVerifySubmit(values) {
    try {
      setLoading(true);
      const response = await api.post("/auth/super-admin/verify-code", {
        email,
        code: values.code.trim(),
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
          "Verification failed. Check the code and try again."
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
          <span>Verified Access.</span>
        </h1>
        <p>
          Dedicated identity verification for system administrators. Enter your
          registered super admin email and confirm the one-time verification code
          sent to your inbox.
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
          <SafetyCertificateOutlined /> One-time code verification{" "}
          <span>Super Admin Only</span>
        </div>
      </section>

      <section className="auth-form-region">
        <Link href="/login" className="auth-back">
          ← Standard login page
        </Link>

        <div className="auth-form-card">
          <p className="auth-eyebrow">Super Admin Verification</p>
          <h2>
            {step === "request"
              ? "Verify your admin identity."
              : "Enter verification code."}
          </h2>
          <p className="auth-description">
            {step === "request"
              ? "Enter your super administrator email address to receive a 6-digit one-time verification code."
              : `Enter the 6-digit verification code sent to ${email}.`}
          </p>

          {step === "request" ? (
            <Form layout="vertical" size="large" onFinish={handleRequestSubmit} requiredMark={false}>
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

              <Button
                block
                type="primary"
                htmlType="submit"
                icon={<SafetyCertificateOutlined />}
                loading={loading}
                style={{
                  height: 48,
                  borderRadius: 10,
                  fontWeight: 700,
                  marginTop: 4,
                }}
              >
                Send Verification Code
              </Button>
            </Form>
          ) : (
            <>
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 20 }}
                message="Code expires in 10 minutes"
                description={
                  <Text type="secondary">
                    Only active super administrator accounts are permitted to sign
                    in through this verification portal.
                  </Text>
                }
              />

              <Form
                layout="vertical"
                size="large"
                onFinish={handleVerifySubmit}
                requiredMark={false}
              >
                <Form.Item
                  name="code"
                  label="6-Digit Verification Code"
                  rules={[
                    {
                      required: true,
                      message: "Enter the 6-digit verification code.",
                    },
                    {
                      pattern: /^\d{6}$/,
                      message: "Verification code must be exactly 6 digits.",
                    },
                  ]}
                >
                  <Input
                    prefix={<KeyOutlined />}
                    placeholder="000000"
                    maxLength={6}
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

              <Space
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  marginTop: 16,
                }}
              >
                <Button
                  type="link"
                  style={{ padding: 0 }}
                  icon={<ReloadOutlined />}
                  disabled={loading || resendCooldown > 0}
                  onClick={() => requestVerificationCode(email)}
                >
                  {resendCooldown > 0
                    ? `Resend code (${resendCooldown}s)`
                    : "Resend verification code"}
                </Button>

                <Button
                  type="link"
                  style={{ padding: 0 }}
                  disabled={loading}
                  onClick={() => setStep("request")}
                >
                  Use another email
                </Button>
              </Space>
            </>
          )}

          <p className="auth-footnote">
            This portal is restricted to verified super administrators. Failed
            verification attempts are rate-limited and logged.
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
