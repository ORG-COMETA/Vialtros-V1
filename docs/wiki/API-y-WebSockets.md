# API y WebSockets

El backend expone REST bajo `/api/` y canales WebSocket bajo `/ws/`. Las
solicitudes protegidas usan JWT. Los permisos limitan tanto las operaciones
como los datos visibles según el rol y la asignación a rutas.

## Autenticación

```http
Authorization: Bearer <access-token>
```

| Método | Ruta | Uso |
| --- | --- | --- |
| `POST` | `/api/token/` | Iniciar sesión y obtener tokens. |
| `POST` | `/api/token/refresh/` | Renovar el token de acceso. |
| `POST` | `/api/auth/forgot-password/` | Solicitar recuperación de contraseña. |
| `POST` | `/api/auth/reset-password/` | Aplicar el token de recuperación. |

## Recursos principales

| Recurso | Ruta base | Acceso general |
| --- | --- | --- |
| Usuarios | `/api/users/` | Administración para `admin`; acciones personales protegidas. |
| Conductores | `/api/drivers/` | `admin`. |
| Pasajeros | `/api/passengers/` | `admin`. |
| Rutas | `/api/routes/` | `admin`; el conductor asignado puede completar su ruta. |
| Seguimiento | `/api/tracking/` | Usuario autenticado; respuestas filtradas por rol/ruta. |
| Notificaciones | `/api/notifications/` | Usuario autenticado; solo sus propias notificaciones. |
| Calificaciones | `/api/route-ratings/` | Usuario autenticado conforme a permisos del recurso. |

## WebSockets

| Ruta | Uso | Acceso |
| --- | --- | --- |
| `/ws/tracking/{route_id}/` | Actualizaciones de posición de una ruta. | Admin, conductor asignado o pasajero asociado. |
| `/ws/monitoring/` | Eventos de monitoreo global. | Administrador. |
| `/ws/notifications/` | Notificaciones en tiempo real. | Usuario autenticado. |

El cliente envía el JWT como subprotocolo `vialtros.jwt.<access-token>`, no
como parámetro de URL. No copies ese valor desde las herramientas del navegador:
contiene un token de acceso. En los sitios HTTPS, el frontend debe conectarse
por `wss://`.

Para payloads, métodos y detalles de permisos consulta
[docs/api.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/api.md).
