const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Resolve react-native-cashfree-pg-sdk@2.5.2 from its clean TS source (src/index.ts)
  // because the published lib/commonjs bundle contains a broken ../package.json relative
  // import and a corrupted comment splice in CFSubsCardComponent.js.
  if (moduleName === 'react-native-cashfree-pg-sdk') {
    const pkgJsonPath = require.resolve(
      'react-native-cashfree-pg-sdk/package.json',
      { paths: [__dirname, path.resolve(__dirname, '../..')] }
    );
    return {
      filePath: path.join(path.dirname(pkgJsonPath), 'src', 'index.ts'),
      type: 'sourceFile',
    };
  }

  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
