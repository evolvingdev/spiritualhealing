import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

export const OPENAPI_PATH = 'api/openapi.json';
const BEARER_SCHEME = 'bearer';

/**
 * Serves the generated specification as JSON, for development tools. The UI is left out: it needs
 * inline scripts, which the API's Content-Security-Policy forbids. Never called in production.
 */
export function serveOpenApi(app: NestExpressApplication): void {
  SwaggerModule.setup('api/openapi', app, () => createOpenApiDocument(app), {
    ui: false,
    raw: ['json'],
    jsonDocumentUrl: OPENAPI_PATH,
  });
}

export function createOpenApiDocument(app: NestExpressApplication): OpenAPIObject {
  const definition = new DocumentBuilder()
    .setTitle('Spiriteal API')
    .setVersion('1')
    .addBearerAuth({ type: 'http', bearerFormat: 'JWT' }, BEARER_SCHEME)
    .addSecurityRequirements(BEARER_SCHEME)
    .build();
  return SwaggerModule.createDocument(app, definition);
}
