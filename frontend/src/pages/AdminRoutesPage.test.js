import React, { act } from "react";
import { createRoot } from "react-dom/client";
import AdminRoutesPage from "./AdminRoutesPage";
import {
  createRoute,
  getDrivers,
  getPassengers,
  getRoutes,
  updateRoute,
} from "../services/admin";
import { geocodeAddress } from "../services/routing";

const mockDrawnGeometry = {
  type: "LineString",
  coordinates: [[-77.03, 3.88], [-77.02, 3.89]],
};
const mockUpdatedGeometry = {
  type: "LineString",
  coordinates: [[-77.04, 3.87], [-77.01, 3.9]],
};

jest.mock("../services/admin", () => ({
  createRoute: jest.fn(),
  deleteRoute: jest.fn(),
  getDrivers: jest.fn(),
  getPassengers: jest.fn(),
  getRoutes: jest.fn(),
  updateRoute: jest.fn(),
}));

jest.mock("../services/routing", () => ({
  geocodeAddress: jest.fn(),
}));

jest.mock("../components/dashboard/Sidebar", () => () => null);

jest.mock("../components/LocationAutocomplete", () => ({ label, value, onChange }) => (
  <label>
    {label}
    <input aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>
));

jest.mock("../components/RouteGeometryEditor", () => ({ geometry, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(geometry ? mockUpdatedGeometry : mockDrawnGeometry)}
  >
    Dibujar recorrido
  </button>
));

jest.mock("react-router-dom", () => {
  const ReactModule = require("react");
  return {
    Link: ({ to, children, ...props }) =>
      ReactModule.createElement("a", { href: to, ...props }, children),
  };
}, { virtual: true });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function renderPage() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<AdminRoutesPage role="admin" onLogout={jest.fn()} />);
    for (let index = 0; index < 8; index += 1) await Promise.resolve();
  });
  return {
    container,
    click: async (button) => act(async () => {
      button.click();
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    }),
    setInput: async (input, value) => act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      for (let index = 0; index < 3; index += 1) await Promise.resolve();
    }),
    button: (name) => Array.from(container.querySelectorAll("button"))
      .find((button) => button.textContent.trim() === name),
    input: (labelText) => Array.from(container.querySelectorAll("label"))
      .find((label) => label.textContent.trim().startsWith(labelText))
      ?.querySelector("input"),
    flush: async () => act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    }),
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

describe("AdminRoutesPage geometry flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getRoutes.mockResolvedValue([]);
    getDrivers.mockResolvedValue([]);
    getPassengers.mockResolvedValue([]);
    geocodeAddress.mockResolvedValue([3.88, -77.03]);
    createRoute.mockResolvedValue({ id: 7 });
    updateRoute.mockResolvedValue({ id: 7 });
  });

  async function openCreateAndFillRequiredFields() {
    const view = await renderPage();
    await view.click(view.button("Nueva ruta"));
    await view.setInput(view.input("Nombre *"), "Macrorruta Centro");
    await view.setInput(view.input("Origen"), "Terminal de Buenaventura");
    await view.setInput(view.input("Destino"), "Colegio del Norte");
    return view;
  }

  it("creates a route with geometry drawn on the map", async () => {
    const view = await openCreateAndFillRequiredFields();
    await view.click(view.button("Dibujar recorrido"));
    await view.click(view.button("Guardar"));

    expect(createRoute).toHaveBeenCalledTimes(1);
    expect(createRoute.mock.calls[0][0]).toMatchObject({
      name: "Macrorruta Centro",
      geometry: mockDrawnGeometry,
    });
    expect(view.container.querySelector('[role="status"]').textContent)
      .toContain("Ruta creada correctamente.");
    await view.unmount();
  });

  it("blocks saving and explains when no valid route line was drawn", async () => {
    const view = await openCreateAndFillRequiredFields();
    await view.click(view.button("Guardar"));

    expect(view.container.querySelector('[role="alert"]').textContent)
      .toContain("Dibuja la geometría de la ruta antes de guardar.");
    expect(createRoute).not.toHaveBeenCalled();
    await view.unmount();
  });

  it("shows readable server validation errors", async () => {
    createRoute.mockRejectedValue({
      response: { data: { geometry: ["El trazado contiene coordenadas inválidas."] } },
    });
    const view = await openCreateAndFillRequiredFields();
    await view.click(view.button("Dibujar recorrido"));
    await view.click(view.button("Guardar"));

    expect(view.container.querySelector('[role="alert"]').textContent)
      .toContain("geometry: El trazado contiene coordenadas inválidas.");
    await view.unmount();
  });

  it("loads and saves an edited route geometry", async () => {
    getRoutes.mockResolvedValue([{
      id: 7,
      name: "Macrorruta Centro",
      origin: "Terminal de Buenaventura",
      destination: "Colegio del Norte",
      origin_lat: 3.88,
      origin_lng: -77.03,
      destination_lat: 3.9,
      destination_lng: -77.02,
      geometry: mockDrawnGeometry,
      passengers: [],
      passenger_count: 0,
    }]);

    const view = await renderPage();
    await view.click(view.button("Editar"));
    await view.click(view.button("Dibujar recorrido"));
    await view.click(view.button("Guardar"));

    expect(updateRoute).toHaveBeenCalledTimes(1);
    expect(updateRoute).toHaveBeenCalledWith(7, expect.objectContaining({
      geometry: mockUpdatedGeometry,
    }));
    expect(view.container.querySelector('[role="status"]').textContent)
      .toContain("Ruta actualizada correctamente.");
    await view.unmount();
  });
});
