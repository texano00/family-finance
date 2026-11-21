import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public fields?: Record<string, string>
  ) {
    super(code);
    this.name = "HttpError";
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.code, fields: error.fields } },
      { status: error.status }
    );
  }
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "body";
      fields[key] = issue.message;
    }
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Validation failed", fields } },
      { status: 422 }
    );
  }
  console.error("Unhandled error", error);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal error" } },
    { status: 500 }
  );
}

export async function handleRoute<T>(handler: () => Promise<T>): Promise<T | NextResponse> {
  try {
    return await handler();
  } catch (error) {
    return errorResponse(error);
  }
}
