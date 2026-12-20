import { handleExplain } from '../server/ownerSession';
import type { EnvMap } from '../server/security';

declare const process: { env?: EnvMap };

function getEnv(): EnvMap {
  return typeof process !== 'undefined' ? (process.env ?? {}) : {};
}

export function GET(request: Request): Promise<Response> {
  return handleExplain(request, getEnv());
}

export function POST(request: Request): Promise<Response> {
  return handleExplain(request, getEnv());
}
