
import { HttpException, HttpStatus } from '@nestjs/common';

export class ApiException extends HttpException {
  public readonly code: string;

  constructor(
    message: string,
    status: HttpStatus = HttpStatus.INTERNAL_SERVER_ERROR,
    code = 'API_ERROR',
  ) {
    super({ success: false, code, message }, status);
    this.code = code;
  }
}


export class BadRequestApiException extends ApiException {
  constructor(message: string, code = 'BAD_REQUEST') {
    super(message, HttpStatus.BAD_REQUEST, code);
  }
}

export class ForbiddenApiException extends ApiException {
  constructor(message = 'Forbidden', code = 'FORBIDDEN') {
    super(message, HttpStatus.FORBIDDEN, code);
  }
}

export class ResourceNotFoundException extends ApiException {
  constructor(message = 'Resource not found', code = 'NOT_FOUND') {
    super(message, HttpStatus.NOT_FOUND, code);
  }
}