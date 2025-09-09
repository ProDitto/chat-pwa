export const errorHandler = (error, req, res, next) => {
  console.error('Error:', error);

  // Default error response
  let status = 500;
  let code = 'internal_server_error';
  let title = 'Internal Server Error';
  let detail = 'An unexpected error occurred';

  // Handle specific error types
  if (error.code === '23505') { // PostgreSQL unique constraint violation
    status = 400;
    code = 'duplicate_entry';
    title = 'Duplicate Entry';
    detail = 'This entry already exists';
  } else if (error.code === '23503') { // PostgreSQL foreign key violation
    status = 400;
    code = 'invalid_reference';
    title = 'Invalid Reference';
    detail = 'Referenced item does not exist';
  } else if (error.name === 'ValidationError') {
    status = 400;
    code = 'validation_error';
    title = 'Validation Error';
    detail = error.message;
  }

  res.status(status).json({
    errors: [{
      status: status.toString(),
      code,
      title,
      detail
    }]
  });
};