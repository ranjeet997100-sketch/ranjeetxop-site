import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { requireApiAuth } from "@/lib/auth";
import { getCreditPackById } from "@/lib/credits";

export const runtime = "nodejs";

interface CreateOrderRequest {
  packId?: string;
}

export async function POST(req: NextRequest) {
  const authError = await requireApiAuth();
  if (authError) return authError;

  try {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!keyId || !keySecret) {
      return NextResponse.json(
        {
          error:
            "Razorpay is not configured on the server. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and NEXT_PUBLIC_RAZORPAY_KEY_ID to environment variables.",
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as CreateOrderRequest;
    const pack = getCreditPackById(body.packId);

    if (!pack) {
      return NextResponse.json(
        { error: "Invalid credit pack selected. Choose 50, 200, 400, or 1000." },
        { status: 400 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const receipt = `hrw_${pack.id}_${Date.now().toString(36)}`;
    const order = await razorpay.orders.create({
      amount: pack.amountPaise,
      currency: "INR",
      receipt,
      notes: {
        packId: pack.id,
        credits: String(pack.credits),
        emails: String(pack.emails),
      },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: pack.amountPaise,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || keyId,
      credits: pack.credits,
      packId: pack.id,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create Razorpay order.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
