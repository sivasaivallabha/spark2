import { Capacitor } from '@capacitor/core';

export const environment = {
  production: false,

  // NestJS backend URL
//   apiUrl: 'http://localhost:3000',
apiUrl: Capacitor.getPlatform() === 'android'
  ? 'http://10.0.2.2:3000'
  : 'http://localhost:3000',

  // Supabase project URL
  supabaseUrl: 'https://rtjhzewunkvxtwoblvch.supabase.co',

  // Supabase publishable API key
  supabaseKey: 'sb_publishable_9KFl2HIGBF31Pr58f6vysQ_ynA3LiQ8'
};