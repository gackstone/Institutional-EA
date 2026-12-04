#!/usr/bin/env python3
"""
Arcade Fx — MT5 Bridge Server (scripts/run_bridge_server.py)
Supervised HTTP health and background sync server for the MT5 Journal Bridge.
Provides a local HTTP endpoint for health probes and runs continuous MT5 journal sync.
"""

import sys
import os
import time
import json
import signal
import threading
import logging
from http.server import HTTPServer, BaseHTTPRequestHandler
from socketserver import ThreadingMixIn

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

bridge_dir = os.path.join(PROJECT_ROOT, "bridge")
if bridge_dir not in sys.path:
    sys.path.insert(0, bridge_dir)

try:
    from alpha_coach_bridge import (
        AlphaCoachBridge,
        BridgeState,
        __version__ as BRIDGE_VERSION,
        APP_NAME,
        MT5_PACKAGE_AVAILABLE
    )
except ImportError as e:
    print(f"[FATAL] Failed to import AlphaCoachBridge from bridge directory: {e}", file=sys.stderr)
    sys.exit(1)

# Ensure logs directory exists
LOGS_DIR = os.path.join(PROJECT_ROOT, "logs")
os.makedirs(LOGS_DIR, exist_ok=True)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] [bridge_server] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)
logger = logging.getLogger("run_bridge_server")

# Server Configuration
BRIDGE_HOST = os.environ.get("ARCADEFX_BRIDGE_HOST", "127.0.0.1")
BRIDGE_PORT = int(os.environ.get("ARCADEFX_BRIDGE_PORT", "5001"))
SYNC_INTERVAL = int(os.environ.get("BRIDGE_SYNC_INTERVAL_SECONDS", "30"))

_start_time = time.time()
_stop_event = threading.Event()
_bridge_instance: AlphaCoachBridge = None
_http_server = None


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class BridgeHealthHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress routine health check request logs to keep bridge.log clean
        pass

    def do_GET(self):
        global _bridge_instance
        uptime = round(time.time() - _start_time, 1)

        if self.path in ("/health", "/", "/healthz"):
            mt5_ready = False
            mt5_msg = "Bridge initializing"
            if _bridge_instance:
                try:
                    mt5_ready, mt5_msg = _bridge_instance.check_mt5_readiness()
                except Exception as ex:
                    mt5_msg = f"Check failed: {ex}"

            payload = {
                "status": "healthy",
                "service": "arcadefx-mt5-bridge",
                "version": BRIDGE_VERSION,
                "uptime_seconds": uptime,
                "mt5_package_available": MT5_PACKAGE_AVAILABLE,
                "mt5_ready": mt5_ready,
                "mt5_status": mt5_msg,
                "device_configured": bool(_bridge_instance and _bridge_instance.device_token),
                "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            }

            body = json.dumps(payload, indent=2).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(body)

        elif self.path == "/status":
            account = None
            if _bridge_instance and hasattr(_bridge_instance, "get_account_data"):
                try:
                    account = _bridge_instance.get_account_data()
                except Exception:
                    pass

            payload = {
                "service": APP_NAME,
                "version": BRIDGE_VERSION,
                "uptime_seconds": uptime,
                "state": getattr(_bridge_instance, "state", "UNKNOWN"),
                "account": account,
                "api_url": getattr(_bridge_instance, "api_url", "UNKNOWN"),
                "last_sync": getattr(_bridge_instance, "last_sync_time", None)
            }
            body = json.dumps(payload, default=str, indent=2).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        global _bridge_instance
        if self.path == "/sync":
            if _bridge_instance:
                try:
                    success = _bridge_instance.run_sync_cycle(days_back=90)
                    resp = {"success": success, "message": "Manual sync completed"}
                except Exception as e:
                    resp = {"success": False, "error": str(e)}
            else:
                resp = {"success": False, "error": "Bridge not initialized"}

            body = json.dumps(resp).encode("utf-8")
            self.send_response(200 if resp.get("success") else 500)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()


def sync_worker_loop():
    """Background worker continuously syncing MT5 terminal history to Arcade Fx."""
    global _bridge_instance, _stop_event
    logger.info(f"Background MT5 sync worker started (Interval: {SYNC_INTERVAL}s).")

    while not _stop_event.is_set():
        if _bridge_instance:
            try:
                ready, reason = _bridge_instance.check_mt5_readiness()
                if ready:
                    _bridge_instance.run_sync_cycle(days_back=90)
                else:
                    logger.debug(f"MT5 sync cycle deferred: {reason}")
            except Exception as e:
                logger.warning(f"Error in background sync cycle: {e}")

        # Sleep in small slices to respond promptly to stop event
        for _ in range(SYNC_INTERVAL * 2):
            if _stop_event.is_set():
                break
            time.sleep(0.5)

    logger.info("Background MT5 sync worker stopped.")


def handle_shutdown(signum, frame):
    global _stop_event, _http_server
    sig_name = "SIGTERM" if signum == signal.SIGTERM else "SIGINT"
    if hasattr(signal, "SIGBREAK") and signum == signal.SIGBREAK:
        sig_name = "SIGBREAK / CTRL_BREAK"
    logger.info(f"Received {sig_name}. Initiating graceful bridge server shutdown...")
    _stop_event.set()

    if _http_server:
        threading.Thread(target=_http_server.shutdown, daemon=True).start()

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
    global _bridge_instance, _http_server
    register_signal_handlers()

    logger.info(f"Arcade Fx MT5 Bridge Server starting (v{BRIDGE_VERSION})...")
    logger.info(f"Project root: {PROJECT_ROOT}")

    try:
        _bridge_instance = AlphaCoachBridge()
    except Exception as e:
        logger.error(f"Failed to initialize AlphaCoachBridge: {e}", exc_info=True)
        sys.exit(1)

    # Start background sync thread
    sync_thread = threading.Thread(target=sync_worker_loop, daemon=True, name="MT5SyncWorker")
    sync_thread.start()

    # Start HTTP Health & Telemetry Server
    server_address = (BRIDGE_HOST, BRIDGE_PORT)
    try:
        _http_server = ThreadedHTTPServer(server_address, BridgeHealthHandler)
        logger.info(f"Bridge HTTP Health Server listening on http://{BRIDGE_HOST}:{BRIDGE_PORT}/health")
    except OSError as e:
        logger.error(f"Failed to bind HTTP server to {BRIDGE_HOST}:{BRIDGE_PORT} - port may be in use: {e}")
        _stop_event.set()
        sys.exit(1)

    try:
        _http_server.serve_forever()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Server interrupted. Stopping...")
    finally:
        _stop_event.set()
        if _http_server:
            _http_server.server_close()
        logger.info("MT5 Bridge Server stopped cleanly.")
        sys.exit(0)


if __name__ == "__main__":
    main()
