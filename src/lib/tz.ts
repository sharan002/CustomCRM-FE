// The workspace timezone (the backend's TIMEZONE setting). AppProvider fills it in as soon as settings load,
// so screens that must agree with the server about "today" / office hours never hard-code a zone.
let tz = 'Asia/Kolkata'; // previous built-in default — only used until settings arrive or if the server sends none

export const setWorkspaceTimezone = (z?: string) => { if (z) tz = z; };
export const workspaceTimezone = () => tz;
