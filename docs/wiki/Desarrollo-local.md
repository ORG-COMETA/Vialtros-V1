# Desarrollo local

La forma recomendada de iniciar el stack completo es Docker Compose. Así no
necesitas instalar Python, Node ni PostgreSQL en el equipo anfitrión.

## Requisitos

- Git.
- Docker Desktop en Windows/macOS o Docker Engine y Docker Compose en Linux.
- Puertos locales `3000`, `5432` y `8000` disponibles.

## Instalar y ejecutar

Clona el repositorio, crea tu configuración local y completa los valores de
desarrollo:

```powershell
git clone https://github.com/ORG-COMETA/Vialtros-V1.git
cd Vialtros-V1
Copy-Item .env.example .env
```

En Linux o macOS, usa `cp .env.example .env`. Reemplaza los valores de ejemplo,
en especial la contraseña PostgreSQL y `DJANGO_SECRET_KEY`. No compartas ni
subas `.env`.

```bash
docker compose up --build -d
docker compose ps
docker compose exec backend python manage.py createsuperuser
```

`createsuperuser` crea una cuenta de Django con rol `user`. Para acceder a la
administración de Vialtros, cambia su rol a `admin` desde Django Admin y vuelve
a iniciar sesión en la SPA. No hay credenciales de administrador
preconfiguradas.

## URLs locales

| Servicio | URL | Uso |
| --- | --- | --- |
| Frontend | [http://localhost:3000](http://localhost:3000) | Aplicación React. |
| API | [http://localhost:8000/api/](http://localhost:8000/api/) | API REST. |
| Django Admin | [http://localhost:8000/admin/](http://localhost:8000/admin/) | Administración de Django. |
| WebSocket | `ws://localhost:8000/ws/` | Tracking, monitoreo y notificaciones según rol. |

## Validar y detener

```bash
docker compose config --quiet
docker compose logs --tail=100 db backend frontend
docker compose exec backend python manage.py check
docker compose exec backend python manage.py test
```

En `frontend/`, ejecuta `npm ci`, `npm test -- --watchAll=false
--passWithNoTests` y `npm run build` para las comprobaciones locales del
frontend. `docker compose down` detiene los servicios conservando datos;
`docker compose down -v` elimina el volumen local PostgreSQL.

Consulta la guía completa de [Docker Compose](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/docker-compose.md) y [variables de entorno](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/variables-entorno.md).
