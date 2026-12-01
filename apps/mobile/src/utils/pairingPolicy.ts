export const LAN_PAIRING_PRODUCTION_MESSAGE =
  "Local Wi-Fi pairing is disabled in the production app because it uses HTTP. Use secure Cloud pairing instead.";

export function isLanPairingEnabled(isDevelopment: boolean): boolean {
  return isDevelopment;
}
