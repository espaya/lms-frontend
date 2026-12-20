
import Echo from "laravel-echo";
import Pusher from "pusher-js";

window.Pusher = Pusher;

let echoInstance = null;
let activeToken = null;

export const getEcho = () => {
    const token = localStorage.getItem("auth_token");

    if (!token) {
        throw new Error("Authentication token not found.");
    }

    // Reuse the connection if the authentication token has not changed.
    if (echoInstance && activeToken === token) {
        return echoInstance;
    }

    // Disconnect an existing connection if the token has changed.
    if (echoInstance) {
        echoInstance.disconnect();
        echoInstance = null;
        activeToken = null;
    }

    const apiBase = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

    if (!apiBase) {
        throw new Error("VITE_API_URL is not configured.");
    }

    const appKey = import.meta.env.VITE_REVERB_APP_KEY;

    if (!appKey) {
        throw new Error("VITE_REVERB_APP_KEY is not configured.");
    }

    const scheme = import.meta.env.VITE_REVERB_SCHEME || "http";
    const port = Number(import.meta.env.VITE_REVERB_PORT || 8080);

    echoInstance = new Echo({
        broadcaster: "reverb",
        key: appKey,

        wsHost: import.meta.env.VITE_REVERB_HOST || "localhost",
        wsPort: port,
        wssPort: port,

        forceTLS: scheme === "https",

        enabledTransports: ["ws", "wss"],

        authEndpoint: `${apiBase}/api/broadcasting/auth`,

        auth: {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },
        },
    });

    activeToken = token;

    return echoInstance;
};

export const disconnectEcho = () => {
    if (echoInstance) {
        echoInstance.disconnect();
        echoInstance = null;
        activeToken = null;
    }
};
