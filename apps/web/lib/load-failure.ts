export const LOAD_FAILURE_EVENT = "arcatic:load-failure";
export const reportLoadFailure = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(LOAD_FAILURE_EVENT)); };
