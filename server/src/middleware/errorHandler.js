export default function errorHandler(error, _request, response, _next) {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return response.status(400).json({ message: 'Request body must be valid JSON.' });
  }
  console.error(error);
  if (error.name === 'ValidationError') {
    return response.status(400).json({ message: 'Submitted profile data is invalid.' });
  }
  return response.status(500).json({ message: 'An unexpected server error occurred.' });
}
