import api from "@/lib/api";

export async function getTransportOverview() {
  const { data } = await api.get("/admin/transport/overview");
  return data?.data ?? data ?? {};
}

export async function getTransportVehicles() {
  const { data } = await api.get("/admin/transport/vehicles");
  return data?.data ?? [];
}

export async function createTransportVehicle(payload) {
  const { data } = await api.post("/admin/transport/vehicles", payload);
  return data?.data ?? data;
}

export async function updateTransportVehicle(id, payload) {
  const { data } = await api.put(`/admin/transport/vehicles/${id}`, payload);
  return data?.data ?? data;
}

export async function deleteTransportVehicle(id) {
  const { data } = await api.delete(`/admin/transport/vehicles/${id}`);
  return data?.data ?? data;
}

export async function getTransportDrivers() {
  const { data } = await api.get("/admin/transport/drivers");
  return data?.data ?? [];
}

export async function getTransportFares() {
  const { data } = await api.get("/admin/transport/fares");
  return data?.data ?? [];
}

export async function createTransportFare(payload) {
  const { data } = await api.post("/admin/transport/fares", payload);
  return data?.data ?? data;
}

export async function updateTransportFare(id, payload) {
  const { data } = await api.put(`/admin/transport/fares/${id}`, payload);
  return data?.data ?? data;
}

export async function deleteTransportFare(id) {
  const { data } = await api.delete(`/admin/transport/fares/${id}`);
  return data?.data ?? data;
}

export async function getTransportRoutes() {
  const { data } = await api.get("/admin/transport/routes");
  return data?.data ?? { routes: [], lanes: [] };
}

export async function assignTransportManifest(manifestId, payload) {
  const { data } = await api.post(`/admin/transport/manifests/${manifestId}/assign`, payload);
  return data?.data ?? data;
}
