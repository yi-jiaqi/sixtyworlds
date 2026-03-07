import { jsonResponse } from '../lib/http.js';
import { decodeJwt, getBearerToken } from '../lib/auth.js';

export async function handler(event) {
  const token = getBearerToken(event);
  const claims = decodeJwt(token);
  if (!claims) {
    return jsonResponse(200, { isAuthenticated: false, userInfo: null });
  }
  return jsonResponse(200, { isAuthenticated: true, userInfo: claims });
}
