import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function localVercelApiPlugin() {
  return {
    name: 'local-vercel-api-rpc',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      for (const [k, v] of Object.entries(env)) {
        if (v && !process.env[k]) {
          process.env[k] = v;
        }
      }

      server.middlewares.use('/api/rpc', async (req, res) => {
        try {
          const mod = await server.ssrLoadModule('/api/_handler.ts');
          await mod.default(req, res);
        } catch (err) {
          console.error('[Local /api/rpc error]', err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                ok: false,
                error: { code: 'internal', message: err?.message || 'Local /api/rpc execution failed.' }
              })
            );
          }
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), localVercelApiPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage', 'firebase/functions'],
          'vendor-charts': ['recharts'],
          'vendor-pdf': ['jspdf', 'qrcode'],
          'vendor-icons': ['lucide-react']
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true
  }
});
