export class HttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export function errorResponse(err: unknown): {
  body: { error: string; code?: string };
  status: number;
} {
  if (err instanceof HttpError) {
    return {
      body: err.code ? { error: err.message, code: err.code } : { error: err.message },
      status: err.status,
    };
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  return { body: { error: message }, status: 500 };
}

export async function readJsonBody<T = unknown>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}
