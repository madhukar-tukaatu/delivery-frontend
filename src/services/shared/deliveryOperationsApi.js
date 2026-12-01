import api from "@/lib/api";

/**
 * Safely unwrap Laravel ApiResponse.
 */
function unwrap(response) {
  return (
    response?.data?.data ??
    response?.data ??
    null
  );
}

/* ============================================================
 * MERCHANT
 * ============================================================
 */

export async function getMerchantPickupLocations() {
  const response = await api.get(
    "/merchant/pickup-locations"
  );

  return unwrap(response);
}

export async function merchantQuoteShipment(
  payload
) {
  const response = await api.post(
    "/merchant/shipments/quote",
    payload
  );

  return unwrap(response);
}

export async function merchantCreateShipment(
  payload
) {
  const response = await api.post(
    "/merchant/shipments",
    payload
  );

  return unwrap(response);
}

export async function merchantGetShipment(
  id
) {
  if (!id) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  const response = await api.get(
    `/merchant/shipments/${id}`
  );

  return unwrap(response);
}

export async function getMerchantShipment(
  id
) {
  return merchantGetShipment(id);
}

/* ============================================================
 * ADMIN / SHIPMENTS
 * ============================================================
 */

export async function adminQuoteShipment(
  payload
) {
  const response = await api.post(
    "/admin/shipments/quote",
    payload
  );

  return unwrap(response);
}

export async function adminCreateShipment(
  payload
) {
  const response = await api.post(
    "/admin/shipments",
    payload
  );

  return unwrap(response);
}

export async function adminGetShipment(
  id
) {
  if (!id) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  const response = await api.get(
    `/admin/shipments/${id}`
  );

  return unwrap(response);
}

export async function adminAssignPickup(
  shipmentId,
  staffId
) {
  if (!shipmentId) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  if (!staffId) {
    throw new Error(
      "Staff ID is required."
    );
  }

  const response = await api.post(
    `/admin/shipments/${shipmentId}/assign-pickup`,
    {
      staff_id: staffId,
    }
  );

  return unwrap(response);
}

export async function adminReceiveOrigin(
  shipmentId,
  note = ""
) {
  if (!shipmentId) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  const response = await api.post(
    `/admin/shipments/${shipmentId}/receive-origin`,
    {
      note,
    }
  );

  return unwrap(response);
}

export async function adminCreateTransfer(
  shipmentId,
  payload
) {
  const response = await api.post(
    `/admin/shipments/${shipmentId}/create-transfer`,
    payload
  );

  return unwrap(response);
}

export async function adminDispatchTransfer(
  batchId
) {
  const response = await api.post(
    `/admin/transfers/${batchId}/dispatch`
  );

  return unwrap(response);
}

export async function adminReceiveTransfer(
  batchId
) {
  const response = await api.post(
    `/admin/transfers/${batchId}/receive`
  );

  return unwrap(response);
}

export async function adminAssignDelivery(
  shipmentId,
  riderId,
  freeDelivery = {}
) {
  if (!shipmentId) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  if (!riderId) {
    throw new Error(
      "Rider ID is required."
    );
  }

  const response = await api.post(
    `/admin/shipments/${shipmentId}/assign-delivery`,
    {
      rider_id: riderId,
      ...(freeDelivery.delivery_free_by
        ? { delivery_free_by: freeDelivery.delivery_free_by }
        : {}),
    }
  );

  return unwrap(response);
}

/* ============================================================
 * ADMIN / PICKUPS
 *
 * Branch Manager
 * ============================================================
 */

/**
 * Get pickup requests visible to the
 * authenticated branch manager.
 *
 * Backend applies branch.scope.
 *
 * GET /admin/pickups
 */
export async function adminGetPickups(
  params = {}
) {
  const response = await api.get(
    "/admin/pickups",
    {
      params: {
        per_page: 20,
        ...params,
      },
    }
  );

  const payload = unwrap(response);

  if (Array.isArray(payload)) {
    return {
      list: payload,
      currentPage: Number(
        params.page ?? 1
      ),
      pageSize: Number(
        params.per_page ?? 20
      ),
      total: payload.length,
    };
  }

  return {
    list: Array.isArray(
      payload?.data
    )
      ? payload.data
      : [],

    currentPage: Number(
      payload?.current_page ??
        params.page ??
        1
    ),

    pageSize: Number(
      payload?.per_page ??
        params.per_page ??
        20
    ),

    total: Number(
      payload?.total ?? 0
    ),
  };
}

/**
 * Get one pickup.
 *
 * GET /admin/pickups/{id}
 */
export async function adminGetPickup(
  id
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.get(
    `/admin/pickups/${id}`
  );

  return unwrap(response);
}

/**
 * Get staff assignable to this pickup.
 *
 * GET /admin/pickups/{id}/assignable-staff
 */
export async function getPickupAssignableStaff(
  id
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.get(
    `/admin/pickups/${id}/assignable-staff`
  );

  const payload = unwrap(response);

  if (Array.isArray(payload)) {
    return payload;
  }

  if (
    Array.isArray(
      payload?.data
    )
  ) {
    return payload.data;
  }

  return [];
}

/**
 * Assign pickup to branch staff.
 *
 * POST /admin/pickups/{id}/assign
 */
export async function assignPickup(
  pickupId,
  staffId
) {
  if (!pickupId) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  if (!staffId) {
    throw new Error(
      "Staff ID is required."
    );
  }

  const response = await api.post(
    `/admin/pickups/${pickupId}/assign`,
    {
      staff_id: staffId,
    }
  );

  return unwrap(response);
}

/**
 * Fail pickup.
 *
 * POST /admin/pickups/{id}/fail
 */
export async function adminFailPickup(
  id,
  reason
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/admin/pickups/${id}/fail`,
    {
      reason,
    }
  );

  return unwrap(response);
}

/* ============================================================
 * STAFF / PICKUPS
 * ============================================================
 */

/**
 * Get pickups assigned to the
 * authenticated staff member.
 *
 * GET /staff/pickups
 */
export async function staffGetPickups(
  params = {}
) {
  const response = await api.get(
    "/staff/pickups",
    {
      params: {
        per_page: 20,
        ...params,
      },
    }
  );

  const payload = unwrap(response);

  if (Array.isArray(payload)) {
    return payload;
  }

  if (
    Array.isArray(
      payload?.data
    )
  ) {
    return payload.data;
  }

  return [];
}

/**
 * Accept assigned pickup.
 *
 * POST /staff/pickups/{id}/accept
 */
export async function staffAcceptPickup(
  id
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/accept`
  );

  return unwrap(response);
}

/**
 * Start pickup.
 *
 * POST /staff/pickups/{id}/start
 */
export async function staffStartPickup(
  id,
  payload = {}
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/start`,
    payload
  );

  return unwrap(response);
}

/**
 * Arrive at merchant.
 *
 * POST /staff/pickups/{id}/arrive
 */
export async function staffArrivePickup(
  id,
  payload = {}
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/arrive`,
    payload
  );

  return unwrap(response);
}

/**
 * Collect shipment.
 *
 * POST
 * /staff/pickups/{pickup}/shipments/{shipment}/collect
 */
export async function staffCollectPickupShipment(
  pickupId,
  shipmentId,
  payload = {}
) {
  if (!pickupId) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  if (!shipmentId) {
    throw new Error(
      "Shipment ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${pickupId}/shipments/${shipmentId}/collect`,
    payload
  );

  return unwrap(response);
}

/**
 * Detach an uncollected / missing shipment from an active pickup.
 *
 * POST
 * /staff/pickups/{pickup}/shipments/{shipment}/detach
 */
export async function staffDetachPickupShipment(
  pickupId,
  shipmentId,
  payload = {}
) {
  if (!pickupId) {
    throw new Error("Pickup ID is required.");
  }

  if (!shipmentId) {
    throw new Error("Shipment ID is required.");
  }

  const response = await api.post(
    `/staff/pickups/${pickupId}/shipments/${shipmentId}/detach`,
    payload
  );

  return unwrap(response);
}

/**
 * Complete pickup.
 *
 * POST /staff/pickups/{id}/complete
 */
export async function staffCompletePickup(
  id,
  payload = {}
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/complete`,
    payload
  );

  return unwrap(response);
}

/**
 * Backward-compatible function.
 */
export async function staffPickedUp(
  id,
  note = ""
) {
  return staffCompletePickup(
    id,
    {
      note,
    }
  );
}

/**
 * Fetch a single pickup for the authenticated staff member.
 *
 * GET /staff/pickups/{id}
 */
export async function staffGetPickup(
  id
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.get(
    `/staff/pickups/${id}`
  );

  return unwrap(response);
}

/**
 * Close the collection phase and start transit to the origin branch.
 *
 * The rider calls this once every shipment on the pickup has been collected.
 * Backend requires the pickup to be in the COLLECTED state and transitions it
 * to ON_WAY_TO_BRANCH. The pickup is NOT completed here - completion happens
 * when branch staff verify the shipments at the origin branch.
 *
 * POST /staff/pickups/{id}/start-transit
 */
export async function staffStartTransit(
  id
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/start-transit`
  );

  return unwrap(response);
}

/**
 * Cancel a pickup from the rider side.
 *
 * Used when a shipment is missing at pickup, the cutoff has passed, or the
 * requested service cannot be fulfilled. A reason is required.
 *
 * POST /staff/pickups/{id}/cancel
 */
export async function staffCancelPickup(
  id,
  reason
) {
  if (!id) {
    throw new Error(
      "Pickup ID is required."
    );
  }

  const text = typeof reason === 'object' && reason !== null ? reason.reason : reason;
  if (!text || !String(text).trim()) {
    throw new Error(
      "A cancellation reason is required."
    );
  }

  const response = await api.post(
    `/staff/pickups/${id}/cancel`,
    {
      reason: String(text).trim(),
    }
  );

  return unwrap(response);
}

/**
 * Mark pickup as failed from rider side.
 *
 * POST /staff/pickups/{id}/fail
 */
export async function staffFailPickup(id, reason) {
  if (!id) {
    throw new Error("Pickup ID is required.");
  }
  const text = typeof reason === 'object' && reason !== null ? reason.reason : reason;
  if (!text || !String(text).trim()) {
    throw new Error("A failure reason is required.");
  }

  const response = await api.post(`/staff/pickups/${id}/fail`, {
    reason: String(text).trim(),
  });

  return unwrap(response);
}

/* ============================================================
 * STAFF / DELIVERIES
 * ============================================================
 */

export async function staffGetDeliveries(
  params = {}
) {
  const response = await api.get(
    "/staff/deliveries",
    {
      params: {
        per_page: 20,
        ...params,
      },
    }
  );

  const payload = unwrap(response);

  if (Array.isArray(payload)) {
    return payload;
  }

  if (
    Array.isArray(
      payload?.data
    )
  ) {
    return payload.data;
  }

  return [];
}

export async function staffAcceptDelivery(
  id
) {
  const response = await api.post(
    `/staff/deliveries/${id}/accept`
  );

  return unwrap(response);
}

export async function staffOutForDelivery(
  id
) {
  const response = await api.post(
    `/staff/deliveries/${id}/out-for-delivery`
  );

  return unwrap(response);
}

export async function staffArriveAtDelivery(
  id
) {
  if (!id) {
    throw new Error("Delivery ID is required.");
  }

  const response = await api.post(
    `/staff/deliveries/${id}/arrived`
  );

  return unwrap(response);
}

export async function staffCreatePodPayment(
  id,
  payload = {}
) {
  if (!id) {
    throw new Error("Delivery ID is required.");
  }

  // Always send a real JSON object body. Axios serializes `null` as the
  // literal body `null` (Network tab "Request Payload: null"); omit/undefined
  // sends no body. Rider create needs Content-Type application/json + {}.
  const body =
    payload !== null &&
    typeof payload === "object" &&
    !Array.isArray(payload)
      ? payload
      : {};

  const response = await api.post(
    `/staff/deliveries/${id}/pod-payment`,
    body,
    {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      transformRequest: [
        (data, headers) => {
          if (headers) {
            if (typeof headers.set === "function") {
              headers.set("Content-Type", "application/json");
              headers.set("Accept", "application/json");
            } else {
              headers["Content-Type"] = "application/json";
              headers.Accept = "application/json";
            }
          }
          return JSON.stringify(
            data !== null && typeof data === "object" ? data : {}
          );
        },
      ],
    }
  );

  return unwrap(response);
}

export async function staffGetPodPayment(
  id,
  refresh = false
) {
  if (!id) {
    throw new Error("Delivery ID is required.");
  }

  const response = await api.get(
    `/staff/deliveries/${id}/pod-payment`,
    {
      // Backend accepts refresh=1 / true; send 1 to match staff poll contract.
      params: refresh ? { refresh: 1 } : {},
    }
  );

  return unwrap(response);
}


/** @deprecated Prefer staffCreatePodPayment */
export async function staffCreatePaymentSession(id, payload = {}) {
  return staffCreatePodPayment(id, payload);
}

/** @deprecated Prefer staffGetPodPayment */
export async function staffGetPaymentSession(id, refresh = false) {
  return staffGetPodPayment(id, refresh);
}

export async function staffMarkDelivered(
  id,
  payload = {}
) {
  const response = await api.post(
    `/staff/deliveries/${id}/delivered`,
    payload
  );

  return unwrap(response);
}

export async function staffMarkFailed(
  id,
  reason
) {
  const response = await api.post(
    `/staff/deliveries/${id}/failed`,
    {
      reason,
    }
  );

  return unwrap(response);
}

/* ============================================================
 * ACCOUNTS
 * ============================================================
 */

export async function accountsGetCodPending() {
  const response = await api.get(
    "/admin/accounts/pod-pending"
  );

  return unwrap(response);
}

export async function accountsConfirmCodDeposit(
  codId,
  payload
) {
  const response = await api.post(
    `/admin/accounts/pod/${codId}/confirm-deposit`,
    payload
  );

  return unwrap(response);
}

export async function accountsGetSettlements() {
  const response = await api.get(
    "/admin/accounts/settlements"
  );

  return unwrap(response);
}

export async function accountsCreateSettlement(
  payload
) {
  const response = await api.post(
    "/admin/accounts/settlements",
    payload
  );

  return unwrap(response);
}

export async function accountsMarkSettlementPaid(
  id
) {
  const response = await api.post(
    `/admin/accounts/settlements/${id}/mark-paid`
  );

  return unwrap(response);
}