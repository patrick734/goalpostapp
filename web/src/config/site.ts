/**
 * Every setting for the Goalpost site lives here. Until Goalpost's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Goalpost",
    ticker: "GOAL",
    tagline: "Put HYPE on your goal. A friend referees; make it and it comes back, miss it and it goes to the wallet you picked. On Elysium.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    goalpost: "0x7E5465055c1f76771fAb72612AF0981cB8D2A0BE" as `0x${string}` | "",
    feeVault: "0x02E88f8f2197C922223eF3CDfA3b6eD8C0a60f91" as `0x${string}` | "",
    /** The $GOAL token, once launched on Montra. */
    token: "0x88c22FeDF68DE8ECD4210f63F8b6eDDF97a06E90" as `0x${string}` | "",
  },
  /** Block Goalpost was deployed at. */
  deployBlock: 19866556,

  /** ElyNames on Elysium, for typing wallets as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  goal: {
    /** Deadline picks when making a goal, in days (the contract allows 1 to 365). */
    durations: [7, 30, 90, 180],
    defaultDays: 30,
    minDays: 1,
    maxDays: 365,
    /** Must match the contract's limits (bytes). */
    maxText: 140,
    maxLink: 200,
    /** Quick picks for backing someone's goal, in HYPE. */
    backPicks: ["0.1", "0.5", "1", "5"],
  },
  /** How many of the newest goals the home page lists. */
  goalsShown: 12,

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://goalpost.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Goalpost's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.goalpost);
