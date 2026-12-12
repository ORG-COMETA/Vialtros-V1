from django.test import SimpleTestCase

from .serializers import RouteSerializer


class RouteGeometrySerializerTests(SimpleTestCase):
    def make_serializer(self, geometry):
        return RouteSerializer(data={
            'name': 'Macrorruta Centro',
            'origin': 'Centro de Buenaventura',
            'destination': 'Colegio del Norte',
            'geometry': geometry,
        })

    def test_accepts_a_valid_geojson_linestring(self):
        geometry = {
            'type': 'LineString',
            'coordinates': [[-77.03, 3.88], [-77.02, 3.89]],
        }

        serializer = self.make_serializer(geometry)

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data['geometry'], geometry)

    def test_rejects_missing_and_single_point_geometry(self):
        for geometry in (
            {'type': 'LineString', 'coordinates': []},
            {'type': 'LineString', 'coordinates': [[-77.03, 3.88]]},
        ):
            with self.subTest(geometry=geometry):
                serializer = self.make_serializer(geometry)
                self.assertFalse(serializer.is_valid())
                self.assertIn('geometry', serializer.errors)

    def test_rejects_invalid_coordinates_and_wrong_geometry_type(self):
        invalid_geometries = (
            {'type': 'Point', 'coordinates': [-77.03, 3.88]},
            {'type': 'LineString', 'coordinates': [[-181, 3.88], [-77.02, 3.89]]},
            {'type': 'LineString', 'coordinates': [[-77.03, 3.88], ['-77.02', 3.89]]},
            {'type': 'LineString', 'coordinates': [[-77.03, 3.88], [-77.03, 3.88]]},
        )

        for geometry in invalid_geometries:
            with self.subTest(geometry=geometry):
                serializer = self.make_serializer(geometry)
                self.assertFalse(serializer.is_valid())
                self.assertIn('geometry', serializer.errors)

    def test_keeps_geometry_optional_for_legacy_api_clients(self):
        serializer = RouteSerializer(data={
            'name': 'Ruta existente',
            'origin': 'Centro de Buenaventura',
            'destination': 'Colegio del Norte',
        })

        self.assertTrue(serializer.is_valid(), serializer.errors)
