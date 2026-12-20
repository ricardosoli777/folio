import { handleDriveAuth } from '../../server/driveAuth';
import type { EnvMap } from '../../server/security';
import type { CloudflarePagesContext } from '../_types';

export function onRequest(context: CloudflarePagesContext<EnvMap>): Promise<Response> {
  return handleDriveAuth(context.request, context.env);
}
