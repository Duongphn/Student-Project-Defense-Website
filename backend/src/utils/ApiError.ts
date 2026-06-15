export class ApiError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(statusCode: number, message: string, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(msg: string) { return new ApiError(400, msg); }
  static unauthorized(msg = 'Không có quyền truy cập') { return new ApiError(401, msg); }
  static forbidden(msg = 'Không được phép') { return new ApiError(403, msg); }
  static notFound(msg = 'Không tìm thấy') { return new ApiError(404, msg); }
  static conflict(msg: string) { return new ApiError(409, msg); }
  static paymentRequired(msg = 'Không đủ credit') { return new ApiError(402, msg); }
  static internal(msg = 'Lỗi hệ thống') { return new ApiError(500, msg, false); }
}
