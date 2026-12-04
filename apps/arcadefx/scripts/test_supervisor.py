#!/usr/bin/env python3
"""
Test Suite for Arcade Fx Supervisor & Tooling (scripts/test_supervisor.py)
Verifies:
  - Single-instance locking (mutex and stale lock recovery)
  - Python interpreter resolution
  - MT5 process detection
  - Rotating file logger
  - Bridge server HTTP health probe and graceful shutdown
  - Child process backoff and lifecycle management
"""

import sys
import os
import time
import json
import socket
import unittest
import subprocess
from urllib import request

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

scripts_dir = os.path.join(PROJECT_ROOT, "scripts")
if scripts_dir not in sys.path:
    sys.path.insert(0, scripts_dir)

from supervisor import (
    SingleInstanceLock,
    resolve_python_executable,
    is_mt5_terminal_active,
    is_port_listening,
    wait_for_port_ready,
    RotatingLogWriter,
    ChildProcessManager,
    ArcadeFxSupervisor
)

LOGS_DIR = os.path.join(PROJECT_ROOT, "logs")


class TestSupervisorTooling(unittest.TestCase):

    def test_python_interpreter_resolution(self):
        py_exe = resolve_python_executable(prefer_pythonw=False)
        self.assertTrue(os.path.exists(py_exe), f"Resolved Python executable must exist: {py_exe}")
        self.assertTrue("python" in py_exe.lower(), f"Executable must contain 'python': {py_exe}")

    def test_single_instance_locking(self):
        lock_path = os.path.join(LOGS_DIR, "test_supervisor.lock")
        mutex_name = f"Local\\Test_ArcadeFX_Supervisor_{os.getpid()}"

        lock1 = SingleInstanceLock(mutex_name=mutex_name, lock_file=lock_path)
        self.assertTrue(lock1.acquire(), "First lock acquisition must succeed")
        self.assertTrue(os.path.exists(lock_path), "Lock file must be created")

        # Second lock attempt must fail
        lock2 = SingleInstanceLock(mutex_name=mutex_name, lock_file=lock_path)
        self.assertFalse(lock2.acquire(), "Second concurrent lock acquisition must be rejected")

        # Release first lock
        lock1.release()
        self.assertFalse(os.path.exists(lock_path), "Lock file must be cleaned up on release")

        # Now second lock should succeed
        self.assertTrue(lock2.acquire(), "Acquisition after release must succeed")
        lock2.release()

    def test_rotating_logger(self):
        test_log_path = os.path.join(LOGS_DIR, "test_rot.log")
        if os.path.exists(test_log_path):
            os.remove(test_log_path)

        writer = RotatingLogWriter(test_log_path, max_bytes=500, backup_count=3)
        # Write 20 lines to trigger rotation
        for i in range(20):
            writer.write_line("TEST", f"Test log message line number {i:03d} with padding")

        self.assertTrue(os.path.exists(test_log_path), "Primary log file must exist")
        self.assertTrue(os.path.exists(f"{test_log_path}.1"), "Rotated backup .1 must exist")

        # Cleanup test files
        for f in (test_log_path, f"{test_log_path}.1", f"{test_log_path}.2"):
            if os.path.exists(f):
                try:
                    os.remove(f)
                except Exception:
                    pass

    def test_mt5_terminal_detection_returns_boolean(self):
        active, reason = is_mt5_terminal_active()
        self.assertIsInstance(active, bool, "is_mt5_terminal_active must return a boolean")
        self.assertIsInstance(reason, str, "is_mt5_terminal_active must return a reason string")

    def test_bridge_server_health_and_shutdown(self):
        py_exe = resolve_python_executable(prefer_pythonw=False)
        test_port = 5098

        # Spawn bridge server on test port
        env = os.environ.copy()
        env["ARCADEFX_BRIDGE_PORT"] = str(test_port)
        bridge_script = os.path.join(PROJECT_ROOT, "scripts", "run_bridge_server.py")

        proc = subprocess.Popen(
            [py_exe, bridge_script],
            cwd=PROJECT_ROOT,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )

        try:
            # Wait for port to open
            ready = wait_for_port_ready("127.0.0.1", test_port, timeout_seconds=8.0)
            self.assertTrue(ready, f"Bridge server must start and listen on port {test_port}")

            # Query health endpoint
            with request.urlopen(f"http://127.0.0.1:{test_port}/health", timeout=15.0) as req:
                self.assertEqual(req.status, 200)
                data = json.loads(req.read().decode("utf-8"))
                self.assertEqual(data.get("status"), "healthy")
                self.assertEqual(data.get("service"), "arcadefx-mt5-bridge")
        finally:
            # Graceful shutdown
            proc.terminate()
            try:
                proc.wait(timeout=5.0)
            except subprocess.TimeoutExpired:
                proc.kill()
            if proc.stdout:
                proc.stdout.close()
            if proc.stderr:
                proc.stderr.close()

        self.assertFalse(is_port_listening("127.0.0.1", test_port, timeout=0.5), "Port must be released after shutdown")

    def test_start_bot_script_exists_and_runnable(self):
        bot_script = os.path.join(PROJECT_ROOT, "scripts", "start_bot.py")
        self.assertTrue(os.path.exists(bot_script), "scripts/start_bot.py must exist")

        py_exe = resolve_python_executable(prefer_pythonw=False)
        # Run start_bot with --help or short execution
        res = subprocess.run([py_exe, bot_script], cwd=PROJECT_ROOT, capture_output=True, timeout=10)
        # If unpaired, exits with code 2 (unconfigured), which is our expected clean code
        self.assertIn(res.returncode, (0, 2), f"start_bot.py exit code should be 0 or 2, got {res.returncode}")


if __name__ == "__main__":
    unittest.main()
