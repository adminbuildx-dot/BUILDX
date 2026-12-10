import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSessionFromToken } from './auth';

test('requires explicit sign-in for production admin sessions', () => {
  const env = process.env as Record<string, string | undefined>;
  const previousNodeEnv = env.NODE_ENV;
  const previousRequireLogin = env.BUILDX_REQUIRE_LOGIN;

  env.NODE_ENV = 'production';
  delete env.BUILDX_REQUIRE_LOGIN;

  try {
    assert.deepEqual(resolveSessionFromToken(undefined), {
      signedOut: true,
      user: null,
    });
  } finally {
    if (previousNodeEnv === undefined) {
      delete env.NODE_ENV;
    } else {
      env.NODE_ENV = previousNodeEnv;
    }

    if (previousRequireLogin === undefined) {
      delete env.BUILDX_REQUIRE_LOGIN;
    } else {
      env.BUILDX_REQUIRE_LOGIN = previousRequireLogin;
    }
  }
});
