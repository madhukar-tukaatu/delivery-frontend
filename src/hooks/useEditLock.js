"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";

/**
 * WordPress-style concurrent edit lock hook.
 * Acquires a short-TTL lock on open, sends heartbeats every 25s,
 * releases on close/unmount, and notifies if another user takes over.
 */
export default function useEditLock({ type, id, enabled = true }) {
  const [lockedBy, setLockedBy] = useState(null);
  const [takenOverBy, setTakenOverBy] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const activeRef = useRef(false);

  const acquire = useCallback(
    async (force = false) => {
      if (!enabled || !type || !id) return null;
      try {
        const { data } = await api.post("/admin/edit-locks/acquire", {
          type: String(type),
          id: String(id),
          force,
        });
        const res = data?.data ?? {};
        if (res.locked && !res.is_owner) {
          setLockedBy(res.lock || { user_name: "Another user" });
          setIsOwner(false);
        } else {
          setLockedBy(null);
          setTakenOverBy(null);
          setIsOwner(true);
        }
        return res;
      } catch {
        return null;
      }
    },
    [enabled, type, id]
  );

  const release = useCallback(async () => {
    if (!type || !id) return;
    try {
      await api.post("/admin/edit-locks/release", {
        type: String(type),
        id: String(id),
      });
    } catch {
      // ignore release errors
    }
  }, [type, id]);

  useEffect(() => {
    if (!enabled || !type || !id) {
      setLockedBy(null);
      setTakenOverBy(null);
      setIsOwner(false);
      return undefined;
    }

    activeRef.current = true;
    acquire(false);

    const heartbeat = setInterval(() => {
      if (activeRef.current && isOwner) {
        acquire(false);
      }
    }, 25000);

    const onTakenOver = (e) => {
      const detail = e?.detail || {};
      if (
        String(detail.resource_type) === String(type) &&
        String(detail.resource_id) === String(id)
      ) {
        setIsOwner(false);
        setTakenOverBy(detail.taken_over_by || "Another user");
      }
    };
    window.addEventListener("edit-lock:taken-over", onTakenOver);

    return () => {
      activeRef.current = false;
      clearInterval(heartbeat);
      window.removeEventListener("edit-lock:taken-over", onTakenOver);
      if (isOwner) release();
    };
  }, [enabled, type, id]);

  return {
    lockedBy,
    takenOverBy,
    isOwner,
    takeOver: () => acquire(true),
    release,
  };
}
