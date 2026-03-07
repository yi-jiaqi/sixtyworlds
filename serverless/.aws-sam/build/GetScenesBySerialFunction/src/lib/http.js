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
  return event.requestContext?.authorizer?.jwt?.claims || null;
}
