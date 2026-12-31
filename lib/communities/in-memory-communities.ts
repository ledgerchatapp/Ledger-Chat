// lib/communities/in-memory-communities.ts
// Resilient in-memory communities registry for standalone / zero-DB production


export interface InMemoryChannel {
  id: string;
  communityId: string;
  name: string;
  description: string;
  isPaid: boolean;
  price?: number | null;
  currency?: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface InMemoryMember {
  communityId: string;
  walletAddress: string;
  role: 'ADMIN' | 'MODERATOR' | 'MEMBER';
  joinedAt: string;
}

export interface InMemoryCommunity {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  ownerAddress: string;
  joinCode: string;
  slug: string;
  membersCount: number;
  channelsCount: number;
  channels: InMemoryChannel[];
  members: InMemoryMember[];
  createdAt: string;
  updatedAt: string;
}

// Module-level persistent registry
const globalOwner = process.env.HL_GLOBAL_COMMUNITY_OWNER || '';
const globalCommunities: InMemoryCommunity[] = globalOwner
  ? [
      {
        id: 'comm_default_general',
        name: 'Ledger Chat Global',
        description: 'The global sovereign community for all Ledger Chat participants.',
        isPrivate: false,
        ownerAddress: globalOwner,
        joinCode: 'HL-GLOBAL',
        slug: 'HL-GLOBAL',
        membersCount: 1,
        channelsCount: 2,
        channels: [
          {
            id: 'chan_global_0',
            communityId: 'comm_default_general',
            name: 'general',
            description: 'General discussion',
            isPaid: false,
            position: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          {
            id: 'chan_global_1',
            communityId: 'comm_default_general',
            name: 'announcements',
            description: 'Network-wide announcements',
            isPaid: false,
            position: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        members: [
          {
            communityId: 'comm_default_general',
            walletAddress: globalOwner,
            role: 'ADMIN',
            joinedAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]
  : [];

export function listInMemoryCommunities(options: {
  walletAddress?: string;
  isDiscover?: boolean;
  search?: string;
}): InMemoryCommunity[] {
  const { walletAddress, isDiscover, search } = options;
  const userLower = (walletAddress || '').toLowerCase();

  return globalCommunities.filter((c) => {
    if (search && !c.name.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (isDiscover) {
      return !c.isPrivate;
    }
    if (userLower) {
      return c.ownerAddress === userLower || c.members.some((m) => m.walletAddress === userLower);
    }
    return !c.isPrivate;
  });
}

export function getInMemoryCommunityBySlugOrId(idOrSlug: string): InMemoryCommunity | null {
  const target = idOrSlug.toLowerCase();
  return (
    globalCommunities.find(
      (c) => c.id.toLowerCase() === target || c.slug.toLowerCase() === target || c.joinCode.toLowerCase() === target
    ) || null
  );
}

