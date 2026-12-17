const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { MongoClient, ObjectId } = require("mongodb");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "../../..");

const MONGODB_URI = "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = "local_services_integration_test";

const TEST_ENV = {
    ...process.env,
    NODE_ENV: "test",
    MONGODB_URI: MONGODB_URI,
    MONGODB_DB_NAME: TEST_DB_NAME
};

let client;
let db;

function assertSafeTestDatabase() {
    if (TEST_ENV.NODE_ENV !== "test") {
        throw new Error(
            "Integration tests require the test environment"
        );
    }

    if (
        TEST_DB_NAME !== "local_services_integration_test" ||
        TEST_ENV.MONGODB_DB_NAME !== TEST_DB_NAME
    ) {
        throw new Error(
            "Integration tests require a dedicated test database"
        );
    }

    if (
        MONGODB_URI !== "mongodb://127.0.0.1:27017" ||
        TEST_ENV.MONGODB_URI !== MONGODB_URI
    ) {
        throw new Error(
            "Integration tests require a local MongoDB server"
        );
    }

    if (db && db.databaseName !== TEST_DB_NAME) {
        throw new Error(
            "Connected database does not match the integration database"
        );
    }
}

function runScript(scriptName, scenario = "normal") {
    assertSafeTestDatabase();

    const allowedScripts = [
        "init-db.js",
        "seed-db.js"
    ];

    if (!allowedScripts.includes(scriptName)) {
        throw new Error(
            "Unauthorized database script"
        );
    }

    const scenarios = {
        normal: {},

        production: {
            NODE_ENV: "production"
        },

        forbiddenDatabase: {
            MONGODB_DB_NAME: "serviceqrib_forbidden_test"
        },

        unconfirmedDeliveryDatabase: {
            MONGODB_DB_NAME: "serviceqrib_final_delivery_test"
        },

        invalidEnvironmentDatabase: {
            NODE_ENV: "development"
        },

        forbiddenUri: {
            MONGODB_URI: "mongodb://127.0.0.1:27018"
        }
    };

    if (!Object.hasOwn(scenarios, scenario)) {
        throw new Error(
            "Unauthorized test scenario"
        );
    }

    if (
        scriptName === "init-db.js" &&
        scenario !== "normal"
    ) {
        throw new Error(
            "Only the normal scenario is allowed for initialization"
        );
    }

    const scriptPath = path.join(
        ROOT_DIR,
        "database",
        "scripts",
        scriptName
    );

    const result = spawnSync(
        process.execPath,
        [scriptPath],
        {
            cwd: ROOT_DIR,
            env: {
                ...TEST_ENV,
                ...scenarios[scenario]
            },
            encoding: "utf8",
            timeout: 60000
        }
    );

    if (result.error) {
        throw result.error;
    }

    return result;
}

async function captureDatabaseDocuments() {
    assertSafeTestDatabase();

    const collections = await db
        .listCollections({}, { nameOnly: true })
        .toArray();

    const collectionNames = collections
        .map(collection => collection.name)
        .sort();

    const snapshot = {};

    for (const collectionName of collectionNames) {
        snapshot[collectionName] = await db
            .collection(collectionName)
            .find({})
            .sort({ _id: 1 })
            .toArray();
    }

    return snapshot;
}

async function captureDatabaseStructure() {
    assertSafeTestDatabase();

    const collections = await db
        .listCollections()
        .toArray();

    collections.sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    const snapshot = {};

    for (const collection of collections) {
        const indexes = await db
            .collection(collection.name)
            .indexes();

        indexes.sort(
            (a, b) => a.name.localeCompare(b.name)
        );

        snapshot[collection.name] = {
            validator: collection.options.validator,
            validationLevel: collection.options.validationLevel,
            validationAction: collection.options.validationAction,
            indexes: indexes
        };
    }

    return snapshot;
}

before(async () => {
    assertSafeTestDatabase();

    client = new MongoClient(MONGODB_URI, {
        serverSelectionTimeoutMS: 5000
    });

    await client.connect();

    db = client.db(TEST_DB_NAME);

    assertSafeTestDatabase();

    await db.command({ ping: 1 });

    const initResult = runScript("init-db.js");

    assert.equal(
        initResult.status,
        0,
        initResult.stderr || initResult.stdout
    );

    const seedResult = runScript("seed-db.js");

    assert.equal(
        seedResult.status,
        0,
        seedResult.stderr || seedResult.stdout
    );

    // Do not erase sessions from other runs: the seed fixture must be empty.
    assert.equal(
        await db.collection("refresh_tokens").countDocuments(),
        0,
        "The dedicated test database must not contain existing sessions"
    );
});

after(async () => {
    if (client) {
        await client.close();
    }
});

test("Should connect to the dedicated integration database", async () => {
    assert.equal(db.databaseName, TEST_DB_NAME);

    const result = await db.command({ ping: 1 });

    assert.equal(result.ok, 1);
});

describe("Database structure", () => {
    test("Should contain the five required collections", async () => {
        const collections = await db
            .listCollections({}, { nameOnly: true })
            .toArray();

        const actualNames = collections
            .map(collection => collection.name)
            .sort();

        const expectedNames = [
            "users",
            "professions",
            "providers",
            "reviews",
            "refresh_tokens"
        ].sort();

        assert.deepEqual(actualNames, expectedNames);
    });

    test("Should enforce JSON Schema validation on all collections", async () => {
        const collections = await db
            .listCollections()
            .toArray();

        assert.equal(collections.length, 5);

        for (const collection of collections) {
            const options = collection.options;

            assert.ok(
                options.validator?.$jsonSchema,
                `Missing JSON Schema for ${collection.name}`
            );

            assert.equal(
                options.validationLevel,
                "strict"
            );

            assert.equal(
                options.validationAction,
                "error"
            );
        }
    });

    test("Should contain all required indexes", async () => {
        const expectedIndexes = require(
            "../../../database/scripts/indexes"
        );

        let totalIndexes = 0;

        for (const [collectionName, definitions] of
            Object.entries(expectedIndexes)) {

            const actualIndexes = await db
                .collection(collectionName)
                .indexes();

            totalIndexes += actualIndexes.length;

            assert.equal(
                actualIndexes.length,
                definitions.length + 1
            );

            for (const definition of definitions) {
                const actualIndex = actualIndexes.find(
                    index => index.name === definition.name
                );

                assert.ok(
                    actualIndex,
                    `Missing index: ${definition.name}`
                );

                assert.deepEqual(
                    Object.entries(actualIndex.key),
                    Object.entries(definition.key)
                );

                assert.equal(
                    Boolean(actualIndex.unique),
                    Boolean(definition.unique)
                );

                if (definition.collation) {
                    assert.equal(actualIndex.collation.locale, definition.collation.locale);
                    assert.equal(actualIndex.collation.strength, definition.collation.strength);
                }
            }
        }

        assert.equal(totalIndexes, 17);
    });

    test("Should contain a 2dsphere index on provider locations", async () => {
        const indexes = await db
            .collection("providers")
            .indexes();

        const geoIndex = indexes.find(
            index => index.name === "idx_providers_location"
        );

        assert.ok(geoIndex);

        assert.deepEqual(
            geoIndex.key,
            { location: "2dsphere" }
        );
    });
});

describe("Seed data quantities", () => {
    test("Should contain the expected number of documents", async () => {
        const expectedCounts = {
            users: 101,
            professions: 10,
            providers: 80,
            reviews: 234,
            refresh_tokens: 0
        };

        let totalDocuments = 0;

        for (const [collectionName, expectedCount] of
            Object.entries(expectedCounts)) {

            const actualCount = await db
                .collection(collectionName)
                .countDocuments();

            assert.equal(
                actualCount,
                expectedCount,
                `Unexpected document count in ${collectionName}`
            );

            totalDocuments += actualCount;
        }

        assert.equal(totalDocuments, 425);
    });

    test("Should contain the expected number of users per role", async () => {
        const users = db.collection("users");

        const providers = await users.countDocuments({
            role: "PROVIDER"
        });

        const clients = await users.countDocuments({
            role: "CLIENT"
        });

        const admins = await users.countDocuments({
            role: "ADMIN"
        });

        assert.equal(providers, 80);
        assert.equal(clients, 20);
        assert.equal(admins, 1);
    });
});

describe("Seed data distribution", () => {
    test("Should distribute providers across the six expected cities", async () => {
        const distribution = await db
            .collection("providers")
            .aggregate([
                {
                    $group: {
                        _id: "$address.city",
                        total: { $sum: 1 }
                    }
                }
            ])
            .toArray();

        const actualDistribution = Object.fromEntries(
            distribution.map(item => [
                item._id,
                item.total
            ])
        );

        const expectedDistribution = {
            Casablanca: 24,
            Rabat: 16,
            Marrakech: 14,
            "Fès": 10,
            Agadir: 8,
            Tanger: 8
        };

        assert.deepEqual(
            actualDistribution,
            expectedDistribution
        );
    });

    test("Should distribute providers equally across the ten professions", async () => {
        const distribution = await db
            .collection("providers")
            .aggregate([
                {
                    $group: {
                        _id: "$profession.name",
                        total: { $sum: 1 }
                    }
                }
            ])
            .toArray();

        const actualDistribution = Object.fromEntries(
            distribution.map(item => [
                item._id,
                item.total
            ])
        );

        const expectedDistribution = {
            "Plombier": 8,
            "Électricien": 8,
            "Menuisier": 8,
            "Peintre": 8,
            "Maçon": 8,
            "Jardinier": 8,
            "Serrurier": 8,
            "Technicien informatique": 8,
            "Réparateur électroménager": 8,
            "Technicien climatisation": 8
        };

        assert.deepEqual(
            actualDistribution,
            expectedDistribution
        );
    });
});

describe("Referential integrity", () => {
    test("Should link every provider to an active PROVIDER user", async () => {
        const invalidProviders = await db
            .collection("providers")
            .aggregate([
                {
                    $lookup: {
                        from: "users",
                        localField: "userId",
                        foreignField: "_id",
                        as: "user"
                    }
                },
                {
                    $match: {
                        user: {
                            $not: {
                                $elemMatch: {
                                    role: "PROVIDER",
                                    isActive: true
                                }
                            }
                        }
                    }
                }
            ])
            .toArray();

        assert.deepEqual(invalidProviders, []);
    });

    test("Should link every provider to a valid active profession", async () => {
        const invalidProviders = await db
            .collection("providers")
            .aggregate([
                {
                    $lookup: {
                        from: "professions",
                        localField: "profession.id",
                        foreignField: "_id",
                        as: "storedProfession"
                    }
                },
                {
                    $match: {
                        $expr: {
                            $or: [
                                {
                                    $ne: [
                                        { $size: "$storedProfession" },
                                        1
                                    ]
                                },
                                {
                                    $ne: [
                                        {
                                            $arrayElemAt: [
                                                "$storedProfession.isActive",
                                                0
                                            ]
                                        },
                                        true
                                    ]
                                },
                                {
                                    $ne: [
                                        {
                                            $arrayElemAt: [
                                                "$storedProfession.name",
                                                0
                                            ]
                                        },
                                        "$profession.name"
                                    ]
                                }
                            ]
                        }
                    }
                }
            ])
            .toArray();

        assert.deepEqual(invalidProviders, []);
    });

    test("Should link every review to an existing provider", async () => {
        const invalidReviews = await db
            .collection("reviews")
            .aggregate([
                {
                    $lookup: {
                        from: "providers",
                        localField: "providerId",
                        foreignField: "_id",
                        as: "provider"
                    }
                },
                {
                    $match: {
                        provider: { $size: 0 }
                    }
                }
            ])
            .toArray();

        assert.deepEqual(invalidReviews, []);
    });

    test("Should link every review to an existing CLIENT user", async () => {
        const invalidReviews = await db
            .collection("reviews")
            .aggregate([
                {
                    $lookup: {
                        from: "users",
                        localField: "clientId",
                        foreignField: "_id",
                        as: "client"
                    }
                },
                {
                    $match: {
                        client: {
                            $not: {
                                $elemMatch: {
                                    role: "CLIENT"
                                }
                            }
                        }
                    }
                }
            ])
            .toArray();

        assert.deepEqual(invalidReviews, []);
    });
});

describe("Rating consistency", () => {
    test("Should contain the expected review status distribution", async () => {
        const distribution = await db
            .collection("reviews")
            .aggregate([
                {
                    $group: {
                        _id: "$status",
                        total: { $sum: 1 }
                    }
                }
            ])
            .toArray();

        const actualDistribution = Object.fromEntries(
            distribution.map(item => [
                item._id,
                item.total
            ])
        );

        assert.deepEqual(actualDistribution, {
            published: 183,
            pending: 30,
            rejected: 21
        });
    });

    test("Should contain 67 rated and 13 unrated providers", async () => {
        const providers = db.collection("providers");

        const ratedProviders = await providers.countDocuments({
            "rating.count": { $gt: 0 },
            "rating.average": {
                $gte: 1,
                $lte: 5
            }
        });

        const unratedProviders = await providers.countDocuments({
            "rating.count": 0,
            "rating.average": null
        });

        assert.equal(ratedProviders, 67);
        assert.equal(unratedProviders, 13);
    });

    test("Should calculate ratings using only published reviews", async () => {
        const invalidRatings = await db
            .collection("providers")
            .aggregate([
                {
                    $lookup: {
                        from: "reviews",
                        let: {
                            currentProviderId: "$_id"
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $eq: [
                                            "$providerId",
                                            "$$currentProviderId"
                                        ]
                                    },
                                    status: "published"
                                }
                            },
                            {
                                $group: {
                                    _id: null,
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
                                    _id: 0,
                                    average: {
                                        $round: ["$average", 2]
                                    },
                                    count: 1
                                }
                            }
                        ],
                        as: "calculatedRating"
                    }
                },
                {
                    $set: {
                        expectedAverage: {
                            $ifNull: [
                                {
                                    $arrayElemAt: [
                                        "$calculatedRating.average",
                                        0
                                    ]
                                },
                                null
                            ]
                        },
                        expectedCount: {
                            $ifNull: [
                                {
                                    $arrayElemAt: [
                                        "$calculatedRating.count",
                                        0
                                    ]
                                },
                                0
                            ]
                        }
                    }
                },
                {
                    $match: {
                        $expr: {
                            $or: [
                                {
                                    $ne: [
                                        "$rating.average",
                                        "$expectedAverage"
                                    ]
                                },
                                {
                                    $ne: [
                                        "$rating.count",
                                        "$expectedCount"
                                    ]
                                }
                            ]
                        }
                    }
                },
                {
                    $project: {
                        fullName: 1,
                        rating: 1,
                        expectedAverage: 1,
                        expectedCount: 1
                    }
                }
            ])
            .toArray();

        assert.deepEqual(invalidRatings, []);
    });
});

describe("Document validation", () => {
    test("Should reject a user with an invalid role", async () => {
        assertSafeTestDatabase();

        const users = db.collection("users");

        const originalUser = await users.findOne({
            role: "PROVIDER"
        });

        assert.ok(originalUser);

        try {
            await assert.rejects(
                () => users.updateOne(
                    { _id: originalUser._id },
                    {
                        $set: {
                            role: "SUPERADMIN"
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedUser = await users.findOne({
                _id: originalUser._id
            });

            assert.deepEqual(
                updatedUser,
                originalUser
            );
        } finally {
            await users.updateOne(
                { _id: originalUser._id },
                {
                    $set: {
                        role: originalUser.role
                    }
                }
            );
        }
    });

        test("Should reject a profession with an invalid slug", async () => {
        assertSafeTestDatabase();

        const professions = db.collection("professions");

        const originalProfession = await professions.findOne({
            slug: "plombier"
        });

        assert.ok(originalProfession);

        try {
            await assert.rejects(
                () => professions.updateOne(
                    { _id: originalProfession._id },
                    {
                        $set: {
                            slug: "Profession Test"
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedProfession = await professions.findOne({
                _id: originalProfession._id
            });

            assert.deepEqual(
                updatedProfession,
                originalProfession
            );
        } finally {
            await professions.updateOne(
                { _id: originalProfession._id },
                {
                    $set: {
                        slug: originalProfession.slug
                    }
                }
            );
        }
    });

        test("Should reject invalid provider GeoJSON coordinates", async () => {
        assertSafeTestDatabase();

        const providers = db.collection("providers");
        const originalProvider = await providers.findOne({});

        assert.ok(originalProvider);

        try {
            await assert.rejects(
                () => providers.updateOne(
                    { _id: originalProvider._id },
                    {
                        $set: {
                            "location.coordinates": [200, 33.5731]
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedProvider = await providers.findOne({
                _id: originalProvider._id
            });

            assert.deepEqual(
                updatedProvider,
                originalProvider
            );
        } finally {
            await providers.updateOne(
                { _id: originalProvider._id },
                {
                    $set: {
                        location: originalProvider.location
                    }
                }
            );
        }
    });

    test("Should reject an inconsistent provider rating", async () => {
        assertSafeTestDatabase();

        const providers = db.collection("providers");
        const originalProvider = await providers.findOne({});

        assert.ok(originalProvider);

        try {
            await assert.rejects(
                () => providers.updateOne(
                    { _id: originalProvider._id },
                    {
                        $set: {
                            rating: {
                                average: 4.5,
                                count: 0
                            }
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedProvider = await providers.findOne({
                _id: originalProvider._id
            });

            assert.deepEqual(
                updatedProvider,
                originalProvider
            );
        } finally {
            await providers.updateOne(
                { _id: originalProvider._id },
                {
                    $set: {
                        rating: originalProvider.rating
                    }
                }
            );
        }
    });

    test("Should reject an invalid provider availability status", async () => {
        assertSafeTestDatabase();

        const providers = db.collection("providers");
        const originalProvider = await providers.findOne({});

        assert.ok(originalProvider);

        try {
            await assert.rejects(
                () => providers.updateOne(
                    { _id: originalProvider._id },
                    {
                        $set: {
                            "availability.status": "unknown"
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedProvider = await providers.findOne({
                _id: originalProvider._id
            });

            assert.deepEqual(
                updatedProvider,
                originalProvider
            );
        } finally {
            await providers.updateOne(
                { _id: originalProvider._id },
                {
                    $set: {
                        availability: originalProvider.availability
                    }
                }
            );
        }
    });

        test("Should reject a review with an invalid score", async () => {
        assertSafeTestDatabase();

        const reviews = db.collection("reviews");

        const originalReview = await reviews.findOne({});

        assert.ok(originalReview);

        try {
            await assert.rejects(
                () => reviews.updateOne(
                    { _id: originalReview._id },
                    {
                        $set: {
                            score: 6
                        }
                    }
                ),
                { code: 121 }
            );

            const updatedReview = await reviews.findOne({
                _id: originalReview._id
            });

            assert.deepEqual(
                updatedReview,
                originalReview
            );
        } finally {
            await reviews.updateOne(
                { _id: originalReview._id },
                {
                    $set: {
                        score: originalReview.score
                    }
                }
            );
        }
    });

        test("Should reject a refresh token with an invalid expiration date", async () => {
        assertSafeTestDatabase();

        const refreshTokens = db.collection("refresh_tokens");
        const users = db.collection("users");

        const user = await users.findOne({
            role: "CLIENT"
        });

        assert.ok(user);

        const tokenId = new ObjectId();

        const invalidToken = {
            _id: tokenId,
            userId: user._id,
            tokenHash: `!VALIDATION_TEST_${tokenId.toHexString()}!`,
            familyId: new ObjectId(),
            replacedByTokenId: null,
            expiresAt: "2027-01-01",
            revokedAt: null,
            createdAt: new Date()
        };

        try {
            await assert.rejects(
                () => refreshTokens.insertOne(invalidToken),
                { code: 121 }
            );

            const insertedToken = await refreshTokens.findOne({
                _id: tokenId
            });

            assert.equal(insertedToken, null);

            const totalTokens = await refreshTokens.countDocuments();

            assert.equal(totalTokens, 0);
        } finally {
            await refreshTokens.deleteOne({
                _id: tokenId
            });
        }
    });
});

describe("Unique constraints", () => {
    async function assertDuplicateRejected(
        collectionName,
        originalDocument,
        indexName
    ) {
        assertSafeTestDatabase();

        const collection = db.collection(collectionName);

        assert.ok(originalDocument);

        const duplicateId = new ObjectId();

        const duplicateDocument = {
            ...originalDocument,
            _id: duplicateId
        };

        const countBefore = await collection.countDocuments();

        try {
            await assert.rejects(
                () => collection.insertOne(duplicateDocument),
                error => {
                    assert.equal(error.code, 11000);
                    assert.ok(error.message.includes(indexName));

                    return true;
                }
            );

            const insertedDocument = await collection.findOne({
                _id: duplicateId
            });

            assert.equal(insertedDocument, null);

            assert.equal(
                await collection.countDocuments(),
                countBefore
            );

            const storedOriginal = await collection.findOne({
                _id: originalDocument._id
            });

            assert.deepEqual(
                storedOriginal,
                originalDocument
            );
        } finally {
            await collection.deleteOne({
                _id: duplicateId
            });
        }
    }

    test("Should reject duplicate user emails", async () => {
        const originalUser = await db
            .collection("users")
            .findOne({
                email: "provider001@serviceqrib.test"
            });

        await assertDuplicateRejected(
            "users",
            originalUser,
            "idx_users_email"
        );
    });

    test("Should reject duplicate profession slugs", async () => {
        const originalProfession = await db
            .collection("professions")
            .findOne({
                slug: "plombier"
            });

        await assertDuplicateRejected(
            "professions",
            originalProfession,
            "idx_professions_slug"
        );
    });

    test("Should reject duplicate provider user IDs", async () => {
        const originalProvider = await db
            .collection("providers")
            .findOne({});

        await assertDuplicateRejected(
            "providers",
            originalProvider,
            "idx_providers_user_id"
        );
    });

    test("Should reject duplicate provider-client reviews", async () => {
        const originalReview = await db
            .collection("reviews")
            .findOne({});

        await assertDuplicateRejected(
            "reviews",
            originalReview,
            "idx_reviews_provider_client"
        );
    });

    test("Should reject duplicate refresh token hashes", async () => {
        assertSafeTestDatabase();

        const refreshTokens = db.collection("refresh_tokens");

        const user = await db
            .collection("users")
            .findOne({
                role: "CLIENT"
            });

        assert.ok(user);

        const tokenId = new ObjectId();

        const originalToken = {
            _id: tokenId,
            userId: user._id,
            tokenHash: `!UNIQUENESS_TEST_${tokenId.toHexString()}!`,
            familyId: new ObjectId(),
            replacedByTokenId: null,
            expiresAt: new Date(Date.now() + 3600000),
            revokedAt: null,
            createdAt: new Date()
        };

        assert.equal(
            await refreshTokens.countDocuments(),
            0
        );

        try {
            await refreshTokens.insertOne(originalToken);

            await assertDuplicateRejected(
                "refresh_tokens",
                originalToken,
                "idx_refresh_tokens_hash"
            );
        } finally {
            await refreshTokens.deleteOne({
                _id: tokenId
            });
        }

        assert.equal(
            await refreshTokens.countDocuments(),
            0
        );
    });
});

describe("Script idempotence", () => {
    test("Should initialize the database without modifying existing data or structure", async () => {
        assertSafeTestDatabase();

        const documentsBefore =
            await captureDatabaseDocuments();

        const structureBefore =
            await captureDatabaseStructure();

        const initResult = runScript("init-db.js");

        assert.equal(
            initResult.status,
            0,
            initResult.stderr || initResult.stdout
        );

        const documentsAfter =
            await captureDatabaseDocuments();

        const structureAfter =
            await captureDatabaseStructure();

        assert.deepEqual(
            documentsAfter,
            documentsBefore,
            "Database documents changed after initialization"
        );

        assert.deepEqual(
            structureAfter,
            structureBefore,
            "Database structure changed after initialization"
        );
    });

        test("Should seed the database without modifying existing data or structure", async () => {
        assertSafeTestDatabase();

        const documentsBefore =
            await captureDatabaseDocuments();

        const structureBefore =
            await captureDatabaseStructure();

        const seedResult = runScript("seed-db.js");

        assert.equal(
            seedResult.status,
            0,
            seedResult.stderr || seedResult.stdout
        );

        const documentsAfter =
            await captureDatabaseDocuments();

        const structureAfter =
            await captureDatabaseStructure();

        assert.deepEqual(
            documentsAfter,
            documentsBefore,
            "Database documents changed after seeding"
        );

        assert.deepEqual(
            structureAfter,
            structureBefore,
            "Database structure changed after seeding"
        );
    });
});

describe("Geospatial queries", () => {
    test("Should contain valid GeoJSON locations for all providers", async () => {
        const providers = await db
            .collection("providers")
            .find({})
            .toArray();

        assert.equal(providers.length, 80);

        for (const provider of providers) {
            const location = provider.location;

            assert.ok(
                location,
                `Missing location for ${provider.fullName}`
            );

            assert.equal(location.type, "Point");

            assert.ok(
                Array.isArray(location.coordinates)
            );

            assert.equal(
                location.coordinates.length,
                2
            );

            const [longitude, latitude] =
                location.coordinates;

            assert.ok(Number.isFinite(longitude));
            assert.ok(Number.isFinite(latitude));

            assert.ok(
                longitude >= -180 && longitude <= 180,
                `Invalid longitude for ${provider.fullName}`
            );

            assert.ok(
                latitude >= -90 && latitude <= 90,
                `Invalid latitude for ${provider.fullName}`
            );
        }
    });

        test("Should find nearby published providers using $near", async () => {
        const providers = db.collection("providers");

        const nearbyProviders = await providers
            .find({
                location: {
                    $near: {
                        $geometry: {
                            type: "Point",
                            coordinates: [-7.5898, 33.5731]
                        },
                        $maxDistance: 5000
                    }
                },
                isPublished: true
            })
            .toArray();

        assert.equal(
            nearbyProviders.length,
            15
        );

        for (const provider of nearbyProviders) {
            assert.equal(
                provider.isPublished,
                true
            );

            assert.equal(
                provider.address.city,
                "Casablanca"
            );
        }

        const firstProvider = nearbyProviders[0];

        assert.equal(
            firstProvider.fullName,
            "Mohamed El Idrissi"
        );

        assert.equal(
            firstProvider.profession.name,
            "Plombier"
        );
    });

        test("Should calculate provider distances using $geoNear", async () => {
        const providers = db.collection("providers");

        const nearbyProviders = await providers
            .aggregate([
                {
                    $geoNear: {
                        near: {
                            type: "Point",
                            coordinates: [-7.5898, 33.5731]
                        },
                        distanceField: "distance",
                        maxDistance: 5000,
                        spherical: true,
                        key: "location",
                        query: {
                            isPublished: true
                        }
                    }
                }
            ])
            .toArray();

        assert.equal(
            nearbyProviders.length,
            15
        );

        for (const provider of nearbyProviders) {
            assert.equal(
                provider.isPublished,
                true
            );

            assert.equal(
                provider.address.city,
                "Casablanca"
            );

            assert.ok(
                Number.isFinite(provider.distance)
            );

            assert.ok(
                provider.distance >= 0
            );

            assert.ok(
                provider.distance <= 5000
            );
        }

        for (let i = 1; i < nearbyProviders.length; i++) {
            assert.ok(
                nearbyProviders[i - 1].distance <=
                nearbyProviders[i].distance,
                "Providers are not sorted by distance"
            );
        }

        const firstProvider = nearbyProviders[0];

        assert.equal(
            firstProvider.fullName,
            "Mohamed El Idrissi"
        );

        assert.ok(
            Math.abs(firstProvider.distance - 500.60) < 1,
            "Unexpected distance for the nearest provider"
        );
    });

        test("Should return consistent results between $near and $geoNear", async () => {
        const providers = db.collection("providers");

        const referencePoint = {
            type: "Point",
            coordinates: [-7.5898, 33.5731]
        };

        const radius = 5000;

        const nearResults = await providers
            .find({
                location: {
                    $near: {
                        $geometry: referencePoint,
                        $maxDistance: radius
                    }
                },
                isPublished: true
            })
            .toArray();

        const geoNearResults = await providers
            .aggregate([
                {
                    $geoNear: {
                        near: referencePoint,
                        distanceField: "distance",
                        maxDistance: radius,
                        spherical: true,
                        key: "location",
                        query: {
                            isPublished: true
                        }
                    }
                }
            ])
            .toArray();

        assert.equal(nearResults.length, 15);

        assert.equal(
            geoNearResults.length,
            nearResults.length
        );

        const nearIds = nearResults.map(
            provider => provider._id.toHexString()
        );

        const geoNearIds = geoNearResults.map(
            provider => provider._id.toHexString()
        );

        assert.deepEqual(
            nearIds,
            geoNearIds,
            "$near and $geoNear returned different results"
        );
    });

        test("Should return consistent results for different search radii", async () => {
        const providers = db.collection("providers");

        const referencePoint = {
            type: "Point",
            coordinates: [-7.5898, 33.5731]
        };

        const scenarios = [
            { radius: 1000, expectedCount: 4 },
            { radius: 5000, expectedCount: 15 },
            { radius: 10000, expectedCount: 24 }
        ];

        let previousIds = [];

        for (const scenario of scenarios) {
            const results = await providers
                .aggregate([
                    {
                        $geoNear: {
                            near: referencePoint,
                            distanceField: "distance",
                            maxDistance: scenario.radius,
                            spherical: true,
                            key: "location",
                            query: {
                                isPublished: true
                            }
                        }
                    }
                ])
                .toArray();

            assert.equal(
                results.length,
                scenario.expectedCount,
                `Unexpected result count for radius ${scenario.radius}m`
            );

            for (const provider of results) {
                assert.equal(provider.isPublished, true);

                assert.ok(
                    Number.isFinite(provider.distance)
                );

                assert.ok(
                    provider.distance >= 0 &&
                    provider.distance <= scenario.radius,
                    `Provider outside radius ${scenario.radius}m`
                );
            }

            const currentIds = results.map(
                provider => provider._id.toHexString()
            );

            for (const previousId of previousIds) {
                assert.ok(
                    currentIds.includes(previousId),
                    `Provider missing from larger radius ${scenario.radius}m`
                );
            }

            previousIds = currentIds;
        }
    });

        test("Should find nearby providers using multiple search criteria", async () => {
        const providers = db.collection("providers");
        const professions = db.collection("professions");

        const profession = await professions.findOne({
            slug: "menuisier",
            isActive: true
        });

        assert.ok(profession);

        const referencePoint = {
            type: "Point",
            coordinates: [-7.5898, 33.5731]
        };

        const radius = 10000;
        const minRating = 4;

        const results = await providers
            .aggregate([
                {
                    $geoNear: {
                        near: referencePoint,
                        distanceField: "distance",
                        maxDistance: radius,
                        spherical: true,
                        key: "location",
                        query: {
                            "profession.id": profession._id,
                            "availability.status": "available",
                            "rating.average": {
                                $gte: minRating
                            },
                            isPublished: true
                        }
                    }
                }
            ])
            .toArray();

        assert.equal(results.length, 1);

        for (const provider of results) {
            assert.equal(
                provider.profession.id.toHexString(),
                profession._id.toHexString()
            );

            assert.equal(
                provider.availability.status,
                "available"
            );

            assert.ok(
                Number.isFinite(provider.rating.average)
            );

            assert.ok(
                provider.rating.average >= minRating
            );

            assert.equal(
                provider.isPublished,
                true
            );

            assert.ok(
                Number.isFinite(provider.distance)
            );

            assert.ok(
                provider.distance >= 0 &&
                provider.distance <= radius
            );
        }

        assert.equal(
            results[0].fullName,
            "Youssef El Idrissi"
        );
    });
});

describe("Script security", () => {
    test("Should reject the isolated delivery seed without explicit confirmation", () => {
        const result = runScript("seed-db.js", "unconfirmedDeliveryDatabase");
        assert.equal(result.status, 1);
        assert.match(result.stderr, /requires explicit confirmation/);
        assert.doesNotMatch(result.stdout, /MongoDB connected:/);
    });
    test("Should reject seeding in production environments", () => {
        const result = runScript(
            "seed-db.js",
            "production"
        );

        assert.equal(
            result.status,
            1,
            "Seeding should fail in production"
        );

        assert.match(
            result.stderr,
            /Seeding is only allowed in development or test environments/
        );

        assert.doesNotMatch(
            result.stdout,
            /MongoDB connected:/
        );
    });

        test("Should reject seeding in unauthorized databases", () => {
        const result = runScript(
            "seed-db.js",
            "forbiddenDatabase"
        );

        assert.equal(
            result.status,
            1,
            "Seeding should fail for unauthorized databases"
        );

        assert.match(
            result.stderr,
            /Seeding is not allowed for this database/
        );

        assert.doesNotMatch(
            result.stdout,
            /MongoDB connected:/
        );
    });

        test("Should reject invalid environment and database combinations", () => {
        const result = runScript(
            "seed-db.js",
            "invalidEnvironmentDatabase"
        );

        assert.equal(
            result.status,
            1,
            "Seeding should fail for invalid environment and database combinations"
        );

        assert.match(
            result.stderr,
            /Seeding is not allowed for this database/
        );

        assert.doesNotMatch(
            result.stdout,
            /MongoDB connected:/
        );
    });

        test("Should reject seeding with unauthorized MongoDB URIs", () => {
        const result = runScript(
            "seed-db.js",
            "forbiddenUri"
        );

        assert.equal(
            result.status,
            1,
            "Seeding should fail for unauthorized MongoDB URIs"
        );

        assert.match(
            result.stderr,
            /Seeding is only allowed on the configured local MongoDB server/
        );

        assert.doesNotMatch(
            result.stdout,
            /MongoDB connected:/
        );
    });

        test("Should preserve database data and structure after rejected seeding attempts", async () => {
        assertSafeTestDatabase();

        const documentsBefore =
            await captureDatabaseDocuments();

        const structureBefore =
            await captureDatabaseStructure();

        const scenarios = [
            "production",
            "forbiddenDatabase",
            "invalidEnvironmentDatabase",
            "forbiddenUri"
        ];

        for (const scenario of scenarios) {
            const result = runScript(
                "seed-db.js",
                scenario
            );

            assert.equal(
                result.status,
                1,
                `Seeding should be rejected for scenario: ${scenario}`
            );
        }

        const documentsAfter =
            await captureDatabaseDocuments();

        const structureAfter =
            await captureDatabaseStructure();

        assert.deepEqual(
            documentsAfter,
            documentsBefore,
            "Database documents changed after rejected seeding attempts"
        );

        assert.deepEqual(
            structureAfter,
            structureBefore,
            "Database structure changed after rejected seeding attempts"
        );
    });
});
