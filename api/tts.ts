import { handleTts } from '../server/edgeTts';

export function GET(request: Request): Promise<Response> {
  return handleTts(request);
}

export function POST(request: Request): Promise<Response> {
  return handleTts(request);
}
