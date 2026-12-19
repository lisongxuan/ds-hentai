import { probeHosts } from './compat-lib.mjs'
import { loadCatalog } from '../test/compat/catalog.mjs'

function hostHasLayer(host, layer) {
  return (host.layers || []).includes(layer)
}

// The skin now treats the host composer and navigation services as the only
// interaction path. L2 is a string probe over published client packages, so
// the catalog has to keep checking those capabilities; failing before the
// network pass makes a weakened catalog visible instead of silently probing
// less than the scheme relies on.
const REQUIRED_SELECTORS = [
  'installed',
  'active',
  'chrome',
  'style',
  'chipsOn',
  'composerSeat',
  'composerInput',
  'composerCard',
  'composerDock',
  'workspaceFilter',
  'currentSession',
  'sidebarOn',
  'sidebarOff'
]
const REQUIRED_NEEDLES = {
  layout: { 'shell.overlay': 'best-effort' },
  theme: { 'theme/change': 'stable', setTheme: 'stable' },
  'settings-general': { 'settings.general.item': 'stable' },
  conversation: {
    'data-composer-seat': 'best-effort',
    'data-composer-input': 'best-effort',
    'data-composer-card': 'best-effort',
    'data-composer-dock': 'best-effort'
  },
  workspace: {
    openSession: 'best-effort',
    forkSession: 'best-effort',
    startSession: 'best-effort',
    archiveSession: 'best-effort'
  }
}

function validateCatalog(catalog) {
  const errors = []
  const selectors = catalog.selectors || {}
  for (const key of REQUIRED_SELECTORS) {
    if (typeof selectors[key] !== 'string' || !selectors[key].trim()) {
      errors.push(`catalog.selectors.${key} is missing`)
    }
  }
  const packages = new Map((catalog.packages || []).map((pkg) => [pkg.id, pkg]))
  for (const [pkgId, needles] of Object.entries(REQUIRED_NEEDLES)) {
    const pkg = packages.get(pkgId)
    if (!pkg) {
      errors.push(`catalog.packages.${pkgId} is missing`)
      continue
    }
    const byId = new Map((pkg.needles || []).map((needle) => [needle.id, needle]))
    for (const [needleId, layer] of Object.entries(needles)) {
      const needle = byId.get(needleId)
      if (!needle) {
        errors.push(`catalog.packages.${pkgId}.needles.${needleId} is missing`)
      } else if (needle.layer !== layer) {
        errors.push(`catalog.packages.${pkgId}.needles.${needleId} must stay ${layer} (got ${needle.layer})`)
      }
    }
  }
  return errors
}

const catalog = await loadCatalog()
const preflight = validateCatalog(catalog)
if (preflight.length) {
  console.error(`compat probe catalog lost required scheme coverage:\n${preflight.map((item) => `- ${item}`).join('\n')}`)
  process.exit(1)
}

const hosts = (catalog.hosts || []).filter((host) => host.kind === 'npm' && hostHasLayer(host, 'l2'))
if (hosts.length === 0) {
  console.error('compat probe matched no L2 hosts; check catalog.hosts layers')
  process.exit(1)
}
const report = await probeHosts(catalog, hosts)
console.log(JSON.stringify(report, null, 2))
if (report.warnings.length) {
  console.error(`compat probe warnings (${report.warnings.length}):\n${report.warnings.map((item) => `- ${item}`).join('\n')}`)
}
if (report.failures.length) {
  console.error(`compat probe failures (${report.failures.length}):\n${report.failures.map((item) => `- ${item}`).join('\n')}`)
  process.exit(1)
}
