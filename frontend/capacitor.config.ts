import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {

  appId: 'com.sparkconnect.app',

  appName: 'Spark Connect',

  webDir: 'dist/frontend/browser',


  server: {
    androidScheme: 'https'
  }

};

export default config;