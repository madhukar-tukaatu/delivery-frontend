export function parcelTypeColor(type) {
  const t = String(type || "").toLowerCase();
  if (!t) return "default";
  if (t.includes("fragile") || t.includes("glass")) return "red";
  if (t.includes("heavy") || t.includes("bulk")) return "purple";
  if (t.includes("doc")) return "blue";
  if (t.includes("elec")) return "geekblue";
  if (t.includes("food") || t.includes("perish")) return "orange";
  return "cyan";
}

export function parcelWeightKg(shipment) {
  if (!shipment) return 0;
  const w = Number(shipment.chargeable_weight ?? shipment.actual_weight ?? shipment.weight ?? 0);
  return Number.isFinite(w) && w > 0 ? Math.round(w * 10) / 10 : 0;
}

export function recommendedVehicleForParcel(shipment) {
  const w = parcelWeightKg(shipment);
  const t = String(shipment?.parcel_type || "").toLowerCase();
  if (w > 25 || t.includes("heavy") || t.includes("bulk") || t.includes("appliance") || t.includes("furniture")) {
    return "van";
  }
  return "bike";
}
