

export interface ApiResponse<T = unknown> {
  status: number;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
}


export function apiSuccess<T>(
  status: number,
  message: string,
  data?: T,
  meta?: Record<string, unknown>,
): ApiResponse<T> {
  return {
    status,
    message,
    ...(data !== undefined ? { data } : {}),
    ...(meta !== undefined ? { meta } : {}),
  };
}


export function apiError(status: number, message: string): ApiResponse<null> {
  return { status, message };
}
