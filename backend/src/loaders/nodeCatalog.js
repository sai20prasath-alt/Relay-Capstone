const path = require('path');
const fs = require('fs');

const catalogPath = path.resolve(__dirname, '../../../data/node_catalog.json');
let catalog = null;

function loadNodeCatalog() {
  if (catalog) {
    return catalog;
  }

  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Node catalog not found at ${catalogPath}`);
  }

  catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));
  return catalog;
}

function getNodeDefinition(type) {
  const catalogData = loadNodeCatalog();
  return catalogData[type] || null;
}

module.exports = { loadNodeCatalog, getNodeDefinition };