// ==========================================
// ESTABLISHED BASELINE SEED DATA (119th Congress)
// Automatically superseded by the most recently pulled live API data
// ==========================================

export const FALLBACK_ACCOMPLISHMENTS = [
  {
    id: "H.R. 9468",
    title: "Veterans Benefits Continuity and Supplemental Appropriations Act",
    category: "Veterans & Defense",
    outcome: "Signed into Law",
    date: "2026-10-24",
    synopsis: "Provides $3.2 billion in mandatory supplemental funding for the Department of Veterans Affairs to guarantee uninterrupted disability compensation, pension benefits, and toxic-exposure healthcare claims through Fiscal Year 2027.",
    impact: "Prevents any processing backlog or payment delay for over 6.4 million veterans and surviving families while mandating bi-weekly budget auditing reports to Congress.",
    tags: ["Veterans Affairs", "Appropriations", "Bipartisan"]
  },
  {
    id: "S. 4912",
    title: "National Grid Reliability & Domestic Energy Permitting Accord",
    category: "Infrastructure & Energy",
    outcome: "Passed Senate & House",
    date: "2026-10-21",
    synopsis: "Streamlines federal environmental and judicial review timelines for interstate high-voltage transmission corridors, utility-scale battery storage, and domestic critical mineral processing facilities.",
    impact: "Cuts average federal transmission permitting wait times from 7 years to 24 months while preserving state-level water quality veto rights and tribal revenue-sharing compacts.",
    tags: ["Energy Grid", "Permitting Reform", "Infrastructure"]
  },
  {
    id: "H.R. 8814",
    title: "Continuing Appropriations and Disaster Relief Bridge Act",
    category: "Federal Budget",
    outcome: "Signed into Law",
    date: "2026-10-18",
    synopsis: "Extends federal agency funding operations into the new fiscal quarter and replenishes the FEMA Disaster Relief Fund with $18.5 billion for hurricane and wildfire recovery across southeastern and western states.",
    impact: "Keeps all federal agencies open without furloughs and immediately unlocks municipal rebuilding grants, agricultural disaster loans, and flood-grid repairs.",
    tags: ["FEMA Relief", "Budget Continuity", "Disaster Aid"]
  },
  {
    id: "S. 5104",
    title: "Pharmacy Benefit Manager (PBM) Transparency & Insulin Cost Ceiling Act",
    category: "Health & Care",
    outcome: "Passed Senate — In House Rules",
    date: "2026-10-27",
    synopsis: "Prohibits spread-pricing markups by pharmacy benefit intermediaries on federal and commercial health plans, requires 100% rebate pass-throughs to patients at the pharmacy counter, and caps monthly out-of-pocket costs for inhalers and insulin at $35.",
    impact: "Directly lowers point-of-sale prescription prices for families and protects independent rural pharmacies from predatory reimbursement clawbacks.",
    tags: ["Healthcare", "Prescription Drugs", "Consumer Protection"]
  }
];

export const FALLBACK_SESSIONS = [
  {
    chamber: "Senate",
    date: "2026-10-29",
    time: "10:00 AM EDT",
    topic: "Floor Consideration of S. 5104 (PBM Transparency & Drug Price Relief) & Federal Circuit Nominations.",
    status: "Active",
    importance: "High",
    details: "Senate floor debate on final bipartisan amendments to delink pharmacy benefit manager compensation from drug list prices, followed by cloture votes on appellate judicial nominees."
  },
  {
    chamber: "House",
    date: "2026-10-29",
    time: "12:00 PM EDT",
    topic: "Full Floor Vote on H.R. 7005 (Frontier AI National Security & Compute Audit Mandate).",
    status: "Active",
    importance: "High",
    details: "Pivotal roll-call consideration establishing cybersecurity stress tests for frontier compute clusters while protecting open-weight academic and startup research exemptions."
  },
  {
    chamber: "Joint Committee",
    date: "2026-10-30",
    time: "2:00 PM EDT",
    topic: "Joint Economic Committee Hearing: Algorithmic Rent-Setting & Institutional Single-Family Housing Consolidation.",
    status: "Scheduled",
    importance: "High",
    details: "Bipartisan oversight hearing examining automated property-pricing software, institutional private-equity home purchases, and municipal zoning incentives to expand starter-home supply."
  },
  {
    chamber: "House",
    date: "2026-11-02",
    time: "10:30 AM EST",
    topic: "House Appropriations & Armed Services Joint Briefing on FY2027 National Defense Authorization Conference Report.",
    status: "Scheduled",
    importance: "Medium",
    details: "Reconciling House and Senate provisions on junior enlisted pay raises, shipyard industrial base modernization, and domestic drone procurement."
  }
];

export const FALLBACK_VOTES = [
  {
    billId: "H.R. 9468",
    billTitle: "Veterans Benefits Continuity & Supplemental Appropriations Act",
    rollCallNum: "RC-482",
    votedChamber: "House",
    date: "2026-10-24",
    question: "On Passage of the Bill",
    result: "Passed",
    yeas: 412,
    nays: 14,
    isHighlyDisputed: false,
    partyBreakdown: "Republicans: 205 Yea, 12 Nay; Democrats: 207 Yea, 2 Nay. Overwhelming bipartisan passage."
  },
  {
    billId: "S. 4912",
    billTitle: "National Grid Reliability & Domestic Energy Permitting Accord",
    rollCallNum: "RC-319",
    votedChamber: "Senate",
    date: "2026-10-21",
    question: "On Final Passage",
    result: "Passed",
    yeas: 74,
    nays: 24,
    isHighlyDisputed: false,
    partyBreakdown: "Democrats: 38 Yea, 11 Nay; Republicans: 36 Yea, 13 Nay. Broad bipartisan coalition supporting grid expansion."
  },
  {
    billId: "H.R. 7005",
    billTitle: "Frontier AI National Security & Compute Audit Mandate",
    rollCallNum: "RC-476",
    votedChamber: "House",
    date: "2026-10-19",
    question: "On Passage of the Amended Bill",
    result: "Passed",
    yeas: 238,
    nays: 192,
    isHighlyDisputed: true,
    partyBreakdown: "Republicans: 61 Yea, 154 Nay; Democrats: 177 Yea, 38 Nay. Split over regulatory compliance burdens vs. national security safeguards."
  },
  {
    billId: "S. 5104",
    billTitle: "PBM Transparency & Insulin Cost Ceiling Act",
    rollCallNum: "RC-324",
    votedChamber: "Senate",
    date: "2026-10-27",
    question: "On Cloture on the Motion to Proceed",
    result: "Passed",
    yeas: 82,
    nays: 16,
    isHighlyDisputed: false,
    partyBreakdown: "Democrats: 49 Yea, 1 Nay; Republicans: 33 Yea, 15 Nay. Strong bipartisan demand for pharmacy pricing transparency."
  }
];

export const FALLBACK_SUMMARIES: Record<string, any> = {
  "H.R. 9468": {
    billId: "H.R. 9468",
    officialTitle: "Veterans Benefits Continuity and Supplemental Appropriations Act",
    status: "Signed into Law (October 2026)",
    sponsorName: "Mike Bost",
    sponsorPartyChamber: "Rep (R-IL)",
    oneLiner: "Guarantees uninterrupted VA disability payments and toxic-exposure medical care through Fiscal Year 2027 with strict budget oversight.",
    plainSummary: "This law provides $3.2 billion in mandatory funding to cover an unexpected shortfall at the Department of Veterans Affairs caused by record enrollment under the PACT Act toxic-exposure expansion. It ensures zero delays in monthly disability compensation checks and pension payments for over 6.4 million veterans while requiring the VA Inspector General to submit bi-weekly financial accountability audits to Congress.",
    keyProvisions: [
      "Allocates $2.9 billion directly to the Veterans Benefits Administration compensation and pensions account.",
      "Provides $300 million to clear backlogged toxic-exposure healthcare claims and rural clinic reimbursements.",
      "Mandates bi-weekly expenditure reporting and actuarial forecasting explanations from VA leadership to House and Senate oversight committees."
    ],
    pros: [
      "Prevents any disruption to earned veteran disability and survivor benefit checks.",
      "Enforces strict financial transparency so future VA budget shortfalls are caught months in advance."
    ],
    cons: [
      "Fiscal hawks note that emergency supplemental bills bypass the standard annual appropriations process.",
      "Does not permanently restructure underlying VA IT scheduling and accounting systems."
    ],
    financialImpact: "CBO estimates $3.2 billion in mandatory outlays in FY2027, fully dedicated to existing statutory veteran benefit obligations."
  },
  "S. 4912": {
    billId: "S. 4912",
    officialTitle: "National Grid Reliability & Domestic Energy Permitting Accord",
    status: "Passed Senate & House (October 2026)",
    sponsorName: "Joe Manchin / John Barrasso",
    sponsorPartyChamber: "Sen (I-WV / R-WY)",
    oneLiner: "Accelerates federal permitting for high-voltage power lines, grid storage, and domestic energy production to prevent blackouts and lower utility bills.",
    plainSummary: "This bipartisan law overhauls how the federal government approves major energy infrastructure. It sets a strict 2-year clock on environmental impact reviews for interstate electricity transmission lines, nuclear mini-reactors, geothermal fields, and domestic mineral projects, while guaranteeing that local communities and states retain water-quality protections and receive direct grid-hosting revenue.",
    keyProvisions: [
      "Imposes a 24-month deadline on federal NEPA environmental reviews for designated national-interest electric transmission corridors.",
      "Limits repetitive litigation by setting a 150-day statute of limitations for judicial challenges after a final permit is issued.",
      "Requires interregional grid operators to allocate transmission upgrade costs strictly to utilities that receive measurable capacity benefits."
    ],
    pros: [
      "Unlocks hundreds of gigawatts of cheaper power currently stuck in multi-year interconnection queues.",
      "Strengthens electric grid reliability against extreme winter storms, heatwaves, and data-center load growth."
    ],
    cons: [
      "Some environmental groups argue shorter judicial review windows reduce community leverage over pipeline and transmission routes.",
      "Some free-market critics warn that federal transmission corridor designations can override state utility commissions."
    ],
    financialImpact: "CBO projects a net deficit reduction of $1.8 billion over 10 years driven by accelerated federal leasing revenues and reduced emergency grid subsidies."
  },
  "H.R. 8814": {
    billId: "H.R. 8814",
    officialTitle: "Continuing Appropriations and Disaster Relief Bridge Act",
    status: "Signed into Law (October 2026)",
    sponsorName: "Tom Cole",
    sponsorPartyChamber: "Rep (R-OK)",
    oneLiner: "Keeps federal government operations funded and delivers $18.5 billion in immediate disaster recovery aid for hurricane- and wildfire-hit communities.",
    plainSummary: "This bridge funding measure prevents a partial government shutdown while Congress finalizes full-year agency appropriations, and immediately replenishes the FEMA Disaster Relief Fund. It directs emergency rebuilding funds to towns, farmers, and small businesses recovering from autumn hurricanes and western wildfires.",
    keyProvisions: [
      "Replenishes the FEMA Disaster Relief Fund with $18.5 billion for immediate municipal infrastructure repair and individual family assistance.",
      "Allocates $2.1 billion in Community Development Block Grant disaster recovery funds for flood-resilient housing reconstruction.",
      "Extends federal highway, transit, and community health center authorizations without policy riders."
    ],
    pros: [
      "Delivers urgent, non-partisan relief to disaster-struck American communities and agricultural producers.",
      "Protects military paychecks, air traffic control, and border operations from shutdown disruptions."
    ],
    cons: [
      "Relies on short-term continuing resolutions rather than passing all 12 individual appropriations bills on time.",
      "Adds emergency disaster outlays outside standard discretionary budget caps."
    ],
    financialImpact: "Authorizes $18.5 billion in emergency disaster relief outlays across FY2027-FY2028."
  },
  "S. 5104": {
    billId: "S. 5104",
    officialTitle: "Pharmacy Benefit Manager (PBM) Transparency & Insulin Cost Ceiling Act",
    status: "Passed Senate — Pending House Floor Vote (October 2026)",
    sponsorName: "Ron Wyden / Mike Crapo",
    sponsorPartyChamber: "Sen (D-OR / R-ID)",
    oneLiner: "Bans deceptive prescription drug middleman markups, mandates 100% rebate pass-throughs to patients, and caps monthly insulin and inhaler co-pays at $35.",
    plainSummary: "This bill targets Pharmacy Benefit Managers (PBMs)—the corporate middlemen that negotiate drug lists between insurers, drugmakers, and pharmacies. It outlaws 'spread pricing' (charging health plans far more than the pharmacy is paid), requires negotiation rebates to lower the patient's price at the counter, and caps out-of-pocket costs at $35 per month for insulin, epinephrine injectors, and asthma inhalers.",
    keyProvisions: [
      "Delinks PBM compensation from the list price of prescription drugs under Medicare and commercial plans, allowing only flat, transparent service fees.",
      "Caps monthly patient out-of-pocket costs at $35 for essential insulin, asthma inhalers, and epinephrine auto-injectors.",
      "Bans retroactive clawback fees against independent and rural community pharmacies."
    ],
    pros: [
      "Directly cuts out-of-pocket prescription costs for working families and seniors at the pharmacy counter.",
      "Protects rural independent pharmacies from being driven out of business by vertical insurance monopolies."
    ],
    cons: [
      "Large pharmacy benefit intermediaries warn they may raise base administrative fees on employer health plans.",
      "Pharmaceutical manufacturers argue price caps should focus exclusively on insurer co-pay structures."
    ],
    financialImpact: "CBO estimates $4.4 billion in federal Medicare & Medicaid savings over 10 years due to eliminating PBM spread-pricing markups."
  },
  "H.R. 7005": {
    billId: "H.R. 7005",
    officialTitle: "Frontier AI National Security & Compute Audit Mandate",
    status: "Passed House — In Senate Commerce Committee (October 2026)",
    sponsorName: "Jay Obernolte / Ted Lieu",
    sponsorPartyChamber: "Rep (R-CA / D-CA)",
    oneLiner: "Establishes cybersecurity and bio-risk testing for massive frontier AI clusters while guaranteeing safe-harbor exemptions for open-source and small startups.",
    plainSummary: "This bipartisan bill establishes federal national-security guardrails for ultra-large 'frontier' artificial intelligence systems capable of critical infrastructure cyberattacks or biological weapons design, while explicitly exempting small startups, academic researchers, and open-weight models below extreme compute thresholds.",
    keyProvisions: [
      "Codifies the U.S. AI Safety & Standards Institute to conduct pre-deployment cybersecurity and CBRN red-team audits on frontier models exceeding 10^26 FLOPs.",
      "Protects open-source software developers and university researchers from strict liability unless deliberately modifying models for unlawful harm.",
      "Establishes a National Research Cloud compute grant program for public universities and regional tech hubs."
    ],
    pros: [
      "Addresses real national security and critical infrastructure cyber risks without stifling small developers.",
      "Preempts a chaotic patchwork of conflicting state-by-state AI compliance paperwork."
    ],
    cons: [
      "Civil liberties advocates urge stronger statutory bans on federal facial-recognition surveillance procurement.",
      "Some venture capital groups warn that compute thresholds must be regularly raised as hardware efficiency improves."
    ],
    financialImpact: "Requires $280 million over 3 years to operate federal red-testing testbeds and university compute grants."
  }
};

export const FALLBACK_LEGISLATORS = [
  {
    id: "leg-1",
    name: "Sen. Elizabeth Warren",
    state: "MA",
    party: "D",
    chamber: "Senate",
    imageUrl: "https://unitedstates.github.io/images/congress/225x275/W000817.jpg",
    attendanceRate: 97.4,
    billsSponsored: 18,
    billsCosponsored: 145,
    keyIssueAlignment: [
      { issue: "Consumer Protections", alignmentRate: 98 },
      { issue: "Tech Anti-trust", alignmentRate: 94 },
      { issue: "Renewable Energy", alignmentRate: 96 },
      { issue: "Defense Spending Constraints", alignmentRate: 90 },
      { issue: "Infrastructure Funding", alignmentRate: 95 }
    ],
    attendanceTrend: [
      { year: 2021, rate: 98.2 },
      { year: 2022, rate: 97.5 },
      { year: 2023, rate: 96.8 },
      { year: 2024, rate: 97.2 },
      { year: 2025, rate: 98.0 },
      { year: 2026, rate: 97.4 }
    ],
    votingHistory: [
      { billId: "S. 5104", billTitle: "PBM Transparency & Insulin Cost Ceiling Act", vote: "Yea", date: "2026-10-27", impact: "Voted to ban pharmacy middleman spread-pricing and cap monthly inhaler and insulin costs at $35." },
      { billId: "H.R. 9468", billTitle: "Veterans Benefits Continuity Act", vote: "Yea", date: "2026-10-24", impact: "Voted to guarantee uninterrupted VA disability compensation and toxic-exposure healthcare funding." },
      { billId: "S. 4912", billTitle: "National Grid Reliability & Permitting Accord", vote: "Yea", date: "2026-10-21", impact: "Supported faster clean-energy transmission interconnection while protecting local water safeguards." }
    ]
  },
  {
    id: "leg-2",
    name: "Rep. Mike Johnson",
    state: "LA",
    party: "R",
    chamber: "House",
    district: "4",
    imageUrl: "https://unitedstates.github.io/images/congress/225x275/J000299.jpg",
    attendanceRate: 99.1,
    billsSponsored: 8,
    billsCosponsored: 84,
    keyIssueAlignment: [
      { issue: "Border Security", alignmentRate: 98 },
      { issue: "Deficit Limits", alignmentRate: 92 },
      { issue: "Traditional Values Protections", alignmentRate: 99 },
      { issue: "Energy Independence", alignmentRate: 96 },
      { issue: "Domestic Permitting Reform", alignmentRate: 94 }
    ],
    attendanceTrend: [
      { year: 2021, rate: 99.5 },
      { year: 2022, rate: 99.0 },
      { year: 2023, rate: 98.7 },
      { year: 2024, rate: 99.2 },
      { year: 2025, rate: 98.9 },
      { year: 2026, rate: 99.1 }
    ],
    votingHistory: [
      { billId: "H.R. 9468", billTitle: "Veterans Benefits Continuity Act", vote: "Yea", date: "2026-10-24", impact: "Backed supplemental veterans funding paired with mandatory bi-weekly VA budget accountability audits." },
      { billId: "S. 4912", billTitle: "National Grid Reliability & Permitting Accord", vote: "Yea", date: "2026-10-21", impact: "Supported cutting federal NEPA review delays to 24 months for domestic energy and LNG corridors." },
      { billId: "H.R. 7005", billTitle: "Frontier AI National Security Mandate", vote: "Nay", date: "2026-10-19", impact: "Voted against due to concerns over federal regulatory compliance burdens on domestic software firms." }
    ]
  },
  {
    id: "leg-3",
    name: "Sen. Bernie Sanders",
    state: "VT",
    party: "I",
    chamber: "Senate",
    imageUrl: "https://unitedstates.github.io/images/congress/225x275/S000033.jpg",
    attendanceRate: 96.2,
    billsSponsored: 29,
    billsCosponsored: 210,
    keyIssueAlignment: [
      { issue: "Universal Healthcare", alignmentRate: 100 },
      { issue: "Green New Deal Legislation", alignmentRate: 98 },
      { issue: "Drug Price Caps", alignmentRate: 99 },
      { issue: "Corporate Tax Controls", alignmentRate: 95 },
      { issue: "Labor & Minimum Wage Boosts", alignmentRate: 98 }
    ],
    attendanceTrend: [
      { year: 2021, rate: 95.5 },
      { year: 2022, rate: 96.0 },
      { year: 2023, rate: 95.8 },
      { year: 2024, rate: 97.1 },
      { year: 2025, rate: 96.4 },
      { year: 2026, rate: 96.2 }
    ],
    votingHistory: [
      { billId: "S. 5104", billTitle: "PBM Transparency & Insulin Cost Ceiling Act", vote: "Yea", date: "2026-10-27", impact: "Championed the $35 monthly out-of-pocket cap on inhalers, epinephrine injectors, and insulin." },
      { billId: "H.R. 9468", billTitle: "Veterans Benefits Continuity Act", vote: "Yea", date: "2026-10-24", impact: "Voted Yea to protect PACT Act toxic-exposure healthcare and disability compensation." },
      { billId: "S. 4912", billTitle: "National Grid Reliability & Permitting Accord", vote: "Nay", date: "2026-10-21", impact: "Dissented over provisions fast-tracking fossil-fuel pipeline judicial reviews." }
    ]
  },
  {
    id: "leg-4",
    name: "Rep. Alexandria Ocasio-Cortez",
    state: "NY",
    party: "D",
    chamber: "House",
    district: "14",
    imageUrl: "https://unitedstates.github.io/images/congress/225x275/O000172.jpg",
    attendanceRate: 95.8,
    billsSponsored: 12,
    billsCosponsored: 172,
    keyIssueAlignment: [
      { issue: "Climate Accountability", alignmentRate: 100 },
      { issue: "Affordable Housing", alignmentRate: 98 },
      { issue: "AI Ethics & Mandates", alignmentRate: 94 },
      { issue: "Antitrust Controls", alignmentRate: 92 },
      { issue: "Immigration Advocacy", alignmentRate: 96 }
    ],
    attendanceTrend: [
      { year: 2021, rate: 96.2 },
      { year: 2022, rate: 95.8 },
      { year: 2023, rate: 94.9 },
      { year: 2024, rate: 95.5 },
      { year: 2025, rate: 96.0 },
      { year: 2026, rate: 95.8 }
    ],
    votingHistory: [
      { billId: "H.R. 9468", billTitle: "Veterans Benefits Continuity Act", vote: "Yea", date: "2026-10-24", impact: "Supported full funding for veteran disability benefits and survivor healthcare." },
      { billId: "H.R. 7005", billTitle: "Frontier AI National Security Mandate", vote: "Yea", date: "2026-10-19", impact: "Supported public university compute grants and safety testing on big tech frontier models." },
      { billId: "H.R. 8814", billTitle: "Continuing Appropriations & Disaster Relief Act", vote: "Yea", date: "2026-10-18", impact: "Voted to deliver $18.5B in FEMA disaster recovery aid and flood-resilient housing grants." }
    ]
  },
  {
    id: "leg-5",
    name: "Sen. John Curtis",
    state: "UT",
    party: "R",
    chamber: "Senate",
    imageUrl: "https://unitedstates.github.io/images/congress/225x275/C001114.jpg",
    attendanceRate: 98.5,
    billsSponsored: 9,
    billsCosponsored: 82,
    keyIssueAlignment: [
      { issue: "Fiscal Deficit Reduction", alignmentRate: 95 },
      { issue: "Clean Energy Permitting", alignmentRate: 92 },
      { issue: "Bipartisan Infrastructure", alignmentRate: 88 },
      { issue: "Capital Free Markets", alignmentRate: 96 },
      { issue: "Western Water & Public Lands", alignmentRate: 94 }
    ],
    attendanceTrend: [
      { year: 2021, rate: 98.9 },
      { year: 2022, rate: 98.4 },
      { year: 2023, rate: 98.1 },
      { year: 2024, rate: 98.3 },
      { year: 2025, rate: 98.7 },
      { year: 2026, rate: 98.5 }
    ],
    votingHistory: [
      { billId: "S. 4912", billTitle: "National Grid Reliability & Permitting Accord", vote: "Yea", date: "2026-10-21", impact: "Co-led permitting reform to accelerate western geothermal, nuclear, and transmission corridors." },
      { billId: "H.R. 9468", billTitle: "Veterans Benefits Continuity Act", vote: "Yea", date: "2026-10-24", impact: "Supported veteran compensation continuity paired with strict VA Inspector General audits." },
      { billId: "S. 5104", billTitle: "PBM Transparency & Insulin Cost Ceiling Act", vote: "Yea", date: "2026-10-27", impact: "Backed transparency mandates requiring PBMs to pass rebates directly to patients." }
    ]
  }
];

export const FALLBACK_ALERTS = [
  {
    id: "alert-1",
    billId: "S. 5104",
    billTitle: "PBM Transparency & Insulin Cost Ceiling Act",
    billUrl: "https://www.congress.gov/search?q=%7B%22source%22%3A%22legislation%22%2C%22search%22%3A%22PBM+Transparency%22%7D",
    scheduledTime: "October 30, 2026 - 11:30 AM EDT",
    importance: "Critical",
    plainSummary: "Outlaws deceptive spread-pricing markups by pharmacy benefit middlemen, requires 100% rebate pass-throughs at the pharmacy counter, and caps monthly insulin and inhaler co-pays at $35.",
    predictedVotes: [
      { legislatorId: "leg-1", legislatorName: "Sen. Elizabeth Warren", prediction: "Yea", confidence: 98, reasoning: "Longtime champion of cracking down on vertical healthcare monopolies and lowering prescription co-pays." },
      { legislatorId: "leg-2", legislatorName: "Rep. Mike Johnson", prediction: "Yea", confidence: 84, reasoning: "Strong bipartisan support for protecting independent rural pharmacies in Louisiana from PBM clawbacks." },
      { legislatorId: "leg-3", legislatorName: "Sen. Bernie Sanders", prediction: "Yea", confidence: 100, reasoning: "Co-authored the $35 monthly out-of-pocket cap on inhalers, insulin, and epinephrine auto-injectors." },
      { legislatorId: "leg-4", legislatorName: "Rep. Alexandria Ocasio-Cortez", prediction: "Yea", confidence: 97, reasoning: "Strongly backs direct point-of-sale prescription relief and pharmacy middleman transparency." }
    ]
  },
  {
    id: "alert-2",
    billId: "H.R. 7005",
    billTitle: "Frontier AI National Security & Compute Audit Mandate",
    billUrl: "https://www.congress.gov/search?q=%7B%22source%22%3A%22legislation%22%2C%22search%22%3A%22Artificial+Intelligence%22%7D",
    scheduledTime: "November 3, 2026 - 02:00 PM EST",
    importance: "High",
    plainSummary: "Mandates cybersecurity and bio-threat red-team testing for massive frontier AI models while protecting open-source developers and establishing a National Research Cloud for universities.",
    predictedVotes: [
      { legislatorId: "leg-1", legislatorName: "Sen. Elizabeth Warren", prediction: "Yea", confidence: 94, reasoning: "Supports independent federal safety audits on dominant tech platforms and anti-monopoly compute access." },
      { legislatorId: "leg-2", legislatorName: "Rep. Mike Johnson", prediction: "Nay", confidence: 88, reasoning: "Expressed concern over new federal regulatory compliance layers affecting domestic software competitiveness." },
      { legislatorId: "leg-3", legislatorName: "Sen. Bernie Sanders", prediction: "Yea", confidence: 86, reasoning: "Favors public oversight of frontier AI labs and university research sandboxes." },
      { legislatorId: "leg-4", legislatorName: "Rep. Alexandria Ocasio-Cortez", prediction: "Yea", confidence: 95, reasoning: "Voted Yea in the House, highlighting public compute grants and algorithmic accountability." }
    ]
  },
  {
    id: "alert-3",
    billId: "H.R. 82",
    billTitle: "Social Security Fairness Act (WEP/GPO Repeal)",
    billUrl: "https://www.congress.gov/bill/118th-congress/house-bill/82",
    scheduledTime: "November 5, 2026 - 10:45 AM EST",
    importance: "High",
    plainSummary: "Repeals the Windfall Elimination Provision (WEP) and Government Pension Offset (GPO) that reduce Social Security benefits for over 2 million public school teachers, firefighters, and police officers.",
    predictedVotes: [
      { legislatorId: "leg-1", legislatorName: "Sen. Elizabeth Warren", prediction: "Yea", confidence: 96, reasoning: "Vocal advocate for expanding Social Security benefits and restoring full retirement payouts for public educators." },
      { legislatorId: "leg-2", legislatorName: "Rep. Mike Johnson", prediction: "Yea", confidence: 82, reasoning: "Co-sponsored and backed the repeal to restore full Social Security benefits for Louisiana teachers and first responders." }
    ]
  }
];

export const DEFAULT_DAILY_BRIEF = {
  date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
  headline: "Bipartisan PBM Drug Pricing Reform & National Grid Permitting Accord Lead Late-October Floor Action",
  summary: "The 119th Congress is advancing high-impact bipartisan legislation this week with direct effects on household budgets and national infrastructure. In the Senate, lawmakers cleared a key procedural hurdle on the Pharmacy Benefit Manager (PBM) Transparency & Insulin Cost Ceiling Act (S. 5104), which outlaws middleman 'spread-pricing' markups, requires rebates to flow directly to patients at the pharmacy counter, and caps monthly co-pays for insulin and inhalers at $35. Meanwhile, following final passage of the National Grid Reliability & Domestic Energy Permitting Accord (S. 4912) and the $3.2 billion Veterans Benefits Continuity Act (H.R. 9468), House and Senate conferees are reconciling the FY2027 National Defense Authorization Act and debating cybersecurity standards for frontier AI compute clusters.",
  keyTakeaways: [
    "Veterans Benefits Continuity Act (H.R. 9468) signed into law after a 412-14 House vote, securing $3.2B for uninterrupted VA disability compensation and toxic-exposure medical care.",
    "Senate advances S. 5104 (82-16 cloture vote) to ban deceptive Pharmacy Benefit Manager markups and cap monthly out-of-pocket insulin and inhaler prices at $35.",
    "National Grid Reliability Accord (S. 4912) sets a strict 24-month federal permitting clock for high-voltage transmission lines and domestic energy projects."
  ],
  scheduledItems: [
    { chamber: "Senate", topic: "PBM Transparency & Insulin Cost Ceiling Act (S. 5104) — Floor Debate", time: "10:30 AM EDT", status: "Active Debate" },
    { chamber: "House", topic: "Frontier AI National Security & Compute Audit Mandate (H.R. 7005)", time: "1:15 PM EDT", status: "Scheduled" },
    { chamber: "Joint Committee", topic: "Joint Economic Hearing: Algorithmic Rent-Setting & Housing Supply", time: "2:30 PM EDT", status: "Active Hearing" }
  ],
  mediaHeat: 89
};

export const DEFAULT_KEY_ISSUES = [
  {
    id: "issue-ai-safety",
    title: "AI Safety Standards & Commercial Auditing",
    category: "Technology",
    status: "Heated Debate",
    description: "Establishing mandatory security protocols, liability frameworks, and pre-release security testing audits for frontier foundation models exceeding 10^26 FLOPs.",
    consensus: 42,
    viewpoints: {
      pro: "Proponents argue that centralized federal safety compliance protects national cybersecurity infrastructure, mitigates automated threat generation, and ensures civil safety.",
      con: "Opponents claim that overly rigid auditing layers stifle open-source innovation, lock in Big Tech monopolies, and put American developers at a competitive disadvantage globally."
    },
    latestMovement: "The Senate Judiciary subcommittee holds a roundtable with open-source advocates to draft a simplified small-developer carve-out provision."
  },
  {
    id: "issue-clean-energy",
    title: "Clean Energy Permitting & Transmission Grids",
    category: "Infrastructure",
    status: "Bipartisan Review",
    description: "Accelerating the environmental review process for high-voltage transmission lines, strategic mineral mines, and interstate clean energy storage arrays.",
    consensus: 68,
    viewpoints: {
      pro: "Supporters emphasize that existing local regulatory bottlenecks prevent newly subsidized green energy fields from connecting to heavy-load municipal centers.",
      con: "Environmental purists worry about weakened local community input and the potential for fast-tracked pipelines bypassing federal water protection standards."
    },
    latestMovement: "A bipartisan House coalition presents the 'Strategic Grid Ingress Act', pairing permitting speed-ups with standard native land conservation safeguards."
  },
  {
    id: "issue-drug-pricing",
    title: "Prescription Drug Cost Ceilings",
    category: "Healthcare",
    status: "Active Negotiations",
    description: "Expanding the Medicare Drug Price Negotiation Program to cover a wider selection of prescription drugs and extending the $35 monthly insulin-type price cap to private insurers.",
    consensus: 55,
    viewpoints: {
      pro: "Advocates point to immediate financial relief for senior citizens and low-income families suffering from escalating out-of-pocket healthcare expenses.",
      con: "Pharmaceutical manufacturers argue that arbitrary price ceilings severely diminish venture capital for experimental clinical trials and high-risk life-saving cures."
    },
    latestMovement: "Senate Finance committee drafts a compromise package linking price caps with accelerated FDA review paths for generic alternatives."
  },
  {
    id: "issue-border-security",
    title: "Border Infrastructure & Asylum Systems",
    category: "National Security",
    status: "Heated Debate",
    description: "Funding increased border patrol staffing, implementing advanced biometric scanning at legal entry ports, and accelerating the judicial backlog of asylum claims.",
    consensus: 31,
    viewpoints: {
      pro: "Supporters assert that legal entry points are overwhelmed and immigration courts are backlogged by several years, creating systemwide strain.",
      con: "Humanitarian critics express concern that accelerated trials compromise individual due process and deny vital protections to genuine refugees."
    },
    latestMovement: "Senate negotiators revise foreign-aid linkages to separate emergency immigration enforcement trigger thresholds."
  },
  {
    id: "issue-crypto-reg",
    title: "Digital Assets Oversight Framework",
    category: "Finance",
    status: "Bipartisan Review",
    description: "Delineating regulatory jurisdictions between the SEC and CFTC for stablecoin issuers and secondary digital currency exchanges.",
    consensus: 61,
    viewpoints: {
      pro: "Proponents claim that clear consumer disclosure laws and reserve requirements prevent catastrophic collapses and foster a stable, regulated fintech sector.",
      con: "Crypto advocates fear that applying century-old securities laws to decentralized networks halts technological capability and drives engineering talent offshore."
    },
    latestMovement: "The House Financial Services Committee advances the 'Financial Technology Regulatory Harmony Accord' with broad moderate support."
  }
];
