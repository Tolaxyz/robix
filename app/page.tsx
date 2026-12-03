import Hero from "@/components/home/Hero";
import CollectionList from "@/components/home/CollectionList";

export default function Home() {
  return (
    <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 pt-40 lg:pt-24 pb-32">
      <Hero />
      <CollectionList />
    </main>
  );
}
