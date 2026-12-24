import os
from datetime import datetime, timedelta
from io import BytesIO

import jwt
import pytest
from PIL import Image

from app.config import DEFAULT_SECRET_KEY, Settings


def photo(fmt="JPEG", **save):
    out = BytesIO()
    Image.new("RGB", (64, 48), (200, 40, 40)).save(out, fmt, **save)
    return out.getvalue()


def upload(client, headers, data=None, name="sock.jpg", mime="image/jpeg"):
    return client.post("/singles/upload", headers=headers, files={"file": (name, data or photo(), mime)})


def test_production_refuses_the_public_secret():
    with pytest.raises(ValueError):
        Settings(environment="production", secret_key=DEFAULT_SECRET_KEY)
    with pytest.raises(ValueError):
        Settings(environment="production", secret_key="short")
    Settings(environment="production", secret_key="x" * 64)


def test_tokens_signed_elsewhere_are_refused(client, signup):
    signup("a@example.com")
    for payload in ({"sub": "a@example.com"}, {"sub": "1", "ver": 0, "scope": "access"}):
        payload["exp"] = datetime.now().timestamp() + 600
        for key, alg in (("another-key-another-key-another-key", "HS256"), (None, "none")):
            forged = jwt.encode(payload, key, algorithm=alg)
            assert client.get("/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_image_token_only_reads_images(client, signup):
    tokens, headers = signup("a@example.com")
    sock = upload(client, headers).json()["id"]
    image = tokens["image_token"]
    assert client.get(f"/singles/{sock}/image", params={"token": image}).status_code == 200
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {image}"}).status_code == 401
    assert client.get("/singles/list", headers={"Authorization": f"Bearer {image}"}).status_code == 401


def test_other_peoples_socks_do_not_exist(client, signup):
    _, alice = signup("alice@example.com")
    bob_tokens, bob = signup("bob@example.com")
    one, two = (upload(client, alice).json()["id"] for _ in range(2))
    own = upload(client, bob).json()["id"]
    assert client.get(f"/singles/{one}", headers=bob).status_code == 404
    assert client.get(f"/singles/{one}/image", params={"token": bob_tokens["image_token"]}).status_code == 404
    assert client.get(f"/singles/{one}/search", headers=bob).status_code == 404
    assert client.delete(f"/singles/{one}", headers=bob).status_code == 404
    assert client.post("/matches", headers=bob, json={"sock1_id": own, "sock2_id": one}).status_code == 404
    match = client.post("/matches", headers=alice, json={"sock1_id": one, "sock2_id": two}).json()["id"]
    assert client.get(f"/matches/{match}", headers=bob).status_code == 404
    assert client.delete(f"/matches/{match}", headers=bob).status_code == 404
    assert client.get("/matches", headers=bob).json() == []
    assert len(client.get("/matches", headers=alice).json()) == 1
    assert client.delete(f"/matches/{match}", headers=alice).status_code == 204


def test_uploads_must_be_images_and_lose_their_metadata(client, signup):
    tokens, headers = signup("a@example.com")
    page = b"<script>alert(1)</script>"
    assert upload(client, headers, page, "x.html", "image/jpeg").status_code == 400
    assert upload(client, headers, b"<svg onload='alert(1)'/>", "x.svg", "image/svg+xml").status_code == 400

    exif = Image.Exif()
    exif.get_ifd(0x8825)[1] = "N"
    exif[0x010E] = "secret place"
    sock = upload(client, headers, photo(exif=exif) + page, "x.html").json()
    assert sock["image_path"].endswith(".jpg") and "/" not in sock["image_path"]
    served = client.get(f"/singles/{sock['id']}/image", params={"token": tokens["image_token"], "quality": 100})
    assert served.headers["content-type"] == "image/jpeg"
    assert served.headers["cache-control"].startswith("private")
    assert "sandbox" in served.headers["content-security-policy"]
    assert b"script" not in served.content and b"secret place" not in served.content


def test_decompression_bomb_is_refused(client, signup):
    _, headers = signup("a@example.com")
    out = BytesIO()
    Image.new("1", (9000, 9000)).save(out, "PNG")
    assert upload(client, headers, out.getvalue(), "b.png", "image/png").status_code == 400


def test_refresh_tokens_rotate_and_logout_ends_them(client, signup):
    from app.database import SessionLocal
    from app.models import RefreshToken

    tokens, _ = signup("a@example.com")
    old = {"refresh_token": tokens["refresh_token"]}
    db = SessionLocal()
    assert db.query(RefreshToken).filter(RefreshToken.token == old["refresh_token"]).count() == 0  # hashed

    fresh = client.post("/auth/refresh", json=old).json()
    assert client.post("/auth/refresh", json=old).status_code == 200  # second tab, same moment

    db.query(RefreshToken).filter(RefreshToken.rotated_at.isnot(None)).update(
        {"rotated_at": datetime.utcnow() - timedelta(minutes=5)}
    )
    db.commit()
    assert client.post("/auth/refresh", json=old).status_code == 401
    # Reuse ends every session, access tokens included
    assert client.post("/auth/refresh", json={"refresh_token": fresh["refresh_token"]}).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {fresh['access_token']}"}).status_code == 401

    again = client.post("/auth/login", data={"username": "A@Example.com", "password": "correct horse"}).json()
    body = {"refresh_token": again["refresh_token"]}
    assert client.post("/auth/logout", json=body).status_code == 204
    assert client.post("/auth/refresh", json=body).status_code == 401


def test_google_sign_in_evicts_whoever_registered_the_address_first(client, signup, monkeypatch):
    from app.routers import auth

    _, squatter = signup("victim@example.com", "squatter password")
    claims = {"email": "victim@example.com", "email_verified": True}
    monkeypatch.setattr(auth.id_token, "verify_oauth2_token", lambda *a: claims)
    owner = client.post("/auth/google", json={"id_token": "x"}).json()
    assert client.get("/auth/me", headers=squatter).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {owner['access_token']}"}).status_code == 200
    login = {"username": "victim@example.com", "password": "squatter password"}
    assert client.post("/auth/login", data=login).status_code == 401

    claims.update(email="new@example.com")
    assert client.post("/auth/google", json={"id_token": "x"}).status_code == 200
    claims.update(email_verified=False)
    assert client.post("/auth/google", json={"id_token": "x"}).status_code == 400


def test_registration_rules(client, signup):
    signup("a@example.com")
    for email, password in (("A@example.com", "long enough"), ("b@example.com", "short"),
                            ("not-an-address", "long enough"), ("c@example.com", "x" * 200)):
        assert client.post("/auth/register", json={"email": email, "password": password}).status_code in (400, 422)


def test_small_cutout_belongs_to_its_owner_and_goes_with_the_sock(client, signup):
    from app.config import get_settings
    from app.routers.singles import background_removal

    alice_tokens, alice = signup("alice@example.com")
    bob_tokens, _ = signup("bob@example.com")
    sock = upload(client, alice).json()["id"]
    background_removal.submit(lambda: None).result()  # wait for the cut-out

    def small(tokens):
        return client.get(f"/singles/{sock}/image-no-bg", params={"token": tokens["image_token"], "thumbnail": True})

    assert small(alice_tokens).headers["content-type"] == "image/webp"
    assert small(bob_tokens).status_code == 404
    left = len(os.listdir(get_settings().upload_dir))
    client.delete(f"/singles/{sock}", headers=alice)
    assert left - len(os.listdir(get_settings().upload_dir)) == 3
