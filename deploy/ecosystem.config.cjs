// PM2 config tuned for Cloudonfire Entry VPS (1 vCPU, 1 GB RAM, 10 GB SSD)
// Run as user `styliq`: pm2 start /opt/styliq/deploy/ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'styliq-api',
      cwd: '/opt/styliq',
      script: 'npx',
      args: 'tsx server/src/index.ts',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '350M',
      watch: false,
      env_file: '/etc/styliq/api.env',
      env: {
        NODE_ENV: 'production',
        PORT: '4000',
        TRUST_PROXY: '1',
      },
      out_file: '/var/log/styliq-api.out.log',
      error_file: '/var/log/styliq-api.err.log',
      merge_logs: true,
      time: true,
    },
  ],
};
