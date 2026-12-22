# /// script
# requires-python = ">=3.10"
# dependencies = ["mcp>=2"]
# ///
"""MCP server: exposes the skill's search script (skills/starbucks-parking/scripts/find.py) as a tool.

Run:      uv run mcp/server.py            (stdio)
Register: claude mcp add starbucks-parking -- uv run /abs/path/mcp/server.py
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "skills" / "starbucks-parking" / "scripts"))
from find import search  # noqa: E402

mcp = MCPServer("starbucks-parking")


@mcp.tool()
def find_parking(
    near: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    name: str | None = None,
    parking_type: Literal["any", "free", "free-only", "all"] = "any",
    min_hours: float | None = None,
    radius_km: float = 2.0,
    limit: int = 10,
    stay_hours: float | None = None,
) -> str:
    """Find Starbucks Korea stores with parking.

    Give one of: `near` (store name fragment, station, dong or gu, e.g. 공덕, 공덕역, 성수동, 서울 중구),
    `lat`+`lng`, or `name` (one store's parking note).
    parking_type: any = parking exists, free = free or free with purchase, free-only = free without conditions.
    min_hours: free parking for at least this many hours.
    stay_hours: how long the user will park. Adds the estimated fee and sorts by it, cheapest first.
    The fee assumes every free-parking condition in the note is met (e.g. spending 40,000 won); say so in the answer.
    Returns each store's parking type, original parking note and a Naver Map link.
    """
    try:
        return search(near, lat, lng, name, parking_type, min_hours, radius_km, limit, stay_hours)[0]
    except ValueError as e:
        raise ToolError(str(e)) from e


if __name__ == "__main__":
    mcp.run()
