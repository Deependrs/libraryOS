import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AppError } from "@/lib/api-response";
import { createRazorpayOrder } from "@/server/finance/gateways";

const createOrderSchema = z.object({
  amount: z.coerce
    .number()
    .int("amount must be an integer in paise")
    .min(100, "Minimum order amount is 100 paise"),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "currency must be a 3-letter ISO code")
    .default("INR"),
  receipt: z.string().trim().min(1).max(40).optional(),
  notes: z.record(z.string().max(256)).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = createOrderSchema.parse(await req.json());
    const order = await createRazorpayOrder({
      amountPaise: body.amount,
      currency: body.currency,
      receiptRef: body.receipt || `rcpt_${Date.now()}`,
      notes: body.notes,
    });

    return NextResponse.json(
      {
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }
    if (error instanceof AppError) {
      const status = error.statusCode === 401 ? 401 : error.statusCode === 400 ? 400 : 500;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Failed to create Razorpay order" }, { status: 500 });
  }
}
