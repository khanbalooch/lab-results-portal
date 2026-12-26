import { ForbiddenException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import createSqliteStore from 'better-sqlite3-session-store';
import type { NextFunction, Request, Response } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { SESSION_COOKIE } from './auth/auth.controller.js';
import { config } from './config.js';
import { DB } from './db.js';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

process.umask(0o077); // the database file is readable by this OS user only

const app = await NestFactory.create<NestExpressApplication>(AppModule);
app.setGlobalPrefix('api');
app.set('trust proxy', 'loopback'); // requests arrive through the Next.js proxy
app.use(helmet());
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store'); // never cache patient data
  const { origin } = req.headers;
  const changesState = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (changesState && origin && !config.webOrigins.includes(origin)) {
    return next(new ForbiddenException('Request from an unknown origin.'));
  }
  next();
});
const SqliteStore = createSqliteStore(session);
app.use(
  session({
    name: SESSION_COOKIE,
    secret: config.sessionSecret,
    store: new SqliteStore({ client: app.get(DB) }),
    resave: false,
    saveUninitialized: false,
    rolling: true, // the idle timeout restarts on each request
    cookie: {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.cookieSecure,
      maxAge: IDLE_TIMEOUT_MS,
    },
  }),
);
await app.listen(config.port, '127.0.0.1');
