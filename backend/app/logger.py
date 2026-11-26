import json
import logging
import datetime
from typing import Any, Dict, Optional
from app.pii import redact_dict, redact_pii


class StructuredPrivacyLogger:
    """
    Structured JSON logger that automatically redacts PII and secrets
    before emitting log records (DevSecOps requirement).
    """

    def __init__(self, name: str = "devsecops_support"):
        self._logger = logging.getLogger(name)
        if not self._logger.handlers:
            handler = logging.StreamHandler()
            handler.setFormatter(logging.Formatter("%(message)s"))
            self._logger.addHandler(handler)
            self._logger.setLevel(logging.INFO)

    def _emit(self, level: str, event: str, message: str, extra: Optional[Dict[str, Any]] = None):
        payload = {
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "level": level,
            "event": event,
            "message": redact_pii(message),
        }
        if extra:
            payload["context"] = redact_dict(extra)

        log_line = json.dumps(payload, default=str)
        if level == "ERROR":
            self._logger.error(log_line)
        elif level == "WARNING":
            self._logger.warning(log_line)
        else:
            self._logger.info(log_line)

    def info(self, event: str, message: str, extra: Optional[Dict[str, Any]] = None):
        self._emit("INFO", event, message, extra)

    def warning(self, event: str, message: str, extra: Optional[Dict[str, Any]] = None):
        self._emit("WARNING", event, message, extra)

    def error(self, event: str, message: str, extra: Optional[Dict[str, Any]] = None):
        self._emit("ERROR", event, message, extra)


security_logger = StructuredPrivacyLogger()
