import os
import threading
import time
from typing import Dict, Optional, Tuple

from app.models import ValidationReport
from app.utils.logger import get_logger

logger = get_logger(__name__)

_DEFAULT_TTL_SECONDS = 3600


class SessionStore:
    """Thread-safe in-memory session store with TTL-based eviction.

    Maps session_id -> (ValidationReport, file_path, created_at).
    Background thread evicts entries older than SESSION_TTL_SECONDS.
    """

    def __init__(self) -> None:
        self._store: Dict[str, Tuple[ValidationReport, str, float]] = {}
        self._lock = threading.Lock()
        self._ttl_seconds: int = int(
            os.environ.get("SESSION_TTL_SECONDS", str(_DEFAULT_TTL_SECONDS))
        )
        self._start_eviction_thread()

    def _start_eviction_thread(self) -> None:
        """Starts a daemon thread that periodically evicts expired sessions."""
        thread = threading.Thread(target=self._eviction_loop, daemon=True)
        thread.start()
        logger.info(
            "Session eviction thread started",
            extra={"ttl_seconds": self._ttl_seconds},
        )

    def _eviction_loop(self) -> None:
        """Runs forever, sleeping half the TTL between eviction passes."""
        sleep_interval = max(1, self._ttl_seconds // 2)
        while True:
            time.sleep(sleep_interval)
            self._evict_expired()

    def _evict_expired(self) -> None:
        """Removes all sessions whose age exceeds SESSION_TTL_SECONDS."""
        now = time.monotonic()
        expired_keys = []
        with self._lock:
            for session_id, (_, _, created_at) in list(self._store.items()):
                if now - created_at >= self._ttl_seconds:
                    expired_keys.append(session_id)
            for key in expired_keys:
                del self._store[key]
        if expired_keys:
            logger.info(
                "Evicted expired sessions",
                extra={"count": len(expired_keys), "session_ids": expired_keys},
            )

    def save(self, session_id: str, report: ValidationReport, file_path: str) -> None:
        """Stores a ValidationReport and associated file path for the given session_id.

        Args:
            session_id: Unique identifier for the session (UUID4 string).
            report: The ValidationReport produced by the validator service.
            file_path: Absolute path to the annotated Excel file on disk.
        """
        with self._lock:
            self._store[session_id] = (report, file_path, time.monotonic())
        logger.info(
            "Session saved",
            extra={"session_id": session_id, "file_path": file_path},
        )

    def get(self, session_id: str) -> Optional[Tuple[ValidationReport, str]]:
        """Retrieves the ValidationReport and file path for the given session_id.

        Returns None if the session does not exist or has been evicted.

        Args:
            session_id: The session identifier to look up.

        Returns:
            A tuple of (ValidationReport, file_path) or None.
        """
        with self._lock:
            entry = self._store.get(session_id)
        if entry is None:
            logger.debug("Session not found", extra={"session_id": session_id})
            return None
        report, file_path, created_at = entry
        now = time.monotonic()
        if now - created_at >= self._ttl_seconds:
            self.delete(session_id)
            logger.info(
                "Session expired on access", extra={"session_id": session_id}
            )
            return None
        return report, file_path

    def delete(self, session_id: str) -> None:
        """Removes the session entry for the given session_id.

        No-op if the session does not exist.

        Args:
            session_id: The session identifier to remove.
        """
        with self._lock:
            removed = self._store.pop(session_id, None)
        if removed is not None:
            logger.info("Session deleted", extra={"session_id": session_id})
        else:
            logger.debug(
                "Session delete requested but not found",
                extra={"session_id": session_id},
            )


# Module-level singleton — import and use directly.
session_store = SessionStore()
