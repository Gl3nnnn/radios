import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

const certDir = path.resolve(__dirname, 'certs');
let httpsConfig = false;
try {
  const certPath = path.join(certDir, 'localhost.pem');
  const keyPath = path.join(certDir, 'localhost-key.pem');
  if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    httpsConfig = {
      cert: fs.readFileSync(certPath),
      key: fs.readFileSync(keyPath)
    };
    console.log('Vite HTTPS: using certs from', certDir);
  }
} catch (err) {
  // ignore and fall back to http
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    https: httpsConfig
  }
});
