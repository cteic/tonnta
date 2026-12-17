// Babel config for the Tonnta Expo app. Tamagui 3 has no Babel plugin: its
// compiler runs through the Metro plugin in metro.config.js instead.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
