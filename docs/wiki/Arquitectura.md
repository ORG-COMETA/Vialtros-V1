# Arquitectura

Vialtros usa una arquitectura cliente-servidor. React consume la API Django por
HTTP y abre WebSockets para actualizaciones en tiempo real; el backend accede a
PostgreSQL y aplica autenticación, permisos y reglas de dominio.

```mermaid
flowchart LR
    Browser[Navegador] -->|descarga SPA| Frontend[React 19]
    Browser -->|REST /api · JWT| Backend[Django REST Framework]
    Browser <-->|/ws · JWT| Backend
    Backend -->|ORM · db:5432| DB[(PostgreSQL 16)]
    DB --- Volume[(Volumen PostgreSQL)]
    Frontend -.->|Maps / Routes opcionales| Maps[Servicios de mapas]
```

## Componentes

| Componente | Responsabilidad |
| --- | --- |
| `frontend/` | SPA React, navegación, formularios, mapas y clientes REST/WebSocket. |
| `backend/core/` | Configuración Django, rutas HTTP, ASGI, CORS y selección de base de datos. |
| `backend/users/` | Usuarios, perfiles, permisos, rutas, notificaciones y operaciones de dominio. |
| `backend/tracking/` | Consumers y enrutamiento WebSocket del seguimiento. |
| `db` | PostgreSQL 16 en Compose; conserva datos en el volumen del entorno. |

## Comunicación

1. El navegador descarga la SPA desde el frontend.
2. El frontend obtiene JWT mediante `/api/token/`.
3. Las solicitudes REST envían `Authorization: Bearer <access-token>`.
4. Para WebSocket, el frontend entrega el JWT como subprotocolo
   `vialtros.jwt.<access-token>`; el backend valida el token y el alcance del
   usuario.
5. Django lee o actualiza datos autorizados en PostgreSQL y emite eventos a
   los clientes conectados.

El backend usa PostgreSQL en Compose. En ejecución manual sin variables `DB_*`
puede usar SQLite. Redis es opcional y no inicia en el Compose predeterminado;
sin `REDIS_URL`, Channels usa la capa en memoria, adecuada para desarrollo de
una sola instancia.

Para el diagrama de despliegue local, estructura completa y límites consulta
[docs/arquitectura.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/arquitectura.md).
