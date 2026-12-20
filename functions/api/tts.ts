import { handleTts } from '../../server/edgeTts';
import type { EnvMap } from '../../server/security';
import type { CloudflarePagesContext } from '../_types';

export function onRequest(context: CloudflarePagesContext<EnvMap>): Promise<Response> {
  return handleTts(context.request);
}
