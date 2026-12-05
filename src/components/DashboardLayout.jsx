"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Layout, Menu, Typography, Button, Space, Spin, Empty,
  Avatar, Dropdown, Badge, Tooltip, Drawer, Modal, message,
} from "antd";
import {
  AppstoreOutlined, ShopOutlined, NodeIndexOutlined, InboxOutlined,
  CarOutlined, DollarOutlined, SettingOutlined, LogoutOutlined,
  ApiOutlined, FileTextOutlined, UserOutlined, SafetyCertificateOutlined,
  MenuOutlined, TeamOutlined, BarChartOutlined, BellOutlined,
  CustomerServiceOutlined, ReloadOutlined, CheckSquareOutlined,
  EnvironmentOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
  GlobalOutlined, SearchOutlined, LockOutlined, CloseOutlined,
  RollbackOutlined, StopOutlined,
} from "@ant-design/icons";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { clearAuth, getUser, hasPermission } from "@/lib/auth";
import { getMyMenus } from "@/services/menuService";
import useMenuBadges, { refreshMenuBadges } from "@/hooks/useMenuBadges";
import { getEcho } from "@/lib/echo";
import api from "@/lib/api";

const { Header, Sider, Content } = Layout;

const COLORS = {
  darkNavy: "#0F172A",
  primary: "#2563EB",
  primaryText: "#0F172A",
  border: "#E2E8F0",
  pageBackground: "#F8FAFC",
};

const iconMap = {
  dashboard: <AppstoreOutlined />,
  branches: <NodeIndexOutlined />,
  branch: <NodeIndexOutlined />,
  users: <UserOutlined />,
  roles: <SafetyCertificateOutlined />,
  shield: <SafetyCertificateOutlined />,
  menus: <MenuOutlined />,
  menu: <MenuOutlined />,
  merchants: <ShopOutlined />,
  merchant: <ShopOutlined />,
  store: <ShopOutlined />,
  customers: <TeamOutlined />,
  rates: <DollarOutlined />,
  shipments: <InboxOutlined />,
  package: <InboxOutlined />,
  pickups: <CarOutlined />,
  pickup: <CarOutlined />,
  dispatches: <CarOutlined />,
  dispatch: <CarOutlined />,
  deliveries: <CarOutlined />,
  delivery: <CarOutlined />,
  truck: <CarOutlined />,
  pod: <DollarOutlined />,
  money: <DollarOutlined />,
  settlements: <DollarOutlined />,
  invoices: <FileTextOutlined />,
  webhooks: <ApiOutlined />,
  api: <ApiOutlined />,
  reports: <BarChartOutlined />,
  support: <CustomerServiceOutlined />,
  notifications: <BellOutlined />,
  settings: <SettingOutlined />,
  refresh: <ReloadOutlined />,
  checklist: <CheckSquareOutlined />,
  location: <EnvironmentOutlined />,
  returns: <RollbackOutlined />,
  return: <RollbackOutlined />,
  cancellations: <StopOutlined />,
  cancellation: <StopOutlined />,
};


function menuTreeHasPath(menus, path) {
  return (menus || []).some(
    (item) => item?.path === path || menuTreeHasPath(item?.children || [], path)
  );
}

/** Keep Marketplaces in the sidebar when the user has marketplaces.view. */
function withMarketplaceMenu(menus) {
  if (!hasPermission("marketplaces.view")) return menus || [];
  if (menuTreeHasPath(menus, "/admin/marketplaces")) return menus || [];

  const item = {
    id: "marketplaces",
    key: "marketplaces.view",
    label: "Marketplaces",
    path: "/admin/marketplaces",
    icon: "api",
    permission: "marketplaces.view",
  };

  const list = Array.isArray(menus) ? [...menus] : [];
  const networkIndex = list.findIndex(
    (row) => String(row?.label || "").toLowerCase() === "network" && !row?.path
  );

  if (networkIndex === -1) return [...list, item];

  const network = list[networkIndex];
  const children = Array.isArray(network.children) ? [...network.children] : [];
  const merchantIndex = children.findIndex((child) => child?.path === "/admin/merchants");
  if (merchantIndex >= 0) children.splice(merchantIndex + 1, 0, item);
  else children.push(item);
  list[networkIndex] = { ...network, children };
  return list;
}

/** Keep a single "Returns & Cancellations" item in the sidebar right below Deliveries. */
function withReturnAndCancellationMenu(menus) {
  if (!Array.isArray(menus)) return menus || [];
  const list = [...menus];
  const opsIndex = list.findIndex(
    (row) => String(row?.label || "").toLowerCase() === "operations" && !row?.path
  );
  if (opsIndex === -1) return list;

  const ops = list[opsIndex];
  const rawChildren = Array.isArray(ops.children) ? ops.children : [];
  const children = rawChildren
    .filter((c) => c?.path !== "/admin/cancellations")
    .map((c) =>
      c?.path === "/admin/returns"
        ? { ...c, label: "Returns & Cancellations" }
        : c
    );

  const hasReturns = children.some((c) => c?.path === "/admin/returns");

  if (!hasReturns) {
    const deliveriesIndex = children.findIndex((c) => c?.path === "/admin/deliveries");
    const insertIndex = deliveriesIndex >= 0 ? deliveriesIndex + 1 : children.length;

    children.splice(insertIndex, 0, {
      id: "returns",
      key: "returns.view",
      label: "Returns & Cancellations",
      path: "/admin/returns",
      icon: "returns",
      permission: "deliveries.view",
    });
  }

  const hasTransport = children.some((c) => c?.path === "/admin/transport");
  if (!hasTransport) {
    const dispatchesIndex = children.findIndex((c) => c?.path === "/admin/dispatches");
    const insertTransportAt = dispatchesIndex >= 0 ? dispatchesIndex + 1 : children.length;
    children.splice(insertTransportAt, 0, {
      id: "transport",
      key: "transport.view",
      label: "Transport Management",
      path: "/admin/transport",
      icon: "truck",
      permission: "transport.view",
    });
  }

  list[opsIndex] = { ...ops, children };
  return list;
}

function getIcon(icon) {
  return iconMap[icon] || <AppstoreOutlined />;
}

const PILL_STYLE = {
  display: "inline-block",
  minWidth: 18,
  height: 18,
  lineHeight: "16px",
  padding: "0 5px",
  borderRadius: 9,
  fontSize: 11,
  fontWeight: 700,
  color: "#fff",
  textAlign: "center",
  border: "1px solid rgba(255, 255, 255, 0.35)",
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.28)",
};

function badgeTotal(list) {
  return (list || []).reduce((sum, b) => sum + (Number(b?.count) || 0), 0);
}

function pillText(count) {
  return count > 99 ? "99+" : String(count);
}

/** Menu label with work-waiting pills (e.g. Transfers: 2 TRs to receive, 5 to send). */
function labelWithBadges(label, list) {
  const shown = (list || []).filter((b) => Number(b?.count) > 0).slice(0, 4);
  if (!shown.length) return label;
  return (
    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, width: "100%" }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
      <span style={{ display: "inline-flex", gap: 3, flexShrink: 0 }}>
        {shown.map((b) => (
          <Tooltip
            key={b.key || b.label}
            title={`${b.count} ${b.label || b.key}`}
            placement="top"
            mouseEnterDelay={0.05}
          >
            <span
              style={{
                ...PILL_STYLE,
                background: b.color || "#1677ff",
                cursor: "pointer",
              }}
            >
              {pillText(Number(b.count))}
            </span>
          </Tooltip>
        ))}
      </span>
    </span>
  );
}

/**
 * badges: { [menuPath]: [{ key, count, label, color }] } from /me/menu-badges.
 * Parent groups show the total of their children while the group is closed;
 * with the sidebar collapsed the icon gets a dot.
 */
function buildMenuItems(menus = [], badges = {}, openKeys = [], collapsed = false) {
  return menus
    .filter((item) => {
      if (!item?.label) return false;
      if (item?.path) return true;
      // Pathless parents are kept when they have children
      return Array.isArray(item.children) && item.children.length > 0;
    })
    .map((item) => {
      const children = item.children?.length
        ? buildMenuItems(item.children, badges, openKeys, collapsed)
        : undefined;
      const hasChildren = !!(children && children.length);
      const key = item.path
        ? item.path
        : `group-${item.id ?? item.key ?? item.label}`;

      const own = item.path ? badges?.[item.path] || [] : [];
      const total = badgeTotal(own) + (hasChildren ? children.reduce((sum, c) => sum + (c.badgeTotal || 0), 0) : 0);

      let label = item.label;
      if (own.length) {
        label = labelWithBadges(item.label, own);
      } else if (hasChildren && total > 0 && !openKeys.includes(key)) {
        label = labelWithBadges(item.label, [{ key: "total", count: total, label: "waiting in this section", color: "#475569" }]);
      }

      const icon = getIcon(item.icon);

      // Wrap item in Link to enable right-click "Open in new tab", middle-click, and Ctrl+Click
      // prefetch={false} prevents Next.js from spamming background RSC prefetch requests for all sidebar links on every page load
      const renderedLabel = item.path ? (
        <Link
          href={item.path}
          prefetch={false}
          style={{
            color: "inherit",
            textDecoration: "none",
            display: "inline-block",
            width: "100%",
          }}
        >
          {label}
        </Link>
      ) : (
        label
      );

      const menuItem = {
        key,
        icon: collapsed && total > 0 ? <Badge dot offset={[2, 2]}>{icon}</Badge> : icon,
        label: renderedLabel,
        children: hasChildren ? children : undefined,
        badgeTotal: total,
      };
      
      return menuItem;
    })
    // Drop pathless parents whose children were all filtered out
    .filter((item) => item.children?.length || !String(item.key).startsWith("group-"));
}

/** antd Menu does not know badgeTotal; strip it before rendering. */
function stripMeta(items = []) {
  return items.map((item) => {
    const { children, ...rest } = item;
    delete rest.badgeTotal;
    return { ...rest, ...(children ? { children: stripMeta(children) } : {}) };
  });
}

function collectOpenKeys(items = []) {
  const keys = [];
  function walk(list = []) {
    list.forEach((item) => {
      if (item?.children?.length) {
        keys.push(item.key);
        walk(item.children);
      }
    });
  }
  walk(items);
  return keys;
}
function findSelectedKey(pathname, menus = []) {
  const flat = [];
  function collect(items = []) {
    items.forEach((item) => {
      if (item.path) flat.push(item.path);
      if (item.children?.length) collect(item.children);
    });
  }
  collect(menus);
  const matched = flat
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length);
  return matched[0] || pathname;
}

function getInitials(name = "") {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

const AVATAR_COLORS = ["#4f46e5", "#0891b2", "#059669", "#d97706", "#dc2626"];
function avatarColor(name = "") {
  const i = name.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[i];
}

export default function DashboardLayout({ section: propsSection = "admin", children }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = getUser();

  // Determine section based on user role (overrides prop if needed)
  const section = useMemo(() => {
    const roles = user?.roles || [user?.role];
    const role = roles.filter(Boolean)[0] || '';
    
    // Determine section based on role
    if (role === 'merchant') return 'merchant';
    if (['rider', 'pickup_staff', 'delivery_staff', 'dispatch_staff', 'warehouse_staff'].includes(role)) return 'staff';
    return propsSection; // Default to prop or "admin"
  }, [user, propsSection]);

  const [menus, setMenus] = useState([]);
  const [loadingMenus, setLoadingMenus] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [openKeys, setOpenKeys] = useState([]);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const revokedShownRef = useRef(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 992;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileDrawerOpen(false);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  const reloadMenusAndCheckAccess = useCallback(async (reason = "") => {
    try {
      const data = await getMyMenus(section);
      const nextMenus = withReturnAndCancellationMenu(withMarketplaceMenu(Array.isArray(data) ? data : []));
      setMenus(nextMenus);
      refreshMenuBadges();

      // Check if the current route is still permitted in the refreshed menu tree
      const allowedPaths = [];
      const collectPaths = (list = []) => {
        list.forEach((item) => {
          if (item?.path) allowedPaths.push(item.path);
          if (item?.children?.length) collectPaths(item.children);
        });
      };
      collectPaths(nextMenus);

      const isAllowedHere =
        allowedPaths.length === 0 ||
        allowedPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

      if (!isAllowedHere && !revokedShownRef.current) {
        revokedShownRef.current = true;
        const fallback = allowedPaths[0] || `/${section}/dashboard`;
        Modal.warning({
          title: "Access Permissions Updated",
          content: reason || "An administrator updated your permissions. You no longer have access to this page.",
          okText: "Go to Permitted Page",
          onOk: () => {
            revokedShownRef.current = false;
            router.replace(fallback);
          },
        });
      }
    } catch {
      /* handled by 401/403 interceptor if revoked */
    }
  }, [section, pathname, router]);

  useEffect(() => {
    let active = true;
    async function loadMenus() {
      try {
        setLoadingMenus(true);
        const data = await getMyMenus(section);
        if (active) setMenus(withReturnAndCancellationMenu(withMarketplaceMenu(Array.isArray(data) ? data : [])));
      } catch {
        if (active) setMenus([]);
      } finally {
        if (active) setLoadingMenus(false);
      }
    }
    loadMenus();
    return () => { active = false; };
  }, [section]);

  // Real-time permission & account revocation listener (Echo + 401/403 events)
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleRevoked = (e) => {
      if (revokedShownRef.current) return;
      revokedShownRef.current = true;
      clearAuth();
      Modal.error({
        title: "Account Access Revoked",
        content: e?.detail?.message || "Your account has been disabled, removed, or your session has expired.",
        okText: "Sign In",
        onOk: () => {
          revokedShownRef.current = false;
          router.replace("/login");
        },
      });
    };

    const handleForbidden = (e) => {
      message.warning(e?.detail?.message || "Permission denied — refreshing your access...");
      reloadMenusAndCheckAccess(e?.detail?.message);
    };

    window.addEventListener("access:revoked", handleRevoked);
    window.addEventListener("access:forbidden", handleForbidden);

    const echo = getEcho();
    const channels = [];
    if (echo && user?.id) {
      const handleAccessEvent = async (payload) => {
        const targetUserId = payload?.user_id ? Number(payload.user_id) : null;
        const targetRole = payload?.role_name ? String(payload.role_name).toLowerCase() : null;
        const myRoles = (Array.isArray(user?.roles) ? user.roles : [user?.role]).map((r) => String(r || "").toLowerCase());

        if (targetUserId && targetUserId !== Number(user.id)) return;
        if (targetRole && !myRoles.includes(targetRole)) return;

        if (payload?.action === "account_disabled") {
          handleRevoked({ detail: { message: "Your account has been disabled or removed by an administrator." } });
          return;
        }

        // Refresh stored user permissions & menus immediately
        try {
          const me = await api.get("/auth/me").catch(() => api.get("/me"));
          const freshUser = me?.data?.data?.user || me?.data?.data || me?.data?.user;
          if (freshUser) {
            if (freshUser.is_active === false) {
              handleRevoked({ detail: { message: "Your account has been disabled by an administrator." } });
              return;
            }
            localStorage.setItem("user", JSON.stringify(freshUser));
          }
        } catch {
          /* ignore */
        }

        message.info("Your permissions were updated by an administrator.");
        reloadMenusAndCheckAccess("Your permissions were updated by an administrator.");
      };

      try {
        const staffCh = echo.private(`staff.${user.id}`);
        staffCh.listen(".user.access.updated", handleAccessEvent);
        channels.push(`staff.${user.id}`);

        const adminCh = echo.private("admin.dashboard");
        adminCh.listen(".user.access.updated", handleAccessEvent);
        channels.push("admin.dashboard");
      } catch {
        /* ignore */
      }
    }

    return () => {
      window.removeEventListener("access:revoked", handleRevoked);
      window.removeEventListener("access:forbidden", handleForbidden);
      channels.forEach((name) => {
        try {
          echo?.leave(name);
        } catch {
          /* ignore */
        }
      });
    };
  }, [user?.id, reloadMenusAndCheckAccess, router]);

  const badges = useMenuBadges(section, pathname);
  // Structure only (no badges) drives the default open groups.
  const baseItems = useMemo(() => buildMenuItems(menus), [menus]);
  const items = useMemo(
    () => stripMeta(buildMenuItems(menus, badges, openKeys, collapsed)),
    [menus, badges, openKeys, collapsed]
  );

  useEffect(() => {
    setOpenKeys(collectOpenKeys(baseItems));
  }, [baseItems]);
  const selectedKey = useMemo(() => findSelectedKey(pathname, menus), [pathname, menus]);

  function logout() {
    clearAuth();
    router.replace("/login");
  }

function handleMenuClick({ key, item }) {
  // If the item has an href, let the browser handle navigation natively
  // This enables right-click "Open in new tab", middle-click, Ctrl+Click
  if (item?.href) {
    return; // Let native <a> tag handle it
  }
  
    // Pathless parent groups use keys like group-123 — only navigate real paths
    if (key && key.startsWith("/") && key !== pathname) {
      router.push(key);
    }
  }

  const userDropdownItems = {
    items: [
      {
        key: "profile",
        icon: <UserOutlined />,
        label: (
          <Link href={`/${section}/profile`} prefetch={false} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
            Profile
          </Link>
        ),
      },
      {
        key: "settings",
        icon: <SettingOutlined />,
        label: (
          <Link href={`/${section}/settings`} prefetch={false} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
            Settings
          </Link>
        ),
      },
      { type: "divider" },
      { key: "logout", icon: <LogoutOutlined />, label: "Sign out", danger: true },
    ],
    onClick: ({ key }) => {
      if (key === "logout") logout();
    },
  };

  const userName = user?.name || "User";
  const userRole = (user?.roles || [user?.role]).filter(Boolean).join(", ");

  return (
    <Layout style={{ minHeight: "100vh" }}>

      {/* ── Mobile Sidebar Drawer ── */}
      <Drawer
        placement="left"
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        width={280}
        closable={false}
        className="dashboard-mobile-drawer"
        styles={{
          body: {
            padding: 0,
            background: "#0f172a",
            display: "flex",
            flexDirection: "column",
            height: "100%",
            overflow: "hidden",
          },
          header: { display: "none" },
        }}
      >
        {/* Drawer Header with Logo and Close Button */}
        <div style={{
          height: 60,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          borderBottom: "1px solid rgba(255,255,255,.08)",
          background: "#0b1329",
          flexShrink: 0,
        }}>
          <div style={{ height: 32, display: "flex", alignItems: "center" }}>
            <Image src="/images/logo.png" alt="logo" width={110} height={32} style={{ objectFit: "contain" }} />
          </div>
          <Button
            type="text"
            icon={<CloseOutlined style={{ color: "rgba(255,255,255,0.7)", fontSize: 16 }} />}
            onClick={() => setMobileDrawerOpen(false)}
            style={{ width: 36, height: 36, padding: 0 }}
          />
        </div>

        {/* Drawer Nav Menu */}
        <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", paddingTop: 8 }}>
          {loadingMenus ? (
            <div style={{ display: "flex", justifyContent: "center", padding: 24 }}>
              <Spin size="small" />
            </div>
          ) : items.length ? (
            <Menu
              theme="dark"
              mode="inline"
              selectedKeys={[selectedKey]}
              openKeys={openKeys}
              onOpenChange={setOpenKeys}
              items={items}
              onClick={(info) => {
                handleMenuClick(info);
                setMobileDrawerOpen(false);
              }}
              style={{ background: "transparent", border: "none" }}
            />
          ) : (
            <div style={{ padding: 16 }}>
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={<span style={{ color: "rgba(255,255,255,.4)", fontSize: 12 }}>No menus</span>}
              />
            </div>
          )}
        </div>

        {/* Drawer User Strip */}
        <div style={{
          padding: "12px 16px",
          borderTop: "1px solid rgba(255,255,255,.08)",
          background: "#0b1329",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
            <Avatar size={34} style={{ background: avatarColor(userName), flexShrink: 0, fontSize: 13, fontWeight: 700 }}>
              {getInitials(userName)}
            </Avatar>
            <div style={{ overflow: "hidden", minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {userName}
              </div>
              <div style={{ color: "rgba(255,255,255,.5)", fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textTransform: "capitalize" }}>
                {userRole}
              </div>
            </div>
          </div>
          <Button
            type="text"
            danger
            icon={<LogoutOutlined />}
            onClick={logout}
            title="Sign out"
            style={{ color: "#f87171" }}
          />
        </div>
      </Drawer>

      {/* ── Desktop Sidebar ── */}
      {!isMobile && (
        <Sider
          className="dashboard-desktop-sider"
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          trigger={null}
          breakpoint="lg"
          collapsedWidth={64}
          width={240}
          style={{
            background: "#0f172a",
            boxShadow: "2px 0 12px rgba(0,0,0,.18)",
            overflow: "auto",
            height: "100vh",
            position: "sticky",
            top: 0,
            left: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Logo */}
          <div style={{
            height: 64,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: collapsed ? "0 18px" : "0 20px",
            borderBottom: "1px solid rgba(255,255,255,.07)",
            overflow: "hidden",
            flexShrink: 0,
          }}>
            <div style={{
              width: "100%", height: 34, borderRadius: 8, overflow: "hidden",
              flexShrink: 0, background: "#1e293b",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Image src="/images/logo.png" alt="logo" width={120} height={150} style={{ objectFit: "contain" }} />
            </div>
          </div>

          {/* Nav */}
          <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", paddingTop: 8 }}>
            {loadingMenus ? (
              <div style={{ display: "flex", justifyContent: "center", padding: 24 }}>
                <Spin size="small" />
              </div>
            ) : items.length ? (
              <Menu
                theme="dark"
                mode="inline"
                selectedKeys={[selectedKey]}
                openKeys={collapsed ? [] : openKeys}
                onOpenChange={setOpenKeys}
                items={items}
                onClick={handleMenuClick}
                style={{ background: "transparent", border: "none" }}
              />
            ) : (
              <div style={{ padding: 16 }}>
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={<span style={{ color: "rgba(255,255,255,.4)", fontSize: 12 }}>No menus</span>}
                />
              </div>
            )}
          </div>

          {/* Sidebar user strip */}
          {!collapsed && (
            <div style={{
              padding: "12px 16px",
              borderTop: "1px solid rgba(255,255,255,.07)",
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexShrink: 0,
            }}>
              <Avatar size={32} style={{ background: avatarColor(userName), flexShrink: 0, fontSize: 12, fontWeight: 700 }}>
                {getInitials(userName)}
              </Avatar>
              <div style={{ overflow: "hidden", flex: 1 }}>
                <div style={{ color: "#fff", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userName}
                </div>
                <div style={{ color: "rgba(255,255,255,.4)", fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textTransform: "capitalize" }}>
                  {userRole}
                </div>
              </div>
            </div>
          )}
        </Sider>
      )}

      <Layout style={{ background: "#f8fafc" }}>

        {/* ── Header ── */}
        <Header style={{
          background: "#fff",
          padding: isMobile ? "0 12px" : "0 20px",
          height: 60,
          lineHeight: "normal",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #e2e8f0",
          boxShadow: "0 1px 4px rgba(0,0,0,.06)",
          position: "sticky",
          top: 0,
          zIndex: 100,
          gap: 8,
        }}>

          {/* Left: collapse toggle + breadcrumb / brand */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
            <Button
              type="text"
              icon={isMobile ? <MenuOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => {
                if (isMobile) {
                  setMobileDrawerOpen(true);
                } else {
                  setCollapsed(!collapsed);
                }
              }}
              style={{ color: "#334155", fontSize: 18, width: 38, height: 38, padding: 0 }}
            />
            {isMobile ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, overflow: "hidden" }}>
                <span style={{ fontWeight: 800, fontSize: 14, color: "#0f172a", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                  {section === "staff" ? "Staff Portal" : "Tukaatu"}
                </span>
                <span style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: "#0369a1",
                  background: "#e0f2fe",
                  padding: "2px 7px",
                  borderRadius: 4,
                  textTransform: "uppercase",
                  lineHeight: "14px",
                  display: "inline-flex",
                  alignItems: "center",
                  flexShrink: 0,
                  boxSizing: "border-box",
                }}>
                  {userRole.split(",")[0] || section}
                </span>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.3 }}>
                <Typography.Text style={{ fontWeight: 600, fontSize: 14, color: "#0f172a" }}>
                  {userName}
                </Typography.Text>
                <Typography.Text style={{ fontSize: 12, color: "#94a3b8", textTransform: "capitalize" }}>
                  {userRole}
                </Typography.Text>
              </div>
            )}
          </div>

          {/* Right: actions */}
          <Space size={4} style={{ flexShrink: 0 }}>
            <Tooltip title="Public Tracker">
              <Button
                type="text"
                icon={<GlobalOutlined />}
                onClick={() => router.push("/track")}
                style={{ color: "#64748b", width: 34, height: 34, padding: 0 }}
              />
            </Tooltip>

            <Tooltip title="Notifications">
              <Badge count={0} size="small">
                <Button
                  type="text"
                  icon={<BellOutlined />}
                  style={{ color: "#64748b", width: 34, height: 34, padding: 0 }}
                />
              </Badge>
            </Tooltip>

            <div style={{ width: 1, height: 20, background: "#e2e8f0", margin: "0 2px" }} />

            <Dropdown menu={userDropdownItems} placement="bottomRight" trigger={["click"]}>
              <Space style={{ cursor: "pointer", padding: "4px 6px", borderRadius: 8, transition: "background .15s" }}
                onMouseEnter={e => e.currentTarget.style.background = "#f1f5f9"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <Avatar size={32} style={{ background: avatarColor(userName), fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                  {getInitials(userName)}
                </Avatar>
                {!isMobile && (
                  <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.3 }}>
                    <Typography.Text style={{ fontSize: 13, fontWeight: 600, color: "#0f172a" }}>
                      {userName}
                    </Typography.Text>
                    <Typography.Text style={{ fontSize: 11, color: "#94a3b8", textTransform: "capitalize" }}>
                      {userRole}
                    </Typography.Text>
                  </div>
                )}
              </Space>
            </Dropdown>
          </Space>
        </Header>

        <Content style={{ margin: isMobile ? "10px 8px" : 20, minWidth: 0, overflowX: "hidden" }}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
