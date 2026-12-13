import { MOCK_UM_PERSONAS, MockUmPersona } from '../mock-um/data/um-users.mock';
import { LimsRoleName, resolveUmRole } from './um-identity';

/** A test user in the "Switch User" list: the mock UM persona plus the LIMS role it gets. */
export type Persona = MockUmPersona & { role: LimsRoleName };

/**
 * The "Switch User" list, built from the mock UM directory so every directory user can be picked,
 * with the same role Google login would give them.
 */
export const getPersonas = (): Persona[] =>
   MOCK_UM_PERSONAS.map((p) => ({ ...p, role: resolveUmRole(p.email, p) }));
