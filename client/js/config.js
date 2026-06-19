/**
 * NexChat Server Configuration
 *
 * When running as a web app: leave SERVER_URL as '' (connects to same origin)
 * When running on Android (Capacitor): set to your server's IP or hosted URL
 *
 * Examples:
 *   Local network (real device on same WiFi):  'http://192.168.1.100:3000'
 *   Android Emulator (maps to localhost):       'http://10.0.2.2:3000'
 *   Hosted server:                              'https://your-server.com'
 */

// ─── Auto-detect environment ───────────────────────────────────────────────────
(function () {
  const isCapacitor = !!(window.Capacitor && window.Capacitor.isNative);

  if (isCapacitor) {
    // ⚠️  CHANGE THIS to your server's IP or hosted URL
    // If using an emulator, use: 'http://10.0.2.2:3000'
    // If using a real device on the same WiFi, use your PC's local IP e.g.:
    //   'http://192.168.1.100:3000'
    // If server is hosted online, use that URL e.g.:
    //   'https://nexchat.onrender.com'
    window.NEXCHAT_SERVER_URL = 'http://10.0.2.2:3000';
  } else {
    // Web browser — connect to same server that served the page
    window.NEXCHAT_SERVER_URL = '';
  }

  console.log('[NexChat] Server URL:', window.NEXCHAT_SERVER_URL || '(same origin)');
  console.log('[NexChat] Running in Capacitor:', isCapacitor);
})();
