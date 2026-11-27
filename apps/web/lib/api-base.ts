export const NOT_CONNECTED = "This site is not connected to its server yet.";

/** The API address built into the bundle, or "" when the build had none. */
export const apiBase = () => (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
