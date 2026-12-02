import { createServiceClient, corsHeaders, jsonResponse, requireAdminUser } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const auth = await requireAdminUser(req);
    if (auth.error || !auth.profile) return jsonResponse({ error: auth.error }, auth.status);
    const body = await req.json();
    const paymentId = typeof body.payment_id === "string" ? body.payment_id : "";
    const decision = body.decision;
    const notes = decision === "reject"
      ? (typeof body.rejection_reason === "string" ? body.rejection_reason.trim() : "")
      : (typeof body.verification_notes === "string" ? body.verification_notes.trim() : "");
    if (!paymentId || !["under_review", "approve", "reject"].includes(decision)) {
      return jsonResponse({ error: "A payment and valid review decision are required." }, 400);
    }
    if (decision !== "under_review" && notes.length < 12) {
      return jsonResponse({ error: "Add at least 12 characters of verification notes." }, 400);
    }
    const { data, error } = await createServiceClient().rpc("review_payment_invoice", {
      p_admin_id: auth.profile.id,
      p_payment_id: paymentId,
      p_decision: decision,
      p_notes: notes,
      p_verified: body.manually_verified === true,
    });
    if (error) return jsonResponse({ error: error.message }, 409);
    return jsonResponse(data);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Payment review failed" }, 500);
  }
});
