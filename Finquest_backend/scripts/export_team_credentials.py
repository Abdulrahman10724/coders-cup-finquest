"""Export every team's login ID and password from the admin panel to a PDF.

    python scripts/export_team_credentials.py --api https://YOUR-APP.vercel.app/api/v1

Reads the same team list the admin panel shows (GET /admin/teams), including the
stored passwords, and writes team_credentials.pdf:

  * a table of all teams: number, team name, login ID, password, status
  * with --cards: also one cut-out card per team (8 per A4 page) to hand out

No extra packages: the PDF is written directly. Needs SUPABASE_URL,
SUPABASE_PUBLISHABLE_KEY and ADMIN_EMAIL (env or .env.local) and asks for the admin
password, like the other team scripts. The PDF contains passwords: keep it private.
"""
from __future__ import annotations

import argparse
import getpass
import os
import re
import sys
from datetime import datetime
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from create_competition_teams import env, load_env_files, request, sign_in  # noqa: E402

PAGE_W, PAGE_H = 595.28, 841.89  # A4 in points
MARGIN = 40
MISSING = "(not stored - reset in admin panel)"


# ----------------------------------------------------------------------------- PDF
def _text(value: str) -> str:
    raw = str(value).encode("latin-1", "replace").decode("latin-1")
    return raw.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _width(value: str, size: float, mono: bool) -> float:
    # Helvetica averages ~0.5 em; Courier is exactly 0.6 em.
    return len(value) * size * (0.6 if mono else 0.52)


def _fit(value: str, size: float, mono: bool, max_width: float) -> str:
    value = str(value)
    while value and _width(value, size, mono) > max_width:
        value = value[:-4] + "..." if len(value) > 2 else value[:-1]
    return value


class Page:
    def __init__(self) -> None:
        self.ops: list[str] = []

    def text(self, x: float, y: float, value: str, *, size: float = 10, font: str = "F1") -> None:
        self.ops.append(f"BT /{font} {size} Tf {x:.2f} {y:.2f} Td ({_text(value)}) Tj ET")

    def line(self, x1: float, y1: float, x2: float, y2: float, *, width: float = 0.6, gray: float = 0.75) -> None:
        self.ops.append(f"{gray} G {width} w {x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S")

    def rect(self, x: float, y: float, w: float, h: float, *, fill: float | None = None, dash: bool = False) -> None:
        if fill is not None:
            self.ops.append(f"{fill} g {x:.2f} {y:.2f} {w:.2f} {h:.2f} re f 0 g")
        else:
            self.ops.append(("[4 3] 0 d " if dash else "") + f"0.55 G 0.8 w {x:.2f} {y:.2f} {w:.2f} {h:.2f} re S [] 0 d")


def write_pdf(pages: list[Page], path: Path) -> None:
    objects: list[bytes] = []
    fonts = {"F1": "Helvetica", "F2": "Helvetica-Bold", "F3": "Courier-Bold"}
    # 1 catalog, 2 pages, 3..5 fonts, then (page, content) pairs
    first_page = 3 + len(fonts)
    kids = " ".join(f"{first_page + 2 * i} 0 R" for i in range(len(pages)))
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>".encode())
    for base in fonts.values():
        objects.append(f"<< /Type /Font /Subtype /Type1 /BaseFont /{base} /Encoding /WinAnsiEncoding >>".encode())
    font_refs = " ".join(f"/{name} {3 + i} 0 R" for i, name in enumerate(fonts))
    for i, page in enumerate(pages):
        content_id = first_page + 2 * i + 1
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
            f"/Resources << /Font << {font_refs} >> >> /Contents {content_id} 0 R >>".encode()
        )
        stream = "\n".join(page.ops).encode("latin-1", "replace")
        objects.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{offset:010d} 00000 n \n" for offset in offsets).encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    path.write_bytes(bytes(out))


# ----------------------------------------------------------------------------- layouts
COLUMNS = [("#", 28, False), ("Team", 190, False), ("Login ID", 130, True), ("Password", 115, True), ("Status", 52, False)]


def table_pages(teams: list[dict], title: str, login_url: str) -> list[Page]:
    pages: list[Page] = []
    row_h = 19
    stamp = datetime.now().strftime("%d %b %Y, %H:%M")
    index = 0
    while index < len(teams) or not pages:
        page = Page()
        y = PAGE_H - MARGIN - 10
        page.text(MARGIN, y, title, size=16, font="F2")
        y -= 18
        page.text(MARGIN, y, f"{len(teams)} teams  ·  generated {stamp}  ·  CONFIDENTIAL: contains passwords", size=8.5)
        if login_url:
            y -= 12
            page.text(MARGIN, y, f"Log in at {login_url} with the Login ID and Password below.", size=8.5)
        y -= 22
        page.rect(MARGIN, y - 5, PAGE_W - 2 * MARGIN, row_h, fill=0.9)
        x = MARGIN + 6
        for name, width, _mono in COLUMNS:
            page.text(x, y, name, size=9, font="F2")
            x += width
        y -= row_h
        while index < len(teams) and y > MARGIN + 20:
            team = teams[index]
            values = [str(index + 1), team["name"], team["login_id"], team["password"] or MISSING, team["status"]]
            x = MARGIN + 6
            for (name, width, mono), value in zip(COLUMNS, values):
                missing = name == "Password" and not team["password"]
                font, size = ("F3", 10) if mono and not missing else ("F1", 9 if not missing else 7)
                page.text(x, y, _fit(value, size, mono and not missing, width - 8), size=size, font=font)
                x += width
            page.line(MARGIN, y - 6, PAGE_W - MARGIN, y - 6)
            y -= row_h
            index += 1
        pages.append(page)
    total = len(pages)
    for number, page in enumerate(pages, start=1):
        page.text(PAGE_W - MARGIN - 60, MARGIN - 18, f"Page {number} / {total}", size=8)
    return pages


def card_pages(teams: list[dict], title: str, login_url: str) -> list[Page]:
    pages: list[Page] = []
    cols, rows = 2, 4
    card_w = (PAGE_W - 2 * MARGIN) / cols
    card_h = (PAGE_H - 2 * MARGIN) / rows
    for start in range(0, len(teams), cols * rows):
        page = Page()
        for slot, team in enumerate(teams[start:start + cols * rows]):
            col, row = slot % cols, slot // cols
            x = MARGIN + col * card_w
            y = PAGE_H - MARGIN - (row + 1) * card_h
            page.rect(x + 6, y + 6, card_w - 12, card_h - 12, dash=True)
            left = x + 22
            top = y + card_h - 34
            page.text(left, top, title, size=9)
            page.text(left, top - 24, _fit(team["name"], 15, False, card_w - 48), size=15, font="F2")
            page.text(left, top - 56, "LOGIN ID", size=7.5)
            page.text(left, top - 74, _fit(team["login_id"], 14, True, card_w - 48), size=14, font="F3")
            page.text(left, top - 100, "PASSWORD", size=7.5)
            password = team["password"] or MISSING
            mono = bool(team["password"])
            page.text(left, top - 118, _fit(password, 14 if mono else 9, mono, card_w - 48), size=14 if mono else 9,
                      font="F3" if mono else "F1")
            if login_url:
                page.text(left, y + 22, _fit(login_url, 7.5, False, card_w - 48), size=7.5)
        pages.append(page)
    return pages


# ----------------------------------------------------------------------------- main
def natural_key(team: dict):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", team["login_id"] or team["name"])]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", required=True, help="API base, e.g. https://YOUR-APP.vercel.app/api/v1")
    parser.add_argument("--out", default="team_credentials.pdf")
    parser.add_argument("--cards", action="store_true", help="Also add one cut-out card per team.")
    parser.add_argument("--only", default="", help="Only login IDs starting with this, e.g. test-team-")
    parser.add_argument("--title", default="FinQuest · Team Credentials")
    parser.add_argument("--login-url", default="", help="Shown on the PDF, e.g. https://YOUR-APP.vercel.app/login")
    args = parser.parse_args()

    load_env_files()
    api = args.api.rstrip("/")
    supabase_url = env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")
    key = env("SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
    admin_email = env("ADMIN_EMAIL")
    admin_password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass(f"Password for {admin_email}: ")
    token = sign_in(supabase_url, key, admin_email, admin_password)
    if not token:
        sys.exit("Admin sign-in failed: check ADMIN_EMAIL and the password.")

    teams: list[dict] = []
    with httpx.Client(headers={"Authorization": f"Bearer {token}"}, timeout=60) as client:
        offset = 0
        while True:
            response = request(client, "GET", f"{api}/admin/teams", params={"limit": 500, "offset": offset})
            if response.status_code != 200:
                sys.exit(f"Could not list teams ({response.status_code}): {response.text[:300]}")
            page = response.json()
            for team in page:
                login_id = str(team.get("login_id") or "")
                if not login_id or (args.only and not login_id.startswith(args.only)):
                    continue
                teams.append({
                    "name": str(team.get("name") or ""),
                    "login_id": login_id,
                    "password": str(team.get("team_password") or ""),
                    "status": str(team.get("status") or ""),
                })
            if len(page) < 500:
                break
            offset += 500

    teams.sort(key=natural_key)
    if not teams:
        sys.exit("No teams with a login ID found.")
    pages = table_pages(teams, args.title, args.login_url)
    if args.cards:
        pages += card_pages(teams, args.title, args.login_url)
    out = Path(args.out)
    write_pdf(pages, out)
    missing = sum(1 for team in teams if not team["password"])
    print(f"Wrote {out.resolve()} — {len(teams)} teams, {len(pages)} page(s).")
    if missing:
        print(f"{missing} team(s) have no stored password: reset them in the admin panel "
              f"(or with set_team_passwords.py) and export again.")
    print("The PDF contains passwords: keep it private.")


if __name__ == "__main__":
    main()
