import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def plan(client):
    parts = client.get("/api/mass-parts").json()
    song = client.post(
        "/api/songs",
        json={
            "title": "Hymn",
            "category": "Entrance",
            "verses": [
                {"order_index": 0, "label": "Verse 1", "content": "one"},
                {"order_index": 1, "label": "Verse 2", "content": "two"},
            ],
        },
    ).json()
    gallery = client.post(
        "/api/gallery",
        json={
            "title": "Media",
            "category": "Entrance",
            "autoslide_seconds": 5,
            "video_loop": False,
            "images": [
                {"order_index": 0, "url": "/uploads/a.mp4", "media_type": "video", "fit": "cover"},
                {"order_index": 1, "url": "/uploads/b.png", "media_type": "image", "fit": "contain"},
            ],
        },
    ).json()
    plan = client.post("/api/mass-plans", json={"date": "2026-12-06", "label": "Test"}).json()
    items = [
        client.post(f"/api/mass-plans/{plan['id']}/items", json=body).json()
        for body in [
            {"mass_part_id": parts[0]["id"], "order_index": 0, "content_type": "song", "song_id": song["id"]},
            {"mass_part_id": parts[1]["id"], "order_index": 1, "content_type": "blank"},
            {"mass_part_id": parts[2]["id"], "order_index": 2, "content_type": "text", "text_content": "A.\n\nB."},
            {"mass_part_id": parts[3]["id"], "order_index": 3, "content_type": "gallery", "gallery_item_id": gallery["id"]},
        ]
    ]
    return {"plan": plan, "items": items}


def go(client, plan, item, verse=0):
    return client.post(
        "/api/live/go-live", json={"mass_plan_id": plan["plan"]["id"], "item_id": item["id"], "verse_index": verse}
    ).json()


def test_next_flows_across_parts(client, plan):
    song, blank, text, _ = plan["items"]
    state = go(client, plan, song, 1)
    assert state["slide"]["text"] == "two"
    state = client.post("/api/live/next-verse").json()
    assert state["item_id"] == blank["id"]  # past the last verse -> next part
    state = client.post("/api/live/next-verse").json()
    assert state["item_id"] == text["id"] and state["slide"]["text"] == "A."
    state = client.post("/api/live/prev-verse").json()
    assert state["item_id"] == blank["id"]
    state = client.post("/api/live/prev-verse").json()
    # Back into the previous part lands on its *last* slide.
    assert state["item_id"] == song["id"] and state["verse_index"] == 1


def test_stays_put_at_start_of_mass(client, plan):
    song = plan["items"][0]
    go(client, plan, song, 0)
    state = client.post("/api/live/prev-verse").json()
    assert state["item_id"] == song["id"] and state["verse_index"] == 0


def test_blank_modes_keep_slide_info(client, plan):
    go(client, plan, plan["items"][0])
    state = client.post("/api/live/blank", json={"blank": True, "mode": "clear"}).json()
    assert state["is_blank"] and state["blank_mode"] == "clear"
    assert state["slide"]["text"] == "one"  # still known while blanked
    state = client.post("/api/live/blank", json={"blank": False}).json()
    assert not state["is_blank"]


def test_media_ended_advances_only_current_video(client, plan):
    gallery_item = plan["items"][3]
    state = go(client, plan, gallery_item, 0)
    assert state["slide"]["media_type"] == "video" and state["slide"]["media_fit"] == "cover"
    stale = client.post("/api/live/media-ended", json={"item_id": gallery_item["id"], "verse_index": 1}).json()
    assert stale["verse_index"] == 0  # report for a slide that isn't live is ignored
    state = client.post("/api/live/media-ended", json={"item_id": gallery_item["id"], "verse_index": 0}).json()
    assert state["verse_index"] == 1


def test_media_controls(client, plan):
    go(client, plan, plan["items"][3])
    assert client.post("/api/live/media", json={"action": "pause"}).json()["media_paused"] is True
    restarted = client.post("/api/live/media", json={"action": "restart"}).json()
    assert restarted["media_paused"] is False and restarted["media_restart_token"] >= 1
    # Moving to another slide always resumes playback.
    client.post("/api/live/media", json={"action": "pause"})
    assert client.post("/api/live/next-verse").json()["media_paused"] is False


def test_editing_live_song_republishes(client, plan):
    song_item = plan["items"][0]
    go(client, plan, song_item)
    with client.websocket_connect("/ws/display") as ws:
        ws.receive_json()  # initial live_state
        ws.receive_json()  # settings
        client.put(
            f"/api/songs/{song_item['song_id']}",
            json={
                "title": "Hymn",
                "category": "Entrance",
                "verses": [{"order_index": 0, "label": "Verse 1", "content": "fixed typo"}],
            },
        )
        assert ws.receive_json()["type"] == "content_changed"
        message = ws.receive_json()
        assert message["type"] == "live_state"
        assert message["payload"]["slide"]["text"] == "fixed typo"


def test_duplicate_keeps_media_and_notes(client, plan):
    gallery_item = plan["items"][3]
    client.put(
        f"/api/mass-plans/{plan['plan']['id']}/items/{gallery_item['id']}", json={"notes": "dim lights"}
    )
    copy = client.post(f"/api/mass-plans/{plan['plan']['id']}/duplicate", json={"date": "2026-12-13"}).json()
    copied = [i for i in copy["items"] if i["content_type"] == "gallery"][0]
    assert copied["gallery_item_id"] == gallery_item["gallery_item_id"]
    assert copied["notes"] == "dim lights"


def test_plan_slides_endpoint(client, plan):
    slides = client.get(f"/api/mass-plans/{plan['plan']['id']}/slides").json()
    by_item = {int(k): v for k, v in slides.items()}
    assert len(by_item[plan["items"][2]["id"]]) == 2  # "A.\n\nB." -> two slides
    assert by_item[plan["items"][1]["id"]] == []  # blank part


def test_upload_streams_any_size_and_rejects_unknown(client):
    big = b"\0" * (20 * 1024 * 1024)  # over the old 15 MB cap
    r = client.post("/api/uploads", files={"file": ("clip.mp4", big, "video/mp4")})
    assert r.status_code == 200 and r.json()["media_type"] == "video" and r.json()["size_bytes"] == len(big)
    assert client.post("/api/uploads", files={"file": ("x.exe", b"MZ", "application/octet-stream")}).status_code == 400


def test_chorus_button_returns_to_next_stanza(client):
    parts = client.get("/api/mass-parts").json()
    song = client.post(
        "/api/songs",
        json={
            "title": "Refrain hymn",
            "category": "Entrance",
            "verses": [
                {"order_index": 0, "label": "Chorus", "content": "chorus", "kind": "chorus"},
                {"order_index": 1, "label": "Verse 1", "content": "v1"},
                {"order_index": 2, "label": "Verse 2", "content": "v2"},
                {"order_index": 3, "label": "Verse 3", "content": "v3"},
            ],
        },
    ).json()
    plan = client.post("/api/mass-plans", json={"date": "2026-12-20"}).json()
    item = client.post(
        f"/api/mass-plans/{plan['id']}/items",
        json={"mass_part_id": parts[0]["id"], "order_index": 0, "content_type": "song", "song_id": song["id"]},
    ).json()
    client.post("/api/live/go-live", json={"mass_plan_id": plan["id"], "item_id": item["id"], "verse_index": 1})

    state = client.post("/api/live/chorus").json()
    assert state["slide"]["text"] == "chorus" and state["slide"]["kind"] == "chorus"
    assert state["return_index"] == 1
    state = client.post("/api/live/next-verse").json()
    assert state["slide"]["text"] == "v2" and state["return_index"] is None

    # Back from the chorus returns to the stanza it interrupted.
    client.post("/api/live/chorus")
    state = client.post("/api/live/prev-verse").json()
    assert state["slide"]["text"] == "v2"

    # Chorus after the last verse, then Next: the song is done, so it moves on
    # to the next part — here the plan has none, so it stays put.
    client.post("/api/live/go-live", json={"mass_plan_id": plan["id"], "item_id": item["id"], "verse_index": 3})
    client.post("/api/live/chorus")
    state = client.post("/api/live/next-verse").json()
    assert state["item_id"] == item["id"] and state["slide"]["kind"] == "chorus"

    # A part with no chorus says so.
    blank = client.post(
        f"/api/mass-plans/{plan['id']}/items",
        json={"mass_part_id": parts[1]["id"], "order_index": 1, "content_type": "blank"},
    ).json()
    client.post("/api/live/go-live", json={"mass_plan_id": plan["id"], "item_id": blank["id"]})
    assert client.post("/api/live/chorus").status_code == 400
