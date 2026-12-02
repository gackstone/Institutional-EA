import { createServiceClient, corsHeaders, jsonResponse, requireAuthenticatedUser } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user) return jsonResponse({ error: auth.error }, 401);
    const service = createServiceClient();
    const { data: subscription, error: subError } = await service.from("subscriptions")
      .select("id,expires_at,status").eq("user_id", auth.user.id).eq("status", "active")
      .gt("expires_at", new Date().toISOString()).order("expires_at", { ascending: false }).limit(1).maybeSingle();
    if (subError) throw subError;
    if (!subscription) return jsonResponse({ error: "An active subscription is required to download the Windows installer." }, 403);
    const bucket = "installers";
    const objectPath = Deno.env.get("INSTALLER_OBJECT_PATH") || "InstitutionalEA-Setup.exe";
    if (objectPath.startsWith("/") || objectPath.split("/").includes("..")) return jsonResponse({ error: "Installer path is invalid." }, 500);
    const { data, error } = await service.storage.from(bucket).createSignedUrl(objectPath, 60, { download: "InstitutionalEA-Setup.exe" });
    if (error || !data?.signedUrl) return jsonResponse({ error: "The protected installer is not available yet." }, 503);
    return jsonResponse({ url: data.signedUrl, expires_in_seconds: 60 });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Download could not be prepared." }, 500);
  }
});
