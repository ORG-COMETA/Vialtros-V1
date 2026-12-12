export const MAX_ROUTE_GEOMETRY_POINTS = 5000;

export function getRouteGeometryError(geometry) {
  if (!geometry) return "Dibuja la geometría de la ruta antes de guardar.";
  if (geometry.type !== "LineString") {
    return "El trazado debe ser una línea de ruta válida.";
  }
  if (!Array.isArray(geometry.coordinates)) {
    return "No se pudo leer el trazado. Dibuja la ruta de nuevo.";
  }
  if (geometry.coordinates.length < 2) {
    return "Marca al menos dos puntos en el mapa para definir la ruta.";
  }
  if (geometry.coordinates.length > MAX_ROUTE_GEOMETRY_POINTS) {
    return "El trazado tiene demasiados puntos. Simplifícalo antes de guardar.";
  }

  let firstPoint = null;
  let hasDistinctPoint = false;
  for (const position of geometry.coordinates) {
    if (
      !Array.isArray(position) ||
      position.length !== 2 ||
      position.some((value) => typeof value !== "number" || !Number.isFinite(value))
    ) {
      return "El trazado contiene un punto inválido. Corrígelo en el mapa.";
    }

    const [longitude, latitude] = position;
    if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
      return "Hay un punto fuera del área válida del mapa. Corrígelo antes de guardar.";
    }

    if (!firstPoint) firstPoint = position;
    else if (position[0] !== firstPoint[0] || position[1] !== firstPoint[1]) {
      hasDistinctPoint = true;
    }
  }

  if (!hasDistinctPoint) return "Marca dos puntos distintos para definir la ruta.";
  return "";
}

export function toRouteGeometry(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  return {
    type: "LineString",
    coordinates: coordinates.map(([longitude, latitude]) => [longitude, latitude]),
  };
}

export function getRouteSaveErrorMessage(error) {
  const data = error?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;

  if (data && typeof data === "object") {
    const messages = Object.entries(data).flatMap(([field, value]) => {
      const details = Array.isArray(value) ? value : [value];
      return details
        .filter((detail) => typeof detail === "string" && detail.trim())
        .map((detail) => `${field}: ${detail}`);
    });
    if (messages.length) return messages.join(" ");
  }

  return "No se pudo guardar la ruta. Comprueba tu conexión e inténtalo de nuevo.";
}
