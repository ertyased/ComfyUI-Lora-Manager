import pytest
from aiohttp import web
from aiohttp.test_utils import make_mocked_request

from py.routes.nodes_page_routes import NodesPageRoutes


@pytest.mark.asyncio
async def test_nodes_page_renders_with_its_script_and_menu_entry():
    routes = NodesPageRoutes()
    routes.setup_routes(web.Application())

    response = await routes.handle_nodes_page(make_mocked_request("GET", "/nodes"))
    html = response.text

    assert 'data-page="nodes"' in html
    assert 'id="nodeLoras"' in html
    assert "loras_static/js/nodes.js" in html
    assert 'id="nodesNavItem"' in html
    assert "header.navigation.nodes" not in html
