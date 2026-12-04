import { createServiceClient, corsHeaders, jsonResponse, requireAuthenticatedUser } from "../_shared/auth.ts";
import { isEligibleDownloadSubscription, isSafePrivateObjectPath } from "../_shared/downloadPolicy.mjs";

function privateJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store, private" },
  });
}

type PlatformId = "windows" | "android" | "macos" | "ios";
type ReleaseConfig = {
  id: PlatformId;
  name: string;
  supportedOs: string;
  architecture: string;
  objectPath: string | null;
  version: string | null;
  releaseNotes: string | null;
  cta: string;
  filename: string;
};

function releaseConfig(): ReleaseConfig[] {
  return [
    {
      id: "windows", name: "Windows Desktop Companion", supportedOs: "Windows 10 / 11",
      architecture: "x64", objectPath: Deno.env.get("INSTALLER_OBJECT_PATH") || "InstitutionalEA-Setup.exe",
      version: Deno.env.get("DOWNLOAD_WINDOWS_VERSION") || null,
      releaseNotes: Deno.env.get("DOWNLOAD_WINDOWS_NOTES") || null,
      cta: "Download for Windows", filename: "InstitutionalEA-Setup.exe",
    },
    {
      id: "android", name: "Android Companion", supportedOs: "Android 7.0+ (API 24)",
      architecture: "Universal APK", objectPath: Deno.env.get("ANDROID_INSTALLER_OBJECT_PATH") || null,
      version: Deno.env.get("DOWNLOAD_ANDROID_VERSION") || null,
      releaseNotes: Deno.env.get("DOWNLOAD_ANDROID_NOTES") || null,
      cta: "Download for Android", filename: "InstitutionalEA.apk",
    },
    {
      id: "macos", name: "macOS Companion", supportedOs: "macOS 11 Big Sur or later",
      architecture: "Universal (Apple Silicon + Intel)", objectPath: Deno.env.get("MACOS_INSTALLER_OBJECT_PATH") || null,
      version: Deno.env.get("DOWNLOAD_MACOS_VERSION") || null,
      releaseNotes: Deno.env.get("DOWNLOAD_MACOS_NOTES") || null,
      cta: "Download for macOS", filename: "InstitutionalEA.dmg",
    },
    {
      id: "ios", name: "iPhone and iPad Companion", supportedOs: "iOS 15 or later",
      architecture: "iPhone and iPad", objectPath: null, version: null, releaseNotes: null,
      cta: "Coming soon", filename: "",
    },
  ];
}

function splitObjectPath(objectPath: string) {
  const parts = objectPath.split("/");
  return { folder: parts.slice(0, -1).join("/"), name: parts.at(-1) || "" };
}

async function findPrivateObject(service: ReturnType<typeof createServiceClient>, objectPath: string) {
  const { folder, name } = splitObjectPath(objectPath);
  const { data, error } = await service.storage.from("installers").list(folder, {
    limit: 100,
    search: name,
  });
  if (error) throw error;
  return data?.find((item) => item.name === name) ?? null;
}

function logAccess(platform: string, result: string) {
  console.info(JSON.stringify({ event: "protected_download", platform, result, at: new Date().toISOString() }));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  let body: { action?: string; platform?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request." }, 400);
  }

  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user || !auth.profile) return privateJsonResponse({ error: "Sign in to access downloads." }, 401);

    const service = createServiceClient();
    const { data: subscription, error: subError } = await service.from("subscriptions")
      .select("id,expires_at,status").eq("user_id", auth.user.id).eq("status", "active")
      .gt("expires_at", new Date().toISOString()).order("expires_at", { ascending: false }).limit(1).maybeSingle();
    if (subError) throw subError;
    if (!isEligibleDownloadSubscription(subscription)) {
      logAccess("all", "denied_subscription");
      return privateJsonResponse({ error: "An active subscription is required to access application downloads.", code: "SUBSCRIPTION_REQUIRED" }, 403);
    }

    const registry = releaseConfig();
    if (body.action === "catalog") {
      const catalog = await Promise.all(registry.map(async (release) => {
        if (!release.objectPath) return { ...release, objectPath: undefined, available: false, availability: "coming_soon", sizeBytes: null, releaseDate: null };
        if (!isSafePrivateObjectPath(release.objectPath)) throw new Error("A configured release path is invalid.");
        try {
          const object = await findPrivateObject(service, release.objectPath);
          if (!object) return { ...release, objectPath: undefined, available: false, availability: "temporarily_unavailable", sizeBytes: null, releaseDate: null };
          const metadata = object.metadata as Record<string, unknown> | null;
          return {
            ...release,
            objectPath: undefined,
            available: true,
            availability: "available",
            sizeBytes: typeof metadata?.size === "number" ? metadata.size : null,
            releaseDate: object.updated_at || object.created_at || null,
          };
        } catch (error) {
          console.error("[protected-download] catalog lookup failed:", error instanceof Error ? error.name : "unknown");
          return { ...release, objectPath: undefined, available: false, availability: "temporarily_unavailable", sizeBytes: null, releaseDate: null };
        }
      }));
      return privateJsonResponse({ platforms: catalog });
    }

    if (body.action !== "download" || typeof body.platform !== "string") {
      return privateJsonResponse({ error: "Choose a supported download action and platform." }, 400);
    }
    const release = registry.find((item) => item.id === body.platform);
    if (!release) return privateJsonResponse({ error: "This platform is not supported." }, 400);
    if (!isSafePrivateObjectPath(release.objectPath)) {
      logAccess(release.id, "unavailable");
      return privateJsonResponse({ error: "This installer is not available yet.", code: "DOWNLOAD_UNAVAILABLE" }, 503);
    }

    const object = await findPrivateObject(service, release.objectPath);
    if (!object) {
      logAccess(release.id, "unavailable");
      return privateJsonResponse({ error: "This installer is temporarily unavailable.", code: "DOWNLOAD_UNAVAILABLE" }, 503);
    }
    const { data, error } = await service.storage.from("installers").createSignedUrl(
      release.objectPath,
      60,
      { download: release.filename },
    );
    if (error || !data?.signedUrl) throw error || new Error("Signed download URL was not created.");
    logAccess(release.id, "allowed");
    return privateJsonResponse({ url: data.signedUrl, expires_in_seconds: 60 });
  } catch (err) {
    console.error("[protected-download] request failed:", err instanceof Error ? err.name : "unknown");
    return privateJsonResponse({ error: "Download access could not be verified. Please try again." }, 500);
  }
});
