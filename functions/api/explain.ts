import { handleExplain } from '../../server/ownerSession';
import type { EnvMap } from '../../server/security';
import type { CloudflarePagesContext } from '../_types';

export function onRequest(context: CloudflarePagesContext<EnvMap>): Promise<Response> {
  return handleExplain(context.request, context.env);
}
