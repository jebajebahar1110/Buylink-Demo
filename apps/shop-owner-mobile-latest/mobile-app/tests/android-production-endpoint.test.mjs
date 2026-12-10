import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const load = Module._load;
let plugin;
try {
  Module._load = function (specifier, ...args) {
    if (specifier === 'expo/config-plugins') {
      return { withAndroidManifest: (config, mod) => mod(config) };
    }
    return load.call(this, specifier, ...args);
  };
  plugin = require('../plugins/withPreviewCleartextTraffic.js');
} finally {
  Module._load = load;
}

function run(profile, value, appEnv) {
  const priorProfile = process.env.EAS_BUILD_PROFILE;
  const priorUrl = process.env.EXPO_PUBLIC_API_URL;
  const priorAppEnv = process.env.EXPO_PUBLIC_APP_ENV;
  try {
    if (profile === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = profile;
    if (value === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = value;
    if (appEnv === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = appEnv;
    return plugin({ modResults: { manifest: { application: [{ $: {} }] } } })
      .modResults.manifest.application[0].$['android:usesCleartextTraffic'];
  } finally {
    if (priorProfile === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = priorProfile;
    if (priorUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = priorUrl;
    if (priorAppEnv === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = priorAppEnv;
  }
}

test('production Android refuses absent, HTTP, malformed or credential-bearing API URLs and preview appEnv', () => {
  for (const value of [undefined, '', 'http://10.0.2.2:5000/api/v1', 'invalid', 'https://name:secret@example.invalid/api/v1']) {
    assert.throws(() => run('production', value), /requires a valid HTTPS EXPO_PUBLIC_API_URL/);
  }
  assert.throws(
    () => run('production', 'https://example.invalid/api/v1', 'preview'),
    /cannot use development or preview EXPO_PUBLIC_APP_ENV/
  );
});

test('production Android permits an explicit HTTPS API URL while preserving cleartext denial', () => {
  assert.equal(run('production', 'https://example.invalid/api/v1'), 'false');
});

test('development and preview retain their existing cleartext policy', () => {
  assert.equal(run('development', undefined), 'true');
  assert.equal(run('preview', 'http://192.0.2.1:5000/api/v1'), 'true');
  assert.equal(run(undefined, undefined), 'false');
});

test('runtime API URL resolution blocks HTTP fallback in production and requires HTTPS', async () => {
  const mod = await import('node:module');
  const hooks = mod.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'react-native') {
        return { url: 'data:text/javascript,export const Platform = { select: m => m.android };', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    const { resolveApiBaseUrl } = await import('../src/config/api.config.ts');
    assert.equal(resolveApiBaseUrl({ NODE_ENV: 'production' }, false), '');
    assert.equal(resolveApiBaseUrl({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_API_URL: 'http://10.0.2.2:5000/api/v1' }, true), '');
    assert.equal(resolveApiBaseUrl({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_API_URL: 'https://user:pass@api.example.invalid/api/v1' }, false), '');
    assert.equal(
      resolveApiBaseUrl({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_API_URL: 'https://api.example.invalid/api/v1/' }, false),
      'https://api.example.invalid/api/v1'
    );
    assert.equal(resolveApiBaseUrl({}, true, 'http://10.0.2.2:5000/api/v1'), 'http://10.0.2.2:5000/api/v1');
    assert.equal(
      resolveApiBaseUrl({ EAS_BUILD_PROFILE: 'preview', EXPO_PUBLIC_API_URL: 'http://192.0.2.1:5000/api/v1' }, false),
      'http://192.0.2.1:5000/api/v1'
    );
    // Standalone EAS preview bundles only inline EXPO_PUBLIC_* variables at runtime (__DEV__ is false).
    assert.equal(
      resolveApiBaseUrl(
        {
          NODE_ENV: 'production',
          EXPO_PUBLIC_APP_ENV: 'preview',
          EXPO_PUBLIC_API_URL: 'http://192.0.2.1:5000/api/v1/',
        },
        false
      ),
      'http://192.0.2.1:5000/api/v1'
    );
    assert.equal(
      resolveApiBaseUrl(
        {
          NODE_ENV: 'production',
          EXPO_PUBLIC_APP_ENV: 'preview',
          EXPO_PUBLIC_API_URL: 'https://preview.example.invalid/api/v1/',
        },
        false
      ),
      'https://preview.example.invalid/api/v1'
    );
    assert.equal(
      resolveApiBaseUrl(
        {
          NODE_ENV: 'production',
          EXPO_PUBLIC_APP_ENV: 'production',
          EXPO_PUBLIC_API_URL: 'http://192.0.2.1:5000/api/v1',
        },
        true
      ),
      ''
    );
    assert.equal(
      resolveApiBaseUrl(
        {
          EAS_BUILD_PROFILE: 'production',
          EXPO_PUBLIC_APP_ENV: 'preview',
          EXPO_PUBLIC_API_URL: 'http://192.0.2.1:5000/api/v1',
        },
        false
      ),
      ''
    );
    const { readFileSync } = await import('node:fs');
    const easJson = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
    assert.equal(easJson.build?.preview?.env?.EXPO_PUBLIC_APP_ENV, 'preview');
    assert.equal(easJson.build?.development?.env?.EXPO_PUBLIC_APP_ENV, 'development');
    assert.equal(easJson.build?.production?.env?.EXPO_PUBLIC_APP_ENV, 'production');
  } finally {
    hooks.deregister();
  }
});
