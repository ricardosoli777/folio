import { handleDriveAuth } from '../server/driveAuth';
import type { EnvMap } from '../server/security';

declare const process: { env?: EnvMap };

export function POST(request: Request): Promise<Response> {
  return handleDriveAuth(request, typeof process !== 'undefined' ? (process.env ?? {}) : {});
}
