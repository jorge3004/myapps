"""Ciclo de reporte: lee el estado, lo envía y ejecuta el comando que devuelva el backend."""
import logging
import threading
from typing import Optional

from .client import BackendClient, BackendError
from .contract import PrinterStateReport
from .printer_port import PrinterPort

ACTIVE_INTERVAL = 2.0
IDLE_INTERVAL = 8.0
MAX_BACKOFF = 30.0


def next_interval(report: Optional[PrinterStateReport], failures: int) -> float:
    if failures > 0:
        return min(ACTIVE_INTERVAL * (2 ** failures), MAX_BACKOFF)
    if report is not None and report["status"] in ("printing", "paused"):
        return ACTIVE_INTERVAL
    return IDLE_INTERVAL


class Reporter:
    def __init__(self, client: BackendClient, port: PrinterPort, logger: Optional[logging.Logger] = None) -> None:
        self._client = client
        self._port = port
        self._log = logger or logging.getLogger(__name__)
        self._stop = threading.Event()
        self._failures = 0
        self._last: Optional[PrinterStateReport] = None

    def tick(self) -> float:
        """Un ciclo. Devuelve los segundos a esperar antes del siguiente."""
        try:
            report = self._port.read_state()
            self._last = report
            response = self._client.report_state(report)
            self._failures = 0
            command = response["command"]
            if command is not None:
                self._log.info("Ejecutando comando %s", command["type"])
                self._port.execute(command)
        except BackendError as error:
            self._failures += 1
            self._log.warning("Reporte fallido (%s); reintento con espera creciente", error)
        except Exception:  # un fallo de OctoPrint no debe matar el hilo
            self._failures += 1
            self._log.exception("Error inesperado en el ciclo de reporte")
        return next_interval(self._last, self._failures)

    def run(self) -> None:
        while not self._stop.is_set():
            self._stop.wait(self.tick())

    def stop(self) -> None:
        self._stop.set()
