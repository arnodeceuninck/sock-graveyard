"""Runs the API on SQLite, with the two heavy ML dependencies replaced by stand-ins."""
import os
import sys
import tempfile
import types

import numpy as np
import pytest
from PIL import Image

tmp = tempfile.mkdtemp()
os.environ.update(DATABASE_URL=f"sqlite:///{tmp}/test.db", UPLOAD_DIR=f"{tmp}/uploads", ENABLE_TRACING="false")

def cut_out(image):
    """Everything that is not white"""
    pixels = np.array(image.convert("RGBA"))
    pixels[..., 3] = np.where(pixels[..., :3].min(axis=-1) < 200, 255, 0)
    return Image.fromarray(pixels)


sys.modules["rembg"] = types.SimpleNamespace(
    new_session=lambda name: name, remove=lambda image, session: cut_out(image)
)


class FakeEmbeddingService:
    def create_embedding(self, image_file):
        return np.ones(4, dtype=np.float32).tobytes()

    @staticmethod
    def embedding_from_bytes(data):
        return np.frombuffer(data, dtype=np.float32)

    @staticmethod
    def calculate_similarity(a, b):
        return 1.0


sys.modules["app.embedding"] = types.SimpleNamespace(
    EmbeddingService=FakeEmbeddingService, get_embedding_service=lambda: FakeEmbeddingService()
)


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.database import Base, engine
    from app.main import app

    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    return TestClient(app)


@pytest.fixture
def signup(client):
    def _signup(email, password="correct horse"):
        assert client.post("/auth/register", json={"email": email, "password": password}).status_code == 201
        tokens = client.post("/auth/login", data={"username": email, "password": password}).json()
        return tokens, {"Authorization": f"Bearer {tokens['access_token']}"}

    return _signup
