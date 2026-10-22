/** Mirrors the implemented FastAPI v1 foundation contracts. */
export interface HealthResponse {
  status: "ok";
  service: "finquest-api";
  api_version: "v1";
  scope: "process-only";
}
export interface ApiErrorResponse {
  error: { code: string; message: string; request_id: string };
}
