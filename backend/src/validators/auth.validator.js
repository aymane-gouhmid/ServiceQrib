
function validateRegister(data) {
    const errors = [];

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return [
            {
                field: "body",
                message: "Invalid request body"
            }
        ];
    }

    const { email, password, profile, role } = data;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[0-9]{9,15}$/;

    if (
        typeof email !== "string" ||
        email.trim().length > 254 ||
        !emailRegex.test(email.trim())
    ) {
        errors.push({
            field: "email",
            message: "Invalid email address"
        });
    }

    if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128
    ) {
        errors.push({
            field: "password",
            message: "Password must contain between 8 and 128 characters"
        });
    }

    if (
        !profile ||
        typeof profile !== "object" ||
        Array.isArray(profile)
    ) {
        errors.push({
            field: "profile",
            message: "Invalid profile"
        });
    } else {
        const { firstName, lastName, phone } = profile;

        if (
            typeof firstName !== "string" ||
            firstName.trim().length < 2 ||
            firstName.trim().length > 50
        ) {
            errors.push({
                field: "profile.firstName",
                message: "Invalid first name"
            });
        }

        if (
            typeof lastName !== "string" ||
            lastName.trim().length < 2 ||
            lastName.trim().length > 50
        ) {
            errors.push({
                field: "profile.lastName",
                message: "Invalid last name"
            });
        }

        if (
            phone !== undefined &&
            (typeof phone !== "string" || !phoneRegex.test(phone.trim()))
        ) {
            errors.push({
                field: "profile.phone",
                message: "Invalid phone number"
            });
        }
    }

    if (
        role !== undefined &&
        !["CLIENT", "PROVIDER"].includes(role)
    ) {
        errors.push({
            field: "role",
            message: "Invalid role"
        });
    }

    return errors;
}

function validateLogin(data) {
    const errors = [];

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return [
            {
                field: "body",
                message: "Invalid request body"
            }
        ];
    }

    const { email, password } = data;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
        typeof email !== "string" ||
        email.trim().length > 254 ||
        !emailRegex.test(email.trim())
    ) {
        errors.push({
            field: "email",
            message: "Invalid email address"
        });
    }

    if (
        typeof password !== "string" ||
        password.length === 0 ||
        password.length > 128
    ) {
        errors.push({
            field: "password",
            message: "Invalid password"
        });
    }

    return errors;
}

module.exports = {
    validateRegister,
    validateLogin
};
