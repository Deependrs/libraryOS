import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyRazorpayPaymentSignature } from "@/server/finance/gateways";

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1, "razorpay_order_id is required"),
  razorpay_payment_id: z.string().trim().min(1, "razorpay_payment_id is required"),
  razorpay_signature: z.string().trim().min(1, "razorpay_signature is required"),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = verifyPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          verified: false,
          error: parsed.error.issues[0]?.message || "Missing required payment verification fields",
        },
        { status: 400 }
      );
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    const isValid = verifyRazorpayPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      return NextResponse.json(
        { verified: false, error: "Invalid payment signature" },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        verified: true,
        order_id: razorpay_order_id,
        payment_id: razorpay_payment_id,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid JSON request body" },
      { status: 400 }
    );
  }
}
