import type { Health, Plan, Preflight, Run, Template } from "./types";
import { demoApi, IS_DEMO } from "../demo/mock";

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store"
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = data?.error ?? {};
    throw new ApiError(error.message ?? "请求失败（HTTP " + response.status + "）", error.code ?? "http_error", response.status);
  }
  return data as T;
}

const realApi = {
  health: () => request<Health>("/health"),
  preflight: () => request<Preflight>("/api/preflight"),
  templates: () => request<{ templates: Template[]; note: string }>("/api/templates"),
  createPlan: (payload: unknown) => request<Plan>("/api/plans", { method: "POST", body: JSON.stringify(payload) }),
  getPlan: (planId: string) => request<Plan>("/api/plans/" + planId),
  parsePlan: (planId: string, structured?: unknown) =>
    request<Plan>("/api/plans/" + planId + "/parse", {
      method: "POST",
      body: structured ? JSON.stringify(structured) : undefined
    }),
  patchPlan: (planId: string, payload: unknown) =>
    request<Plan>("/api/plans/" + planId, { method: "PATCH", body: JSON.stringify(payload) }),
  updateTerm: (planId: string, termId: string, payload: unknown) =>
    request<Plan>("/api/plans/" + planId + "/terms/" + termId, { method: "PATCH", body: JSON.stringify(payload) }),
  addTerm: (planId: string, payload: unknown) =>
    request<Plan>("/api/plans/" + planId + "/terms", { method: "POST", body: JSON.stringify(payload) }),
  removeTerm: (planId: string, termId: string) =>
    request<Plan>("/api/plans/" + planId + "/terms/" + termId, { method: "DELETE" }),
  updateFilter: (planId: string, filterId: string, payload: unknown) =>
    request<Plan>("/api/plans/" + planId + "/filters/" + filterId, { method: "PATCH", body: JSON.stringify(payload) }),
  updateProvider: (planId: string, providerRowId: string, enabled: boolean) =>
    request<Plan>("/api/plans/" + planId + "/providers/" + providerRowId, { method: "PATCH", body: JSON.stringify({ enabled }) }),
  confirmPlan: (planId: string) =>
    request<Plan>("/api/plans/" + planId + "/confirm", {
      method: "POST",
      body: JSON.stringify({ confirmed_by_user: true, acknowledged_scope: true })
    }),
  cancelPlan: (planId: string) => request<Plan>("/api/plans/" + planId + "/cancel", { method: "POST" }),
  getRuns: (planId: string) => request<{ runs: Run[] }>("/api/plans/" + planId + "/runs"),
  createRun: (planId: string) => request<Run>("/api/search-runs", { method: "POST", body: JSON.stringify({ plan_id: planId }) })
};

export const api = IS_DEMO ? demoApi : realApi;
