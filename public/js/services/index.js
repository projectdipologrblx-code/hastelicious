/**
 * The one place the frontend chooses its data source: the real /api/* adapter (Phase 3).
 * Shape: see ./contract.js.
 */
import { assertContract } from './contract.js';
import { createHttpAdapter } from './http-adapter.js';
export const api = assertContract(createHttpAdapter());
