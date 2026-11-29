"""Frontera con OctoPrint. El resto del plugin depende de este Protocol, no de OctoPrint,
para poder probarlo sin un servidor real."""
from typing import Optional, Protocol

from .contract import PrinterCommand, PrinterStateReport


class PrinterPort(Protocol):
    def read_state(self) -> PrinterStateReport: ...

    def execute(self, command: PrinterCommand) -> None: ...


class OctoPrintPort:
    """Implementación sobre la API interna de OctoPrint (`self._printer` del plugin)."""

    def __init__(self, printer: "object") -> None:
        self._printer = printer

    def read_state(self) -> PrinterStateReport:
        printer = self._printer
        data = printer.get_current_data()  # type: ignore[attr-defined]
        flags = data.get("state", {}).get("flags", {})
        if flags.get("error"):
            status = "error"
        elif flags.get("paused") or flags.get("pausing"):
            status = "paused"
        elif flags.get("printing"):
            status = "printing"
        elif flags.get("operational"):
            status = "idle"
        else:
            status = "offline"
        temps = printer.get_current_temperatures() or {}  # type: ignore[attr-defined]
        progress: Optional[float] = data.get("progress", {}).get("completion")
        return {
            "status": status,  # type: ignore[typeddict-item]
            "temperatures": {
                "nozzle": (temps.get("tool0") or {}).get("actual"),
                "bed": (temps.get("bed") or {}).get("actual"),
            },
            "progress": progress,
            "currentFile": (data.get("job", {}).get("file") or {}).get("name"),
        }

    def execute(self, command: PrinterCommand) -> None:
        printer = self._printer
        kind = command["type"]
        if kind == "pause":
            printer.pause_print()  # type: ignore[attr-defined]
        elif kind == "resume":
            printer.resume_print()  # type: ignore[attr-defined]
        elif kind == "cancel":
            printer.cancel_print()  # type: ignore[attr-defined]
        elif kind == "start":
            printer.select_file(command["file"], False, printAfterSelect=True)  # type: ignore[attr-defined]
