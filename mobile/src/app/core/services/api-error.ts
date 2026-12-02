/** `status` 0 significa que la petición no llegó al servidor. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly body: unknown = null) {
    super(`HTTP ${status}`);
  }
}
