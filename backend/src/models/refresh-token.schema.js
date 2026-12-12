const refreshTokenSchema = {
    $jsonSchema: {
        bsonType: "object",

        required: [
            "userId",
            "tokenHash",
            "familyId",
            "replacedByTokenId",
            "expiresAt",
            "revokedAt"
        ],

        properties: {
            _id: {
                bsonType: "objectId"
            },

            userId: {
                bsonType: "objectId"
            },

            tokenHash: {
                bsonType: "string",
                minLength: 1
            },

            familyId: {
                bsonType: "objectId"
            },

            replacedByTokenId: {
                bsonType: ["objectId", "null"]
            },

            expiresAt: {
                bsonType: "date"
            },

            revokedAt: {
                bsonType: ["date", "null"]
            }
        }
    }
};

module.exports = refreshTokenSchema;