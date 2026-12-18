/* The internal half of recruitment.mjs (split 15 November 2026 so the published site carries
 * public copy only): the membership and coordinator recruitment screens and the recorded reasons.
 * Served to signed-in portal users through the API; never part of the published files. */

export const RECRUITMENT_INTERNAL_FIELDS = [

  ["coord.kind.recruitment_preferences","Recruitment Contact Preferences","text",{"screen":"coord","label":"Recruitment Contact Preferences","max":100}],
  ["member.recruit.contactConfig", "Contact Options", "text", {"screen": "member", "label": "Contact Options", "max": 100}],
  ["member.recruit.contactConfigHelp", "Choose which options people can select. Summaries need a cadence before they can be offered. Changes require fresh approval of the automatic emails and rules.", "text", {"screen": "member", "label": "Choose which options people can select. Summaries need a cadence before they can be offered. Changes require fresh approval of the automatic emails and rules.", "max": 316}],
  ["member.recruit.summaryDays", "Days Between Training Summaries (0 = Not Set)", "text", {"screen": "member", "label": "Days Between Training Summaries (0 = Not Set)", "max": 100}],
  ["member.recruit.saveConfig", "Save Contact Options", "text", {"screen": "member", "label": "Save Contact Options", "max": 100}],
  ["member.recruit.modes", "Contact Preferences", "text", {"screen": "member", "label": "Contact Preferences", "max": 100}],
  ["member.recruit.mode.legacy", "Earlier Recruitment Consent", "text", {"screen": "member", "label": "Earlier Recruitment Consent", "max": 100}],
  ["member.recruit.audience", "Contact Option for This Message", "text", {"screen": "member", "label": "Contact Option for This Message", "max": 100}],
  ["member.recruit.chooseAudience", "Choose a Contact Option", "text", {"screen": "member", "label": "Choose a Contact Option", "max": 100}],
  ["member.recruit.summaryRule", "Summaries begin after a full chosen period and include current available trainings. Missed periods are not sent later.", "text", {"screen": "member", "label": "Summaries begin after a full chosen period and include current available trainings. Missed periods are not sent later.", "max": 236}],
  ["coord.kind.recruitment_summary", "Recruitment Training Summary", "text", {"screen": "coord", "label": "Recruitment Training Summary", "max": 100}],

  ["member.recruit.more","Show More","text",{"screen":"member","label":"member.recruit.more","max":100}],
  ["member.recruit.allShown","All Records Shown","text",{"screen":"member","label":"member.recruit.allShown","max":100}],
  [
    "member.tab.recruitment",
    "Recruitment",
    "text",
    {
      "screen": "member",
      "label": "member.tab.recruitment",
      "max": 100
    }
  ],
  [
    "member.recruit.signup",
    "Questions and Recruitment Signup",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.signup",
      "max": 100
    }
  ],
  [
    "member.recruit.groups",
    "Group Training Requests",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.groups",
      "max": 100
    }
  ],
  [
    "member.recruit.approved",
    "Automatic email templates and rules are approved.",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.approved",
      "max": 100
    }
  ],
  [
    "member.recruit.notApproved",
    "A director must approve the automatic email templates and rules before signup can open.",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.notApproved",
      "max": 174
    }
  ],
  [
    "member.recruit.review",
    "Review Automatic Emails",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.review",
      "max": 100
    }
  ],
  [
    "member.recruit.approve",
    "Approve Automatic Emails",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.approve",
      "max": 100
    }
  ],
  [
    "member.recruit.reason",
    "Approval Note",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.reason",
      "max": 100
    }
  ],
  [
    "member.recruit.kind",
    "Type",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.kind",
      "max": 100
    }
  ],
  [
    "member.recruit.group",
    "Group Training",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.group",
      "max": 100
    }
  ],
  [
    "member.recruit.question",
    "Question",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.question",
      "max": 100
    }
  ],
  [
    "member.recruit.contact",
    "Contact",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.contact",
      "max": 100
    }
  ],
  [
    "member.recruit.message",
    "Message",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.message",
      "max": 100
    }
  ],
  [
    "member.recruit.status",
    "Status",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.status",
      "max": 100
    }
  ],
  [
    "member.recruit.done",
    "Handled",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.done",
      "max": 100
    }
  ],
  [
    "member.recruit.handle",
    "Mark Handled",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.handle",
      "max": 100
    }
  ],
  [
    "member.recruit.empty",
    "Nothing here yet.",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.empty",
      "max": 100
    }
  ],
  [
    "member.recruit.active",
    "Subscribed",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.active",
      "max": 100
    }
  ],
  [
    "member.recruit.unsubscribed",
    "Unsubscribed",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.unsubscribed",
      "max": 100
    }
  ],
  [
    "member.recruit.subject",
    "Subject",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.subject",
      "max": 100
    }
  ],
  [
    "member.recruit.saveDraft",
    "Save Message Draft",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.saveDraft",
      "max": 100
    }
  ],
  [
    "member.recruit.previewSend",
    "Preview and Approve",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.previewSend",
      "max": 100
    }
  ],
  [
    "member.recruit.queued",
    "Queued",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.queued",
      "max": 100
    }
  ],
  [
    "member.recruit.awaitingDirector",
    "Awaiting Director Approval",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.awaitingDirector",
      "max": 100
    }
  ],
  [
    "member.recruit.settings",
    "Recruitment Options",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.settings",
      "max": 100
    }
  ],
  [
    "member.recruit.requests",
    "Questions and Group Requests",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.requests",
      "max": 100
    }
  ],
  [
    "member.recruit.subscribers",
    "Recruitment Subscribers",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.subscribers",
      "max": 100
    }
  ],
  [
    "member.recruit.custom",
    "Custom Recruitment Messages",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.custom",
      "max": 100
    }
  ],
  [
    "member.recruit.pauseHelp",
    "Turning recruitment signup off also stops automatic introductions and training notices. Existing subscriptions are kept, and unsubscribe continues to work. Previously missed announcements are not sent automatically when reopened.",
    "para",
    {
      "screen": "member",
      "label": "member.recruit.pauseHelp",
      "max": 458
    }
  ],
  [
    "member.recruit.customHelp",
    "Save a draft for a director to preview and approve. Saving a draft sends nothing.",
    "text",
    {
      "screen": "member",
      "label": "member.recruit.customHelp",
      "max": 162
    }
  ],
  [
    "coord.kind.recruitment_intro",
    "Recruitment Introduction",
    "text",
    {
      "screen": "coord",
      "label": "coord.kind.recruitment_intro",
      "max": 100
    }
  ],
  [
    "coord.kind.recruitment_training",
    "Training Announcement",
    "text",
    {
      "screen": "coord",
      "label": "coord.kind.recruitment_training",
      "max": 100
    }
  ],
  [
    "coord.kind.recruitment_custom",
    "Recruitment Message",
    "text",
    {
      "screen": "coord",
      "label": "coord.kind.recruitment_custom",
      "max": 100
    }
  ],
  [
    "reasons.recruitment_subscription_ended",
    "Recruitment subscription ended",
    "text",
    {
      "screen": "reasons",
      "label": "reasons.recruitment_subscription_ended",
      "max": 100
    }
  ],
  [
    "reasons.recruitment_automation_paused",
    "Recruitment automation paused",
    "text",
    {
      "screen": "reasons",
      "label": "reasons.recruitment_automation_paused",
      "max": 100
    }
  ],
  [
    "reasons.recruitment_approval_changed",
    "Recruitment email approval changed",
    "text",
    {
      "screen": "reasons",
      "label": "reasons.recruitment_approval_changed",
      "max": 100
    }
  ],
  [
    "reasons.recruitment_training_changed",
    "Training details changed",
    "text",
    {
      "screen": "reasons",
      "label": "reasons.recruitment_training_changed",
      "max": 100
    }
  ]

];
