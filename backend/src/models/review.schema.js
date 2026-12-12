const reviewSchema = {
    $jsonSchema: {
        bsonType: "object",

        required: [
            "providerId",
            "clientId",
            "score",
            "comment",
            "status",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            _id: {
                bsonType: "objectId"
            },

            providerId: {
                bsonType: "objectId"
            },

            clientId: {
                bsonType: "objectId"
            },

            score: {
                bsonType: ["int", "long"],
                minimum: 1,
                maximum: 5
            },

            comment: {
                bsonType: "string",
                minLength: 1
            },

            status: {
                bsonType: "string",
                enum: [
                    "pending",
                    "published",
                    "rejected"
                ]
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    }
};

module.exports = reviewSchema;