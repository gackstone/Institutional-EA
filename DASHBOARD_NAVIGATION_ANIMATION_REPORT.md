# Dashboard navigation animation report

The Personal Area dashboard retains all nine existing section buttons and icon components. Its horizontal tab strip uses native overflow scrolling and smoothly advances to the next visible tab only when the strip does not fit. It reverses at the ends instead of teleporting back to the start.

The active section changes only on button click. Automatic strip movement does not change the page. Hover, keyboard focus, and touch interactions pause movement; interaction pause resumes after the user stops, and the timer skips work while the document is hidden. `prefers-reduced-motion: reduce` disables automatic scroll and transition motion. The strip preserves native touch scrolling and hides only its scrollbar.

Deposit, Withdraw, Transfers, and Transactions now select the corresponding functional USD/KES wallet panels. Overview includes wallet and virtual-demo summaries. My Accounts retains the existing real/external account presentation and provides virtual demo account controls. Trading Platform and Institutional EA retain their existing dashboard sections.

The navigation has been checked by TypeScript and production frontend build. Desktop/mobile browser interaction, live Supabase reads, and preference toggling were not exercised in a browser during this task; verify those in the deployment preview before release.
