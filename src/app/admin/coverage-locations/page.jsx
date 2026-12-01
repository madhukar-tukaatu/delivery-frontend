"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import {
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";

import {
  ApartmentOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  GlobalOutlined,
  HeatMapOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TableOutlined,
  UploadOutlined,
} from "@ant-design/icons";

import {
  createCoverageLocation,
  deleteCoverageLocation,
  getCoverageLocations,
  updateCoverageLocation,
} from "@/services/admin/branchAllocationApi";

import { useAccess } from "@/hooks/useAccess";

import AdminPageHeader from "@/components/admin/ui/AdminPageHeader";
import StatCard, { StatCardGrid } from "@/components/admin/ui/StatCard";
import DataImportModal from "@/components/admin/ui/DataImportModal";

const CoverageRadiusMapFull = dynamic(
  () =>
    import(
      "@/components/maps/CoverageRadiusMapFull"
    ),
  {
    ssr: false,

    loading: () => (
      <div
        style={{
          height: 650,
          background: "#f5f5f5",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Loading Nepal map...
      </div>
    ),
  }
);

const { Text } = Typography;

/*
|--------------------------------------------------------------------------
| Permissions
|--------------------------------------------------------------------------
*/

const PERMISSIONS = {
  VIEW: "coverage_locations.view",
  CREATE: "coverage_locations.create",
  EDIT: "coverage_locations.edit",
  DELETE: "coverage_locations.delete",
  STATUS: "coverage_locations.status",
};

/*
|--------------------------------------------------------------------------
| Helpers
|--------------------------------------------------------------------------
*/

function normalizeRows(response) {
  if (Array.isArray(response?.data)) {
    return response.data;
  }

  if (Array.isArray(response?.data?.data)) {
    return response.data.data;
  }

  return [];
}

function exportToCsv(data, filename) {
  const headers = [
    "ID",
    "Name",
    "Code",
    "Type",
    "Parent",
    "Radius (km)",
    "City",
    "Area",
    "Franchise",
    "Status",
  ];

  const csvRows = data.map((r) => [
    r.id,
    r.name,
    r.code,
    r.type,
    r.parent?.name || "",
    r.coverage_radius_km,
    r.city || "",
    r.area || "",
    r.branch?.name || "",
    r.status,
  ]);

  const csv = [
    headers,
    ...csvRows,
  ]
    .map((row) =>
      row
        .map((value) =>
          `"${String(value ?? "").replaceAll('"', '""')}"`
        )
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;
  a.download = filename;

  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
}

/*
|--------------------------------------------------------------------------
| Page
|--------------------------------------------------------------------------
*/

const COVERAGE_IMPORT_COLUMNS = [
  { key: "name", label: "Location Name", required: true, sampleValue: "Kathmandu Central Zone" },
  { key: "code", label: "Location Code", required: true, sampleValue: "KTM-01" },
  { key: "type", label: "Type (main_branch_zone/sub_branch_zone/delivery_zone)", required: true, sampleValue: "main_branch_zone" },
  { key: "city", label: "City", required: true, sampleValue: "Kathmandu" },
  { key: "area", label: "Area", required: false, sampleValue: "New Road" },
  { key: "coverage_radius_km", label: "Coverage Radius (km)", required: false, sampleValue: "15" },
  { key: "status", label: "Status (active/inactive)", required: false, sampleValue: "active" },
];

const SAMPLE_COVERAGE_ROWS = [
  {
    name: "Kathmandu Central Zone",
    code: "KTM-01",
    type: "main_branch_zone",
    city: "Kathmandu",
    area: "New Road",
    coverage_radius_km: "15",
    status: "active",
  },
  {
    name: "Pokhara Lakeside Zone",
    code: "PKR-01",
    type: "sub_branch_zone",
    city: "Pokhara",
    area: "Lakeside",
    coverage_radius_km: "10",
    status: "active",
  },
];

export default function CoverageLocationsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [filterForm] = Form.useForm();

  /*
  |--------------------------------------------------------------------------
  | Access control
  |--------------------------------------------------------------------------
  */

  const {
    can,
    loading: accessLoading,
  } = useAccess();

  const canView = can(PERMISSIONS.VIEW);
  const canCreate = can(PERMISSIONS.CREATE);
  const canEdit = can(PERMISSIONS.EDIT);
  const canDelete = can(PERMISSIONS.DELETE);
  const canChangeStatus = can(PERMISSIONS.STATUS);

  /*
  |--------------------------------------------------------------------------
  | State
  |--------------------------------------------------------------------------
  */

  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(false);

  const [viewMode, setViewMode] =
    useState("table");

  const [selectedMainKeys, setSelectedMainKeys] =
    useState([]);

  const [selectedSubKeys, setSelectedSubKeys] =
    useState([]);

  const [togglingId, setTogglingId] =
    useState(null);

  const [importOpen, setImportOpen] = useState(false);

  const handleImportCoverageLocations = async (validRows) => {
    let successCount = 0;
    const errors = [];
    for (const row of validRows) {
      try {
        const payload = {
          name: row.name?.trim(),
          code: row.code?.trim(),
          type: row.type?.trim() || "delivery_zone",
          city: row.city?.trim() || "",
          area: row.area?.trim() || "",
          coverage_radius_km: row.coverage_radius_km ? Number(row.coverage_radius_km) : 10,
          status: row.status?.trim() || "active",
        };
        await createCoverageLocation(payload);
        successCount++;
      } catch (err) {
        errors.push(`${row.name || "Location"}: ${err?.response?.data?.message || err.message}`);
      }
    }
    if (errors.length > 0 && successCount === 0) {
      throw new Error(`Failed to import locations: ${errors.slice(0, 3).join("; ")}`);
    }
    if (errors.length > 0) {
      message.warning(`Imported ${successCount} locations. ${errors.length} failed.`);
    }
    loadRows();
    return { successCount, errors };
  };

  /*
  |--------------------------------------------------------------------------
  | Filters from URL
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    filterForm.setFieldsValue({
      q:
        searchParams.get("q") ||
        undefined,

      parent_id:
        searchParams.get("parent_id")
          ? Number(
              searchParams.get(
                "parent_id"
              )
            )
          : undefined,

      status:
        searchParams.get("status") ||
        undefined,
    });
  }, [
    filterForm,
    searchParams,
  ]);

  /*
  |--------------------------------------------------------------------------
  | Derived data
  |--------------------------------------------------------------------------
  */

  const mainZones = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.type ===
          "main_branch_zone"
      ),
    [rows]
  );

  const subZones = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.type ===
          "sub_branch_zone"
      ),
    [rows]
  );

  const subCountByParent =
    useMemo(() => {
      const map = {};

      subZones.forEach(
        (record) => {
          if (record.parent_id) {
            map[record.parent_id] =
              (map[
                record.parent_id
              ] || 0) + 1;
          }
        }
      );

      return map;
    }, [subZones]);

  /*
  |--------------------------------------------------------------------------
  | URL filters
  |--------------------------------------------------------------------------
  */

  const syncUrl = useCallback(
    (values) => {
      const params =
        new URLSearchParams();

      if (values.q) {
        params.set(
          "q",
          values.q
        );
      }

      if (values.parent_id) {
        params.set(
          "parent_id",
          values.parent_id
        );
      }

      if (values.status) {
        params.set(
          "status",
          values.status
        );
      }

      const query =
        params.toString();

      router.replace(
        query
          ? `?${query}`
          : "?",
        {
          scroll: false,
        }
      );
    },
    [router]
  );

  /*
  |--------------------------------------------------------------------------
  | Load rows
  |--------------------------------------------------------------------------
  */

  const loadSeqRef = useRef(0);

  const loadRows = useCallback(
    async () => {
      if (!canView) {
        return;
      }

      const seq = ++loadSeqRef.current;

      try {
        setLoading(true);

        const values =
          filterForm.getFieldsValue();

        syncUrl(values);

        const baseParams = {
          per_page: 100,

          q:
            values.q ||
            undefined,

          status:
            values.status ||
            undefined,

          parent_id:
            values.parent_id ||
            undefined,
        };

        const firstRes =
          await getCoverageLocations({
            ...baseParams,
            page: 1,
          });
        if (seq !== loadSeqRef.current) return;

        let list = normalizeRows(firstRes);
        setRows(list);
        setLoading(false);

        const lastPage = Math.min(
          Number(firstRes?.data?.last_page ?? firstRes?.last_page ?? 1) || 1,
          20,
        );
        for (let page = 2; page <= lastPage; page += 1) {
          if (seq !== loadSeqRef.current) return;
          const nextRes = await getCoverageLocations({
            ...baseParams,
            page,
          });
          if (seq !== loadSeqRef.current) return;
          const nextList = normalizeRows(nextRes);
          if (!nextList.length) break;
          list = list.concat(nextList);
          setRows(list);
        }
      } catch (error) {
        if (seq !== loadSeqRef.current) return;
        message.error(
          error?.response?.data
            ?.message ||
            "Could not load coverage allocations."
        );
      } finally {
        if (seq === loadSeqRef.current) setLoading(false);
      }
    },
    [
      canView,
      filterForm,
      syncUrl,
    ]
  );

  useEffect(() => {
    if (
      !accessLoading &&
      canView
    ) {
      loadRows();
    }
  }, [
    accessLoading,
    canView,
    loadRows,
  ]);

  /*
  |--------------------------------------------------------------------------
  | Delete
  |--------------------------------------------------------------------------
  */

  const removeRecord =
    useCallback(
      async (id) => {
        if (!canDelete) {
          message.warning(
            "You do not have permission to delete coverage allocations."
          );

          return;
        }

        try {
          await deleteCoverageLocation(
            id
          );

          message.success(
            "Coverage allocation deleted."
          );

          await loadRows();
        } catch (error) {
          message.error(
            error?.response?.data
              ?.message ||
              "Could not delete coverage allocation."
          );
        }
      },
      [
        canDelete,
        loadRows,
      ]
    );

  /*
  |--------------------------------------------------------------------------
  | Bulk delete
  |--------------------------------------------------------------------------
  */

  const removeBulk =
    useCallback(
      async (ids) => {
        if (!canDelete) {
          message.warning(
            "You do not have permission to delete coverage allocations."
          );

          return;
        }

        if (
          !Array.isArray(ids) ||
          !ids.length
        ) {
          return;
        }

        try {
          await Promise.all(
            ids.map((id) =>
              deleteCoverageLocation(
                id
              )
            )
          );

          message.success(
            `${ids.length} allocation(s) deleted.`
          );

          setSelectedMainKeys(
            []
          );

          setSelectedSubKeys(
            []
          );

          await loadRows();
        } catch (error) {
          message.error(
            error?.response?.data
              ?.message ||
              "Could not delete selected allocations."
          );
        }
      },
      [
        canDelete,
        loadRows,
      ]
    );

  /*
  |--------------------------------------------------------------------------
  | Status
  |--------------------------------------------------------------------------
  */

  const toggleStatus =
    useCallback(
      async (record) => {
        if (
          !canChangeStatus
        ) {
          message.warning(
            "You do not have permission to change allocation status."
          );

          return;
        }

        setTogglingId(
          record.id
        );

        try {
          const newStatus =
            record.status ===
            "active"
              ? "inactive"
              : "active";

          await updateCoverageLocation(
            record.id,
            {
              ...record,
              status: newStatus,
            }
          );

          message.success(
            `Status changed to ${newStatus}.`
          );

          await loadRows();
        } catch (error) {
          message.error(
            error?.response?.data
              ?.message ||
              "Could not update allocation status."
          );
        } finally {
          setTogglingId(
            null
          );
        }
      },
      [
        canChangeStatus,
        loadRows,
      ]
    );

  /*
  |--------------------------------------------------------------------------
  | Reset filters
  |--------------------------------------------------------------------------
  */

  const resetFilters =
    useCallback(() => {
      filterForm.resetFields();

      router.replace(
        "?",
        {
          scroll: false,
        }
      );

      setTimeout(() => {
        loadRows();
      }, 0);
    }, [
      filterForm,
      router,
      loadRows,
    ]);

  /*
  |--------------------------------------------------------------------------
  | Actions
  |--------------------------------------------------------------------------
  */

  const actionCol =
    useCallback(
      (record) => {
        const actions = [];

        /*
         * VIEW
         */

        if (canView) {
          actions.push(
            <Link
              key="view"
              href={`/admin/coverage-locations/${record.id}`}
            >
              <Button
                size="small"
                icon={
                  <EyeOutlined />
                }
              />
            </Link>
          );
        }

        /*
         * EDIT
         */

        if (canEdit) {
          actions.push(
            <Link
              key="edit"
              href={`/admin/coverage-locations/${record.id}/edit`}
            >
              <Button
                size="small"
                icon={
                  <EditOutlined />
                }
              />
            </Link>
          );
        }

        /*
         * DELETE
         */

        if (canDelete) {
          actions.push(
            <Popconfirm
              key="delete"
              title="Delete this allocation?"
              description="This action cannot be undone."
              onConfirm={() =>
                removeRecord(
                  record.id
                )
              }
            >
              <Button
                size="small"
                danger
                icon={
                  <DeleteOutlined />
                }
              />
            </Popconfirm>
          );
        }

        if (!actions.length) {
          return null;
        }

        return (
          <Space>
            {actions}
          </Space>
        );
      },
      [
        canView,
        canEdit,
        canDelete,
        removeRecord,
      ]
    );

  /*
  |--------------------------------------------------------------------------
  | Status column
  |--------------------------------------------------------------------------
  */

  const statusCol =
    useCallback(
      (record) => {
        /*
         * User can see status,
         * but cannot change it.
         */

        if (
          !canChangeStatus
        ) {
          return (
            <Tag
              color={
                record.status ===
                "active"
                  ? "blue"
                  : "default"
              }
            >
              {record.status ===
              "active"
                ? "Active"
                : "Inactive"}
            </Tag>
          );
        }

        return (
          <Switch
            size="small"
            checked={
              record.status ===
              "active"
            }
            loading={
              togglingId ===
              record.id
            }
            onChange={() =>
              toggleStatus(
                record
              )
            }
            checkedChildren="Active"
            unCheckedChildren="Inactive"
          />
        );
      },
      [
        canChangeStatus,
        togglingId,
        toggleStatus,
      ]
    );

  /*
  |--------------------------------------------------------------------------
  | Main columns
  |--------------------------------------------------------------------------
  */

  const mainColumns = useMemo(
    () => {
      const columns = [
        {
          title: "ID",
          dataIndex: "id",
          width: 65,

          sorter: (a, b) =>
            Number(a.id) -
            Number(b.id),
        },

        {
          title: "Allocation",
          dataIndex: "name",

          sorter: (a, b) =>
            String(
              a.name || ""
            ).localeCompare(
              String(
                b.name || ""
              )
            ),

          render: (
            text,
            record
          ) => (
            <Space
              direction="vertical"
              size={0}
            >
              {canView ? (
                <Link
                  href={`/admin/coverage-locations/${record.id}`}
                >
                  {text}
                </Link>
              ) : (
                <Text>
                  {text}
                </Text>
              )}

              <Text
                type="secondary"
                style={{
                  fontSize: 12,
                }}
              >
                {record.code}
              </Text>
            </Space>
          ),
        },

        {
          title: "Sub-Branches",
          width: 110,
          align: "center",

          sorter: (a, b) =>
            (subCountByParent[
              a.id
            ] || 0) -
            (subCountByParent[
              b.id
            ] || 0),

          render: (_, record) => (
            <Tag
              color={
                subCountByParent[
                  record.id
                ]
                  ? "blue"
                  : "default"
              }
            >
              {subCountByParent[
                record.id
              ] || 0}
            </Tag>
          ),
        },

        {
          title: "Radius",
          dataIndex:
            "coverage_radius_km",

          width: 90,
          align: "right",

          sorter: (a, b) =>
            Number(
              a.coverage_radius_km ||
                0
            ) -
            Number(
              b.coverage_radius_km ||
                0
            ),

          render: (value) =>
            `${value} km`,
        },

        {
          title: "City / Area",

          render: (_, record) => (
            <Text>
              {record.city ||
                "-"}{" "}
              /{" "}
              {record.area ||
                "-"}
            </Text>
          ),
        },

        {
          title: "Franchise",

          render: (_, record) =>
            record.branch?.name ||
            (
              <Text type="secondary">
                -
              </Text>
            ),
        },

        {
          title: "Status",

          width: 110,
          align: "center",

          render: (_, record) =>
            statusCol(record),
        },
      ];

      if (
        canView ||
        canEdit ||
        canDelete
      ) {
        columns.push({
          title: "",
          fixed: "right",
          width: 120,

          render: (_, record) =>
            actionCol(record),
        });
      }

      return columns;
    },
    [
      canView,
      canEdit,
      canDelete,
      subCountByParent,
      statusCol,
      actionCol,
    ]
  );

  /*
  |--------------------------------------------------------------------------
  | Sub columns
  |--------------------------------------------------------------------------
  */

  const subColumns = useMemo(
    () => {
      const columns = [
        {
          title: "ID",
          dataIndex: "id",
          width: 65,

          sorter: (a, b) =>
            Number(a.id) -
            Number(b.id),
        },

        {
          title: "Allocation",
          dataIndex: "name",

          render: (
            text,
            record
          ) => (
            <Space
              direction="vertical"
              size={0}
            >
              {canView ? (
                <Link
                  href={`/admin/coverage-locations/${record.id}`}
                >
                  {text}
                </Link>
              ) : (
                <Text>
                  {text}
                </Text>
              )}

              <Text
                type="secondary"
                style={{
                  fontSize: 12,
                }}
              >
                {record.code}
              </Text>
            </Space>
          ),
        },

        {
          title: "Parent",

          render: (_, record) =>
            record.parent?.name ||
            (
              <Text type="secondary">
                -
              </Text>
            ),
        },

        {
          title: "Radius",

          dataIndex:
            "coverage_radius_km",

          width: 90,
          align: "right",

          render: (value) =>
            `${value} km`,
        },

        {
          title: "City / Area",

          render: (_, record) => (
            <Text>
              {record.city ||
                "-"}{" "}
              /{" "}
              {record.area ||
                "-"}
            </Text>
          ),
        },

        {
          title: "Franchise",

          render: (_, record) =>
            record.branch?.name ||
            (
              <Text type="secondary">
                -
              </Text>
            ),
        },

        {
          title: "Status",

          width: 110,
          align: "center",

          render: (_, record) =>
            statusCol(record),
        },
      ];

      if (
        canView ||
        canEdit ||
        canDelete
      ) {
        columns.push({
          title: "",
          fixed: "right",
          width: 120,

          render: (_, record) =>
            actionCol(record),
        });
      }

      return columns;
    },
    [
      canView,
      canEdit,
      canDelete,
      statusCol,
      actionCol,
    ]
  );

  /*
  |--------------------------------------------------------------------------
  | Tab toolbar
  |--------------------------------------------------------------------------
  */

  function TabToolbar({
    selectedKeys,
    onBulkDelete,
    data,
    csvFilename,
  }) {
    return (
      <Row
        justify="space-between"
        align="middle"
        style={{
          marginBottom: 12,
        }}
      >
        <Col>
          {canDelete &&
            selectedKeys.length >
              0 && (
              <Popconfirm
                title={`Delete ${selectedKeys.length} allocation(s)?`}
                description="This action cannot be undone."
                onConfirm={() =>
                  onBulkDelete(
                    selectedKeys
                  )
                }
              >
                <Button
                  danger
                  size="small"
                  icon={
                    <DeleteOutlined />
                  }
                >
                  Delete selected (
                  {
                    selectedKeys.length
                  }
                  )
                </Button>
              </Popconfirm>
            )}
        </Col>

        <Col>
          <Space size={6}>
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => exportToCsv(data, csvFilename)}
            >
              Export CSV
            </Button>
            {canCreate && (
              <Button
                size="small"
                icon={<UploadOutlined />}
                onClick={() => setImportOpen(true)}
                style={{ borderColor: "#0891B2", color: "#0891B2" }}
              >
                Import CSV
              </Button>
            )}
          </Space>
        </Col>
      </Row>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Header actions
  |--------------------------------------------------------------------------
  */

  const headerActions = (
    <Space wrap>
      {canCreate && (
        <>
          <Link href="/admin/coverage-locations/create?type=main_branch_zone">
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              style={{ background: "#FBBF24", borderColor: "#FBBF24", color: "#0F172A", fontWeight: 600 }}
            >
              Add Main
            </Button>
          </Link>

          <Link href="/admin/coverage-locations/create?type=sub_branch_zone">
            <Button size="small" icon={<PlusOutlined />}>
              Add Sub-Branch
            </Button>
          </Link>

          <Button
            size="small"
            icon={<UploadOutlined />}
            onClick={() => setImportOpen(true)}
            style={{ borderColor: "#0891B2", color: "#0891B2" }}
          >
            Import CSV
          </Button>
        </>
      )}
      <Button
        size="small"
        icon={<DownloadOutlined />}
        onClick={() => exportToCsv(filteredRows, "coverage_locations.csv")}
      >
        Export CSV
      </Button>
      <Button
        size="small"
        icon={<ReloadOutlined />}
        onClick={loadRows}
        loading={loading}
      >
        Refresh
      </Button>
    </Space>
  );

  /*
  |--------------------------------------------------------------------------
  | View toolbar
  |--------------------------------------------------------------------------
  */

  const tabBarExtra = (
    <Space>
      <Segmented
        size="small"
        value={viewMode}
        onChange={setViewMode}
        options={[
          {
            label: (
              <Space size={4}>
                <TableOutlined />
                Table
              </Space>
            ),
            value: "table",
          },

          {
            label: (
              <Space size={4}>
                <GlobalOutlined />
                Map
              </Space>
            ),
            value: "map",
          },
        ]}
      />

      <Button
        size="small"
        icon={
          <ReloadOutlined />
        }
        onClick={loadRows}
        loading={loading}
      >
        Refresh
      </Button>
    </Space>
  );

  /*
  |--------------------------------------------------------------------------
  | Access loading
  |--------------------------------------------------------------------------
  */

  if (accessLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Loading access...
      </div>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | No view permission
  |--------------------------------------------------------------------------
  */

  if (!canView) {
    return (
      <div
        style={{
          padding: 40,
        }}
      >
        <Card>
          <Empty
            description={
              <span>
                You do not have permission
                to view branch coverage
                allocations.
              </span>
            }
          />
        </Card>
      </div>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Render
  |--------------------------------------------------------------------------
  */

  return (
    <div
      style={{
        background: "#f5f7fa",
        minHeight: "100vh",
        padding: 16,
      }}
    >
      <Space
        direction="vertical"
        size={16}
        style={{
          width: "100%",
        }}
      >
        {/* Header */}
        <AdminPageHeader
          title="Branch Allocation"
          subtitle="Manage main branch and sub-branch service coverage allocations."
          actions={headerActions}
        />

        {/* Stats */}
        <StatCardGrid>
          <StatCard
            label="Total Allocations"
            value={rows.length}
            icon={<HeatMapOutlined />}
            variant="primary"
          />
          <StatCard
            label="Main Branch Zones"
            value={mainZones.length}
            icon={<ApartmentOutlined />}
            variant="accent"
          />
          <StatCard
            label="Sub-Branch Zones"
            value={subZones.length}
            icon={<ApartmentOutlined />}
            variant="success"
          />
        </StatCardGrid>

        {/* Filters */}

        <Card size="small">
          <Form
            form={filterForm}
            layout="inline"
            style={{
              width: "100%",
            }}
          >
            <Row
              gutter={[
                12,
                8,
              ]}
              style={{
                width: "100%",
              }}
              align="middle"
            >
              <Col
                xs={24}
                sm={12}
                md={7}
              >
                <Form.Item
                  name="q"
                  style={{
                    margin: 0,
                    width: "100%",
                  }}
                >
                  <Input
                    allowClear
                    placeholder="Search name, code, city, area..."
                    prefix={
                      <SearchOutlined />
                    }
                    onPressEnter={
                      loadRows
                    }
                  />
                </Form.Item>
              </Col>

              <Col
                xs={24}
                sm={12}
                md={6}
              >
                <Form.Item
                  name="parent_id"
                  style={{
                    margin: 0,
                    width: "100%",
                  }}
                >
                  <Select
                    allowClear
                    showSearch
                    placeholder="Filter by parent"
                    optionFilterProp="label"
                    style={{
                      width:
                        "100%",
                    }}
                    options={mainZones.map(
                      (
                        item
                      ) => ({
                        value:
                          item.id,
                        label: `${item.name} (${item.code})`,
                      })
                    )}
                  />
                </Form.Item>
              </Col>

              <Col
                xs={24}
                sm={8}
                md={4}
              >
                <Form.Item
                  name="status"
                  style={{
                    margin: 0,
                    width: "100%",
                  }}
                >
                  <Select
                    allowClear
                    placeholder="Status"
                    style={{
                      width:
                        "100%",
                    }}
                    options={[
                      {
                        value:
                          "active",
                        label:
                          "Active",
                      },
                      {
                        value:
                          "inactive",
                        label:
                          "Inactive",
                      },
                    ]}
                  />
                </Form.Item>
              </Col>

              <Col
                xs={24}
                sm={16}
                md={7}
              >
                <Space>
                  <Button
                    type="primary"
                    icon={
                      <SearchOutlined />
                    }
                    onClick={
                      loadRows
                    }
                  >
                    Search
                  </Button>

                  <Button
                    onClick={
                      resetFilters
                    }
                  >
                    Reset
                  </Button>
                </Space>
              </Col>
            </Row>
          </Form>
        </Card>

        {/* Main content */}

        <Card
          size="small"
          styles={{
            body: {
              padding:
                "12px 16px",
            },
          }}
        >
          {viewMode ===
          "table" ? (
            <Tabs
              defaultActiveKey="main"
              tabBarExtraContent={
                tabBarExtra
              }
              items={[
                {
                  key: "main",

                  label: `Main Zone Allocation (${mainZones.length})`,

                  children: (
                    <>
                      <TabToolbar
                        selectedKeys={
                          selectedMainKeys
                        }
                        onBulkDelete={
                          removeBulk
                        }
                        data={
                          mainZones
                        }
                        csvFilename="main-allocations.csv"
                      />

                      <Table
                        rowKey="id"
                        size="small"
                        loading={
                          loading
                        }
                        columns={
                          mainColumns
                        }
                        dataSource={
                          mainZones
                        }
                        rowSelection={
                          canDelete
                            ? {
                                selectedRowKeys:
                                  selectedMainKeys,

                                onChange:
                                  setSelectedMainKeys,
                              }
                            : undefined
                        }
                        pagination={{
                          pageSize: 10,
                          showSizeChanger:
                            false,
                        }}
                        scroll={{
                          x: 900,
                        }}
                        locale={{
                          emptyText: (
                            <Empty description="No main branch allocations">
                              {canCreate && (
                                <Link href="/admin/coverage-locations/create?type=main_branch_zone">
                                  <Button
                                    type="primary"
                                    size="small"
                                    icon={
                                      <PlusOutlined />
                                    }
                                  >
                                    Add Main
                                    Allocation
                                  </Button>
                                </Link>
                              )}
                            </Empty>
                          ),
                        }}
                      />
                    </>
                  ),
                },

                {
                  key: "sub",

                  label: `Sub-Branch Allocation (${subZones.length})`,

                  children: (
                    <>
                      <TabToolbar
                        selectedKeys={
                          selectedSubKeys
                        }
                        onBulkDelete={
                          removeBulk
                        }
                        data={
                          subZones
                        }
                        csvFilename="sub-allocations.csv"
                      />

                      <Table
                        rowKey="id"
                        size="small"
                        loading={
                          loading
                        }
                        columns={
                          subColumns
                        }
                        dataSource={
                          subZones
                        }
                        rowSelection={
                          canDelete
                            ? {
                                selectedRowKeys:
                                  selectedSubKeys,

                                onChange:
                                  setSelectedSubKeys,
                              }
                            : undefined
                        }
                        pagination={{
                          pageSize: 10,
                          showSizeChanger:
                            false,
                        }}
                        scroll={{
                          x: 900,
                        }}
                        locale={{
                          emptyText: (
                            <Empty description="No sub-branch allocations">
                              {canCreate && (
                                <Link href="/admin/coverage-locations/create?type=sub_branch_zone">
                                  <Button
                                    size="small"
                                    icon={
                                      <PlusOutlined />
                                    }
                                  >
                                    Add
                                    Sub-Branch
                                    Allocation
                                  </Button>
                                </Link>
                              )}
                            </Empty>
                          ),
                        }}
                      />
                    </>
                  ),
                },
              ]}
            />
          ) : (
            <>
              <Row
                justify="end"
                style={{
                  marginBottom: 12,
                }}
              >
                {tabBarExtra}
              </Row>

              <CoverageRadiusMapFull
                value={{}}
                existingLocations={
                  rows
                }
                existingBranches={[]}
                showExisting
                showBranches={false}
                showCoverageRadius
                height={650}
                clickable={false}
                showSearch={false}
                viewMode="nepal"
                onChange={() => {}}
              />
            </>
          )}
        </Card>
      </Space>

      <DataImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        entityTitle="Coverage Locations"
        columns={COVERAGE_IMPORT_COLUMNS}
        sampleRows={SAMPLE_COVERAGE_ROWS}
        onImport={handleImportCoverageLocations}
        onSuccess={loadRows}
      />
    </div>
  );
}
