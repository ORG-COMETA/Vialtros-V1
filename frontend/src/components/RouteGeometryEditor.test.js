import React, { act } from "react";
import { createRoot } from "react-dom/client";
import RouteGeometryEditor from "./RouteGeometryEditor";
import { useGoogleMaps } from "../context/GoogleMapsContext";

let mockClickCount = 0;
let mockPolylineCoordinates = [];
const mockPolyline = {
  getPath: () => ({
    getArray: () => mockPolylineCoordinates.map(({ lat, lng }) => ({
      lat: () => lat,
      lng: () => lng,
    })),
    addListener: () => ({ remove: jest.fn() }),
  }),
};

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function renderEditor(element) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    container,
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

jest.mock("../context/GoogleMapsContext", () => ({
  useGoogleMaps: jest.fn(),
}));

jest.mock("@react-google-maps/api", () => ({
  GoogleMap: ({ children, onClick }) => (
    <div
      data-testid="google-map"
      onClick={() => {
        const point = mockClickCount++ === 0 ? [-77.03, 3.88] : [-77.02, 3.89];
        onClick({ latLng: { lng: () => point[0], lat: () => point[1] } });
      }}
    >
      {children}
    </div>
  ),
  Polyline: ({ options, path, onLoad, onMouseUp }) => {
    const ReactModule = require("react");
    ReactModule.useEffect(() => onLoad(mockPolyline), [onLoad]);
    return (
      <button
        type="button"
        data-testid="route-polyline"
        data-editable={String(options.editable)}
        onClick={() => {
          mockPolylineCoordinates = [
            { lat: 3.88, lng: -77.03 },
            { lat: 3.9, lng: -77.01 },
          ];
          onMouseUp();
        }}
      >
        {path.length} puntos
      </button>
    );
  },
}));

describe("RouteGeometryEditor", () => {
  beforeEach(() => {
    mockClickCount = 0;
    mockPolylineCoordinates = [];
    useGoogleMaps.mockReturnValue({ isLoaded: true, loadError: null, authError: false });
  });

  it("draws a route by clicking the map and returns GeoJSON", async () => {
    const onChange = jest.fn();
    const view = await renderEditor(<RouteGeometryEditor geometry={null} onChange={onChange} />);

    await act(async () => view.container.querySelector('[data-testid="google-map"]').click());
    await act(async () => view.container.querySelector('[data-testid="google-map"]').click());

    expect(onChange).toHaveBeenLastCalledWith({
      type: "LineString",
      coordinates: [[-77.03, 3.88], [-77.02, 3.89]],
    });
    expect(view.container.textContent).toContain("2 puntos en el trazado.");
    await view.unmount();
  });

  it("loads an existing route as an editable polyline", async () => {
    mockPolylineCoordinates = [
      { lat: 3.88, lng: -77.03 },
      { lat: 3.89, lng: -77.02 },
    ];
    const onChange = jest.fn();
    const view = await renderEditor(
      <RouteGeometryEditor
        geometry={{ type: "LineString", coordinates: [[-77.03, 3.88], [-77.02, 3.89]] }}
        onChange={onChange}
      />,
    );

    expect(view.container.querySelector('[data-testid="route-polyline"]').getAttribute("data-editable")).toBe("true");
    expect(view.container.textContent).toContain("2 puntos en el trazado.");
    await act(async () => view.container.querySelector('[data-testid="route-polyline"]').click());
    expect(onChange).toHaveBeenLastCalledWith({
      type: "LineString",
      coordinates: [[-77.03, 3.88], [-77.01, 3.9]],
    });
    await view.unmount();
  });

  it("reports map loading errors instead of failing silently", async () => {
    useGoogleMaps.mockReturnValue({ isLoaded: false, loadError: new Error("network"), authError: false });
    const view = await renderEditor(<RouteGeometryEditor geometry={null} onChange={jest.fn()} />);

    expect(view.container.querySelector('[role="alert"]').textContent).toContain("No se pudo cargar el mapa");
    await view.unmount();
  });
});
