"""Cliente HTTP del backend 3dprinting (solo biblioteca estándar, sin dependencias)."""
import json
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional, cast

from .contract import PrinterReportResponse, PrinterStateReport

TOKEN_MARGIN_SECONDS = 60
TOKEN_LIFETIME_SECONDS = 3600


class BackendError(Exception):
    def __init__(self, message: str, status: Optional[int] = None) -> None:
        super().__init__(message)
        self.status = status


class BackendClient:
    """Obtiene un token de app con la API key y reporta el estado de una impresora."""

    def __init__(self, identity_url: str, printing_url: str, api_key: str, printer_id: str, timeout: float = 5.0) -> None:
        self._identity_url = identity_url.rstrip("/")
        self._printing_url = printing_url.rstrip("/")
        self._api_key = api_key
        self._printer_id = printer_id
        self._timeout = timeout
        self._token: Optional[str] = None
        self._token_expires_at = 0.0

    def _request(self, url: str, body: Dict[str, Any], headers: Dict[str, str]) -> Dict[str, Any]:
        data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(url, data=data, method="POST", headers={"Content-Type": "application/json", **headers})
        try:
            with urllib.request.urlopen(request, timeout=self._timeout) as response:
                return cast(Dict[str, Any], json.loads(response.read().decode("utf-8")))
        except urllib.error.HTTPError as error:
            error.close()
            raise BackendError(f"HTTP {error.code} en {url}", error.code) from error
        except (urllib.error.URLError, TimeoutError, ValueError) as error:
            raise BackendError(f"No se pudo contactar {url}: {error}") from error

    def _ensure_token(self) -> str:
        if self._token is not None and time.time() < self._token_expires_at:
            return self._token
        body = self._request(f"{self._identity_url}/auth/token", {"apiKey": self._api_key}, {})
        token = body.get("token")
        if not isinstance(token, str):
            raise BackendError("Respuesta de /auth/token sin token")
        self._token = token
        self._token_expires_at = time.time() + TOKEN_LIFETIME_SECONDS - TOKEN_MARGIN_SECONDS
        return token

    def report_state(self, report: PrinterStateReport) -> PrinterReportResponse:
        url = f"{self._printing_url}/printers/{self._printer_id}/state"
        try:
            body = self._request(url, cast(Dict[str, Any], report), {"Authorization": f"Bearer {self._ensure_token()}"})
        except BackendError as error:
            if error.status == 401:
                self._token = None  # token vencido o secreto rotado: se pide uno nuevo en el siguiente ciclo
            raise
        return cast(PrinterReportResponse, body)
