/**
 * Extends `app.json`. Development builds need the INTERNET permission to reach Metro;
 * a store release has no use for it, so `QSLICE_RELEASE=1` removes it from the manifest:
 * the OS then guarantees the app cannot open network connections.
 */
module.exports = ({ config }) => {
  if (process.env.QSLICE_RELEASE !== '1') return config;
  const blocked = config.android?.blockedPermissions ?? [];
  return {
    ...config,
    android: { ...config.android, blockedPermissions: [...blocked, 'android.permission.INTERNET'] },
  };
};
