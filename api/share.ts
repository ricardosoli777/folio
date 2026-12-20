import { handleShare } from '../server/shareProxy';

export const config = { runtime: 'edge' };

export default function handler(request: Request): Promise<Response> {
  return handleShare(request);
}
