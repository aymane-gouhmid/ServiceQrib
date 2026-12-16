// Démonstration locale en lecture seule. Aucun accès à une collection d'identifiants.
// Exécution : mongosh --quiet mongodb://127.0.0.1:27017/local_services --file database/scripts/demo-nosql-readonly.js
function demoQueries(center = [-6.90407, 32.87008], radiusMeters = 10000) {
    if (!Array.isArray(center) || center.length !== 2 || !center.every(Number.isFinite) ||
        Math.abs(center[0]) > 180 || Math.abs(center[1]) > 90 ||
        !Number.isFinite(radiusMeters) || radiusMeters <= 0 || radiusMeters > 100000) throw new Error("Paramètres géographiques invalides");
    const earthRadiusMeters = 6378100;
    const nearPoint = { type: "Point", coordinates: center };
    return {
        near: { location: { $near: { $geometry: nearPoint, $maxDistance: radiusMeters } }, isPublished: true },
        geoNear: [{ $geoNear: { near: nearPoint, distanceField: "distanceMeters", maxDistance: radiusMeters,
            spherical: true, key: "location", query: { isPublished: true } } },
        { $project: { _id: 1, distanceMeters: 1 } }, { $sort: { distanceMeters: 1, _id: 1 } }],
        within: { location: { $geoWithin: { $centerSphere: [center, radiusMeters / earthRadiusMeters] } }, isPublished: true },
        filtered: [{ $match: { isPublished: true, "profession.name": "Menuisier", "availability.status": "available", "rating.average": { $gte: 4 } } },
            { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "owner" } },
            { $match: { owner: { $elemMatch: { role: "PROVIDER", isActive: true } } } },
            { $facet: { data: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }, { $project: { _id: 1 } }], count: [{ $count: "total" }] } }],
        ratings: [{ $match: { status: "published" } }, { $group: { _id: "$providerId", average: { $avg: "$score" }, count: { $sum: 1 } } },
            { $group: { _id: null, ratedProviders: { $sum: 1 }, reviews: { $sum: "$count" } } }, { $project: { _id: 0 } }],
        professions: [{ $group: { _id: "$profession.name", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]
    };
}

function runDemo(database) {
    if (database.getName() !== "local_services") throw new Error("Base refusée : local_services requis");
    const connection = database.getMongo().getURI();
    if (!/^mongodb:\/\/127\.0\.0\.1:27017(?:\/|\?|$)/.test(connection)) throw new Error("Serveur refusé : 127.0.0.1:27017 requis");
    const q = demoQueries(), providers = database.getCollection("providers"), reviews = database.getCollection("reviews");
    const nearby = providers.find(q.near, { _id: 1 }).toArray();
    const geo = providers.aggregate(q.geoNear).toArray();
    const within = providers.find(q.within, { _id: 1 }).toArray();
    const filtered = providers.aggregate(q.filtered).toArray()[0];
    const ratings = reviews.aggregate(q.ratings).toArray();
    const professionCounts = providers.aggregate(q.professions).toArray();
    const idSet = values => values.map(item => item._id.toString()).sort();
    const result = {
        database: database.getName(), center: [-6.90407, 32.87008], radiusMeters: 10000,
        nearCount: nearby.length, geoNearCount: geo.length, geoWithinCount: within.length,
        sameIds: JSON.stringify(idSet(nearby)) === JSON.stringify(idSet(geo)) && JSON.stringify(idSet(geo)) === JSON.stringify(idSet(within)),
        filteredTotal: filtered.count[0]?.total || 0, filteredPageCount: filtered.data.length,
        ratings: ratings[0] || { ratedProviders: 0, reviews: 0 }, professions: professionCounts
    };
    print(JSON.stringify(result));
    if (!result.sameIds) throw new Error("Résultats géographiques différents : examiner les limites et filtres");
}

if (typeof module !== "undefined") module.exports = { demoQueries, runDemo };
if (typeof db !== "undefined") runDemo(db);
