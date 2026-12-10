# Proyecto y alcance

Vialtros es una aplicación web para coordinar rutas de transporte y consultar
información de conductores, pasajeros y recorridos. El sistema controla el
acceso por roles y comunica cambios de operación mediante REST y WebSockets.

## Problema que aborda

La operación de transporte necesita mantener alineados los datos de rutas,
personas asignadas y ubicación reportada durante el recorrido. Vialtros reúne
esas tareas en una aplicación común y limita la información que cada cuenta
puede consultar o modificar.

## Funcionalidades implementadas

- Administración de usuarios, perfiles de conductor y pasajero, y rutas.
- Asignación de conductores y pasajeros a rutas.
- Consulta de rutas asignadas y actualización de estados de recogida.
- Ingesta y consulta de posiciones GPS según permisos.
- Notificaciones, actividad e información de monitoreo.
- Inicio de sesión JWT y recuperación de contraseña cuando el correo está
  configurado.

Consulta [Casos de uso](Casos-de-uso) para las restricciones por rol y
[API y WebSockets](API-y-WebSockets) para las rutas técnicas.

## Roles de la aplicación

| Rol | Uso principal |
| --- | --- |
| `admin` | Administra cuentas, perfiles, rutas y asignaciones; consulta monitoreo global. |
| `driver` | Consulta sus rutas, reporta ubicación, actualiza recogidas y puede completar una ruta asignada. |
| `user` | Cuenta asociada al perfil de pasajero; consulta información y rutas propias y recibe notificaciones. |

El perfil `Passenger` no es un cuarto rol de autenticación: corresponde al rol
`user`. Los permisos efectivos se aplican en el backend.

## Límites que deben explicarse en una demo

- La página de inicio de sesión y las pantallas visibles no implican que una
  cuenta tenga acceso a todos los recursos.
- Google Maps, Google Routes y Mapbox requieren configuración del proveedor;
  algunas vistas disponen de alternativas y otras pueden quedar limitadas sin
  clave.
- El restablecimiento de contraseña necesita configuración del servicio de
  correo.
- No presentes capacidades futuras como disponibles hasta que estén
  implementadas y verificadas en el entorno mostrado.

La fuente funcional es [Casos de uso](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/casos-de-uso.md); los requisitos pueden seguirse en [Issues](https://github.com/ORG-COMETA/Vialtros-V1/issues).
