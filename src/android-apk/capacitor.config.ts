const config = {
  appId: 'com.nutral.ai',
  appName: 'Nutral Ai',
  webDir: 'dist',
  backgroundColor: '#000000',
  server: {
    androidScheme: 'https',
    // Point to your live Cloud Run / Shared App URL when running as an online thin-client APK:
    // url: process.env.APP_URL || 'https://ais-pre-fzfmx3zqb4a2c7zcz3yalo-831478305265.asia-northeast1.run.app',
  },
  android: {
    backgroundColor: '#000000',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
