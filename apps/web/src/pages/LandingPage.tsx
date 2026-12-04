import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  Copy,
  Cpu,
  Download,
  Layers,
  Lock,
  Scale,
  Server,
  Shield,
  SlidersHorizontal,
  Terminal,
} from "lucide-react";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import { supabaseFunctions } from "../lib/supabaseClient";
import {
  DEFAULT_APP_VERSION,
  DOWNLOAD_PLATFORMS,
  LATEST_RELEASE_API_URL,
  SITE_LINKS,
} from "../config/downloads.config";

interface ReleaseInfo {
  version: string;
  sizeFormatted?: string;
  sha256?: string;
  downloadAvailable: boolean;
  downloadUrl: string;
}

const ANDROID_APK_AVAILABLE = false;
const ANDROID_APK_SHA256 = "";
const ANDROID_APK_DOWNLOAD_URL =
  "https://github.com/gackstone/Institutional-EA/releases/latest/download/InstitutionalEA-Monitor.apk";

const PLATFORM_CAPABILITIES = [
  {
    icon: Layers,
    title: "Market Analysis",
    desc: "The engine reviews price action across timeframes to identify configured trade setups.",
  },
  {
    icon: Activity,
    title: "Automated Trading",
    desc: "When enabled and permitted by account settings, the engine can send orders through MT5.",
  },
  {
    icon: BarChart3,
    title: "Position Monitoring",
    desc: "View open positions, trade activity, and account performance in the Windows companion.",
  },
  {
    icon: Scale,
    title: "Risk Controls",
    desc: "Pre-trade checks and account settings help govern order size and trade permissions.",
  },
  {
    icon: Shield,
    title: "Local Safety Controls",
    desc: "Pause and stop controls are available in the desktop app alongside connection and event status.",
  },
  {
    icon: Cpu,
    title: "MetaTrader 5 Connection",
    desc: "A bridge connects the Windows engine to your MT5 terminal on the same computer.",
  },
  {
    icon: Terminal,
    title: "Trade History",
    desc: "Review recorded trades and activity from the desktop companion.",
  },
  {
    icon: SlidersHorizontal,
    title: "Account Sync",
    desc: "Cloud sign-in connects your account and subscription across supported apps.",
  },
  {
    icon: Bell,
    title: "Mobile Monitoring",
    desc: "The Android companion displays selected account and activity details in read-only mode.",
  },
];

const ARCHITECTURE_NODES = [
  {
    step: "01",
    name: "MetaTrader 5",
    role: "Prices and orders",
    detail: "MT5 provides market data and reports order and position status.",
  },
  {
    step: "02",
    name: "PythonBridgeEA",
    role: "MT5 bridge",
    detail: "The Expert Advisor links the terminal to the local trading engine.",
  },
  {
    step: "03",
    name: "Python Algorithmic Engine",
    role: "Python engine",
    detail: "Analyzes market data, checks configured rules, and manages permitted trade actions.",
  },
  {
    step: "04",
    name: "Local Control Service",
    role: "Local control service",
    detail: "Supports communication between the engine and desktop app on your computer.",
  },
  {
    step: "05",
    name: "Windows Companion App",
    role: "Windows companion",
    detail: "Connect MT5, manage settings, and monitor trading activity from one desktop app.",
  },
];

const DOCUMENTATION_PANELS = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <>
        <p>Institutional EA is an automated trading system for MetaTrader 5, with a Python engine and a Windows companion for setup and monitoring.</p>
        <p className="mt-3">The Android companion is read-only. It shows selected account and activity information after pairing; trading controls stay on Windows.</p>
      </>
    ),
  },
  {
    id: "how-it-works",
    title: "How it works",
    content: (
      <ol className="list-decimal space-y-2 pl-5">
        <li>MT5 supplies market prices and account state to the local engine.</li>
        <li>The engine checks configured strategies and trade controls before sending an order.</li>
        <li>MT5 remains the source of truth for orders and positions. Trades follow the configured exit rules and broker execution.</li>
      </ol>
    ),
  },
  {
    id: "engine-risk",
    title: "Engine & risk",
    content: (
      <>
        <p>Strategies use configured symbols and timeframes. Before an order is sent, the engine checks account state, order details, and configured risk rules.</p>
        <p className="mt-3">Risk settings cannot guarantee a fill price or limit losses to an estimate. Daily loss is displayed as a metric; it does not by itself stop new trades.</p>
      </>
    ),
  },
  {
    id: "features",
    title: "Features",
    content: (
      <>
        <p>The Windows companion shows the MT5 connection, positions, activity, and event logs. It also provides desktop controls for the local engine.</p>
        <p className="mt-3">The Android companion is for monitoring only. It does not place or manage orders.</p>
      </>
    ),
  },
  {
    id: "performance",
    title: "Performance",
    content: (
      <>
        <p>Review trade history and account activity in the Windows companion. Historical tests do not predict live results; execution and market conditions can differ.</p>
      </>
    ),
  },
  {
    id: "quick-setup",
    title: "Quick setup",
    content: (
      <ol className="list-decimal space-y-2 pl-5">
        <li>Install MT5 on a 64-bit Windows 10 or 11 computer.</li>
        <li>Install the Windows companion, sign in, and follow the MT5 setup wizard.</li>
        <li>Confirm MT5 and the companion are connected. Check the selected account and symbols.</li>
        <li>Start in demo mode and review status and event logs before using other account modes.</li>
        <li>Pair the Android app for read-only monitoring, if needed.</li>
      </ol>
    ),
  },
];

export const LandingPage: React.FC = () => {
  const { session, entitlement } = useAuth();
  const [release, setRelease] = useState<ReleaseInfo>({
    version: DEFAULT_APP_VERSION,
    sizeFormatted: DOWNLOAD_PLATFORMS.windows.fallbackSize,
    downloadAvailable: false,
    downloadUrl: SITE_LINKS.releases,
  });
  const [copiedHash, setCopiedHash] = useState(false);
  const [activeDocumentationTab, setActiveDocumentationTab] = useState(0);
  const [downloadPending, setDownloadPending] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const downloadProtectedInstaller = async () => {
    if (!session || !entitlement.isActive) return;
    setDownloadPending(true);
    setDownloadError(null);
    try {
      const url = await supabaseFunctions.getProtectedInstallerUrl(session.access_token);
      window.location.assign(url);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Installer download is unavailable.");
    } finally {
      setDownloadPending(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function checkRelease() {
      try {
        const res = await fetch(LATEST_RELEASE_API_URL, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!res.ok) return;
        const json = await res.json();
        const tag = typeof json.tag_name === "string" ? json.tag_name.replace(/^v/, "") : DEFAULT_APP_VERSION;
        const winAsset = Array.isArray(json.assets)
          ? json.assets.find((a: { name?: string }) =>
              String(a?.name || "").toLowerCase().endsWith(".exe")
            )
          : null;

        if (!cancelled && winAsset?.browser_download_url) {
          const mb = Number(winAsset.size) > 0 ? `${(Number(winAsset.size) / (1024 * 1024)).toFixed(1)} MB` : DOWNLOAD_PLATFORMS.windows.fallbackSize;
          setRelease({
            version: tag,
            sizeFormatted: mb,
            downloadAvailable: true,
            downloadUrl: winAsset.browser_download_url,
          });
        }
      } catch {
        // Keep safe release-page fallback without exposing broken links
      }
    }
    checkRelease();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      {/* 1. HERO SECTION */}
      <section className="relative border-b border-white/[0.06] bg-[#0A0A0C]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-28">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              MetaTrader 5 · Automated Trading · Windows Companion
            </div>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.1]">
              Automated Trading for MetaTrader 5
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#9CA3AF] sm:text-lg">
              Institutional EA, powered by Arcade FX, connects a local trading engine to MT5. Set up and monitor trading from the Windows companion.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/auth/sign-up"
                className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#2563EB]"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/#platform"
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111216] px-6 py-3 text-sm font-semibold text-[#F3F4F6] transition hover:border-white/25 hover:bg-[#16181D]"
              >
                View Features
              </Link>
              <Link
                to="/pricing"
                className="px-2 py-2 text-sm font-medium text-[#9CA3AF] transition hover:text-white"
              >
                View Pricing
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/[0.07] pt-6 sm:max-w-lg">
              <div>
                <div className="font-mono text-lg font-bold text-white">MetaTrader 5</div>
                <div className="mt-0.5 text-xs text-[#6B7280]">Broker terminal connection</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold text-white">Windows</div>
                <div className="mt-0.5 text-xs text-[#6B7280]">Local engine and controls</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold text-emerald-400">Risk Controls</div>
                <div className="mt-0.5 text-xs text-[#6B7280]">Configured before trading</div>
              </div>
            </div>
          </div>

          {/* Ecosystem Visual Card using real brand assets */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-[#111216] p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/[0.07] pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/logo.png"
                    alt="Institutional EA Brand"
                    className="h-10 w-10 rounded-xl border border-white/10 bg-[#0D0E11] object-contain p-1.5"
                  />
                  <div>
                    <div className="text-sm font-bold text-white">Institutional EA Companion</div>
                    <div className="font-mono text-[11px] text-[#6B7280]">
                      Windows Desktop Workstation · v{release.version}
                    </div>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-400">
                  Connected locally
                </span>
              </div>

              <div className="mt-5 space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0E11] px-3.5 py-2.5">
                  <span className="text-[#9CA3AF]">Trading</span>
                  <span className="text-white">MT5 ⇄ Engine</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0E11] px-3.5 py-2.5">
                  <span className="text-[#9CA3AF]">Controls</span>
                  <span className="text-blue-400">Windows companion</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0E11] px-3.5 py-2.5">
                  <span className="text-[#9CA3AF]">Risk settings</span>
                  <span className="text-emerald-400">Configured controls</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0D0E11] px-3.5 py-2.5">
                  <span className="text-[#9CA3AF]">Account</span>
                  <span className="text-amber-300">Cloud sign-in</span>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
                  <p className="text-xs leading-relaxed text-[#D1D5DB]">
                    Trading runs through the MT5 terminal on your Windows computer. Cloud services support account sign-in, subscriptions, and device registration.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PLATFORM OVERVIEW */}
      <section id="platform" className="border-b border-white/[0.06] bg-[#0D0E11] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
              Platform Overview
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              Tools for Setup, Monitoring, and Control
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
              Connect MT5 to a local engine, review trading activity, and manage the desktop system from one companion app.
            </p>
          </div>

          <div id="features" className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-xl border border-white/[0.07] bg-[#111216] p-6 transition hover:border-white/15"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-blue-500/25 bg-blue-500/10 text-[#3B82F6]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9CA3AF]">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. SYSTEM ARCHITECTURE */}
      <section id="architecture" className="border-b border-white/[0.06] bg-[#0A0A0C] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
              System Architecture
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              How the Platform Works
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
              Trade analysis and execution run on your Windows computer through MT5. Cloud services support sign-in and subscription access.
            </p>
          </div>

          {/* 5-Stage Local Execution Pipeline */}
          <div className="mt-10 rounded-2xl border border-white/[0.08] bg-[#111216] p-6 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Server className="h-4 w-4 text-emerald-400" />
                Local Trading Setup
              </div>
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                Windows · MetaTrader 5
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-5">
              {ARCHITECTURE_NODES.map((node, idx) => (
                <div
                  key={node.name}
                  className="relative rounded-xl border border-white/[0.07] bg-[#0D0E11] p-4"
                >
                  <div className="font-mono text-[11px] font-bold text-[#3B82F6]">
                    STAGE {node.step}
                  </div>
                  <div className="mt-1 text-sm font-bold text-white">{node.name}</div>
                  <div className="mt-0.5 text-xs font-medium text-[#9CA3AF]">{node.role}</div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#6B7280]">{node.detail}</p>
                  {idx < ARCHITECTURE_NODES.length - 1 && (
                    <div className="mt-3 font-mono text-xs text-[#3B82F6] md:hidden">↓</div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-6 grid gap-4 border-t border-white/[0.07] pt-6 md:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-[#0D0E11] p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Local Trading
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[#D1D5DB]">
                  <li>• The engine and MT5 terminal run on your Windows computer.</li>
                  <li>• Use desktop controls to monitor and manage the local engine.</li>
                  <li>• The broker terminal reports order and position status.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.05] p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Cloud Account
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[#D1D5DB]">
                  <li>• Use one account to sign in to supported apps.</li>
                  <li>• View your subscription and registered desktop devices online.</li>
                  <li>• Cloud access does not replace local MT5 setup.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DOCUMENTATION */}
      <section id="documentation" className="scroll-mt-20 border-b border-white/[0.06] bg-[#0A0A0C] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
              Learn the essentials
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">Documentation</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
              Find a quick overview, setup steps, risk notes, and feature details.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-white/[0.08] bg-[#111216] p-4 sm:p-6">
            <div role="tablist" aria-label="Documentation topics" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {DOCUMENTATION_PANELS.map((panel, index) => (
                <button
                  key={panel.id}
                  id={`documentation-tab-${panel.id}`}
                  type="button"
                  role="tab"
                  aria-selected={activeDocumentationTab === index}
                  aria-controls={`documentation-panel-${panel.id}`}
                  tabIndex={activeDocumentationTab === index ? 0 : -1}
                  onClick={() => setActiveDocumentationTab(index)}
                  onKeyDown={(event) => {
                    let nextIndex: number | undefined;
                    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % DOCUMENTATION_PANELS.length;
                    if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + DOCUMENTATION_PANELS.length) % DOCUMENTATION_PANELS.length;
                    if (event.key === "Home") nextIndex = 0;
                    if (event.key === "End") nextIndex = DOCUMENTATION_PANELS.length - 1;
                    if (nextIndex !== undefined) {
                      event.preventDefault();
                      setActiveDocumentationTab(nextIndex);
                      document.getElementById(`documentation-tab-${DOCUMENTATION_PANELS[nextIndex].id}`)?.focus();
                    }
                  }}
                  className={`rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${activeDocumentationTab === index ? "border-blue-500/40 bg-blue-500/10 text-blue-200" : "border-white/[0.07] bg-[#0D0E11] text-[#9CA3AF] hover:border-white/20 hover:text-white"}`}
                >
                  {panel.title}
                </button>
              ))}
            </div>

            {DOCUMENTATION_PANELS.map((panel, index) => (
              <div
                key={panel.id}
                id={`documentation-panel-${panel.id}`}
                role="tabpanel"
                aria-labelledby={`documentation-tab-${panel.id}`}
                hidden={activeDocumentationTab !== index}
                tabIndex={0}
                className="mt-5 min-h-40 rounded-xl border border-white/[0.06] bg-[#0D0E11] p-5 text-sm leading-relaxed text-[#D1D5DB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 sm:p-6"
              >
                {panel.content}
              </div>
            ))}

            <p className="mt-5 border-t border-white/[0.07] pt-4 text-xs leading-relaxed text-[#9CA3AF]">
              Risk disclosure: Trading involves risk of loss. Past performance does not guarantee future results. Institutional EA is software, not financial advice.
            </p>
          </div>
        </div>
      </section>

      {/* 5. WINDOWS COMPANION DOWNLOAD SECTION */}
      <section id="download" className="border-b border-white/[0.06] bg-[#0D0E11] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 rounded-2xl border border-white/10 bg-[#111216] p-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
                Windows Companion Application
              </div>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                Download Institutional EA for Windows
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#9CA3AF]">
                Built for Windows 10 and Windows 11 (64-bit) alongside MetaTrader 5. Release
                installers are delivered through a private download link after your active
                subscription is checked by the server.
              </p>

              <div className="mt-5 grid gap-3 text-xs text-[#D1D5DB] sm:grid-cols-3">
                <div className="rounded-lg border border-white/[0.06] bg-[#0D0E11] p-3">
                  <div className="text-[#6B7280]">Current Version</div>
                  <div className="mt-1 font-mono font-semibold text-white">v{release.version}</div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-[#0D0E11] p-3">
                  <div className="text-[#6B7280]">Platform</div>
                  <div className="mt-1 font-mono font-semibold text-white">Windows 10/11 x64</div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-[#0D0E11] p-3">
                  <div className="text-[#6B7280]">Installer</div>
                  <div className="mt-1 font-mono font-semibold text-white">
                    {release.sizeFormatted}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:col-span-5">
              {session && entitlement.isActive ? (
                <button type="button" onClick={downloadProtectedInstaller} disabled={downloadPending} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#2563EB] disabled:opacity-60">
                  <Download className="h-4 w-4" />
                  {downloadPending ? "Preparing secure download…" : `Download Windows Installer (v${release.version})`}
                </button>
              ) : (
                <Link to={session ? "/account/subscription" : "/auth/sign-in?next=/account/subscription"} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#2563EB]">
                  <Download className="h-4 w-4" />
                  {session ? "Subscription required to download" : "Sign in to download"}
                </Link>
              )}
              {downloadError && <p role="alert" className="text-center text-xs text-red-300">{downloadError}</p>}

              <Link
                to="/pricing"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0D0E11] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#16181D]"
              >
                Subscribe
              </Link>

              {release.sha256 && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(release.sha256 || "");
                    setCopiedHash(true);
                    setTimeout(() => setCopiedHash(false), 1800);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.07] bg-[#0D0E11] px-3 py-2 font-mono text-[11px] text-[#9CA3AF] hover:text-white"
                >
                  {copiedHash ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedHash ? "SHA-256 Copied" : `SHA-256: ${release.sha256.slice(0, 18)}…`}
                </button>
              )}

              <p className="text-center text-[11px] text-[#6B7280]">
                Active Institutional EA Pro subscription required for full cloud-connected Companion access.
              </p>
            </div>
          </div>

          <div className="mx-auto mt-8 grid max-w-7xl gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#111216] p-5 text-sm text-white">
              <div className="font-semibold">Android Read-Only Companion</div>
              {ANDROID_APK_AVAILABLE && ANDROID_APK_SHA256 ? (
                <>
                  <a href={ANDROID_APK_DOWNLOAD_URL} className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 font-semibold text-white transition hover:bg-[#2563EB]" aria-label="Download the Android read-only companion APK" title="Download Android APK">
                    <Download className="h-4 w-4" /> Download Android APK
                  </a>
                  <p className="mt-3 text-xs text-[#9CA3AF]">Allow installs from this source when prompted, then open the file.</p>
                  {ANDROID_APK_SHA256 && <p className="mt-2 break-all font-mono text-[10px] text-[#9CA3AF]">SHA-256: {ANDROID_APK_SHA256}</p>}
                </>
              ) : (
                <span className="mt-3 inline-flex rounded-full border border-white/10 px-3 py-1 text-xs text-[#9CA3AF]" aria-label="Android download coming soon">Coming soon</span>
              )}
            </div>
            {(["macOS", "iOS"] as const).map((platform) => (
              <div key={platform} className="rounded-xl border border-white/[0.08] bg-[#111216] p-5 text-sm text-white">
                <div className="font-semibold">{platform}</div>
                <span className="mt-3 inline-flex rounded-full border border-white/10 px-3 py-1 text-xs text-[#9CA3AF]" aria-label={`${platform} download coming soon`}>Coming soon</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
