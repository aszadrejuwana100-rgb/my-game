import React from 'react';

export type GameItemId =
  | 'dry_match'
  | 'flint_stone'
  | 'lit_flame'
  | 'rusty_blade'
  | 'iron_lever'
  | 'bronze_flint'
  | 'sun_prism'
  | 'brass_winder'
  | 'silver_key'
  | 'copper_fuse'
  | 'bronze_crank'
  | 'astral_key';

export interface ItemMeta {
  label: string;
  description: string;
}

export const ITEM_META: Record<GameItemId, ItemMeta> = {
  dry_match: {
    label: 'Dry Match',
    description: 'A sulfur-tipped wooden match. Needs a rough striking surface or flint stone to ignite.',
  },
  flint_stone: {
    label: 'Flint Stone',
    description: 'A chipped piece of grey flint from the porcelain vase. Combine it with the Dry Match to spark flame.',
  },
  lit_flame: {
    label: 'Lit Flame',
    description: 'A steady golden flame. Strong enough to ignite a cold fireplace hearth.',
  },
  rusty_blade: {
    label: 'Rusty Blade',
    description: 'A sharp antique letter opener hidden under the rug. Ideal for slicing stitched canvas.',
  },
  iron_lever: {
    label: 'Iron Lever',
    description: 'A heavy forged lever retrieved from behind the painting. Fits the mechanical door slot.',
  },
  bronze_flint: {
    label: 'Bronze Flint',
    description: 'An ancient temple fire-striker hidden beneath a carved flagstone. Sparks oil braziers.',
  },
  sun_prism: {
    label: 'Sun Prism',
    description: 'A faceted golden crystal lens. Place it on the sunlit pillar ledge to bend the skylight beam.',
  },
  brass_winder: {
    label: 'Winding Key',
    description: 'An ornate brass key removed from the stopped grandfather clock. Unlocks the upright piano lid.',
  },
  silver_key: {
    label: 'Silver Key',
    description: 'A gothic skeleton key released from the piano compartment. Opens the heavy double foyer door.',
  },
  copper_fuse: {
    label: 'Copper Fuse',
    description: 'A heavy-duty lab fuse hidden beneath the floor grate. Fits the left circuit breaker box.',
  },
  bronze_crank: {
    label: 'Bronze Crank',
    description: 'A geared winding crank taken from the compass rose. Turns the miniature celestial orrery.',
  },
  astral_key: {
    label: 'Astral Key',
    description: 'A star-headed gilt key ejected by the spinning orrery. Unlocks the mahogany cabinet drawer.',
  },
};

export function ItemIcon({ id, className = 'w-6 h-6' }: { id: GameItemId; className?: string }) {
  switch (id) {
    case 'dry_match':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M9 24L21.5 11.5" stroke="#d9b481" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M21 8.5C22.8 7 25.5 7.4 26.2 9.4C26.9 11.4 25.1 13.7 23 13.2C20.8 12.7 19.3 9.9 21 8.5Z" fill="#9c2f27" stroke="#f0a875" strokeWidth="0.9" />
        </svg>
      );
    case 'flint_stone':
    case 'bronze_flint':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path
            d="M8 22L7 13L15 7L24 11L25 21L16 25L8 22Z"
            fill={id === 'bronze_flint' ? '#8c6533' : '#4b515c'}
            stroke={id === 'bronze_flint' ? '#e8c488' : '#9ea7b8'}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M15 7L17 16L25 21" stroke={id === 'bronze_flint' ? '#b88b4d' : '#6c7587'} strokeWidth="1.2" />
        </svg>
      );
    case 'lit_flame':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 4C16 4 24 11.2 24 18.2C24 23.1 20.4 27 16 27C11.6 27 8 23.1 8 18.2C8 14.3 10.6 10.9 12.5 8.8C12.2 11 13.1 12.8 14.4 13.2C14.1 9.5 16 4 16 4Z" fill="#e67a22" stroke="#ffd27d" strokeWidth="1.2" />
          <path d="M16 14C16 14 19.5 17.5 19.5 20.7C19.5 22.9 18 24.5 16 24.5C14 24.5 12.5 22.9 12.5 20.7C12.5 18.1 16 14 16 14Z" fill="#ffea9c" />
        </svg>
      );
    case 'rusty_blade':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M8 24L13 19" stroke="#5d3f2b" strokeWidth="4" strokeLinecap="round" />
          <path d="M12.5 17.5L15.5 20.5" stroke="#a67c52" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M14 18L24.5 7.5C24.5 12.5 21 17 16.5 20.5L14 18Z" fill="#9ea3a8" stroke="#d1d5db" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="19" cy="14" r="1.2" fill="#8b4d2a" />
        </svg>
      );
    case 'iron_lever':
    case 'bronze_crank':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="21" width="20" height="4" rx="1.5" fill={id === 'bronze_crank' ? '#6d4f28' : '#464b54'} stroke={id === 'bronze_crank' ? '#d4a259' : '#858d99'} strokeWidth="1.1" />
          <path d="M16 21L21 8.5" stroke={id === 'bronze_crank' ? '#c9974c' : '#7d8594'} strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="22" cy="7.5" r="3" fill="#b8843f" stroke="#f0c987" strokeWidth="1.2" />
        </svg>
      );
    case 'sun_prism':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 4L27 25H5L16 4Z" fill="#d9a13b" fillOpacity="0.45" stroke="#ffe194" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16 4V25" stroke="#fff3c7" strokeWidth="1.1" strokeOpacity="0.8" />
        </svg>
      );
    case 'brass_winder':
    case 'silver_key':
    case 'astral_key': {
      const stroke = id === 'silver_key' ? '#cfd8e3' : '#e8bf72';
      const fill = id === 'astral_key' ? '#f6d78a' : id === 'silver_key' ? '#8c99ad' : '#9c7432';
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="11" cy="16" r="5" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="2" />
          <path d="M16 16H26M22 16V20M25 16V19" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    }
    case 'copper_fuse':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="11" width="20" height="10" rx="2" fill="#2c3a3e" stroke="#85a4ad" strokeWidth="1.4" />
          <rect x="6" y="11" width="5" height="10" rx="1" fill="#b87344" stroke="#e5a375" strokeWidth="1" />
          <rect x="21" y="11" width="5" height="10" rx="1" fill="#b87344" stroke="#e5a375" strokeWidth="1" />
          <path d="M11 16H21" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function PointerHandSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M21 8C21 6.3 22.3 5 24 5C25.7 5 27 6.3 27 8V22L31 20.5C32.5 20 34 21 34 22.5V23.5L37.5 22.8C39.2 22.5 40.5 23.8 40.5 25.5V33C40.5 39.2 35.5 43 29 43H22.5C18 43 14.5 40 12.2 35.5L8.7 28.5C7.9 26.8 8.7 24.8 10.4 24.1C12 23.5 13.8 24.1 14.8 25.5L18 29V8H21Z"
        fill="#f7d89c"
        stroke="#2c1d0f"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
