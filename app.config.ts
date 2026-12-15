import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'CleanMate',
  slug: 'cleanmate',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'cleanmate',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0B131E',
  owner: 'aiimn123s-team',
  extra: {
    eas: {
      projectId: '0762dc26-2168-42fe-8f8f-cfd62e64c8df',
    },
  },

  android: {
    package: 'com.cleanmate.app',
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#0B131E',
    },
    permissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-media-library',
      {
        photosPermission: 'يحتاج CleanMate إلى الوصول إلى صورك لاكتشاف الملفات المكررة.',
        savePhotosPermission: 'يحتاج CleanMate إلى حفظ وتنظيم الملفات في مجلد المراجعة.',
        isAccessMediaLocationEnabled: true,
        granularPermissions: ['photo', 'video'],
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
