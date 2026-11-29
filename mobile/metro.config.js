const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Canonical palette tokens and official attribution assets are shared with desktop.
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, '../brand')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
