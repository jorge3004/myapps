import threading
from typing import Optional

import octoprint.plugin

from .client import BackendClient
from .printer_port import OctoPrintPort
from .reporter import Reporter


class MyApps3DPlugin(octoprint.plugin.StartupPlugin, octoprint.plugin.ShutdownPlugin, octoprint.plugin.SettingsPlugin):
    _reporter: Optional[Reporter] = None

    def get_settings_defaults(self):
        return {
            "identity_url": "http://localhost:4000/api",
            "printing_url": "http://localhost:4100/api",
            "api_key": "",
            "printer_id": "",
        }

    def on_after_startup(self):
        api_key = self._settings.get(["api_key"])
        printer_id = self._settings.get(["printer_id"])
        if not api_key or not printer_id:
            self._logger.warning("MyApps3D: faltan api_key o printer_id en los ajustes; no se reportará estado")
            return
        client = BackendClient(self._settings.get(["identity_url"]), self._settings.get(["printing_url"]), api_key, printer_id)
        self._reporter = Reporter(client, OctoPrintPort(self._printer), self._logger)
        threading.Thread(target=self._reporter.run, name="myapps3d-reporter", daemon=True).start()
        self._logger.info("MyApps3D: reportando la impresora %s", printer_id)

    def on_shutdown(self):
        if self._reporter is not None:
            self._reporter.stop()


__plugin_name__ = "MyApps3D"
__plugin_pythoncompat__ = ">=3.7,<4"
__plugin_implementation__ = MyApps3DPlugin()
