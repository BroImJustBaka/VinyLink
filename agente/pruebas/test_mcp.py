"""El servidor MCP en /mcp: lista y ejecuta las herramientas públicas."""

import json

from conftest import simulado

CABECERAS = {"Accept": "application/json, text/event-stream", "X-Clave-Interna": ""}


def rpc(cliente, metodo, params=None):
    r = cliente.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": metodo, "params": params or {}}, headers=CABECERAS)
    assert r.status_code == 200, r.text
    return r.json()["result"]


def test_mcp_lista_solo_las_herramientas_publicas(cliente):
    nombres = {h["name"] for h in rpc(cliente, "tools/list")["tools"]}
    assert nombres == {"buscar_productos", "listar_categorias", "ver_producto", "tipo_de_cambio"}


def test_mcp_ejecuta_una_busqueda_sin_sesion(cliente):
    r = rpc(cliente, "tools/call", {"name": "buscar_productos", "arguments": {"texto": "audífonos"}})
    assert not r.get("isError")
    datos = json.loads(r["content"][0]["text"])
    assert datos["total"] == 2
    assert all(p["token"] is None for p in simulado.peticiones_tienda)


def test_mcp_no_deja_ver_pedidos(cliente):
    r = cliente.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "mis_pedidos", "arguments": {}}},
        headers=CABECERAS,
    )
    cuerpo = r.json()
    assert "error" in cuerpo or cuerpo["result"].get("isError")
    assert not any("misPedidos" in p["query"] for p in simulado.peticiones_tienda)
