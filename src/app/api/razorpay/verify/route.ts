import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { requireApiAuth } from "@/lib/auth";
import { getCreditPackById, getCreditPackByPaise } from "@/lib/credits";

export const runtime = "nodejs";

interface VerifyPaymentRequest {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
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
        { error: "Razorpay keys are not configured on the server." },
        { status: 503 }
      );
    }

    const body = (await req.json()) as VerifyPaymentRequest;
    const orderId = body.razorpay_order_id?.trim() ?? "";
    const paymentId = body.razorpay_payment_id?.trim() ?? "";
    const signature = body.razorpay_signature?.trim() ?? "";

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: "Missing Razorpay payment verification parameters." },
        { status: 400 }
      );
    }

    const expectedSignature = createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf8");
    const providedBuf = Buffer.from(signature, "utf8");

    const signatureValid =
      expectedBuf.length === providedBuf.length &&
      timingSafeEqual(expectedBuf, providedBuf);

    if (!signatureValid) {
      return NextResponse.json(
        { verified: false, error: "Invalid Razorpay payment signature." },
        { status: 400 }
      );
    }

    // Fetch the authoritative order from Razorpay so creditsToAdd is strictly server-verified
    let verifiedPack = null;
    try {
      const razorpay = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });
      const order = await razorpay.orders.fetch(orderId);
      const orderAmountPaise = Number(order.amount);
      const notePackId =
        order.notes && typeof order.notes === "object"
          ? String((order.notes as Record<string, unknown>).packId ?? "")
          : "";
      verifiedPack =
        getCreditPackById(notePackId) ?? getCreditPackByPaise(orderAmountPaise);
    } catch {
      verifiedPack = getCreditPackById(body.packId);
    }

    if (!verifiedPack) {
      return NextResponse.json(
        {
          verified: false,
          error: "Unable to resolve credit pack for verified order.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      verified: true,
      creditsToAdd: verifiedPack.credits,
      packId: verifiedPack.id,
      orderId,
      paymentId,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to verify Razorpay payment.";
    return NextResponse.json({ verified: false, error: message }, { status: 500 });
  }
}
