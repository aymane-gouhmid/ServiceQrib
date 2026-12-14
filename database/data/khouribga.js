// Illustrative positions around the OpenStreetMap faculty polygon, not real addresses.
// Source: https://www.openstreetmap.org/way/400838866 (centre: 32.87008, -6.90407).
const center = { latitude: 32.87008, longitude: -6.90407 };
const names = [
    ["Amina", "Benali"], ["Youssef", "Saidi"], ["Salma", "Bouzid"], ["Mehdi", "Mansouri"],
    ["Hajar", "Amrani"], ["Karim", "Naciri"], ["Nadia", "El Idrissi"], ["Hamza", "Bennani"],
    ["Imane", "Haddad"], ["Ayoub", "Tazi"], ["Khadija", "Lahlou"], ["Anas", "Berrada"],
    ["Sara", "El Amrani"], ["Rachid", "Chraibi"], ["Maryam", "Benali"], ["Adil", "Saidi"],
    ["Asmae", "Ait Ali"], ["Yassine", "Mansouri"], ["Fatima", "Naciri"], ["Omar", "Bouzid"]
];
// Deliberately away from radius boundaries to avoid precision-dependent tests.
const distances = [400, 700, 1200, 1500, 1800, 2100, 2400, 2700, 2900, 3100,
    3300, 3500, 3700, 3900, 4100, 4300, 4500, 4700, 5050, 5100];
// Bearings reviewed against the OSM commune boundary; positions are still synthetic.
const bearings = [0, 138, 275, 53, 190, 328, 92, 243, 20, 87,
    295, 73, 279, 331, 80, 288, 50, 295, 313, 312];

function coordinates(index) {
    const earthRadius = 6371000;
    const angular = distances[index] / earthRadius;
    const bearing = bearings[index] * Math.PI / 180;
    const lat = center.latitude * Math.PI / 180;
    const lon = center.longitude * Math.PI / 180;
    const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) +
        Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
    const nextLon = lon + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
        Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
    return [Number((nextLon * 180 / Math.PI).toFixed(6)), Number((nextLat * 180 / Math.PI).toFixed(6))];
}

module.exports = { center, names, distances, coordinates };
