import {
  getRouteGeometryError,
  getRouteSaveErrorMessage,
  toRouteGeometry,
} from "./routeGeometry";

const VALID_GEOMETRY = {
  type: "LineString",
  coordinates: [[-77.03, 3.88], [-77.02, 3.89]],
};

describe("route geometry validation", () => {
  it("accepts a LineString with two different points", () => {
    expect(getRouteGeometryError(VALID_GEOMETRY)).toBe("");
  });

  it.each([
    [null, "Dibuja la geometría"],
    [{ type: "Point", coordinates: [-77.03, 3.88] }, "debe ser una línea"],
    [{ type: "LineString", coordinates: [[-77.03, 3.88]] }, "al menos dos puntos"],
    [{ type: "LineString", coordinates: [[-77.03, 3.88], [-77.03, 3.88]] }, "dos puntos distintos"],
    [{ type: "LineString", coordinates: [[-181, 3.88], [-77.02, 3.89]] }, "fuera del área válida"],
    [{ type: "LineString", coordinates: [[-77.03, 3.88], ["-77.02", 3.89]] }, "punto inválido"],
  ])("rejects malformed geometry %p", (geometry, message) => {
    expect(getRouteGeometryError(geometry)).toContain(message);
  });

  it("converts map points to GeoJSON longitude/latitude order", () => {
    expect(toRouteGeometry([[-77.03, 3.88], [-77.02, 3.89]])).toEqual(
      VALID_GEOMETRY,
    );
    expect(toRouteGeometry([])).toBeNull();
  });

  it("shows API validation messages in readable form", () => {
    expect(getRouteSaveErrorMessage({
      response: { data: { geometry: ["El trazado no es válido."] } },
    })).toBe("geometry: El trazado no es válido.");
    expect(getRouteSaveErrorMessage(new Error("offline"))).toContain(
      "Comprueba tu conexión",
    );
  });
});
