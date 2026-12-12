const professionSchema = {
    $jsonSchema: {
        bsonType: "object",

        required: [
            "name",
            "slug",
            "isActive",
            "createdAt"
        ],

        properties: {
            _id: {
                bsonType: "objectId"
            },

            name: {
                bsonType: "string",
                minLength: 1
            },

            slug: {
                bsonType: "string",
                pattern: "^[a-z0-9]+(-[a-z0-9]+)*$"
            },

            isActive: {
                bsonType: "bool"
            },

            createdAt: {
                bsonType: "date"
            }
        }
    }
};

module.exports = professionSchema;