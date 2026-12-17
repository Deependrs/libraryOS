import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN_ROLE"
  | "FORBIDDEN_BRANCH"
  | "ORG_SUSPENDED"
  | "QUOTA_EXCEEDED"
  | "FEATURE_NOT_IN_PLAN"
  | "FEATURE_NOT_ENABLED"
  | "SEAT_CONFLICT"
  | "DUPLICATE_RECORD"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "IMMUTABLE_TRANSACTION"
  | "DUAL_VERIFICATION_REQUIRED"
  | "PAYMENT_PENDING"
  | "GATEWAY_UNCONFIGURED"
  | "GATEWAY_ERROR"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly statusCode: number = 400,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function ok<T>(data: T, meta?: Record<string, unknown>, status = 200) {
  return NextResponse.json(
    {
      success: true,
      data,
      meta: meta ?? null,
      error: null,
    },
    { status }
  );
}

export function fail(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        meta: null,
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    const summary = error.issues
      .map((i) => `${i.path.join(".") || "field"}: ${i.message}`)
      .join(" | ");
    return NextResponse.json(
      {
        success: false,
        data: null,
        meta: null,
        error: {
          code: "VALIDATION_ERROR",
          message: summary || "Request validation failed",
          details: error.issues,
        },
      },
      { status: 422 }
    );
  }

  console.error("[API Error]", error);
  const isProd = process.env.NODE_ENV === "production";
  return NextResponse.json(
    {
      success: false,
      data: null,
      meta: null,
      error: {
        code: "INTERNAL_ERROR",
        message: isProd
          ? "An unexpected internal error occurred"
          : error instanceof Error
            ? error.message
            : "Unexpected server error",
        details: null,
      },
    },
    { status: 500 }
  );
}
