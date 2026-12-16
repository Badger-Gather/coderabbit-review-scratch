# Wellness & Support — directorate page record

Settled 15 August 2026. Preview: `WS-AREA-PREVIEW.html`. Build brief: `WS-AREA-PORT.md`.
Phases run this session: **Audit · Recover · Ask · Preview · Confirm · Port plan.** Not run:
Port · Verify · Publish.

## Selected layout

Balanced. Crumb · photo header · the Peer Support Groups card at full width, heading centred and
larger · two-column body — main: In Wellness & Support, Current Initiatives, Recognize Respond
Refer, Featured Resources; side: Who to Ask, Forms and Tools.

## Shared modules used

`AreaHeader` · `SectionHead` · `WhoToAsk` · `ModuleList` · `FeaturedResources` (shared shell) ·
`InitiativeCards` · `LinkList`. All seven become the pattern for the other four directorates.
Prefix `ws-` is renamed to the shared prefix at port time.

## Custom modules used

| Module | Cost class | Note |
|---|---|---|
| `PsgCard` — one card, five tiles | **Adapter** | derived from the roster; needs `peerFacilitator` over the wire |
| `PsgDialog` — the per-group pop-up | **Adapter** | no new route; the only detail view |
| Lead / contact override | **New capability** | one stored record per group, two email fields |
| `RrrCard` | **Direct** | one existing resource record, by id |
| Featured Resources, up to four, searchable | **Adapter** | the records exist; the chosen four are a new stored list |

## Data sources

- Groups, members, leads, contacts — the roster, via `directory`, derived on the client
- Who to Ask — `repo/modules/contacts.json`, one reason filed under `wellness`, person resolved
  from the roster
- In Wellness & Support — `registry.json` (`resources`) plus `competencies`, which has no area and
  therefore appears on no page today
- Current Initiatives — `initiatives.json`, two items filed under `wellness`
- Featured Resources and RRR — `resources.json`, 304 records
- Forms and Tools — `link-registry.json`, seven entries owned by `wellness`

## Links still owed

None. Every destination on the page is a record that already exists.

## Technical dependencies

1. `peerFacilitator` in the roster response, both halves
2. A per-group override store — two email fields per group
3. `ops/_probe_smalla.mjs` — two assertions change with the folds
4. The accent-block retirement, which changes five front-page cards in the same publish

## Open decisions

- Who fills each group's Wellness & Support contact where two directors sit on the group
  (Thursday 5:00) or none does (Tuesday, Wednesday)
- Whether the other four directorates keep the same block order

## Special responsive behaviour

Tiles: five across, two across under 560px, one under 420px. Two columns collapse to one under
1000px, main first. The pop-up's facilitator list is two columns from 620px and one line per
person below it; under 600px of window height the pop-up's chrome tightens rather than its
content. Checked at 320px.

## His rulings, quoted

- *"there should be one card that shows all the peer support group times, and you can click on it
  for more details, which will show you a pop up with all of that information"*
- *"there doesn't need to be training information, as that is redundant"*
- *"make sure all of the icons and text are on the same line"*
- *"the groups and staffing are not important for general members to know that is all useless
  information"*
- *"no need to put any urgency information, or have any of the information be urgent … it should
  just be one card to the UHS RRRR website"*
- *"'What lives here' should be 'In Wellness & Support'"*
- *"Featured resources shouldn't be a side card"*
- *"Improve the spacing and try to make it more comfortable"*
- *"I don't like the giant white space there, try and move the RRR stuff and featured resources,
  under current initiatives"*
- *"because the peer support groups happen every week I don't need the date, it might be more
  helpful to have the lead peer facilitator … you can move the no lead peer facilitator into that
  middle area"*
- *"for the pop up I want no scrolling so all of the information should be on there"*
- *"The Wellness & Support contact will be determined by whatever Director is assigned to the
  group, there should be an option to edit it if necessary from a list of people in the group, the
  same as the lead"*
- *"the fact that the edit icon is all the way in the top right corner is causing there to be some
  awkward white space"*
- *"there should be a little arrow indicating that you can click to pop up as well"*
- *"There should also be an option to search and add featured resources, up to 4"*
- *"Move the peer support group heading to the middle and have it be larger"*
- *"All peer support groups occur in the Student Mental Health Hub, Student Activity Center 3203"*
