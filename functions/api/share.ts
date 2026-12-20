import { handleShare } from '../../server/shareProxy';
import type { CloudflarePagesContext } from '../_types';

export function onRequest(context: CloudflarePagesContext<unknown>): Promise<Response> {
  return handleShare(context.request);
}
