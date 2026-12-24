"""Finding pairs among the socks that are still single."""
import numpy as np
from sqlalchemy.orm import Session

from app.models import RejectedPair, Sock, User

# Pairs that people confirmed score roughly 0.6 to 0.8, two random socks around 0.4.
# Above this, most suggestions are worth a look.
MIN_SIMILARITY = 0.65


def suggest_pairs(db: Session, user: User, limit: int) -> list[tuple[Sock, Sock, float]]:
    """The most alike pairs, best first. Every sock appears at most once."""
    socks = db.query(Sock).filter(Sock.owner_id == user.id, Sock.is_matched == False).order_by(Sock.id).all()
    if len(socks) < 2:
        return []

    vectors = np.stack([np.frombuffer(sock.embedding, dtype=np.float32) for sock in socks])
    vectors = vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-9)
    similarity = np.triu(vectors @ vectors.T, k=1)

    rows, columns = np.nonzero(similarity >= MIN_SIMILARITY)
    order = np.argsort(-similarity[rows, columns], kind="stable")
    rejected = {
        (pair.sock1_id, pair.sock2_id)
        for pair in db.query(RejectedPair).filter(RejectedPair.user_id == user.id)
    }

    pairs, used = [], set()
    for a, b in zip(rows[order], columns[order]):
        first, second = socks[a], socks[b]  # ordered by id, like the rejected pairs
        if first.id in used or second.id in used or (first.id, second.id) in rejected:
            continue
        used.update((first.id, second.id))
        pairs.append((first, second, float(similarity[a, b])))
        if len(pairs) == limit:
            break
    return pairs


def reject_pair(db: Session, user: User, sock_a: Sock, sock_b: Sock) -> None:
    """Remember that these don't belong together. The caller commits."""
    first, second = sorted((sock_a.id, sock_b.id))
    db.merge(RejectedPair(sock1_id=first, sock2_id=second, user_id=user.id))


def forget_rejection(db: Session, sock_a: Sock, sock_b: Sock) -> None:
    first, second = sorted((sock_a.id, sock_b.id))
    db.query(RejectedPair).filter(RejectedPair.sock1_id == first, RejectedPair.sock2_id == second).delete()
