import { createServiceClient, corsHeaders, jsonResponse, requireAuthenticatedUser } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user) return jsonResponse({ error: auth.error }, 401);
    const body = await req.json();
    const txid = typeof body.txid === "string" ? body.txid.trim() : "";
    if (!/^[a-fA-F0-9]{64}$/.test(txid)) return jsonResponse({ error: "Enter the 64-character hexadecimal TRON transaction hash." }, 400);
    const { data, error } = await createServiceClient().rpc("submit_payment_invoice", {
      p_user_id: auth.user.id,
      p_invoice_id: body.invoice_id,
      p_txid: txid,
      p_amount: body.amount,
      p_paid_at: body.payment_date,
      p_confirmed: body.network_confirmed === true,
    });
    if (error) return jsonResponse({ error: error.message }, 409);
    return jsonResponse({ invoice: data });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Payment submission failed" }, 500);
  }
});
