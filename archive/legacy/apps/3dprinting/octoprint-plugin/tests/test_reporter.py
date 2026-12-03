import json
import sys
import threading
import types
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

# El plugin importa `octoprint` al cargar el paquete; para probar sin OctoPrint se simula el módulo.
stub = types.ModuleType("octoprint.plugin")
for name in ("StartupPlugin", "ShutdownPlugin", "SettingsPlugin"):
    setattr(stub, name, type(name, (), {}))
sys.modules.setdefault("octoprint", types.ModuleType("octoprint")).plugin = stub  # type: ignore[attr-defined]
sys.modules["octoprint.plugin"] = stub

from octoprint_myapps3d.client import BackendClient, BackendError  # noqa: E402
from octoprint_myapps3d.contract import PrinterCommand, PrinterStateReport  # noqa: E402
from octoprint_myapps3d.printer_port import OctoPrintPort  # noqa: E402
from octoprint_myapps3d.reporter import ACTIVE_INTERVAL, IDLE_INTERVAL, MAX_BACKOFF, Reporter, next_interval  # noqa: E402

PRINTING: PrinterStateReport = {"status": "printing", "temperatures": {"nozzle": 200.0, "bed": 60.0}, "progress": 12.5, "currentFile": "a.gcode"}
IDLE: PrinterStateReport = {"status": "idle", "temperatures": {"nozzle": None, "bed": None}, "progress": None, "currentFile": None}


class FakeBackend:
    """Servidor HTTP mínimo que imita /auth/token y /printers/:id/state."""

    def __init__(self) -> None:
        self.token_calls = 0
        self.reports: list = []
        self.next_command: object = None
        self.fail_state_with: int = 0
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args: object) -> None:
                pass

            def _send(self, status: int, body: object) -> None:
                payload = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def do_POST(self) -> None:
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if self.path == "/identity/auth/token":
                    outer.token_calls += 1
                    self._send(200 if body.get("apiKey") == "good" else 401, {"token": "tkn"} if body.get("apiKey") == "good" else {"error": "x"})
                elif self.path.endswith("/state"):
                    if outer.fail_state_with:
                        self._send(outer.fail_state_with, {"error": "x"})
                        return
                    if self.headers.get("Authorization") != "Bearer tkn":
                        self._send(401, {"error": "no"})
                        return
                    outer.reports.append(body)
                    command, outer.next_command = outer.next_command, None
                    self._send(200, {"command": command})

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def client(self, api_key: str = "good") -> BackendClient:
        return BackendClient(f"{self.url}/identity", f"{self.url}/api", api_key, "p1")

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


class FakePort:
    def __init__(self, state: PrinterStateReport) -> None:
        self.state = state
        self.executed: list = []
        self.fail_read = False

    def read_state(self) -> PrinterStateReport:
        if self.fail_read:
            raise RuntimeError("OctoPrint no responde")
        return self.state

    def execute(self, command: PrinterCommand) -> None:
        self.executed.append(command)


class ReporterTests(unittest.TestCase):
    def setUp(self) -> None:
        self.backend = FakeBackend()
        self.addCleanup(self.backend.close)

    def test_reporta_y_reutiliza_el_token(self) -> None:
        reporter = Reporter(self.backend.client(), FakePort(PRINTING))
        reporter.tick()
        reporter.tick()
        self.assertEqual(self.backend.token_calls, 1)
        self.assertEqual(self.backend.reports[0]["progress"], 12.5)

    def test_ejecuta_el_comando_devuelto_una_vez(self) -> None:
        port = FakePort(PRINTING)
        self.backend.next_command = {"id": "c1", "printerId": "p1", "type": "pause"}
        reporter = Reporter(self.backend.client(), port)
        reporter.tick()
        reporter.tick()
        self.assertEqual([c["type"] for c in port.executed], ["pause"])

    def test_api_key_invalida_lanza_backend_error(self) -> None:
        with self.assertRaises(BackendError) as ctx:
            self.backend.client("mala").report_state(IDLE)
        self.assertEqual(ctx.exception.status, 401)

    def test_fallos_aumentan_la_espera_y_se_recuperan(self) -> None:
        reporter = Reporter(self.backend.client(), FakePort(PRINTING))
        self.backend.fail_state_with = 500
        first = reporter.tick()
        second = reporter.tick()
        self.assertGreater(second, first)
        self.backend.fail_state_with = 0
        self.assertEqual(reporter.tick(), ACTIVE_INTERVAL)

    def test_un_fallo_de_octoprint_no_mata_el_ciclo(self) -> None:
        port = FakePort(PRINTING)
        port.fail_read = True
        reporter = Reporter(self.backend.client(), port)
        self.assertGreater(reporter.tick(), 0)


class IntervalTests(unittest.TestCase):
    def test_intervalos(self) -> None:
        self.assertEqual(next_interval(PRINTING, 0), ACTIVE_INTERVAL)
        self.assertEqual(next_interval(IDLE, 0), IDLE_INTERVAL)
        self.assertEqual(next_interval(None, 0), IDLE_INTERVAL)
        self.assertEqual(next_interval(PRINTING, 10), MAX_BACKOFF)


class FakeOctoPrint:
    def __init__(self, flags: dict) -> None:
        self.flags = flags
        self.calls: list = []

    def get_current_data(self) -> dict:
        return {"state": {"flags": self.flags}, "progress": {"completion": 40.0}, "job": {"file": {"name": "b.gcode"}}}

    def get_current_temperatures(self) -> dict:
        return {"tool0": {"actual": 201.5}, "bed": {"actual": 59.0}}

    def pause_print(self) -> None:
        self.calls.append("pause")

    def select_file(self, path: str, sd: bool, printAfterSelect: bool = False) -> None:
        self.calls.append(("select", path, printAfterSelect))


class OctoPrintPortTests(unittest.TestCase):
    def test_traduce_estados(self) -> None:
        cases = [
            ({"printing": True, "operational": True}, "printing"),
            ({"paused": True, "printing": True}, "paused"),
            ({"operational": True}, "idle"),
            ({"error": True, "operational": True}, "error"),
            ({}, "offline"),
        ]
        for flags, expected in cases:
            self.assertEqual(OctoPrintPort(FakeOctoPrint(flags)).read_state()["status"], expected)

    def test_lee_temperaturas_progreso_y_archivo(self) -> None:
        state = OctoPrintPort(FakeOctoPrint({"printing": True})).read_state()
        self.assertEqual(state["temperatures"], {"nozzle": 201.5, "bed": 59.0})
        self.assertEqual((state["progress"], state["currentFile"]), (40.0, "b.gcode"))

    def test_ejecuta_comandos(self) -> None:
        fake = FakeOctoPrint({})
        port = OctoPrintPort(fake)
        port.execute({"id": "1", "printerId": "p", "type": "pause"})
        port.execute({"id": "2", "printerId": "p", "type": "start", "file": "c.gcode"})
        self.assertEqual(fake.calls, ["pause", ("select", "c.gcode", True)])


if __name__ == "__main__":
    unittest.main()
