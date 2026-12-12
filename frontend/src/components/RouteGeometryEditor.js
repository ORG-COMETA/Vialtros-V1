import React, { useCallback, useEffect, useRef, useState } from "react";
import { GoogleMap, Polyline } from "@react-google-maps/api";
import { useGoogleMaps } from "../context/GoogleMapsContext";
import {
  MAX_ROUTE_GEOMETRY_POINTS,
  getRouteGeometryError,
  toRouteGeometry,
} from "../services/routeGeometry";

const DEFAULT_CENTER = { lat: 3.8801, lng: -77.0312 };
const MAP_OPTIONS = {
  clickableIcons: false,
  fullscreenControl: false,
  mapTypeControl: true,
  streetViewControl: false,
};
const MAP_CONTAINER_STYLE = { width: "100%", height: "100%" };

function toMapPath(geometry) {
  if (getRouteGeometryError(geometry)) {
    return [];
  }

  return geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
}

export default function RouteGeometryEditor({ geometry, onChange }) {
  const { isLoaded, loadError, authError } = useGoogleMaps();
  const [points, setPoints] = useState(() => toMapPath(geometry));
  const [drawing, setDrawing] = useState(() => toMapPath(geometry).length < 2);
  const [map, setMap] = useState(null);
  const [polyline, setPolyline] = useState(null);
  const [pointLimitReached, setPointLimitReached] = useState(false);
  const polylineRef = useRef(null);
  const initialPointsRef = useRef(points);
  const hasFitInitialBoundsRef = useRef(false);

  const syncPolyline = useCallback(() => {
    const path = polylineRef.current?.getPath();
    if (!path) return;
    hasFitInitialBoundsRef.current = true;
    const nextPoints = path
      .getArray()
      .map((point) => ({ lat: point.lat(), lng: point.lng() }));
    setPoints(nextPoints);
    onChange(toRouteGeometry(nextPoints.map(({ lat, lng }) => [lng, lat])));
  }, [onChange]);

  useEffect(() => {
    if (!polyline) return undefined;
    const path = polyline.getPath();
    const listeners = ["insert_at", "remove_at", "set_at"].map((eventName) =>
      path.addListener(eventName, syncPolyline),
    );
    return () => listeners.forEach((listener) => listener.remove());
  }, [polyline, points, syncPolyline]);

  useEffect(() => {
    if (
      !map ||
      hasFitInitialBoundsRef.current ||
      initialPointsRef.current.length < 2 ||
      !window.google?.maps?.LatLngBounds
    ) return;
    const bounds = new window.google.maps.LatLngBounds();
    initialPointsRef.current.forEach((point) => bounds.extend(point));
    map.fitBounds(bounds, 32);
    hasFitInitialBoundsRef.current = true;
  }, [map]);

  const addPoint = (event) => {
    if (!drawing || !event?.latLng) return;
    hasFitInitialBoundsRef.current = true;
    if (points.length >= MAX_ROUTE_GEOMETRY_POINTS) {
      setPointLimitReached(true);
      return;
    }

    const nextPoints = [
      ...points,
      { lat: event.latLng.lat(), lng: event.latLng.lng() },
    ];
    setPoints(nextPoints);
    setPointLimitReached(false);
    onChange(toRouteGeometry(nextPoints.map(({ lat, lng }) => [lng, lat])));
  };

  const undoPoint = () => {
    const nextPoints = points.slice(0, -1);
    setPoints(nextPoints);
    onChange(toRouteGeometry(nextPoints.map(({ lat, lng }) => [lng, lat])));
  };

  const clearRoute = () => {
    setPoints([]);
    setDrawing(true);
    setPointLimitReached(false);
    onChange(null);
  };

  const handlePolylineLoad = useCallback((value) => {
    polylineRef.current = value;
    setPolyline(value);
  }, []);

  return (
    <section className="flex flex-col gap-2" aria-labelledby="route-geometry-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="route-geometry-heading" className="text-sm font-semibold text-gray-800">
            Trazado de la ruta *
          </h3>
          <p className="text-xs text-gray-500" id="route-geometry-help">
            {drawing
              ? "Haz clic en el mapa para agregar puntos en orden. Selecciona Terminar dibujo cuando acabes."
              : "Arrastra los puntos de la línea para ajustar el recorrido."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDrawing((value) => !value)}
            disabled={!isLoaded || Boolean(loadError) || authError}
            aria-pressed={drawing}
            className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
          >
            {drawing ? "Terminar dibujo" : "Agregar puntos"}
          </button>
          <button
            type="button"
            onClick={undoPoint}
            disabled={points.length === 0}
            className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
          >
            Deshacer punto
          </button>
          <button
            type="button"
            onClick={clearRoute}
            disabled={points.length === 0}
            className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
          >
            Borrar trazado
          </button>
        </div>
      </div>

      <div
        className="h-64 overflow-hidden rounded-lg border border-gray-200 sm:h-72"
        role="region"
        aria-label="Mapa para dibujar la geometría de la ruta"
        aria-describedby="route-geometry-help"
      >
        {loadError || authError ? (
          <p className="p-4 text-sm text-red-700" role="alert">
            No se pudo cargar el mapa. Revisa la configuración de Google Maps e inténtalo de nuevo.
          </p>
        ) : !isLoaded ? (
          <p className="p-4 text-sm text-gray-500" role="status">Cargando mapa…</p>
        ) : (
          <GoogleMap
            mapContainerStyle={MAP_CONTAINER_STYLE}
            center={points[0] || DEFAULT_CENTER}
            zoom={12}
            options={MAP_OPTIONS}
            onLoad={setMap}
            onClick={addPoint}
          >
            {points.length > 0 && (
              <Polyline
                path={points}
                options={{
                  strokeColor: "#2563eb",
                  strokeOpacity: 0.95,
                  strokeWeight: 5,
                  editable: !drawing && points.length > 1,
                  clickable: false,
                }}
                onLoad={handlePolylineLoad}
                onMouseUp={syncPolyline}
              />
            )}
          </GoogleMap>
        )}
      </div>

      <p className="text-xs text-gray-500" role="status" aria-live="polite">
        {points.length} punto{points.length === 1 ? "" : "s"} en el trazado.
      </p>
      {pointLimitReached && (
        <p className="text-xs text-red-700" role="alert">
          El trazado llegó al límite de puntos. Simplifícalo para continuar.
        </p>
      )}
    </section>
  );
}
