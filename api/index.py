"""Vercel serverless entrypoint exporting the FastAPI ASGI app."""

from backend.app import app

__all__ = ["app"]
