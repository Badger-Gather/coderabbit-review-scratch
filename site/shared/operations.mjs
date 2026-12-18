/* Navigation and search share the same capability-filtered Operations destinations.
 * These do not grant authority; each server action checks its own capability. */
export const OPERATIONS_TABS = [
  {id:"settings",key:"ops.tab.settings",caps:["settings.mail","settings.intake","settings.deadlines","settings.workflow","settings.leadership","settings.membership","settings.program"]},
  {id:"recruitment",key:"ops.tab.recruitment",caps:["recruitment.manage","recruitment.approve"]},
  {id:"announcements",key:"ops.tab.announcements",caps:["settings.intake"]},
  {id:"roles",key:"ops.tab.roles",caps:["roles.confirm","roles.view"]},
  {id:"testing",key:"ops.tab.testing",caps:["testing.manage","testing.accounts"],more:true},
  {id:"health",key:"ops.tab.health",caps:["ops.health"],more:true},
  {id:"signins",key:"ops.tab.signins",caps:["ops.signins","ops.ban"],more:true},
  {id:"opens",key:"ops.tab.opens",caps:["mail.opens"],more:true},
  {id:"metrics",key:"ops.tab.metrics",caps:["ops.metrics"],more:true},
  {id:"bugs",key:"ops.tab.bugs",caps:["ops.bugs"],more:true},
  {id:"audit",key:"ops.tab.audit",caps:["ops.audit"],more:true},
];
export const OPERATIONS_CAPS = [...new Set(OPERATIONS_TABS.flatMap(tab=>tab.caps))];
