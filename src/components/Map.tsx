import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Polygon, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { bbox } from '@turf/turf';

interface Ward {
    id: string;
    name: string;
    geometry: any;
}

interface MapProps {
    wards: Ward[];
    points: any[]; // GeoJSON Point features
    selectedWardIds: string[];
}

// Component to update map view when props change
const MapUpdater: React.FC<{ bounds: L.LatLngBoundsExpression | null }> = ({ bounds }) => {
    const map = useMap();

    useEffect(() => {
        if (bounds) {
            map.fitBounds(bounds, { padding: [20, 20] });
        }
    }, [bounds, map]);

    return null;
};

const MapComponent: React.FC<MapProps> = ({ wards, points, selectedWardIds }) => {

    const bounds = useMemo(() => {
        if (wards.length === 0) return null;

        let featuresToBound = wards;
        if (selectedWardIds.length > 0) {
            featuresToBound = wards.filter(w => selectedWardIds.includes(w.id));
        }

        if (featuresToBound.length === 0 && wards.length > 0) featuresToBound = wards;

        // Calculate bbox for all features
        // We can use turf bbox on a FeatureCollection of all geometries
        try {
            const collection: any = {
                type: "FeatureCollection",
                features: featuresToBound.map(w => ({
                    type: "Feature",
                    geometry: w.geometry,
                    properties: {}
                }))
            };
            const box = bbox(collection); // [minX, minY, maxX, maxY]
            // Convert to Leaflet bounds: [[minY, minX], [maxY, maxX]]
            return L.latLngBounds(
                [box[1], box[0]],
                [box[3], box[2]]
            );
        } catch (e) {
            console.error("Error calculating bounds", e);
            return null; // Update default
        }
    }, [wards, selectedWardIds]);

    // Convert GeoJSON Polygon coords to Leaflet format [lat, lng]
    const getPolygonPositions = (geometry: any) => {
        if (geometry.type === 'Polygon') {
            return geometry.coordinates.map((ring: number[][]) =>
                ring.map((coord: number[]) => [coord[1], coord[0]])
            );
        } else if (geometry.type === 'MultiPolygon') {
            return geometry.coordinates.map((polygon: number[][][]) =>
                polygon.map((ring: number[][]) =>
                    ring.map((coord: number[]) => [coord[1], coord[0]])
                )
            );
        }
        return [];
    };

    return (
        <MapContainer
            center={[27.4924, 77.6737]} // Default center (Mathura approx based on coords in KML)
            zoom={13}
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom={true}
        >
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <MapUpdater bounds={bounds} />

            {/* Render Wards */}
            {wards.map((ward) => {
                const isSelected = selectedWardIds.length === 0 || selectedWardIds.includes(ward.id);
                const positions = getPolygonPositions(ward.geometry);

                return (
                    <Polygon
                        key={ward.id}
                        positions={positions as any}
                        pathOptions={{
                            color: isSelected ? '#6366f1' : '#94a3b8',
                            weight: isSelected ? 2 : 1,
                            fillOpacity: isSelected ? 0.2 : 0.05,
                            dashArray: isSelected ? undefined : '5, 5'
                        }}
                    >
                        <Popup>
                            <div style={{ color: 'black' }}>
                                <strong>Ward ID: {ward.id}</strong><br />
                                Name: {ward.name}
                            </div>
                        </Popup>
                    </Polygon>
                );
            })}

            {/* Render Generated Points */}
            {points.map((point: any, index: number) => {
                // Check if point belongs to visible ward if filtering? 
                // Usually we show all generated points, or filter.
                // Point coordinates [lon, lat]
                const [lon, lat] = point.geometry.coordinates;

                return (
                    <CircleMarker
                        key={index}
                        center={[lat, lon]}
                        radius={4}
                        pathOptions={{
                            color: '#ef4444',
                            fillColor: '#ef4444',
                            fillOpacity: 0.8,
                            weight: 1
                        }}
                    >
                        <Popup>
                            <div style={{ color: 'black' }}>
                                POI #{index + 1}<br />
                                Lat: {lat.toFixed(6)}<br />
                                Lng: {lon.toFixed(6)}<br />
                                Ward: {point.properties.wardName}
                            </div>
                        </Popup>
                    </CircleMarker>
                )
            })}

        </MapContainer>
    );
};

export default MapComponent;
