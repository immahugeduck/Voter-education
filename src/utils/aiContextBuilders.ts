import {
  Accomplishment,
  AiInquiryContext,
  LegislativeSession,
  LegislatorScorecard,
  PendingBillSummary,
  RollCallVote,
  SearchedBill,
  UpcomingVoteAlert,
} from "../types";

export function buildBillAiContext(bill: {
  id: string;
  title: string;
  status?: string;
  summary?: string;
  category?: string;
  sponsor?: string;
  impact?: string;
}): AiInquiryContext {
  const copyLines = [
    `Bill: ${bill.id} — ${bill.title}`,
    bill.status ? `Status: ${bill.status}` : null,
    bill.sponsor ? `Sponsor: ${bill.sponsor}` : null,
    bill.category ? `Category: ${bill.category}` : null,
    bill.summary ? `Summary: ${bill.summary}` : null,
    bill.impact ? `Impact: ${bill.impact}` : null,
  ].filter(Boolean);

  return {
    kind: "bill",
    id: bill.id,
    title: bill.title,
    subtitle: bill.sponsor ? `Sponsor: ${bill.sponsor}` : bill.category || "119th Congress Legislation",
    summary: bill.summary || bill.impact || "",
    status: bill.status || "Active Consideration",
    category: bill.category || "Legislation",
    copyText: copyLines.join("\n"),
    suggestedPrompts: [
      `Summarize ${bill.id} in plain language and explain who it affects most.`,
      `What are the strongest bipartisan pros and cons of ${bill.id}?`,
      `What is the current legislative posture and fiscal impact of ${bill.id}?`,
    ],
    raw: {
      id: bill.id,
      title: bill.title,
      status: bill.status,
      synopsis: bill.summary,
      impact: bill.impact,
      category: bill.category,
      sponsor: bill.sponsor,
    },
  };
}

export function buildSummaryAiContext(
  billId: string,
  summary: Partial<PendingBillSummary>
): AiInquiryContext {
  const title = summary.officialTitle || `Legislation ${billId}`;
  const lines = [
    `# ${summary.billId || billId} — ${title}`,
    summary.status ? `Status: ${summary.status}` : null,
    summary.sponsorName
      ? `Sponsor: ${summary.sponsorName}${summary.sponsorPartyChamber ? ` (${summary.sponsorPartyChamber})` : ""}`
      : null,
    summary.plainSummary ? `\nSummary:\n${summary.plainSummary}` : null,
    summary.backgroundContext ? `\nBackground:\n${summary.backgroundContext}` : null,
    summary.keyProvisions?.length
      ? `\nKey Provisions:\n${summary.keyProvisions.map((p) => `- ${p}`).join("\n")}`
      : null,
    summary.financialImpact ? `\nFiscal Outlook:\n${summary.financialImpact}` : null,
  ].filter(Boolean);

  return {
    kind: "bill",
    id: summary.billId || billId,
    title,
    subtitle: summary.sponsorName
      ? `${summary.sponsorName}${summary.sponsorPartyChamber ? ` · ${summary.sponsorPartyChamber}` : ""}`
      : "119th Congress Bill",
    summary: summary.oneLiner || summary.plainSummary || "",
    status: summary.status || "Active Review",
    category: "Bill Briefing",
    copyText: lines.join("\n"),
    suggestedPrompts: [
      `Who is most affected if ${summary.billId || billId} becomes law?`,
      `What are the main constitutional or budgetary concerns with ${summary.billId || billId}?`,
      `What happens next procedurally for ${summary.billId || billId} in the 119th Congress?`,
    ],
    raw: summary as Record<string, unknown>,
  };
}

export function buildAccomplishmentAiContext(item: Accomplishment): AiInquiryContext {
  return buildBillAiContext({
    id: item.id,
    title: item.title,
    status: item.outcome,
    summary: item.synopsis,
    category: item.category,
    impact: item.impact,
  });
}

export function buildSearchedBillAiContext(bill: SearchedBill): AiInquiryContext {
  return buildBillAiContext({
    id: bill.id,
    title: bill.title,
    status: bill.status,
    summary: bill.oneLiner,
    category: bill.category,
    sponsor: bill.sponsor,
  });
}

export function buildLegislatorAiContext(leg: LegislatorScorecard): AiInquiryContext {
  const grade = leg.libertyProsperityIndex?.grade;
  const score = leg.libertyProsperityIndex?.overallScore;
  const copyLines = [
    `Lawmaker: ${leg.name} (${leg.party}-${leg.state}, ${leg.chamber})`,
    `Bioguide ID: ${leg.id}`,
    `Floor Attendance: ${leg.attendanceRate}%`,
    `Bills Sponsored: ${leg.billsSponsored} | Cosponsored: ${leg.billsCosponsored}`,
    grade ? `Liberty & Prosperity Index: Grade ${grade} (${score}/100)` : null,
    leg.committees?.length ? `Committees: ${leg.committees.join(", ")}` : null,
    leg.libertyProsperityIndex?.summary ? `Assessment: ${leg.libertyProsperityIndex.summary}` : null,
  ].filter(Boolean);

  return {
    kind: "legislator",
    id: leg.id,
    title: leg.name,
    subtitle: `${leg.party}-${leg.state} · ${leg.chamber}${grade ? ` · Index Grade ${grade} (${score}/100)` : ""}`,
    summary:
      leg.libertyProsperityIndex?.summary ||
      `${leg.name} represents ${leg.state} in the U.S. ${leg.chamber} with ${leg.attendanceRate}% floor attendance and ${leg.billsSponsored} sponsored bills.`,
    status: `${leg.attendanceRate}% Attendance`,
    category: "Legislator Scorecard",
    copyText: copyLines.join("\n"),
    suggestedPrompts: [
      `Detail ${leg.name}'s Liberty & Prosperity Index grade, pillar scores, and recent voting history.`,
      `Which key 119th Congress bills has ${leg.name} sponsored or voted on recently?`,
      `What standing committees does ${leg.name} serve on and what is their legislative focus?`,
    ],
    raw: {
      id: leg.id,
      name: leg.name,
      party: leg.party,
      state: leg.state,
      chamber: leg.chamber,
      attendanceRate: leg.attendanceRate,
      billsSponsored: leg.billsSponsored,
      libertyProsperityIndex: leg.libertyProsperityIndex,
      committees: leg.committees,
    },
  };
}

export function buildVoteAiContext(vote: RollCallVote): AiInquiryContext {
  const summary = `${vote.question}. Result: ${vote.result} (${vote.yeas} Yea – ${vote.nays} Nay). ${vote.partyBreakdown || ""}`.trim();
  const copyLines = [
    `Roll Call Vote: ${vote.billId} — ${vote.billTitle}`,
    `Chamber: ${vote.votedChamber} (Roll Call #${vote.rollCallNum}) · Date: ${vote.date}`,
    `Question: ${vote.question}`,
    `Outcome: ${vote.result} (${vote.yeas} Yea – ${vote.nays} Nay)`,
    vote.partyBreakdown ? `Party Breakdown: ${vote.partyBreakdown}` : null,
  ].filter(Boolean);

  return {
    kind: "vote",
    id: vote.billId,
    title: vote.billTitle,
    subtitle: `${vote.votedChamber} Roll Call #${vote.rollCallNum} · ${vote.date}`,
    summary,
    status: `${vote.result} (${vote.yeas}–${vote.nays})`,
    category: "Floor Roll Call",
    copyText: copyLines.join("\n"),
    suggestedPrompts: [
      `Explain the key policy arguments behind the ${vote.votedChamber} vote on ${vote.billId}.`,
      `Why did the party breakdown split as "${vote.partyBreakdown || "recorded"}" on ${vote.billId}?`,
      `What happens next for ${vote.billId} after this roll-call vote?`,
    ],
    raw: {
      id: vote.billId,
      title: vote.billTitle,
      status: vote.result,
      synopsis: summary,
      category: `${vote.votedChamber} Roll Call`,
    },
  };
}

export function buildAlertAiContext(alert: UpcomingVoteAlert): AiInquiryContext {
  const copyLines = [
    `Upcoming Scheduled Vote: ${alert.billId} — ${alert.billTitle}`,
    `Scheduled: ${alert.scheduledTime} · Priority: ${alert.importance}`,
    `Plain Summary: ${alert.plainSummary}`,
    alert.billUrl ? `Congress.gov: ${alert.billUrl}` : null,
  ].filter(Boolean);

  return {
    kind: "alert",
    id: alert.billId,
    title: alert.billTitle,
    subtitle: `Scheduled ${alert.scheduledTime} · ${alert.importance} Priority`,
    summary: alert.plainSummary,
    status: `Scheduled: ${alert.scheduledTime}`,
    category: "Upcoming Floor Vote",
    copyText: copyLines.join("\n"),
    suggestedPrompts: [
      `What are the major pros and cons of ${alert.billId} ahead of its scheduled vote?`,
      `How are key senators and representatives expected to vote on ${alert.billId}?`,
      `What real-world impact would ${alert.billId} have if it passes?`,
    ],
    raw: {
      id: alert.billId,
      title: alert.billTitle,
      status: `Scheduled: ${alert.scheduledTime}`,
      synopsis: alert.plainSummary,
      category: alert.importance,
    },
  };
}

export function buildSessionAiContext(session: LegislativeSession): AiInquiryContext {
  const id = `${session.chamber} Session`;
  const copyLines = [
    `Floor Hearing / Debate: ${session.topic}`,
    `Chamber: ${session.chamber} · Date: ${session.date} at ${session.time}`,
    `Status: ${session.status} · Importance: ${session.importance}`,
    `Details: ${session.details}`,
  ].filter(Boolean);

  return {
    kind: "session",
    id,
    title: session.topic,
    subtitle: `${session.chamber} · ${session.date} · ${session.time}`,
    summary: session.details,
    status: session.status,
    category: "Floor Debate & Hearing",
    copyText: copyLines.join("\n"),
    suggestedPrompts: [
      `Summarize this ${session.chamber} debate topic ("${session.topic}") in plain language.`,
      `What are the main bipartisan disagreements surrounding "${session.topic}"?`,
      `Which committees and bills are connected to "${session.topic}"?`,
    ],
    raw: {
      id,
      title: session.topic,
      status: session.status,
      synopsis: session.details,
      category: `${session.chamber} Hearing`,
    },
  };
}
