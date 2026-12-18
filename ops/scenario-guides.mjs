/* The scenario guides: the structured walkthrough behind the Development Mode scenario
 * guide card (site/assets/js/portal/scenario-guide.js). One entry per scenario in the
 * library, keyed by scenario ID and attached to the catalogue definitions in
 * ops/scenarios.mjs, which is how the catalogue and the case page receive it.
 *
 * Provenance: Nicholas's rewritten scenario library (7 December 2026), applied as
 * supplied — IDs, titles, workflow categories, fixture relationships and intended
 * outcomes unchanged — except that page, button, route and status names were corrected
 * to the portal's real names under his ruling of 7 December 2026 (01:00 CST); every
 * correction is listed in the build handoff
 * (SPILL-SCENARIO-GUIDE-OPTION-C-HANDOFF-2026-12-07.md). To change a walkthrough, edit
 * the entry here: the card renders this content as it stands.
 *
 * Markup inside the text: **bold** marks a real page name, button, workflow step or
 * status label; `code` marks a config key, technical identifier or filename. A step's
 * expected is null where the library gives the step no expected result. */

export const SCENARIO_GUIDES = {
  "SC-01": {
    "title": "First snow, empty dorm",
    "workflow": "Intake and screening",
    "objective": "Verify identifier warnings, screening locks, and removal of identifying details.",
    "jumpTo": [
      "Open case · Screen",
      "Case Queue"
    ],
    "startingState": "An unscreened SPILL includes Maya, Sellery Hall, and 608-555-0147.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case using the scenario name, then read the original message on **Screen**.",
        "expected": "All three identifying details are flagged."
      },
      {
        "action": "Press **Claim** to start working on this SPILL, then open **Case Queue** in a second window.",
        "expected": "The case is claimed in your name; another coordinator cannot screen it simultaneously."
      },
      {
        "action": "Complete **Remove Identifying Details**, then **Clear It for Supporters**.",
        "expected": "The warnings clear after the identifiers are removed."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The original unscreened SPILL returns."
  },
  "SC-02": {
    "title": "Two lines",
    "workflow": "Intake and screening",
    "objective": "Verify that a very short SPILL follows the normal screening workflow.",
    "jumpTo": [
      "Open case · Screen"
    ],
    "startingState": "The entire unscreened message is `i failed my chem exam:(`.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and review **Screen**.",
        "expected": "No identifier warnings appear."
      },
      {
        "action": "In **Choose Urgency and Topic**, select an urgency and **Academic Stress**.",
        "expected": null
      },
      {
        "action": "In **Clear It for Supporters**, clear the SPILL.",
        "expected": "The case advances to **Offer to Supporters**."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The original unscreened one-line SPILL returns."
  },
  "SC-03": {
    "title": "The whole semester",
    "workflow": "Intake and screening",
    "objective": "Verify screening and readability for a long SPILL.",
    "jumpTo": [
      "Open case · Screen"
    ],
    "startingState": "An unscreened SPILL contains approximately 5,000 characters across multiple paragraphs.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and read the complete original message on **Screen**.",
        "expected": "The entire message is visible and the page remains usable."
      },
      {
        "action": "Complete **Choose Urgency and Topic**, **Remove Identifying Details**, and **Clear It for Supporters**.",
        "expected": "The long SPILL can be screened through the normal workflow."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The original long, unscreened SPILL returns."
  },
  "SC-04": {
    "title": "Spam offer",
    "workflow": "Intake and screening",
    "objective": "Verify that a junk case can be removed from work lists and restored.",
    "jumpTo": [
      "Open case · Overview",
      "Case Queue → Junk"
    ],
    "startingState": "A gift-card spam message is in the SPILL inbox.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case **Overview**, select **Junk**, and choose **Spam or Advertising**.",
        "expected": "The case disappears from the work lists."
      },
      {
        "action": "Go to **Case Queue → Junk**.",
        "expected": "The case appears with its junk reason."
      },
      {
        "action": "Select **Not Junk: Back to Screening**.",
        "expected": "The case returns to the unscreened list."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The case returns to its original unjunked state."
  },
  "SC-05": {
    "title": "Sent twice",
    "workflow": "Intake and screening",
    "objective": "Verify duplicate submission handling and receipt deduplication.",
    "jumpTo": [
      "Open case · History",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "The same message was submitted twice using the same receipt code and fictional.spiller.sc05@wisc.edu. This scenario is preloaded after submission; the submissions cannot be repeated here.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case using the scenario name.",
        "expected": "Only one case exists for this SPILL."
      },
      {
        "action": "Open the case **History**.",
        "expected": "The second submission is recorded as a refused duplicate."
      },
      {
        "action": "Go to **Operations → Development → Test Mailbox** and select **Check for New Emails**.",
        "expected": "One receipt email exists for the address, confirming one SPILL."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The single case, duplicate history, and single receipt return."
  },
  "SC-06": {
    "title": "Half screened",
    "workflow": "Intake and screening",
    "objective": "Verify that incomplete screening prevents clearance.",
    "jumpTo": [
      "Open case · Screen",
      "Clear It for Supporters"
    ],
    "startingState": "The case is partially screened: urgency is **Uncertain**, no primary topic is selected, and identifiers have not been reviewed.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and try the clear action in **Clear It for Supporters**.",
        "expected": "The portal refuses to clear the SPILL."
      },
      {
        "action": "Read the refusal.",
        "expected": "It identifies all three missing items: settled urgency, primary topic, and identifier review."
      },
      {
        "action": "Complete all three items and clear the SPILL.",
        "expected": "Clearance succeeds after the missing requirements are met."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The original incomplete screening state returns."
  },
  "SC-07": {
    "title": "Not sleeping",
    "workflow": "Urgency, flagging, leadership",
    "objective": "Verify the initial state of a flagged leadership review.",
    "jumpTo": [
      "Open case · Leadership Review"
    ],
    "startingState": "Jordan Rivera, Response Coordinator, flagged the SPILL **Urgent**. Leadership review has not started.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and locate **Leadership Review**.",
        "expected": "The review is not started; no consultation is recorded and the standard-of-care link has not been opened."
      },
      {
        "action": "Inspect the case without beginning a leadership review.",
        "expected": "The review does not advance until a leader opens it."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The flagged case returns with its review not started."
  },
  "SC-08": {
    "title": "Review under way",
    "workflow": "Urgency, flagging, leadership",
    "objective": "Verify that a leadership review cannot close without a disposition.",
    "jumpTo": [
      "Open case · Leadership Review"
    ],
    "startingState": "Priya Natarajan, Associate Director, claimed the review.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and locate **Leadership Review**.",
        "expected": "Priya is the reviewer; consultation is **In Progress**, contact is UHS advisor on call, and the standard-of-care link is marked opened."
      },
      {
        "action": "Try closing the review without choosing a disposition.",
        "expected": "The portal refuses and requires a disposition."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Priya's in-progress review returns with no disposition."
  },
  "SC-09": {
    "title": "Closed flagged",
    "workflow": "Urgency, flagging, leadership",
    "objective": "Verify that a closed flagged case is read-only.",
    "jumpTo": [
      "Open case · Leadership Review"
    ],
    "startingState": "The leadership review is complete.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and locate **Leadership Review**.",
        "expected": "Consultation is completed; disposition is **Referred to campus support services**."
      },
      {
        "action": "Inspect the case controls and attempt an edit if available.",
        "expected": "The closed flagged case is read-only."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The closed case and completed review return."
  },
  "SC-10": {
    "title": "Needs matches",
    "workflow": "Matching and offers",
    "objective": "Generate proposals for a cleared SPILL without existing offers.",
    "jumpTo": [
      "Open case · Offer to Supporters"
    ],
    "startingState": "The case is cleared with **Family** and **Loneliness and Isolation** as its topics.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Offer to Supporters**.",
        "expected": "The matching panel is empty."
      },
      {
        "action": "Generate proposals.",
        "expected": "A ranked list of supporters for the selected topics appears, ready to send."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The cleared case returns with an empty matching panel."
  },
  "SC-11": {
    "title": "Offers out",
    "workflow": "Matching and offers",
    "objective": "Verify offer deadlines against each offer's send time and policy.",
    "jumpTo": [
      "Open case · Track Decisions"
    ],
    "startingState": "Alex Moreno (9001), Blake O'Neill (9002), and Finley Adeyemi (9006) received offers at different times. Each deadline uses the decision hours from the policy under which that offer was approved; deadlines landing in the small hours move to 8:00 AM.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Track Decisions**.",
        "expected": "All three offers show **Awaiting Decision**."
      },
      {
        "action": "Compare each offer's send time and deadline.",
        "expected": "Each deadline follows its own applicable decision hours or the 8:00 AM adjustment. Different send times may share the same adjusted deadline."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All three unanswered offers return."
  },
  "SC-12": {
    "title": "One said no",
    "workflow": "Matching and offers",
    "objective": "Verify mixed offer decisions and an unsent alternate proposal.",
    "jumpTo": [
      "Open case · Track Decisions",
      "Offer to Supporters"
    ],
    "startingState": "Offers were sent to Alex Moreno (9001), Blake O'Neill (9002), and Charlie Nguyen (9003).",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Track Decisions**.",
        "expected": "Alex is **Declined**; Blake is **Accepted** (about six hours ago); Charlie is **Awaiting Decision**."
      },
      {
        "action": "Go to **Offer to Supporters**.",
        "expected": "An **Alternate** proposal fills Alex's slot but has not been sent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All three original offer states return."
  },
  "SC-13": {
    "title": "Two declines deep",
    "workflow": "Matching and offers",
    "objective": "Verify the automatic pause and notification after a third consecutive decline (D9).",
    "jumpTo": [
      "View · Finley Adeyemi",
      "Operations → Settings → Declines",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Finley Adeyemi (9006) already declined two test offers in a row and has a fresh offer on this SPILL.",
    "precautions": [],
    "steps": [
      {
        "action": "Select **View** on the scenario row.",
        "expected": "The portal reloads as Finley."
      },
      {
        "action": "Go to **My Assignments** and open the fresh offer.",
        "expected": null
      },
      {
        "action": "Under **Will You Respond?**, select **Decline** and confirm.",
        "expected": "This is Finley's third consecutive decline."
      },
      {
        "action": "Sign out, sign back in as yourself, and go to **Operations → Settings → Declines**.",
        "expected": "Finley's row shows **3** under **In a row now** and **Paused** under **Offers**."
      },
      {
        "action": "Go to **Operations → Development → Test Mailbox**, select **Check for New Emails**, and open the pause email to Finley.",
        "expected": "The notification confirms the pause."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Finley's two earlier declines and fresh offer return; the pause is removed."
  },
  "SC-14": {
    "title": "Nobody for this topic",
    "workflow": "Matching and offers",
    "objective": "Verify matching when no supporter is available for the selected topic.",
    "jumpTo": [
      "Open case · Offer to Supporters",
      "Coverage"
    ],
    "startingState": "The cleared SPILL has the topic **Grief and Loss**. Wren Nakamura (9009) is the only supporter who answered that topic, and selected **Not Comfortable**.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case, go to **Offer to Supporters**, and generate proposals.",
        "expected": "No proposals appear."
      },
      {
        "action": "Open the topic's **Coverage** view.",
        "expected": "Grief and Loss has no available supporter; Wren's Not Comfortable answer explains the gap."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The cleared case returns with no eligible match for its topic."
  },
  "SC-15": {
    "title": "Offer expired",
    "workflow": "Matching and offers",
    "objective": "Verify that an expired offer produces a replacement proposal.",
    "jumpTo": [
      "Open case · Track Decisions",
      "Offer to Supporters"
    ],
    "startingState": "Dana Walsh (9004) was offered the SPILL three days ago and never answered.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Track Decisions**.",
        "expected": "Dana's offer shows **Expired**."
      },
      {
        "action": "Go to **Offer to Supporters**.",
        "expected": "Gray Lindqvist (9007) is proposed as the **Replacement** for Dana, but the offer is unsent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Dana's expired offer and Gray's unsent replacement return."
  },
  "SC-16": {
    "title": "Offer never arrived",
    "workflow": "Matching and offers",
    "objective": "Distinguish failed offer dispatch from an unanswered offer.",
    "jumpTo": [
      "Open case · Track Decisions",
      "Operations → Mail Queue"
    ],
    "startingState": "Blake O'Neill (9002) was offered the SPILL, but the offer email failed every retry.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Track Decisions**.",
        "expected": "Blake's assignment shows **Send Failed**, not an unanswered offer."
      },
      {
        "action": "Go to **Operations → Mail Queue**.",
        "expected": "The offer email is in **Failed**; one automatic resend is scheduled on the assignment."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The failed dispatch and scheduled resend return."
  },
  "SC-17": {
    "title": "Draft at revision 3",
    "workflow": "Responses and review",
    "objective": "Verify draft restoration and protection against stale saves.",
    "jumpTo": [
      "View · Emery Santos",
      "My Assignments"
    ],
    "startingState": "Emery Santos (9005) accepted and saved a draft three times. Alex Moreno (9001), Charlie Nguyen (9003), Dana Walsh (9004), and Gray Lindqvist (9007) have unanswered offers.",
    "precautions": [],
    "steps": [
      {
        "action": "Select **View** to sign in as Emery.",
        "expected": null
      },
      {
        "action": "Go to **My Assignments** and open the assignment.",
        "expected": "The full draft is restored at revision 3, including the longer passage about being the first in the family to apply for financial aid."
      },
      {
        "action": "Open the same assignment in a second window. Save a change there first, then try saving from the original window.",
        "expected": "The original window's stale save is refused; the newer draft is not overwritten."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Emery's draft returns at revision 3."
  },
  "SC-18": {
    "title": "Two in, one writing",
    "workflow": "Responses and review",
    "objective": "Review submitted responses while another supporter is still writing.",
    "jumpTo": [
      "Open case · Review Responses",
      "Track Decisions"
    ],
    "startingState": "Alex Moreno (9001) submitted a strong response; Blake O'Neill (9002) submitted a short, generic response; Charlie Nguyen (9003) accepted but has not submitted.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case at **Review Responses**.",
        "expected": "The case appears in the review queue."
      },
      {
        "action": "Read Alex's response, then Blake's.",
        "expected": "Their length and detail differ."
      },
      {
        "action": "Send Blake's response back with feedback, or mark it **Not Usable**.",
        "expected": null
      },
      {
        "action": "Go to **Track Decisions** and inspect Charlie's assignment.",
        "expected": "It shows **Accepted** with no response yet."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Both submitted responses and Charlie's open assignment return."
  },
  "SC-19": {
    "title": "Sent back",
    "workflow": "Responses and review",
    "objective": "Verify that a supporter can read feedback and resubmit a returned response.",
    "jumpTo": [
      "View · Dana Walsh",
      "My Assignments"
    ],
    "startingState": "Dana Walsh (9004) has a returned response. Gray Lindqvist (9007), Wren Nakamura (9009), Mira Solberg (9032), and Ellis Hart (9033) have unanswered offers.",
    "precautions": [],
    "steps": [
      {
        "action": "Select **View** to sign in as Dana, then go to **My Assignments**.",
        "expected": "The assignment shows **Revision Requested**."
      },
      {
        "action": "Open the assignment.",
        "expected": "Full coordinator feedback is visible: focus on her own experience of criticism and remove the essay advice."
      },
      {
        "action": "Inspect the editing and resubmission controls.",
        "expected": "The response can be edited and resubmitted on the same screen."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Dana's returned response and original feedback return."
  },
  "SC-20": {
    "title": "Not usable",
    "workflow": "Responses and review",
    "objective": "Verify exclusion of a Not Usable response and proposal of a replacement.",
    "jumpTo": [
      "Open case · Review Responses",
      "Offer to Supporters"
    ],
    "startingState": "Alex Moreno (9001) submitted a response containing his own phone number and personal email. It was marked **Not Usable**.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Review Responses**.",
        "expected": "Alex's response shows Not Usable, his assignment is closed, and the response cannot be included in the package."
      },
      {
        "action": "Go to **Offer to Supporters**.",
        "expected": "Charlie Nguyen (9003) is proposed as the unsent **Replacement** for Alex's slot."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The Not Usable decision and unsent replacement return."
  },
  "SC-21": {
    "title": "A question first",
    "workflow": "Responses and review",
    "objective": "Verify open and answered supporter questions in both views.",
    "jumpTo": [
      "Open case · Questions",
      "View · Emery Santos"
    ],
    "startingState": "Emery Santos (9005) asked whether a decision deadline can be named; no answer yet. Gray Lindqvist (9007) asked whether an academic advisor can be mentioned; the coordinator answered yes.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to the **Questions** thread.",
        "expected": "Emery's question is open; Gray's question displays the coordinator's answer."
      },
      {
        "action": "Select **View** on the scenario row and open the same thread as the supporter.",
        "expected": "Questions and answers are visible on the supporter's assignment."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The open and answered questions return."
  },
  "SC-22": {
    "title": "Ready to compile",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify a compiled package that has not been approved or sent.",
    "jumpTo": [
      "Open case · Build Response"
    ],
    "startingState": "Alex Moreno (9001) and Emery Santos (9005) wrote two approved responses; the resource is UHS Let's Talk.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Build Response**.",
        "expected": "Both approved responses appear in the package in order."
      },
      {
        "action": "Check the resource selection and sending state.",
        "expected": "UHS Let's Talk is selected; the package is not approved for sending and nothing has been sent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The compiled, unsent package returns."
  },
  "SC-23": {
    "title": "Approved and queued",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify an approved package waiting in the mail queue.",
    "jumpTo": [
      "Open case · Approve and Send",
      "Operations → Mail Queue"
    ],
    "startingState": "Charlie Nguyen (9003) and Dana Walsh (9004) wrote the responses. The package is approved and the final email is queued.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Approve and Send**.",
        "expected": "The send preview shows approval and a queued send."
      },
      {
        "action": "Go to **Operations → Mail Queue**.",
        "expected": "The final email appears in **Queued** and is held far enough ahead to remain there during inspection."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The approved package and queued email return."
  },
  "SC-24": {
    "title": "Delivered",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify the delivered recipient page, withdrawn resources, and required feedback rating.",
    "jumpTo": [
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Dana Walsh (9004), Gray Lindqvist (9007), and Wren Nakamura (9009) wrote the responses. Recipient: fictional.spiller.sc24@wisc.edu.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Operations → Development → Test Mailbox**, select **Check for New Emails**, and open the final email to the scenario address.",
        "expected": "The SPILL ID appears at the foot of the email."
      },
      {
        "action": "Follow the private recipient link.",
        "expected": "The recipient page opens with three responses."
      },
      {
        "action": "Inspect the resources.",
        "expected": "UHS Let's Talk is live; OSAS is marked withdrawn because it was withdrawn after sending."
      },
      {
        "action": "Inspect the blank feedback form and try submitting it without a rating.",
        "expected": "Submission is refused and the missing rating is identified."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The delivered case, email, and withdrawn resource return."
  },
  "SC-25": {
    "title": "Bounced",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify a bounced final email and coordinator recovery options.",
    "jumpTo": [
      "Open case"
    ],
    "startingState": "Alex Moreno (9001) and Finley Adeyemi (9006) wrote the responses. The mail service reported the recipient's mailbox unavailable after sending.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and check its status.",
        "expected": "It shows **Delivery Problem**, not Sent."
      },
      {
        "action": "Inspect the delivery recovery actions on the case page.",
        "expected": "Recovery options are available; the case does not advance until a coordinator uses one."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The case returns to Delivery Problem with the bounce recorded."
  },
  "SC-26": {
    "title": "Closed",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify closed case feedback and testimonial moderation.",
    "jumpTo": [
      "Case Queue → Sent & Closed",
      "Open case",
      "Testimonials & Reviews"
    ],
    "startingState": "Charlie Nguyen (9003) wrote the response. The recipient rated it 5 and submitted a testimonial.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Case Queue → Sent & Closed**, then open the case (or use its scenario name).",
        "expected": "The case is closed and appears under **Sent & Closed**."
      },
      {
        "action": "Read the case feedback.",
        "expected": "The rating and testimonial are recorded."
      },
      {
        "action": "Open **Testimonials & Reviews → Testimonials Waiting for a Decision**.",
        "expected": "Five test testimonials from the last four months and five test ratings are present; this case's testimonial is about transferring. None is public without coordinator approval."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The closed case and waiting feedback return, with exactly five testimonials and five ratings."
  },
  "SC-27": {
    "title": "Three more scenarios",
    "workflow": "Practice",
    "objective": "Verify published practice scenarios and their persistence outside Development Mode (D7).",
    "jumpTo": [
      "Practice"
    ],
    "startingState": "Three practice SPILLs supplement the existing one: Family Conflict, Academic Failure, and Losing My Grandmother (a long grief submission).",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Practice**.",
        "expected": "The library lists all four practice SPILLs."
      },
      {
        "action": "Open each of the three new entries.",
        "expected": "Each has a topic label, a complete fictional SPILL, and a named fictional coordinator as author."
      },
      {
        "action": "Verify the content classification.",
        "expected": "Practice content is real content, not test data, and remains when Development Mode is switched off."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The three scenarios are removed and republished unchanged."
  },
  "SC-28": {
    "title": "Attempts at every stage",
    "workflow": "Practice",
    "objective": "Inspect seven practice attempts across different stages.",
    "jumpTo": [
      "Practice Review",
      "View · Tobi Aldana",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Tobi Aldana: dispatch failed and offered. Harper Quinn: expired and approved. Indigo Reyes: sent back. Jules Bennett: submitted with draft reviewer feedback. Noor Haddad: accepted with saved draft.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Practice Review**.",
        "expected": "All seven attempts appear with trainee names and stages."
      },
      {
        "action": "Open Harper Quinn's approved attempt.",
        "expected": "The feedback that was sent is visible."
      },
      {
        "action": "Select **View** to act as Tobi Aldana, then open **Practice**.",
        "expected": "The offered attempt is waiting to be accepted."
      },
      {
        "action": "Go to **Operations → Development → Test Mailbox**.",
        "expected": "The trainee offer and feedback emails are present."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All seven attempts return to their original stages."
  },
  "SC-29": {
    "title": "Applicants, all exits",
    "workflow": "People and pipeline",
    "objective": "Compare applicant records at all six pipeline stages.",
    "jumpTo": [
      "Applicants"
    ],
    "startingState": "Quinn Avalos — Waiting for Review (AP-FXQUINN1); Remy Castillo — Invited to Training (AP-FXREMY01); Sage Whitford — Onboarding Forms (AP-FXSAGE01); Milo Ferreira — Declined (AP-FXMILO01); Nina Petrova — Withdrawn (AP-FXNINA01); Omar Haddad — Missed Training (AP-FXOMAR01).",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Applicants** and locate each record by name or reference.",
        "expected": null
      },
      {
        "action": "Open one record at each stage and compare application answers and stage markers.",
        "expected": "All six stages are represented."
      },
      {
        "action": "Inspect Sage Whitford's attendance.",
        "expected": "Attendance is locked to the session attended and cannot be moved from this record."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All six records return to their original stages."
  },
  "SC-30": {
    "title": "Paused, away, suspended",
    "workflow": "People and pipeline",
    "objective": "Verify five unavailable supporter states and their exclusion from matching.",
    "jumpTo": [
      "Membership",
      "Offer to Supporters"
    ],
    "startingState": "Dana Walsh (9004): first-tier system pause, self-clearable. Emery Santos (9005): pause requiring coordinator clearance. Wren Nakamura (9009): away this week. Pax Meredith (9010): suspended. Jamie Okafor (9031): self-imposed, self-clearable pause.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Membership**. Use the scenario name to open Dana's record and find the other four by name.",
        "expected": null
      },
      {
        "action": "Inspect each state and who can clear it.",
        "expected": "The five states display their different restrictions and clearance responsibilities."
      },
      {
        "action": "Open a cleared case and generate proposals in **Offer to Supporters**.",
        "expected": "None of these five supporters is proposed."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All five unavailable states return."
  },
  "SC-31": {
    "title": "Confirmations waiting",
    "workflow": "People and pipeline",
    "objective": "Verify that pending role confirmations do not grant access.",
    "jumpTo": [
      "Operations → Roles & Permissions"
    ],
    "startingState": "Rowan Ellis has an unconfirmed Response Coordinator role. Casey Kim, Technical Coordinator, has a pending SPILL Admin confirmation from the Connect feed.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Operations → Roles & Permissions**.",
        "expected": "Rowan's role is unconfirmed; Casey's Admin confirmation is pending."
      },
      {
        "action": "Inspect the access associated with both records.",
        "expected": "Rowan cannot perform coordinator work; Casey gains no Admin access from the pending confirmation."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Both confirmations return pending."
  },
  "SC-32": {
    "title": "Applications at every stage",
    "workflow": "People and pipeline",
    "objective": "Inspect leadership applications across six stages.",
    "jumpTo": [
      "Leadership Applications"
    ],
    "startingState": "Alex Moreno (9001): Submitted; Blake O'Neill (9002): Under Review; Charlie Nguyen (9003): Recommended; Dana Walsh (9004): Returned for Information; Emery Santos (9005): Approved; Gray Lindqvist (9007): Pending Activation.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Leadership Applications** and find each applicant by name.",
        "expected": "All six stages appear."
      },
      {
        "action": "Open an application and inspect its contents.",
        "expected": "Each includes full answers, an uploaded résumé, and a cover letter."
      },
      {
        "action": "Open Gray Lindqvist's application.",
        "expected": "Appointment: SPILL Operations Coordinator; effective 5 January 2027; appointing authority: Board of Directors, dated 20 November 2026. All appointment details are fictional."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All six applications return to their stages."
  },
  "SC-33": {
    "title": "Mail in trouble",
    "workflow": "Mail and operations",
    "objective": "Compare recovery controls for four mail queue states.",
    "jumpTo": [
      "Operations → Mail Queue"
    ],
    "startingState": "Four messages are Held, Failed, Uncertain (no response from the mail service), and Suppressed.",
    "precautions": [
      "Inspect sending-state differences only in an isolated test environment. Do not switch off Development Mode or release mail on the live site for this test."
    ],
    "steps": [
      {
        "action": "Go to **Operations → Mail Queue**.",
        "expected": "Failed and Uncertain are under **Queued**, Suppressed is under **Stopped**, and Held is under **Held Mail**."
      },
      {
        "action": "Inspect the Held message's controls. Compare its release wording with Development Mode on and off in an isolated environment only.",
        "expected": "Release or discard is available; wording differs between sending states."
      },
      {
        "action": "Inspect the other three messages.",
        "expected": "Failed offers **Retry**; Uncertain offers **It Was Sent** and **It Was Not Sent — Send Again**; Suppressed has no send action."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All four messages return to their original states."
  },
  "SC-34": {
    "title": "Reminders due",
    "workflow": "Mail and operations",
    "objective": "Verify that reminder holds prevent bulk sending.",
    "jumpTo": [
      "More → Reminders"
    ],
    "startingState": "Four reminders are due: Dana Walsh (9004) was reminded about an hour ago; Blake O'Neill (9002) already has a scheduled reminder; Emery Santos (9005) is away this week; Alex Moreno (9001) was offered the SPILL within the last two hours.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **More → Reminders**.",
        "expected": "All four supporters appear as held, each with its reason."
      },
      {
        "action": "Run the bulk-send preview.",
        "expected": "Four held; zero sent."
      },
      {
        "action": "Inspect available controls.",
        "expected": "Holds cannot be overridden here and lift automatically when their reasons no longer apply."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The case and four reminder holds return."
  },
  "SC-35": {
    "title": "Intake closed, on break, closed while writing",
    "workflow": "Guided states",
    "objective": "Verify intake closure, break mode, and closure during message composition.",
    "jumpTo": [
      "Operations → Settings",
      "Public home page"
    ],
    "startingState": "Guided scenario; no seeded case. Record the original intake and break settings first.",
    "precautions": [
      "Use an isolated test environment for changes affecting the public intake form. Restore settings after testing."
    ],
    "steps": [
      {
        "action": "Go to **Operations → Settings** and turn **Accept new SPILLs** off. Open the public home page in a second tab.",
        "expected": "The form is replaced by the closed notice and support resources."
      },
      {
        "action": "In Settings, enable **On a break** instead, then reload the home page.",
        "expected": "The break notice and resources appear."
      },
      {
        "action": "Restore intake temporarily so the form is available, open it, and begin writing a fictional SPILL. In a second tab, turn intake off, then submit the form.",
        "expected": "The submission is refused and the written text remains on the page."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Return intake and break settings to their original values (the source walkthrough assumes Accept new SPILLs on and On a break off)."
  },
  "SC-36": {
    "title": "Applications closed, no sessions, Join link states",
    "workflow": "Guided states",
    "objective": "Verify application closure, unavailable sessions, and Join link states.",
    "jumpTo": [
      "Operations → Settings",
      "Apply",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Guided scenario; no seeded records. Record the original application and training-session settings.",
    "precautions": [
      "Use an isolated test environment for changes to public application availability. Use only test applicant links."
    ],
    "steps": [
      {
        "action": "Go to **Operations → Settings** and turn **Student Supporter applications** off. Open the public Apply page.",
        "expected": "The closed state appears."
      },
      {
        "action": "Turn applications back on with no upcoming training session, then reopen Apply.",
        "expected": "No session can be chosen."
      },
      {
        "action": "Go to **Operations → Development → Test Mailbox**, open a test applicant email, and follow its **Join** link.",
        "expected": "The page opens for that applicant."
      },
      {
        "action": "Change the last characters of the test link and open it again.",
        "expected": "The invalid-link state appears. A genuinely expired link shows the expired state; changing characters alone does not test expiry."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Return application and session availability to their original state (the source walkthrough assumes applications on and a session available)."
  },
  "SC-37": {
    "title": "Status page in trouble",
    "workflow": "Guided states",
    "objective": "Verify public service status indicators and understand automatically detected states.",
    "jumpTo": [
      "Public Status page",
      "Operations → Settings"
    ],
    "startingState": "Guided scenario; nothing seeded. Record the original intake and email sending settings.",
    "precautions": [
      "Use isolated testing for status-affecting settings. Do not deliberately cause a database outage."
    ],
    "steps": [
      {
        "action": "Open the public **Status** page.",
        "expected": "The Spill and Email sections display their current states."
      },
      {
        "action": "Go to **Operations → Settings**, turn **Accept new SPILLs** off, and reload Status.",
        "expected": "Spill shows **Paused**."
      },
      {
        "action": "Pause sending in Settings and reload Status.",
        "expected": "Email shows **Paused** while mail waits."
      },
      {
        "action": "Review the limits of this test.",
        "expected": "**Partly Working** is derived from alert/health checks, such as overdue mail or a silent scheduler. **Down** appears only when the database cannot be reached. Neither has a manual setting."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Return intake and sending to their original values (the source walkthrough assumes intake on and sending unpaused)."
  },
  "SC-38": {
    "title": "Banners that never fire, and Verify Identity",
    "workflow": "Guided states",
    "objective": "Verify step-up authentication and understand why aging banners cannot be reproduced here.",
    "jumpTo": [
      "More → Reminders"
    ],
    "startingState": "Guided scenario; nothing seeded. Aging banners count real SPILLs only and do not fire during Development Mode, regardless of test record age.",
    "precautions": [
      "Never leave a real SPILL waiting to trigger a banner. Test banners only in isolated staging with synthetic records or a test-only clock/threshold fixture."
    ],
    "steps": [
      {
        "action": "Go to **More → Reminders** as a fixture coordinator.",
        "expected": null
      },
      {
        "action": "Start a bulk send.",
        "expected": "**Verify Identity** appears before anything sends."
      },
      {
        "action": "Inspect the experience with an account without a passkey.",
        "expected": "The account is directed to **Your Account** to add one. Nothing sends until the identity check passes."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "No scenario settings or records require restoration."
  },
  "SC-39": {
    "title": "Activation day",
    "workflow": "People and pipeline",
    "objective": "Verify activation eligibility and the effect of an existing pause.",
    "jumpTo": [
      "Membership",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Harper Quinn has met all requirements, including approved practice in SC-28. Sofia Marino is missing only Practice.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Membership** and find Harper Quinn.",
        "expected": "Her record indicates one click from activation."
      },
      {
        "action": "Select **Approve Activation** on Harper's record.",
        "expected": "She becomes active; an activation email appears in **Operations → Development → Test Mailbox**."
      },
      {
        "action": "Find Sofia Marino and select **Approve Activation**.",
        "expected": "The portal refuses and identifies only Practice."
      },
      {
        "action": "Using an eligible paused test record from SC-30, inspect the activation outcome.",
        "expected": "Activation while paused results in **Active** with availability **Unavailable**."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Harper returns to trainee; Sofia's record returns unchanged. If you changed an SC-30 fixture, reset that scenario too."
  },
  "SC-40": {
    "title": "Practice: the three missing states",
    "workflow": "Practice",
    "objective": "Inspect additional practice states and retained feedback history.",
    "jumpTo": [
      "Practice Review"
    ],
    "startingState": "Elias Ford declined without penalty; Ruth Callahan's first attempt was cancelled and a second offered; Devon Achebe's attempt is queued with email unsent.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Practice Review** and find each trainee.",
        "expected": "Elias shows **Declined**; Ruth shows a cancelled attempt plus a new offer; Devon shows **Queued**."
      },
      {
        "action": "Open Indigo Reyes's attempt from SC-28 and inspect the feedback.",
        "expected": "A discarded first draft remains beneath the live draft, preserving both versions."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The practice attempts return to their original states."
  },
  "SC-41": {
    "title": "Renewal required",
    "workflow": "People and pipeline",
    "objective": "Verify annual renewal records and the new-year start restriction.",
    "jumpTo": [
      "Membership",
      "Operations → Settings"
    ],
    "startingState": "Greta Lindholm (9020) was Active with every requirement met last year. This year is **Renewal Required**; prior-year evidence does not satisfy new requirements. Prior Resource and Topics and Comfort forms remain filed under last year with refiling offered.",
    "precautions": [
      "Do not actually start a new year on the live site or create/leave open a real SPILL to provoke this restriction. Test the blocked action only when its prerequisite is safely established."
    ],
    "steps": [
      {
        "action": "Open **Membership**, find Greta, and switch between the two years.",
        "expected": "The Years history preserves last year's active record and this year's outstanding requirements."
      },
      {
        "action": "Go to **Operations → Settings** and inspect the new-year start action. In an authorized environment where a non-test open SPILL already prevents the action, test the refusal.",
        "expected": "Starting the year is refused while any non-test SPILL is open. Do not proceed if the block is absent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Greta's two year records return as loaded. The year is not started as part of this scenario."
  },
  "SC-42": {
    "title": "Evidence that arrived early",
    "workflow": "People and pipeline",
    "objective": "Inspect workbook evidence that cannot yet be linked and the handling of duplicate or invalid evidence.",
    "jumpTo": [
      "Applicants",
      "Operations → Health → Workbook Reports"
    ],
    "startingState": "Remy Castillo is invited; his workbook training check-in remains unlinked, so portal attendance shows **Coming**. Lena Fischer was invited to a session that ended twelve days ago.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Applicants** and find Remy Castillo.",
        "expected": "Attendance shows **Coming**."
      },
      {
        "action": "Go to **Operations → Health → Workbook Reports** and inspect workbook linking.",
        "expected": "Remy's check-in is unlinked; a second evidence event for an address without a record is held."
      },
      {
        "action": "Review the evidence processing pass.",
        "expected": "A duplicate check-in writes nothing; a workbook tick claiming practice approval is refused because practice approval happens only in the portal. These appear in the pass, not as resting rows."
      },
      {
        "action": "Inspect Lena's missed-training outcome after the next pass.",
        "expected": "She moves to **Missed Training** and receives the missed-training email."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The check-in returns unlinked and Remy's attendance returns to **Coming**."
  },
  "SC-43": {
    "title": "Waiting for Connect",
    "workflow": "People and pipeline",
    "objective": "Compare a completed applicant awaiting Connect with a Connect member who has no SPILL role.",
    "jumpTo": [
      "Membership",
      "Applicants"
    ],
    "startingState": "Nadia Rahman's forms and evidence are complete, but her Connect record is missing.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Membership** and find Nadia Rahman.",
        "expected": "Her record shows **Waiting**, identifies the missing Connect record, and the applicant record shows the same wait."
      },
      {
        "action": "Compare Nadia with Kai Outsider, referenced in SC-36's guided walk.",
        "expected": "Nadia is waiting for a link; Kai has no SPILL role. A Connect member without a SPILL role cannot enter the portal."
      }
    ],
    "notes": [
      "The supplied SC-36 instructions do not actually describe how to access Kai Outsider. Verify the fixture/navigation before publishing this cross-reference."
    ],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Nadia's record returns to Waiting."
  },
  "SC-44": {
    "title": "Corrected by hand",
    "workflow": "People and pipeline",
    "objective": "Verify manual requirement corrections, their audit trail, and default comfort answers.",
    "jumpTo": [
      "Membership"
    ],
    "startingState": "Felix Wagner has Training and Practice marked Done by coordinator correction. His Topics form was manually marked Done, so every comfort answer is the form's middle default. Connect access is on.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Membership** and find Felix Wagner.",
        "expected": "Training and Practice show **Done**, and he is one click from activation, like Harper in SC-39."
      },
      {
        "action": "Open his audit trail.",
        "expected": "The manual correction is recorded."
      },
      {
        "action": "Inspect comfort answers.",
        "expected": "Every answer is the middle default, not a selection made on his behalf."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Felix's record returns with the correction intact."
  },
  "SC-45": {
    "title": "Confirmation declined",
    "workflow": "People and pipeline",
    "objective": "Compare confirmed, declined, and revoked role confirmations.",
    "jumpTo": [
      "Operations → Roles & Permissions"
    ],
    "startingState": "Sana Iqbal is confirmed as SPILL Admin, filling one of two seats; Casey Kim's SC-31 pending confirmation is for the second seat. Theo Lindgren's Response Coordinator confirmation was declined. June Castellano's Admin confirmation was revoked after Connect stopped carrying the label.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Operations → Roles & Permissions**.",
        "expected": "All three confirmation outcomes appear."
      },
      {
        "action": "Inspect Theo's record.",
        "expected": "Ordinary supporter permissions remain; confidential coordinator permissions are withheld."
      },
      {
        "action": "Open June's record.",
        "expected": "Revocation and its reason are recorded."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All three confirmation outcomes return."
  },
  "SC-46": {
    "title": "Suspended mid-work",
    "workflow": "People and pipeline",
    "objective": "Compare four access-loss states, restoration authority, and assignment protection.",
    "jumpTo": [
      "Membership",
      "View · Marco Ruiz"
    ],
    "startingState": "Marco Ruiz (9021) was suspended while holding an accepted SPILL with a draft. Ingrid Voss (9022) has a centre disable. Tomas Herrera (9023) was switched off by Connect. Carol Whitaker (9024) was removed on Connect.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Membership** and inspect Marco's record.",
        "expected": "His case is marked let-go; the draft is frozen. A coordinator can restore him from this record."
      },
      {
        "action": "Inspect Ingrid's record.",
        "expected": "The centre's reason is recorded; restoration is refused while the disable remains."
      },
      {
        "action": "Inspect Tomas and Carol.",
        "expected": "Tomas shows the lifting state, Connect's switch-off is recorded, and no notice has been sent. Carol shows removal on Connect; the removal can be lifted only from Connect."
      },
      {
        "action": "Select **View** to act as Marco and open his accepted SPILL.",
        "expected": "It is read-only."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All four access-loss states return."
  },
  "SC-47": {
    "title": "Leadership: the other half",
    "workflow": "People and pipeline",
    "objective": "Inspect additional leadership pipeline states and completed activation.",
    "jumpTo": [
      "Leadership Applications",
      "Operations → Development → Test Mailbox"
    ],
    "startingState": "Kit Almeida (9025): draft; Ruth Osei (9026): declined with panel reason; Ben Kowalski (9027): withdrew; Ana Beltran (9028): interest only; Chris Yamada (9029): appointed through activation; Pat Sullivan (9030): confirmed with onboarding assigned but incomplete.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Leadership Applications** and find all six records.",
        "expected": "Each shows its corresponding state."
      },
      {
        "action": "Open Chris Yamada's record.",
        "expected": "Connect confirmation, completed onboarding, and activation are recorded. His activation email appears in **Operations → Development → Test Mailbox**."
      },
      {
        "action": "Open Blake O'Neill's SC-32 application.",
        "expected": "Two panel review notes are visible."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All six records return to their original states."
  },
  "SC-48": {
    "title": "Answered by email",
    "workflow": "Matching and offers",
    "objective": "Verify that email replies can record offer decisions and generate an alternate.",
    "jumpTo": [
      "Open case · Track Decisions",
      "Replies & Exceptions",
      "Offer to Supporters"
    ],
    "startingState": "Owen Delgado (9035) accepted by email; Marta Kowalska (9036) declined by email.",
    "precautions": [],
    "steps": [
      {
        "action": "Open the case and go to **Track Decisions**.",
        "expected": "Owen shows **Accepted**, Marta **Declined**, and both are marked answered by email."
      },
      {
        "action": "Go to **Replies & Exceptions**.",
        "expected": "Both reply emails are imported and filed against the case."
      },
      {
        "action": "Go to **Offer to Supporters**.",
        "expected": "Blake O'Neill (9002) is proposed as the unsent **Alternate** for Marta's slot."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The two email decisions and unsent alternate return."
  },
  "SC-49": {
    "title": "Replies and exceptions",
    "workflow": "Mail and operations",
    "objective": "Inspect inbound mail dispositions, deduplication, and restricted flagged-case mail.",
    "jumpTo": [
      "Replies & Exceptions",
      "Triage"
    ],
    "startingState": "One unmatched reply is in Exceptions; an auto-reply is Ignored; a verified delivery failure is Imported against Marta Kowalska's SC-48 offer; a duplicate was refused. A reply concerning SC-07 is flagged case mail.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Replies & Exceptions** and inspect **Exceptions**, **Ignored**, and **Imported**.",
        "expected": "The expected messages appear in their respective dispositions."
      },
      {
        "action": "Open the unmatched exception.",
        "expected": "It can be filed against a record or closed."
      },
      {
        "action": "Locate the message that arrived twice.",
        "expected": "Only one row exists; the duplicate created no second row."
      },
      {
        "action": "Inspect **Triage** with the appropriate fixture leadership access.",
        "expected": "SC-07's flagged case mail is readable only by leadership."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The messages return to their original dispositions."
  },
  "SC-50": {
    "title": "Link expired",
    "workflow": "Guided states",
    "objective": "Verify expired recipient links and the once-per-day replacement limit.",
    "jumpTo": [
      "Operations → Development → Test Mailbox",
      "Operations → Settings"
    ],
    "startingState": "Guided scenario; no seeded record of its own. Requires SC-24's delivered email and fictional.spiller.sc24@wisc.edu. Record the current recipient.invitation_days value.",
    "precautions": [
      "Change recipient link settings only in an isolated test environment, because the setting may affect other links."
    ],
    "steps": [
      {
        "action": "Go to **Operations → Development → Test Mailbox**, open SC-24's final email, and follow the recipient link.",
        "expected": "The recipient page opens."
      },
      {
        "action": "Go to **Operations → Settings** and set `recipient.invitation_days` to `0`. Reopen the same link.",
        "expected": "The expired-link notice appears with an option to request a new link."
      },
      {
        "action": "Request a new link using the fictional SC-24 address.",
        "expected": "A fresh link arrives in the Test Mailbox."
      },
      {
        "action": "Request another link on the same day.",
        "expected": "The daily limit message appears and no second replacement is sent."
      }
    ],
    "notes": [
      "Seeded delivered packages have fresh links. The setting is used to reproduce expiry; no seeded SPILL starts with an already-expired link."
    ],
    "cleanupType": "restore",
    "cleanup": "Return `recipient.invitation_days` to its original value."
  },
  "SC-51": {
    "title": "The uploaded file",
    "workflow": "People and pipeline",
    "objective": "Verify that an uploaded onboarding form attachment is accessible from both record views.",
    "jumpTo": [
      "Applicants",
      "Onboarding form responses"
    ],
    "startingState": "Amara Diallo submitted the Recognize, Respond, Refer completion screenshot through the onboarding form's file question.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Applicants** and find Amara Diallo.",
        "expected": "The response and its attachment appear on her page."
      },
      {
        "action": "Open the upload.",
        "expected": "The completion screenshot is attached and readable."
      },
      {
        "action": "Open the onboarding form's responses view and locate the same response.",
        "expected": "The same filed response and file are readable from the form view as well."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. Amara's filed form returns."
  },
  "SC-52": {
    "title": "Written from scratch",
    "workflow": "Mail and operations",
    "objective": "Verify custom email template creation, reuse, and open tracking.",
    "jumpTo": [
      "Website & Email → Email Templates",
      "Operations → Development → Test Mailbox",
      "Mail → Write an Email"
    ],
    "startingState": "The custom template **A note before break** originated in Write an Email and was saved by sending.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Website & Email → Email Templates**.",
        "expected": "A note before break is published."
      },
      {
        "action": "Go to **Operations → Development → Test Mailbox**. Inspect the captured send to supporters.",
        "expected": "One send is captured and marked opened; **Email Opens** records an open for the template."
      },
      {
        "action": "Go to **Mail → Write an Email**, choose the saved template, and send using the isolated fictional test recipients.",
        "expected": "The template can be reused without rewriting it."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The published template and its original captured send return."
  },
  "SC-53": {
    "title": "The one real copy",
    "workflow": "Guided states",
    "objective": "Verify external development-copy delivery without enabling it on the live site.",
    "jumpTo": [
      "Operations → Development"
    ],
    "startingState": "Guided scenario; nothing seeded. Requires an isolated test environment and an approved inbox you control. SC-52's fictional template can be used.",
    "precautions": [
      "Never set `testing.mail_copies_to` on the live site. Do not send real SPILL content or private information externally."
    ],
    "steps": [
      {
        "action": "On the live site, inspect **Operations → Development → testing.mail_copies_to** without changing it.",
        "expected": "The setting is blank; no external copies are sent while blank."
      },
      {
        "action": "In an isolated test environment only, set `testing.mail_copies_to` to an approved address you control.",
        "expected": null
      },
      {
        "action": "Send a fictional test email (for example, SC-52's template).",
        "expected": null
      },
      {
        "action": "Check the approved destination inbox.",
        "expected": "The copy includes the `[Development]` subject prefix, development-copy banner, intended recipient label, and actual destination."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Clear `testing.mail_copies_to` in the isolated environment and confirm it is blank."
  },
  "SC-54": {
    "title": "Half told",
    "workflow": "Mail and operations",
    "objective": "Verify that a partially completed portal-update send targets only remaining recipients.",
    "jumpTo": [
      "Operations → Development → Test Mailbox",
      "Membership"
    ],
    "startingState": "Half of this year's active supporters have a captured portal-update email; half do not. An applications digest for Cleo Marchetti (Membership Coordinator) is also captured.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Operations → Development → Test Mailbox** and find the portal-update email.",
        "expected": null
      },
      {
        "action": "Compare captured recipients against this year's active supporters in **Membership**.",
        "expected": "The summary counts both groups; a portal-update send targets only the supporters still waiting."
      },
      {
        "action": "Locate Cleo Marchetti's captured applications digest (E-5).",
        "expected": "The copy follows the morning send's queue behavior; the digest counts real applications only."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The half-sent portal update and captured digest return."
  },
  "SC-55": {
    "title": "What the workbook sees",
    "workflow": "Guided states",
    "objective": "Verify that workbook reports exclude test records and handle acknowledgement errors.",
    "jumpTo": [
      "Membership workbook",
      "Operations → Health → Workbook Reports"
    ],
    "startingState": "Guided scenario; no seeded records of its own. The exclusion of test data is the behavior under test.",
    "precautions": [
      "Perform any intentional workbook corruption in an isolated copy with authorized synthetic evidence; do not change real organizational records."
    ],
    "steps": [
      {
        "action": "In the Membership workbook, run each report pull: SPILLs, Assignments, Supporters, Membership, Practice, Replies, Applicants, and the Resource form.",
        "expected": "Every pull excludes test SPILLs, fictional supporters, test replies, test applicants, and test form responses."
      },
      {
        "action": "Go to **Operations → Health → Workbook Reports**. Compare the rows touched and waiting before a pull with the cursor after it.",
        "expected": "Acknowledging the pull clears the waiting rows."
      },
      {
        "action": "Inspect a pull acknowledgement carrying errors.",
        "expected": "Rows named in the errors remain waiting."
      },
      {
        "action": "In an isolated workbook copy, enter an incorrect value in a pulled sheet cell, save, and pull again.",
        "expected": "The affected row is held back and identified."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "No portal setting requires restoration. Discard or undo any intentional change to the isolated workbook copy."
  },
  "SC-56": {
    "title": "Roster import",
    "workflow": "Guided states",
    "objective": "Verify roster import preview outcomes without committing an import.",
    "jumpTo": [
      "Membership → Campus Roster"
    ],
    "startingState": "Guided scenario. Fixture file: `ops/roster-import-preview.csv` in the SPILL project. All people in the fixture are fictional.",
    "precautions": [
      "Preview only; do not confirm the import."
    ],
    "steps": [
      {
        "action": "Go to **Membership → Campus Roster**, select the fixture CSV, and map Name, Email, SSID, Status, Availability, Participation.",
        "expected": null
      },
      {
        "action": "Inspect Petra Nilsen and Felix Wagner.",
        "expected": "Petra is **Add**, with a new supporter ID and requirements grandfathered as a new Active supporter. Felix is **Update**, with a new ID because he has none; complete evidence remains unchanged."
      },
      {
        "action": "Inspect Greta Lindholm.",
        "expected": "**No Change**; her existing Renewal Required decision is preserved, not overwritten by the upload."
      },
      {
        "action": "Inspect Jamie Okafor and Marta Kowalska.",
        "expected": "Jamie is fully grandfathered because he has an ID and no requirement evidence. Marta is grandfathered for remaining requirements; only Practice remains outstanding."
      },
      {
        "action": "Inspect Carol Whitaker and the final wisc.edu address.",
        "expected": "Carol is **Update**, noted as a fictional supporter switched back on for testing; the final address is **Skip** because testing accepts only fictional addresses."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Close the unconfirmed preview. No data changes are made by previewing."
  },
  "SC-57": {
    "title": "Publish and roll back",
    "workflow": "Guided states",
    "objective": "Verify publish-only content editing, version rollback, and protection of existing form answers.",
    "jumpTo": [
      "Website & Email → Website",
      "Website & Email → Forms"
    ],
    "startingState": "Guided scenario; there is no draft to seed. A change is either published or unsaved.",
    "precautions": [
      "Run in an isolated test environment. Publishing changes live wording in that environment immediately; rollback does not erase version history."
    ],
    "steps": [
      {
        "action": "Go to **Website & Email → Website**, change one line, and select **Publish**.",
        "expected": "The wording goes live immediately; history records a new version with your note and name."
      },
      {
        "action": "Open history and roll back to the previous version.",
        "expected": "The old wording is restored and rollback creates a new history version; no version is overwritten."
      },
      {
        "action": "In **Forms**, inspect the publish handling for a stray setting left by a removed question (S-2).",
        "expected": "The stray setting is dropped with a warning identifying it."
      },
      {
        "action": "In the isolated fixture, remove a question used by a filed form and try publishing.",
        "expected": "Publication is refused and the question is identified; existing answers are protected."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "Roll back the Site wording in step 2. Discard any unsaved/refused Forms changes; restore any other successful test changes to their original values."
  },
  "SC-58": {
    "title": "Settings that change the furniture",
    "workflow": "Guided states",
    "objective": "Verify five settings that change portal behavior and public navigation.",
    "jumpTo": [
      "Operations → Settings"
    ],
    "startingState": "Guided scenario; no seeded records of its own. Requires SC-21, SC-24, and SC-54 fixtures. Record all original values.",
    "precautions": [
      "Change these settings only in isolated testing. Restore each value after its individual check."
    ],
    "steps": [
      {
        "action": "Go to **Operations → Settings** and turn `questions.enabled` off. Open SC-21's thread.",
        "expected": "New questions cannot be submitted; existing questions can still be answered. Restore the setting."
      },
      {
        "action": "Turn `feedback.enabled` off and open SC-24's recipient page.",
        "expected": "The rating and testimonial form disappears. Restore the setting."
      },
      {
        "action": "Turn `applications.digest` off.",
        "expected": "The morning applications email stops; SC-54 provides an example of a captured digest. Restore the setting."
      },
      {
        "action": "Set `completion.rule` to `Manual` and inspect a test send.",
        "expected": "A SPILL does not close automatically when the mail service accepts the final email; a coordinator must close it. Restore the setting."
      },
      {
        "action": "Compare `site.explore_page` in its three states.",
        "expected": "**On:** Explore replaces Resources in public navigation. **Hidden:** `/explore/` remains accessible without a navigation link. **Off:** the page is unavailable. Restore the setting."
      }
    ],
    "notes": [
      "Resources snapshot age (P-2) cannot be reproduced in this library. Loading fetches a fresh snapshot; it becomes stale only after going unfetched beyond `resources.max_age_days` (14 days unless changed). No setting makes a fresh snapshot old."
    ],
    "cleanupType": "restore",
    "cleanup": "Verify all five settings match their original values."
  },
  "SC-59": {
    "title": "Alumni, last year",
    "workflow": "People and pipeline",
    "objective": "Verify alumni list visibility, uploaded-record precedence, and newsletter sign-ups.",
    "jumpTo": [
      "Membership → Alumni",
      "Public Alumni page"
    ],
    "startingState": "Five uploaded alumni records for the ended year: Maren Solberg, Deshawn Price, Anouk Verhoeven, Greta Lindholm, and Silas Berg.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Membership → Alumni**.",
        "expected": "All five uploaded rows appear; Silas Berg is marked hidden."
      },
      {
        "action": "Open the public **Alumni** page.",
        "expected": "Four names appear; Silas is excluded publicly but remains visible to Membership."
      },
      {
        "action": "Compare Greta Lindholm's entry in both views.",
        "expected": "The uploaded record takes precedence over SPILL's record for the same year; the role shows Membership Coordinator."
      },
      {
        "action": "Check sign-ups in **Membership → Alumni**.",
        "expected": "Maren Solberg has requested alumni news."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All five rows and the sign-up return."
  },
  "SC-60": {
    "title": "Bug reports",
    "workflow": "Mail and operations",
    "objective": "Inspect three bug report outcomes.",
    "jumpTo": [
      "Operations → Bug Reports"
    ],
    "startingState": "Open: mailbox loses reader's place. Fixed: response draft saved twice on slow connection. Dismissed: countdown reflected the reporter's laptop clock.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Operations → Bug Reports**.",
        "expected": "Three reports appear as **Open**, **Fixed**, and **Dismissed**."
      },
      {
        "action": "Open each report and read its details and outcome.",
        "expected": "Each is filed through the portal under its named fictional reporter."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All three bug reports return to their original states."
  },
  "SC-61": {
    "title": "Recruitment",
    "workflow": "People and pipeline",
    "objective": "Inspect recruitment requests, a draft campaign, and the automation approval restriction.",
    "jumpTo": [
      "Membership → Recruitment"
    ],
    "startingState": "The queue contains one unhandled contact request, one handled group request, one unsent campaign, and one unapproved automation fingerprint.",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Membership → Recruitment**.",
        "expected": null
      },
      {
        "action": "Open the waiting contact request.",
        "expected": "A sophomore asks how people join; the request is unhandled."
      },
      {
        "action": "Open the group request.",
        "expected": "A school counseling office requested a classroom visit; the Associate Director marked it handled."
      },
      {
        "action": "Inspect the campaign draft.",
        "expected": "It is written but unsent."
      },
      {
        "action": "Inspect automation approval.",
        "expected": "The fingerprint of the current email, theme, and contact settings has not been approved; automatic recruitment emails cannot send until approval."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. All four items return as loaded."
  },
  "SC-62": {
    "title": "Identity purge, previewed",
    "workflow": "Guided states",
    "objective": "Preview an identity purge without executing it.",
    "jumpTo": [
      "Identity Mappings"
    ],
    "startingState": "Guided scenario; use a completed test SPILL, preferably SC-26. Access to Identity Mappings requires its own permission, separate from other Operations access.",
    "precautions": [
      "PREVIEW ONLY. Identity purge is irreversible. Never execute it as part of a scenario."
    ],
    "steps": [
      {
        "action": "Open **Identity Mappings** with the appropriate test permission.",
        "expected": null
      },
      {
        "action": "Select a completed test SPILL (SC-26 is recommended).",
        "expected": null
      },
      {
        "action": "Run the preview only.",
        "expected": "It identifies selected SPILLs, blocked records and reasons (open workflow, open leadership review, queued email to the writer), affected stores, and the number of private links and sessions that would stop."
      },
      {
        "action": "Read the preview's limits.",
        "expected": "Purge does not remove addresses from mailboxes, the SPILL's own words, spreadsheet history, exports, or backups."
      },
      {
        "action": "Close the preview without executing.",
        "expected": "The selection is discarded."
      }
    ],
    "notes": [],
    "cleanupType": "restore",
    "cleanup": "No purge is performed. Switching testing off removes the test SPILL itself; do not switch modes on the live site just to reset this scenario."
  },
  "SC-63": {
    "title": "One in, this morning",
    "workflow": "Responses and review",
    "objective": "Verify the Today queue for a claimed case with a new response.",
    "jumpTo": [
      "Today → Responses to Review",
      "Open case · Review Responses"
    ],
    "startingState": "Charlie Nguyen (9003) submitted this morning. Jordan Rivera, Response Coordinator, holds the case. Alex Moreno (9001) and Gray Lindqvist (9007) have unanswered offers.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → Responses to Review**.",
        "expected": "The case appears with Jordan's name."
      },
      {
        "action": "Open the case using its scenario name and go to **Review Responses**.",
        "expected": "Charlie's response is ready for review and dated this morning."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The claimed case and new response return."
  },
  "SC-64": {
    "title": "Three in, waiting days",
    "workflow": "Responses and review",
    "objective": "Verify an unclaimed case with three older responses and two outstanding offers.",
    "jumpTo": [
      "Today → Responses to Review",
      "Open case · Review Responses"
    ],
    "startingState": "Alex Moreno (9001) submitted a strong response; Blake O'Neill (9002) submitted a short, generic one; Charlie Nguyen (9003) submitted one in between. Dana Walsh (9004) and Gray Lindqvist (9007) have unanswered offers.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → Responses to Review**.",
        "expected": "This case appears unclaimed alongside SC-18 and SC-63."
      },
      {
        "action": "Open the case and go to **Review Responses**. Read all three responses.",
        "expected": "All are ready for review; the case has been waiting since earlier in the week."
      },
      {
        "action": "Claim the case as the test coordinator.",
        "expected": "The scenario provides an unclaimed case for practicing this action."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The three responses and unclaimed state return."
  },
  "SC-65": {
    "title": "Two questions open",
    "workflow": "Responses and review",
    "objective": "Verify two concurrent unanswered questions on a claimed case.",
    "jumpTo": [
      "Today → A Student Supporter Has a Question",
      "Open case · Questions"
    ],
    "startingState": "Finley Adeyemi (9006) asks whether asking about the SPILLer's girlfriend crosses into relationship advice. Gray Lindqvist (9007) asks whether a specific place can be named. The Response Coordinator holds the case.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → A Student Supporter Has a Question**.",
        "expected": "Both questions appear with the coordinator's name."
      },
      {
        "action": "Open the case and its **Questions** thread.",
        "expected": "Both questions are unanswered."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The two open questions return."
  },
  "SC-66": {
    "title": "Asked before writing",
    "workflow": "Responses and review",
    "objective": "Verify a question submitted before drafting on a fresh, unclaimed case.",
    "jumpTo": [
      "Today → A Student Supporter Has a Question",
      "Open case · Questions"
    ],
    "startingState": "Dana Walsh (9004) accepted and asked whether she can mention her own grandfather's death. Wren Nakamura (9009) and Gray Lindqvist (9007) have unanswered offers. The SPILL arrived today.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → A Student Supporter Has a Question**.",
        "expected": "Dana's question appears without a coordinator's name."
      },
      {
        "action": "Open the case and its **Questions** thread.",
        "expected": "Dana's question is open above an empty draft."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The question and fresh case return."
  },
  "SC-67": {
    "title": "Compiled, waiting days",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify an older compiled package waiting for approval on an unclaimed case.",
    "jumpTo": [
      "Today → Final Reply Ready to Approve",
      "Open case · Build Response"
    ],
    "startingState": "Alex Moreno (9001) and Charlie Nguyen (9003) wrote the two approved responses. UHS Let's Talk is included. The package has waited since earlier in the week.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → Final Reply Ready to Approve**.",
        "expected": "The case appears without a coordinator's name alongside SC-22."
      },
      {
        "action": "Open the case and go to **Build Response**.",
        "expected": "The compiled package is present and unsent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The waiting package returns."
  },
  "SC-68": {
    "title": "Compiled this morning",
    "workflow": "Package, sending, the SPILLer's view",
    "objective": "Verify a newly compiled package waiting for approval on a claimed case.",
    "jumpTo": [
      "Today → Final Reply Ready to Approve",
      "Open case · Build Response"
    ],
    "startingState": "Charlie Nguyen (9003) and Dana Walsh (9004) wrote the responses. UHS Let's Talk is included. The Response Coordinator holds the case.",
    "precautions": [],
    "steps": [
      {
        "action": "Open **Today → Final Reply Ready to Approve**.",
        "expected": "The case appears with the coordinator's name."
      },
      {
        "action": "Open the case and go to **Build Response**.",
        "expected": "The package was compiled this morning and remains unsent."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The claimed case and compiled package return."
  },
  "SC-69": {
    "title": "More mail that matches nothing",
    "workflow": "Mail and operations",
    "objective": "Verify multiple unmatched emails of different ages in Replies and Today.",
    "jumpTo": [
      "Replies & Exceptions → Exceptions",
      "Today → An Email Couldn’t Be Matched"
    ],
    "startingState": "Three new exceptions accompany SC-49's existing one: did my spill go through (today); thank you (three days ago); Question, about joining (a week ago).",
    "precautions": [],
    "steps": [
      {
        "action": "Go to **Replies & Exceptions → Exceptions**.",
        "expected": "Four unmatched messages appear with their ages."
      },
      {
        "action": "Open one message.",
        "expected": "Available resolution actions are to file it against a record or close it."
      },
      {
        "action": "Open **Today → An Email Couldn’t Be Matched**.",
        "expected": "Four items appear, one per message, each of a different age."
      }
    ],
    "notes": [],
    "cleanupType": "reset",
    "cleanup": "Select **Reset scenario** on the scenario row and confirm. The three new messages return to Exceptions."
  }
};
