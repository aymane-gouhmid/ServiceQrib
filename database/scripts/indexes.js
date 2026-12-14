const indexes = {
    users: [
        {
            key: { email: 1 },
            name: "idx_users_email",
            unique: true
        }
    ],

    professions: [
        {
            key: { slug: 1 },
            name: "idx_professions_slug",
            unique: true
        },
        {
            key: { name: 1 },
            name: "idx_professions_name_unique",
            unique: true,
            collation: { locale: "fr", strength: 2 }
        }
    ],

    providers: [
        {
            key: { userId: 1 },
            name: "idx_providers_user_id",
            unique: true
        },
        {
            key: {
                "profession.id": 1,
                "availability.status": 1
            },
            name: "idx_providers_profession_availability"
        },
        {
            key: { "rating.average": -1 },
            name: "idx_providers_rating"
        },
        {
            key: { "address.city": 1 },
            name: "idx_providers_city"
        },
        {
            key: { location: "2dsphere" },
            name: "idx_providers_location"
        }
    ],

    reviews: [
        {
            key: {
                providerId: 1,
                createdAt: -1
            },
            name: "idx_reviews_provider_date"
        },
        {
            key: {
                providerId: 1,
                clientId: 1
            },
            name: "idx_reviews_provider_client",
            unique: true
        }
    ],

    refresh_tokens: [
        {
            key: { tokenHash: 1 },
            name: "idx_refresh_tokens_hash",
            unique: true
        },
        {
            key: { familyId: 1 },
            name: "idx_refresh_tokens_family"
        }
    ]
};

module.exports = indexes;
