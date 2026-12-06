/**
 * Global Application Branding & Configuration
 * Single source of truth for product name and module branding.
 */

export const APP_NAME: string = (import.meta.env.VITE_APP_NAME as string) || 'ArcadeFX';
export const BOT_NAME: string = 'MT5 Bot';
export const BOT_ASSISTANT_NAME: string = 'Bot Assistant';
export const APP_TAGLINE: string = 'Automated MT5 Trading Companion & Analytics';
export const APP_DOMAIN: string = (import.meta.env.VITE_APP_DOMAIN as string) || 'arcadefx.live';
export const REGISTRATION_URL = 'https://portal.arcadefx.live/register';

export default {
  APP_NAME,
  BOT_NAME,
  BOT_ASSISTANT_NAME,
  APP_TAGLINE,
  APP_DOMAIN,
  REGISTRATION_URL
};
