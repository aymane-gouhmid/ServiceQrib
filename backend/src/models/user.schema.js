const userSchema = {
    $jsonSchema: {
        bsonType: "object",

        required: [
            "email",
            "passwordHash",
            "role",
            "profile",
            "isActive",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            _id: {
                bsonType: "objectId"
            },

            email: {
                bsonType: "string",
                pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
            },

            passwordHash: {
                bsonType: "string",
                minLength: 1
            },

            role: {
                bsonType: "string",
                enum: ["CLIENT", "PROVIDER", "ADMIN"]
            },

            profile: {
                bsonType: "object",

                required: ["firstName", "lastName"],

                properties: {
                    firstName: {
                        bsonType: "string",
                        minLength: 1
                    },

                    lastName: {
                        bsonType: "string",
                        minLength: 1
                    },

                    phone: {
                        bsonType: "string"
                    }
                }
            },

            isActive: {
                bsonType: "bool"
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

module.exports = userSchema;