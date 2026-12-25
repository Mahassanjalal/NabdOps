import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response: any = ctx.getResponse();
    const request: any = ctx.getRequest();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const rawMessage = exception instanceof HttpException ? exception.getResponse() : 'Internal server error';
    const message = typeof rawMessage === 'string' ? rawMessage : (rawMessage as any)?.message ?? 'Request failed';
    if (status >= 500) {
      // eslint-disable-next-line no-console
      console.error(JSON.stringify({
        level: 'error',
        service: 'signeva-api',
        message: 'Unhandled request error',
        requestId: request?.requestId,
        traceId: request?.traceId,
        method: request?.method,
        path: request?.originalUrl || request?.url,
        status,
        error: exception instanceof Error ? exception.message : String(exception),
        stack: exception instanceof Error ? exception.stack?.split('\n').slice(0, 5).join(' | ') : undefined,
        timestamp: new Date().toISOString()
      }));
    }
    response.status(status).json({
      statusCode: status,
      path: request.url,
      timestamp: new Date().toISOString(),
      message
    });
  }
}
