# Casos de uso

Los siguientes flujos reflejan los permisos y acciones documentados en el
backend actual. Las asociaciones muestran quién participa; el backend también
comprueba que la ruta corresponda al conductor o pasajero cuando aplica.

```mermaid
flowchart LR
    Admin[Administrador] --> A[Administrar cuentas y perfiles]
    Admin --> B[Crear rutas y asignaciones]
    Admin --> C[Monitorear operación]
    Driver[Conductor] --> D[Consultar rutas asignadas]
    Driver --> E[Reportar ubicación]
    Driver --> F[Actualizar recogidas]
    Passenger[Usuario / pasajero] --> G[Consultar ruta y conductor]
    Passenger --> H[Consultar notificaciones]
    GPS[Dispositivo GPS autorizado] --> E
```

## Flujos principales

| Flujo | Actor | Resultado o restricción |
| --- | --- | --- |
| Iniciar sesión | Los tres roles | `POST /api/token/` devuelve tokens JWT si las credenciales son válidas. |
| Administrar cuentas y perfiles | Administrador | Gestiona usuarios, conductores y pasajeros. |
| Crear o asignar una ruta | Administrador | Crea la ruta y asigna o retira personas mediante acciones de la API. |
| Monitorear rutas | Administrador | Consulta el resumen global; el WebSocket global también exige `admin`. |
| Consultar rutas asignadas | Conductor | Ve los recorridos relacionados con su cuenta. |
| Reportar ubicación | Conductor o dispositivo autorizado | La API valida el rol, la asignación o el token de ingesta configurado. |
| Actualizar recogida | Conductor | Usa los estados `picked`, `not_picked` o `dropped_off` en sus rutas. |
| Consultar ruta y conductor | Usuario con perfil de pasajero | Solo accede a información permitida para su perfil. |
| Recibir notificaciones | Usuario autenticado | Consulta y marca sus notificaciones; también puede recibir eventos WebSocket. |

## Recuperación de contraseña

El flujo público permite solicitar un enlace de restablecimiento. Para enviar
correo real, el entorno requiere configuración SMTP. No compartas tokens de
restablecimiento ni uses cuentas de producción para pruebas.

La descripción completa, incluido el comportamiento de calificaciones, está en
[docs/casos-de-uso.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/casos-de-uso.md).
