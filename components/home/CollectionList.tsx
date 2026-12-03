import CollectionRow from "./CollectionRow";

const COLLECTIONS = [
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
    imageUrl: "https://www.cityofstonks.com/assets/stonks-key.svg",
  },
];

export default function CollectionList() {
  return (
    <section className="space-y-5">
      {COLLECTIONS.map((collection) => (
        <CollectionRow key={collection.slug} collection={collection} />
      ))}
    </section>
  );
}
