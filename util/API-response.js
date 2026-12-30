function success(data, message = 'Request successful') {
    return { status: 'success', message, data };
}

function error(message, details) {
    const response = { status: 'error', message };
    if (details) response.details = details;
    return response;
}

module.exports = { success, error };
