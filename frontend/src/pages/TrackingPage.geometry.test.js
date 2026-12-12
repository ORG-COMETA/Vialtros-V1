import React, { act } from "react";
import { createRoot } from "react-dom/client";
import TrackingPage from "./TrackingPage";
import { getRouteMonitoringSummary } from "../services/admin";
import {
  getDriverAssignedRoutes,
  getUserAssignedRoute,
} from "../services/dashboard";
import { getTrackingsByRoute } from "../services/tracking";
import { connectTrackingWS } from "../services/ws";
import { connectAdminMonitoring } from "../services/adminWs";
import { sendDriverLocation } from "../services/driverLocation";

jest.mock("../components/MapView", () => {
  const ReactModule = require("react");
  return function MockMapView({ plannedRoutePolyline, routeOverlays, routeActive }) {
    return ReactModule.createElement("div", {
      "data-testid": "tracking-map",
      "data-planned-route": JSON.stringify(plannedRoutePolyline || []),
      "data-route-overlays": JSON.stringify(routeOverlays || []),
      "data-route-active": String(Boolean(routeActive)),
    });
  };
});

jest.mock("../services/ws", () => ({
  connectTrackingWS: jest.fn(() => ({ close: jest.fn() })),
}));

jest.mock("../services/adminWs", () => ({
  connectAdminMonitoring: jest.fn(() => ({ close: jest.fn() })),
}));

jest.mock("../services/tracking", () => ({
  getTrackingsByRoute: jest.fn().mockResolvedValue([]),
}));

jest.mock("../services/admin", () => ({
  completeRoute: jest.fn().mockResolvedValue(undefined),
  getRoute: jest.fn(),
  getRouteMonitoringSummary: jest.fn(),
}));

jest.mock("../services/dashboard", () => ({
  getDriverAssignedRoutes: jest.fn().mockResolvedValue([]),
  getUserAssignedRoute: jest.fn(),
}));

jest.mock("../services/driverLocation", () => ({
  sendDriverLocation: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../services/routing", () => ({
  buildRoadPathBetweenPoints: jest.fn().mockResolvedValue(null),
  geocodeAddress: jest.fn().mockResolvedValue(null),
  getETAMinutes: jest.fn().mockResolvedValue(null),
  getStreetRouteThroughPoints: jest.fn().mockResolvedValue(null),
  getTrackedStreetRoute: jest.fn().mockResolvedValue(null),
  snapPointToRoad: jest.fn().mockResolvedValue(null),
}));

jest.mock("../context/NotificationContext", () => ({
  useNotifications: () => ({
    registerProximityListener: jest.fn(),
    unregisterProximityListener: jest.fn(),
  }),
}));

jest.mock("../context/ThemeContext", () => ({
  useAppTheme: () => ({ resolvedTheme: "light" }),
}));

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
  useParams: () => ({}),
}), { virtual: true });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const customRoute = {
  id: 41,
  name: "Macrorruta universitaria",
  origin: "Buenaventura",
  destination: "Cali",
  origin_lat: 3.88,
  origin_lng: -77.03,
  destination_lat: 3.89,
  destination_lng: -77.02,
  geometry: {
    type: "LineString",
    coordinates: [[-77.03, 3.88], [-77.025, 3.885], [-77.02, 3.89]],
  },
};

async function renderPage({ role, routeId }) {
  localStorage.setItem("role", role);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<TrackingPage routeId={routeId} />);
    for (let index = 0; index < 12; index += 1) await Promise.resolve();
  });

  return {
    container,
    flush: async () => act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    }),
    click: async (button) => act(async () => {
      button.click();
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    }),
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  getUserAssignedRoute.mockReset();
  getDriverAssignedRoutes.mockReset().mockResolvedValue([]);
  getRouteMonitoringSummary.mockReset();
  getTrackingsByRoute.mockReset().mockResolvedValue([]);
  sendDriverLocation.mockReset().mockResolvedValue(undefined);
  connectTrackingWS.mockImplementation(() => ({ close: jest.fn() }));
  connectAdminMonitoring.mockImplementation(() => ({ close: jest.fn() }));
});

describe("TrackingPage custom route geometry", () => {
  it("uses the saved geometry for the assigned route", async () => {
    getUserAssignedRoute.mockResolvedValue({ route: customRoute });
    const page = await renderPage({ role: "user", routeId: customRoute.id });

    const map = page.container.querySelector('[data-testid="tracking-map"]');
    expect(JSON.parse(map.dataset.plannedRoute)).toEqual([
      [3.88, -77.03],
      [3.885, -77.025],
      [3.89, -77.02],
    ]);
    expect(JSON.parse(map.dataset.routeOverlays)).toEqual([]);

    await page.unmount();
  });

  it("uses saved geometries for admin route overlays", async () => {
    getRouteMonitoringSummary.mockResolvedValue({ routes: [customRoute] });
    const page = await renderPage({ role: "admin" });
    await page.flush();

    const map = page.container.querySelector('[data-testid="tracking-map"]');
    expect(JSON.parse(map.dataset.routeOverlays)).toEqual([
      {
        id: customRoute.id,
        polyline: [
          [3.88, -77.03],
          [3.885, -77.025],
          [3.89, -77.02],
        ],
      },
    ]);

    await page.unmount();
  });

  it("starts the driver route with the saved geometry", async () => {
    const routeWithoutLabels = { ...customRoute, origin: "", destination: "" };
    getDriverAssignedRoutes.mockResolvedValue([routeWithoutLabels]);
    const page = await renderPage({ role: "driver", routeId: customRoute.id });
    const startButton = Array.from(page.container.querySelectorAll("button"))
      .find((button) => button.textContent.trim() === "Iniciar Ruta");

    await page.click(startButton);

    const map = page.container.querySelector('[data-testid="tracking-map"]');
    expect(map.dataset.routeActive).toBe("true");
    expect(sendDriverLocation).toHaveBeenCalledWith(expect.objectContaining({
      latitude: 3.88,
      longitude: -77.03,
    }));

    await page.unmount();
  });

  it("updates the map when an administrator edits the saved geometry", async () => {
    const updatedRoute = {
      ...customRoute,
      geometry: {
        type: "LineString",
        coordinates: [[-77.04, 3.87], [-77.035, 3.88], [-77.03, 3.9]],
      },
    };
    const routeRefreshCallbacks = [];
    const originalSetInterval = global.setInterval;
    const setIntervalSpy = jest.spyOn(global, "setInterval")
      .mockImplementation((callback, delay, ...args) => {
        if (delay === 20000) routeRefreshCallbacks.push(callback);
        return originalSetInterval(callback, delay, ...args);
      });
    getUserAssignedRoute.mockResolvedValue({ route: customRoute });
    const page = await renderPage({ role: "user", routeId: customRoute.id });

    try {
      await act(async () => {
        await routeRefreshCallbacks[0]();
        for (let index = 0; index < 12; index += 1) await Promise.resolve();
      });
      getUserAssignedRoute.mockResolvedValue({ route: updatedRoute });
      await act(async () => {
        await routeRefreshCallbacks[0]();
        for (let index = 0; index < 12; index += 1) await Promise.resolve();
      });

      const map = page.container.querySelector('[data-testid="tracking-map"]');
      expect(JSON.parse(map.dataset.plannedRoute)).toEqual([
        [3.87, -77.04],
        [3.88, -77.035],
        [3.9, -77.03],
      ]);
    } finally {
      await page.unmount();
      setIntervalSpy.mockRestore();
    }
  });
});
