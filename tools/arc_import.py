"""Read-only export of Arc spaces for the mod, plus a site-icon seed.

Writes ~/.vivarc/arc-import.js (the spaces, bundled into the mod by apply) and ~/.vivarc/icons.js. In Vivaldi, the
command bar's Import from Arc turns each space into an `Arc - <space>` folder with Favorites, Pinned (folder tree kept)
and Unpinned (today). Nothing in Arc's folders is modified.
"""
import base64
import colorsys
import glob
import json
import os
import re
import shutil
import sqlite3
import tempfile
from urllib.parse import urlsplit

MAX_ICON_BYTES = 12000


def _container(sidebar):
    for c in sidebar["sidebar"]["containers"]:
        if isinstance(c, dict) and "spaces" in c:
            return c
    raise ValueError("no spaces found in StorableSidebar.json")


def containers(new_container_ids):
    """{"pinned": id, "unpinned": id} for a space.

    Arc writes each container id after a marker such as {"pinned": {}} or {"unpinned": {...}}, in either order. With one
    marker, the other id takes the other role. Without markers, the ids are taken as pinned then unpinned.
    """
    ids = [x for x in new_container_ids if isinstance(x, str)]
    found = {}
    for marker, value in zip(new_container_ids, new_container_ids[1:]):
        if isinstance(marker, dict) and isinstance(value, str):
            for key in ("pinned", "unpinned"):
                if key in marker:
                    found.setdefault(key, value)
    if len(found) == 1:
        (key, value), = found.items()
        other = "unpinned" if key == "pinned" else "pinned"
        found[other] = next(i for i in ids if i != value)
    if found:
        return found
    return {"pinned": ids[0], "unpinned": ids[1]}


def seed(sidebar, routing=None):
    """The Arc spaces as {version, spaces: [{title, favorites, pinned, unpinned}]}, for the mod to turn into bookmarks.

    A node is {title, url} or {title, children}. Folders keep their tree; a split view becomes a folder of its links.
    Two spaces with one name stay apart ("Home", "Home (2)").
    """
    c = _container(sidebar)
    by_id = {i["id"]: i for i in c["items"] if isinstance(i, dict)}
    kind = lambda item: next(iter(item.get("data", {})), "?")

    def nodes(ids):
        out = []
        for item_id in ids:
            if item_id not in by_id:
                continue
            item = by_id[item_id]
            k = kind(item)
            if k == "tab":
                tab = item["data"]["tab"]
                if tab.get("savedURL"):
                    out.append({"title": item.get("title") or tab.get("savedTitle") or tab["savedURL"], "url": tab["savedURL"]})
            elif k == "list":
                out.append({"title": item.get("title") or "Untitled", "children": nodes(item.get("childrenIds", []))})
            elif k == "splitView":
                links = nodes(item.get("childrenIds", []))
                if links:
                    out.append({"title": "Split: " + " + ".join(n["title"] for n in links), "children": links})
            else:
                out += nodes(item.get("childrenIds", []))
        return out

    top = c.get("topAppsContainerIDs", [])
    # profile markers are strings or small dicts (e.g. {"default": true}), so compare with ==
    favorites = [(top[i], by_id[top[i + 1]]) for i in range(0, len(top) - 1, 2) if top[i + 1] in by_id]
    spaces, seen, title_of = [], {}, {}
    for space in (s for s in c["spaces"] if isinstance(s, dict)):
        ids = containers(space["newContainerIDs"])
        title = space.get("title") or "Space"
        seen[title] = seen.get(title, 0) + 1
        fav = next((node for profile, node in favorites if profile == space.get("profile")), None)
        spaces.append({
            "title": title if seen[title] == 1 else f"{title} ({seen[title]})",
            "favorites": nodes(fav.get("childrenIds", [])) if fav else [],
            "pinned": nodes(by_id[ids["pinned"]].get("childrenIds", [])),
            "unpinned": nodes(by_id[ids["unpinned"]].get("childrenIds", [])),
        })
        title_of[space.get("id")] = spaces[-1]["title"]
        theme = theme_of(space)
        if theme:
            spaces[-1]["theme"] = theme
    return {"version": 1, "spaces": spaces, "routes": routes_of(routing, title_of)}


def routes_of(routing, title_of):
    """Arc's Air Traffic Control rules as [{contains, space}], space being the seed title. Only rules made of a single
    "URL contains" condition that send to one of the imported spaces are kept: a rule with another condition (the app
    the link comes from...) would match more links here than in Arc, and "most recent space" has no equivalent."""
    out = []
    for rule in (routing.get("rules") if isinstance(routing, dict) else None) or []:
        try:
            space = title_of.get(rule["destination"]["space"]["_0"]["space"]["_0"])
            (component,) = rule["sourceComponents"]
            match = component["componentType"]["urlMatch"]
            text = match["_1"]
            contains = "contains" in match["_0"]
        except (KeyError, TypeError, ValueError):
            continue
        if space and contains and isinstance(text, str) and text.strip():
            out.append({"contains": text.strip(), "space": space})
    return out


def theme_of(space):
    """The space's Arc colour as a Vivarc theme {on, hue, sat, light, grain}, or None when it has none."""
    try:
        single = space["customInfo"]["windowTheme"]["background"]["single"]["_0"]
        blended = single["style"]["color"]["_0"]["blendedSingleColor"]["_0"]
        color = blended["color"]
        hue, light, sat = colorsys.rgb_to_hls(*(min(1.0, max(0.0, float(color[k]))) for k in ("red", "green", "blue")))
        noise = float(blended.get("modifiers", {}).get("noiseFactor", 0))
    except (AttributeError, KeyError, TypeError, ValueError):
        return None
    return {"on": True, "hue": round(hue * 360) % 360, "sat": round(sat * 100),
            "light": min(90, max(10, round(light * 100))), "grain": round(min(1.0, max(0.0, noise)) * 100)}


def urls_of(nodes):
    return [u for n in nodes for u in (urls_of(n["children"]) if "children" in n else [n["url"]])]


def origin(url):
    p = urlsplit(url)
    return f"{p.scheme}://{p.netloc}" if p.scheme and p.netloc else ""


def collect_icons(arc_user_data, wanted_origins):
    """Best PNG per origin from Arc's Favicons databases (opened as copies)."""
    best = {}
    tmp = tempfile.mkdtemp()
    try:
        for db_path in glob.glob(os.path.join(arc_user_data, "*", "Favicons")):
            copy = os.path.join(tmp, re.sub(r"\W", "_", db_path) + ".db")
            try:
                shutil.copy(db_path, copy)
            except OSError:  # Windows locks the file while Arc is open: skip its icons rather than fail
                continue
            db = sqlite3.connect(copy)
            try:
                rows = db.execute(
                    "select m.page_url, b.image_data, b.width from icon_mapping m "
                    "join favicon_bitmaps b on b.icon_id = m.icon_id where b.image_data is not null")
                for page_url, data, width in rows:
                    o = origin(page_url)
                    if o not in wanted_origins or not data or data[:4] != b"\x89PNG" or len(data) > MAX_ICON_BYTES:
                        continue
                    score = abs((width or 0) - 32) - (0 if page_url.rstrip("/") == o else 0.5)
                    if o not in best or score < best[o][0]:
                        best[o] = (score, data)
            except sqlite3.Error:
                continue
            finally:
                db.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return {o: "data:image/png;base64," + base64.b64encode(d).decode() for o, (_, d) in best.items()}


def run(arc_dir, home_dir):
    with open(os.path.join(arc_dir, "StorableSidebar.json"), encoding="utf8") as f:
        sidebar = json.load(f)
    routing_path = os.path.join(arc_dir, "StorableLinkRouting.json")
    routing = None
    if os.path.exists(routing_path):
        try:
            with open(routing_path, encoding="utf8") as f:
                routing = json.load(f)
        except (OSError, ValueError):  # link rules are optional: an unreadable file must not stop the spaces
            print("Arc's link rules could not be read, skipped.")
    data = seed(sidebar, routing)
    os.makedirs(home_dir, exist_ok=True)
    with open(os.path.join(home_dir, "arc-import.js"), "w", encoding="utf8") as f:
        f.write("window.__vmArcImport = " + json.dumps(data, separators=(",", ":")) + ";\n")
    all_urls = set()
    for space in data["spaces"]:
        urls = urls_of(space["favorites"] + space["pinned"] + space["unpinned"])
        all_urls.update(urls)
        print(f"{space['title']}: {len(urls)} links")
    icons = collect_icons(os.path.join(arc_dir, "User Data"), {origin(u) for u in all_urls} - {""})
    with open(os.path.join(home_dir, "icons.js"), "w", encoding="utf8") as f:
        f.write("window.__vmIcons = " + json.dumps(icons, separators=(",", ":")) + ";\n")
    print(f"{len(data['routes'])} link rules")
    print(f"{len(icons)} site icons saved. In each Vivaldi profile that should get these spaces,"
          " open the command bar and run Import from Arc.")
