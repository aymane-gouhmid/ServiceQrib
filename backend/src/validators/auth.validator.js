function validateRegister(data) {
    const errors = [];

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return ["Invalid request body"];
    }

    const { email, password, firstName, lastName, phone, role } = data;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[0-9]{9,15}$/;

    if (
        typeof email !== "string" ||
        email.trim().length > 254 ||
        !emailRegex.test(email.trim())
    ) {
        errors.push("Invalid email address");
    }

    if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128
    ) {
        errors.push("Password must contain between 8 and 128 characters");
    }

    if (
        typeof firstName !== "string" ||
        firstName.trim().length < 2 ||
        firstName.trim().length > 50
    ) {
        errors.push("Invalid first name");
    }

    if (
        typeof lastName !== "string" ||
        lastName.trim().length < 2 ||
        lastName.trim().length > 50
    ) {
        errors.push("Invalid last name");
    }

    if (
        phone !== undefined &&
        (typeof phone !== "string" || !phoneRegex.test(phone.trim()))
    ) {
        errors.push("Invalid phone number");
    }

    if (!["CLIENT", "PROVIDER"].includes(role)) {
        errors.push("Invalid role");
    }

    return errors;
}

function validateLogin(data) {
    const errors = [];

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return ["Invalid request body"];
    }

    const { email, password } = data;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
        typeof email !== "string" ||
        email.trim().length > 254 ||
        !emailRegex.test(email.trim())
    ) {
        errors.push("Invalid email address");
    }

    if (
        typeof password !== "string" ||
        password.length === 0 ||
        password.length > 128
    ) {
        errors.push("Invalid password");
    }

    return errors;
}

module.exports = {
    validateRegister,
    validateLogin
};