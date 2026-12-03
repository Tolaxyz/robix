export interface Collection {
  name: string;
  slug: string;
  subtitle: string;
  imageUrl: string;
  defaultFloor?: number;
  defaultVolume?: number;
  defaultChange?: number;
}

/*
 * These are the four collections displayed by the marketplace.
 *
 * The slugs below have been verified against their OpenSea
 * collection pages.
 */
export const COLLECTIONS: Collection[] = [
  {
    name: "StonkBrokers",
    slug: "stonkbrokers-434284142",
    subtitle: "StonkBrokers",
    imageUrl:
      "https://i2c.seadn.io/collection/stonkbrokers-434284142/image_type_logo/d2dfd6700b856a0efa032fe803488f/96d2dfd6700b856a0efa032fe803488f.png?h=250&w=250",
  },

  {
    name: "Coattail Brokers",
    slug: "coattailbrokers",
    subtitle: "Coattail Brokers",
    imageUrl:
      "https://i2c.seadn.io/collection/coattailbrokers/image_type_logo/f9a8fc2e98a0be0d5722e7a680eb2a/22f9a8fc2e98a0be0d5722e7a680eb2a.png?h=250&w=250",
  },

  {
    name: "CCFF00",
    slug: "ccff00-161927574",
    subtitle: "HoodStreet",
    imageUrl:
      "https://raw2.seadn.io/robinhood/0x505a22ffed8d37ebe580ffd98d2cdb0021189146/f9bf23b1788dfecaee5bd4efd18377/17f9bf23b1788dfecaee5bd4efd18377.svg",
  },

  {
    name: "City of Stonks",
    slug: "cityofstonks",
    subtitle: "City of Stonks",
    imageUrl:
      "https://i2c.seadn.io/collection/city-of-stonks-16786663/image_type_logo/7b50a6a2c2e65593444c062f2f03ed/097b50a6a2c65593444c062f2f03ed.gif?h=250&w=250",
  },
];
