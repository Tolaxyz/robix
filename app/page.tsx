import Hero from "@/components/home/Hero";
import CollectionList from "@/components/home/CollectionList";

export default function Home() {
  return (
    <main className="max-w-[1600px] mx-auto px-6 lg:px-10 pt-40 pb-40">
      <Hero />

      <CollectionList />
    </main>
  );
}
