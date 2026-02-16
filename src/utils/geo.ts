import { kml } from '@mapbox/togeojson';
import { bbox, booleanPointInPolygon, randomPoint } from '@turf/turf';

export interface Ward {
    id: string;
    name: string;
    geometry: any; // GeoJSON geometry (Polygon or MultiPolygon)
}

export const loadWardsFromKML = async (url: string): Promise<Ward[]> => {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch KML');
        const text = await response.text();
        const parser = new DOMParser();
        const kmlData = parser.parseFromString(text, 'text/xml');
        const geojson = kml(kmlData);

        const wards: Ward[] = [];
        const idMap: { [key: string]: number } = {};

        if (geojson.features) {
            geojson.features.forEach((feature: any, index: number) => {
                let name = feature.properties?.name || `Ward ${index + 1}`;

                // Cleanup name format "02,Ambedkar Nagar [2:Polygon]"
                name = name.replace(/\[.*?\]/g, '').trim();

                let id = String(index);
                // Try to extract ID from name if it follows "ID,Name" OR "ID-Name" patterns
                // Handle comma first, then hyphen
                let splitChar = '';
                if (name.includes(',')) splitChar = ',';
                else if (name.includes('-')) splitChar = '-';

                if (splitChar) {
                    const parts = name.split(splitChar);
                    const potentialId = parts[0].trim();
                    // Check if it looks like an ID (numeric)
                    if (/^\d+$/.test(potentialId)) {
                        id = potentialId;
                        // reconstruct name without ID
                        name = parts.slice(1).join(splitChar).trim();
                    }
                }

                // Ensure unique ID
                if (idMap[id]) {
                    idMap[id]++;
                    id = `${id}_${idMap[id]}`;
                } else {
                    idMap[id] = 1;
                }

                let geometry = feature.geometry;

                // Handle GeometryCollection: extract the first Polygon/MultiPolygon
                if (geometry && geometry.type === 'GeometryCollection') {
                    const poly = geometry.geometries.find((g: any) => g.type === 'Polygon' || g.type === 'MultiPolygon');
                    if (poly) {
                        geometry = poly;
                    }
                }

                if (geometry && (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon')) {
                    wards.push({
                        id,
                        name,
                        geometry: geometry
                    });
                } else {
                    console.warn(`Skipping feature '${name}' (ID: ${id}) due to invalid geometry type: ${geometry?.type}`);
                }
            });
        }

        // Sort by ID if numeric
        wards.sort((a, b) => {
            const idA = parseInt(a.id);
            const idB = parseInt(b.id);
            if (!isNaN(idA) && !isNaN(idB)) {
                return idA - idB;
            }
            return a.id.localeCompare(b.id);
        });

        return wards;
    } catch (error) {
        console.error("Error parsing KML:", error);
        return [];
    }
};

export const generatePointsInWard = (wardGeometry: any, count: number): any[] => {
    // Get bounding box of the polygon
    const bounds = bbox(wardGeometry);
    const points: any[] = [];
    let attempts = 0;
    // Safety break loop
    const maxAttempts = count * 500;

    while (points.length < count && attempts < maxAttempts) {
        attempts++;
        // randomPoint returns a FeatureCollection
        try {
            const randomFeatures = randomPoint(1, { bbox: bounds });
            const point = randomFeatures.features[0];

            // Strictly check if point is inside the polygon
            if (booleanPointInPolygon(point, wardGeometry)) {
                // Add properties to the point for export
                point.properties = {
                    ...point.properties,
                    generated_id: points.length + 1
                };
                points.push(point);
            }
        } catch (e) {
            console.warn("Error generating point:", e);
        }
    }

    if (points.length < count) {
        console.warn(`Could not generate full count of points for polygon. Generated ${points.length}/${count}`);
    }

    return points;
}
