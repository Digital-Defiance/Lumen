import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.brightchain.dbgui',
  appName: 'BrightChain DB GUI',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
