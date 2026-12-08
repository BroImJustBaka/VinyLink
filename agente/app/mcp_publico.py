"""Servidor MCP (Model Context Protocol) de VinyLink, en /mcp.

Publica las herramientas de Vinny que solo leen datos públicos, para que otras
aplicaciones de IA (MCP Inspector, Claude, etc.) puedan listarlas y usarlas.
Las de pedidos (`mis_pedidos`, `ver_pedido`) NO se publican: necesitan la sesión
del cliente. El chat de Vinny sigue funcionando igual que antes.
"""

from typing import Any

from mcp.server import MCPServer
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette

from .agente import HERRAMIENTAS, Agente

# Mismas descripciones que usa Vinny: se escriben en un solo lugar (agente.py).
_DESCRIPCIONES = {h["name"]: h["description"] for h in HERRAMIENTAS}


def crear_mcp(agente: Agente) -> tuple[MCPServer, Starlette]:
    """Servidor MCP y su aplicación web. Se crea uno por arranque del servicio."""
    mcp = MCPServer(
        "vinylink",
        version="1.0.0",
        instructions="Catálogo de VinyLink (discos, audífonos e instrumentos). Precios en pesos mexicanos con IVA.",
    )

    async def ejecutar(nombre: str, entrada: dict[str, Any]) -> Any:
        # token=None: por MCP nunca hay sesión de cliente.
        return await agente._ejecutar(nombre, entrada, None, [])

    # El nombre de cada función es el nombre de la herramienta; sus parámetros y
    # tipos generan solos el esquema que ve el cliente MCP.
    @mcp.tool(description=_DESCRIPCIONES["buscar_productos"])
    async def buscar_productos(texto: str, categoria_id: str | None = None) -> dict[str, Any]:
        return await ejecutar("buscar_productos", {"texto": texto, "categoria_id": categoria_id})

    @mcp.tool(description=_DESCRIPCIONES["listar_categorias"])
    async def listar_categorias() -> list[dict[str, Any]]:
        return await ejecutar("listar_categorias", {})

    @mcp.tool(description=_DESCRIPCIONES["ver_producto"])
    async def ver_producto(producto_id: str) -> dict[str, Any]:
        return await ejecutar("ver_producto", {"producto_id": producto_id})

    @mcp.tool(description=_DESCRIPCIONES["tipo_de_cambio"])
    async def tipo_de_cambio() -> dict[str, Any]:
        return await ejecutar("tipo_de_cambio", {})

    app = mcp.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=True,  # sin sesiones en memoria: aguanta que Render duerma el servicio
        json_response=True,
        # La protección contra DNS rebinding solo acepta "localhost" y bloquearía
        # el dominio de Render. Aquí todo es público y de solo lectura.
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
    return mcp, app
