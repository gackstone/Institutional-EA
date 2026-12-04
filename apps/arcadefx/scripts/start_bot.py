#!/usr/bin/env python3
"""
Arcade Fx — MT5 Bot Runner (scripts/start_bot.py)
Supervised entry point for the outbound MT5 Bot Agent.
Handles graceful signals (SIGINT, SIGTERM, CTRL_BREAK_EVENT) and clean exit codes.
"""

import sys
import os
import signal
import time
import logging

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

agent_dir = os.path.join(PROJECT_ROOT, "agent")
if agent_dir not in sys.path:
    sys.path.insert(0, agent_dir)

try:
    from mt5_bot_agent import MT5BotAgent, LocalCredentialStore, AGENT_VERSION, DEFAULT_API_URL
except ImportError as e:
    print(f"[FATAL] Failed to import MT5BotAgent from agent directory: {e}", file=sys.stderr)
    sys.exit(1)

# Ensure logs directory exists
LOGS_DIR = os.path.join(PROJECT_ROOT, "logs")
os.makedirs(LOGS_DIR, exist_ok=True)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] [start_bot] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)
logger = logging.getLogger("start_bot")

_running = True

def handle_shutdown(signum, frame):
    global _running
    sig_name = "SIGTERM" if signum == signal.SIGTERM else "SIGINT"
    if hasattr(signal, "SIGBREAK") and signum == signal.SIGBREAK:
        sig_name = "SIGBREAK / CTRL_BREAK"
    logger.info(f"Received {sig_name}. Initiating graceful bot agent shutdown...")
    _running = False
    sys.exit(0)

def register_signal_handlers():
    try:
        signal.signal(signal.SIGINT, handle_shutdown)
        signal.signal(signal.SIGTERM, handle_shutdown)
        if hasattr(signal, "SIGBREAK"):
            signal.signal(signal.SIGBREAK, handle_shutdown)
    except Exception as e:
        logger.warning(f"Could not register all signal handlers: {e}")

def main():
    register_signal_handlers()
    logger.info(f"Arcade Fx MT5 Bot Agent starting (Engine v{AGENT_VERSION})...")
    logger.info(f"Project root: {PROJECT_ROOT}")

    api_url = os.environ.get("ARCADEFX_API_URL", DEFAULT_API_URL)
    agent = MT5BotAgent(api_url=api_url)

    if not agent.device_token:
        logger.warning("MT5 Bot Agent is not paired yet. Obtain a pairing code from the web dashboard (/bot).")
        logger.warning("To pair manually: python agent/mt5_bot_agent.py --pair <CODE>")
        # Exit code 2 tells the supervisor this is an unconfigured state, so it applies a slow backoff
        sys.exit(2)

    logger.info("Credentials verified. Entering continuous command polling and heartbeat loop.")

    last_hb = 0
    last_update_check = 0

    while _running:
        try:
            now = time.time()
            agent.poll_and_execute_commands()

            if now - last_hb >= 20:
                agent.send_heartbeat()
                last_hb = now

            if now - last_update_check >= 3600:
                agent.check_updates()
                last_update_check = now

            time.sleep(3)
        except SystemExit:
            logger.info("Bot agent received exit request. Terminating cleanly.")
            break
        except Exception as e:
            logger.error(f"Unexpected error in bot execution loop: {e}", exc_info=True)
            time.sleep(5)

    logger.info("MT5 Bot Agent stopped cleanly.")
    sys.exit(0)

if __name__ == "__main__":
    main()
