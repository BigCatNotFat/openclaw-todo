module.exports = {
  apps: [
    {
      name: 'openclaw-todo',
      script: 'server.js',
      cwd: __dirname,
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        OPENCLAW_TOKEN: 'change-me',
      },
    },
  ],
};
