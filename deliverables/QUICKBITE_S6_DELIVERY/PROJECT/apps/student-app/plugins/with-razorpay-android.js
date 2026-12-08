const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidColors,
  withDangerousMod,
  withProjectBuildGradle,
} = require('@expo/config-plugins');

const PROGUARD_MARKER = '# QuickBite Razorpay ProGuard Rules';
const RAZORPAY_PROGUARD_RULES = `
${PROGUARD_MARKER}
-keepattributes *Annotation*
-dontwarn com.razorpay.**
-keep class com.razorpay.** {*;}
-optimizations !method/inlining/
-keepclasseswithmembers class * {
    public void onPayment*(...);
}
`;

const NAMESPACE_MARKER = '// QuickBite Razorpay AGP namespace compatibility';
const NAMESPACE_PATCH = `
${NAMESPACE_MARKER}
subprojects { subproject ->
  if (subproject.name == 'react-native-razorpay') {
    subproject.plugins.withId('com.android.library') {
      if (subproject.hasProperty('android') && (subproject.android.namespace == null || subproject.android.namespace.isEmpty())) {
        subproject.android.namespace = 'com.razorpay.rn'
      }
    }
  }
}
`;

function withRazorpayProGuard(config) {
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
            `${current.trimEnd()}\n${RAZORPAY_PROGUARD_RULES}`,
            'utf8'
          );
        }
      }
      return modConfig;
    },
  ]);
}

function withRazorpayNamespace(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    const contents = modConfig.modResults.contents;
    if (!contents.includes(NAMESPACE_MARKER)) {
      modConfig.modResults.contents = `${contents.trimEnd()}\n${NAMESPACE_PATCH}`;
    }
    return modConfig;
  });
}

function withFlameRedPrimaryColor(config) {
  return withAndroidColors(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'colorPrimary',
      value: '#D92B24',
    });
    return modConfig;
  });
}

module.exports = function withRazorpayAndroid(config) {
  return withFlameRedPrimaryColor(withRazorpayNamespace(withRazorpayProGuard(config)));
};
