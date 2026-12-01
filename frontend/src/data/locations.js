/**
 * ATLAS AI — curated location catalogue.
 *
 * These are reference coordinates for Indian cities and districts used by the
 * demonstration data layer and the location picker. Coordinates are approximate
 * city/district centroids (WGS84) and are not precise user locations.
 *
 * The fields `tempMean`, `tempAmp`, `humidity`, `rainBase` and `windBase` describe
 * broad climatological tendencies. They are used ONLY by the clearly-labelled
 * synthetic demonstration generator — never presented as measurements.
 */

export const LOCATION_CATALOGUE = [
  { id: 'mumbai', name: 'Mumbai', state: 'Maharashtra', district: 'Mumbai Suburban', lat: 19.076, lon: 72.8777, elevation: 14, region: 'West', coastal: true, population: 12442373, climate: 'Tropical monsoon', tempMean: 27.6, tempAmp: 3.4, humidity: 74, rainBase: 6.2, windBase: 14 },
  { id: 'delhi', name: 'New Delhi', state: 'Delhi', district: 'New Delhi', lat: 28.6139, lon: 77.209, elevation: 216, region: 'North', coastal: false, population: 16787941, climate: 'Semi-arid', tempMean: 25.4, tempAmp: 9.8, humidity: 55, rainBase: 2.6, windBase: 10 },
  { id: 'chennai', name: 'Chennai', state: 'Tamil Nadu', district: 'Chennai', lat: 13.0827, lon: 80.2707, elevation: 6, region: 'South', coastal: true, population: 7088000, climate: 'Tropical wet and dry', tempMean: 29.1, tempAmp: 3.1, humidity: 76, rainBase: 3.8, windBase: 13 },
  { id: 'kolkata', name: 'Kolkata', state: 'West Bengal', district: 'Kolkata', lat: 22.5726, lon: 88.3639, elevation: 9, region: 'East', coastal: false, population: 4496694, climate: 'Tropical wet and dry', tempMean: 27.2, tempAmp: 6.4, humidity: 73, rainBase: 4.4, windBase: 9 },
  { id: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', district: 'Bengaluru Urban', lat: 12.9716, lon: 77.5946, elevation: 920, region: 'South', coastal: false, population: 8436675, climate: 'Tropical savanna (highland)', tempMean: 24.2, tempAmp: 3.7, humidity: 61, rainBase: 3.4, windBase: 9 },
  { id: 'hyderabad', name: 'Hyderabad', state: 'Telangana', district: 'Hyderabad', lat: 17.385, lon: 78.4867, elevation: 542, region: 'South', coastal: false, population: 6809970, climate: 'Tropical savanna', tempMean: 27.4, tempAmp: 5.6, humidity: 57, rainBase: 2.9, windBase: 9 },
  { id: 'guwahati', name: 'Guwahati', state: 'Assam', district: 'Kamrup Metropolitan', lat: 26.1445, lon: 91.7362, elevation: 55, region: 'Northeast', coastal: false, population: 957352, climate: 'Humid subtropical', tempMean: 24.4, tempAmp: 6.1, humidity: 79, rainBase: 6.4, windBase: 7 },
  { id: 'bhubaneswar', name: 'Bhubaneswar', state: 'Odisha', district: 'Khordha', lat: 20.2961, lon: 85.8245, elevation: 45, region: 'East', coastal: true, population: 837737, climate: 'Tropical wet and dry', tempMean: 27.9, tempAmp: 5.2, humidity: 72, rainBase: 4.6, windBase: 11 },
  { id: 'patna', name: 'Patna', state: 'Bihar', district: 'Patna', lat: 25.5941, lon: 85.1376, elevation: 53, region: 'East', coastal: false, population: 1684222, climate: 'Humid subtropical', tempMean: 26.2, tempAmp: 8.3, humidity: 66, rainBase: 3.6, windBase: 7 },
  { id: 'jaipur', name: 'Jaipur', state: 'Rajasthan', district: 'Jaipur', lat: 26.9124, lon: 75.7873, elevation: 431, region: 'North', coastal: false, population: 3046163, climate: 'Semi-arid', tempMean: 25.8, tempAmp: 9.1, humidity: 44, rainBase: 1.6, windBase: 11 },
  { id: 'kochi', name: 'Kochi', state: 'Kerala', district: 'Ernakulam', lat: 9.9312, lon: 76.2673, elevation: 3, region: 'South', coastal: true, population: 677381, climate: 'Tropical monsoon', tempMean: 28.2, tempAmp: 1.9, humidity: 80, rainBase: 7.1, windBase: 12 },
  { id: 'srinagar', name: 'Srinagar', state: 'Jammu & Kashmir', district: 'Srinagar', lat: 34.0837, lon: 74.7973, elevation: 1585, region: 'North', coastal: false, population: 1180570, climate: 'Humid subtropical (highland)', tempMean: 14.3, tempAmp: 10.6, humidity: 65, rainBase: 2.1, windBase: 6 },
  { id: 'shimla', name: 'Shimla', state: 'Himachal Pradesh', district: 'Shimla', lat: 31.1048, lon: 77.1734, elevation: 2206, region: 'North', coastal: false, population: 169578, climate: 'Subtropical highland', tempMean: 13.8, tempAmp: 7.2, humidity: 68, rainBase: 3.2, windBase: 8 },
  { id: 'visakhapatnam', name: 'Visakhapatnam', state: 'Andhra Pradesh', district: 'Visakhapatnam', lat: 17.6868, lon: 83.2185, elevation: 45, region: 'South', coastal: true, population: 1730320, climate: 'Tropical wet and dry', tempMean: 28.4, tempAmp: 3.9, humidity: 75, rainBase: 4.1, windBase: 14 },
  { id: 'puri', name: 'Puri', state: 'Odisha', district: 'Puri', lat: 19.8135, lon: 85.8312, elevation: 5, region: 'East', coastal: true, population: 201026, climate: 'Tropical monsoon', tempMean: 27.7, tempAmp: 4.4, humidity: 78, rainBase: 5.2, windBase: 15 },
  { id: 'kedarnath', name: 'Kedarnath', state: 'Uttarakhand', district: 'Rudraprayag', lat: 30.7346, lon: 79.0669, elevation: 3553, region: 'North', coastal: false, population: 612, climate: 'Alpine', tempMean: 4.8, tempAmp: 8.4, humidity: 72, rainBase: 3.4, windBase: 10 },
  { id: 'wayanad', name: 'Wayanad', state: 'Kerala', district: 'Wayanad', lat: 11.6854, lon: 76.132, elevation: 780, region: 'South', coastal: false, population: 817420, climate: 'Tropical highland', tempMean: 24.1, tempAmp: 2.6, humidity: 82, rainBase: 8.8, windBase: 8 },
  { id: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', district: 'Ahmedabad', lat: 23.0225, lon: 72.5714, elevation: 53, region: 'West', coastal: false, population: 5570585, climate: 'Semi-arid', tempMean: 27.1, tempAmp: 9.3, humidity: 50, rainBase: 2.0, windBase: 11 },
  { id: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh', district: 'Lucknow', lat: 26.8467, lon: 80.9462, elevation: 123, region: 'North', coastal: false, population: 2817105, climate: 'Humid subtropical', tempMean: 25.6, tempAmp: 8.5, humidity: 62, rainBase: 2.9, windBase: 8 },
  { id: 'dehradun', name: 'Dehradun', state: 'Uttarakhand', district: 'Dehradun', lat: 30.3165, lon: 78.0322, elevation: 640, region: 'North', coastal: false, population: 578420, climate: 'Humid subtropical', tempMean: 21.4, tempAmp: 7.6, humidity: 71, rainBase: 4.2, windBase: 7 },
  { id: 'raipur', name: 'Raipur', state: 'Chhattisgarh', district: 'Raipur', lat: 21.2514, lon: 81.6296, elevation: 298, region: 'Central', coastal: false, population: 1010087, climate: 'Tropical wet and dry', tempMean: 26.8, tempAmp: 6.2, humidity: 61, rainBase: 3.9, windBase: 8 },
  { id: 'bhopal', name: 'Bhopal', state: 'Madhya Pradesh', district: 'Bhopal', lat: 23.2599, lon: 77.4126, elevation: 527, region: 'Central', coastal: false, population: 1798218, climate: 'Humid subtropical', tempMean: 24.9, tempAmp: 7.4, humidity: 59, rainBase: 3.3, windBase: 9 },
  { id: 'nagpur', name: 'Nagpur', state: 'Maharashtra', district: 'Nagpur', lat: 21.1458, lon: 79.0882, elevation: 310, region: 'Central', coastal: false, population: 2405665, climate: 'Tropical wet and dry', tempMean: 27.3, tempAmp: 7.1, humidity: 54, rainBase: 3.2, windBase: 9 },
  { id: 'surat', name: 'Surat', state: 'Gujarat', district: 'Surat', lat: 21.1702, lon: 72.8311, elevation: 13, region: 'West', coastal: true, population: 4467797, climate: 'Tropical savanna', tempMean: 27.8, tempAmp: 5.0, humidity: 68, rainBase: 4.3, windBase: 12 },
  { id: 'imphal', name: 'Imphal', state: 'Manipur', district: 'Imphal West', lat: 24.817, lon: 93.9368, elevation: 786, region: 'Northeast', coastal: false, population: 268243, climate: 'Humid subtropical', tempMean: 21.2, tempAmp: 4.8, humidity: 78, rainBase: 4.8, windBase: 5 },
  { id: 'shillong', name: 'Shillong', state: 'Meghalaya', district: 'East Khasi Hills', lat: 25.5788, lon: 91.8933, elevation: 1496, region: 'Northeast', coastal: false, population: 143229, climate: 'Subtropical highland', tempMean: 17.6, tempAmp: 4.2, humidity: 82, rainBase: 9.6, windBase: 6 },
  { id: 'itanagar', name: 'Itanagar', state: 'Arunachal Pradesh', district: 'Papum Pare', lat: 27.0844, lon: 93.6053, elevation: 320, region: 'Northeast', coastal: false, population: 59490, climate: 'Humid subtropical', tempMean: 21.9, tempAmp: 5.6, humidity: 84, rainBase: 8.2, windBase: 5 },
  { id: 'gangtok', name: 'Gangtok', state: 'Sikkim', district: 'Gangtok', lat: 27.3389, lon: 88.6065, elevation: 1650, region: 'Northeast', coastal: false, population: 100286, climate: 'Subtropical highland', tempMean: 14.9, tempAmp: 4.6, humidity: 83, rainBase: 8.1, windBase: 5 },
  { id: 'darjeeling', name: 'Darjeeling', state: 'West Bengal', district: 'Darjeeling', lat: 27.036, lon: 88.2627, elevation: 2042, region: 'East', coastal: false, population: 118805, climate: 'Subtropical highland', tempMean: 12.9, tempAmp: 4.8, humidity: 84, rainBase: 8.4, windBase: 6 },
  { id: 'pune', name: 'Pune', state: 'Maharashtra', district: 'Pune', lat: 18.5204, lon: 73.8567, elevation: 560, region: 'West', coastal: false, population: 3124585, climate: 'Tropical wet and dry', tempMean: 25.5, tempAmp: 5.2, humidity: 60, rainBase: 3.6, windBase: 10 },
  { id: 'nashik', name: 'Nashik', state: 'Maharashtra', district: 'Nashik', lat: 19.9975, lon: 73.7898, elevation: 584, region: 'West', coastal: false, population: 1486053, climate: 'Tropical wet and dry', tempMean: 25.1, tempAmp: 5.8, humidity: 58, rainBase: 3.1, windBase: 9 },
  { id: 'kozhikode', name: 'Kozhikode', state: 'Kerala', district: 'Kozhikode', lat: 11.2588, lon: 75.7804, elevation: 8, region: 'South', coastal: true, population: 609224, climate: 'Tropical monsoon', tempMean: 27.9, tempAmp: 2.0, humidity: 81, rainBase: 7.6, windBase: 11 },
  { id: 'madurai', name: 'Madurai', state: 'Tamil Nadu', district: 'Madurai', lat: 9.9252, lon: 78.1198, elevation: 134, region: 'South', coastal: false, population: 1017865, climate: 'Tropical wet and dry', tempMean: 29.2, tempAmp: 3.6, humidity: 62, rainBase: 2.4, windBase: 9 },
  { id: 'jodhpur', name: 'Jodhpur', state: 'Rajasthan', district: 'Jodhpur', lat: 26.2389, lon: 73.0243, elevation: 231, region: 'North', coastal: false, population: 1033918, climate: 'Arid', tempMean: 28.3, tempAmp: 9.8, humidity: 36, rainBase: 0.9, windBase: 12 },
  { id: 'leh', name: 'Leh', state: 'Ladakh', district: 'Leh', lat: 34.1526, lon: 77.5771, elevation: 3500, region: 'North', coastal: false, population: 30870, climate: 'Cold desert', tempMean: 6.2, tempAmp: 11.4, humidity: 42, rainBase: 0.4, windBase: 8 },
  { id: 'portblair', name: 'Port Blair', state: 'Andaman & Nicobar Islands', district: 'South Andaman', lat: 11.6234, lon: 92.7265, elevation: 16, region: 'Islands', coastal: true, population: 100608, climate: 'Tropical monsoon', tempMean: 27.2, tempAmp: 1.6, humidity: 82, rainBase: 7.3, windBase: 13 },
]

export const REGIONS = ['All', 'North', 'South', 'East', 'West', 'Central', 'Northeast', 'Islands']

export const findLocation = (id) => LOCATION_CATALOGUE.find((l) => l.id === id) || LOCATION_CATALOGUE[0]

/** Nearest curated location to a coordinate — used when the user pins the map. */
export function nearestLocation(lat, lon) {
  let best = LOCATION_CATALOGUE[0]
  let bestD = Infinity
  for (const l of LOCATION_CATALOGUE) {
    const d = (l.lat - lat) ** 2 + ((l.lon - lon) * 0.92) ** 2
    if (d < bestD) {
      bestD = d
      best = l
    }
  }
  return { ...best, distanceKm: Math.round(Math.sqrt(bestD) * 111) }
}

/** A user-defined point. Weather generation works for arbitrary coordinates. */
export function customLocation(lat, lon, label) {
  return {
    id: `pin-${lat.toFixed(3)}-${lon.toFixed(3)}`,
    name: label || 'Pinned location',
    state: 'Custom point',
    district: `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E`,
    lat,
    lon,
    elevation: 0,
    region: 'Custom',
    coastal: false,
    population: null,
    climate: 'Custom coordinates',
    tempMean: 26,
    tempAmp: 6,
    humidity: 65,
    rainBase: 3,
    windBase: 10,
    custom: true,
  }
}

export function searchLocations(query) {
  const q = query.trim().toLowerCase()
  if (!q) return LOCATION_CATALOGUE
  return LOCATION_CATALOGUE.filter((l) =>
    [l.name, l.state, l.district, l.climate].some((v) => v.toLowerCase().includes(q)),
  )
}
