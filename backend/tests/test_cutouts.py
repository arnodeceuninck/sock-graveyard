from io import BytesIO

import numpy as np
import pytest
from PIL import Image, ImageDraw

from app.cutouts import is_usable, present, upright_angle
from test_security import upload


def drawing(angle=0, background=(0, 0, 0, 0)):
    """A sock with a straight cuff on top and a round toe, turned clockwise."""
    image = Image.new("RGBA", (600, 600), (150, 60, 60, 0))
    pen = ImageDraw.Draw(image)
    pen.rectangle((250, 120, 350, 420), fill=(150, 60, 60, 255))
    pen.ellipse((250, 370, 350, 470), fill=(150, 60, 60, 255))
    image = image.rotate(-angle, resample=Image.Resampling.BICUBIC)
    canvas = Image.new("RGBA", image.size, background)
    canvas.alpha_composite(image)
    return canvas


@pytest.mark.parametrize("angle", range(0, 360, 30))
def test_the_cuff_ends_up_on_top(angle):
    off = (upright_angle(drawing(angle)) - angle + 180) % 360 - 180
    assert abs(off) <= 3


def test_failed_cutouts_are_recognised():
    assert is_usable(drawing())
    speck = Image.new("RGBA", (600, 600))
    ImageDraw.Draw(speck).ellipse((300, 300, 340, 330), fill=(200, 100, 0, 255))
    assert not is_usable(speck)
    haze = drawing()
    haze.putalpha(haze.getchannel("A").point(lambda value: value // 3))
    assert not is_usable(haze)
    assert not is_usable(Image.new("RGBA", (600, 600)))


def test_specks_disappear():
    cutout = drawing()
    ImageDraw.Draw(cutout).rectangle((10, 10, 20, 20), fill=(0, 0, 0, 255))
    small = present(cutout, 0, 200)
    assert small.height == 200 and small.width < 80


def test_turning_and_finishing_old_socks(client, signup):
    from app.database import SessionLocal
    from app.models import Sock
    from app.routers.singles import background_removal, finish_unprocessed_socks

    tokens, headers = signup("a@example.com")
    _, stranger = signup("b@example.com")
    photo = BytesIO()
    drawing(90, (255, 255, 255, 255)).convert("RGB").save(photo, "PNG")
    blank = BytesIO()
    Image.new("RGB", (300, 300), "white").save(blank, "PNG")
    sock = upload(client, headers, photo.getvalue()).json()["id"]
    invisible = upload(client, headers, blank.getvalue()).json()["id"]
    wait = lambda: background_removal.submit(lambda: None).result()
    wait()

    get = lambda sock_id: client.get(f"/singles/{sock_id}", headers=headers).json()
    assert get(sock)["has_cutout"] and abs(get(sock)["cutout_angle"] - 90) <= 3
    assert get(invisible)["is_processing_complete"] and not get(invisible)["has_cutout"]

    # As if it was buried before the app looked at colours and directions
    db = SessionLocal()
    old = db.get(Sock, sock)
    old.color_palette = old.cutout_angle = None
    db.commit()
    assert not get(sock)["is_processing_complete"]
    finish_unprocessed_socks()
    wait()
    assert get(sock)["is_processing_complete"] and get(sock)["cutout_angle"] is not None

    def image(**extra):
        return client.get(f"/singles/{sock}/image-no-bg", params={"token": tokens["image_token"], "thumbnail": True}, **extra)

    first = image()
    size = Image.open(BytesIO(first.content)).size
    assert size[1] > size[0]
    assert image(headers={"If-None-Match": first.headers["etag"]}).status_code == 304
    assert client.post(f"/singles/{sock}/turn", headers=stranger).status_code == 404
    assert client.post(f"/singles/{invisible}/turn", headers=headers).status_code == 409
    client.post(f"/singles/{sock}/turn", headers=headers)
    turned = image(headers={"If-None-Match": first.headers["etag"]})
    assert turned.status_code == 200
    size = Image.open(BytesIO(turned.content)).size
    assert size[0] > size[1]
