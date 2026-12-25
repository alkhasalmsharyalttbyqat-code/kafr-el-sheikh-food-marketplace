const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// pnpm keeps one copy of each package in a store and links a package's own
// dependencies next to it. Metro therefore has to keep walking up from the
// resolved real path: with `disableHierarchicalLookup` the lookup stops at the
// two roots below and react-native's own `require('invariant')` fails.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
