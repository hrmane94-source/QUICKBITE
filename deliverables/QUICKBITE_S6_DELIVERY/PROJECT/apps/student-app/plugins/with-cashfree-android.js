const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidColors,
  withDangerousMod,
} = require('@expo/config-plugins');

const PROGUARD_MARKER = '# QuickBite Cashfree PG ProGuard Rules';
const CASHFREE_PROGUARD_RULES = `
${PROGUARD_MARKER}
-dontwarn com.cashfree.**
-keep class com.cashfree.** {*;}
-keep class com.reactnativecashfreepgsdk.** {*;}
-keepattributes *Annotation*
`;

function withCashfreeProGuard(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes(PROGUARD_MARKER)) {
          fs.writeFileSync(
            proguardPath,
            `${current.trimEnd()}\n${CASHFREE_PROGUARD_RULES}`,
            'utf8'
          );
        }
      }
      return modConfig;
    },
  ]);
}

function withFlameRedPrimaryColor(config) {
  return withAndroidColors(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(
      modConfig.modResults,
      {
        name: 'colorPrimary',
        value: '#D92B24',
      }
    );
    return modConfig;
  });
}

module.exports = function withCashfreeAndroid(config) {
  return withFlameRedPrimaryColor(withCashfreeProGuard(config));
};
