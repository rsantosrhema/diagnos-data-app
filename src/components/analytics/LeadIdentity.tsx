"use client";
import { useEffect, useRef } from "react";
import { identifyLead } from "@/lib/analytics/client";
import { readStoredLead } from "@/lib/lead-storage";

export function LeadIdentity() {
  const hasIdentified = useRef(false);

  useEffect(() => {
    if (hasIdentified.current) return;
    hasIdentified.current = true;
    const leadId = readStoredLead()?.leadId;
    if (leadId) identifyLead(leadId);
  }, []);

  return null;
}
