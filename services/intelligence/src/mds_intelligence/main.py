from datetime import UTC, datetime

from fastapi import FastAPI

from . import __version__
from .settings import Settings

settings = Settings()

app = FastAPI(
    title="Mandir Darshan Seva Intelligence",
    version=__version__,
    description="Batch forecasting and simulation worker. Not called on user requests (ADR-018).",
)


@app.get("/health/live")
def live() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "mds-intelligence",
        "version": __version__,
        "time": datetime.now(UTC).isoformat(),
    }
