import api from "@/lib/api";

export async function getReturnRuns(params = {}) {
  const { data } = await api.get("/admin/return-runs", { params });
  return data?.data ?? { runs: { data: [], total: 0 }, stats: {} };
}

export async function getReadyReturnShipments(params = {}) {
  const { data } = await api.get("/admin/return-runs/ready", { params });
  return data?.data ?? [];
}

export async function getReturnRunRiders(params = {}) {
  const { data } = await api.get("/admin/return-runs/riders", { params });
  return data?.data ?? [];
}

export async function createReturnRun(payload) {
  const { data } = await api.post("/admin/return-runs", payload);
  return data?.data ?? data;
}

export async function getReturnRun(id) {
  const { data } = await api.get(`/admin/return-runs/${id}`);
  return data?.data ?? data;
}

export async function assignReturnRunRider(runId, payload) {
  const { data } = await api.post(`/admin/return-runs/${runId}/assign-rider`, payload);
  return data?.data ?? data;
}

export async function startReturnRun(runId) {
  const { data } = await api.post(`/admin/return-runs/${runId}/start`);
  return data?.data ?? data;
}

export async function markReturnRunItemReturned(runId, itemId, payload = {}) {
  const { data } = await api.post(`/admin/return-runs/${runId}/items/${itemId}/mark-returned`, payload);
  return data?.data ?? data;
}

export async function markReturnRunItemFailed(runId, itemId, payload) {
  const { data } = await api.post(`/admin/return-runs/${runId}/items/${itemId}/mark-failed`, payload);
  return data?.data ?? data;
}

export async function completeAllReturnRunItems(runId, payload = {}) {
  const { data } = await api.post(`/admin/return-runs/${runId}/complete-all`, payload);
  return data?.data ?? data;
}

export async function closeReturnRun(runId) {
  const { data } = await api.post(`/admin/return-runs/${runId}/close`);
  return data?.data ?? data;
}
