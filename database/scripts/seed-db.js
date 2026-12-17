const path = require("node:path");

const backendPath = path.resolve(__dirname, "../../backend");

require(require.resolve("dotenv", {
    paths: [backendPath]
})).config({
    path: path.join(backendPath, ".env")
});

const {
    connectDB,
    closeDB
} = require("../../backend/src/config/database");

const professions = require("../data/professions");
const cities = require("../data/cities");

const {
    firstNames,
    lastNames
} = require("../data/names");

const CLIENT_COUNT = 20;
const PROVIDER_COUNT = 80;
const ADMIN_COUNT = 1;

const SEED_DOMAIN = "serviceqrib.test";
const SEED_PASSWORD_HASH = "!SEED_ACCOUNT_DISABLED!";

function formatNumber(number) {
    return String(number).padStart(3, "0");
}

function generateIdentity(index) {
    const firstName = firstNames[index % firstNames.length];

    const lastName = lastNames[
        Math.floor(index / firstNames.length) % lastNames.length
    ];

    return {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`
    };
}

function generateEmail(role, index) {
    return `${role.toLowerCase()}${formatNumber(index)}@${SEED_DOMAIN}`;
}

function generatePhone(index) {
    return `FICTIF-${formatNumber(index)}`;
}

function getAvailability(index) {
    const statuses = [
        "available",
        "available",
        "available",
        "busy",
        "unavailable"
    ];

    return statuses[index % statuses.length];
}

async function seedProfessions(db) {
    const collection = db.collection("professions");

    const now = new Date();

    const operations = professions.map(profession => ({
        updateOne: {
            filter: {
                slug: profession.slug
            },

            update: {
                $setOnInsert: {
                    name: profession.name,
                    slug: profession.slug,
                    isActive: true,
                    createdAt: now
                }
            },

            upsert: true
        }
    }));

    const result = await collection.bulkWrite(operations);

    console.log(
        `Professions: ${result.upsertedCount} inserted, ` +
        `${result.matchedCount} already existing`
    );

    return await collection.find({
        slug: {
            $in: professions.map(profession => profession.slug)
        }
    }).toArray();
}

function generateUsers() {
    const users = [];
    const now = new Date();

    const roles = [
        { role: "PROVIDER", count: PROVIDER_COUNT },
        { role: "CLIENT", count: CLIENT_COUNT },
        { role: "ADMIN", count: ADMIN_COUNT }
    ];

    let identityIndex = 0;

    for (const { role, count } of roles) {
        for (let i = 1; i <= count; i++) {
            const identity = generateIdentity(identityIndex);

            users.push({
                email: generateEmail(role, i),
                passwordHash: SEED_PASSWORD_HASH,
                role: role,
                profile: {
                    firstName: identity.firstName,
                    lastName: identity.lastName,
                    phone: generatePhone(identityIndex + 1)
                },
                isActive: true,
                createdAt: now,
                updatedAt: now
            });

            identityIndex++;
        }
    }

    return users;
}

async function seedUsers(db) {
    const collection = db.collection("users");

    const users = generateUsers();

    const operations = users.map(user => ({
        updateOne: {
            filter: {
                email: user.email
            },
            update: {
                $setOnInsert: user
            },
            upsert: true
        }
    }));

    const result = await collection.bulkWrite(operations);

    console.log(
        `Users: ${result.upsertedCount} inserted, ` +
        `${result.matchedCount} already existing`
    );

    return await collection.find({
        email: {
            $in: users.map(user => user.email)
        }
    }).toArray();
}

function generateLocation(city, index) {
    const earthRadius = 6371000;

    const distance = 500 + ((index * 1379) % 9500);

    const angle = ((index * 137.508) % 360) * Math.PI / 180;

    const latitude = city.latitude * Math.PI / 180;
    const longitude = city.longitude * Math.PI / 180;

    const angularDistance = distance / earthRadius;

    const newLatitude = Math.asin(
        Math.sin(latitude) * Math.cos(angularDistance) +
        Math.cos(latitude) * Math.sin(angularDistance) *
        Math.cos(angle)
    );

    const newLongitude = longitude + Math.atan2(
        Math.sin(angle) * Math.sin(angularDistance) *
        Math.cos(latitude),

        Math.cos(angularDistance) -
        Math.sin(latitude) * Math.sin(newLatitude)
    );

    return {
        type: "Point",
        coordinates: [
            Number((newLongitude * 180 / Math.PI).toFixed(6)),
            Number((newLatitude * 180 / Math.PI).toFixed(6))
        ]
    };
}

function generateProviders(users, storedProfessions) {
    const providers = [];
    const now = new Date();

    const usersByEmail = new Map(
        users.map(user => [user.email, user])
    );

    const professionsBySlug = new Map(
        storedProfessions.map(profession => [
            profession.slug,
            profession
        ])
    );

    let providerIndex = 0;

    for (const city of cities) {
        for (let i = 0; i < city.providerCount; i++) {
            const email = generateEmail(
                "PROVIDER",
                providerIndex + 1
            );

            const user = usersByEmail.get(email);

            const professionSource = professions[
                providerIndex % professions.length
            ];

            const profession = professionsBySlug.get(
                professionSource.slug
            );

            if (!user || user.role !== "PROVIDER" || !profession) {
                throw new Error(
                    `Missing or invalid reference for provider: ${email}`
                );
            }

            providers.push({
                userId: user._id,

                fullName: `${user.profile.firstName} ${user.profile.lastName}`,

                profession: {
                    id: profession._id,
                    name: profession.name
                },

                description:
                    `Services de ${profession.name.toLowerCase()} ` +
                    `à ${city.name} et ses environs.`,

                contact: {
                    phone: user.profile.phone,
                    email: user.email
                },

                location: generateLocation(city, i),

                address: {
                    city: city.name,
                    region: city.region
                },

                rating: {
                    average: null,
                    count: 0
                },

                availability: {
                    status: getAvailability(providerIndex),
                    updatedAt: now
                },

                isPublished: true,

                createdAt: now,
                updatedAt: now
            });

            providerIndex++;
        }
    }

    if (providers.length !== PROVIDER_COUNT) {
        throw new Error(
            `Expected ${PROVIDER_COUNT} providers, ` +
            `generated ${providers.length}`
        );
    }

    return providers;
}

async function seedProviders(db, users, storedProfessions) {
    const collection = db.collection("providers");

    const providers = generateProviders(
        users,
        storedProfessions
    );

    const operations = providers.map(provider => ({
        updateOne: {
            filter: {
                userId: provider.userId
            },
            update: {
                $setOnInsert: provider
            },
            upsert: true
        }
    }));

    const result = await collection.bulkWrite(operations);

    console.log(
        `Providers: ${result.upsertedCount} inserted, ` +
        `${result.matchedCount} already existing`
    );

    return await collection.find({
        userId: {
            $in: providers.map(provider => provider.userId)
        }
    }).toArray();
}

function generateReviews(users, storedProviders) {
    const reviews = [];
    const now = new Date();

    const clients = users
        .filter(user => user.role === "CLIENT")
        .sort((a, b) => a.email.localeCompare(b.email));

    const providers = [...storedProviders].sort(
        (a, b) => a.contact.email.localeCompare(b.contact.email)
    );

    const comments = {
        1: "Service insatisfaisant.",
        2: "Service à améliorer.",
        3: "Service acceptable.",
        4: "Bon service, prestataire sérieux.",
        5: "Excellent service, je recommande."
    };

    if (clients.length !== CLIENT_COUNT) {
        throw new Error("Invalid number of clients");
    }

    if (providers.length !== PROVIDER_COUNT) {
        throw new Error("Invalid number of providers");
    }

    for (let i = 0; i < providers.length; i++) {
        const provider = providers[i];

        const reviewCount = i % 7;

        for (let j = 0; j < reviewCount; j++) {
            const client = clients[
                (i * 3 + j) % clients.length
            ];

            const score = 1 + ((i * 7 + j * 3) % 5);

            let status = "published";

            if ((i + j) % 11 === 0) {
                status = "rejected";
            } else if ((i + j) % 7 === 0) {
                status = "pending";
            }

            reviews.push({
                providerId: provider._id,
                clientId: client._id,
                score: score,
                comment: comments[score],
                status: status,
                createdAt: now,
                updatedAt: now
            });
        }
    }

    return reviews;
}

async function seedReviews(db, users, storedProviders) {
    const collection = db.collection("reviews");

    const reviews = generateReviews(
        users,
        storedProviders
    );

    const operations = reviews.map(review => ({
        updateOne: {
            filter: {
                providerId: review.providerId,
                clientId: review.clientId
            },
            update: {
                $setOnInsert: review
            },
            upsert: true
        }
    }));

    const result = await collection.bulkWrite(operations);

    console.log(
        `Reviews: ${result.upsertedCount} inserted, ` +
        `${result.matchedCount} already existing`
    );
}

async function updateProviderRatings(db, storedProviders) {
    const reviewsCollection = db.collection("reviews");
    const providersCollection = db.collection("providers");

    const providerIds = storedProviders.map(
        provider => provider._id
    );

    const ratings = await reviewsCollection.aggregate([
        {
            $match: {
                providerId: {
                    $in: providerIds
                },
                status: "published"
            }
        },
        {
            $group: {
                _id: "$providerId",
                average: {
                    $avg: "$score"
                },
                count: {
                    $sum: 1
                }
            }
        },
        {
            $project: {
                average: {
                    $round: ["$average", 2]
                },
                count: 1
            }
        }
    ]).toArray();

    const ratingsByProvider = new Map(
        ratings.map(rating => [
            rating._id.toString(),
            rating
        ])
    );

    const now = new Date();

    const operations = storedProviders.map(provider => {
        const rating = ratingsByProvider.get(
            provider._id.toString()
        );

        const average = rating ? rating.average : null;
        const count = rating ? rating.count : 0;

        return {
            updateOne: {
                filter: {
                    _id: provider._id,
                    $or: [
                        {
                            "rating.average": {
                                $ne: average
                            }
                        },
                        {
                            "rating.count": {
                                $ne: count
                            }
                        }
                    ]
                },
                update: {
                    $set: {
                        "rating.average": average,
                        "rating.count": count,
                        updatedAt: now
                    }
                }
            }
        };
    });

    const result = await providersCollection.bulkWrite(
        operations
    );

    console.log(
        `Ratings: ${result.modifiedCount} providers updated`
    );
}

function validateSeedEnvironment() {
    const allowedDatabases = {
        development: ["local_services"],
        test: [
            "local_services_test",
            "local_services_integration_test",
            "serviceqrib_final_delivery_test"
        ]
    };

    const allowedUris = [
        "mongodb://127.0.0.1:27017",
        "mongodb://localhost:27017"
    ];

    const environment = process.env.NODE_ENV;
    const databaseName = process.env.MONGODB_DB_NAME;
    const uri = process.env.MONGODB_URI;

    if (!Object.hasOwn(allowedDatabases, environment)) {
        throw new Error(
            "Seeding is only allowed in development or test environments"
        );
    }

    if (!allowedDatabases[environment].includes(databaseName)) {
        throw new Error(
            "Seeding is not allowed for this database"
        );
    }

    if (databaseName === "serviceqrib_final_delivery_test" &&
        !process.argv.includes("--confirm-isolated-delivery-test")) {
        throw new Error("Isolated delivery test requires explicit confirmation");
    }

    if (!allowedUris.includes(uri)) {
        throw new Error(
            "Seeding is only allowed on the configured local MongoDB server"
        );
    }
}

async function seedDatabase() {
    try {
        validateSeedEnvironment();

        const db = await connectDB();

        console.log("\nStarting ServiceQrib database seeding...\n");

        const storedProfessions = await seedProfessions(db);

        const users = await seedUsers(db);

        const storedProviders = await seedProviders(
            db,
            users,
            storedProfessions
        );

        await seedReviews(
            db,
            users,
            storedProviders
        );

        await updateProviderRatings(
            db,
            storedProviders
        );

        console.log("\nDatabase seeding completed successfully.");

    } catch (error) {
        console.error(
            "\nDatabase seeding failed:",
            error.message
        );

        process.exitCode = 1;

    } finally {
        await closeDB();
    }
}

seedDatabase();
