import esbuild from 'esbuild';

/**
 * Bundles api/_handler.ts + all api/_lib/* modules into a single self-contained
 * ESM file (api/rpc.js) with zero extensionless relative imports so Vercel Node
 * executes it reliably without ERR_MODULE_NOT_FOUND / FUNCTION_INVOCATION_FAILED.
 */
await esbuild.build({
  entryPoints: ['api/_handler.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  sourcemap: false,
  outfile: 'api/rpc.js'
});

console.log('[buildApi] Built api/rpc.js successfully.');
