/**
 * Single source of truth for ArcadeFX desktop applications releases and downloads.
 * Covers both the MT5 Bridge (Telemetry & History Sync) and the ArcadeFX Companion App (Bot OS & Cockpit).
 */

export interface ApplicationReleaseConfig {
  id: 'bridge' | 'companion';
  appName: string;
  tagline: string;
  description: string;
  version: string;
  platform: string;
  installerFilename: string;
  portableFilename?: string;
  publisher: string;
  fileSize: string;
  sha256: string;
  primaryDownloadUrl: string;
  tagFallbackUrl: string;
  legacyDownloadUrl?: string;
  backendDownloadUrl: string;
  releasesPageUrl: string;
  iconPath?: string;
  badgeText: string;
  prerequisites: string[];
  features: string[];
  installSteps: {
    step: number;
    title: string;
    description: string;
  }[];
  troubleshooting: {
    question: string;
    answer: string;
  }[];
}

/**
 * MT5 Bridge desktop sync daemon release configuration.
 * Preserves 100% backward-compatible fields with original config.
 */
export const BRIDGE_DOWNLOAD_CONFIG: ApplicationReleaseConfig & {
  appName: string;
  version: string;
  platform: string;
  installerFilename: string;
  portableFilename: string;
  publisher: string;
  fileSize: string;
  sha256: string;
  primaryDownloadUrl: string;
  tagFallbackUrl: string;
  legacyDownloadUrl: string;
  backendDownloadUrl: string;
  releasesPageUrl: string;
} = {
  id: 'bridge',
  appName: 'ArcadeFX MT5 Bridge',
  tagline: 'Connect your local MT5 trading environment to ArcadeFX cloud telemetry',
  description: 'Lightweight background sync daemon that reads untruncated MT5 deal history, orders, live positions, and balance directly from your MetaTrader 5 terminal.',
  version: '1.0.6',
  platform: 'Windows 10 / 11 (64-bit)',
  installerFilename: 'ArcadeFX-MT5-Bridge-Setup.exe',
  portableFilename: 'ArcadeFX-MT5-Bridge.exe',
  publisher: 'ArcadeFX',
  fileSize: '35.6 MB',
  sha256: 'e056e77fb9911fd7c67cc49b3e32590cd8ec1eadec6e5f24933df17f7cfce403',
  // Canonical GitHub latest release direct download URL
  primaryDownloadUrl: 'https://github.com/gackstonew-lgtm/Alpha-Coach/releases/latest/download/ArcadeFX-MT5-Bridge-Setup.exe',
  // Specific tag fallback URL
  tagFallbackUrl: 'https://github.com/gackstonew-lgtm/Alpha-Coach/releases/download/v1.0.6/ArcadeFX-MT5-Bridge-Setup.exe',
  // Legacy alias fallback URL for backward compatibility
  legacyDownloadUrl: 'https://github.com/gackstonew-lgtm/Alpha-Coach/releases/latest/download/AlphaCoach-MT5-Companion-Setup.exe',
  // Direct backend download/redirect URL
  backendDownloadUrl: '/api/v1/bridge/download',
  // Repository releases page
  releasesPageUrl: 'https://github.com/gackstonew-lgtm/Alpha-Coach/releases',
  iconPath: '/brand/arcade-fx-mark-64.png',
  badgeText: 'Background Telemetry Daemon',
  prerequisites: [
    'Windows 10 or Windows 11 (64-bit)',
    'MetaTrader 5 Desktop Terminal installed and logged in',
    'No administrator privileges required'
  ],
  features: [
    'One-click browser device authorization',
    'Automatic zero-configuration deal ticket sync',
    'Live position lifecycle & float tracking',
    'Low resource footprint (< 40MB RAM)'
  ],
  installSteps: [
    {
      step: 1,
      title: 'Install MetaTrader 5',
      description: 'Install MetaTrader 5 for Windows/MacBook, log in to your broker account, and keep it running.'
    },
    {
      step: 2,
      title: 'Install Desktop Bridge',
      description: 'Run the verified installer (ArcadeFX-MT5-Bridge-Setup.exe) on the Windows PC running MetaTrader 5.'
    },
    {
      step: 3,
      title: 'Click Authorization',
      description: 'Launching the Bridge automatically opens your browser to authorize your device. No manual token copying required.'
    },
    {
      step: 4,
      title: 'Automatic Background Sync',
      description: 'The bridge imports complete untruncated trade history and tracks live open positions in real time.'
    }
  ],
  troubleshooting: [
    {
      question: 'Browser does not open automatically on launch?',
      answer: 'Check your tray icons in the Windows taskbar. Right-click the ArcadeFX icon and select "Pair Device" or manually open https://portal.arcadefx.live/pair.'
    },
    {
      question: 'Windows SmartScreen warning displayed?',
      answer: 'Click "More info" on the Windows SmartScreen modal and choose "Run anyway". The binary checksum can be verified using the SHA-256 hash below.'
    },
    {
      question: 'MT5 terminal not detected?',
      answer: 'Ensure MetaTrader 5 terminal is currently running with an active broker login before launching the bridge installer.'
    }
  ]
};

/**
 * ArcadeFX Companion Desktop Application release configuration.
 * Full desktop bot execution cockpit with quantitative engine and Telegram dispatch.
 */
export const COMPANION_DOWNLOAD_CONFIG: ApplicationReleaseConfig & {
  apiUrl: string;
} = {
  id: 'companion',
  appName: 'ArcadeFX Companion App',
  tagline: 'Windows Companion App to manage, execute and monitor your ArcadeFX MT5 bot fleet',
  description: 'Full-featured desktop execution cockpit bundling the MT5-001 quantitative scalping engine, autonomous bot agent, local IPC bridge server, MQL5 EA deployer, manual position manager, and real-time telemetry console.',
  version: '1.2.0',
  platform: 'Windows 10 / 11 (64-bit)',
  installerFilename: 'MT5-OO1-Companion-Setup.exe',
  publisher: 'ArcadeFX',
  fileSize: '150.9 MB',
  sha256: 'e740cf3064c84b1c0fac6a1f1aa9c85b916aa5a0ba2c9abeb6b45a36b6ab4b3c',
  // Official ArcadeFX Vercel Blob Download API Endpoint
  primaryDownloadUrl: '/api/downloads/mt5-companion?download=1',
  tagFallbackUrl: '/api/downloads/mt5-companion?download=1',
  backendDownloadUrl: '/api/downloads/mt5-companion?download=1',
  apiUrl: '/api/downloads/mt5-companion',
  releasesPageUrl: '/api/downloads/mt5-companion',
  iconPath: '/brand/companion-icon.png',
  badgeText: 'Desktop Bot Management OS',
  prerequisites: [
    'Windows 10 or Windows 11 (64-bit)',
    'MetaTrader 5 Desktop Terminal (build 5440+ recommended)',
    '"Allow Algo Trading" enabled in MT5 (Tools -> Options -> Expert Advisors)',
    'Active ArcadeFX user account'
  ],
  features: [
    'Interactive desktop dashboard with real-time PnL & Margin metrics',
    'Full manual position management, partial close, break-even, and trailing stops',
    'Pending order lifecycle management (BUY/SELL LIMIT & STOP)',
    'Automated PythonBridgeEA.mq5 deployment directly into MT5 Experts',
    'Dual-port ZeroMQ/TCP IPC switchboard (Ports 5555 and 5556) with auto-reuse',
    'Single-use 6-character cryptographic device pairing',
    'Direct Telegram bot command switchboard integration',
    'Diagnostic self-test suite & automated terminal detection'
  ],
  installSteps: [
    {
      step: 1,
      title: 'Install MetaTrader 5',
      description: 'Ensure MetaTrader 5 is installed on your Windows PC or VPS and log into your broker account.'
    },
    {
      step: 2,
      title: 'Install Companion App',
      description: 'Run MT5-OO1-Companion-Setup.exe and complete the setup wizard. Launch the application from your desktop or start menu.'
    },
    {
      step: 3,
      title: 'Pair with ArcadeFX Cloud',
      description: 'Click "Pair Device" inside the Companion App, generate a single-use 6-character code in your ArcadeFX Bot tab, and submit.'
    },
    {
      step: 4,
      title: 'Deploy EA & Start Trading',
      description: 'Use the one-click "Deploy EA" wizard to install PythonBridgeEA into MT5, enable Algo Trading, and engage the trading engine.'
    }
  ],
  troubleshooting: [
    {
      question: 'Where do I obtain the 6-character pairing code?',
      answer: 'Log in to portal.arcadefx.live, open the "MT5 Bot" page from the left sidebar, click "Generate 10-Minute Pairing Code", and enter that 6-character code into the Companion App pairing dialog.'
    },
    {
      question: 'EA not executing trades or receiving commands?',
      answer: 'In MetaTrader 5, press Ctrl+O, open the "Expert Advisors" tab, and verify that "Allow algorithmic trading" and "Allow DLL imports" are both checked. Also ensure the "Algo Trading" button in the MT5 top toolbar is green.'
    },
    {
      question: 'Firewall blocking internal ports 5555 or 5556?',
      answer: 'The Companion App uses localhost TCP ports 5555 (EA communication) and 5556 (IPC bus). If prompted by Windows Defender Firewall, allow local private network communication.'
    },
    {
      question: 'Windows SmartScreen warning on installer launch?',
      answer: 'Click "More info" and select "Run anyway". You can verify the integrity of MT5-OO1-Companion-Setup.exe using the SHA-256 checksum displayed on this page.'
    }
  ]
};

/**
 * Unified catalog of downloadable desktop applications.
 */
export const APPLICATION_RELEASES = {
  bridge: BRIDGE_DOWNLOAD_CONFIG,
  companion: COMPANION_DOWNLOAD_CONFIG
} as const;

export type ApplicationId = keyof typeof APPLICATION_RELEASES;
