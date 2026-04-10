export function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify(body)
  };
}

export function parseJsonBody(event) {
  if (!event.body) return null;
  try {
    return JSON.parse(event.body);
  } catch (err) {
    return null;
  }
}

export function getQuery(event, key, defaultValue = undefined) {
  return event.queryStringParameters?.[key] ?? defaultValue;
}

export function getPathParam(event, key) {
  return event.pathParameters?.[key];
}

export function getJwtClaims(event) {
  const claims = event.requestContext?.authorizer?.jwt?.claims || null;
  if (claims?.sub) return claims;

  if (process.env.LOCAL_AUTH_BYPASS === '1') {
    const headers = event.headers || {};
    const localSub = headers['x-local-user-sub'] || headers['X-Local-User-Sub'] || process.env.LOCAL_USER_SUB || 'local-dev-user';
    return { sub: localSub };
  }

  return claims;
}
