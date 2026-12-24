import numpy as np

from test_security import upload


def buried(client, headers, *directions):
    """Upload one sock per direction (in degrees) and give it a matching embedding."""
    from app.database import SessionLocal
    from app.models import Sock

    ids = [upload(client, headers).json()["id"] for _ in directions]
    db = SessionLocal()
    for sock_id, degrees in zip(ids, directions):
        angle = np.radians(degrees)
        db.get(Sock, sock_id).embedding = np.array([np.cos(angle), np.sin(angle)], dtype=np.float32).tobytes()
    db.commit()
    return ids


def suggested(client, headers):
    pairs = client.get("/matches/suggestions", headers=headers).json()
    return [(p["sock1"]["id"], p["sock2"]["id"]) for p in pairs]


def test_best_pairs_come_first_and_each_sock_once(client, signup):
    _, headers = signup("a@example.com")
    assert suggested(client, headers) == []
    a, b, c, d, lonely = buried(client, headers, 0, 5, 12, 20, 170)
    assert suggested(client, headers) == [(a, b), (c, d)]


def test_rejected_pairs_stay_away(client, signup):
    _, headers = signup("a@example.com")
    _, stranger = signup("b@example.com")
    a, b, c = buried(client, headers, 0, 5, 30)
    pair = {"sock1_id": b, "sock2_id": a}
    assert client.post("/matches/suggestions/reject", headers=stranger, json=pair).status_code == 404
    assert suggested(client, stranger) == []
    for _ in range(2):  # saying it twice is fine
        assert client.post("/matches/suggestions/reject", headers=headers, json=pair).status_code == 204
    assert suggested(client, headers) == [(b, c)]

    # Separating a pair counts as a rejection too
    match = client.post("/matches", headers=headers, json={"sock1_id": b, "sock2_id": c}).json()["id"]
    assert suggested(client, headers) == []
    client.delete(f"/matches/{match}", headers=headers, params={"decouple": True})
    assert suggested(client, headers) == [(a, c)]
    assert client.delete(f"/singles/{a}", headers=headers).status_code == 204
    assert suggested(client, headers) == []
