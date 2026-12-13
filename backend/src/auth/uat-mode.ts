/**
 * UAT mode lets stakeholders log in as the mock UM personas on a deployed (production) server,
 * so they can test every role without real UM accounts. Turn it on with UAT_MODE=true and
 * off again after UAT; outside production, persona login is always available for development.
 */
export function isUatMode(): boolean {
   return process.env.UAT_MODE?.trim().toLowerCase() === 'true';
}

/** Whether the persona list and persona login may be used: in development, or in UAT mode. */
export function isPersonaLoginEnabled(): boolean {
   return process.env.NODE_ENV !== 'production' || isUatMode();
}
