"use client";

import {createContext, useContext} from "react";
import type {AdminCapability} from "@/lib/api/admin";

export const AdminCapabilitiesContext = createContext<readonly AdminCapability[]>([]);

export function useAdminCapabilities() {
  return useContext(AdminCapabilitiesContext);
}
