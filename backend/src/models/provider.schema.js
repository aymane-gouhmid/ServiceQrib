const providerSchema = {
    $jsonSchema: {
        bsonType: "object",

        required: [
            "userId",
            "fullName",
            "profession",
            "description",
            "contact",
            "location",
            "rating",
            "availability",
            "isPublished",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            _id: {
                bsonType: "objectId"
            },

            userId: {
                bsonType: "objectId"
            },

            fullName: {
                bsonType: "string",
                minLength: 1
            },

            profession: {
                bsonType: "object",

                required: ["id", "name"],

                properties: {
                    id: {
                        bsonType: "objectId"
                    },

                    name: {
                        bsonType: "string",
                        minLength: 1
                    }
                }
            },

            description: {
                bsonType: "string",
                minLength: 1
            },

            contact: {
                bsonType: "object",

                required: ["phone"],

                properties: {
                    phone: {
                        bsonType: "string",
                        minLength: 1
                    },

                    email: {
                        bsonType: "string",
                        pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
                    }
                }
            },

            location: {
                bsonType: "object",

                required: ["type", "coordinates"],

                properties: {
                    type: {
                        enum: ["Point"]
                    },

                    coordinates: {
                        bsonType: "array",
                        minItems: 2,
                        maxItems: 2,

                        items: [
                            {
                                bsonType: ["double", "int", "long", "decimal"],
                                minimum: -180,
                                maximum: 180
                            },
                            {
                                bsonType: ["double", "int", "long", "decimal"],
                                minimum: -90,
                                maximum: 90
                            }
                        ]
                    }
                }
            },

            address: {
                bsonType: "object",

                required: ["city", "region"],

                properties: {
                    city: {
                        bsonType: "string",
                        minLength: 1
                    },

                    region: {
                        bsonType: "string",
                        minLength: 1
                    }
                }
            },

            rating: {
                bsonType: "object",

                required: ["average", "count"],

                properties: {
                    average: {
                        bsonType: [
                            "double",
                            "int",
                            "long",
                            "decimal",
                            "null"
                        ],
                        minimum: 1,
                        maximum: 5
                    },

                    count: {
                        bsonType: ["int", "long"],
                        minimum: 0
                    }
                },

                oneOf: [
                    {
                        properties: {
                            average: {
                                bsonType: "null"
                            },
                            count: {
                                enum: [0]
                            }
                        }
                    },
                    {
                        properties: {
                            average: {
                                bsonType: [
                                    "double",
                                    "int",
                                    "long",
                                    "decimal"
                                ]
                            },
                            count: {
                                minimum: 1
                            }
                        }
                    }
                ]
            },

            availability: {
                bsonType: "object",

                required: ["status", "updatedAt"],

                properties: {
                    status: {
                        enum: [
                            "available",
                            "busy",
                            "unavailable"
                        ]
                    },

                    updatedAt: {
                        bsonType: "date"
                    }
                }
            },

            isPublished: {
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

module.exports = providerSchema;