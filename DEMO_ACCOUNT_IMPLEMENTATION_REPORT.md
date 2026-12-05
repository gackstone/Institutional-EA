# Demo Account Implementation Report

Virtual accounts are isolated from broker-linked `trading_accounts` and wallet ledgers. The API derives user ownership from the verified session, validates currency, positive starting balance, leverage (1–1000), account type, and a ten-active-account limit; it creates a unique account number and records a notification. Demo funds are marked and described as virtual in the dashboard and do not fund financial operations.

The API supports list, create, owner-scoped detail, rename, reset, and close. Reset clears simulated positions and restores the configured starting virtual balance; close is rejected while simulated positions remain open. No demo trading history is invented. The frontend now keeps existing information on refresh failure, distinguishes loading/failure/empty states, offers Retry, and disables Create while a request is active.

Production behavior cannot be confirmed until the current source is deployed and the persistent database connection is available. Automated route and service checks are recorded in `FINAL_TEST_RESULTS.md` after execution.
