import { createServiceClient, corsHeaders, jsonResponse, requireAuthenticatedUser } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user) return jsonResponse({ error: auth.error }, 401);
    const body = await req.json().catch(() => ({}));
    const requestedPlan = typeof body?.plan_slug === "string" ? body.plan_slug : "institutional-ea-pro-monthly";
    if (![
      "institutional-ea-pro-monthly",
      "institutional-ea-pro-annual",
    ].includes(requestedPlan)) {
      return jsonResponse({ error: "Select a supported subscription package." }, 400);
    }
    const service = createServiceClient();
    const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    const { data, error } = await service.rpc("create_payment_invoice_v2", {
      p_user_id: auth.user.id,
      p_reference: `IEA-${day}-${suffix}`,
      p_plan_slug: requestedPlan,
    });
    if (error) return jsonResponse({ error: error.message }, 409);
    return jsonResponse({ invoice: data });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Invoice creation failed" }, 500);
  }
});
