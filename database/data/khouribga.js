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
const distances = [400, 700, 1200, 1700, 2200, 2700, 3200, 3700, 4200, 4700,
    5200, 5700, 6200, 6700, 7200, 7700, 8200, 8700, 9200, 9700];

function coordinates(index) {
    const earthRadius = 6371000;
    const angular = distances[index] / earthRadius;
    const bearing = (index * 137.508 % 360) * Math.PI / 180;
    const lat = center.latitude * Math.PI / 180;
    const lon = center.longitude * Math.PI / 180;
    const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) +
        Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
    const nextLon = lon + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
        Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
    return [Number((nextLon * 180 / Math.PI).toFixed(6)), Number((nextLat * 180 / Math.PI).toFixed(6))];
}

module.exports = { center, names, distances, coordinates };
