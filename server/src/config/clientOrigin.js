export default function isAllowedClientOrigin(origin, request) {
  if (!origin) return true;
  const configuredOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const forwardedProtocol = request.headers['x-forwarded-proto']?.split(',')[0]?.trim();
  const protocol = forwardedProtocol || request.protocol || 'http';
  const sameOrigin = `${protocol}://${request.headers.host || request.get?.('host') || ''}`;
  return origin === configuredOrigin || origin === sameOrigin;
}
