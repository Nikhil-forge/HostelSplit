"""Entry point: uvicorn app.main:app. Importing this fails if the configuration is unsafe."""

from app.config import load_settings
from app.factory import create_app

app = create_app(load_settings())
