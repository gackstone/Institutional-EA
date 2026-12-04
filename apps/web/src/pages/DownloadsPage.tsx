import React, { useEffect, useState } from "react";
import { Apple, Download, FileCheck2, Laptop, LoaderCircle, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useRouter } from "../lib/router";
import { SupabaseClientError, supabaseFunctions } from "../lib/supabaseClient";

type PlatformId = "windows" | "android" | "ios" | "macos";
interface PlatformRelease {
  id: PlatformId;
  name: string;
  supportedOs: string;
  architecture: string;
  cta: string;
  version: string | null;
  releaseNotes: string | null;
  available: boolean;
  availability: "available" | "coming_soon" | "temporarily_unavailable";
  sizeBytes: number | null;
  releaseDate: string | null;
}

const platformIcons = {
  windows: Laptop,
  android: Smartphone,
  ios: Apple,
  macos: Laptop,
};

function formatSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

export const DownloadsPage: React.FC = () => {
  const { session, loading: authLoading } = useAuth();
  const { navigate } = useRouter();
  const [loading, setLoading] = useState(true);
  const [platforms, setPlatforms] = useState<PlatformRelease[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<PlatformId | null>(null);

  const loadCatalog = async (accessToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const catalog = await supabaseFunctions.getProtectedDownloadCatalog(accessToken);
      if (!Array.isArray(catalog?.platforms)) throw new Error("Download catalog is not ready.");
      setPlatforms(catalog.platforms);
    } catch (err) {
      if (err instanceof SupabaseClientError && err.status === 401) {
        navigate("/auth/sign-in?next=%2Fdownloads");
        return;
      }
      if (err instanceof SupabaseClientError && err.code === "SUBSCRIPTION_REQUIRED") {
        navigate("/pricing?required=download&next=%2Fdownloads");
        return;
      }
      setError("We couldn't verify download access right now. Please try again shortly.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!session) {
      navigate("/auth/sign-in?next=%2Fdownloads");
      return;
    }
    void loadCatalog(session.access_token);
  }, [authLoading, session?.access_token]);

  const beginDownload = async (platform: PlatformRelease) => {
    if (!session || downloading) return;
    setDownloading(platform.id);
    setError(null);
    try {
      const url = await supabaseFunctions.getProtectedDownloadUrl(session.access_token, platform.id);
      window.location.assign(url);
    } catch (err) {
      if (err instanceof SupabaseClientError && err.code === "SUBSCRIPTION_REQUIRED") {
        navigate("/pricing?required=download&next=%2Fdownloads");
        return;
      }
      if (err instanceof SupabaseClientError && err.code === "DOWNLOAD_UNAVAILABLE") {
        setPlatforms((current) => current.map((item) => item.id === platform.id
          ? { ...item, available: false, availability: "temporarily_unavailable" }
          : item));
        setError("That installer is temporarily unavailable. Please try again later.");
      } else {
        setError("The secure download could not be prepared. Please try again.");
      }
    } finally {
      setDownloading(null);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Subscriber download centre
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Institutional EA Downloads</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
          Download the official Institutional EA companion application for your device. Access your trading environment, monitor activity and manage your experience across supported platforms.
        </p>
      </div>

      {loading ? (
        <div className="mt-12 flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#111216] p-12 text-sm text-[#9CA3AF]" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin text-blue-400" aria-hidden="true" /> Checking your subscription and available releases…
        </div>
      ) : error ? (
        <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-amber-500/25 bg-amber-500/10 p-6 text-center" role="alert">
          <p className="text-sm text-amber-100">{error}</p>
          <button type="button" onClick={() => session && void loadCatalog(session.access_token)} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white hover:bg-[#2563EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      ) : (
        <>
          <div className="mt-10 grid gap-4 sm:mt-12 md:grid-cols-2 xl:grid-cols-4">
            {platforms.map((platform) => {
              const Icon = platformIcons[platform.id];
              const comingSoon = platform.availability === "coming_soon";
              return (
                <article key={platform.id} className="flex min-h-full flex-col rounded-2xl border border-white/10 bg-[#111216] p-5 shadow-lg sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${platform.available ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300" : "border-white/10 bg-white/5 text-[#9CA3AF]"}`}>
                      {platform.available ? "Available" : comingSoon ? "Coming soon" : "Temporarily unavailable"}
                    </span>
                  </div>
                  <h2 className="mt-5 text-lg font-bold text-white">{platform.name}</h2>
                  <p className="mt-1 text-xs text-[#9CA3AF]">{platform.supportedOs} · {platform.architecture}</p>
                  <dl className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-white/[0.07] pt-4 text-xs">
                    <div><dt className="text-[#6B7280]">Version</dt><dd className="mt-1 font-medium text-[#D1D5DB]">{platform.version ? `v${platform.version}` : "—"}</dd></div>
                    <div><dt className="text-[#6B7280]">File size</dt><dd className="mt-1 font-medium text-[#D1D5DB]">{formatSize(platform.sizeBytes)}</dd></div>
                    <div><dt className="text-[#6B7280]">Release date</dt><dd className="mt-1 font-medium text-[#D1D5DB]">{formatDate(platform.releaseDate)}</dd></div>
                    <div><dt className="text-[#6B7280]">Distribution</dt><dd className="mt-1 font-medium text-[#D1D5DB]">Private release</dd></div>
                  </dl>
                  {platform.releaseNotes && <p className="mt-4 text-xs leading-relaxed text-[#9CA3AF]">{platform.releaseNotes}</p>}
                  <div className="mt-auto pt-5">
                    {platform.available ? (
                      <button type="button" onClick={() => void beginDownload(platform)} disabled={downloading !== null} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white transition hover:bg-[#2563EB] disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400">
                        {downloading === platform.id ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
                        {downloading === platform.id ? "Preparing download…" : platform.cta}
                      </button>
                    ) : (
                      <div className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-[#9CA3AF]">
                        {comingSoon ? <FileCheck2 className="h-4 w-4" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                        {comingSoon ? "Coming soon" : "Temporarily unavailable"}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {error && <p className="mt-5 text-center text-sm text-amber-200" role="status">{error}</p>}
          <div className="mx-auto mt-8 flex max-w-3xl items-start gap-3 rounded-xl border border-blue-500/15 bg-blue-500/[0.06] p-4 text-xs leading-relaxed text-[#9CA3AF]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
            Each installer is delivered through a private, short-lived link after server-side subscription verification. The mobile companion is read-only and does not send broker credentials to your device.
          </div>
        </>
      )}
    </main>
  );
};
