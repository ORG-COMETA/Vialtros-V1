# Modelo de datos

Los modelos Django describen cuentas, perfiles, rutas, seguimiento y actividad
de usuario. El diagrama resume las relaciones principales; el código y las
migraciones son la referencia exacta del esquema.

```mermaid
erDiagram
    USUARIO ||--o| CONDUCTOR : perfil
    USUARIO ||--o| PASAJERO : perfil
    CONDUCTOR o|--o{ RUTA : conduce
    RUTA }o--o{ PASAJERO : asigna
    RUTA ||--o{ SEGUIMIENTO : registra
    PASAJERO o|--o{ SEGUIMIENTO : aparece
    USUARIO ||--o{ NOTIFICACION : recibe
    RUTA o|--o{ NOTIFICACION : contextualiza
    RUTA ||--o{ CALIFICACION : recibe
    USUARIO ||--o{ TOKEN_RECUPERACION : solicita
```

## Entidades principales

| Entidad | Información que representa |
| --- | --- |
| Usuario | Cuenta, correo, contraseña cifrada por Django, rol y datos de contacto. |
| Conductor | Perfil y licencia asociados a una cuenta con rol de conductor. |
| Pasajero | Perfil y ubicación de recogida asociados a una cuenta `user`. |
| Ruta | Origen, destino, coordenadas, estado, conductor y pasajeros asignados. |
| Seguimiento | Posición, hora, estado y ruta; puede relacionarse con un pasajero. |
| Notificación | Mensaje para un usuario, opcionalmente ligado a una ruta. |
| Calificación | Valoración asociada a una ruta y cuenta. |
| Token de recuperación | Token de un solo uso para restablecer contraseña. |

Compose usa PostgreSQL 16. El volumen de la base es distinto en staging y
producción; no elimines volúmenes para resolver un problema de aplicación.
Para revisar cardinalidades, campos, claves y detalles de implementación,
consulta [docs/modelos.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/modelos.md).
