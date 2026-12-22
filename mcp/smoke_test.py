# Run: uv run --with "mcp>=2" python mcp/smoke_test.py
# Smoke test: start the server over stdio like a real MCP client and call the tool.
import asyncio
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SERVER = StdioServerParameters(command="uv", args=["run", str(Path(__file__).parent / "server.py")])


async def main() -> None:
    async with stdio_client(SERVER) as (r, w), ClientSession(r, w) as s:
        await s.initialize()
        tools = (await s.list_tools()).tools
        assert [t.name for t in tools] == ["find_parking"], tools

        res = await s.call_tool("find_parking", {"near": "공덕", "parking_type": "free", "min_hours": 2, "limit": 3})
        assert not res.is_error and "네이버 지도" in res.content[0].text, res
        print(res.content[0].text[:600])

        for bad, message in [({}, "필요합니다"), ({"near": "공덕", "limit": -1}, "limit"), ({"near": "공덕", "parking_type": "x"}, "parking_type")]:
            res = await s.call_tool("find_parking", bad)
            assert res.is_error and message in res.content[0].text, (bad, res)
        print("OK")


asyncio.run(main())
