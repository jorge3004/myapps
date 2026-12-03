"""Tipos del contrato con el backend. Reflejan apps/3dprinting/backend/src/contracts/printer.ts.

Si cambia el contrato en TypeScript hay que actualizar este archivo a mano; `mypy` avisa
si el resto del plugin se desvía de estas formas.
"""
from typing import Literal, Optional, TypedDict, Union

PrinterStatus = Literal["offline", "idle", "printing", "paused", "error"]
PrinterCommandType = Literal["start", "pause", "resume", "cancel"]


class PrinterTemperatures(TypedDict):
    nozzle: Optional[float]
    bed: Optional[float]


class PrinterStateReport(TypedDict):
    status: PrinterStatus
    temperatures: PrinterTemperatures
    progress: Optional[float]
    currentFile: Optional[str]


class _PrinterCommandRequired(TypedDict):
    id: str
    printerId: str
    type: PrinterCommandType


class PrinterCommand(_PrinterCommandRequired, total=False):
    file: str


class PrinterReportResponse(TypedDict):
    command: Optional[PrinterCommand]


JsonValue = Union[dict, list, str, int, float, bool, None]
